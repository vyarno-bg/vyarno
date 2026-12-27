#!/usr/bin/env node
/**
 * The rows `/kalendar/` is built from: one per payload, each with its page,
 * its figure, its next period and the window it is due in.
 *
 * The joins are asserted over the committed payloads and the committed
 * `data/release_calendar.json`, because what can go wrong with them is a
 * payload citing a cube no arm watches, or an arm with no row on the page,
 * and only the real files can say. The arithmetic is asserted on fixtures.
 * Whether a row's figure is the one its page shows is
 * `verify_render_calendar.mjs`, which opens the page.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  LEADS,
  OFFICIAL_CALENDARS,
  UNWATCHED,
  armsOf,
  landingDays,
  nextPeriod,
  firstOut,
  releaseOf,
  releaseRows,
} from "../src/lib/view/releases.js";
import { COPY } from "../src/lib/content.js";
import { comingUp, forPeriod, releaseIsLate } from "../src/lib/view/calendar.js";
import { atomFeed } from "../src/lib/view/feed.js";
import { marketHeadlinePrice } from "../src/lib/view/market.js";
import { toolFigures } from "../src/lib/view/nav.js";
import { PAYLOADS } from "../src/lib/payloads.js";
import { TOOLS, toolAt } from "../src/lib/nav.js";
import { PUBLISHED_DIR, published } from "./published-payload.mjs";

const WINDOWS = JSON.parse(
  readFileSync(join(PUBLISHED_DIR, "..", "release_calendar.json"), "utf8")
);
const SHIPPED = Object.fromEntries(PAYLOADS.map(({ key, file }) => [key, published(file)]));
const ROWS = releaseRows(SHIPPED, WINDOWS);

test("every payload in the manifest is a row, in the manifest's order", () => {
  assert.deepEqual(
    ROWS.map((row) => row.key),
    PAYLOADS.map((entry) => entry.key)
  );
});

test("every row links to a page the masthead names", () => {
  // A row with no page is a figure the reader cannot go and check, and a
  // payload added to the manifest without a LEADS entry is exactly that.
  assert.deepEqual(Object.keys(LEADS).sort(), PAYLOADS.map((entry) => entry.key).sort());
  for (const row of ROWS) {
    const page = toolAt(row.href) ?? toolAt(String(row.href).split("#")[0]);
    assert.ok(TOOLS.includes(page), `${row.key} links to ${row.href}, which is no tool's page`);
  }
});

test("a row with a figure states it in both languages", () => {
  for (const row of ROWS) {
    if (!LEADS[row.key].figure) {
      assert.equal(row.figure, null, `${row.key} has no figure to lead with and shows one`);
      continue;
    }
    assert.ok(row.figure, `${row.key} lost its figure on the committed payloads`);
    for (const lang of ["bg", "en"]) {
      assert.match(row.figure.value[lang], /\d/, `${row.key} ${lang}: «${row.figure.value[lang]}»`);
      assert.ok(row.figure.what[lang].trim(), `${row.key} ${lang} does not say what it counts`);
    }
  }
});

test("every published file is owned by exactly one arm", () => {
  for (const entry of PAYLOADS) {
    const arms = armsOf(entry.file, WINDOWS).map((arm) => arm.arm);
    assert.equal(arms.length, 1, `${entry.file}.json is claimed by [${arms.join(", ")}]`);
  }
});

test("every watched payload is dated by the one release its source names", () => {
  // The window on the page is the release the payload's own `source_url`
  // cites. A connector that moved to another cube without the table following
  // would otherwise print the old cube's days.
  for (const row of ROWS) {
    const [arm] = armsOf(PAYLOADS.find((e) => e.key === row.key).file, WINDOWS);
    if (!arm.releases) continue;
    const named = releaseOf(arm, SHIPPED[row.key].source_url);
    assert.ok(named, `${row.key}: ${SHIPPED[row.key].source_url} names no release of ${arm.arm}`);
    const release = firstOut(row.key, arm, SHIPPED[row.key].source_url);
    // A survey of several years apart is dated by none: it is out years later.
    assert.equal(row.next.days.length > 0, row.next.step === 1, row.key);
    const dated = release.dated[row.next.period] ?? [];
    for (const day of row.next.days.flatMap(({ from, to }) => [from, to])) {
      if (dated.includes(day)) continue;
      assert.ok(release.days.includes(Number(day.slice(8))), `${row.key}: ${day}`);
      const months = release.months.length ? release.months : [Number(day.slice(5, 7))];
      assert.ok(months.includes(Number(day.slice(5, 7))), `${row.key}: ${day}`);
    }
    // The last day alone: a row read again inside its stretch, for a file that
    // moved before the one its period is read from, still waits for that one.
    // A named day can be behind it: the publisher's figure is late.
    for (const { to } of row.next.days.filter(({ to }) => !dated.includes(to)))
      assert.ok(to >= row.asOf, `${row.key}: ${to} was over when the row was last read`);
    assert.equal(row.next.why, null, `${row.key} is watched and still says why it is not`);
  }
});

test("a new loan's rate is waited for from the day БНБ's file opens, not the ЕЦБ's", () => {
  for (const key of ["mortgage", "credit"]) {
    const [arm] = armsOf(key, WINDOWS);
    const url = SHIPPED[key].source_url;
    assert.match(firstOut(key, arm, url).names, /^s_ir_.*\.xlsx$/, key);
    const opens = ({ days }) => Math.min(...days.filter((day) => day > 15));
    assert.ok(opens(firstOut(key, arm, url)) < opens(releaseOf(arm, url)), key);
  }
});

test("every arm the pipeline names has a row on the page, or says why it has no window", () => {
  for (const arm of WINDOWS.watched) {
    assert.ok(
      ROWS.some((row) => row.arm === arm.arm),
      `release_calendar.py watches ${arm.arm} and /kalendar/ has no row for it`
    );
  }
  for (const arm of WINDOWS.not_watched) {
    const why = UNWATCHED[arm.arm];
    assert.ok(why?.bg && why?.en, `${arm.arm} is not watched and UNWATCHED does not say why`);
    for (const row of ROWS.filter((r) => r.arm === arm.arm)) {
      assert.deepEqual(row.next.why, why);
    }
  }
});

test("a row links the calendar of the publisher whose release dates it", () => {
  // A new loan's rate is out in БНБ's file first, under a payload that cites the ЕЦБ.
  const dates = { mortgage: "bnb", credit: "bnb", nsiHousing: "nsi", unemployment: "eurostat" };
  for (const [key, publisher] of Object.entries(dates)) {
    const { calendar } = ROWS.find((r) => r.key === key).next;
    assert.equal(calendar, OFFICIAL_CALENDARS[publisher], key);
  }
  for (const { publisher, names } of WINDOWS.watched.flatMap(({ releases }) => releases))
    assert.ok(publisher === "ecb" || OFFICIAL_CALENDARS[publisher], `${names}: ${publisher}`);
  for (const { href } of Object.values(OFFICIAL_CALENDARS)) {
    for (const lang of ["bg", "en"]) assert.match(href[lang], /^https:\/\//);
  }
});

test("the next period is one cadence on", () => {
  assert.deepEqual(nextPeriod("2026-11", 31), { period: "2026-12", step: 1, unit: "month" });
  assert.deepEqual(nextPeriod("2026-12", 31), { period: "2027-01", step: 1, unit: "month" });
  assert.deepEqual(nextPeriod("2026-Q3", 92), { period: "2026-Q4", step: 1, unit: "quarter" });
  assert.deepEqual(nextPeriod("2026-Q4", 99), { period: "2027-Q1", step: 1, unit: "quarter" });
  assert.deepEqual(nextPeriod("2025", 366), { period: "2026", step: 1, unit: "year" });
  // SES is a wave every four years: 2022 is followed by 2026, not 2023.
  assert.deepEqual(nextPeriod("2022", 1462), { period: "2026", step: 4, unit: "year" });
  assert.equal(nextPeriod("2026-12-03", 92), null, "a day has no period after it");
  assert.equal(nextPeriod(null, 31), null);
});

/** `landingDays` as «from..to» strings, for a release on `days` of `months`. */
const lands = (days, period, asOf, lag, months = []) =>
  landingDays({ months, days }, period, asOf, lag).map(({ from, to }) => `${from}..${to}`);
