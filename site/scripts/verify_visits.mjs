/**
 * The visit counter, run as the host runs it: a request in, a response out,
 * SQLite behind it.
 *
 * Two promises are held here and nowhere else. The one to the reader: what is
 * kept cannot name anybody, and is gone the next day. The one about the
 * numbers: a day that was not wholly counted never reads as one that was.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  API_PATH,
  ARRIVALS,
  COUNTED_PAGES,
  arrivalWord,
  pageWord,
} from "../src/lib/visit-words.js";
import { DIRECTORY, TOOLS } from "../src/lib/nav.js";
import { CEILING, LONGEST, PER_PERSON, SAMPLE, network, per100 } from "../src/worker/visits.js";
import { d1 } from "./d1-stand-in.mjs";
import { countingVerdict, servedJson } from "./live-site.mjs";

const URL_ = `https://vyarno.bg${API_PATH}`;
const PHONE = "Mozilla/5.0 (Linux; Android 10; K) Chrome/143.0.0.0 Mobile Safari/537.36";
const LAPTOP = "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0";
const at = (iso) => Date.parse(iso);
/** Noon in Sofia, in winter. */
const NOON = at("2026-12-22T10:00:00Z");
const DAY = 86_400_000;
const never = () => 1;

let copies = 0;
/**
 * A counter of its own over a database: a fresh copy of the module, because
 * the host runs many copies and each remembers the day it has open.
 */
async function counter(db = d1()) {
  const { answer } = await import(`../src/worker/visits.js?copy=${++copies}`);
  const ask = async (request, now, random) => {
    const response = await answer(request, { VISITS: db }, { now, random });
    const body = response.status === 204 ? null : await response.json();
    return { status: response.status, headers: response.headers, body };
  };
  return {
    db,
    get: (now = NOON, random = never) => ask(new Request(URL_), now, random),
    post: (visit = {}, now = NOON, random = never) => ask(posting(visit), now, random),
  };
}

const posting = ({ ip = "203.0.113.7", ua = PHONE, page = "calc", from = "direct", ...rest }) =>
  new Request(URL_, {
    method: "POST",
    headers: {
      "User-Agent": ua,
      "CF-Connecting-IP": ip,
      Origin: "https://vyarno.bg",
      ...rest.headers,
    },
    body: rest.body ?? JSON.stringify({ page, from }),
  });

/** Everything the database holds, as one string to look for a person in. */
const everything = (db) =>
  JSON.stringify(
    ["counting", "seen", "closed", "spent"].map((table) => db.rows(`SELECT * FROM ${table}`))
  );

test("with no database it says counting has not started, and is not an error", async () => {
  const { answer } = await import("../src/worker/visits.js");
  for (const request of [new Request(URL_), posting({})]) {
    const response = await answer(request, {});
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { counting: false });
  }
});

test("one person is one person however many pages they open", async () => {
  const { post, get } = await counter();
  await post({ page: "calc" });
  await post({ page: "salary" });
  await post({ page: "salary" });
  const { today } = (await get()).body;
  assert.equal(today.people, 1);
  assert.equal(today.opened, 3);
});

test("another network or another browser is another person, and a new IPv6 suffix is not", async () => {
  const { post, get } = await counter();
  await post({ ip: "2a01:5a8:300:1::1" });
  await post({ ip: "2a01:5a8:300:1:9c2f:11ff:fe00:7" });
  assert.equal((await get(NOON)).body.today.people, 1);
  await post({ ip: "2a01:5a8:300:2::1" });
  await post({ ip: "2a01:5a8:300:1::1", ua: LAPTOP });
  assert.equal((await get(NOON + DAY / 24)).body.today.people, 3);
  assert.equal(network("2001:db8::7"), "2001:db8:0:0");
  assert.equal(network("203.0.113.7"), "203.0.113.7");
});

test("nothing kept names a person, and what tells them apart is gone the next day", async () => {
  const { db, post } = await counter();
  await post({ ip: "203.0.113.7", from: "facebook" });
  const during = everything(db);
  for (const trace of ["203.0.113", "Mozilla", "Android", "Chrome"]) {
    assert.ok(!during.includes(trace), `the database holds «${trace}»`);
  }
  const [{ salt }] = db.rows("SELECT salt FROM counting");
  const [{ who }] = db.rows("SELECT who FROM seen");
  const [key] = Object.keys(JSON.parse(who));
  assert.match(salt, /^[0-9a-f]{64}$/);

  // The first request after midnight in Sofia, which is 22:00 UTC in winter.
  await post({ ip: "203.0.113.7" }, at("2026-12-22T22:00:01Z"));
  const after = everything(db);
  assert.ok(!after.includes(salt), "yesterday's salt outlived the day");
  assert.ok(!after.includes(key), "yesterday's hash outlived the day");
  assert.deepEqual(
    db.rows("SELECT day, people, opened, pages, arrivals FROM closed").map((row) => ({ ...row })),
    [{ day: "2026-12-22", people: 1, opened: 1, pages: '{"calc":1}', arrivals: '{"facebook":1}' }]
  );
});

