/**
 * The words a figure chooses: `src/lib/words.js`.
 *
 * A direction is read off the digits a reader sees, so each case here is the
 * same value printed to a different number of places.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { percentSigned } from "../src/lib/format.js";
import { counted, direction, listed } from "../src/lib/words.js";

test("a direction is the one the printed figure shows", () => {
  for (const value of [6, 0.05, 0.049, 0.0004, 0, -0.0004, -0.049, -0.05, -6]) {
    for (const digits of [0, 1, 2]) {
      const shown = percentSigned(value, digits, "en");
      const expected = /[1-9]/.test(shown) ? (value > 0 ? "up" : "down") : "flat";
      assert.equal(direction(value, digits), expected, `${value} is printed as ${shown}`);
    }
  }
});

test("no figure has no direction", () => {
  for (const value of [null, undefined, NaN, Infinity]) assert.equal(direction(value), "unsaid");
});

test("names are joined and counts agree the way each language does it", () => {
  const cities = ["a", "b", "c"];
  assert.equal(listed(cities, "bg"), "a, b и c");
  assert.equal(listed(cities, "en"), "a, b and c");
  assert.equal(listed(["a"], "bg"), "a");
  // 21 takes the plural in Bulgarian, where a Russian rule would give the singular.
  assert.deepEqual(
    [0, 1, 1.4, 2, 21].map((n) => counted(n, "one", "many")).join(" "),
    "many one one many many"
  );
});