const upTo = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

test("a period's figure is looked for once the period is over, on the release's own days", () => {
  assert.deepEqual(lands(upTo(18, 28), "2026-Q3", "2026-09-23", {}, [3, 6, 9, 12]), [
    "2026-12-18..2026-12-28",
  ]);
  // Across a month's end the two halves are one stretch, and the one already
  // under way when November ends is October's.
  const overTheEnd = [...upTo(1, 8), ...upTo(26, 31)];
  assert.deepEqual(lands(overTheEnd, "2026-11", "2026-12-03"), ["2026-12-26..2027-01-08"]);
  assert.deepEqual(lands(overTheEnd, "2027-01", "2027-02-03"), ["2027-02-26..2027-03-08"]);
  assert.deepEqual(lands(upTo(1, 31), "2026", "2026-12-20", {}, [5, 6]), [
    "2027-05-01..2027-06-30",
  ]);
});

test("a payload read again inside its window keeps the window, and past it takes the next", () => {
  // БНБ's sheet moves days before the ЕЦБ's rate, so the row is re-read with
  // the old month still on it; the new one is due these days and not in a month.
  const overTheEnd = [...upTo(1, 8), ...upTo(26, 31)];
  assert.deepEqual(lands(overTheEnd, "2026-11", "2026-12-28"), ["2026-12-26..2027-01-08"]);
  assert.deepEqual(lands(overTheEnd, "2026-11", "2027-01-09"), ["2027-01-26..2027-02-08"]);
});

