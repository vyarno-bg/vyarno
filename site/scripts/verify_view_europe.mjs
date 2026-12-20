#!/usr/bin/env node
/**
 * Bulgaria among the 27: the order, the members left out, the EU's mark, and
 * the figures that must be the ones the rest of the site shows.
 *
 * Fixtures for the ranking, each holding the one property a case is about;
 * the committed payloads for the reconciliation, because what has to agree is
 * the files this repository ships.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  EU_AGGREGATE,
  EU_FIGURES,
  euFigureText,
  euPeriodText,
  euRanking,
  europeFirstScreen,
  europeView,
  halfYearDay,
  minimumWageAgainstLaw,
} from "../src/lib/view/europe.js";
import { published } from "./published-payload.mjs";

const NBSP = "\u00a0";

// Five members and the EU: two printed alike at one decimal, one with no
// figure, so a rank, a tie and a missing member are each one row here.
const BLOCK = {
  ref_period: "2026-11",
  frequency: "monthly",
  dataset: "prc_hicp_minr",
  source_url: "https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table",
  api_url:
    "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?time=2026-11",
  eu: 3.7,
  eu_status: null,
  values: { BG: 6.0, LT: 6.04, RO: 6.7, DE: 2.3, FR: 0.9 },
  status: { DE: "p" },
  missing: ["MT"],
};

const PAYLOAD = {
  inflation: BLOCK,
  minimum_wage: {
    ref_period: "2026-S2",
    frequency: "half-yearly",
    eu: null,
    values: { BG: 620, RO: 825, LU: 2771 },
    values_pps: { BG: 993, RO: 1393, LU: 2002 },
    status: {},
    status_pps: { BG: "e", RO: "e", LU: "e" },
    missing: [],
    not_applicable: { AT: "no national minimum wage", SE: "no national minimum wage" },
  },
  price_level: { ref_period: "2025", eu: 100, values: { BG: 63.2, DK: 141.8 }, missing: [] },
  net_earnings: {
    ref_period: "2024",
    eu: 29953.62,
    values: { BG: 14449.94, RO: 13877.39 },
    missing: [],
  },
};

test("members are ranked highest first, on the figure as printed", () => {
  const r = euRanking(PAYLOAD, "inflation");
  assert.deepEqual(
    r.rows.map((row) => [row.geo, row.rank]),
    [
      ["RO", 1],
      ["LT", 2],
      ["BG", 2],
      ["DE", 4],
      ["FR", 5],
    ],
    "6,04 and 6,0 both print as «6,0», so they share second and the next is fourth"
  );
  assert.equal(r.bg.rank, 2);
  assert.deepEqual(r.ties, ["LT"]);
  assert.equal(r.rows[r.bgIndex].geo, "BG");
  assert.equal(r.rows.find((row) => row.geo === "DE").flag, "p");
});

test("a member with no figure is named and not counted in «of»", () => {
  const r = euRanking(PAYLOAD, "inflation");
  assert.equal(r.of, 5);
  assert.deepEqual(r.missing, ["MT"]);
  assert.ok(!r.rows.some((row) => row.geo === "MT"));
});

test("the EU is Eurostat's own figure, placed among the members and never ranked", () => {
  const r = euRanking(PAYLOAD, "inflation");
  assert.deepEqual(r.eu, { geo: EU_AGGREGATE, value: 3.7, flag: null });
  assert.ok(!r.rows.some((row) => row.geo === EU_AGGREGATE), "the EU took a member's place");
  const at = r.table.findIndex((row) => row.geo === EU_AGGREGATE);
  assert.deepEqual(
    r.table.slice(at - 1, at + 2).map((row) => row.geo),
    ["BG", EU_AGGREGATE, "DE"]
  );
  assert.equal(r.table[at].rank, null);
  assert.deepEqual(r.scale, { min: 0, max: 6.7 });
});

test("the members without a minimum wage are excused, neither missing nor ranked", () => {
  const r = euRanking(PAYLOAD, "minimum_wage");
  assert.deepEqual(r.excused, ["AT", "SE"]);
  assert.deepEqual(r.missing, []);
  assert.equal(r.of, 3);
  assert.equal(r.eu, null, "Eurostat calculate no EU minimum wage");
  assert.deepEqual(
    r.rows.map((row) => row.geo),
    ["LU", "RO", "BG"]
  );
});

test("in purchasing power the minimum wage is the PPS column, with its own flags", () => {
  const r = euRanking(PAYLOAD, "minimum_wage", "pps");
  assert.equal(r.unit, "pps");
  assert.deepEqual(
    r.rows.map((row) => [row.geo, row.value, row.flag]),
    [
      ["LU", 2002, "e"],
      ["RO", 1393, "e"],
      ["BG", 993, "e"],
    ]
  );
  // A block with no second column answers in its own unit rather than none.
  assert.equal(euRanking(PAYLOAD, "inflation", "pps").unit, "eur");
});

test("a block without Bulgaria gives no ranking, and the first screen no tile", () => {
  const without = { ...PAYLOAD, price_level: { ...PAYLOAD.price_level, values: { DK: 141.8 } } };
  assert.equal(euRanking(without, "price_level"), null);
  assert.equal(euRanking(PAYLOAD, "gdp_per_head"), null);
  assert.equal(euRanking(null, "inflation"), null);
  const first = europeFirstScreen(without);
  assert.ok(!first.tiles.some((tile) => tile.key === "price_level"));
  assert.equal(first.prices, null);
});

test("the opening pair is the price index as published and our share of the EU's pay", () => {
  const first = europeFirstScreen(PAYLOAD);
  assert.deepEqual(first.prices, {
    value: 63.2,
    period: "2025",
    apiUrl: null,
  });
  assert.equal(first.pay.value, (100 * 14449.94) / 29953.62);
  assert.equal(first.pay.period, "2024");
  assert.equal(first.samePeriod, false, "two years quoted as one");
  assert.equal(
    europeFirstScreen({ ...PAYLOAD, net_earnings: { ...PAYLOAD.net_earnings, ref_period: "2025" } })
      .samePeriod,
    true
  );
  assert.deepEqual(
    first.tiles.map((tile) => tile.key),
    ["price_level", "net_earnings", "minimum_wage", "inflation"],
    "the tiles keep the page's order"
  );
});

test("each figure is written in its own unit", () => {
  assert.equal(euFigureText("price_level", 63.2, "bg"), "63,2%");
  assert.equal(euFigureText("gdp_per_head", 70, "en"), "70%");
  assert.equal(euFigureText("inflation", 6, "bg"), "6,0%");
  assert.equal(euFigureText("net_earnings", 14449.94, "bg"), `14${NBSP}450${NBSP}€`);
  assert.equal(euFigureText("minimum_wage", 620, "en"), "€620");
  assert.equal(euFigureText("minimum_wage", 993, "bg", "pps"), `993${NBSP}СПС`);
  assert.equal(euFigureText("minimum_wage", 1993, "en", "pps"), `1,993${NBSP}PPS`);
  // A falling price level is a figure with a minus a reader can see.
  assert.equal(euFigureText("inflation", -0.4, "en"), "−0.4%");
  assert.equal(euFigureText("unknown", 1, "bg"), "—");
  assert.equal(euFigureText("inflation", null, "bg"), "—");
});

test("a half-year is the day its minimum wage is in force", () => {
  assert.equal(halfYearDay("2026-S1"), "2026-01-01");
  assert.equal(halfYearDay("2026-S2"), "2026-07-01");
  assert.equal(halfYearDay("2026-07"), null);
  assert.equal(euPeriodText("2026-S2", "bg"), "1 юли 2026 г.");
  assert.equal(euPeriodText("2026-S1", "en"), "1 January 2026");
  // A year is said with its «г.», which `periodLong` leaves to the caller.
  assert.equal(euPeriodText("2025", "bg"), "2025 г.");
  assert.equal(euPeriodText("2025", "en"), "2025");
  assert.equal(euPeriodText("2026-11", "bg"), "ноември 2026 г.");
});

test("Eurostat's minimum wage and the law's are one figure only within a euro", () => {
  const payroll = { min_wage_gross_eur: 620.2, effective_year: 2026 };
  assert.deepEqual(minimumWageAgainstLaw(PAYLOAD, payroll), {
    eurostat: 620,
    law: 620.2,
    day: "2026-07-01",
    agrees: true,
  });
  assert.equal(
    minimumWageAgainstLaw(PAYLOAD, { ...payroll, min_wage_gross_eur: 660 }).agrees,
    false
  );
  // The 2027 table says nothing about July 2026.
  assert.equal(minimumWageAgainstLaw(PAYLOAD, { ...payroll, effective_year: 2027 }), null);
  assert.equal(minimumWageAgainstLaw(PAYLOAD, null), null);
});

test("the page's view reads its two payloads and the reader's one switch", () => {
  const payroll = { min_wage_gross_eur: 620.2, effective_year: 2026 };
  const view = europeView({ euCompare: PAYLOAD, payroll }, { minimum_wage: "pps" });
  assert.equal(view.rankings.minimum_wage.unit, "pps");
  assert.equal(view.rankings.inflation.unit, "eur");
  assert.equal(view.rankings.gdp_per_head, null);
  assert.equal(view.minimumWage.law, 620.2);
  assert.deepEqual(europeView({ euCompare: null, payroll: null }).first.tiles, []);
});

// ---------------------------------------------------------------------------
// The committed files: Bulgaria here is Bulgaria everywhere else on the site
// ---------------------------------------------------------------------------

const euCompare = published("eu_compare");

test("every figure the page draws has Bulgaria in it, ranked among most members", () => {
  if (!euCompare) return;
  for (const { key } of EU_FIGURES) {
    const r = euRanking(euCompare, key);
    assert.ok(r, `${key}: no ranking`);
    assert.equal(r.of + r.missing.length + r.excused.length, 27, `${key}: members unaccounted`);
    assert.ok(r.of >= 22, `${key}: ranked among ${r.of}`);
  }
});

test("Bulgaria's inflation is the calculator's at the month both carry", () => {
  const headline = published("hicp_headline");
  if (!euCompare || !headline) return;
  const r = euRanking(euCompare, "inflation");
  if (headline.is_flash || headline.ref_period !== r.period) return;
  assert.equal(r.bg.value, headline.headline_rate_pct);
});

test("Bulgaria's unemployment is /how/'s at the month both carry", () => {
  const unemployment = published("unemployment");
  if (!euCompare || !unemployment) return;
  const r = euRanking(euCompare, "unemployment");
  // A month only one of them carries is a refresh between two releases.
  const own = unemployment.series_by_period?.[r.period];
  if (Number.isFinite(own)) assert.equal(r.bg.value, own);
});

test("Bulgaria's minimum wage is the law's, in whole euro", () => {
  const payroll = published("payroll");
  if (!euCompare || !payroll) return;
  const both = minimumWageAgainstLaw(euCompare, payroll);
  if (!both) return;
  assert.ok(both.agrees, `Eurostat say €${both.eurostat} and the law €${both.law} on ${both.day}`);
  assert.equal(both.eurostat, Math.round(both.law));
});
