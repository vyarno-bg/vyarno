#!/usr/bin/env node
/**
 * The order a sortable table shows its rows in, `src/lib/sort.js`.
 *
 * What a reader takes from a sorted column is its first row, so the two ways to
 * get it wrong are both about the top: a row with no figure arriving there, and
 * a press on the column a reader already sorted by doing nothing they can see.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { nextSort, sortedBy } from "../src/lib/sort.js";

const ROWS = [
  { code: "a", name: "Варна", v: 3 },
  { code: "b", name: "Бургас", v: null },
  { code: "c", name: "Русе", v: 7 },
  { code: "d", name: "Плевен", v: 3 },
  { code: "e", name: "Шумен", v: Number.NaN },
  { code: "f", name: "Ямбол", v: -2 },
];
const codes = (rows) => rows.map((r) => r.code).join("");

test("a row with no figure goes last whichever way the column is sorted", () => {
  assert.equal(codes(sortedBy(ROWS, (r) => r.v, "desc")), "cadfbe");
  assert.equal(codes(sortedBy(ROWS, (r) => r.v, "asc")), "fadcbe");
});

test("ties keep the order the rows arrived in, in both directions", () => {
  // Варна before Плевен both ways: they tie at 3, and a table that swapped them
  // on every press would look as if it had re-read its figures.
  const down = codes(sortedBy(ROWS, (r) => r.v, "desc"));
  const up = codes(sortedBy(ROWS, (r) => r.v, "asc"));
  assert.ok(down.indexOf("a") < down.indexOf("d") && up.indexOf("a") < up.indexOf("d"));
});

test("names sort in the reader's alphabet, and the rows are not touched", () => {
  const before = JSON.stringify(ROWS);
  assert.equal(codes(sortedBy(ROWS, (r) => r.name, "asc", "bg")), "badcef");
  assert.equal(codes(sortedBy(ROWS, (r) => r.name, "desc", "bg")), "fecdab");
  assert.equal(JSON.stringify(ROWS), before, "sorting reordered the payload's own rows");
  assert.deepEqual(
    sortedBy(null, (r) => r),
    []
  );
});

test("the same column again turns it round, another starts its own way", () => {
  assert.deepEqual(nextSort({ key: "price", dir: "desc" }, "price"), { key: "price", dir: "asc" });
  assert.deepEqual(nextSort({ key: "price", dir: "asc" }, "price"), { key: "price", dir: "desc" });
  assert.deepEqual(nextSort({ key: "price", dir: "asc" }, "name", "asc"), {
    key: "name",
    dir: "asc",
  });
  assert.deepEqual(nextSort({ key: "name", dir: "asc" }, "years"), { key: "years", dir: "desc" });
});