test("a figure that is early or two months behind is looked for on its own days", () => {
  const twice = [...upTo(1, 3), ...upTo(15, 20), ...upTo(26, 31)];
  assert.deepEqual(lands(twice, "2026-12", "2026-12-20", { opens: -6, spans: 2 }), [
    "2026-12-26..2027-01-03",
    "2027-01-15..2027-01-20",
  ]);
  assert.deepEqual(lands(twice, "2026-12", "2026-12-20"), ["2027-01-15..2027-01-20"]);
  assert.deepEqual(lands(upTo(1, 20), "2026-11", "2026-12-03", { opens: 20 }), [
    "2027-01-01..2027-01-20",
  ]);
});

/** The table with the publishers' named days taken out, as it is once they run out. */
const UNNAMED = JSON.parse(JSON.stringify(WINDOWS), (key, x) => (key === "dated" ? {} : x));

test("a day the publisher names is printed as that day, and the window where none is", () => {
  // Their release calendar, read on 27 December 2026. January's full release
  // waits for the year's weights and comes a week after every other month's.
  for (const { read, asOf, first, full } of [
    { read: "2026-11", asOf: "2026-12-17", first: "2027-01-06", full: "2027-01-19" },
    { read: "2026-12", asOf: "2027-01-19", first: "2027-02-02", full: "2027-02-24" },
  ]) {
    for (const [key, days] of [
      ["hicpHeadline", [first, full]],
      ["hicpCategories", [full]],
      ["hicpItems", [full]],
      ["euCompare", [full]],
    ]) {
      const payload = { ...SHIPPED[key], ref_period: read, as_of: asOf, is_flash: false };
      const at = (windows) =>
        releaseRows({ ...SHIPPED, [key]: payload }, windows).find((r) => r.key === key).next.days;
      assert.deepEqual(
        at(WINDOWS),
        days.map((day) => ({ from: day, to: day })),
        `${key} after ${read}`
      );
      const [{ from, to }] = at(UNNAMED);
      assert.ok(from <= days[0] && days[0] <= to, `${key} after ${read}: ${from}..${to}`);
    }
  }
});

