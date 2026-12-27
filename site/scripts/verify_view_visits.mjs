#!/usr/bin/env node
/**
 * What `/posetiteli/` and the footer's line say of the counter's answer.
 *
 * Every wrong page here reads as a right one: a month's people nobody counted,
 * a zero for a day the counter was down, half a day called a whole one, a
 * number called yesterday's that is from last week.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  clockInSofia,
  columnRead,
  footerLine,
  outOf100,
  people,
  visitsPage,
} from "../src/lib/view/visits.js";
import { COPY } from "../src/lib/content.js";
import { ARRIVALS, COUNTED_PAGES, DAYS_SHOWN, dayFrom } from "../src/lib/visit-words.js";

const TODAY = "2026-12-22";
const day = (back, n, over = {}) => ({
  day: dayFrom(TODAY, -back),
  people: n,
  opened: n * 3,
  short: false,
  ...over,
});
/** An answer with the given finished days, oldest first. */
const answer = (days, over = {}) => ({
  counting: true,
  since: days[0]?.day ?? TODAY,
  today: {
    day: TODAY,
    people: 187,
    opened: 420,
    short: false,
    at: Date.parse("2026-12-22T12:30:00Z"),
  },
  days,
  pages: { calc: 62.4, legal: 0.4 },
  arrivals: { facebook: 48, direct: 30.5 },
  ...over,
});

test("each thing the counter can answer is said as itself", () => {
  assert.equal(visitsPage(undefined).state, "wait", "the build has no answer to call a failure");
  assert.equal(visitsPage(null).state, "failed");
  assert.equal(visitsPage({ counting: false }).state, "off");
  assert.equal(visitsPage(answer([])).state, "new");
  assert.equal(visitsPage(answer([day(1, 5)])).state, "numbers");
});

test("the big number is yesterday's, and says so only when it is", () => {
  const page = visitsPage(answer([day(2, 300), day(1, 412)]));
  assert.equal(page.last.people, 412);
  assert.equal(page.lastIsYesterday, true);
  const gap = visitsPage(answer([day(3, 300)]));
  assert.equal(gap.last.people, 300);
  assert.equal(gap.lastIsYesterday, false, "a day three back is called yesterday");
});

test("no number on the page is days of people added up", () => {
  const { summary } = visitsPage(answer([day(3, 100), day(2, 400), day(1, 250)]));
  assert.deepEqual(summary, {
    average: 250,
    best: day(2, 400),
    opened: 2250,
    short: false,
    from: "2026-12-19",
    to: "2026-12-21",
  });
});

test("a day not counted in full is «поне», and is left out of the average", () => {
  const partial = day(3, 40, { short: true });
  const page = visitsPage(answer([partial, day(2, 200), day(1, 400)]));
  assert.equal(page.summary.average, 300);
  assert.equal(page.summary.short, true, "the pages opened are at least, not exactly");
  assert.equal(page.hasShort, true);
  assert.equal(people(partial, "bg"), "поне 40 души");
  assert.equal(people(partial, "en"), "at least 40 people");
  const young = visitsPage(answer([partial, day(1, 400)]));
  assert.equal(young.summary.average, null, "one whole day is called an average");
});

/** A column's reading as one sentence. */
const said = (column) => {
  const { when, values, aside } = columnRead(column, "bg");
  return `${when}: ${values.map((v) => v.text).join(" ")}${aside ? `. ${aside}` : ""}`;
};

test("a day with no count is a gap that says so, never a zero", () => {
  const page = visitsPage(answer([day(4, 100), day(1, 250)]));
  const at = page.drawn.findIndex((column) => column.day === "2026-12-20");
  assert.equal(page.drawn[at].people, null);
  assert.equal(said(page.drawn[at]), "20 декември: не е броено");
  assert.equal(said(day(2, 0)), "20 декември: 0 души. Отворени страници: 0");
});

test("the columns run to today, and today is marked as still running", () => {
  const full = visitsPage(
    answer(Array.from({ length: DAYS_SHOWN }, (_, i) => day(DAYS_SHOWN - i, 10 + i)))
  );
  assert.equal(full.drawn.length, DAYS_SHOWN + 1);
  assert.equal(full.drawn[0].day, dayFrom(TODAY, -DAYS_SHOWN));
  assert.equal(full.drawn.at(-1).running, true);
  assert.equal(full.drawn.filter((column) => column.running).length, 1);
  assert.equal(said(full.drawn.at(-1)), "днес, 14:30: 187 души. Отворени страници: 420");
  // Three days old, it still draws two weeks, or three columns fill the plot.
  assert.equal(visitsPage(answer([day(2, 5), day(1, 9)])).drawn.length, 14);
  // Older than the window, it draws the window and no more.
  const old = visitsPage(answer([day(30, 5), day(1, 9)], { since: "2026-01-01" }));
  assert.equal(old.drawn.length, DAYS_SHOWN + 1);
});

