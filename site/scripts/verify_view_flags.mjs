#!/usr/bin/env node
/**
 * `view/flags.js`: a page's key explains the marks it prints, all of them and
 * no others.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { statusLettersUsed } from "../src/lib/view/flags.js";

test("the key names the letters the data uses and no others", () => {
  // A legend naming a marker nowhere on the chart is a question a reader cannot
  // answer. One figure can carry two letters, and each is explained.
  assert.deepEqual(statusLettersUsed([{ "2024-Q1": "e" }, { "2026-Q3": "pb" }]), ["b", "e", "p"]);
  assert.deepEqual(statusLettersUsed([{ "2024-Q1": "" }, {}, null]), []);

  const file = new URL("../../data/published/house_market.json", import.meta.url);
  const { status_by_period: flags } = JSON.parse(readFileSync(file, "utf-8")).price_index_real;
  const used = statusLettersUsed([flags]);
  assert.ok(used.length > 0);
  assert.deepEqual([...used].sort(), [...new Set(Object.values(flags).join(""))].sort());
});