test("a named day that has gone by with no figure stays the day it was due", () => {
  // БНБ's file read on their day and still the old one: due that day, and late a
  // week after it, not due in the window that opens a month on.
  const mortgage = { ...SHIPPED.mortgage, as_of: "2027-01-31", headline: "new_business" };
  mortgage.new_business = { ...mortgage.new_business, ref_period: "2026-11" };
  const at = (windows) => row("mortgage", { ...SHIPPED, mortgage }, windows);
  assert.deepEqual(at(WINDOWS).next.days, [{ from: "2027-01-29", to: "2027-01-29" }]);
  assert.equal(at(WINDOWS).lateAfter, "2027-02-05");
  assert.deepEqual(at(UNNAMED).next.days, [{ from: "2027-01-24", to: "2027-02-08" }]);
});

test("every row that waits for a named release has one to wait for, to the end of 2027", () => {
  // Walked a period at a time off what each file holds today, so a table with a
  // month left out is a stretch of days in the middle of a year of named ones.
  for (const { key, cadenceDays, file } of PAYLOADS) {
    const [arm] = armsOf(file, WINDOWS);
    if (!arm?.releases) continue;
    const { dated } = firstOut(key, arm, SHIPPED[key].source_url);
    const named = Object.keys(dated);
    for (const [i, period] of named.slice(1).entries())
      assert.equal(period, nextPeriod(named[i], cadenceDays).period, `${key}: after ${named[i]}`);
  }
});

test("after a first count the row waits for the full figure for the same month", () => {
  // The three files that come with it are due then too, so the page prints one
  // entry, on their day and on the windows alike.
  for (const windows of [WINDOWS, UNNAMED]) {
    for (const { before, month, asOf, full } of [
      { before: "2026-11", month: "2026-12", asOf: "2027-01-07", full: "2027-01-19" },
      { before: "2026-12", month: "2027-01", asOf: "2027-02-02", full: "2027-02-24" },
    ]) {
      const rows = releaseRows(
        {
          ...SHIPPED,
          hicpHeadline: { ...SHIPPED.hicpHeadline, ref_period: month, as_of: asOf, is_flash: true },
          hicpCategories: { ...SHIPPED.hicpCategories, ref_period: before, as_of: asOf },
        },
        windows
      );
      const [headline, groups] = ["hicpHeadline", "hicpCategories"].map((key) =>
        rows.find((r) => r.key === key)
      );
      assert.equal(headline.next.period, month);
      assert.equal(headline.next.days.length, 1, month);
      const [{ from, to }] = headline.next.days;
      assert.ok(from <= full && full <= to, `${month}: ${from}..${to}, not ${full}`);
      assert.deepEqual(headline.next.days, groups.next.days, month);
    }
  }
});

/** One payload of each kind a window can apply to, and the table that watches them. */
const FIXTURE_WINDOWS = {
  watched: [
    {
      arm: "hicp",
      owns: "hicp",
      releases: [{ names: "prc_hicp_minr", months: [], days: [2, 15, 16, 30, 31, 1] }],
    },
    {
      arm: "unemployment",
      owns: "unemployment",
      releases: [{ names: "une_rt_m", months: [], days: [1, 2, 3, 4, 5] }],
    },
    {
      arm: "house-market",
      owns: "house_market",
      releases: [{ names: "prc_hpi_hsnq", months: [1, 4, 7, 10], days: [1, 2, 3, 4, 5] }],
    },
  ],
  not_watched: [{ arm: "payroll", owns: "payroll" }],
};
const FIXTURE = {
  hicpHeadline: {
    as_of: "2026-12-20",
    ref_period: "2026-11",
    headline_rate_pct: 6,
    source: "eurostat",
    source_url: "https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table",
  },
  payroll: { as_of: "2026-12-20", effective_year: 2026, source: "legislative" },
  unemployment: {
    as_of: "2026-12-02",
    ref_period: "2026-10",
    source: "eurostat",
    source_url: "https://ec.europa.eu/eurostat/databrowser/view/une_rt_m/default/table",
  },
  houseMarket: {
    as_of: "2026-10-02",
    ref_period: "2026-Q2",
    source: "eurostat",
    source_url: "https://ec.europa.eu/eurostat/databrowser/view/prc_hpi_hsnq/default/table",
  },
};
const row = (key, payloads = FIXTURE, windows = FIXTURE_WINDOWS) =>
  releaseRows(payloads, windows).find((r) => r.key === key);

