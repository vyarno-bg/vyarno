#!/usr/bin/env node
/**
 * What `/kalendar/` does with its rows in the reader's tab: the order of
 * «Последно обновени», the entries of «Следващите числа», the late mark, and a
 * window in words.
 *
 * The words are pinned as whole sentences for the shapes the table has, so a
 * change to how a run of days is joined is read here as the sentence a reader
 * gets. Every window the pipeline exports is then put through the same words,
 * so a table edit that produces a shape nobody pinned still has to say
 * «обикновено» and no year.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { comingUp, latestFirst, releaseIsLate, windowWords } from "../src/lib/view/calendar.js";
import { PUBLISHED_DIR } from "./published-payload.mjs";

const WINDOWS = JSON.parse(
  readFileSync(join(PUBLISHED_DIR, "..", "release_calendar.json"), "utf8")
);

const name = (s) => ({ bg: s, en: s });
const next = (over = {}) => ({
  period: "2026-12",
  window: { months: [], days: [15, 16] },
  unwatched: null,
  why: null,
  calendar: null,
  ...over,
});

test("«Последно обновени» is newest first, and the manifest's order between two read on one day", () => {
  const rows = [
    { key: "a", asOf: "2026-12-03" },
    { key: "b", asOf: "2026-12-20" },
    { key: "c", asOf: null },
    { key: "d", asOf: "2026-12-20" },
  ];
  assert.deepEqual(
    latestFirst(rows).map((r) => r.key),
    ["b", "d", "a", "c"]
  );
});

test("rows that would print the same entry share one, as late and as due as the earliest", () => {
  const rows = [
    { key: "x", name: name("X"), lateAfter: "2027-01-27", due: "2027-01-20", next: next() },
    { key: "y", name: name("Y"), lateAfter: "2027-01-25", due: "2027-01-22", next: next() },
    {
      key: "z",
      name: name("Z"),
      lateAfter: "2027-01-01",
      due: "2026-12-25",
      next: next({ window: { months: [], days: [1, 2] } }),
    },
    { key: "w", name: name("W"), lateAfter: null, due: null, next: next({ period: null }) },
  ];
  const entries = comingUp(rows);
  assert.deepEqual(
    entries.map((e) => e.names.map((n) => n.bg)),
    [["Z"], ["X", "Y"], ["W"]],
    "soonest due first, an undated entry last, and only identical entries merged"
  );
  assert.equal(entries[1].lateAfter, "2027-01-25");
  assert.equal(entries[1].due, "2027-01-20");
});

test("an entry is late only past its line, only by the reader's day, and never at build", () => {
  const entry = { lateAfter: "2027-01-27" };
  assert.equal(releaseIsLate(entry, ""), false, "the build has no day and calls nothing late");
  assert.equal(releaseIsLate(entry, "2027-01-27"), false, "the last day on time is on time");
  assert.equal(releaseIsLate(entry, "2027-01-28"), true);
  assert.equal(releaseIsLate({ lateAfter: null }, "2031-01-01"), false, "no line, no verdict");
});

test("a window reads as the days releases have landed on, in both languages", () => {
  const cases = [
    [
      { months: [], days: [1, 2, 3, 15, 16, 17, 18, 19, 20, 26, 27, 28, 29, 30, 31] },
      "обикновено между 15 и 20-о число или между 26-о число на месеца и 3-то на следващия",
      "usually between the 15th and the 20th or between the 26th of the month and the 3rd of the next",
    ],
    [
      { months: [], days: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20] },
      "обикновено между 1 и 20-о число на месеца",
      "usually between the 1st and the 20th of the month",
    ],
    [
      { months: [1, 4, 7, 10], days: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] },
      "обикновено през януари, април, юли или октомври, между 1 и 14-о число",
      "usually in January, April, July or October, between the 1st and the 14th",
    ],
    [
      { months: [5, 6], days: Array.from({ length: 31 }, (_, i) => i + 1) },
      "обикновено през май или юни",
      "usually in May or June",
    ],
    [
      { months: [2, 3, 4, 5], days: Array.from({ length: 31 }, (_, i) => i + 1) },
      "обикновено между февруари и май",
      "usually between February and May",
    ],
  ];
  for (const [window, bg, en] of cases) {
    assert.equal(windowWords(window, "bg"), bg);
    assert.equal(windowWords(window, "en"), en);
  }
});

test("every window the pipeline exports says «usually» and names no year", () => {
  for (const arm of WINDOWS.watched) {
    for (const release of arm.releases) {
      for (const [lang, usually] of [
        ["bg", "обикновено "],
        ["en", "usually "],
      ]) {
        const said = windowWords(release, lang);
        assert.ok(said.startsWith(usually), `${release.names} ${lang}: «${said}»`);
        assert.doesNotMatch(said, /\d{4}/, `${release.names} ${lang} names a year: «${said}»`);
        assert.doesNotMatch(said, /\s{2}|\s$|,\s*$/, `${release.names} ${lang}: «${said}»`);
      }
    }
  }
});