test("the day turns at midnight in Sofia, not in Greenwich", async () => {
  const { post, get } = await counter();
  await post({}, at("2026-12-22T21:59:00Z"));
  await post({}, at("2026-12-22T22:01:00Z"));
  const { days, today } = (await get(at("2026-12-22T22:02:00Z"))).body;
  assert.deepEqual([days.map((d) => d.day), today.day], [["2026-12-22"], "2026-12-23"]);
});

test("a day is whole only if the day before it was counted too", async () => {
  const { post, get } = await counter();
  await post({}, NOON);
  await post({}, NOON + DAY);
  // Nobody on the 24th, so the counter may have been off for part of the 25th.
  await post({}, NOON + 3 * DAY);
  await post({}, NOON + 4 * DAY);
  const { days, since } = (await get(NOON + 4 * DAY)).body;
  assert.deepEqual(
    days.map((d) => [d.day, d.short]),
    [
      ["2026-12-22", true],
      ["2026-12-23", false],
      ["2026-12-25", true],
    ],
    "the day with no count must be missing, never a zero"
  );
  assert.equal(since, "2026-12-22");
});

test("a count answers with yesterday, so the footer asks nothing of its own", async () => {
  const { post } = await counter();
  assert.deepEqual((await post()).body, { counting: true, last: null });
  await post({ ip: "203.0.113.8" });
  const { last } = (await post({}, NOON + DAY)).body;
  assert.deepEqual(last, { day: "2026-12-22", people: 2, short: true });
});

test("two copies that both see midnight first agree on one salt and one total", async () => {
  const db = d1();
  const [one, two] = [await counter(db), await counter(db)];
  await one.post();
  await Promise.all([one.post({}, NOON + DAY), two.post({}, NOON + DAY)]);
  const { days, today } = (await two.get(NOON + DAY)).body;
  assert.equal(days[0].people, 1);
  assert.equal(today.people, 1, "the same person was hashed with two salts");
});

test("a copy that slept through midnight cannot write into a day that is over", async () => {
  const db = d1();
  const [awake, asleep] = [await counter(db), await counter(db)];
  await asleep.post();
  await awake.post({}, NOON + DAY);
  await asleep.post({ ip: "203.0.113.9" }, NOON + 60_000);
  assert.equal(db.rows("SELECT count(*) AS n FROM seen WHERE day = '2026-12-22'")[0].n, 0);
});

test("only a page of the live site, open in a person's browser, is counted", async () => {
  const { db, post } = await counter();
  const refused = [
    { headers: { Origin: "https://c57863e5.vyarno.pages.dev" } },
    { headers: { Origin: "https://example.com" } },
    { headers: { Origin: "null" } },
    { headers: { "Sec-Fetch-Site": "cross-site" } },
    { ua: "" },
  ];
  for (const visit of refused) assert.equal((await post(visit)).status, 403, JSON.stringify(visit));
  // A crawler did what the page told it to, so it is not counted and not refused.
  for (const ua of [
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/143.0.0.0 Safari/537.36",
    "Mozilla/5.0 (compatible; YandexBot/3.0)",
  ])
    assert.equal((await post({ ua })).status, 204, ua);
  assert.equal(db.written, 0, "a refused count reached the database");
  // A make of phone sold here, which is not a bot.
  assert.equal((await post({ ua: PHONE.replace("; K", "; CUBOT X70") })).status, 200);
});

test("a count is two words off the lists, and nothing else gets in", async () => {
  const { db, post } = await counter();
  const refused = [
    JSON.stringify({ page: "/?s=1500", from: "direct" }),
    JSON.stringify({ page: "calc", from: "https://example.com/private" }),
    JSON.stringify({ page: "calc" }),
    JSON.stringify("calc"),
    "null",
    "calc",
    "",
    // Two good words and a parcel: anybody can post, so length is refused too.
    JSON.stringify({ page: "calc", from: "direct", more: "x".repeat(LONGEST) }),
  ];
  for (const body of refused) assert.equal((await post({ body })).status, 400, body);
  const declared = { headers: { "Content-Length": String(LONGEST + 1) } };
  assert.equal((await post(declared)).status, 400, "a long body was read before it was refused");
  assert.equal(db.written, 0);
  // A word it was not asked for is dropped, not kept.
  await post({ body: JSON.stringify({ page: "calc", from: "direct", salary: "1500.77" }) });
  assert.ok(!everything(db).includes("1500.77"));
});