test("a row is late a week past the last day printed on it, and never before", () => {
  const hicp = row("hicpHeadline");
  // Printed to 16 January, 7 more: on time through the 23rd.
  assert.equal(hicp.due, "2027-01-20");
  assert.equal(hicp.lateAfter, "2027-01-23");
  assert.equal(hicp.next.period, "2026-12");

  const DAY = 86400000;
  const onward = (iso, days) => new Date(Date.parse(iso) + days * DAY).toISOString().slice(0, 10);
  const lapses = Object.fromEntries(PAYLOADS.map((e) => [e.key, e.lapsesAfter?.(SHIPPED[e.key])]));
  for (const row of ROWS) {
    const last = row.next.days.at(-1)?.to;
    // A law is out of force the day it is; a survey years apart prints no day.
    const from = lapses[row.key] ?? (last ? onward(last, 7) : row.lateAfter);
    assert.ok(from, `${row.key} can never be late`);
    assert.equal(releaseIsLate(row, from), false, `${row.key}: late on ${from}`);
    assert.equal(releaseIsLate(row, onward(from, 1)), true, `${row.key}: not late after ${from}`);
  }
});

test("a row waits for the window that carries its next period", () => {
  // October's jobless rate and the second quarter's sales each came in a
  // window that opened after the NEXT period had already ended.
  assert.deepEqual(row("unemployment").next.days, [{ from: "2027-01-01", to: "2027-01-05" }]);
  assert.deepEqual(row("houseMarket").next.days, [{ from: "2027-01-01", to: "2027-01-05" }]);
  // Inflation alone is counted twice, and first before its month is out.
  assert.deepEqual(row("hicpHeadline").next.days, [
    { from: "2026-12-30", to: "2027-01-02" },
    { from: "2027-01-15", to: "2027-01-16" },
  ]);
});

test("the housing quarter is marked as /market/ marks it, in the feed as well", () => {
  // НСИ's file says nothing of its own newest quarter, and Eurostat's letter on
  // the same one does, once they have it.
  const period = SHIPPED.nsiHousing.national_price_index_yoy.ref_period;
  for (const [index, words] of [
    [{ rate_ref_period: "2000-Q1" }, COPY.srcPrelim],
    [{ rate_ref_period: period, status_by_period: { [period]: { total: "p" } } }, COPY.srcPrelim],
    [{ rate_ref_period: period, status_by_period: {} }, null],
  ]) {
    const price_index = { ...SHIPPED.houseMarket.price_index, ...index };
    const payloads = { ...SHIPPED, houseMarket: { ...SHIPPED.houseMarket, price_index } };
    const found = releaseRows(payloads, WINDOWS).find((r) => r.key === "nsiHousing");
    assert.equal(
      marketHeadlinePrice(payloads.nsiHousing, payloads.houseMarket).preliminary,
      !!words
    );
    assert.equal(found.mark, words);
    assert.equal(atomFeed([found], "bg").includes(COPY.srcPrelim.bg), Boolean(words));
  }
});

