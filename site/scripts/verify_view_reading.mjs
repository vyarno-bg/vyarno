#!/usr/bin/env node
/**
 * What the line over a chart reads at a point (`src/lib/view/reading.js`).
 *
 * Every way it can be wrong looks right on the screen: a year before found a
 * place too far along where a series skips a quarter, a comparison across the
 * month a publisher changed how they measure, a second line read at the first
 * one's place although it starts five years later.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  breaksIn,
  readingAt,
  restsAt,
  yearAgo,
  yearBefore,
  yearMove,
} from "../src/lib/view/reading.js";
import { figuresOf } from "../src/lib/view/board.js";
import {
  marketPriceIndexSeries,
  marketVolumeSeries,
  newestHousing,
} from "../src/lib/view/market.js";
import { published } from "./published-payload.mjs";

const series = (readings) => Object.entries(readings).map(([period, value]) => ({ period, value }));
const axis = { min: 0, max: 10 };
const show = (v) => `${v}%`;
/** The page's text, with its no-break spaces as spaces. */
const plain = (text) => text?.replaceAll("\u00a0", " ") ?? text;
const at = (i, chart) => readingAt(i, { axis, show, lang: "bg", ...chart });

test("the year before is found by its name, whichever way a period is written", () => {
  assert.equal(yearBefore("2026"), "2025");
  assert.equal(yearBefore("2026-01"), "2025-01");
  assert.equal(yearBefore("2026-Q3"), "2025-Q3");
  for (const bad of [null, undefined, "", "26", "2026-W12", "2026-Q5", "2026-01-02"]) {
    assert.equal(yearBefore(bad), null, `${bad}`);
  }
});

test("a gap in a series is a year with no reading, never its neighbour's", () => {
  const points = series({ "2024-Q4": 1, "2025-Q1": 2, "2025-Q3": 3, "2025-Q4": 4, "2026-Q1": 5 });
  assert.equal(yearAgo(points, "2026-Q1"), 2);
  assert.equal(yearAgo(points, "2025-Q4"), 1);
  assert.equal(yearAgo(points, "2025-Q3"), null);
  assert.equal(yearAgo(points, "2026-Q2"), null);
});

test("nothing is compared across a break a publisher declared", () => {
  const points = series({ "2025-06": 1, "2025-12": 2, "2026-01": 3, "2026-06": 4, "2027-01": 5 });
  const breaks = ["2026-01"];
  assert.equal(yearAgo(points, "2025-12", breaks), null);
  assert.equal(yearAgo(points, "2026-06", breaks), null, "the break lies between the two");
  assert.equal(yearAgo(points, "2027-01", breaks), 3, "both are on the new side of it");
  assert.deepEqual(breaksIn({ "2010-Q1": "b", "2011-Q1": "bp", "2012-Q1": "p" }), [
    "2010-Q1",
    "2011-Q1",
  ]);
  assert.deepEqual(breaksIn(null), []);
});

test("one line is read with the figure a year before it", () => {
  const [line] = [{ points: series({ "2025-10": 2.7, "2026-10": 2.4 }) }];
  const read = at(1, { lines: [line] });
  assert.equal(plain(read.when), "октомври 2026 г.");
  assert.deepEqual(
    read.values.map(({ text, y }) => [text, y]),
    [["2.4%", 76]]
  );
  assert.equal(plain(read.aside), "година по-рано 2.7%");
  assert.equal(at(0, { lines: [line] }).aside, null, "the first year has none before it");
  assert.equal(at(1, { lines: [line], aside: null }).aside, null);
  assert.equal(at(1, { lines: [line], aside: () => "друго" }).aside, "друго");
});

test("several lines are named, and each is read at the period and not the place", () => {
  const home = { points: series({ "2024-01": 3, "2024-02": 4, "2024-03": 5 }), name: "жилище" };
  const firm = { points: series({ "2024-02": 8, "2024-03": 9 }), name: "фирма", cls: "second" };
  const lines = [home, firm];
  const said = (i) => at(i, { lines }).values.map(({ name, cls, text }) => [name, cls, text]);
  assert.deepEqual(said(1), [
    ["жилище", "", "4%"],
    ["фирма", "second", "8%"],
  ]);
  // A line that has not started says so and puts no dot on the plot.
  assert.deepEqual(said(0)[1], ["фирма", "second", "—"]);
  assert.equal(at(0, { lines }).values[1].y, null);
  assert.equal(at(2, { lines }).aside, null, "two lines are compared with each other");
});

test("the line rests on the newest point every line has a figure for", () => {
  const long = { points: series({ "2026-01": 1, "2026-02": 2, "2026-03": 3 }) };
  const short = { points: series({ "2026-01": 1, "2026-02": 2 }) };
  assert.equal(restsAt([long]), 2);
  assert.equal(restsAt([long, short]), 1);
  assert.equal(restsAt([short, long], long.points), 1);
  assert.equal(restsAt([long, { points: [] }]), 2, "a line with no figure at all holds none back");
});

test("where a quarter is drawn between two readings, the dot is on the line", () => {
  const line = { points: [{ period: "2026-01", value: 4, drawn: 5 }] };
  const [value] = at(0, { lines: [line] }).values;
  assert.deepEqual([value.text, value.y], ["4%", 50]);
});

test("the change over a year is the publisher's, and is worked out for nobody", () => {
  assert.equal(plain(yearMove(11.8, "bg")), "+11,8% за година");
  assert.equal(plain(yearMove(-23.9, "en")), "−23.9% in a year");
  assert.equal(yearMove(null, "bg"), null);
  const nsi = published("nsi_housing");
  const homes = newestHousing(published("house_market"), nsi);
  const { moves } = marketPriceIndexSeries(homes);
  const printed = Object.entries(homes.price_index.annual_rate_pct);
  assert.ok(printed.length > 4, `${printed.length} quarters with a change`);
  for (const [quarter, { total }] of printed) assert.equal(moves[quarter], total, quarter);
  const sold = marketVolumeSeries(homes);
  const newest = sold.points.at(-1).period;
  assert.equal(sold.moves[newest], homes.deals.announced.series_by_period[newest].total);
});

test("a loan's rate is not compared across the month the euro came in", () => {
  // The two halves are lev loans and euro loans, and the committed file says
  // where they meet (docs/sources/bnb.md).
  const payloads = { mortgage: published("mortgage"), credit: published("credit") };
  const loans = [...figuresOf("mortgage", payloads), ...figuresOf("credit", payloads)];
  assert.ok(loans.length >= 2, `${loans.length} loans on the board`);
  for (const card of loans) {
    const [first] = card.breaks;
    assert.match(first, /^\d{4}-\d{2}$/, card.id);
    assert.equal(yearAgo(card.points, first, card.breaks), null, card.id);
  }
});
