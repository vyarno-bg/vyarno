#!/usr/bin/env node
/**
 * Verification for `src/lib/analytics.js`: what a browser sends to be counted,
 * and every case in which it sends nothing.
 *
 * P1 does not survive a third field, and this module is the one place on any
 * page that posts anything, so the request itself is held here to two words.
 * What the counter does with them is `verify_visits.mjs`'s, and that a real
 * browser sends the same is `verify_render_visits.mjs`'s.
 *
 * The privacy notice describes this request word for word, in both languages.
 * The last tests hold it to the constants the code runs on.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative, sep } from "node:path";
import { get } from "svelte/store";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, "..", "src");

// Before the module: `stores.js` asks for the device's storage as it loads.
const kept = new Map();
globalThis.localStorage = {
  getItem: (key) => kept.get(key) ?? null,
  setItem: (key, value) => kept.set(key, String(value)),
  removeItem: (key) => kept.delete(key),
};

const { MEASURED_HOST, lastDay, startAnalytics } = await import("../src/lib/analytics.js");
const { NOCOUNT_KEY, notCounted, setNotCounted } = await import("../src/lib/stores.js");
const { API_PATH, ARRIVALS, INSIDE } = await import("../src/lib/visit-words.js");
const { DOCS } = await import("../src/lib/legal.js");
const { COPY } = await import("../src/lib/content.js");
const { blankComments } = await import("./live-copy.mjs");

/** As much of a window as the module asks for, and what it sent. */
function browser({
  address = "https://vyarno.bg/",
  referrer = "",
  webdriver = false,
  readyState = "complete",
  prerendering = false,
  answer = () => ({ ok: true, json: async () => ({ counting: true, last: null }) }),
} = {}) {
  const sent = [];
  const waiting = {};
  const listen = (event, fn) => (waiting[event] = fn);
  return {
    sent,
    fire: (event) => waiting[event]?.(),
    location: new URL(address),
    navigator: { webdriver },
    document: { referrer, readyState, prerendering, addEventListener: listen },
    addEventListener: listen,
    requestIdleCallback: (fn) => fn(),
    fetch: async (url, init) => {
      sent.push({ url, ...init });
      return answer();
    },
  };
}

test("a visit is two words to our own address, and nothing beside them", () => {
  const win = browser({
    address: "https://vyarno.bg/en/credit/?rate=2.75&net=1500#loan",
    referrer: "https://l.facebook.com/l.php?u=https%3A%2F%2Fvyarno.bg&h=secret",
  });
  assert.equal(startAnalytics(win), true);
  assert.deepEqual(win.sent, [
    {
      url: API_PATH,
      method: "POST",
      body: '{"page":"credit","from":"facebook"}',
      // The page's own address has the reader's query in it, so the browser is
      // told to send the origin alone as the Referer.
      referrerPolicy: "origin",
      credentials: "omit",
      keepalive: true,
    },
  ]);
  assert.ok(API_PATH.startsWith("/"), "the count leaves for somebody else's address");
});

test("it counts on the live site and on nothing else", () => {
  for (const address of [
    "http://localhost:5173/",
    "http://127.0.0.1:4173/",
    "http://192.168.1.20:5173/",
    "https://vyarno.pages.dev/",
    "https://vyarno.bg.example.com/",
    "https://www.vyarno.bg/",
  ]) {
    const win = browser({ address });
    assert.equal(startAnalytics(win), false, `${address} is somebody working on the site`);
    assert.deepEqual(win.sent, []);
  }
  assert.equal(MEASURED_HOST, "vyarno.bg");
});

test("an automated browser and a page off the list send nothing", () => {
  for (const win of [
    browser({ webdriver: true }),
    browser({ address: "https://vyarno.bg/no-such-page" }),
    browser({ address: "https://vyarno.bg/wp-login.php" }),
  ]) {
    assert.equal(startAnalytics(win), false);
    assert.deepEqual(win.sent, []);
  }
});

test("a device that said no is not counted, from the press on", () => {
  assert.equal(kept.size, 0, "arriving wrote something to the device");
  const loading = browser({ readyState: "interactive" });
  assert.equal(startAnalytics(loading), true);

  setNotCounted(true);
  assert.equal(get(notCounted), true);
  assert.deepEqual([...kept.keys()], [NOCOUNT_KEY]);
  loading.fire("load");
  assert.deepEqual(loading.sent, [], "a count already waiting went out after the press");
  const next = browser();
  assert.equal(startAnalytics(next), false);
  assert.deepEqual(next.sent, []);

  setNotCounted(false);
  assert.equal(kept.size, 0, "pressing back must leave no key behind");
  assert.equal(startAnalytics(browser()), true);
});

test("the count waits for the page, and for a page prepared but not opened", () => {
  const loading = browser({ readyState: "loading" });
  startAnalytics(loading);
  assert.deepEqual(loading.sent, [], "the count competed with the page for the network");
  loading.fire("load");
  assert.equal(loading.sent.length, 1);

  const prepared = browser({ prerendering: true });
  startAnalytics(prepared);
  assert.deepEqual(prepared.sent, [], "a page nobody has looked at was counted");
  prepared.fire("prerenderingchange");
  assert.equal(prepared.sent.length, 1);
});