test("a figure still to be revised says so, on the page and in the feed", () => {
  // The two the committed payloads can carry, set and unset by hand: which of
  // them is up today is the publishers' doing.
  for (const [flag, words] of [
    ["is_flash", COPY.srcFlash],
    ["is_preliminary", COPY.srcPrelim],
  ]) {
    for (const key of PAYLOADS.map((entry) => entry.key).filter((k) => flag in SHIPPED[k])) {
      const at = (up) =>
        releaseRows({ ...SHIPPED, [key]: { ...SHIPPED[key], [flag]: up } }, WINDOWS).find(
          (r) => r.key === key
        );
      assert.equal(at(false).mark, null, key);
      assert.equal(at(true).mark, words, key);
      for (const lang of ["bg", "en"]) {
        const said = `, ${forPeriod(at(true).period, lang)}${words[lang]}`;
        assert.ok(atomFeed([at(true)], lang).includes(said), `${key} ${lang}: «${said}»`);
        assert.ok(!atomFeed([at(false)], lang).includes(words[lang]), `${key} ${lang}`);
      }
    }
  }
});

test("a figure below zero is written with a minus, on a tile and in a row", () => {
  // Every number of every payload turned over: what cannot be negative gives
  // no figure, and what can must not reach a reader behind a hyphen.
  const turned = JSON.parse(JSON.stringify(SHIPPED), (_, x) => (typeof x === "number" ? -x : x));
  const figures = [
    ...Object.entries(toolFigures(turned)),
    ...releaseRows(turned, WINDOWS).map(({ key, figure }) => [key, figure]),
  ].filter(([, figure]) => figure);
  const below = figures.filter(([, { value }]) => value.bg.includes("−"));
  assert.ok(below.length > 3, "nothing came out below zero, so nothing was checked");
  for (const [key, { value }] of figures) {
    for (const lang of ["bg", "en"]) assert.doesNotMatch(value[lang], /-/, `${key} ${lang}`);
  }
});

test("a row is dated once: by its figure's own day where it has one, or by its period", () => {
  // «от 1 януари 2027 г., 2026 г.» dates one amount twice, and the second year
  // is the one before it is paid.
  for (const r of ROWS.filter(({ figure }) => figure)) {
    for (const lang of ["bg", "en"]) {
      const line = `${r.figure.what[lang]}, ${r.figure.period?.[lang] ?? r.period}`;
      assert.ok((line.match(/\b20\d\d\b/g) ?? []).length <= 1, `${r.key} ${lang}: «${line}»`);
    }
  }
});

test("a statute is due the day after its last, however recently it was read", () => {
  const payroll = row("payroll");
  assert.equal(payroll.lateAfter, "2026-12-31");
  assert.equal(payroll.due, "2027-01-01");
  assert.deepEqual(payroll.next.days, [{ from: "2027-01-01", to: "2027-01-01" }]);
  assert.deepEqual(payroll.next.why, UNWATCHED.payroll);
});

test("a printed set is dated by its first day, and the next one is due after its last", () => {
  const { payroll } = SHIPPED;
  const { next: _next, ...now } = payroll;
  const next = {
    ...now,
    effective_year: 2027,
    effective_from: "2027-01-01",
    min_wage_gross_eur: 660,
  };
  const at = (as_of) =>
    row("payroll", {
      ...SHIPPED,
      payroll: {
        ...now,
        effective_year: 2026,
        effective_from: "2026-08-01",
        scheduled_changes: [],
        as_of,
        next,
      },
    });
  assert.match(at("2026-12-22").figure.period.bg, /^от 1\sянуари 2027\sг\.$/);
  assert.equal(at("2026-12-22").figure.period.en, "from 1\u00a0January 2027");
  assert.equal(at("2026-12-22").figure.from, "2027-01-01");
  assert.equal(at("2027-01-02").figure.period, undefined, "rules in force are still dated ahead");
  // A year from the day we read it would be 23 December, which no law names.
  assert.deepEqual(at("2026-12-22").next.days, [{ from: "2028-01-01", to: "2028-01-01" }]);
});

