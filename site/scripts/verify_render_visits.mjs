#!/usr/bin/env node
/**
 * A visit, counted and refused, by the built site in a browser and the built
 * counter behind it.
 *
 * The browser is on `https://vyarno.bg`, answered from `dist/`: the counter
 * asks a request where it came from, and those headers are the browser's to
 * write. What only this can show is that one page opened is one visit whatever
 * is then done on it, that the refusal stops the next page's too, and that the
 * line in the footer arrives without moving anything.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { countIn, shutdown, skip, withApp } from "./render-harness.mjs";
import { d1 } from "./d1-stand-in.mjs";
import { COPY } from "../src/lib/content.js";
import { NOCOUNT_KEY } from "../src/lib/stores.js";
import { API_PATH, dayFrom } from "../src/lib/visit-words.js";
import { sofiaDay } from "../src/lib/view/freshness.js";

test.after(shutdown);

const LIVE = "https://vyarno.bg";
/** A name a person's browser gives: the counter refuses a headless one's. */
const READER = "Mozilla/5.0 (Linux; Android 10; K) Chrome/143.0.0.0 Mobile Safari/537.36";
const TODAY = sofiaDay();

/** Finished days in the counter's own table, oldest first, ending yesterday. */
async function withDays(rows) {
  const db = d1();
  countIn(db);
  // The counter makes its tables on the first request, and this is one.
  await withApp(async (page) => page.evaluate((path) => fetch(path), API_PATH), "/404.html");
  for (const [i, { people, opened = people * 3, short = 0 }] of rows.entries()) {
    await db
      .prepare(
        `INSERT INTO closed (day, people, opened, short, pages, arrivals)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
      )
      .bind(
        dayFrom(TODAY, i - rows.length),
        people,
        opened,
        short,
        JSON.stringify({ calc: Math.round(people * 0.62), salary: Math.round(people * 0.3) }),
        JSON.stringify({
          facebook: Math.round(people / 2),
          direct: people - Math.round(people / 2),
        })
      )
      .run();
  }
  countIn(db);
  return db;
}

/**
 * Run `fn` on the live address, with every request to it answered from `dist/`.
 * `sent` is what the pages posted; `answers(url)` may answer one in its place.
 */
async function live(fn, { answers = () => null, ...context } = {}) {
  const sent = [];
  await withApp(
    async (page, errors) => {
      const local = new URL(page.url()).origin;
      await page.addInitScript(() =>
        Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false })
      );
      await page.route(`${LIVE}/**`, async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (request.method() === "POST") {
          sent.push({
            path: url.pathname,
            body: JSON.parse(request.postData()),
            headers: await request.allHeaders(),
          });
        }
        const instead = answers(request);
        if (instead) return instead(route);
        const response = await route.fetch({ url: `${local}${url.pathname}${url.search}` });
        return route.fulfill({ response });
      });
      await fn(page, sent, errors);
    },
    "/404.html",
    { userAgent: READER, ...context }
  );
}

/** Open a page and give it the time in which it would have sent its count. */
async function open(page, path) {
  await page.goto(`${LIVE}${path}`, { waitUntil: "load" });
  await page.waitForFunction(() => "live" in document.getElementById("app").dataset);
  await page.waitForTimeout(700);
}

test("a page opened is one visit in two words, whatever is done on it", { skip }, async () => {
  const db = await withDays([]);
  await live(async (page, sent) => {
    await open(page, "/?utm_source=x&pay=1850#results");
    assert.deepEqual(
      sent.map(({ path, body }) => [path, body]),
      [[API_PATH, { page: "calc", from: "direct" }]]
    );
    const { headers } = sent[0];
    assert.equal(headers.origin, LIVE, "the counter would refuse it");
    assert.ok(!headers.cookie, "a cookie went with it");
    assert.ok([undefined, `${LIVE}/`].includes(headers.referer), `Referer: ${headers.referer}`);

    await page.locator("#inSalary").fill("1850");
    await page.locator(".explain-band summary").first().click();
    await page.mouse.wheel(0, 2000);
    await page.waitForTimeout(400);
    assert.equal(sent.length, 1, "something done on the page was sent");
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), []);

    await page.locator('footer a[href="/salary/"]').click();
    await page.waitForURL(`${LIVE}/salary/`);
    await page.waitForTimeout(1200);
    assert.deepEqual(sent[1]?.body, { page: "salary", from: "inside" });
  });
  const seen = db.rows("SELECT who FROM seen").map(({ who }) => JSON.parse(who));
  assert.equal(seen.length, 1, "one reader was counted as more than one");
  const [[, opened, arrival]] = Object.values(seen[0]);
  assert.deepEqual([opened, arrival], [2, 4], "two pages, and the way in is the first one's");
});

test("«не ме брой» stops the count here and on every page after it", { skip }, async () => {
  await withDays([{ people: 40 }, { people: 50 }]);
  await live(async (page, sent) => {
    await open(page, "/posetiteli/");
    assert.equal(sent.length, 1);
    const box = page.getByLabel(COPY.visitsNoCount.bg);
    await box.check();
    await open(page, "/ceni/");
    await open(page, "/posetiteli/");
    assert.equal(sent.length, 1, "a device that said no was counted");
    assert.equal(await box.isChecked(), true, "the switch forgot what it was told");
    await box.uncheck();
    assert.equal(
      await page.evaluate((key) => localStorage.getItem(key), NOCOUNT_KEY),
      null,
      "the key outlives the refusal"
    );
    await open(page, "/ceni/");
    assert.equal(sent.length, 2);
  });
});

test("yesterday's line is the last in the footer, and moves nothing", { skip }, async () => {
  await withDays([{ people: 300 }, { people: 412 }]);
  for (const [path, says] of [
    ["/", "Вчера във Вярно: 412 души"],
    ["/en/ceni/", "On Vyarno yesterday: 412 people"],
  ]) {
    await live(async (page) => {
      // Held, so the page is whole before the answer and measured across it.
      let release;
      const held = new Promise((resolve) => (release = resolve));
      await page.route(`${LIVE}${API_PATH}`, async (route) => {
        await held;
        await route.fallback();
      });
      const places = () =>
        page.evaluate(() =>
          [...document.querySelectorAll("footer.site *")]
            .filter((el) => el.getClientRects().length && !el.closest(".visits"))
            .map((el) => Math.round(el.getBoundingClientRect().top + scrollY))
        );
      await open(page, path);
      const line = page.locator("footer.site .visits");
      assert.equal(await line.count(), 0, "a line with no number to print");
      const before = await places();
      release();
      await line.waitFor();
      assert.deepEqual(await places(), before, "the footer moved when the line arrived");
      assert.equal((await line.innerText()).trim(), says);
      const last = await line.evaluate((el) => el === el.parentElement.lastElementChild);
      assert.equal(last, true, "something in the footer is under the line");
    });
  }
});

test("a counter that is off, down or blocked leaves the page as it was", { skip }, async () => {
  for (const [what, instead] of [
    ["off", null],
    ["down", (route) => route.fulfill({ status: 503, body: "{}" })],
    ["blocked", (route) => route.abort("blockedbyclient")],
    ["a page of HTML", (route) => route.fulfill({ status: 200, body: "<!doctype html>" })],
  ]) {
    countIn(null);
    await live(
      async (page, sent, errors) => {
        await open(page, "/kalendar/");
        assert.equal(sent.length, 1, what);
        assert.equal(await page.locator("footer.site .visits").count(), 0, what);
        // A refused request is the browser's own line in the console, not ours.
        const ours = errors.filter((e) => !/Failed to load resource|request failed/.test(e));
        assert.deepEqual(ours, [], what);
      },
      { answers: (request) => (request.url().endsWith(API_PATH) ? instead : null) }
    );
  }
});

const mainText = (page) =>
  page.evaluate(() =>
    document
      .querySelector("main")
      .innerText.replace(/[\u00a0\u202f]/g, " ")
      .replace(/\s+/g, " ")
  );

test("/posetiteli/ prints the counter's numbers, on a phone and a desktop", { skip }, async () => {
  await withDays([{ people: 90, short: 1 }, { people: 640 }, { people: 1 }, { people: 412 }]);
  for (const [path, width, says] of [
    [
      "/posetiteli/",
      360,
      ["412 души вчера,", "Отворени страници: 1236", "Най-много за един ден 640 души,"],
    ],
    ["/en/posetiteli/", 1440, ["412 people yesterday,", "Pages opened: 1,236", "Busiest day 640"]],
  ]) {
    await withApp(
      async (page, errors) => {
        const text = await mainText(page);
        for (const said of says) {
          assert.ok(text.includes(said), `${path} does not say «${said}»: ${text.slice(0, 600)}`);
        }
        // 640, 1 and 412 were counted in full; the 90 was not.
        assert.match(text, /(Средно на ден|On an average day) 351 /);
        const wide = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth
        );
        assert.ok(wide <= 0, `${path} is ${wide}px wider than a ${width}px screen`);
        // The line over the columns says yesterday, the last day that is whole, and
        // a step back from it is the day before.
        const reads = page.locator("main .reads");
        assert.match(await reads.innerText(), /412/);
        await page.locator("main svg.pane").focus();
        await page.keyboard.press("ArrowLeft");
        assert.match(await reads.innerText(), /\b1 (човек|person)/);
        assert.deepEqual(errors, []);
      },
      path,
      { viewport: { width, height: 844 } }
    );
  }
});

test("before there is a number /posetiteli/ says why in a sentence", { skip }, async () => {
  for (const [db, says] of [
    [null, COPY.visitsOff],
    [d1(), COPY.visitsNew],
  ]) {
    countIn(db);
    for (const lang of ["bg", "en"]) {
      await withApp(
        async (page, errors) => {
          const text = await mainText(page);
          assert.ok(text.includes(says[lang]), text.slice(0, 300));
          assert.equal(await page.locator("main svg.pane").count(), 0, "a chart of nothing");
          assert.ok(text.includes(COPY.visitsNoCount[lang]), "the switch is gone");
          assert.deepEqual(errors, []);
        },
        lang === "bg" ? "/posetiteli/" : "/en/posetiteli/"
      );
    }
  }
  countIn(null);
});