test("the answer is yesterday, and any other answer is silence", async () => {
  const settle = () => new Promise((done) => setImmediate(done));
  const last = { day: "2026-12-21", people: 412, short: false };
  startAnalytics(
    browser({ answer: () => ({ ok: true, json: async () => ({ counting: true, last }) }) })
  );
  await settle();
  assert.deepEqual(get(lastDay), last);

  lastDay.set(null);
  for (const answer of [
    () => ({ ok: true, json: async () => ({ counting: false }) }),
    () => ({ ok: false, status: 503, json: async () => ({ error: "…", last }) }),
    () => ({
      ok: true,
      json: async () => {
        throw new SyntaxError("a page, not JSON");
      },
    }),
    () => {
      throw new TypeError("Failed to fetch");
    },
  ]) {
    startAnalytics(browser({ answer }));
    await settle();
    assert.equal(get(lastDay), null);
  }
});

/** Every module and component under `src/`, comments blanked. */
function sources(dir = SRC) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "worker" ? [] : sources(path);
    return /\.(js|svelte)$/.test(entry.name)
      ? [[relative(SRC, path).replaceAll(sep, "/"), blankComments(readFileSync(path, "utf8"))]]
      : [];
  });
}

test("no other code on any page sends anything", () => {
  // Every way a page can hand something over without a reader following a link.
  const SENDS =
    /["'`](?:POST|PUT|PATCH)["'`]|sendBeacon|XMLHttpRequest|WebSocket|EventSource|new Image\(/g;
  const found = (pattern) =>
    sources().flatMap(([file, text]) =>
      [...text.matchAll(pattern)].map(([call]) => `${file}: ${call}`)
    );
  assert.deepEqual(
    found(SENDS),
    ['lib/analytics.js: "POST"', "lib/photo.js: new Image("],
    "P1 leaves one request a page may post, and it is the visit's two words. A " +
      "second one is where a salary, a rent or a basket could leave the device."
  );
  assert.deepEqual(
    found(/\bfetch\(/g),
    ["lib/analytics.js: fetch(", "lib/analytics.js: fetch(", "lib/data.js: fetch("],
    "a new fetch: its address is a second place a figure could be put"
  );
  // The image a picture is drawn from is written into its own address, which is
  // no address at all, so it asks nobody for anything.
  assert.deepEqual(
    sources().flatMap(([file, text]) =>
      [...text.matchAll(/\.src\s*=\s*([^$;]*)/g)].map(([, from]) => `${file}: ${from}`)
    ),
    ["lib/photo.js: `data:image/svg+xml,"],
    "an image given an address in script is a request with whatever is in it"
  );
});

const privacy = (lang) =>
  DOCS.find((d) => d.id === "privacy")
    .sections.flatMap((s) => [s.h[lang], ...s.p.map((p) => p[lang])])
    .join("\n");

test("the notice names the page, the switch and every word for where from", () => {
  const words = {
    bg: ["Facebook", "Google", "друг сайт", "направо", "друга страница от този сайт"],
    en: ["Facebook", "Google", "another site", "directly", "another page of this site"],
  };
  for (const lang of ["bg", "en"]) {
    assert.equal(words[lang].length, [...ARRIVALS, INSIDE].length, "a word the notice lacks");
    for (const claim of [
      `${MEASURED_HOST}${API_PATH}`,
      NOCOUNT_KEY,
      // As the page prints them, so a reader sent there finds what they were told.
      COPY.visitsH1[lang],
      COPY.visitsNoCount[lang],
      ...words[lang],
    ]) {
      assert.ok(privacy(lang).includes(claim), `the ${lang} notice does not say «${claim}»`);
    }
  }
});

test("the notice says what the fingerprint is made of, when it goes, and what outlives it", () => {
  // Each is a thing `src/worker/visits.js` does or the host does to it, and the
  // last is the one a shorter notice would leave out.
  const claims = {
    bg: [/IP адреса/, /версията на браузъра/, /след полунощ/, /се изтриват/, /последните 7 дни/],
    en: [/IP address/, /version of your browser/, /after midnight/, /are deleted/, /last 7 days/],
  };
  for (const [lang, patterns] of Object.entries(claims)) {
    for (const claim of patterns) assert.match(privacy(lang), claim);
  }
  // Whoever comes to look for a hole in the site reads this file and not the
  // notice, and is told what there is to take.
  const policy = readFileSync(join(SRC, "..", "..", "SECURITY.md"), "utf8").replace(/\s+/g, " ");
  for (const claim of [
    /our own Worker in our own database/,
    /salted fingerprint/,
    /IP address and the browser's name go into the fingerprint and are not stored/,
    /deleted by the first visit after midnight/,
    /restore copies hold them for up to 7 days/,
  ]) {
    assert.match(policy, claim);
  }
});