test("how a person arrived is how they first arrived from outside", async () => {
  const { post, get } = await counter();
  await post({ from: "facebook" });
  await post({ from: "inside", page: "credit" });
  await post({ ip: "203.0.113.8", from: "google" });
  await post({ ip: "203.0.113.9", from: "inside" });
  const { arrivals, pages } = (await get(NOON + DAY)).body;
  assert.deepEqual(arrivals, { facebook: 33.3, google: 33.3, direct: 33.3 });
  assert.deepEqual(pages, { calc: 100, credit: 33.3 });
});

test("a page's share is of the days' people, so a big day counts for its size", () => {
  const day = (people, calc) => ({ people, pages: JSON.stringify({ calc }) });
  assert.deepEqual(per100([day(300, 300), day(100, 0)], "pages"), { calc: 75 });
  assert.deepEqual(per100([], "pages"), {});
});

test("today's running count is read again twice an hour and no oftener", async () => {
  const { post, get } = await counter();
  await post();
  assert.equal((await get(NOON)).body.today.people, 1);
  await post({ ip: "203.0.113.8" });
  const quoted = (await get(NOON + 29 * 60_000)).body.today;
  assert.deepEqual(
    [quoted.people, quoted.at],
    [1, NOON],
    "the count must keep the time it was true"
  );
  assert.equal((await get(NOON + 31 * 60_000)).body.today.people, 2);
});

test("a day the database refused a write in is marked, once it answers again", async () => {
  const { db, post, get } = await counter();
  await post({}, NOON);
  await post({}, NOON + DAY);
  db.down = true;
  assert.equal((await post({}, NOON + DAY)).status, 503);
  assert.equal((await get(NOON + DAY)).status, 503);
  db.down = false;
  await post({}, NOON + DAY);
  assert.equal((await get(NOON + DAY)).body.today.short, true);
});

test("at its own ceiling it stops writing and calls the day incomplete", async () => {
  const { db, post, get } = await counter();
  await post({}, NOON);
  await post({}, NOON + DAY);
  // A sampled request stands for the ones between it and the last.
  await post({}, NOON + DAY, () => 0);
  assert.equal(db.rows("SELECT n FROM spent")[0].n, SAMPLE);
  const before = db.rows("SELECT who FROM seen");
  db.prepare("UPDATE spent SET n = ?1").bind(CEILING).run();
  const stopped = await post({ ip: "203.0.113.99" }, NOON + DAY);
  assert.equal(stopped.body.last.people, 1, "yesterday is still told");
  assert.deepEqual(db.rows("SELECT who FROM seen"), before);
  assert.equal((await get(NOON + DAY)).body.today.short, true);
  // The host's limits start again at midnight UTC, inside the next Sofia day.
  await post({ ip: "203.0.113.99" }, at("2026-12-24T00:00:01Z"));
  assert.equal((await get(at("2026-12-24T00:00:02Z"))).body.today.people, 1);
});

test("a busy day fits the free plan, and the ceiling is under it", async () => {
  // The limits as the host documents them (docs/visits.md): 100,000 requests to
  // a function and 100,000 rows written, each per UTC day.
  const FREE = 100_000;
  const { db, post } = await counter();
  const people = 600;
  await post();
  const start = db.written;
  for (let i = 0; i < people; i++) {
    const visit = { ip: `198.51.${i >> 8}.${i & 255}` };
    await post(visit);
    await post({ ...visit, page: "credit", from: "inside" });
  }
  assert.equal(db.written - start, 2 * people, "an opened page must cost one row");

  const closing = db.written;
  await post({}, NOON + DAY);
  // Its people, its salt and its totals; the new day's salt and first person.
  assert.ok(db.written - closing <= 256 + 1 + 1 + 2, `closing wrote ${db.written - closing} rows`);

  assert.ok(30_000 * 3 <= CEILING, "30 000 people at three pages each must be counted");
  // The estimate is a sample, so allow it to be three standard deviations out.
  const out = 3 * Math.sqrt(CEILING * SAMPLE);
  assert.ok(CEILING + out + CEILING / SAMPLE + 260 <= FREE, "the ceiling is over the limit");
});

test("one tab cannot run the opened pages up", async () => {
  const { post, get } = await counter();
  for (let i = 0; i < PER_PERSON + 5; i++) await post();
  assert.equal((await get()).body.today.opened, PER_PERSON);
});