test("the axis is labelled in whole people and holds the tallest column", () => {
  for (const most of [0, 1, 3, 7, 9, 23, 412, 29_870]) {
    const { axis } = visitsPage(answer([day(1, most)], { today: { ...day(0, 0), at: 0 } }));
    assert.ok(axis.max >= most && axis.min === 0, `${most}: ${axis.min} to ${axis.max}`);
    assert.ok(axis.values.length > 1, `${most}: one label is no scale`);
    assert.ok(axis.values.every(Number.isInteger), `${most}: ${axis.values}`);
  }
});

test("one person is «човек», in both languages", () => {
  assert.equal(people({ people: 1 }, "bg"), "1 човек");
  assert.equal(people({ people: 1 }, "en"), "1 person");
  assert.equal(people({ people: 2 }, "bg"), "2 души");
  assert.equal(people({ people: 21 }, "en"), "21 people");
});

test("the clock is Bulgaria's, whatever zone the reader is in", () => {
  assert.equal(clockInSofia(Date.parse("2026-12-22T22:05:00Z")), "00:05");
  assert.equal(clockInSofia(Date.parse("2026-07-01T09:00:00Z")), "12:00");
});

test("a share of almost nobody is «под 1», and nobody is 0", () => {
  assert.equal(outOf100(0.4, "bg"), "под 1");
  assert.equal(outOf100(0, "bg"), "0");
  assert.equal(outOf100(62.4, "en"), "62");
});

test("every page the counter knows has a name and an address here", () => {
  for (const { id } of COUNTED_PAGES) {
    const { pages } = visitsPage(answer([day(1, 900)], { pages: { [id]: 50 } }));
    assert.equal(pages.length, 1, `«${id}» is counted and has no name on the page`);
    assert.ok(pages[0].label.bg && pages[0].label.en && /^\//.test(pages[0].href), id);
  }
  const all = Object.fromEntries(COUNTED_PAGES.map(({ id }, i) => [id, i + 1]));
  const { pages } = visitsPage(answer([day(1, 900)], { pages: all }));
  assert.equal(pages[0].id, COUNTED_PAGES.at(-1).id, "the most opened is not first");
  assert.equal(pages.length, 8);
});

test("every way in is listed, the ones nobody took as nobody", () => {
  const { arrivals } = visitsPage(answer([day(1, 900)]));
  assert.deepEqual(
    arrivals.map(({ id, share }) => [id, share]),
    [
      ["facebook", 48],
      ["direct", 30.5],
      ["google", 0],
      ["other", 0],
    ]
  );
  assert.equal(arrivals.length, ARRIVALS.length);
});

test("«от всеки 100» waits for a hundred visits to be out of", () => {
  // Six people opened the calculator on the counter's first day, and the page
  // said that 100 of every 100 do.
  const few = visitsPage(answer([day(2, 6), day(1, 93)]));
  assert.deepEqual([few.pages, few.arrivals], [[], []]);
  assert.equal(few.last.people, 93, "the days are said however few came");
  const enough = visitsPage(answer([day(2, 6), day(1, 94)]));
  assert.ok(enough.pages.length > 0 && enough.arrivals.length === ARRIVALS.length);
});

test("the footer's line has a number or is not there", () => {
  assert.equal(footerLine({ people: 412, short: false }, "bg"), "Вчера във Вярно: 412 души");
  assert.equal(
    footerLine({ people: 57, short: true }, "en"),
    "On Vyarno yesterday: at least 57 people"
  );
  for (const none of [null, undefined, { people: 0, short: true }]) {
    assert.equal(footerLine(none, "bg"), null);
  }
});

test("no sentence of the page promises a month's people", () => {
  // «за месеца» is allowed where it says there is no such number.
  const said = Object.entries(COPY).filter(
    ([key]) => key.startsWith("visits") && key !== "visitsHowH"
  );
  for (const [key, copy] of said) {
    assert.doesNotMatch(copy.bg, /за месеца|този месец|за последните/, key);
    assert.doesNotMatch(copy.en, /this month|a month|over the last/i, key);
  }
});
