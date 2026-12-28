/**
 * The shared harness for every render suite that opens the app in a browser.
 *
 * `node --test` runs each file in its own process, so this module is evaluated
 * once per suite file and each gets its own Chromium and its own static server.
 * That is the cost of splitting the suite, and it buys file-level parallelism;
 * the alternative — one file holding a quarter of the site's test lines —
 * costs a reader who has to scroll past the strip, the basket and the payroll
 * cases to reach the one they came for.
 *
 * **`--test-concurrency=1` in `package.json`, and the reason is Windows.** Left
 * at the runner's default — one process per core — four Chromiums and four
 * servers run at once, and a run is on the order of a hundred page loads times
 * a dozen assets, in four processes against four loopback servers. On a Windows
 * CI runner a run that opens a connection per request exhausts the socket pool:
 * an asset
 * request comes back `net::ERR_NO_BUFFER_SPACE` and the bundle never finishes,
 * failing whichever suite happened to be unlucky. Three times observed, in
 * three different files, on three different branches — the third at a cap of 2,
 * which is what settled it: halving the peak lowered the odds and left the
 * ceiling where it was.
 *
 * A suite whose failure is a coin toss is one whose green stops being evidence,
 * so the time is won another way: `render-parts.mjs` deals the suites over
 * several runners in CI, each running its own one at a time, and runs three
 * parts at once only on a machine that is not Windows and has the cores.
 *
 * **What the pool costs is measured now, and it is the number to argue this
 * flag against.** One context for the file (`sharedContext`) keeps the
 * connections rather than rebuilding them per test: the shell suite's page
 * opens accept 16 sockets, against 262 for the same suite taking a context
 * each. That is 16x the headroom the runs that failed had. It is not on its own
 * a licence to raise the cap — what settled the number was a Windows runner, so
 * what unsettles it is a Windows runner too, and this machine cannot be one.
 *
 * **There is no 0.** If `ERR_NO_BUFFER_SPACE` returns from here, the next move
 * is the connection count itself — the servers collapsed to a single instance —
 * not another number in this flag.
 *
 * It lives in the npm script and in `render-parts.mjs` rather than in the
 * Windows job, and before the file list: the flag is silently IGNORED when
 * appended after it, and would look applied without being.
 *
 * Requires the production build (`npm run build`) and a Chromium that
 * Playwright can launch. Where no browser is available the suites SKIP rather
 * than fail, so a contributor without one is not blocked; CI installs it and
 * therefore runs it. **Read the count, never the exit code** — a file of skips
 * exits 0 and looks exactly like a file of passes. `make render` gates on
 * `find-chromium.mjs` first, which is what stops a green `make check` from
 * covering a suite that skipped, and `check-test-floors.mjs` fails on a missing
 * report for the same reason.
 *
 * ## What these suites assert, and what they never do
 *
 * **Every assertion in them is on an EFFECT, never on a declaration.** A regex
 * over a `<style>` block — does `.stats` say `flex-wrap: wrap`, does `.stat`
 * carry a `flex-grow`, is `.wedge-marginal` filled — checks the cause and hopes
 * for the effect. A browser gives the effect directly: a computed style, a
 * bounding box, a rendered width. So they assert the thing that matters to a
 * reader, and they keep working when the same layout is achieved a different
 * way.
 *
 * That is the whole argument for running a browser at all: a grep for
 * `flex-wrap: wrap` goes red when someone switches to `grid` with `auto-fit`
 * and gets an identical page, and stays green when someone leaves the
 * declaration in place above a rule that overrides it.
 *
 * The other half is what nothing else can see. A keyed `{#each}` whose key
 * expression names a field the rows do not have evaluates every key to
 * `undefined`, which Svelte rejects at runtime — the page renders blank, and
 * six hundred tests stay green while the calculator shows nothing.
 *
 * Nothing here has a `test()` in it, and the filename carries no `verify_`
 * prefix, so `verify_suites.mjs` does not expect an npm script to run it.
 */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, normalize, extname } from "node:path";
import { pathToFileURL } from "node:url";
import { PAYLOADS } from "../src/lib/payloads.js";
import { launchChromium } from "./find-chromium.mjs";
import { moveClock, suiteInstant } from "./render-clock.mjs";
import { DIST, built, shipped } from "./render-dist.mjs";
import { API_PATH } from "../src/lib/visit-words.js";

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".png": "image/png",
};