test("what it answers is never cached, indexed or sniffed", async () => {
  // `public/_headers` reaches files, and this is not one.
  const { headers } = await (await counter()).get();
  assert.equal(headers.get("cache-control"), "no-store");
  assert.equal(headers.get("x-robots-tag"), "noindex");
  assert.equal(headers.get("x-content-type-options"), "nosniff");
  assert.match(headers.get("content-type"), /^application\/json/);
});

test("only the counter's address reaches it, and any other is a file", async () => {
  const routes = JSON.parse(
    readFileSync(new URL("../public/_routes.json", import.meta.url), "utf8")
  );
  assert.deepEqual(routes, { version: 1, include: [API_PATH], exclude: [] });
  const worker = await import("../src/worker/index.js");
  assert.deepEqual(Object.keys(worker), ["default"], "the host takes every export for a handler");
  const env = { ASSETS: { fetch: async () => new Response("a file") } };
  const page = await worker.default.fetch(new Request("https://vyarno.bg/ceni/"), env);
  assert.equal(await page.text(), "a file");
  const own = await worker.default.fetch(new Request(URL_), env);
  assert.deepEqual(await own.json(), { counting: false });
});

test("an address becomes a page's word in either language, or none", () => {
  for (const { id, path } of COUNTED_PAGES) {
    if (!path) continue;
    assert.equal(pageWord(path), id);
    assert.equal(pageWord(path === "/" ? "/en/" : `/en${path}`), id);
  }
  assert.equal(pageWord("/market/varna/"), "cities");
  assert.equal(pageWord("/en/market/stara-zagora/index.html"), "cities");
  for (const other of ["/404.html", "/wp-login.php", "/market", "/ceni/x/", "/en/en/", ""]) {
    assert.equal(pageWord(other), null, other);
  }
});

test("every page the menu opens is one the counter has a word for", () => {
  // A page with no word sends nothing: its readers are missing from the day's
  // people, and one who goes on from it is booked as having come from nowhere.
  for (const { id, href } of [...TOOLS, DIRECTORY]) {
    assert.ok(pageWord(href.split("#")[0]), `${href} («${id}») is opened and never counted`);
  }
});

test("a referrer becomes one of the words, and its address goes no further", () => {
  const from = (address) => arrivalWord(address, "vyarno.bg");
  const facebook = ["https://l.facebook.com/l.php?u=x", "https://m.facebook.com/"];
  const google = ["https://www.google.com/", "https://www.google.bg/", "https://google.co.uk/"];
  facebook.push("android-app://com.facebook.katana/");
  google.push("android-app://com.google.android.googlequicksearchbox/");
  for (const address of facebook) assert.equal(from(address), "facebook", address);
  for (const address of google) assert.equal(from(address), "google", address);
  assert.equal(from(""), "direct");
  assert.equal(from("https://vyarno.bg/?s=1500"), "inside");
  for (const address of [
    "https://notfacebook.com/",
    "https://google.example.com/",
    "https://duckduckgo.com/",
    "https://vyarno.bg.example.com/",
  ]) {
    assert.equal(from(address), "other", address);
  }
  assert.ok(!ARRIVALS.includes("inside"));
});

test("the daily check goes red when counting stops, and on no working day", async () => {
  const said = [];
  const asked = (body) => {
    const { ok, lines } = countingVerdict(body);
    said.push(lines.join("\n"));
    return ok;
  };
  assert.equal(asked({ counting: false }), false);
  assert.match(said.at(-1), /VISITS/, "a missing database is not named");

  const { post, get } = await counter();
  const morning = at("2026-12-23T05:20:00Z");
  assert.equal(asked((await get()).body), true, "red on the day counting began");
  await post();
  assert.equal(asked((await get(morning)).body), true, "red after a day with a reader");
  assert.match(said.at(-1), /2026-12-22: people 1, .*not counted in full/);

  // The database is up and the check itself keeps closing days: nobody is sent.
  assert.equal(asked((await get(morning + DAY)).body), false, "a day of nobody passed");
  assert.match(said.at(-1), /Nobody was counted on 2026-12-23/);
  assert.equal(asked((await get(morning + 5 * DAY)).body), false, "days with no row passed");
});

test("the daily check asks three times, then says why it could not look", async () => {
  let asks = 0;
  const down = async () => {
    asks += 1;
    return new Response("{}", { status: 503, headers: { "cf-mitigated": "challenge" } });
  };
  await assert.rejects(servedJson(URL_, { fetch: down, wait: 0 }), /HTTP 503.*challenge/);
  assert.equal(asks, 3);
  const back = async () => (asks++ < 4 ? down() : new Response('{"counting":true}'));
  assert.deepEqual(await servedJson(URL_, { fetch: back, wait: 0 }), { counting: true });
});
