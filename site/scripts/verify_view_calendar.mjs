#!/usr/bin/env node
/**
 * What `/kalendar/` does with its rows in the reader's tab: the order of its
 * cards, which are news and what their axes say, the entries of «Какво
 * предстои» and the months they stand under, which is late or expected now, and
 * an entry's days in words.
 *
 * The words are pinned whole for each shape a stretch of days takes, so a
 * change to how one is joined is read here as the line a reader gets. Which
 * days they are is `verify_view_releases.mjs`.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  aheadByMonth,
  axisOf,
  beside,
  board,
  comingUp,
  daysWords,
  figurePeriod,
  forPeriod,
  isNews,
  latestByDay,
  latestFirst,
  newestOf,
  officialCalendars,
  releaseIsLate,
  releaseIsNear,
  soonest,
} from "../src/lib/view/calendar.js";

const name = (s) => ({ bg: s, en: s });
const span = (from, to = from) => ({ from, to });
const next = (over = {}) => ({
  period: "2026-12",
  days: [span("2027-01-15", "2027-01-20")],
  unwatched: null,
  why: null,
  calendar: null,
  ...over,
});

test("what is new is newest first, and the manifest's order between two that came on one day", () => {
  const rows = [
    { key: "a", since: "2026-12-03" },
    { key: "b", since: "2026-12-20" },
    { key: "c", since: null },
    { key: "d", since: "2026-12-20" },
  ];
  assert.deepEqual(
    latestFirst(rows).map((r) => r.key),
    ["b", "d", "a", "c"]
  );
  assert.deepEqual(
    latestByDay(rows).map((day) => [day.key, day.items.map((r) => r.key)]),
    [
      ["2026-12-20", ["b", "d"]],
      ["2026-12-03", ["a"]],
      [null, ["c"]],
    ]
  );
});

test("the board is each row's cards in that order, and the rest are listed beside it", () => {
  const rows = [
    { key: "a", since: "2026-12-03", figures: [{ id: "a1" }] },
    { key: "law", since: "2026-12-22", figures: [] },
    {
      key: "homes",
      since: "2026-12-20",
      figures: [{ id: "h1" }, { id: "own", since: "2026-11-03" }, { id: "h2" }],
    },
  ];
  assert.deepEqual(
    board(rows).map((c) => [c.id, c.since]),
    [
      ["h1", "2026-12-20"],
      ["h2", "2026-12-20"],
      ["a1", "2026-12-03"],
      ["own", "2026-11-03"],
    ]
  );
  assert.deepEqual(
    beside(rows).map((r) => r.key),
    ["law"]
  );
});

test("the calculator names one figure of each of the newest releases, never its own", () => {
  const row = (key, since, ...ids) => ({ key, since, figures: ids.map((id) => ({ id })) });
  const rows = [
    row("hicpHeadline", "2026-12-23", "inflation"),
    row("old", "2026-10-01", "o1"),
    row("homes", "2026-12-20", "h1", "h2"),
    row("law", "2026-12-22"),
    row("b", "2026-12-04", "b1"),
    row("c", "2026-12-03", "c1"),
  ];
  assert.deepEqual(
    newestOf(rows).map((c) => c.id),
    ["h1", "b1", "c1"]
  );
});

test("a figure is news for a week by the reader's day, and never at build", () => {
  for (const [today, news] of [
    ["", false],
    ["2026-12-22", false],
    ["2026-12-23", true],
    ["2026-12-30", true],
    ["2026-12-31", false],
  ])
    assert.equal(isNews("2026-12-23", today), news, today || "at build");
  assert.equal(isNews(null, "2026-12-23"), false);
});

test("a card's axis is round, holds zero and every reading, and speaks the figure's unit", () => {
  const plain = (s) => s.replaceAll("\u00a0", " ");
  const read = (unit, min, max, lang = "bg") =>
    axisOf({ min, max, unit }, lang).ticks.map((tick) => plain(tick.label));
  assert.deepEqual(read({ kind: "share", digits: 2 }, 0, 2.98), ["0%", "1%", "2%", "3%"]);
  assert.deepEqual(read({ kind: "change", digits: 1 }, -28.4, 65.7), [
    "−50%",
    "−25%",
    "0%",
    "+25%",
    "+50%",
    "+75%",
  ]);
  assert.deepEqual(read({ kind: "thousands", digits: 1 }, 0, 15630), [
    "0",
    "5000",
    "10 000",
    "15 000",
    "20 000",
  ]);
  assert.deepEqual(read({ kind: "euro", digits: 0 }, 0, 1444, "en").at(-1), "€1,500");
  // A step of two and a half is one no whole number can label.
  assert.ok(read({ kind: "share", digits: 1 }, 0, 9.9).includes("2,5%"));
  const axis = axisOf({ min: -0.3, max: 15.6, unit: { kind: "share", digits: 1 } }, "bg");
  assert.ok(axis.min <= -0.3 && axis.max >= 15.6);
  assert.equal(axis.ticks[0].at, 100, "the lowest tick is the foot of the plot");
});

test("rows that would print the same entry share one, as late as the earliest", () => {
  const rows = [
    { key: "x", name: name("X"), lateAfter: "2027-01-27", next: next() },
    { key: "w", name: name("W"), lateAfter: null, next: next({ period: null, days: [] }) },
    { key: "y", name: name("Y"), lateAfter: "2027-01-25", next: next() },
    {
      key: "z",
      name: name("Z"),
      lateAfter: "2027-01-01",
      next: next({ days: [span("2026-12-26", "2027-01-03")] }),
    },
    {
      key: "v",
      name: name("V"),
      lateAfter: "2027-01-20",
      next: next({ days: [span("2026-12-26", "2026-12-28")] }),
    },
  ];
  const entries = comingUp(rows);
  assert.deepEqual(
    entries.map((e) => e.names.map((n) => n.bg)),
    [["V"], ["Z"], ["X", "Y"], ["W"]],
    "soonest first, the one done sooner before the one still open, an undated one last"
  );
  assert.equal(entries[2].lateAfter, "2027-01-25");
  assert.deepEqual(
    aheadByMonth(entries).map((month) => [month.key, month.items.length]),
    [
      ["2026-12", 2],
      ["2027-01", 1],
      [null, 1],
    ]
  );
});

test("an entry is late only past its line, only by the reader's day, and never at build", () => {
  const entry = { lateAfter: "2027-01-27" };
  assert.equal(releaseIsLate(entry, ""), false, "the build has no day and calls nothing late");
  assert.equal(releaseIsLate(entry, "2027-01-27"), false, "the last day on time is on time");
  assert.equal(releaseIsLate(entry, "2027-01-28"), true);
  assert.equal(releaseIsLate({ lateAfter: null }, "2031-01-01"), false, "no line, no verdict");
});

test("an entry is expected now on its own days, and until it is late", () => {
  const entry = {
    lateAfter: "2027-01-27",
    days: [span("2026-12-26", "2027-01-03"), span("2027-01-15", "2027-01-20")],
  };
  for (const [day, near] of [
    ["", false],
    ["2026-12-25", false],
    ["2026-12-26", true],
    ["2027-01-03", true],
    // Between two stretches nothing is due.
    ["2027-01-04", false],
    ["2027-01-20", true],
    ["2027-01-27", true],
    ["2027-01-28", false],
  ]) {
    assert.equal(releaseIsNear(entry, day), near, day || "at build");
  }
  assert.equal(releaseIsNear({ lateAfter: null, days: [] }, "2027-01-01"), false);
});

test("the first sentence names what is still to come, not a release that is late", () => {
  const entries = [
    { key: "late", lateAfter: "2027-01-10", days: [span("2026-12-18", "2026-12-28")] },
    // A first count that is past, and the full one that is not.
    {
      key: "twice",
      lateAfter: "2027-02-10",
      days: [span("2026-12-24", "2027-01-07"), span("2027-01-15", "2027-01-20")],
    },
    { key: "open", lateAfter: "2027-02-10", days: [span("2027-01-01", "2027-01-14")] },
    { key: "undated", lateAfter: null, days: [] },
  ];
  const named = (today) => {
    const entry = soonest(entries, today);
    return entry && [entry.key, ...entry.days.map(({ from }) => from)];
  };
  assert.deepEqual(named(""), ["late", "2026-12-18"], "the build has no day");
  assert.deepEqual(named("2026-12-28"), ["late", "2026-12-18"]);
  assert.deepEqual(named("2027-01-05"), ["twice", "2026-12-24", "2027-01-15"]);
  assert.deepEqual(named("2027-01-12"), ["open", "2027-01-01"]);
  assert.deepEqual(named("2027-01-15"), ["twice", "2027-01-15"]);
  assert.equal(named("2027-01-21"), null, "nothing ahead and the sentence says something");
});

test("a rule's first day is said until it comes, and its year after", () => {
  const row = {
    period: "2027",
    figure: {
      from: "2027-01-01",
      period: { bg: "от 1 януари 2027 г.", en: "from 1 January 2027" },
    },
  };
  assert.equal(figurePeriod(row, "bg", ""), "от 1 януари 2027 г.");
  assert.equal(figurePeriod(row, "en", "2026-12-31"), "from 1 January 2027");
  assert.equal(figurePeriod(row, "bg", "2027-01-01"), "2027\u00a0г.");
  // Another period of the figure's own is not a day that passes.
  const eu = { period: "2026-11", figure: { period: { bg: "2025 г.", en: "2025" } } };
  assert.equal(figurePeriod(eu, "en", "2027-05-01"), "2025");
  assert.equal(figurePeriod({ period: "2026-12-03", periodIsDay: true }, "bg", ""), "3.12.2026 г.");
});

test("an entry's days read as days, in both languages", () => {
  const cases = [
    [[span("2026-12-18", "2026-12-28")], "18–28 декември", "18–28 December"],
    [
      [span("2026-12-26", "2027-01-03"), span("2027-01-15", "2027-01-20")],
      "26 декември – 3 януари и 15–20 януари",
      "26 December – 3 January and 15–20 January",
    ],
    [[span("2027-01-01")], "1 януари", "1 January"],
    [[span("2027-01-06"), span("2027-01-19")], "6 и 19 януари", "6 and 19 January"],
    [[span("2027-04-30"), span("2027-05-19")], "30 април и 19 май", "30 April and 19 May"],
    [[span("2027-03-01", "2027-03-31")], "март", "March"],
    [[span("2027-05-01", "2027-06-30")], "май или юни", "May or June"],
    [[span("2027-02-01", "2027-02-28")], "февруари", "February"],
  ];
  const plain = (text) => text.replaceAll("\u00a0", " ");
  for (const [days, bg, en] of cases) {
    assert.equal(plain(daysWords(days, "bg")), bg);
    assert.equal(plain(daysWords(days, "en")), en);
  }
});

test("a period is said by its months, and a bare year as a year", () => {
  assert.equal(forPeriod("2026-Q3", "bg"), "юли–септември 2026\u00a0г.");
  assert.equal(forPeriod("2026", "bg"), "2026\u00a0г.");
  assert.equal(forPeriod("2026", "en"), "2026");
});

test("each publisher's calendar is listed once, though every row brings its own copy", () => {
  const calendar = (href) => ({ href: { bg: href, en: href }, name: name(href) });
  const rows = [calendar("a"), null, calendar("b"), calendar("a")].map((c) => ({
    next: next({ calendar: c }),
  }));
  assert.deepEqual(
    officialCalendars(rows).map((c) => c.href.bg),
    ["a", "b"]
  );
});
