/**
 * One published figure as a card: how the reading before is told beside the
 * newest, and which rows of a ranking are drawn.
 *
 * Over figures made up for the case, because each sentence turns on a sign or a
 * rounding the committed payloads may not hold today. Which figures get a card,
 * and that each is its publisher's own cell, is `verify_view_board.mjs`.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { UNITS, pointsOf, ranks, series } from "../src/lib/view/card.js";

const plain = (text) => text?.replaceAll("\u00a0", " ") ?? null;
const pair = (name) => ({ bg: name, en: name });

/** A run of readings as its card tells the last two. */
const change = (readings, says = "prices") =>
  series({ says, unit: UNITS.change, points: pointsOf(readings) }).told;
const rate = (readings, breaks = []) =>
  series({ says: "rate", unit: UNITS.rate, points: pointsOf(readings), breaks }).told;

test("a change over a year is told by its own sign and by the one before it", () => {
  const told = (then, now) => plain(change({ "2026-Q1": then, "2026-Q2": now }).bg);
  const before = "през предишното тримесечие";
  assert.equal(told(15.5, 11.8), `Поскъпването отслабва: ${before} беше +15,5%.`);
  assert.equal(told(11.8, 15.5), `Поскъпването се засилва: ${before} беше +11,8%.`);
  assert.equal(told(-2, -5), `Поевтиняването се засилва: ${before} беше −2,0%.`);
  assert.equal(told(-5, -2), `Поевтиняването отслабва: ${before} беше −5,0%.`);
  assert.equal(told(3, -1), "През предишното тримесечие промяната беше +3,0%.");
  // Read as printed: 4,01 and 4,04 are one figure to a reader, and so is 0,04 nought.
  assert.equal(told(4.01, 4.04), `Толкова беше и ${before}.`);
  assert.equal(told(0.04, 0.01), `Толкова беше и ${before}.`);
  assert.equal(told(0.01, 2), "През предишното тримесечие промяната беше 0,0%.");
  assert.equal(
    plain(change({ "2025-Q4": 15.5, "2026-Q1": 11.8 }).en),
    "The rise is getting smaller: it was +15.5% in the quarter before."
  );
});

test("a rate is told beside the month before it", () => {
  const told = (then, now) => plain(rate({ "2025-12": then, "2026-01": now }).bg);
  assert.equal(told(2.47, 2.43), "Месец по-рано 2,47%.");
  assert.equal(told(2.43, 2.43), "Месец по-рано 2,43%.");
});

test("nothing is told of a month that is missing, or across a break", () => {
  assert.equal(change({ "2025-Q4": 15.5, "2026-Q2": 11.8 }), null);
  assert.equal(rate({ "2025-11": 2.5, "2026-01": 2.4 }), null);
  assert.equal(rate({ "2025-12": 2.5, "2026-01": 2.4 }, ["2026-01"]), null);
  // A figure with seasons names no way to be told, and so is not.
  assert.equal(change({ "2026-Q1": 1, "2026-Q2": 2 }, null), null);
});

test("a series starts five years back, from nought, and one reading draws none", () => {
  const points = pointsOf({ "2026-02": 3, "2019-12": 9, "2026-01": 2, "2026-03": null });
  assert.deepEqual(
    points.map((p) => p.period),
    ["2026-01", "2026-02"]
  );
  const { min, max, value } = series({ unit: UNITS.share, points });
  assert.deepEqual([min, max, plain(value.bg)], [0, 3, "3,0%"]);
  assert.equal(series({ unit: UNITS.share, points: points.slice(1) }), null);
});

test("a ranking draws five, its own row whatever its place, and the average where it falls", () => {
  const rows = [9, 8, 7, 6, 5, 1].map((value) => ({ name: pair(`c${value}`), value }));
  const drawn = (over) => {
    const card = ranks({ unit: UNITS.share, rows, period: "2026-01", ...over });
    return card.rows.map((r) => `${r.name.en}${r.own ? "*" : ""}${r.average ? "=" : ""}`);
  };
  assert.deepEqual(drawn({}), ["c9*", "c8", "c7", "c6", "c5"]);
  assert.deepEqual(drawn({ own: rows[5] }), ["c9", "c8", "c7", "c6", "c1*"]);
  const average = { name: pair("all"), value: 4 };
  assert.deepEqual(drawn({ own: rows[5], average }), ["c9", "c8", "c7", "c6", "all=", "c1*"]);
  // Among the last five, and with words for them, it is drawn where it stands.
  const overLast = pair("the last five");
  const low = { over: pair("the first five"), overLast };
  assert.deepEqual(drawn({ own: rows[5], ...low }), ["c8", "c7", "c6", "c5", "c1*"]);
  assert.deepEqual(
    drawn({ own: rows[4], ...low }),
    ["c9*", "c8", "c7", "c6", "c5"].map(
      (name) => name.replace("*", "") + (name === "c5" ? "*" : "")
    )
  );
  const over = (own) => ranks({ unit: UNITS.share, rows, period: "2026-01", own, ...low }).over.en;
  assert.deepEqual([rows[4], rows[5]].map(over), ["the first five", "the last five"]);
  // Under them all, it is last and never left out.
  assert.equal(drawn({ average: { ...average, value: 0.5 } }).at(-1), "all=");
  assert.equal(ranks({ unit: UNITS.share, rows: [], period: "2026-01" }), null);
});

test("a figure whose unit is none of ours is written the page's way on every row", () => {
  const show = (value, lang) => `${value} ${lang}`;
  const { value, rows } = ranks({ rows: [{ name: pair("a"), value: 4 }], period: "2026", show });
  assert.deepEqual([value.bg, rows[0].text.en], ["4 bg", "4 en"]);
});