let counting = { env: {}, copy: 0 };
/**
 * Give `/api/posetiteli` a database, or none, which is how every suite starts.
 * A fresh copy of the counter with it: one copy remembers the day it has open.
 */
export function countIn(db) {
  counting = { env: db ? { VISITS: db } : {}, copy: counting.copy + 1 };
}

/** `dist/_worker.js` over one request, as the host runs it for its own path. */
async function counter(req) {
  const file = pathToFileURL(join(DIST, "_worker.js")).href;
  const { default: worker } = await import(`${file}?copy=${counting.copy}`);
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const headers = new Headers({ "CF-Connecting-IP": "203.0.113.7" });
  for (const [name, value] of Object.entries(req.headers)) headers.set(name, String(value));
  const body = req.method === "POST" ? Buffer.concat(chunks) : undefined;
  return worker.fetch(
    new Request(`https://vyarno.bg${req.url}`, { method: req.method, headers, body }),
    counting.env
  );
}

/** Serve `dist/` the way a static host does, including the 404 fallback. */
function serveDist() {
  const server = createServer(async (req, res) => {
    const asked = decodeURIComponent(req.url.split("?")[0]);
    const path = normalize(asked);
    if (path.includes("..")) {
      res.writeHead(400).end();
      return;
    }
    // The address and not the path: `normalize` writes `\` on Windows.
    if (asked === API_PATH) {
      const said = await counter(req);
      res.writeHead(said.status, Object.fromEntries(said.headers)).end(await said.text());
      return;
    }
    for (const candidate of [join(DIST, path), join(DIST, path, "index.html")]) {
      try {
        if (!(await stat(candidate)).isFile()) continue;
        res.writeHead(200, { "Content-Type": CONTENT_TYPES[extname(candidate)] ?? "text/plain" });
        res.end(await readFile(candidate));
        return;
      } catch {
        /* try the next candidate */
      }
    }
    const page = extname(path) ? "not found" : await readFile(join(DIST, "404.html"));
    res.writeHead(404, { "Content-Type": extname(path) ? "text/plain" : "text/html" }).end(page);
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

/**
 * A Chromium, or null when none can be launched here.
 *
 * The search order lives in `find-chromium.mjs` and is shared with the one
 * `make render` runs before this suite. Both have to agree on what "there is a
 * browser" means, or the gate passes and the suite still skips.
 */
async function launch() {
  return (await launchChromium())?.browser ?? null;
}

const browser = built ? await launch() : null;
const site = browser ? await serveDist() : null;
const origin = site ? `http://127.0.0.1:${site.port}` : "";

// `render-clock.mjs` says why a late payload stops the clock here.
const now = Date.now();
const instant = built
  ? suiteInstant(
      Object.fromEntries(
        await Promise.all(PAYLOADS.map(async ({ file }) => [file, await shipped(file)]))
      ),
      now
    )
  : now;
const held = instant !== now;
if (held) moveClock(instant);

/** The page every test gets unless it asks for another size. */
const VIEWPORT = { width: 1280, height: 1200 };

/**
 * Context options a PAGE can emulate on its own, and how.
 *
 * These are the two the suites pass, and both are page-level in Playwright, so
 * a test asking for either still shares the context below. Anything else gets a
 * context to itself: an option nobody anticipated may not be quietly dropped
 * onto a context that cannot honour it, because the test would then pass while
 * describing a reader it never rendered for.
 */
const PER_PAGE = {
  viewport: (page, size) => page.setViewportSize(size),
  reducedMotion: (page, reducedMotion) => page.emulateMedia({ reducedMotion }),
};

/**
 * Wipe the device on a page's FIRST load, and never on a reload inside it.
 *
 * One context for the file is one `localStorage` for the file, and the suites
 * type into the same inputs — so this is what keeps one test's remembered
 * figures out of the next, and keeps the order they run in from deciding what
 * they see. Clearing on every navigation is the obvious version and it is
 * wrong: `switched on, the figures survive a reload` asserts precisely that a
 * reload keeps them, so a blanket wipe deletes the thing under test and reports
 * the feature broken.
 *
 * `sessionStorage` is what tells the two apart, because it is scoped to the
 * tab: a page opened for the next test has none of it and clears, while a
 * reload inside a test finds the flag and leaves the device alone. `src/`
 * touches `sessionStorage` under one key of its own, `stores.js#CARRY_KEY`,
 * so the flag is invisible to every assertion.
 */
const FRESH_DEVICE = () => {
  try {
    if (sessionStorage.getItem("vyarno_render_page")) return;
    sessionStorage.setItem("vyarno_render_page", "1");
    localStorage.clear();
  } catch {
    /* an opaque origin — about:blank — carries no storage into the load that
       follows, so there is nothing here to clear. */
  }
};

/**
 * Leave a page on a set clock its own loading record. Playwright's clock takes
 * the whole of `performance` with it, and a page asks that how it was opened and
 * whether its files came: without an answer it lets go of the reader's place.
 */
async function keepRecord(context) {
  await context.addInitScript(() => (globalThis.loadingRecord = performance));
  const { clock } = context;
  const set = clock.setFixedTime.bind(clock);
  clock.setFixedTime = async (time) => {
    await set(time);
    await context.addInitScript(() => {
      performance.getEntriesByType = (type) => globalThis.loadingRecord.getEntriesByType(type);
    });
  };
}

/**
 * One browser context for the file, and a page per test inside it.
 *
 * `browser.newPage()` is not a page, it is a context WITH a page — a private
 * profile whose connection pool starts empty. A context per test is therefore a
 * connection pool per test, reusing nothing, and that is the quantity the
 * header's Windows failure is made of: the shell suite's page opens accept 16
 * sockets through one context and 262 through a context each.
 *
 * A context is shareable here because everything a test needs to differ in is
 * either per-page already (`PER_PAGE`) or is the device state `FRESH_DEVICE`
 * wipes. What it buys is the pool, not the clock — a page open costs about the
 * same either way, because the app's own boot is the bulk of it.
 *
 * The promise is stored rather than the context, so two opens that overlap
 * share one rather than racing to build two.
 */
let shared = null;
function sharedContext() {
  shared ??= browser.newContext({ viewport: VIEWPORT }).then(async (context) => {
    await context.addInitScript(FRESH_DEVICE);
    await keepRecord(context);
    // Playwright keeps one clock per context and no call sets it back, so a
    // test that moves it takes the context along and the next page gets a new one.
    const { clock } = context;
    const set = clock.setFixedTime.bind(clock);
    if (held) await set(Date.now());
    clock.setFixedTime = (time) => {
      shared = null;
      return set(time);
    };
    return context;
  });
  return shared;
}

/**
 * A test names a payload by its file, and a built page asks for it with a stamp
 * of the contents behind the name (`prerender.mjs#payloadStamps`). A pattern
 * that missed for want of it would leave the test reading the real figures.
 */
function routeByFile(page) {
  const route = page.route.bind(page);
  page.route = (url, ...rest) => route(/\.json$/.test(url) ? `${url}*` : url, ...rest);
  return page;
}

/** A page in the shared context, or in one of its own where it has to be. */
async function newPage(options) {
  const alone = Object.keys(options).some((option) => !(option in PER_PAGE));
  const page = routeByFile(
    alone
      ? await browser.newPage({ viewport: VIEWPORT, ...options })
      : await (await sharedContext()).newPage()
  );
  if (alone) {
    await keepRecord(page.context());
    if (held) await page.clock.setFixedTime(Date.now());
    return page;
  }
  // Before the navigation, so the first render is the one the test asked for:
  // a component measuring the viewport at mount reads it once.
  for (const [option, apply] of Object.entries(PER_PAGE)) {
    if (option in options) await apply(page, options[option]);
  }
  return page;
}

/**
 * What "this page has finished loading" MEANS, per entry.
 *
 * **A page is ready when its own state says so, never when a duration is up.**
 * `networkidle` cannot answer the question here: it fires 500 ms after the last
 * request settles, and a page whose bundle is still executing has made no
 * request at all — `onMount(calc.load)` has not run, so `loadAll()` has not been
 * called, so there is nothing outstanding to hold the wait open. A fixed sleep
 * after it is a bet on how fast the machine is, and the machine that loses it is
 * a Windows CI runner. Measured under a 10x CPU throttle the app is still on its
 * loading placeholder a second after `networkidle`; at 20x it is still there
 * several seconds later. The tests that type into an input buy themselves that
 * time by accident, which is why the ones that assert immediately are the only
 * ones that ever went red.
 *
 * Each predicate has to prove two things — the client mounted, and the payloads
 * arrived — and the entries differ in which elements can prove them:
 *
 * - **`/`** — the build serves the grid's frame with no cards in it
 *   (`CalcWait.svelte`), so `.m-grid` alone is true of the frozen copy and a
 *   test read it before the mount. The mark `lib/swap.js` sets in the task that
 *   swaps the copy out is what proves the client ran. `.load-fail` is the other
 *   terminal state and belongs in the predicate too: without it a genuine load
 *   failure hangs the wait instead of failing the assertion that was going to
 *   catch it.
 * - **`/how/`, `/market/`, `/credit/` and `/ceni/`** — everything on them IS
 *   prerendered, tables, charts and sources included, so no element proves the
 *   client ran: the frozen copy carries all 23 of `/credit/`'s `.stat` blocks
 *   and their 26 `.src` links, and every assertion would pass reading it. Their
 *   bootstraps keep that copy on screen until the payloads arrive and mark
 *   `#app[data-live]` in the task that swaps it out (`lib/swap.js`), so
 *   the mark is both facts at once; the element half rules out a page that
 *   mounted something else.
 *   `/market/` fills its folded tables a moment later, so it is ready with
 *   them: a check of every cell would pass on tables that have none yet.
 * - **`/sdelka/`, `/obezshteteniya/` and `/naem-ili-pokupka/`** — the method is
 *   prerendered and the calculator is not, so the box they ask for is the
 *   element that proves the client ran, and the mark rules out reading the
 *   build's placeholder.
 * - **`/inflacia/`** — the round sum's answer is prerendered and the box is not,
 *   so the box is what proves the client ran.
 * - **`/vsichko/`** — the list and its figures are prerendered, so only the
 *   mark proves the payloads arrived, as on `/how/`.
 * - **`/kalendar/`** — prerendered whole and fetching nothing, so the mark is
 *   what proves the bundle ran and replaced the frozen copy.
 * - **`/posetiteli/`** — mounted once the counter has answered, so the mark is
 *   both facts, as on `/how/`.
 * - **`/legal/` and `/support/`** — prerendered for the same reason and waited
 *   for the same way. Their prose is assembled from in-repo constants rather
 *   than from a payload, which changes nothing about what a predicate has to
 *   prove: the build already put the documents and the ask inside `#app`, so a
 *   check for a child of `#app` is satisfied before the bundle has run and the
 *   suites below would be asserting against markup frozen at build time —
 *   including the counts that exist to catch a bootstrap that stopped emptying
 *   it, which is exactly the state that reads as green.
 * - **everything else** — `#app` having any child. Every entry the build
 *   prerenders is named above, so a route that falls through to this either has
 *   no prerender (the `noindex` 404) or has just been added without its
 *   predicate.
 */
const READY_BY_ROUTE = {
  "/": () => document.querySelector("#app[data-live] :is(.m-pay, .load-fail)") !== null,
  "/how/": () => document.querySelector("#app[data-live] #basket table") !== null,
  "/market/": () => document.querySelector("#app[data-live] .numbers tbody tr") !== null,
  "/credit/": () => document.querySelector("#app[data-live] main.credit .stat .src") !== null,
  "/salary/": () => document.querySelector("#app[data-live] main.salary #averages") !== null,
  "/obezshteteniya/": () =>
    document.querySelector("#app[data-live] main.benefits #benPay") !== null,
  "/sdelka/": () => document.querySelector("#app[data-live] main.deal #dealPrice") !== null,
  "/naem-ili-pokupka/": () =>
    document.querySelector("#app[data-live] main.rentbuy #rbRent") !== null,
  "/kvadrati/": () => document.querySelector("#app[data-live] main.squares #sqrSum") !== null,
  "/ceni/": () => document.querySelector("#app[data-live] main.prices table.plist") !== null,
  "/evropa/": () => document.querySelector("#app[data-live] main.europe #gdp .plot") !== null,
  "/inflacia/": () => document.querySelector("#app[data-live] main.old #omSum") !== null,
  "/za-decata/": () => document.querySelector("#app[data-live] main.taxback .kids") !== null,
  "/honorar/": () => document.querySelector("#app[data-live] main.contracts #ctrCost") !== null,
  "/vsichko/": () => document.querySelector("#app[data-live] main.dir") !== null,
  "/kalendar/": () => document.querySelector("#app[data-live] main.cal") !== null,
  "/posetiteli/": () => document.querySelector("#app[data-live] main.visits") !== null,
  "/legal/": () =>
    document.readyState === "complete" && document.querySelector("main.legal article") !== null,
  "/support/": () =>
    document.readyState === "complete" && document.querySelector("main.support h1") !== null,
};

/**
 * The predicates above, at both addresses each route is served at.
 *
 * A route's English entry mounts the same component over the same payloads, so
 * what proves it ready is the same element — the two differ in the head tags,
 * the `data-lang` and which half of every string the build left in. Deriving
 * the `/en/` half rather than restating it is what keeps a predicate from being
 * updated on one page and forgotten on the other, which would leave a suite
 * waiting on an element the component stopped rendering and reporting it as a
 * page that never became ready.
 */
export const READY = Object.fromEntries(
  Object.entries(READY_BY_ROUTE).flatMap(([route, ready]) => [
    [route, ready],
    [`/en${route}`, ready],
  ])
);

/** The default: the client put something where the entry left an empty mount. */
const MOUNTED = () => document.querySelector("#app > *") !== null;

/**
 * What the page was doing when its readiness predicate ran out of time.
 *
 * A `waitForFunction` timeout reports that the wait expired and nothing else —
 * its `log` is empty for this call — and the console errors collected since
 * `newPage` go out of scope with the throw. So the bare failure cannot tell a
 * bundle that threw from a request that 404'd, from a document that never
 * finished loading, from a runner that was merely slow, and those want four
 * different answers. The suite that reports it is whichever one happened to
 * hold the page, which is a fifth misleading thing: the failure names a test
 * about a receipt when nothing about the receipt is involved.
 *
 * **Every read here is defensive, and the failure being described is why.**
 * This runs against a page that has already missed one deadline, so the
 * evaluate can hang or reject in its turn. A diagnostic that throws replaces
 * the real error with its own and takes the collected list with it; one that
 * hangs turns a bounded thirty-second failure into a job only the workflow's
 * `timeout-minutes` stops, which is the outcome `ci.yml` argues against at
 * length. Hence the race, and hence a caught rejection becoming part of the
 * message rather than an escape.
 */
async function whyNotReady(page, path, errors) {
  // The timer is held and cleared rather than left to expire. `unref()` is the
  // tempting way to keep a pending timer from holding the process open, and it
  // is wrong here: it lets Node reach an idle loop and exit while this await is
  // still unsettled, so a browser that died — the very case the bound exists
  // for — ends the run with an unsettled-top-level-await code instead of the
  // report. Clearing it on settle bounds the wait AND leaves nothing behind.
  let timer;
  const state = await Promise.race([
    page
      .evaluate(() => {
        const app = document.querySelector("#app");
        return {
          readyState: document.readyState,
          title: document.title,
          mount: app ? `#app has ${app.childElementCount} child element(s)` : "no #app element",
          html: app ? app.innerHTML.replace(/\s+/g, " ").trim().slice(0, 200) : "",
        };
      })
      .catch((e) => ({ unreadable: String(e) })),
    new Promise((resolve) => {
      timer = setTimeout(() => resolve({ unreadable: "the page did not answer in 5s" }), 5000);
    }),
  ]).finally(() => clearTimeout(timer));

  return [
    `${path} never became ready — its predicate stayed false for the whole wait.`,
    `page: ${JSON.stringify(state)}`,
    errors.length
      ? `collected page errors:\n  ${errors.join("\n  ")}`
      : "collected page errors: none, so the bundle did not throw and no request " +
        "failed — a page that had not finished rather than one that broke.",
  ].join("\n");
}

/**
 * Open the calculator with console and page errors collected.
 *
 * The error list is the point of the suite: a component that throws during
 * render leaves the surrounding markup in place, so asserting on elements
 * alone would pass on a page the visitor sees as half-drawn.
 */
export async function openApp(path = "/", context = {}, before = null) {
  const page = await newPage(context);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  // `ERR_ABORTED` is the browser dropping a request because the document that
  // asked for it went away — a reload or a link the TEST followed while the
  // favicon or a lazy chunk was still in flight. Nothing failed there; that is
  // what leaving a page looks like, and every reader does it. Counting it made
  // `assert.deepEqual(errors, [])` a coin toss in whichever test navigated
  // soonest, and which test that is depends on how the machine was loaded:
  // one run in eight on this machine, on the favicon, in the test that stores
  // a language and reloads.
  //
  // A request a test aborts ON PURPOSE reports `ERR_FAILED` instead, so the
  // load-failure state — the one `before` exists to reach — still lands here.
  page.on("requestfailed", (r) => {
    if (r.failure()?.errorText === "net::ERR_ABORTED") return;
    errors.push(`request failed: ${r.url()}`);
  });
  // The one hook that has to run BEFORE the navigation: a `page.route` set
  // afterwards misses the fetches `onMount` has already issued. It exists for
  // the load-failure state, which is a state readers reach and which no suite
  // could open without it — `READY["/"]` has waited on `.load-fail` all along
  // and nothing was able to produce one.
  if (before) await before(page);
  // With scripts off nothing mounts and no predicate can come true: the served
  // page is the page, and a reader without JavaScript has it at `load`.
  if (context.javaScriptEnabled === false) {
    await page.goto(`${origin}${path}`, { waitUntil: "load" });
    return { page, errors };
  }
  await page.goto(`${origin}${path}`, { waitUntil: "domcontentloaded" });
  try {
    await page.waitForFunction(READY[path] ?? MOUNTED);
  } catch (cause) {
    // The wait itself is unchanged: the deadline that fires here is the one
    // that fired before. Raising it would hide the case this exists to name —
    // a page that never mounts is a broken page whatever the budget, and a
    // longer one only postpones the same empty report.
    throw new Error(await whyNotReady(page, path, errors), { cause });
  }
  return { page, errors };
}

/**
 * Run `fn` against a freshly-opened page.
 *
 * One server for the whole file — it is stateless and reading `dist/` twenty
 * times is not the thing worth isolating. Each test gets its OWN page, because
 * they type into the same inputs and `localStorage` carries the language and
 * theme across a reload; the page is where the isolation has to live, and
 * `FRESH_DEVICE` is what makes a page enough of it.
 *
 * `context` reaches Playwright's context options, which is how a test asks for
 * a reader the default page cannot represent — `reducedMotion: "reduce"` is the
 * one in use, because `tokens.css` drops every transition for them and an
 * affordance built out of motion is invisible to that reader while passing
 * every other test in this file. `PER_PAGE` lists the ones a page can be handed
 * directly; anything else gets a context to itself.
 */
export async function withApp(fn, path = "/", context = {}, before = null) {
  const { page, errors } = await openApp(path, context, before);
  try {
    await fn(page, errors);
  } finally {
    await page.close();
  }
}
/**
 * Search `/ceni/`, from whichever entry of its menu the address opened. On a
 * phone the box stands over the long lists alone (`view/prices.js#longList`), so
 * from a short one the way to it is a reader's: «Търси», the first in the menu.
 */
export async function searchPrices(page, query) {
  const box = page.locator("#prc-q");
  if (!(await box.isVisible())) await page.locator("main.prices .seek button").click();
  await box.fill(query);
}

/**
 * The calculator's thirteen rows, wherever they are folded: on a phone they
 * wait behind a button, and a walk over what a page draws would skip them
 * without a word. Nothing on a page or a width that folds none.
 */
export async function openRows(page) {
  const fold = page.locator('button[aria-controls="fit"][aria-expanded="false"]');
  if (await fold.isVisible()) await fold.click();
}

/**
 * The page once nothing on it is still moving or waiting to. The tab bar comes
 * back over the page's last lines a while after the typing ends
 * (`SiteHeader.svelte`), and what is measured before that is measured without it.
 */
export async function settled(page) {
  await page.waitForFunction(async () => {
    const moving = () => document.getAnimations().filter((a) => a instanceof CSSTransition);
    // The end of the bar's wait is what starts its way back, hence more than once.
    while (moving().length) await Promise.all(moving().map((a) => a.finished.catch(() => {})));
    return true;
  });
}

export const skip = !built
  ? "no dist/ — run `npm run build` first"
  : !browser
    ? "no Chromium available to Playwright"
    : false;

/**
 * Release the browser and the server.
 *
 * Registered by each suite file as `test.after(shutdown)` rather than here, so
 * a reader of that file can see that its process cleans up after itself — a
 * hook installed by an import is one nobody remembers is there when a suite
 * starts hanging.
 */
export async function shutdown() {
  await browser?.close();
  site?.server.close();
}