test("no figure's words carry a year, because its period stands right after them", () => {
  // «от 1 януари 2027 г., 2026 г.» is what the page drew where a label had one.
  for (const { key, figure } of ROWS.filter((r) => r.figure)) {
    for (const lang of ["bg", "en"]) assert.doesNotMatch(figure.what[lang], /\b20\d\d\b/, key);
  }
  const { benefits } = SHIPPED;
  if (benefits?.next && benefits.as_of < benefits.next.effective_from) {
    const from = String(benefits.next.effective_year);
    assert.match(row("benefits", SHIPPED).figure.period.bg, new RegExp(`^от 1\\sянуари ${from}`));
    assert.equal(row("benefits", SHIPPED).period, from);
  }
});

test("the permits have a line of their own, on the days of their own workbook", () => {
  const run = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const releases = [
    { names: "HPI_1.3.xlsx", months: [3, 6, 9, 12], days: run(18, 28) },
    {
      names: "Construction_1_2.xlsx",
      months: [1, 2, 4, 5, 7, 8, 10, 11],
      days: [...run(1, 10), ...run(24, 31)],
    },
  ];
  const watched = [{ arm: "nsi-housing", owns: "nsi_housing", releases }];
  const file = (name) => `https://www.nsi.bg/sites/default/files/files/data/timeseries/${name}`;
  const nsiHousing = {
    as_of: "2026-12-27",
    ref_period: "2026-Q3",
    source_url: file("HPI_1.3.xlsx"),
    building_permits: { ref_period: "2026-Q3", source_url: file("Construction_1_2.xlsx") },
  };
  const homes = releaseRows({ nsiHousing }, { watched }).find((r) => r.key === "nsiHousing");
  const [permits] = homes.apart;
  assert.equal(permits.name, COPY.newPermits);
  assert.equal(permits.next.period, "2026-Q4");
  // Announced on 3 February 2027, and not in the days New Year's week shares
  // with the quarter before.
  assert.deepEqual(permits.next.days, [{ from: "2027-01-24", to: "2027-02-10" }]);
  assert.equal(permits.lateAfter, "2027-02-17");
  // Where НСИ's calendar names the day, that day.
  releases[1].dated = { "2026-Q4": ["2027-02-03"] };
  const [named] = releaseRows({ nsiHousing }, { watched }).find((r) => r.apart.length).apart;
  assert.deepEqual(named.next.days, [{ from: "2027-02-03", to: "2027-02-03" }]);
  assert.equal(named.lateAfter, "2027-02-10");
  // The two are one file's, and neither line says the other is in it.
  const said = comingUp([homes]).map((entry) => entry.names.map((name) => name.bg));
  assert.deepEqual(said, [[COPY.newPermits.bg], [COPY.calNextHomes.bg]]);
  assert.deepEqual(row("unemployment").apart, []);
});

test("a row is as new as its figures, and not as our last read of them", () => {
  const { first_read, ...undated } = { ...SHIPPED.mortgage, as_of: "2026-12-27" };
  const since = (mortgage) => row("mortgage", { ...SHIPPED, mortgage }).since;
  assert.equal(since({ ...undated, first_read }), first_read);
  assert.equal(since(undated), "2026-12-27", "a file that does not say is dated by its read");
});

test("a payload that is not there is a row with nothing dated, not a throw", () => {
  const rows = releaseRows({}, WINDOWS);
  assert.equal(rows.length, PAYLOADS.length);
  for (const r of rows) {
    assert.equal(r.asOf, null);
    assert.equal(r.figure, null);
    assert.equal(r.lateAfter, null);
    assert.equal(r.due, null);
  }
});

test("nothing in a row depends on the day it was built", () => {
  // The rows are frozen into the page; a clock read here would be a verdict
  // that goes stale between builds.
  const real = Date.now;
  try {
    Date.now = () => Date.parse("2031-06-01T12:00:00Z");
    assert.deepEqual(releaseRows(SHIPPED, WINDOWS), ROWS);
  } finally {
    Date.now = real;
  }
});

test("the rows survive JSON, which is how the page receives them", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(ROWS)), ROWS);
});
