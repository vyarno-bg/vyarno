#!/usr/bin/env node
/**
 * Which published field feeds which figure on `/market/`.
 *
 * The page has no input on it, so nothing a reader does can reach any of this
 * and none of the calculator's suites calls it. What is left to get wrong is
 * the wiring itself: a figure read off the wrong block, a card dated by the
 * wrong publisher's clock, a table captioned with a period none of its cells
 * describes, two index lines drawn on one axis from two different bases. Each
 * renders a number that is correct and a claim that is not. The charts add one
 * rule of their own — every series is scaled from zero, because a y-axis
 * cropped to a property series' own range turns any of them into a cliff.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  marketVolume,
  marketAverageDeal,
  marketPriceRate,
  marketStructure,
  marketDealInYearsOfPay,
  marketCities,
  marketNsiNationalRate,
  plotSeries,
  marketVolumeSeries,
  marketPriceIndexSeries,
  marketGeneralPrices,
  marketPriceIndexRealSeries,
  nsiHousingPreliminary,
  marketRent,
  homesAgainstRents,
  marketRentSeries,
  marketAverageDealSeries,
  marketOverburdenSeries,
  marketBorrowedShare,
  statusLettersUsed,
  marketCityAffordability,
  marketCityPrices,
  marketEuComparison,
  EU_HORIZONS,
  EU_NEIGHBOUR,
  rankedWithAverages,
  marketSupply,
  marketPriceToIncome,
  marketHousingConditions,
  marketConditionsTable,
  CONDITIONS_DECIMALS,
  marketRegionPopulation,
  marketRegionPopulationLines,
  POPULATION_CHANGE_DECIMALS,
  marketFirstScreen,
  marketHeadlinePrice,
  newestHousing,
  isCarried,
} from "../src/lib/view/market.js";
import { published } from "./published-payload.mjs";
import { plotX } from "../src/lib/plot.js";
import { near } from "./near.mjs";

const read = published;

// ---------------------------------------------------------------------------
// `/market/` — which published field feeds which figure
// ---------------------------------------------------------------------------
//
// The page has no input on it, so nothing a reader does can reach these and
// nothing in the calculator's suites calls them. What is left to get wrong is
// the wiring itself: a figure read off the wrong block, a card dated by the
// wrong publisher's clock, a table captioned with a period none of its cells
// describes. Each of those renders a number that is correct and a claim that
// is not, which is the failure this layer exists to make testable.

/** The three Eurostat property cubes, shaped as `house_market.json` carries them. */
const HOUSE_MARKET = Object.freeze({
  ref_period: "2026-Q1",
  deals: {
    dataset: "prc_hpi_hsnq",
    source_url: "https://example.invalid/hsnq",
    api_url: "https://example.invalid/api/hsnq",
    // **The cube reaches a quarter past the payload's own `ref_period`, and it
    // has to.** `ref_period` is the quarter the gates ran against; the newest
    // key is whatever Eurostat's cube happened to reach. With the two equal in
    // the fixture, `max(keys)` and `ref_period` are the same string and no
    // assertion on this block can tell which one the wiring read — the
    // substitution `marketVolume`'s docstring warns about would report a real
    // count for a quarter nothing validated, with every suite green.
    series_by_period: {
      "2025-Q1": { total: 15000, new: 4800, existing: 10200 },
      "2025-Q4": { total: 20000, new: 6400, existing: 13600 },
      "2026-Q1": { total: 16227, new: 5181, existing: 11046 },
      "2026-Q2": { total: 30000, new: 9000, existing: 21000 },
    },
  },
  value: {
    dataset: "prc_hpi_hsvq",
    source_url: "https://example.invalid/hsvq",
    api_url: "https://example.invalid/api/hsvq",
    series_by_period: {
      "2026-Q1": { total: 1343368578, new: 565446130, existing: 777922448 },
    },
  },
  price_index: {
    dataset: "prc_hpi_q",
    source_url: "https://example.invalid/hpi",
    api_url: "https://example.invalid/api/hpi",
    // The rate's own reference quarter, which is NOT the payload's: Eurostat
    // publish the index a quarter further than the transaction cubes reach.
    rate_ref_period: "2026-Q2",
    annual_rate_pct: {
      "2026-Q1": { total: 14.8, new: 12.5, existing: 16.3 },
      "2026-Q2": { total: 13.1, new: 11.0, existing: 14.4 },
    },
    series_by_period: { "2026-Q1": { total: 272.63 } },
  },
  avg_deal_eur: {
    derived_from_api_urls: ["https://example.invalid/api/hsvq", "https://example.invalid/api/hsnq"],
    method: "value ÷ count",
    series_by_period: {
      "2026-Q1": { total: 82786.01, new: 109138.42, existing: 70425.72 },
    },
  },
});

/** Eurostat to 2026-Q2, a year of it, and НСИ a quarter ahead. */
const kinds = (total, fresh, existing) => ({ total, new: fresh, existing });
const EUROSTAT = Object.freeze({
  ref_period: "2026-Q2",
  deals: {
    source_url: "https://example.invalid/hsnq",
    api_url: "https://example.invalid/api/hsnq",
    series_by_period: {
      "2025-Q3": kinds(27205, 7628, 19577),
      "2026-Q2": kinds(20593, 6390, 14203),
    },
  },
  value: {
    source_url: "https://example.invalid/hsvq",
    api_url: "https://example.invalid/api/hsvq",
    series_by_period: {
      "2025-Q3": kinds(1875.9e6, 700e6, 1175.9e6),
      "2026-Q2": kinds(1732.6e6, 704.9e6, 1027.7e6),
    },
  },
  price_index: {
    source_url: "https://example.invalid/hpi",
    api_url: "https://example.invalid/api/hpi",
    base_year: 2015,
    rate_ref_period: "2026-Q2",
    series_by_period: {
      "2025-Q3": kinds(256.01, 240, 260),
      "2026-Q2": kinds(284.8, 259.7, 296.4),
    },
  },
  avg_deal_eur: {
    derived_from_api_urls: ["https://example.invalid/api/hsvq", "https://example.invalid/api/hsnq"],
    series_by_period: {
      "2025-Q3": kinds(68954.24, 91767.17, 60065.38),
      "2026-Q2": kinds(84135.39, 110312.99, 72357.95),
    },
  },
});
const announcing = (rows, file) => ({
  source_url: `https://example.invalid/${file}.xlsx`,
  ref_period: Object.keys(rows).sort().at(-1),
  series_by_period: rows,
});
const NSI = Object.freeze({
  national_deals_yoy: announcing(
    { "2026-Q2": kinds(-18.1, -15.4, -19.2), "2026-Q3": kinds(-23.9, -22.2, -24.5) },
    "sold"
  ),
  national_value_yoy: announcing({ "2026-Q3": kinds(-12.3, -7.9, -14.8) }, "paid"),
  national_price_index_yoy: announcing({ "2026-Q3": kinds(11.8, 13.3, 10.9) }, "prices"),
});

test("a quarter НСИ have announced reaches the page before Eurostat's count of it", () => {
  // It is the quarter in the news. The count is Eurostat's own a year earlier,
  // moved by НСИ's change; the quarter next to it, or the change of another
  // measure, gives a count just as plausible and never published by anybody.
  const newest = newestHousing(EUROSTAT, NSI);
  const v = marketVolume(newest);
  assert.equal(v.period, "2026-Q3");
  assert.equal(v.deals.value, 20700, "27 205 homes less 23,9%, to the hundred");
  assert.deepEqual([v.newBuild, v.existing], [5930, 14780]);
  assert.equal(marketAverageDeal(newest).avg.value, 79500, "1,645 billion € over 20 703 homes");
  assert.equal(marketPriceIndexSeries(newest).latest.value, 286);

  // The change is НСИ's as printed. Worked out again from two rounded counts the
  // new homes would read −22,7%.
  assert.deepEqual([v.changePct.value, v.changeNewPct, v.changeExistingPct], [-23.9, -22.2, -24.5]);
  assert.equal(v.changePct.sourceUrl, "https://example.invalid/sold.xlsx");
  assert.equal(v.changePct.method, null, "НСИ's own figure captioned as ours");

  // Marked on every series that carries it, at that quarter and at no other.
  for (const series of [
    marketVolumeSeries(newest),
    marketPriceIndexSeries(newest),
    marketAverageDealSeries(newest, "new"),
  ]) {
    assert.deepEqual(
      series.points.map((p) => isCarried(series, p.period)),
      [false, false, true]
    );
    assert.equal(series.carried.from, "2025-Q3");
    assert.match(series.carried.url, /xlsx$/, "the carried quarter names no НСИ file");
  }
  const { avg, carried, ...paid } = marketAverageDeal(newest);
  assert.equal(carried.to, "2026-Q3");
  // The table prints the sum, the count and the average of each kind in a row:
  // whoever divides them has to land on the average, give or take its step.
  for (const [kind, average, value, deals] of [
    ["total", avg.value, paid.totalValue, paid.deals],
    ["new", paid.newBuild, paid.newValue, paid.newDeals],
    ["existing", paid.existing, paid.existingValue, paid.existingDeals],
  ]) {
    assert.ok(Math.abs(value / deals - average) < 200, `${kind}: ${value} ÷ ${deals}`);
  }
  assert.equal(avg.derivedFrom.length, 4, "both publishers' halves of both sides of the division");

  // The file a reader takes away is Eurostat's, so the payload is left alone.
  assert.equal(EUROSTAT.deals.series_by_period["2026-Q3"], undefined);
  assert.equal(marketVolumeSeries(EUROSTAT).carried, null);
  assert.deepEqual(newestHousing(newest, NSI), newest, "carried twice is another figure");
});

test("Eurostat's own figure takes the place of ours, each cube the week it lands", () => {
  // The counts come out about a week before the sums. In that week the count is
  // theirs and the average still ours, and the page may not step back a quarter.
  const counted = structuredClone(EUROSTAT);
  counted.deals.series_by_period["2026-Q3"] = kinds(20711, 5938, 14773);
  const between = newestHousing(counted, NSI);
  assert.equal(between.ref_period, "2026-Q3");
  assert.equal(marketVolume(between).deals.value, 20711);
  assert.equal(marketVolume(between).carried, null);
  assert.equal(marketAverageDeal(between).avg.value, 79400);
  assert.ok(marketAverageDeal(between).carried);

  const whole = structuredClone(counted);
  whole.ref_period = "2026-Q3";
  whole.value.series_by_period["2026-Q3"] = kinds(1645e6, 644.7e6, 1000.3e6);
  whole.avg_deal_eur.series_by_period["2026-Q3"] = kinds(79426.39, 108571.91, 67711.37);
  whole.price_index.series_by_period["2026-Q3"] = kinds(286.24, 271.93, 288.31);
  const settled = newestHousing(whole, NSI);
  assert.equal(marketAverageDeal(settled).avg.value, 79426.39);
  assert.equal(marketPriceIndexSeries(settled).latest.value, 286.24);
  for (const block of [settled.deals, settled.value, settled.avg_deal_eur, settled.price_index]) {
    assert.equal(block.carried, undefined, "Eurostat's own quarter is marked as ours");
  }
});

test("nothing is carried off half an announcement, or without one", () => {
  // A count with no sum beside it would date the sales and the average apart.
  const { national_value_yoy: _, ...noSums } = NSI;
  assert.equal(newestHousing(EUROSTAT, noSums).ref_period, "2026-Q2");
  assert.equal(marketVolumeSeries(newestHousing(EUROSTAT, noSums)).to, "2026-Q2");
  // One purchase type short, and the split the chart draws would lose a line.
  const short = structuredClone(NSI);
  delete short.national_deals_yoy.series_by_period["2026-Q3"].new;
  assert.equal(newestHousing(EUROSTAT, short).ref_period, "2026-Q2");
  // No quarter a year earlier to move.
  const noBase = structuredClone(EUROSTAT);
  delete noBase.deals.series_by_period["2025-Q3"];
  assert.equal(newestHousing(noBase, NSI).ref_period, "2026-Q2");
  assert.equal(newestHousing(EUROSTAT, null), EUROSTAT);
  assert.equal(newestHousing(null, NSI), null);
});

test("the page's newest quarter is the newest either publisher has out", () => {
  // Off the committed files: the reader follows the news, and the news is НСИ's.
  const market = read("house_market");
  const nsi = read("nsi_housing");
  if (!market || !nsi) return; // no refresh in this checkout
  const newest = newestHousing(market, nsi);
  const announced = nsi.national_deals_yoy.ref_period;
  const latest = announced > market.ref_period ? announced : market.ref_period;
  for (const series of [
    marketVolumeSeries(newest),
    marketPriceIndexSeries(newest),
    marketAverageDealSeries(newest, "new"),
    marketAverageDealSeries(newest, "existing"),
  ]) {
    assert.equal(series.to, latest, `a chart stops at ${series.to} with ${latest} announced`);
  }
});

test("marketVolume reports the quarter the payload names, not the last key it holds", () => {
  // `ref_period` is the quarter the gates ran against. Reading `max(keys)`
  // instead would report whichever quarter a cube happened to reach — a real
  // Eurostat figure for a period nothing validated, which is the shape of every
  // silent-wrong-number failure on this page.
  const v = marketVolume(HOUSE_MARKET);
  assert.equal(v.period, "2026-Q1");
  assert.equal(v.deals.value, 16227);
  assert.equal(v.newBuild, 5181);
  assert.equal(v.existing, 11046);
  // Against 2025-Q1 the count is UP; against the quarter before it, down. A
  // wiring that reached for the neighbouring key would come back negative.
  assert.ok(v.changePct.value > 0, `year-on-year should be a rise, got ${v.changePct.value}`);
  assert.equal(v.changePct.value, ((16227 - 15000) / 15000) * 100);
  // One rule over all three rows of the table rather than three assertions:
  // each row's change is the year-on-year of ITS OWN count. New builds and
  // existing dwellings move differently in volume — which is why the payload
  // carries them apart — so the two crossed leaves both figures published, both
  // plausible and both against the wrong row.
  for (const [field, change, now, before] of [
    ["total", v.changePct.value, 16227, 15000],
    ["new", v.changeNewPct, 5181, 4800],
    ["existing", v.changeExistingPct, 11046, 10200],
  ]) {
    assert.ok(
      near(change, ((now - before) / before) * 100, 1e-9),
      `${field} is not its own change`
    );
  }
  assert.notEqual(v.changeNewPct, v.changeExistingPct);
  // The provenance travels with the figure or the page cannot print it.
  assert.equal(v.deals.sourceUrl, "https://example.invalid/hsnq");
  assert.deepEqual(v.changePct.derivedFrom, ["https://example.invalid/api/hsnq"]);
  assert.ok(v.changePct.method, "the year-on-year change is ours and says nothing about itself");
  // And a figure read verbatim discloses nothing, so the page cannot label
  // Eurostat's own count as our arithmetic.
  assert.equal(v.deals.method, null);
  assert.equal(v.deals.derivedFrom, null);

  const empty = marketVolume(null);
  assert.equal(empty.deals.value, null);
  assert.equal(empty.changePct.value, null);
});

test("marketAverageDeal carries the two figures its division is checkable from", () => {
  const d = marketAverageDeal(HOUSE_MARKET);
  assert.equal(d.avg.value, 82786.01);
  // Both sides of the division, at the SAME quarter as the quotient. The page
  // prints all three and invites the reader to do it themselves, so a numerator
  // from one quarter and a denominator from another is a page that fails its
  // own check while every individual figure stays a published one.
  assert.equal(d.totalValue, 1343368578);
  assert.equal(d.deals, 16227);
  assert.ok(Math.abs(d.avg.value - d.totalValue / d.deals) < 0.01);
  // Attributed to the VALUE cube, which is where the euro figure comes from,
  // and disclosed with both queries — one of them reproduces nothing.
  assert.equal(d.avg.sourceUrl, "https://example.invalid/hsvq");
  assert.equal(d.avg.derivedFrom.length, 2);
  assert.equal(d.newBuild, 109138.42);
  assert.equal(d.existing, 70425.72);
  // The same invitation, per purchase type: the page prints the numerator and
  // the denominator of EVERY row beside its quotient, so each row's two sides
  // have to be that row's. A new-build value over a new-build count is €109,138
  // and over an existing count it is €150,149 — both euro figures, one of them
  // an average of nothing, and only the row's own division says which.
  for (const [type, avg, value, deals] of [
    ["total", d.avg.value, d.totalValue, d.deals],
    ["new", d.newBuild, d.newValue, d.newDeals],
    ["existing", d.existing, d.existingValue, d.existingDeals],
  ]) {
    assert.ok(Math.abs(avg - value / deals) < 0.01, `${type}: ${avg} is not ${value} ÷ ${deals}`);
  }
});

test("marketPriceRate is dated by the index's own quarter, never the payload's", () => {
  // The index cube runs a quarter ahead of the transaction cubes, so the rate's
  // reference period is its own. Dated from `ref_period` the card would print
  // Eurostat's 2026-Q2 rate under a 2026-Q1 heading — a real figure under a
  // period it does not describe, and the payload carries both so nothing else
  // would notice.
  const r = marketPriceRate(HOUSE_MARKET);
  assert.equal(r.period, "2026-Q2");
  assert.equal(r.total.value, 13.1);
  assert.equal(r.total.refPeriod, "2026-Q2");
  assert.equal(r.newBuild, 11.0);
  assert.equal(r.existing, 14.4);
  // **Read, never derived.** The index level sits in the same payload and
  // dividing two of its members would be a rate НСИ warn can differ from the
  // one both publishers print, across their rebasing.
  assert.equal(r.total.method, null);
  assert.equal(r.total.derivedFrom, null);
});

/**
 * The tenure survey and the census, shaped as `house_market_structure.json`
 * carries them.
 *
 * **The tenure split is here in full, and the full split is what makes the
 * panel checkable.** Every share is on one base, so the column sums to the
 * published total and each sub-share sits inside its own total — a renter share
 * of 13.9% containing 2.2% at a market price. Two adjacent fields of the same
 * type read into each other's slot leave six percentages that are all published
 * and one table that no longer adds up, and a partial fixture cannot see it: a
 * field the fixture omits reads as `undefined` from either slot.
 */
const STRUCTURE = Object.freeze({
  tenure: {
    ref_period: "2025",
    total_pct: 100.0,
    owner_pct: 86.1,
    owner_with_mortgage_pct: 1.7,
    owner_no_mortgage_pct: 84.4,
    rent_pct: 13.9,
    rent_market_price_pct: 2.2,
    rent_reduced_or_free_pct: 11.7,
  },
  census_dwellings: {
    ref_period: "2021",
    total: 4258585,
    occupied: 2600911,
    unoccupied: 1657674,
    api_url: "https://example.invalid/api/cens",
  },
  housing_cost_overburden: { ref_period: "2025", value_pct: 6.9 },
});

test("marketStructure derives only the share, and dates each cube by its own clock", () => {
  // Four cubes on four clocks in one payload. A census from 2021 shown under
  // the tenure survey's year is a five-year-old dwelling count presented as
  // this year's, on the one page whose promise is that every figure carries the
  // period it describes.
  const s = marketStructure(STRUCTURE);
  assert.equal(s.owner.refPeriod, "2025");
  assert.equal(s.dwellings.refPeriod, "2021");
  assert.equal(s.unoccupied.refPeriod, "2021");
  // The overburden cube is read as a series, because the page draws it as a
  // chart and quotes its newest reading in the sentence above it. Its own year
  // travels with the series for that reason: two calls to get one figure and
  // its period is how a chart ends up captioned with a year the number beside
  // it does not share.
  assert.equal(marketOverburdenSeries(STRUCTURE).refPeriod, "2025");
  assert.equal(marketOverburdenSeries(STRUCTURE).value, 6.9);
  // …and it is not in `marketStructure`, so nothing can read it from
  // there and caption it with the tenure survey's year.
  assert.equal(s.overburden, undefined);
  // The share is ours and says so; the counts are Eurostat's and do not.
  assert.ok(Math.abs(s.unoccupiedPct.value - (1657674 / 4258585) * 100) < 1e-9);
  assert.equal(s.unoccupiedPct.refPeriod, "2021");
  assert.ok(s.unoccupiedPct.method, "the unoccupied share does not disclose itself");
  assert.deepEqual(s.unoccupiedPct.derivedFrom, ["https://example.invalid/api/cens"]);
  for (const key of ["owner", "ownerWithMortgage", "dwellings", "unoccupied"]) {
    assert.equal(s[key].method, null, `${key} is presented as our arithmetic and is not`);
  }
});

test("every figure on the structure panel is the published field of its own name", () => {
  // **The panel's slots are all the same type, so a wrong one is invisible in
  // the digit.** Occupied and unoccupied are both dwelling counts in the
  // millions; the renter total and the market-price renter share are both
  // percentages of one population. Read into each other's slot the page prints
  // an empty-stock share of 61% and a market-rent share larger than the whole
  // rented sector, with every number published and no gate in the pipeline able
  // to see a swap that happens in the browser.
  //
  // The unoccupied share is the one derived figure here and it recomputes from
  // the census block rather than from the panel, so it cannot see the panel's
  // own fields move — which is why it is checked AGAINST them below rather than
  // against the payload a second time.
  const s = marketStructure(STRUCTURE);
  const c = STRUCTURE.census_dwellings;
  const t = STRUCTURE.tenure;

  assert.deepEqual(
    [s.dwellings.value, s.occupied.value, s.unoccupied.value],
    [c.total, c.occupied, c.unoccupied]
  );
  assert.ok(
    near(s.unoccupiedPct.value, (100 * s.unoccupied.value) / s.dwellings.value, 1e-9),
    "the share on the panel is not the share of the two counts printed beside it"
  );

  assert.deepEqual(
    [
      s.owner.value,
      s.ownerWithMortgage.value,
      s.ownerNoMortgage.value,
      s.renter.value,
      s.renterAtMarketPrice.value,
      s.renterReducedOrFree.value,
    ],
    [
      t.owner_pct,
      t.owner_with_mortgage_pct,
      t.owner_no_mortgage_pct,
      t.rent_pct,
      t.rent_market_price_pct,
      t.rent_reduced_or_free_pct,
    ]
  );
  // The identities the column is a table rather than six percentages: each pair
  // of sub-shares adds to its own total, and the two totals to the published
  // 100%. A reader checks the column by adding it up, so the panel has to add
  // up on the values the panel itself returns.
  assert.ok(near(s.ownerWithMortgage.value + s.ownerNoMortgage.value, s.owner.value, 1e-9));
  assert.ok(near(s.renterAtMarketPrice.value + s.renterReducedOrFree.value, s.renter.value, 1e-9));
  assert.ok(near(s.owner.value + s.renter.value, t.total_pct, 1e-9));
});

test("marketDealInYearsOfPay reads the all-activities GROSS row, and dates both halves", () => {
  // Two publishers, joined here because neither published file may carry the
  // other's number. Three ways this goes wrong and none of them is visible in
  // the figure: a sector row instead of the all-activities one, a net wage
  // instead of the gross the caption names, and one period standing for both.
  const sectorSalary = {
    ref_period: "2025-Q4",
    source_url: "https://example.invalid/nsi-wages",
    sectors: [
      { en_name: "Construction", value_eur: 1100 },
      { en_name: "Total", value_eur: 1407 },
      { en_name: "Information and communication", value_eur: 3900 },
    ],
  };
  const y = marketDealInYearsOfPay(HOUSE_MARKET, sectorSalary);
  assert.equal(y.monthlyGrossEur, 1407, "the wage is not НСИ's all-activities row");
  assert.ok(Math.abs(y.value - 82786.01 / (1407 * 12)) < 1e-12);
  // **Both periods, because the figure describes both.** With no wage cell for
  // the deal's quarter the two part, and a card naming one of them describes
  // half its own arithmetic.
  assert.equal(y.dealPeriod, "2026-Q1");
  assert.equal(y.wagePeriod, "2025-Q4");
  assert.equal(y.wageUrl, "https://example.invalid/nsi-wages");
  assert.ok(/GROSS/.test(y.method), "the method does not say which wage this divides by");
  // The sector rows are unreachable: there is no argument to pass one through.
  assert.equal(marketDealInYearsOfPay(HOUSE_MARKET, { ...sectorSalary, sectors: [] }).value, null);
  assert.equal(marketDealInYearsOfPay(null, sectorSalary).value, null);
});

test("marketDealInYearsOfPay divides a quarter's deal by THAT quarter's wage", () => {
  // НСИ publish a quarter's wages weeks before Eurostat publish its deals, so
  // the newest wage is usually a quarter ahead of the newest deal — and НСИ's
  // wages are seasonal, 2025-Q4 running 5.1% over Q3 in the published series.
  // The ratio takes the cell for the deal's own quarter where НСИ carry it.
  const sectorSalary = {
    ref_period: "2026-Q2",
    source_url: "https://example.invalid/nsi-wages",
    sectors: [
      {
        en_name: "Total",
        value_eur: 1444,
        series_by_period: { "2025-Q4": 1369, "2026-Q1": 1407, "2026-Q2": 1444 },
      },
    ],
  };
  const y = marketDealInYearsOfPay(HOUSE_MARKET, sectorSalary);
  assert.equal(y.monthlyGrossEur, 1407, "the wage is not the deal's own quarter");
  assert.ok(Math.abs(y.value - 82786.01 / (1407 * 12)) < 1e-12);
  assert.equal(y.wagePeriod, "2026-Q1", "the wage is dated by a quarter it was not read at");
  // A deal quarter НСИ have no cell for keeps the newest wage, under its own date.
  const later = { ...HOUSE_MARKET, ref_period: "2026-Q3" };
  assert.equal(marketDealInYearsOfPay(later, sectorSalary).wagePeriod, "2026-Q2");

  // Preliminary is said of the wage's own year, which НСИ leave open for two more.
  const open = (years) => ({ ...sectorSalary, preliminary_years: years });
  assert.equal(marketDealInYearsOfPay(later, open(["2026"])).wagePreliminary, true);
  assert.equal(marketDealInYearsOfPay(later, open([])).wagePreliminary, false);
  const winter = { ...HOUSE_MARKET, ref_period: "2025-Q4" };
  assert.equal(marketDealInYearsOfPay(winter, open(["2026"])).wagePreliminary, false);
  assert.equal(marketDealInYearsOfPay(winter, open(["2025", "2026"])).wagePreliminary, true);
});

test("marketCities dates each column by its own workbook and each row by its own cell", () => {
  // Three periods can disagree in this table. HPI_2.6 and HSI_2.4.5 are two
  // files on НСИ's portal and either can be republished first; each city row is
  // dated by the newest quarter that city carries, so one missing from the
  // latest release keeps the quarter it has; and the payload's own
  // `ref_period` belongs to the NATIONAL block, which this table never draws.
  // Any of the three under a single caption is figures from two periods under a
  // heading claiming one — a misstatement with no wrong digit in it.
  const nsiHousing = {
    ref_period: "2026-Q2",
    national_price_index_yoy: { ref_period: "2026-Q2", value_pct: { total: 13.1 } },
    city_price_index_yoy: {
      ref_period: "2026-Q1",
      source_url: "https://example.invalid/HPI_2.6.xlsx",
      cities: [
        {
          code: "sofiya",
          name_bg: "София",
          name_en: "Sofia",
          ref_period: "2026-Q1",
          value_pct: 16.0,
        },
        { code: "ruse", name_bg: "Русе", name_en: "Ruse", ref_period: "2025-Q4", value_pct: -5.8 },
      ],
    },
    city_deals_yoy: {
      ref_period: "2025-Q4",
      source_url: "https://example.invalid/HSI_2.4.5.xlsx",
      cities: [
        {
          code: "sofiya",
          name_bg: "София",
          name_en: "Sofia",
          ref_period: "2025-Q4",
          value_pct: -19.2,
        },
      ],
    },
  };
  const c = marketCities(nsiHousing);
  assert.equal(
    c.pricePeriod,
    "2026-Q1",
    "the price column is dated by something other than HPI_2.6"
  );
  assert.equal(
    c.dealsPeriod,
    "2025-Q4",
    "the sales column is dated by something other than HSI_2.4.5"
  );
  assert.notEqual(c.pricePeriod, nsiHousing.ref_period, "the table is dated by the national block");
  assert.equal(c.priceUrl, "https://example.invalid/HPI_2.6.xlsx");
  assert.equal(c.dealsUrl, "https://example.invalid/HSI_2.4.5.xlsx");

  // Joined on the city code, never zipped by position: the sales workbook
  // covers a shorter window, so a city in one and not the other has to come
  // back with a null rather than with its neighbour's figure.
  assert.deepEqual(
    c.cities.map((x) => [x.code, x.pricePct, x.pricePeriod, x.dealsPct, x.dealsPeriod]),
    [
      ["sofiya", 16.0, "2026-Q1", -19.2, "2025-Q4"],
      ["ruse", -5.8, "2025-Q4", null, null],
    ]
  );
  // Русе's price is a quarter behind its own column, which is exactly what the
  // cell has to be able to say.
  assert.notEqual(c.cities[1].pricePeriod, c.pricePeriod);
  assert.deepEqual(marketCities(null).cities, []);
});

test("marketNsiNationalRate is НСИ's own cell, reconcilable against Eurostat's", () => {
  // Both publishers' figure for one statistic is on the page deliberately: a
  // reader who checks one against the other finds they agree. That only works
  // while this reads НСИ's block rather than falling through to Eurostat's.
  const n = marketNsiNationalRate({
    national_price_index_yoy: {
      ref_period: "2026-Q1",
      source_url: "https://example.invalid/HPI_1.3.xlsx",
      value_pct: { total: 14.8, new: 12.5, existing: 16.3 },
    },
  });
  assert.equal(n.value, 14.8);
  assert.equal(n.refPeriod, "2026-Q1");
  assert.equal(n.sourceUrl, "https://example.invalid/HPI_1.3.xlsx");
  assert.equal(n.newBuild, 12.5);
  assert.equal(n.existing, 16.3);
  // Selected, never computed: §2.1.1 of НСИ's licence forbids distributing
  // производни произведения, so a disclosure here would be describing a breach.
  assert.equal(n.method, null);
  assert.equal(marketNsiNationalRate(null).value, null);
});

test("the live payloads still carry every field the market wiring reads", () => {
  // The fixtures above pin the wiring; this pins the contract they stand for.
  // A pipeline that stopped writing `rate_ref_period` or renamed
  // `city_deals_yoy` leaves every fixture test green and takes cards off the
  // published page — the one failure a fixture cannot see.
  const market = read("house_market");
  const structure = read("house_market_structure");
  const nsi = read("nsi_housing");
  const sector = read("sector_salary");
  if (!market || !structure || !nsi || !sector) return; // no refresh in this checkout

  assert.ok(marketVolume(market).deals.value > 0);
  assert.ok(marketAverageDeal(market).avg.value > 0);
  assert.equal(typeof marketPriceRate(market).total.value, "number");
  assert.ok(marketPriceRate(market).period, "the published index carries no rate_ref_period");
  assert.ok(marketStructure(structure).unoccupiedPct.value > 0);
  assert.ok(marketDealInYearsOfPay(market, sector).value > 0);
  assert.ok(marketNsiNationalRate(nsi).value != null);

  const cities = marketCities(nsi);
  assert.ok(cities.cities.length >= 6, `only ${cities.cities.length} cities reach the table`);
  assert.ok(cities.pricePeriod && cities.dealsPeriod, "a column reaches the table undated");
  for (const city of cities.cities) {
    assert.ok(city.nameBg && city.nameEn, `${city.code} is named in one language only`);
    assert.ok(city.pricePeriod, `${city.code}'s price cell is undated`);
  }
});

// ---------------------------------------------------------------------------
// `/market/`'s cross-city affordability table — the three-payload join
// ---------------------------------------------------------------------------

/** имот.bg's archive, shaped as `city_price.json` carries it. */
const CITY_PRICE = Object.freeze({
  as_of: "2026-08-16",
  source_url: "https://example.invalid/imot",
  city_pages: ["sofiya", "varna", "vratsa", "smolyan"],
  cities: [
    {
      code: "sofiya",
      bg_name: "София",
      en_name: "Sofia",
      source_url: "https://example.invalid/imot/sofiya",
      historical: [
        { year: 2020, eur_per_m2_median: 1200, n_districts: 100 },
        { year: 2021, eur_per_m2_median: 1300, n_districts: 100 },
        { year: 2022, eur_per_m2_median: 1400, n_districts: 102 },
      ],
    },
    {
      code: "varna",
      bg_name: "Варна",
      en_name: "Varna",
      source_url: "https://example.invalid/imot/varna",
      // Half as many districts again by the end, which is the composition
      // change the row has to disclose.
      historical: [
        { year: 2020, eur_per_m2_median: 900, n_districts: 20 },
        { year: 2021, eur_per_m2_median: 1000, n_districts: 24 },
        { year: 2022, eur_per_m2_median: 1150, n_districts: 30 },
      ],
    },
    {
      code: "vratsa",
      bg_name: "Враца",
      en_name: "Vratsa",
      source_url: "https://example.invalid/imot/vratsa",
      historical: [
        { year: 2020, eur_per_m2_median: 400, n_districts: 12 },
        { year: 2021, eur_per_m2_median: 480, n_districts: 12 },
        { year: 2022, eur_per_m2_median: 640, n_districts: 12 },
      ],
    },
    {
      // имот.bg publish this city and their archive starts after the base year.
      code: "smolyan",
      bg_name: "Смолян",
      en_name: "Smolyan",
      source_url: "https://example.invalid/imot/smolyan",
      historical: [{ year: 2022, eur_per_m2_median: 700, n_districts: 8 }],
    },
  ],
});

/** НСИ's quarters, shaped as `region_salary.json` carries them. */
const REGION_SALARY = Object.freeze({
  ref_period: "2022-Q2",
  is_preliminary: true,
  preliminary_years: ["2022"],
  dataset: "Labour_1.1.2.2",
  source_url: "https://example.invalid/nsi/en.xlsx",
  source_url_bg: "https://example.invalid/nsi/bg.xlsx",
  regions: [
    {
      code: "sofiya",
      bg_name: "София(столица)",
      en_name: "Sofia cap.",
      value_eur: 1600,
      // Q1 and Q2 differ in every year, so a wiring that read the wrong quarter
      // — or averaged the four — comes back with a figure no assertion here
      // could mistake for the right one.
      series_by_period: {
        "2020-Q1": 1000,
        "2020-Q2": 1200,
        "2020-Q3": 1300,
        "2020-Q4": 1500,
        "2021-Q1": 1100,
        "2021-Q2": 1300,
        "2021-Q3": 1400,
        "2021-Q4": 1600,
        "2022-Q1": 1400,
        "2022-Q2": 1600,
      },
    },
    {
      code: "varna",
      bg_name: "Варна",
      en_name: "Varna",
      value_eur: 1000,
      series_by_period: {
        "2020-Q1": 700,
        "2020-Q2": 800,
        "2020-Q3": 850,
        "2020-Q4": 950,
        "2021-Q1": 780,
        "2021-Q2": 880,
        "2021-Q3": 900,
        "2021-Q4": 1000,
        "2022-Q1": 900,
        "2022-Q2": 1000,
      },
    },
    {
      code: "vratsa",
      bg_name: "Враца",
      en_name: "Vratsa",
      value_eur: 900,
      series_by_period: {
        "2020-Q1": 600,
        "2020-Q2": 700,
        "2020-Q3": 720,
        "2020-Q4": 800,
        "2021-Q1": 680,
        "2021-Q2": 780,
        "2021-Q3": 800,
        "2021-Q4": 880,
        "2022-Q1": 800,
        "2022-Q2": 900,
      },
    },
    {
      code: "smolyan",
      bg_name: "Смолян",
      en_name: "Smolyan",
      value_eur: 800,
      series_by_period: {
        "2020-Q2": 600,
        "2020-Q3": 610,
        "2021-Q2": 700,
        "2021-Q3": 710,
        "2022-Q2": 800,
        "2022-Q3": 810,
      },
    },
    {
      // НСИ publish a wage for it and имот.bg serve no page: the one область
      // that is in a payload here and can never be a row.
      code: "sofia-oblast",
      bg_name: "София",
      en_name: "Sofia",
      value_eur: 1100,
      series_by_period: {
        "2020-Q2": 900,
        "2020-Q3": 910,
        "2021-Q2": 1000,
        "2021-Q3": 1010,
        "2022-Q2": 1100,
        "2022-Q3": 1110,
      },
    },
  ],
});

const PAYROLL = Object.freeze({
  employee_contrib_rates: {
    pension: 0.0658,
    pension2: 0.022,
    sickness_maternity: 0.014,
    unemployment: 0.004,
    health: 0.032,
    total: 0.1378,
  },
  employer_contrib_rates: {
    pension: 0.0822,
    pension2: 0.028,
    sickness_maternity: 0.021,
    unemployment: 0.006,
    health: 0.048,
    total: 0.1852,
  },
  work_accident: { min: 0.004, max: 0.011 },
  income_tax_rate: 0.1,
  max_insurable_income_eur: 2300,
  min_wage_gross_eur: 620.2,
});

/** One row out of the answer, by код. */
const rowFor = (result, code) => result.rows.find((r) => r.code === code);

test("marketCityAffordability reads one quarter per year, and averages nothing", () => {
  // **The licence property and the seasonal one, held together.** НСИ forbid
  // distributing производни и сборни произведения, so every wage in this table
  // has to be a cell they printed rather than a mean of four — and the same
  // selection is what stops the two ends of a comparison describing different
  // seasons. A year's mean would fail both at once, and the figure it produced
  // would sit in a plausible column with nothing on the page to contradict it.
  const a = marketCityAffordability(CITY_PRICE, REGION_SALARY, PAYROLL);
  assert.equal(a.quarter, "Q2", "the anchor quarter is not the payload's own ref_period");
  assert.equal(a.baseYear, 2020);
  assert.equal(a.latestYear, 2022);
  assert.deepEqual(a.years, [2020, 2021, 2022]);

  for (const row of a.rows) {
    const series = REGION_SALARY.regions.find((r) => r.code === row.code).series_by_period;
    for (const point of row.points) {
      // The cell itself, by identity: `2020-Q2` and not the mean of 2020, and
      // not `2020-Q1` either.
      assert.equal(
        point.gross,
        series[`${point.year}-Q2`],
        `${row.code} ${point.year} divides by a wage НСИ did not print at Q2`
      );
    }
  }

  // …and it is that област's own wage. A lookup that fell back to the first row
  // would put София's 1600 under Варна's name, on a table whose whole point is
  // that the two differ (`docs/site.md` §"A correct formula fed the wrong
  // number").
  assert.equal(rowFor(a, "varna").latest.gross, 1000);
  assert.equal(rowFor(a, "vratsa").latest.gross, 900);

  // The net is the published payroll table's, not a constant frozen here: at
  // 13.78% and 10% the 1600 gross pays 1241.568 net, and 70 m² at €1400 is
  // 98,000 over twelve months of it.
  const sofia = rowFor(a, "sofiya");
  assert.ok(near(sofia.latest.net, 1600 * (1 - 0.1378) * 0.9, 1e-9));
  assert.ok(near(sofia.latest.value, (1400 * a.m2) / (sofia.latest.net * 12), 1e-12));
  assert.equal(a.m2, 70, "the size is not the one the calculator itself defaults to");
});

test("the window is the years both publishers cover, whichever is ahead", () => {
  // **The failure this refuses emptied the whole section, silently.** The two
  // release on their own clocks: ended at НСИ's own year, the first quarter of
  // a January имот.bg had not scraped yet failed every city's newest-year check
  // at once, and 25 rows became none with no error anywhere — a table of
  // nothing is exactly what "no city has both halves" produces.
  const a = marketCityAffordability(CITY_PRICE, REGION_SALARY, PAYROLL);
  assert.deepEqual([a.baseYear, a.latestYear], [2020, 2022]);

  // НСИ a year ahead: the table stays on the newest year that can be computed.
  const wagesAhead = {
    ...REGION_SALARY,
    ref_period: "2023-Q2",
    regions: REGION_SALARY.regions.map((r) => ({
      ...r,
      series_by_period: { ...r.series_by_period, "2023-Q2": r.series_by_period["2022-Q2"] + 100 },
    })),
  };
  const ahead = marketCityAffordability(CITY_PRICE, wagesAhead, PAYROLL);
  assert.equal(ahead.latestYear, 2022, "НСИ publishing first empties the table");
  // The mark is the year's the table stands on, whichever quarter НСИ are at.
  const open = (years) => ({ ...wagesAhead, preliminary_years: years });
  assert.equal(a.preliminary, true);
  assert.equal(marketCityAffordability(CITY_PRICE, open(["2023"]), PAYROLL).preliminary, false);
  assert.equal(
    marketCityAffordability(CITY_PRICE, open(["2022", "2023"]), PAYROLL).preliminary,
    true
  );
  assert.ok(ahead.rows.length >= 3);

  // имот.bg a year ahead: the same, from the other side.
  const pricesAhead = {
    ...CITY_PRICE,
    cities: CITY_PRICE.cities.map((c) => ({
      ...c,
      historical: [...c.historical, { ...c.historical.at(-1), year: 2023 }],
    })),
  };
  const other = marketCityAffordability(pricesAhead, REGION_SALARY, PAYROLL);
  assert.equal(other.latestYear, 2022, "имот.bg publishing first empties the table");
  assert.ok(other.rows.length >= 3);

  // And the anchor follows НСИ's own quarter rather than being written down.
  const q3 = { ...REGION_SALARY, ref_period: "2022-Q3" };
  assert.equal(marketCityAffordability(CITY_PRICE, q3, PAYROLL).quarter, "Q3");
});

test("an област with no row is named rather than dropped", () => {
  // A table of three under a heading saying «по градове» reads as the country.
  // Each absence keeps its own reason, since the sentence printed for one is
  // false of the others: an archive that starts after this table does, an област
  // with no city of its own, and a city a refresh came back without.
  const a = marketCityAffordability(CITY_PRICE, REGION_SALARY, PAYROLL);
  const why = (r) => Object.fromEntries(r.omitted.map((o) => [o.code, o.why]));
  assert.deepEqual(why(a), { smolyan: "short", "sofia-oblast": "noTown" });
  const but = (change) => ({ ...CITY_PRICE, cities: CITY_PRICE.cities.flatMap(change) });
  const skipped = but((c) => (c.code === "vratsa" ? [] : c));
  assert.equal(why(marketCityAffordability(skipped, REGION_SALARY, PAYROLL)).vratsa, "noPrice");
  const behind = but((c) =>
    c.code === "vratsa" ? { ...c, historical: c.historical.slice(0, -1) } : c
  );
  assert.equal(why(marketCityAffordability(behind, REGION_SALARY, PAYROLL)).vratsa, "noPrice");
  // Every област НСИ publish is accounted for: a row or a name, never gone.
  assert.deepEqual(
    [...a.rows.map((r) => r.code), ...a.omitted.map((o) => o.code)].sort(),
    REGION_SALARY.regions.map((r) => r.code).sort()
  );
  // Both Софии keep the picker's own names, so the област is not the capital
  // wearing the same word.
  assert.equal(a.omitted.find((o) => o.code === "sofia-oblast").bgName, "Софийска област");
  assert.equal(rowFor(a, "sofiya").bgName, "София");
});

test("the affordability rows are ordered by the newest reading", () => {
  // The finding IS the order: the capital is not at the top of it, and a table
  // sorted by anything else buries that. Nothing else in the section says so —
  // there is no chart here, so the ordering carries the whole comparison and
  // the prose above quotes the rows it produced.
  const a = marketCityAffordability(CITY_PRICE, REGION_SALARY, PAYROLL);
  assert.deepEqual(
    a.rows.map((r) => r.code),
    ["varna", "sofiya", "vratsa"]
  );
  assert.ok(rowFor(a, "varna").latest.value > rowFor(a, "sofiya").latest.value);
  assert.deepEqual(
    a.aboveCapital.map((r) => r.code),
    ["varna"],
    "the cities above the capital are not the ones the order says they are"
  );
  // Two of the three got dearer against pay and София got easier, which is what
  // makes this count a count rather than the number of rows.
  assert.deepEqual(a.against, { state: "dearer", cities: 2 });
  assert.ok(rowFor(a, "sofiya").changePct < 0);
  // At a tenth of today's prices every city went the other way, and the sentence
  // says so rather than that prices rose more in none of them.
  const cut = {
    ...CITY_PRICE,
    cities: CITY_PRICE.cities.map((c) => ({
      ...c,
      historical: c.historical.map((h) =>
        h.year === a.latestYear ? { ...h, eur_per_m2_median: h.eur_per_m2_median / 10 } : h
      ),
    })),
  };
  assert.deepEqual(marketCityAffordability(cut, REGION_SALARY, PAYROLL).against, {
    state: "cheaper",
    cities: 3,
  });
});

test("the city a home takes the most years in need not reach back to the base year", () => {
  // The tile says «най-много в …» over a table of every city, so a city left out
  // of the comparison over time still counts for what a home takes today.
  const usual = marketCityAffordability(CITY_PRICE, REGION_SALARY, PAYROLL);
  assert.equal(usual.most.code, "varna");
  const dear = {
    ...CITY_PRICE,
    cities: CITY_PRICE.cities.map((c) =>
      c.code === "smolyan"
        ? { ...c, historical: [{ year: usual.latestYear, eur_per_m2_median: 9000 }] }
        : c
    ),
  };
  const a = marketCityAffordability(dear, REGION_SALARY, PAYROLL);
  assert.ok(!a.rows.some((r) => r.code === "smolyan"));
  assert.equal(a.most.code, "smolyan");
  assert.ok(a.most.latest.value > a.rows[0].latest.value);
  const first = marketFirstScreen({
    cityPrice: dear,
    regionSalary: REGION_SALARY,
    payroll: PAYROLL,
  });
  assert.equal(first.years.highest.bgName, "Смолян");
});

test("the live payloads still carry the affordability wiring's own fields", () => {
  // The contract behind the fixtures above: имот.bg's `historical` blocks and
  // НСИ's quarterly series both, joined at a quarter neither payload knows the
  // other has. An НСИ release that moved `ref_period` to a quarter their archive
  // does not reach back to empties this table with every fixture test green.
  const cityPrice = read("city_price");
  const regionSalary = read("region_salary");
  const payroll = read("payroll");
  if (!cityPrice || !regionSalary || !payroll) return; // no refresh in this checkout

  const a = marketCityAffordability(cityPrice, regionSalary, payroll);
  assert.ok(a.rows.length >= 20, `only ${a.rows.length} cities reach the table`);
  assert.ok(a.capital, "the capital has no row, so nothing on the page can be read against it");
  assert.equal(a.refPeriod, regionSalary.ref_period);
  for (const row of a.rows) {
    assert.ok(row.bgName && row.enName, `${row.code} is named in one language only`);
    assert.equal(row.points.length, a.years.length, `${row.code} has a year missing from its path`);
    assert.ok(row.latest.value > 0 && row.base.value > 0, `${row.code} draws a non-positive year`);
  }
  // Every област is a row or a named absence, on the live payloads too.
  assert.equal(a.rows.length + a.omitted.length, regionSalary.regions.length);
});

// ---------------------------------------------------------------------------
// `/market/`'s series — the shape every chart is drawn from
// ---------------------------------------------------------------------------

test("plotSeries clamps its own floor at zero and offers no way to raise it", () => {
  // **The honesty contract of the whole file.** A y-axis cropped to a property
  // series' own range turns any of them into a cliff, and the way to keep that
  // off the page is to leave no caller a floor to set — not to ask them nicely.
  const rising = plotSeries({ "2020-Q1": 80, "2020-Q2": 100, "2020-Q3": 260 });
  assert.equal(rising.min, 0, "a positive series does not start at zero");
  assert.equal(rising.max, 260);

  // A signed series keeps its negative half: Eurostat's annual rate ran from
  // +34.6% to −26.8%, and a plot that cropped either end would be describing a
  // different market. What is invariant is that ZERO IS INSIDE the scale.
  const signed = plotSeries({ "2009-Q3": -26.8, "2007-Q4": 34.6, "2026-Q1": 14.8 });
  assert.equal(signed.min, -26.8);
  assert.equal(signed.max, 34.6);

  // Never a floor above zero, whatever the data does.
  const narrow = plotSeries({ a: 250, b: 255, c: 260 });
  assert.equal(narrow.min, 0, "a narrow band cropped its own axis");
  assert.ok(narrow.min <= 0 && narrow.max >= 0);

  // The reference is inside the extent, because a plot whose own rule sits off
  // the top has drawn everything except the thing it is about.
  const ratio = plotSeries({ 2024: 67.75 }, { reference: 100 });
  assert.equal(ratio.max, 100);
  assert.equal(ratio.reference, 100);

  // The readings a text alternative needs, and the order the points come in.
  //
  // **Keyed by quarter, because a quarter is what every series on this page is
  // keyed by and an integer-like key sorts itself.** JavaScript enumerates
  // `{2021:…, 2019:…}` in ascending numeric order whatever the insertion order
  // was, so an unsorted implementation comes back sorted and the ordering claim
  // holds vacuously. `"2021-Q1"` is not an array index, so the object hands back
  // insertion order and the sort is the only thing that can produce this. Every
  // chart, every text alternative and every strip row on `/market/` is built out
  // of `first`, `latest`, `from` and `to`, so an unordered series draws the
  // record backwards and reports the oldest quarter as the newest reading.
  const many = plotSeries({ "2021-Q1": 5, "2019-Q3": 9, "2020-Q2": 1 });
  assert.deepEqual(
    many.points.map((p) => p.period),
    ["2019-Q3", "2020-Q2", "2021-Q1"]
  );
  assert.equal(many.peak.period, "2019-Q3");
  assert.equal(many.trough.period, "2020-Q2");
  assert.equal(many.first.period, "2019-Q3");
  assert.equal(many.latest.period, "2021-Q1");
  assert.equal(many.from, "2019-Q3");
  assert.equal(many.to, "2021-Q1");

  assert.deepEqual(plotSeries(null).points, []);
  assert.equal(plotSeries(null).min, 0);
});

test("a series asked for one purchase type never comes back with another's", () => {
  // Every quarterly block on this page is a `{period: {total, new, existing}}`
  // map and one lift-out reads all of them, so a fall-through to `total`
  // collapses the split everywhere at once: the two average-deal lines the
  // chart draws APART — the gap between them is what the mix caveat is about —
  // land on top of each other. Three distinct series is the property.
  for (const [name, of] of [
    ["avg deal", (purchase) => marketAverageDealSeries(HOUSE_MARKET, purchase)],
  ]) {
    const values = ["total", "new", "existing"].map((p) => of(p).latest?.value);
    assert.ok(
      values.every(Number.isFinite),
      `${name} returns no reading for one of the three purchase types: ${values}`
    );
    assert.equal(new Set(values).size, 3, `${name} draws ${values} for three different questions`);
  }
  // Named, so the fall-through is caught by the figure rather than only by the
  // three being unequal: `total` is the mean over the whole quarter's mix and
  // sits BETWEEN the two, which is what makes a fall-through plausible.
  assert.equal(marketAverageDealSeries(HOUSE_MARKET, "new").latest.value, 109138.42);
  assert.equal(marketAverageDealSeries(HOUSE_MARKET, "existing").latest.value, 70425.72);
  assert.equal(marketAverageDealSeries(HOUSE_MARKET, "total").latest.value, 82786.01);
});

test("each drawn series carries the level its own units are defined against", () => {
  // `reference` is what the numbers are measured from, so it is a claim about
  // what they MEAN rather than a drawing option. An index measured from 100 is
  // what 100 € of its base year is now, which is how the page prints it; the
  // same series referenced at 0 is a level with no anchor, and a rate
  // referenced at 100 puts its own zero line — the whole reading of a signed
  // series — off the bottom of the plot and reports every quarter of a 21-year
  // record as a fall. Held as a table over all ten series rather than on the two
  // it happened to be asserted for, so a new one has to say which it is.
  const market = read("house_market");
  const structure = read("house_market_structure");
  if (!market || !structure) return; // no refresh in this checkout

  const borrowed = marketBorrowedShare(market, read("credit"), read("mortgage"));
  const expected = [
    // An index: 100 is the base year, which is what the euro are read from.
    [100, "index", marketPriceIndexSeries(market)],
    [100, "indexReal", marketPriceIndexRealSeries(market)],
    // A signed change: zero is the reading, so the axis has to contain it by
    // definition rather than by whatever the data happened to do.
    // A share that CROSSES zero: a year below the rule is one the loan book
    // shrank, so the axis has to contain it by definition rather than by
    // whatever the three publishers happened to do that decade.
    [0, "borrowedNet", borrowed.net],
    // A count, a euro figure and a share of the population are defined against
    // nothing, and a rule drawn at an invented level would be ours. The gross
    // count is one of those: a share of a whole rather than a change.
    [null, "borrowedGross", borrowed.gross],
    [null, "volume", marketVolumeSeries(market)],
    [null, "dealNew", marketAverageDealSeries(market, "new")],
    [null, "dealExisting", marketAverageDealSeries(market, "existing")],
    [null, "overburden", marketOverburdenSeries(structure)],
  ];
  for (const [reference, name, series] of expected) {
    assert.equal(series.reference, reference, `${name} is defined against ${series.reference}`);
  }
});

test("marketRent cites the publisher's page and queries the row", () => {
  // `hicp_categories.json` carries ONE databrowser page for the whole cube and
  // a query per row, so the two halves of a source line come from two places.
  // Built from the row alone the caption has no page to offer and sends a
  // reader to raw JSON as its first destination — on the page whose argument is
  // that a sceptic can follow the link and check.
  const payload = {
    source_url: "https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table",
    categories: [
      {
        groups: [
          { cp_code: "CP045", annual_rate_pct: 3.3, ref_period: "2026-06", api_url: "x/CP045" },
          {
            cp_code: "CP041",
            annual_rate_pct: 10.1,
            ref_period: "2026-06",
            api_url: "https://ec.europa.eu/eurostat/api/x?coicop=CP041",
          },
        ],
      },
    ],
  };
  const rent = marketRent(payload);
  assert.equal(rent.value, 10.1);
  assert.equal(rent.refPeriod, "2026-06");
  assert.match(rent.sourceUrl, /databrowser/, "the rent line cites no page a reader can browse");
  assert.match(rent.apiUrl, /CP041/, "the query behind the rent figure is not the rent row's");

  // CP041 is actual rents paid. CP04 sweeps in water, electricity and gas, and
  // a section asking what housing costs against incomes reads very differently
  // on it — so the row is found by its code and never by position.
  assert.equal(
    marketRent({ ...payload, categories: [{ groups: [payload.categories[0].groups[0]] }] }),
    null,
    "a payload without the rent row returns something for the page to render"
  );
  assert.equal(marketRent(null), null);
});

test("rents and homes share a scale of months, from the year both are 100 in", () => {
  const homes = marketPriceIndexSeries(read("house_market"));
  const { baseYear, rents, homes: beside } = marketRentSeries(read("hicp_categories"), homes);
  const block = read("hicp_categories").rents;

  assert.equal(baseYear, block.index_base_year);
  assert.equal(rents.from, `${baseYear}-01`);
  assert.equal(rents.to, read("hicp_categories").ref_period, "not the newest month out");
  assert.equal(rents.latest.value, block.index_by_period[rents.to]);
  assert.equal(beside.from, `${baseYear}-Q1`);
  assert.equal(beside.latest.value, homes.latest.value);

  // A quarter stands at the middle one of its months and answers for all three.
  const months = rents.points.map((p) => p.period);
  const xOf = (i) => plotX(beside.grid.offset + i, beside.grid.n, 600);
  for (const [i, { period, value }] of beside.points.entries()) {
    const middle = `${period.slice(0, 5)}${String(3 * period.slice(-1) - 1).padStart(2, "0")}`;
    const at = months.indexOf(middle);
    assert.ok(at > 0, `${period} is drawn past the last month of rents`);
    assert.ok(near(xOf(i), plotX(at, months.length, 600), 1e-9), `${period} is out of its place`);
    const said = beside.byMonth.filter((p) => p.value === value).map((p) => p.period);
    assert.ok(months.slice(at - 1, at + 2).every((month) => said.includes(month)));
  }
  // Between two quarters the dot of a month walks the straight line drawn there,
  // and past either end there is no line for it to stand on.
  const dots = beside.byMonth.map((p) => p.drawn);
  assert.deepEqual([dots.at(0), dots.at(-1)], [null, null]);
  const steps = dots.slice(1, 5).map((dot, i) => dots[i + 2] - dot);
  assert.ok(near(steps[0], steps[1], 1e-9) && near(steps[1], steps[2], 1e-9), `${steps}`);
});

test("the homes line is left out where it would not share the rents' scale", () => {
  const hicp = read("hicp_categories");
  const homes = marketPriceIndexSeries(read("house_market"));
  assert.equal(marketRentSeries(hicp, { ...homes, baseYear: 2025 }).homes, null);
  assert.equal(marketRentSeries(hicp, null).homes, null);
  assert.equal(marketRentSeries({ ...hicp, rents: undefined }, homes), null);

  // A quarter of homes the rents have not reached has no month to stand at.
  const short = Object.fromEntries(
    Object.entries(hicp.rents.index_by_period).filter(([month]) => month <= "2020-07")
  );
  const cut = marketRentSeries({ rents: { ...hicp.rents, index_by_period: short } }, homes);
  assert.equal(cut.homes.to, "2020-Q2");
});

test("prices against rents are said to disagree with incomes only while they do", () => {
  const lines = (rent, home) => ({
    baseYear: 2015,
    rents: { latest: { value: rent } },
    homes: { latest: { value: home } },
  });
  const reversed = (rent, home, off) => homesAgainstRents(lines(rent, home), off).reversed;
  assert.deepEqual(homesAgainstRents(lines(164, 286), -36), {
    year: 2015,
    rent: 164,
    home: 286,
    reversed: true,
  });
  assert.equal(reversed(286, 164, 36), true);
  assert.equal(reversed(286, 164, -36), false);
  assert.equal(reversed(164, 286, 36), false);
  assert.equal(reversed(164.1, 164.4, -36), false, "the page prints one amount for both");
  assert.equal(homesAgainstRents({ ...lines(164, 286), homes: null }, -36), null);
  assert.equal(homesAgainstRents(null, -36), null);
});

test("the index carries the payload's base year, never the quarter its record opens at", () => {
  // Eurostat set the index to 100 at the base year and publish it from a decade
  // before, so a base read off the first quarter names 2005 as the year a home
  // cost 100 €. And they rebase: `I25_Q` puts today at 109 instead of 273.
  const block = (base_year) => ({
    price_index: {
      base_year,
      series_by_period: { "2005-Q1": { total: 60 }, "2026-Q1": { total: 250 } },
    },
    price_index_real: { base_year, series_by_period: { "2005-Q1": 90, "2026-Q1": 160 } },
  });
  for (const base of [2015, 2025]) {
    assert.equal(marketPriceIndexSeries(block(base)).baseYear, base);
    assert.equal(marketPriceIndexRealSeries(block(base)).baseYear, base);
  }
  assert.equal(marketPriceIndexSeries(null).baseYear, null);
});

test("what homes did is set beside the site's own inflation, on one base year or not at all", () => {
  // `/inflacia/` answers what 100 € of 2015 is from this same index. Two bases
  // in one sentence would compare 100 € of one year with 100 € of another.
  const hicp = read("hicp_headline");
  const market = read("house_market");
  if (!hicp || !market) return; // no refresh in this checkout
  const base = market.price_index.base_year;
  const g = marketGeneralPrices(hicp, base);
  assert.equal(g.value, hicp.latest_index.value);
  assert.equal(g.refPeriod, hicp.latest_index.time);
  assert.equal(g.apiUrl, hicp.api_url_index);
  assert.equal(marketGeneralPrices({ ...hicp, index_base_year: base + 10 }, base), null);
  assert.equal(marketGeneralPrices(hicp, null), null);
  assert.equal(marketGeneralPrices(null, base), null);
});

test("a price change its publisher may still correct is marked, and a settled one is not", () => {
  const market = {
    price_index: {
      rate_ref_period: "2026-Q2",
      status_by_period: { "2026-Q2": { total: "p" }, "2022-Q1": { total: "b" } },
    },
  };
  // Where Eurostat have the quarter, their letter decides, newest or not.
  assert.equal(nsiHousingPreliminary("2026-Q2", "2026-Q2", market), true);
  assert.equal(
    nsiHousingPreliminary("2022-Q1", "2026-Q2", market),
    false,
    "a break is not a draft"
  );
  assert.equal(nsiHousingPreliminary("2026-Q1", "2026-Q2", market), false);
  const settled = { price_index: { rate_ref_period: "2026-Q2", status_by_period: {} } };
  assert.equal(nsiHousingPreliminary("2026-Q2", "2026-Q2", settled), false);

  // НСИ publish first, so for a week or more every quarter is one Eurostat have
  // not flagged. Unflagged there is unknown rather than settled.
  assert.equal(nsiHousingPreliminary("2026-Q3", "2026-Q3", market), true);

  // The menu, the calendar and the city pages do not load Eurostat's file.
  assert.equal(nsiHousingPreliminary("2026-Q3", "2026-Q3"), true);
  assert.equal(nsiHousingPreliminary("2026-Q2", "2026-Q3"), false);
  assert.equal(nsiHousingPreliminary(null, null), false);

  const nsi = {
    national_price_index_yoy: { ref_period: "2026-Q3", value_pct: { total: 11.8 } },
    city_price_index_yoy: {
      ref_period: "2026-Q3",
      cities: [
        { code: "sofiya", ref_period: "2026-Q3", value_pct: 9.4 },
        { code: "ruse", ref_period: "2026-Q1", value_pct: 5 },
      ],
    },
    city_deals_yoy: {
      ref_period: "2026-Q2",
      cities: [{ code: "sofiya", ref_period: "2026-Q2", value_pct: -3 }],
    },
  };
  assert.equal(marketHeadlinePrice(nsi, market).preliminary, true);
  assert.equal(marketHeadlinePrice(nsi).preliminary, true);
  assert.equal(marketHeadlinePrice(null).preliminary, false);
  assert.deepEqual(
    marketCities(nsi, market).cities.map((c) => [c.pricePreliminary, c.dealsPreliminary]),
    [
      [true, true],
      [false, false],
    ]
  );
});

test("every market series a chart is drawn from contains zero in its scale", () => {
  // The rule above, held over the functions that actually feed the page rather
  // than over a fixture. A new series function that forgot the clamp would draw
  // a chart nothing else on the site would question.
  const market = read("house_market");
  const structure = read("house_market_structure");
  if (!market || !structure) return; // no refresh in this checkout

  const borrowed = marketBorrowedShare(market, read("credit"), read("mortgage"));
  const all = {
    borrowedNet: borrowed.net,
    borrowedGross: borrowed.gross,
    volume: marketVolumeSeries(market),
    index: marketPriceIndexSeries(market),
    indexReal: marketPriceIndexRealSeries(market),
    dealNew: marketAverageDealSeries(market, "new"),
    dealExisting: marketAverageDealSeries(market, "existing"),
    overburden: marketOverburdenSeries(structure),
    permitsAnnual: marketSupply(market).permits.annual,
    permitsDrawn: marketSupply(market, read("nsi_housing")).permits.drawn,
    costLine: marketSupply(market).costAgainstPrice.lines[0],
    newBuildLine: marketSupply(market).costAgainstPrice.lines[1],
    priceToIncomeEu: marketPriceToIncome(structure).lines[0],
    priceToIncomeBg: marketPriceToIncome(structure).lines[1],
    overcrowdingEu: marketHousingConditions(structure).overcrowding.lines[0],
    overcrowdingBg: marketHousingConditions(structure).overcrowding.lines[1],
    overcrowdingPoor: marketHousingConditions(structure).overcrowding.split.halves[1],
    withParentsEu: marketHousingConditions(structure).withParents.lines[0],
    withParentsBg: marketHousingConditions(structure).withParents.lines[1],
    withParentsMen: marketHousingConditions(structure).withParents.split.halves[1],
    populationBg: marketRegionPopulationLines(structure, "BG").lines[0],
    populationVidinOld: marketRegionPopulationLines(structure, "vidin").lines[2],
  };
  for (const [name, series] of Object.entries(all)) {
    assert.ok(series.points.length > 4, `${name} carries ${series.points.length} points`);
    assert.ok(series.min <= 0, `${name} starts its axis at ${series.min}, above zero`);
    assert.ok(series.max >= 0, `${name}'s axis stops at ${series.max}, below zero`);
    assert.ok(series.sourceUrl, `${name} reaches a chart with no source to caption it`);
    assert.ok(series.apiUrl, `${name} reaches a chart with no query to check it against`);
  }
});

test("the two index columns share a base, so one table serves both", () => {
  // The nominal index and the deflated one are the same statistic measured two
  // ways, in two columns of one table. That only works while they are on ONE
  // base: `tipsho30` on a different unit would still fill a plausible column.
  const market = read("house_market");
  if (!market) return;

  const nominal = marketPriceIndexSeries(market);
  const real = marketPriceIndexRealSeries(market);
  assert.equal(nominal.reference, 100);
  assert.equal(real.reference, 100);
  assert.deepEqual(
    real.points.map((p) => p.period),
    nominal.points.map((p) => p.period),
    "the two indices cover different quarters, so a shared x axis misaligns them"
  );
  // Each averages 100 over its own base year — the identity the pipeline gates
  // and the reason the two are comparable at all.
  for (const [name, series] of [
    ["nominal", nominal],
    ["deflated", real],
  ]) {
    const base = series.points.filter((p) => p.period.startsWith("2015-Q"));
    assert.equal(base.length, 4, `${name} carries ${base.length} quarters of its base year`);
    const mean = base.reduce((sum, p) => sum + p.value, 0) / 4;
    assert.ok(Math.abs(mean - 100) < 0.05, `${name} averages ${mean} across 2015, not 100`);
  }
  // The deflated series has no purchase split, so asking for one must not
  // silently return the total under a new-build label.
  assert.equal(marketPriceIndexRealSeries(market).points.length, real.points.length);
});

test("Eurostat's flags reach the page at the periods they are on, and nowhere else", () => {
  // A break is the publisher declining to call two stretches one measurement.
  // Drawn at the wrong quarter it qualifies the wrong point; drawn everywhere it
  // qualifies nothing.
  const market = read("house_market");
  if (!market) return;

  const nominal = marketPriceIndexSeries(market);
  const real = marketPriceIndexRealSeries(market);
  const periods = new Set(nominal.points.map((p) => p.period));
  for (const [name, series] of [
    ["nominal", nominal],
    ["deflated", real],
  ]) {
    assert.ok(Object.keys(series.flags).length > 0, `${name} carries no flags`);
    for (const [period, letter] of Object.entries(series.flags)) {
      assert.ok(periods.has(period), `${name} flags ${period}, which the series does not carry`);
      assert.match(letter, /^[bepd]+$/, `${name} flags ${period} as ${letter}`);
    }
    assert.ok(
      Object.keys(series.flags).length < series.points.length,
      `${name} flags every point it has, which marks nothing`
    );
  }
  // The key names the letters the data uses and no others: a legend naming a
  // marker nowhere on the chart is a question a reader cannot answer.
  const used = statusLettersUsed([nominal.flags, real.flags]);
  assert.ok(used.length > 0);
  assert.deepEqual(used, [...new Set(used)]);
  for (const letter of used) {
    assert.ok(
      Object.values(nominal.flags).concat(Object.values(real.flags)).join("").includes(letter),
      `the key names ${letter} and no point carries it`
    );
  }
  assert.deepEqual(statusLettersUsed([{}, null]), []);
});

test("each city's history ends on the figure in that city's own column", () => {
  const nsi = read("nsi_housing");
  if (!nsi) return;

  const cities = marketCities(nsi);
  assert.ok(cities.cities.length >= 6);
  for (const city of cities.cities) {
    assert.ok(city.priceSeries.points.length > 8, `${city.code} carries no history`);
    // Two histories per row, both quarterly percentage changes, both in the
    // same shape: crossed, the price history under the table is that city's
    // sales record, and only the tie back to the row's own cell can see it.
    // HPI_2.6 runs from 2015 and HSI_2.4.5 from 2022, so the two are not
    // interchangeable records either.
    for (const [column, series, value, period] of [
      ["price", city.priceSeries, city.pricePct, city.pricePeriod],
      ["sales", city.dealsSeries, city.dealsPct, city.dealsPeriod],
    ]) {
      assert.equal(
        series.latest?.value ?? null,
        value,
        `${city.code}'s ${column} history ends off it`
      );
      assert.equal(series.to, period, `${city.code}'s ${column} history ends in another quarter`);
    }
  }
});

test("the borrowed share joins two publishers in one currency, over the same twelve months", () => {
  // The one figure on the page built from three payloads, and every seam in it
  // is a wrong NUMBER rather than a wrong picture: Eurostat's value cube is in
  // euro and both lenders are in millions of them, ЕЦБ publish the lending
  // before the changeover in leva so the payload converts it and says so, and
  // twelve months of lending over three quarters of sales is a share wrong by
  // the fourth.
  //
  // Recomputed here from the raw cubes rather than through the same helpers, so
  // a wrong argument in the wiring cannot agree with itself.
  const market = read("house_market");
  const credit = read("credit");
  const mortgage = read("mortgage");
  if (!market || !credit || !mortgage) return; // no refresh in this checkout

  const borrowed = marketBorrowedShare(market, credit, mortgage);
  /** The twelve months a quarter closes, newest first, and its four quarters. */
  const monthsTo = (quarter) => {
    const last = Number(quarter.slice(0, 4)) * 12 + 3 * Number(quarter.at(-1)) - 1;
    return Array.from({ length: 13 }, (_, i) => {
      const at = last - i;
      return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, "0")}`;
    });
  };
  const paidEurM = (quarter) =>
    [0, 3, 6, 9].reduce((sum, i) => {
      const [year, month] = monthsTo(quarter)[i].split("-");
      return sum + market.value.series_by_period[`${year}-Q${Number(month) / 3}`].total;
    }, 0) / 1e6;

  const housing = credit.outstanding.volume_by_period.housing;
  for (const point of borrowed.net.points) {
    const months = monthsTo(point.period);
    const grew = housing[months[0]] - housing[months[12]];
    assert.ok(
      near(point.value, (grew / paidEurM(point.period)) * 100, 1e-9),
      `${point.period}: ${point.value} is not БНБ's year over Eurostat's`
    );
  }

  const block = mortgage.new_business.monthly_volume;
  const volume = block.series_by_period;
  const split = mortgage.new_business_split.renegotiated_share_by_period;
  const lent = (quarter) =>
    monthsTo(quarter)
      .slice(0, 12)
      .reduce((sum, period) => sum + volume[period] * (1 - split[period] / 100), 0);

  assert.ok(borrowed.gross.points.length > 0, "no gross line from a euro payload");
  for (const { period, value } of borrowed.gross.points) {
    assert.ok(
      near(value, (lent(period) / paidEurM(period)) * 100, 1e-9),
      `${period}: ${value} is not what ЕЦБ lent, in euro, against Eurostat's turnover`
    );
  }
  assert.equal(borrowed.convertedBefore, block.converted_before);

  // The sentence's «между» is the two counts of ONE year, the lower one first,
  // and the newest year both have, named by the month it ends with.
  const shared = borrowed.gross.points
    .map((p) => p.period)
    .filter((period) => borrowed.net.points.some((p) => p.period === period));
  const period = shared.at(-1);
  assert.equal(
    period,
    market.ref_period,
    "the sales are out for a quarter the share stops short of"
  );
  const ends = [borrowed.net, borrowed.gross].map(
    (line) => line.points.find((p) => p.period === period).value
  );
  assert.deepEqual(borrowed.between, {
    period,
    opens: monthsTo(period)[11],
    closes: monthsTo(period)[0],
    low: Math.min(...ends),
    high: Math.max(...ends),
  });

  // A payload that does not say it is euro throughout draws no lending line and
  // names no conversion: its months before the changeover may be leva, which
  // against a euro denominator is a share 1.96 times too high.
  const unmarked = {
    ...mortgage,
    new_business: { ...mortgage.new_business, monthly_volume: { ...block, currency: undefined } },
  };
  const refused = marketBorrowedShare(market, credit, unmarked);
  assert.equal(refused.gross.points.length, 0, "a volume not marked EUR was drawn");
  assert.equal(refused.convertedBefore, null);
  assert.equal(refused.between, null, "a range was read off one count");

  // **The two lines share one x-axis, so where the shorter one starts inside it
  // has to be a fact rather than a guess.** Placed at its own indices it is
  // stretched across the whole box and every reading lands under a year it does
  // not describe — a picture that is wrong while every digit in it is published.
  for (const [name, series] of [
    ["net", borrowed.net],
    ["gross", borrowed.gross],
  ]) {
    assert.equal(series.span, borrowed.axis.length, `${name} is placed on a different axis`);
    assert.deepEqual(
      series.points.map((p) => p.period),
      borrowed.axis.slice(series.offset, series.offset + series.points.length),
      `${name}'s readings do not sit on the years its offset claims`
    );
  }
});

test("marketCityPrices puts every published city in one table, dearest first", () => {
  // The table a reader searching «цена на квадратен метър» lands on. A city
  // dropped here is a city that reader cannot find, and a row carrying the
  // file's date or link instead of its own page's misdates whichever city
  // имот.bg had not recomputed yet.
  const cityPrice = read("city_price");
  const m2 = marketCityPrices(cityPrice);
  const priced = cityPrice.cities.filter((c) => c.eur_per_m2_median > 0);
  assert.equal(m2.rows.length, priced.length, "a priced city has no row");
  for (let i = 1; i < m2.rows.length; i += 1) {
    assert.ok(m2.rows[i - 1].eurPerM2 >= m2.rows[i].eurPerM2, "not dearest first");
  }
  for (const row of m2.rows) {
    const city = cityPrice.cities.find((c) => c.code === row.code);
    assert.equal(row.eurPerM2, city.eur_per_m2_median);
    assert.equal(row.pageDate, city.snapshot_date, `${row.code} is dated by another page`);
    assert.equal(row.sourceUrl, city.source_url, `${row.code} links another page`);
  }
  // имот.bg's own day, and the oldest of them: the day we read the pages is
  // ours, and `/market/`, the map and its card print this one as theirs.
  const dated = {
    ...cityPrice,
    as_of: "2026-12-09",
    cities: cityPrice.cities.map((c, i) => ({
      ...c,
      snapshot_date: i === 3 ? "28.11.2026" : "3.12.2026",
    })),
  };
  assert.equal(marketCityPrices(dated).asOf, "2026-11-28");
  const undated = { ...dated, cities: dated.cities.map((c) => ({ ...c, snapshot_date: null })) };
  assert.equal(marketCityPrices(undated).asOf, "2026-12-09");

  // A city with no median is left out rather than printed as «0 €».
  const holed = {
    ...cityPrice,
    cities: [
      ...cityPrice.cities,
      { code: "x", bg_name: "Х", en_name: "X", eur_per_m2_median: null },
    ],
  };
  assert.equal(marketCityPrices(holed).rows.length, priced.length);
  assert.deepEqual(marketCityPrices(null).rows, []);
});

// ---------------------------------------------------------------------------
// Bulgaria against the EU
// ---------------------------------------------------------------------------

/** Four members and both aggregates, shaped as `price_index_eu` carries them. */
function euBlock({ rates = true } = {}) {
  const at = (q15, y21, y25, y26) => ({
    "2015-Q1": q15,
    "2021-Q2": y21,
    "2025-Q2": y25,
    "2026-Q2": y26,
  });
  return {
    dataset: "prc_hpi_q",
    source_url: "https://example.invalid/prc_hpi_q",
    api_url: "https://example.invalid/api/prc_hpi_q?unit=I15_Q",
    api_url_rate: "https://example.invalid/api/prc_hpi_q?unit=RCH_A",
    base_year: 2015,
    not_published: { EL: "none" },
    series_by_geo: {
      // The EU average rose fastest of all here, so a ranking that let an
      // aggregate in would push every member down a place.
      EU27_2020: at(100, 100, 150, 300),
      EA21: at(100, 100, 150, 290),
      BG: at(99, 140, 240, 280),
      PT: at(98, 150, 230, 268),
      RO: at(101, 120, 200, 230),
      // Hungary's index begins after the five-year anchor in this fixture, so
      // it has no five-year change and must have no five-year row.
      HU: { "2015-Q1": 100, "2025-Q2": 200, "2026-Q2": 232 },
    },
    status_by_geo: { BG: { "2026-Q2": "p" } },
    ...(rates
      ? {
          // Eurostat's own rates, deliberately NOT the index ratio: Bulgaria's
          // cells divide to 16.67% and Portugal's to 16.52%, and the published
          // rates put Portugal first, which is what the page has to say.
          annual_rate_pct: { EU27_2020: 4.7, EA21: 4.0, BG: 15.5, PT: 16.5, RO: 12.1, HU: 16.0 },
          rate_status: { BG: "p" },
          rate_ref_period: "2026-Q2",
        }
      : {}),
  };
}

test("the EU 1-year rank is Eurostat's published rate, never the index divided", () => {
  const year = marketEuComparison({ price_index_eu: euBlock() }).nominal.rankings.year;
  assert.deepEqual(
    year.rows.map((r) => r.geo),
    ["PT", "HU", "BG", "RO"]
  );
  assert.equal(year.bg.value, 15.5);
  assert.equal(year.bg.rank, 3);
  assert.equal(year.bg.flag, "p", "the rate's own flag, not the index's");
  assert.equal(year.apiUrl, "https://example.invalid/api/prc_hpi_q?unit=RCH_A");
  assert.equal(year.method, null, "a published figure was captioned as ours");

  // Rates at another quarter than the series ends describe another release:
  // the year is then ours, from the index, and says so.
  const stale = { ...euBlock(), rate_ref_period: "2026-Q1" };
  const computed = marketEuComparison({ price_index_eu: stale }).nominal.rankings.year;
  assert.ok(near(computed.bg.value, (280 / 240 - 1) * 100, 1e-9));
  assert.ok(computed.method && computed.derivedFrom?.length === 1);
  assert.equal(computed.apiUrl, stale.api_url);
});

test("the EU and the euro area sit beside the ranking and never inside it", () => {
  for (const horizon of EU_HORIZONS) {
    const r = marketEuComparison({ price_index_eu: euBlock() }).nominal.rankings[horizon];
    assert.ok(!r.rows.some((row) => ["EU27_2020", "EA21"].includes(row.geo)));
    assert.ok(r.eu && Number.isFinite(r.eu.value), `${horizon}: no EU figure beside the rank`);
    assert.ok(r.euroArea && Number.isFinite(r.euroArea.value));
  }
  const five = marketEuComparison({ price_index_eu: euBlock() }).nominal.rankings.five;
  assert.equal(five.bg.rank, 1, "an aggregate pushed Bulgaria down");
  assert.ok(near(five.eu.value, 200, 1e-9));
});

test("a country without both cells has no row, and the count says so", () => {
  const five = marketEuComparison({ price_index_eu: euBlock() }).nominal.rankings.five;
  assert.deepEqual(five.missing, ["HU"]);
  assert.equal(five.of, 3);
  assert.equal(five.from, "2021-Q2");
  assert.equal(five.to, "2026-Q2");
  for (const row of five.rows) assert.ok(Number.isFinite(row.value), `${row.geo} has a hole`);

  const base = marketEuComparison({ price_index_eu: euBlock() }).nominal.rankings.base;
  assert.equal(base.from, "2015");
  assert.ok(near(base.bg.value, 180, 1e-9), "since the base is the level over 100");
  assert.equal(base.of, 4);

  const empty = marketEuComparison(null);
  for (const h of EU_HORIZONS) assert.deepEqual(empty.real.rankings[h].rows, []);
});

test("every member outside the count is named, whatever kept it out", () => {
  // The note under the table named the members Eurostat publish no index for,
  // so a member missing one quarter left the count a place short and unexplained.
  const block = euBlock();
  const members = [...Object.keys(block.series_by_geo), ...Object.keys(block.not_published)]
    .filter((geo) => !["EU27_2020", "EA21"].includes(geo))
    .sort();
  for (const side of ["nominal", "real"]) {
    const c = marketEuComparison({ price_index_eu: block, price_index_real_eu: block });
    for (const h of EU_HORIZONS) {
      const r = c[side].rankings[h];
      const named = [...r.rows.map((row) => row.geo), ...r.missing, ...r.unpublished].sort();
      assert.deepEqual(named, members, `${side} ${h}: counted ${r.of}, named ${named}`);
      assert.deepEqual(r.unpublished, ["EL"], `${side} ${h}`);
    }
  }
  // The list is typed in the pipeline and a series arrives without an edit, so
  // for a while a country is on both, ranked and said to have no figure.
  const arrived = {
    ...block,
    series_by_geo: { ...block.series_by_geo, EL: block.series_by_geo.BG },
  };
  const { year } = marketEuComparison({ price_index_eu: arrived }).nominal.rankings;
  assert.ok(![...year.unpublished].includes("EL"), "a member with a series is said to have none");
});

test("ties are the ones a reader sees, at the printed decimal", () => {
  const block = euBlock();
  block.annual_rate_pct = { ...block.annual_rate_pct, PT: 15.54, BG: 15.46 };
  const year = marketEuComparison({ price_index_eu: block }).nominal.rankings.year;
  // Both print «15,5». Ranked on the raw values Portugal would be first by
  // a difference the table cannot show.
  assert.equal(year.rows.find((r) => r.geo === "PT").rank, year.bg.rank);
  assert.equal(year.rows.find((r) => r.geo === "RO").rank, 4, "the rank after a tie skips");
});

test("each side is read at the quarter its own Bulgarian series ends", () => {
  const nominal = euBlock();
  const real = euBlock({ rates: false });
  for (const geo of Object.keys(real.series_by_geo)) delete real.series_by_geo[geo]["2026-Q2"];
  const c = marketEuComparison({ price_index_eu: nominal, price_index_real_eu: real });
  assert.equal(c.nominal.rankings.year.to, "2026-Q2");
  assert.equal(c.real.rankings.year.to, "2025-Q2");
  assert.equal(c.real.rankings.year.method !== null, true, "a deflated year is ours");
});

test("the EU chart draws Bulgaria, the EU and the neighbour on one scale from zero", () => {
  const c = marketEuComparison({ price_index_eu: euBlock() });
  assert.deepEqual(
    c.nominal.lines.map((l) => l.geo),
    ["EU27_2020", "BG", EU_NEIGHBOUR]
  );
  assert.equal(c.nominal.scale.min, 0);
  assert.equal(c.nominal.scale.max, Math.max(...c.nominal.lines.map((l) => l.max)));
  assert.deepEqual(c.nominal.lines[1].flags, { "2026-Q2": "p" });
});

test("an average sits where its own figure falls in the table, and is never ranked", () => {
  // Five years in this fixture: the EU and the euro area rose fastest of all,
  // so a table that ranked them would put Bulgaria third rather than first.
  const five = marketEuComparison({ price_index_eu: euBlock() }).nominal.rankings.five;
  const table = rankedWithAverages(five);
  assert.deepEqual(
    table.rows.map((r) => [r.geo, r.rank]),
    [
      ["EU27_2020", null],
      ["EA21", null],
      ["BG", 1],
      ["RO", 2],
      ["PT", 3],
    ]
  );
  assert.equal(table.scale.min, 0, "a bar is drawn from zero");
  assert.ok(near(table.scale.max, 200, 1e-9));

  // Level with a member, an average goes under it rather than displacing it.
  const level = rankedWithAverages({
    rows: [{ geo: "BG", value: 4.7, rank: 1 }],
    eu: { geo: "EU27_2020", value: 4.7 },
  });
  assert.deepEqual(
    level.rows.map((r) => r.geo),
    ["BG", "EU27_2020"]
  );
  assert.deepEqual(rankedWithAverages(null).rows, []);
});

test("the published EU ranking agrees with an independent sort of the payload", () => {
  // The rank Bulgaria is quoted at, recomputed here from the published cells
  // without the view's code, on both sides and all three spans.
  const market = read("house_market");
  const c = marketEuComparison(market);
  for (const [side, key] of [
    ["nominal", "price_index_eu"],
    ["real", "price_index_real_eu"],
  ]) {
    const block = market[key];
    const series = block.series_by_geo;
    const to = Object.keys(series.BG).sort().pop();
    const [y, q] = to.split("-Q");
    for (const horizon of EU_HORIZONS) {
      const from = { year: `${y - 1}-Q${q}`, five: `${y - 5}-Q${q}`, base: null }[horizon];
      const values = Object.entries(series)
        .filter(([geo]) => !geo.startsWith("EU") && !geo.startsWith("EA"))
        .map(([geo, s]) => {
          if (horizon === "year" && side === "nominal") return [geo, block.annual_rate_pct[geo]];
          return [geo, (s[to] / (from ? s[from] : 100) - 1) * 100];
        })
        .filter(([, v]) => Number.isFinite(v));
      const shown = (v) => Math.round(v * 10);
      const bg = values.find(([geo]) => geo === "BG")[1];
      const above = values.filter(([, v]) => shown(v) > shown(bg)).length;
      const r = c[side].rankings[horizon];
      assert.equal(r.bg.rank, above + 1, `${side} ${horizon}: rank`);
      assert.equal(r.of, values.length, `${side} ${horizon}: count`);
    }
  }
});

// ---------------------------------------------------------------------------
// Supply: permits and the cost of building
// ---------------------------------------------------------------------------

/** Permits, cost and the price index, shaped as `house_market.json` carries them. */
function supplyMarket() {
  return {
    ref_period: "2026-Q2",
    price_index: {
      dataset: "prc_hpi_q",
      source_url: "https://example.invalid/prc_hpi_q",
      api_url: "https://example.invalid/api/prc_hpi_q",
      base_year: 2015,
      // New dwellings average 145 over 2021. The total is kept apart from
      // them so a line read off the wrong field cannot land on the same values.
      series_by_period: {
        "2020-Q4": { total: 150, new: 100 },
        "2021-Q1": { total: 150, new: 130 },
        "2021-Q2": { total: 155, new: 140 },
        "2021-Q3": { total: 160, new: 150 },
        "2021-Q4": { total: 165, new: 160 },
        "2026-Q2": { total: 300, new: 290 },
      },
      status_by_period: {
        "2020-Q4": { new: "b" },
        "2021-Q2": { total: "e" },
        "2026-Q2": { new: "p" },
      },
    },
    building_permits: {
      dataset: "sts_cobp_q",
      source_url: "https://example.invalid/sts_cobp_q",
      api_url: "https://example.invalid/api/sts_cobp_q",
      unit: "index_2021=100",
      base_year: 2021,
      // A quarter past the block's own `ref_period`, for the reason the deals
      // fixture carries one: with the two equal, reading the newest key
      // instead of the dated one would pass.
      ref_period: "2026-Q3",
      series_by_period: { "2025-Q3": 135.4, "2026-Q3": 86.2, "2026-Q4": 99.0 },
      // Eurostat's rate, deliberately NOT the index ratio (-36.34%).
      annual_rate_pct: { "2026-Q3": -36.0, "2026-Q4": -1.0 },
      rate_status_by_period: { "2026-Q3": "p" },
      annual: {
        dataset: "sts_cobp_a",
        source_url: "https://example.invalid/sts_cobp_a",
        api_url: "https://example.invalid/api/sts_cobp_a",
        unit: "thousand_dwellings",
        ref_period: "2025",
        dwellings_thousands_by_year: { 2023: 47.3, 2024: 39.8, 2025: 49.8 },
        status_by_year: { 2025: "p" },
      },
    },
    construction_cost: {
      dataset: "sts_copi_q",
      source_url: "https://example.invalid/sts_copi_q",
      api_url: "https://example.invalid/api/sts_copi_q",
      unit: "index_2021=100",
      base_year: 2021,
      ref_period: "2026-Q3",
      series_by_period: { "2020-Q4": 92.3, "2021-Q1": 92.7, "2026-Q2": 230.8, "2026-Q3": 231.1 },
      annual_rate_pct: { "2026-Q3": 10.2 },
      status_by_period: { "2026-Q2": "p", "2026-Q3": "p" },
      rate_status_by_period: { "2026-Q3": "p" },
    },
  };
}

test("the permit headline is Eurostat's own rate at the permits' own quarter", () => {
  const { permits, cost } = marketSupply(supplyMarket());
  assert.equal(permits.period, "2026-Q3", "dated by the deals' clock or by the newest key");
  assert.equal(permits.changePct.value, -36.0, "the rate was computed, not read");
  assert.equal(permits.changePct.refPeriod, "2026-Q3");
  assert.equal(permits.changePct.method, null, "a published figure was captioned as ours");
  assert.equal(permits.changePct.apiUrl, "https://example.invalid/api/sts_cobp_q");
  assert.equal(permits.index.value, 86.2);
  assert.equal(permits.flag, "p");
  assert.equal(cost.changePct.value, 10.2);
  assert.equal(cost.changePct.apiUrl, "https://example.invalid/api/sts_copi_q");
});

test("the permit count is the annual cube's, dated by its own year", () => {
  const { annual } = marketSupply(supplyMarket()).permits;
  assert.deepEqual(
    annual.points.map((p) => [p.period, p.value]),
    [
      ["2023", 47.3],
      ["2024", 39.8],
      ["2025", 49.8],
    ]
  );
  assert.equal(annual.refPeriod, "2025");
  assert.equal(annual.apiUrl, "https://example.invalid/api/sts_cobp_a", "cited the quarterly cube");
  assert.equal(annual.unit, "thousand_dwellings");
  assert.deepEqual(annual.flags, { 2025: "p" });
  // «Най-много бяха през 2025 г.» about 2025 compares a year with itself.
  assert.equal(annual.latestIsMost, true);
  const market = supplyMarket();
  market.building_permits.annual.dwellings_thousands_by_year["2023"] = 64.2;
  assert.equal(marketSupply(market).permits.annual.latestIsMost, false);
  assert.equal(marketSupply(null).permits.annual.latestIsMost, false);
});

/** НСИ's quarterly permits: 2025 whole, and 2026 as far as `quarters` have got. */
const permitCounts = (quarters) => ({
  building_permits: {
    source_url: "https://example.invalid/permits.xlsx",
    ref_period: `2026-Q${quarters}`,
    series_by_period: Object.fromEntries(
      Object.entries({
        "2024-Q4": 9861,
        "2025-Q1": 10576,
        "2025-Q2": 10089,
        "2025-Q3": 13541,
        "2025-Q4": 15642,
        "2026-Q1": 13567,
        "2026-Q2": 11499,
        "2026-Q3": 8624,
        "2026-Q4": 12000,
      }).filter(([period]) => period <= `2026-Q${quarters}`)
    ),
  },
});

test("the year still running is on the permits chart, against the same months of the others", () => {
  // Eurostat count a year once it is over. Left there, the chart ends a year
  // behind the news; with nine months drawn as a whole column beside twelve,
  // 2026 reads as a collapse in a year that has barely moved.
  const market = supplyMarket();
  const quarterly = market.building_permits.series_by_period;
  Object.assign(quarterly, { "2023-Q1": 10, "2023-Q2": 20, "2023-Q3": 30, "2023-Q4": 40 });
  const { running, annual, drawn, count } = marketSupply(market, permitCounts(3)).permits;
  assert.equal(running.year, "2026");
  assert.equal(running.quarters, 3);
  assert.ok(near(running.value, 33.69, 1e-9), "not the three quarters НСИ have counted");
  assert.ok(near(running.yearAgo, 34.206, 1e-9), "set against another stretch of 2025");
  assert.ok(near(running.changePct, -1.5085, 1e-3));
  // 2023 is not on НСИ's sheet, so Eurostat's own quarters split its 47,3.
  assert.ok(near(running.byYear["2023"], 47.3 * 0.6, 1e-9));
  assert.equal(running.byYear["2024"], undefined, "a year with neither split was given one");
  assert.deepEqual(
    drawn.points.map((p) => p.period),
    ["2023", "2024", "2025", "2026"]
  );
  assert.equal(annual.to, "2025", "nine months were read as the newest whole year");
  assert.equal(annual.latestIsMost, true);
  assert.equal(count.value, 8624);
  assert.equal(count.refPeriod, "2026-Q3");
  assert.equal(running.derivedFrom.length, 3);
});

test("the fourth quarter closes the permits' year, months before Eurostat count it", () => {
  const { running, annual, drawn, counted } = marketSupply(supplyMarket(), permitCounts(4)).permits;
  assert.equal(running, null, "a whole year is still split");
  assert.equal(annual.to, "2026");
  assert.ok(near(annual.latest.value, 45.69, 1e-9));
  assert.deepEqual(counted.years, ["2026"], "a year of НСИ's is under Eurostat's name alone");
  assert.equal(drawn.points.length, annual.points.length);
  // The quarter's change waits for nobody either, and says whose it is.
  const { changePct, period, count } = marketSupply(supplyMarket(), permitCounts(4)).permits;
  assert.equal(period, "2026-Q4");
  assert.equal(count.value, 12000);
  assert.ok(near(changePct.value, (12000 / 15642 - 1) * 100, 1e-9));
  assert.ok(changePct.method, "a change of ours is captioned as a publisher's");
  assert.equal(changePct.sourceUrl, "https://example.invalid/permits.xlsx");
  // Where Eurostat have the year too, the figure is theirs.
  assert.equal(annual.points.find((p) => p.period === "2025").value, 49.8);
  // No НСИ file, no running year: the chart is Eurostat's as published.
  const alone = marketSupply(supplyMarket()).permits;
  assert.equal(alone.running, null);
  assert.equal(alone.drawn.to, "2025");
  assert.equal(alone.count.value, null);
});

test("cost and new-build prices share the cost index's base, over the quarters both carry", () => {
  const c = marketSupply(supplyMarket()).costAgainstPrice;
  assert.equal(c.baseYear, 2021);
  assert.equal(c.from, "2021-Q1", "a quarter before the base year reached the chart");
  assert.equal(c.to, "2026-Q2", "a quarter only the cost index carries reached the chart");
  const [cost, price] = c.lines;
  assert.deepEqual(
    cost.points.map((p) => p.period),
    price.points.map((p) => p.period)
  );
  // New dwellings over their own 2021 average of 145, never the total.
  assert.ok(near(price.points[0].value, (130 / 145) * 100, 1e-9));
  assert.ok(near(price.latest.value, 200, 1e-9));
  assert.ok(near(c.newBuildPriceSincePct, 100, 1e-9));
  assert.ok(near(c.costSincePct, 130.8, 1e-9));
  // The rebasing is ours and says so; the cost line is Eurostat's as published.
  assert.ok(price.method && price.derivedFrom?.[0] === "https://example.invalid/api/prc_hpi_q");
  assert.equal(cost.method, null);
  // Flags on the quarters drawn, the price line's own purchase type's.
  assert.deepEqual(cost.flags, { "2026-Q2": "p" });
  assert.deepEqual(price.flags, { "2026-Q2": "p" });
  assert.equal(c.scale.min, 0);
  assert.equal(c.scale.max, 230.8);

  const empty = marketSupply(null);
  assert.equal(empty.costAgainstPrice.to, null);
  assert.equal(empty.permits.changePct.value, null);
});

test("the published supply lines start at the base year and the price line averages 100 there", () => {
  const market = read("house_market");
  if (!market?.construction_cost) return; // no refresh in this checkout
  const c = marketSupply(market).costAgainstPrice;
  assert.equal(c.from, `${market.construction_cost.base_year}-Q1`);
  assert.ok(c.to <= market.construction_cost.ref_period && c.to <= market.ref_period);
  // Recomputed from the payload without the view's code.
  const prices = market.price_index.series_by_period;
  const year = [1, 2, 3, 4].map((q) => prices[`${c.baseYear}-Q${q}`].new);
  const mean = year.reduce((a, b) => a + b) / 4;
  assert.ok(near(c.lines[1].latest.value, (prices[c.to].new / mean) * 100, 1e-9));
  assert.equal(c.lines[0].latest.value, market.construction_cost.series_by_period[c.to]);
  const { permits } = marketSupply(market);
  assert.equal(permits.annual.refPeriod, market.building_permits.annual.ref_period);
  assert.ok(permits.annual.latest.value > 0);
});

// ---------------------------------------------------------------------------
// House prices against income
// ---------------------------------------------------------------------------

/** `price_to_income` as `house_market_structure.json` carries it. */
const priceToIncome = (bg) => ({
  price_to_income: {
    source_url: "https://example.invalid/tipsho60",
    api_url: "https://example.invalid/api/tipsho60",
    ref_period: "2025",
    series_by_geo: { EU27_2020: { 2024: 150, 2025: 200 }, BG: bg, PT: { 2025: 136.97 } },
    status_by_geo: { BG: { 2025: "dp" }, EU27_2020: { 2024: "e" } },
  },
});

test("prices against incomes are Bulgaria's distance from its own average, and nobody's rank", () => {
  const p = marketPriceToIncome(
    priceToIncome({ 2008: 184.64, 2023: 58.7, 2024: 60.1, 2025: 64.04 })
  );
  assert.equal(p.year, "2025");
  assert.deepEqual(
    p.lines.map((l) => [l.geo, l.flags]),
    [
      ["EU27_2020", { 2024: "e" }],
      ["BG", { 2025: "dp" }],
    ]
  );
  assert.equal(p.scale.min, 0);
  assert.equal(p.scale.max, 200);
  const { offPct, from, peak, trough, risingSince } = p.reading;
  assert.deepEqual(
    [offPct, from, peak.period, trough.period, risingSince],
    [-36, "2008", "2008", "2023", "2023"]
  );
  assert.ok(!("rows" in p), "a ranking of the members reads as where homes are cheap");

  // «Оттогава растат» needs a lowest year after the highest, and a year after it.
  const reading = (bg) => marketPriceToIncome(priceToIncome(bg)).reading;
  assert.equal(reading({ 2008: 184, 2024: 60, 2025: 59 }).risingSince, null, "still falling");
  assert.equal(reading({ 2003: 58, 2008: 184, 2025: 64 }).risingSince, null, "lowest came first");
  const turned = { 2008: 184, 2022: 59.5, 2023: 60.1, 2024: 64, 2025: 62 };
  assert.equal(reading(turned).risingSince, null, "above the lowest year, and falling again");
  assert.equal(reading({ 2008: 184, 2025: 120 }).offPct, 20);
  assert.equal(marketPriceToIncome(null).reading, null);
});

// ---------------------------------------------------------------------------
// Overcrowding and leaving home
// ---------------------------------------------------------------------------

/** Both EU-SILC blocks as `house_market_structure.json` carries them. */
function conditions() {
  const block = (dataset, dim, series, halves, extra = {}) => ({
    dataset,
    source_url: `https://example.invalid/${dataset}`,
    api_url: `https://example.invalid/api/${dataset}`,
    unit: "percent_of_population",
    ref_period: "2025",
    series_by_geo: series,
    halves_dimension: dim,
    bg_halves: halves,
    bg_halves_status: Object.fromEntries(Object.keys(halves).map((k) => [k, { 2016: "b" }])),
    note: `${dataset} definition`,
    ...extra,
  });
  return {
    overcrowding: block(
      "ilc_lvho05a",
      "rskpovth",
      {
        // The EU starts a year before Bulgaria, so "since" has to be read from
        // the first year BOTH carry, 2016, or Bulgaria's side is blank.
        EU27_2020: { 2015: 18.1, 2016: 17.9, 2025: 16.8 },
        // Above every member, so a ranking that let it in would show.
        EA21: { 2016: 60, 2025: 60 },
        BG: { 2016: 42.5, 2024: 33.8, 2025: 32.5 },
        RO: { 2016: 49.7, 2025: 40.4 },
        LV: { 2025: 38.9 },
        // Prints «32,5» beside Bulgaria's «32,5».
        HU: { 2025: 32.5 },
        PL: { 2025: 30.1 },
        // Stopped at 2024: no row rather than a blank one.
        SK: { 2024: 30.6 },
      },
      { A_60: { 2016: 39.9, 2025: 30.4 }, B_60: { 2016: 51.1, 2025: 40.3 } },
      { status_by_geo: { BG: { 2016: "b" }, RO: { 2025: "p" } } }
    ),
    with_parents: block(
      "ilc_lvps08",
      "sex",
      {
        EU27_2020: { 2015: 30.7, 2025: 30.1 },
        EA21: { 2015: 31, 2025: 31.2 },
        BG: { 2015: 44.2, 2021: 49.4, 2025: 42.7 },
        HR: { 2025: 62.3 },
      },
      { M: { 2015: 57.6, 2025: 56.5 }, F: { 2015: 29.5, 2025: 27.8 } },
      { status_by_geo: {} }
    ),
  };
}

test("overcrowding ranks the members at one decimal, the aggregates beside", () => {
  const { overcrowding: o } = marketHousingConditions(conditions());
  assert.equal(CONDITIONS_DECIMALS, 1);
  assert.equal(o.year, "2025");
  assert.deepEqual(
    o.rows.map((r) => [r.geo, r.rank]),
    [
      ["RO", 1],
      ["LV", 2],
      ["BG", 3],
      ["HU", 3],
      ["PL", 5],
    ]
  );
  assert.equal(o.of, 5);
  assert.deepEqual(o.missing, ["SK"]);
  assert.deepEqual(o.bg, { geo: "BG", value: 32.5, rank: 3, flag: null });
  assert.equal(o.rows[0].flag, "p");
  assert.deepEqual(o.eu, { geo: "EU27_2020", value: 16.8 });
  assert.deepEqual(o.euroArea, { geo: "EA21", value: 60 });
  assert.equal(o.definition, "ilc_lvho05a definition");
  assert.equal(o.apiUrl, "https://example.invalid/api/ilc_lvho05a");
});

test("the change is read from the first year both lines carry, in points", () => {
  const { overcrowding: o, withParents: w } = marketHousingConditions(conditions());
  assert.deepEqual(o.change, { from: "2016", to: "2025", bgPoints: -10, euPoints: -1.1 });
  // 30.1 − 30.7 is −0.6000000000000014 before the rounding.
  assert.deepEqual(w.change, { from: "2015", to: "2025", bgPoints: -1.5, euPoints: -0.6 });
});

test("the fall from Bulgaria's peak is named only when the peak is behind it", () => {
  const { overcrowding: o, withParents: w } = marketHousingConditions(conditions());
  assert.equal(o.bgPeak.period, "2016");
  assert.equal(o.bgPeak.pointsSince, -10);
  assert.equal(w.bgPeak.period, "2021");
  assert.equal(w.bgPeak.value, 49.4);
  assert.equal(w.bgPeak.pointsSince, -6.7);

  const rising = conditions();
  rising.with_parents.series_by_geo.BG[2025] = 51;
  assert.equal(marketHousingConditions(rising).withParents.bgPeak, null);
});

test("Bulgaria's halves come with their breaks, on a scale shared with the headline", () => {
  const { overcrowding: o, withParents: w } = marketHousingConditions(conditions());
  assert.equal(o.split.dimension, "rskpovth");
  assert.deepEqual(
    o.split.halves.map((h) => [h.code, h.latest.value]),
    [
      ["A_60", 30.4],
      ["B_60", 40.3],
    ]
  );
  assert.deepEqual(o.split.halves[1].flags, { 2016: "b" });
  assert.equal(o.split.halves[1].apiUrl, "https://example.invalid/api/ilc_lvho05a");
  assert.deepEqual(o.split.scale, { min: 0, max: 51.1 });
  // The headline is inside the split's scale even where it tops both halves.
  const above = conditions();
  above.with_parents.series_by_geo.BG[2021] = 70;
  assert.equal(marketHousingConditions(above).withParents.split.scale.max, 70);
  assert.equal(w.split.dimension, "sex");
  assert.deepEqual(
    w.lines.map((l) => [l.geo, l.flags]),
    [
      ["EU27_2020", {}],
      ["BG", {}],
    ]
  );
  assert.deepEqual(o.lines[1].flags, { 2016: "b" });
  assert.deepEqual(o.scale, { min: 0, max: 42.5 });
});

test("each row of the conditions table is one country's two shares, averages unranked", () => {
  const { rows, halves } = marketConditionsTable(conditions());
  const row = (geo) => rows.find((r) => r.geo === geo);
  // Ranked apart, so a join by position would pair Bulgaria's crowding with
  // Croatia's young adults.
  assert.deepEqual(row("BG"), {
    geo: "BG",
    average: false,
    overcrowding: 32.5,
    overcrowdingRank: 3,
    withParents: 42.7,
    withParentsRank: 2,
    flag: null,
  });
  assert.equal(row("HR").overcrowding, null);
  assert.equal(row("HR").withParents, 62.3);
  assert.equal(row("RO").flag, "p");
  assert.equal(row("SK"), undefined);
  assert.deepEqual(
    rows.filter((r) => r.average).map((r) => [r.geo, r.overcrowdingRank, r.withParents]),
    [
      ["EU27_2020", null, 30.1],
      ["EA21", null, 31.2],
    ]
  );
  assert.deepEqual(halves, { belowPoverty: 40.3, abovePoverty: 30.4, men: 56.5, women: 27.8 });

  // A split a year behind its headline is not read beside it.
  const behind = conditions();
  delete behind.with_parents.bg_halves.F[2025];
  assert.equal(marketConditionsTable(behind).halves.women, null);
});

test("an absent structure payload gives empty housing conditions, never a throw", () => {
  const { overcrowding: o } = marketHousingConditions(null);
  assert.deepEqual(o.rows, []);
  assert.equal(o.bg, null);
  assert.equal(o.bgPeak, null);
  assert.deepEqual(o.change, { from: null, to: null, bgPoints: null, euPoints: null });
});

test("the published conditions ranks agree with an independent sort of the payload", () => {
  const structure = read("house_market_structure");
  if (!structure?.overcrowding || !structure?.with_parents) return; // no refresh in this checkout
  const conditions = marketHousingConditions(structure);
  for (const [key, view] of [
    ["overcrowding", conditions.overcrowding],
    ["with_parents", conditions.withParents],
  ]) {
    const block = structure[key];
    const year = block.ref_period;
    const members = Object.entries(block.series_by_geo)
      .filter(([geo]) => !geo.startsWith("EU") && !geo.startsWith("EA"))
      .map(([geo, s]) => [geo, Math.round(s[year] * 10) / 10]);
    const bg = members.find(([geo]) => geo === "BG")[1];
    assert.equal(view.bg.rank, 1 + members.filter(([, v]) => v > bg).length, key);
    assert.equal(view.of, members.length, key);
    const first = Object.keys(block.series_by_geo.BG).sort()[0];
    assert.ok(
      near(
        view.change.bgPoints,
        block.series_by_geo.BG[year] - block.series_by_geo.BG[first],
        0.05
      ),
      key
    );
  }
});

// ---------------------------------------------------------------------------
// Population by област
// ---------------------------------------------------------------------------

/** Three области and the country, each group adding to its total. */
function population() {
  const place = (total, young, working, old) => ({
    TOTAL: total,
    Y_LT15: young,
    "Y15-64": working,
    Y_GE65: old,
  });
  return {
    population: {
      dataset: "demo_r_pjanaggr3",
      source_url: "https://example.invalid/demo_r_pjanaggr3",
      api_url: "https://example.invalid/api/demo_r_pjanaggr3",
      unit: "persons",
      ref_period: "2025",
      national: place(
        { 2000: 1600, 2024: 1480, 2025: 1320 },
        { 2000: 300, 2024: 210, 2025: 185 },
        { 2000: 1000, 2024: 900, 2025: 825 },
        { 2000: 300, 2024: 370, 2025: 310 }
      ),
      national_status: { TOTAL: { 2024: "b" } },
      series_by_region: {
        // Halved since 2000, and old.
        vidin: place(
          { 2000: 200, 2024: 110, 2025: 100 },
          { 2000: 40, 2024: 12, 2025: 10 },
          { 2000: 120, 2024: 60, 2025: 55 },
          { 2000: 40, 2024: 38, 2025: 35 }
        ),
        // Grown, printed at «+7,0%».
        sofiya: place(
          { 2000: 1000, 2024: 1060, 2025: 1070 },
          { 2000: 200, 2024: 160, 2025: 160 },
          { 2000: 650, 2024: 700, 2025: 700 },
          { 2000: 150, 2024: 200, 2025: 210 }
        ),
        // Larger than Видин and fallen further, so a rank by size and a
        // rank by change disagree about it.
        "sofia-oblast": place(
          { 2000: 400, 2024: 310, 2025: 150 },
          { 2000: 60, 2024: 38, 2025: 15 },
          { 2000: 230, 2024: 140, 2025: 70 },
          { 2000: 110, 2024: 132, 2025: 65 }
        ),
      },
      status_by_region: { vidin: { Y_GE65: { 2025: "p" } } },
      nuts3_by_region: { vidin: "BG311", sofiya: "BG411", "sofia-oblast": "BG412" },
      note: "demo_r_pjanaggr3 definition",
    },
  };
}

const POPULATION_NAMES = {
  regions: [
    { code: "vidin", bg_name: "Видин", en_name: "Vidin" },
    { code: "sofiya", bg_name: "София(столица)", en_name: "Sofia cap." },
    { code: "sofia-oblast", bg_name: "София", en_name: "Sofia" },
  ],
};

test("the области rank by their change since the first year, highest first", () => {
  const p = marketRegionPopulation(population(), POPULATION_NAMES);
  assert.equal(POPULATION_CHANGE_DECIMALS, 1);
  assert.equal(p.year, "2025");
  assert.equal(p.from, "2000");
  assert.deepEqual(
    p.rows.map((r) => [r.code, r.rank]),
    [
      ["sofiya", 1],
      ["vidin", 2],
      ["sofia-oblast", 3],
    ]
  );
  assert.equal(p.of, 3);
  assert.deepEqual(
    p.grew.map((r) => r.code),
    ["sofiya"]
  );
  assert.ok(near(p.rows[0].changePct, 7, 1e-9));
  assert.ok(near(p.rows[1].changePct, -50, 1e-9));
  assert.ok(near(p.rows[1].workingAgeChangePct, ((55 - 120) / 120) * 100, 1e-9));
  assert.equal(p.rows[1].nuts3, "BG311");
  assert.equal(p.rows[1].population, 100);
  assert.ok(near(p.national.changePct, ((1320 - 1600) / 1600) * 100, 1e-9));
  assert.deepEqual(p.derivedFrom, ["https://example.invalid/api/demo_r_pjanaggr3"]);
  assert.match(p.method, /1 January 2025 against the same count on 1 January 2000/);
});

test("each age group is a share of its own total in the newest year", () => {
  const p = marketRegionPopulation(population(), POPULATION_NAMES);
  const vidin = p.rows.find((r) => r.code === "vidin");
  assert.ok(near(vidin.over65Pct, 35, 1e-9));
  assert.ok(near(vidin.workingAgePct, 55, 1e-9));
  assert.ok(near(vidin.under15Pct, 10, 1e-9));
  assert.ok(near(vidin.under15Pct + vidin.workingAgePct + vidin.over65Pct, 100, 1e-9));
  assert.ok(near(p.national.over65Pct, (310 / 1320) * 100, 1e-9));
});

test("the two Софии are named as the picker names them, and an област with no name has no row", () => {
  const p = marketRegionPopulation(population(), POPULATION_NAMES);
  const by = Object.fromEntries(p.rows.map((r) => [r.code, [r.bgName, r.enName]]));
  assert.deepEqual(by.sofiya, ["София", "Sofia"]);
  assert.deepEqual(by["sofia-oblast"], ["Софийска област", "Sofia region"]);
  // Without НСИ's file the city's own name does, and имот.bg's «София» is the
  // capital where НСИ's is the област around it.
  const cities = [{ code: "sofiya", bg_name: "София", en_name: "Sofia" }];
  const byCity = marketRegionPopulation(population(), null, { cities });
  assert.deepEqual(
    byCity.rows.map((r) => [r.code, r.bgName, r.enName]),
    [["sofiya", "София", "Sofia"]]
  );
  // Counted all the same, or «в {n} от {of} области» is about another set.
  assert.equal(byCity.of, 3);
  const none = marketRegionPopulation(population());
  assert.deepEqual(none.rows, []);
  assert.equal(none.grew.length, 1);
});

test("one област's lines share a scale from zero and carry their own flags", () => {
  const vidin = marketRegionPopulationLines(population(), "vidin");
  assert.deepEqual(
    vidin.lines.map((l) => l.age),
    ["TOTAL", "Y15-64", "Y_GE65"]
  );
  assert.deepEqual(vidin.scale, { min: 0, max: 200 });
  assert.deepEqual(vidin.lines[2].flags, { 2025: "p" });
  assert.deepEqual(vidin.lines[0].flags, {});
  const country = marketRegionPopulationLines(population(), "BG");
  assert.deepEqual(country.lines[0].flags, { 2024: "b" });
  assert.equal(country.scale.max, 1600);
  assert.deepEqual(marketRegionPopulationLines(population(), "nowhere").lines, []);
  assert.deepEqual(marketRegionPopulation(null).rows, []);
});

test("a first estimate moves the country's sentence and line on, and nothing by област", () => {
  const structure = population();
  const plain = marketRegionPopulation(structure, POPULATION_NAMES);
  assert.equal(plain.country.first, null);
  assert.deepEqual(
    [plain.country.year, plain.country.population, plain.country.changePct],
    ["2025", plain.national.population, plain.national.changePct]
  );

  structure.population.first_estimate = {
    dataset: "demo_gind",
    source_url: "https://example.invalid/demo_gind",
    api_url: "https://example.invalid/api/demo_gind",
    ref_period: "2026",
    series_by_period: { 2026: 1280 },
    status_by_period: { 2026: "e" },
  };
  const p = marketRegionPopulation(structure, POPULATION_NAMES);
  assert.equal(p.country.year, "2026");
  assert.equal(p.country.population, 1280);
  assert.ok(near(p.country.changePct, -20, 1e-9));
  assert.equal(p.country.first.apiUrl, "https://example.invalid/api/demo_gind");
  assert.equal(p.country.first.estimate, true);
  // Out before the regions and final: the word is Eurostat's flag, not the date.
  const settled = structuredClone(structure);
  settled.population.first_estimate.status_by_period = {};
  const { first } = marketRegionPopulation(settled, POPULATION_NAMES).country;
  assert.deepEqual([first.refPeriod, first.estimate], ["2026", false]);
  assert.deepEqual([p.year, p.national.population, p.rows], ["2025", 1320, plain.rows]);

  const [all, working, old] = marketRegionPopulationLines(structure, "BG").lines;
  assert.deepEqual([all.to, all.latest.value], ["2026", 1280]);
  assert.deepEqual(all.flags, { 2024: "b", 2026: "e" });
  assert.deepEqual([working.to, old.to], ["2025", "2025"]);
  // Drawn a year short of the total's end, never stretched to it.
  assert.deepEqual([working.grid, old.grid], [all.grid, all.grid]);
  assert.equal(working.grid.n, all.points.length);
  assert.equal(marketRegionPopulationLines(structure, "vidin").lines[0].to, "2025");
});

test("the published population ranks agree with an independent reading of the payload", () => {
  const structure = read("house_market_structure");
  if (!structure?.population) return; // no refresh in this checkout
  const block = structure.population;
  const p = marketRegionPopulation(structure, read("region_salary"));
  assert.equal(p.of, 28);
  const first = Object.keys(block.national.TOTAL).sort()[0];
  const change = (s) => Math.round((s.TOTAL[block.ref_period] / s.TOTAL[first] - 1) * 1000) / 10;
  const vidin = p.rows.find((r) => r.code === "vidin");
  const above = Object.values(block.series_by_region).filter(
    (s) => change(s) > change(block.series_by_region.vidin)
  ).length;
  assert.equal(vidin.rank, 1 + above);
  assert.ok(
    p.rows.every((r) => r.bgName && r.enName),
    "a published област has no name"
  );
});

// ---------------------------------------------------------------------------
// The first screen
// ---------------------------------------------------------------------------

/** The payloads the tiles read, as the deploy serves them. */
const firstScreenPayloads = () => ({
  houseMarket: read("house_market"),
  nsiHousing: read("nsi_housing"),
  mortgage: read("mortgage"),
  cityPrice: read("city_price"),
  regionSalary: read("region_salary"),
  payroll: read("payroll"),
});

test("each tile quotes the figure its own section reads, at that section's period", () => {
  // The sentence and the tiles sit a screen above the sections that show the
  // working, so a tile reading another block than its section is two figures
  // for one thing on one page.
  const p = firstScreenPayloads();
  const first = marketFirstScreen(p);
  const headline = marketHeadlinePrice(p.nsiHousing);
  assert.equal(first.prices.value, headline.value);
  assert.equal(first.prices.period, headline.period);
  const deal = marketAverageDeal(newestHousing(p.houseMarket, p.nsiHousing));
  assert.equal(first.deal.value, deal.avg.value);
  assert.ok(deal.newBuild > 0 && deal.existing > 0, "no split to quote");
  assert.equal(first.deal.newBuild, deal.newBuild);
  assert.equal(first.deal.existing, deal.existing);
  const eu = marketEuComparison(p.houseMarket);
  assert.equal(first.rank.rank, eu.nominal.rankings.year.bg.rank);
  assert.equal(first.rank.of, eu.nominal.rankings.year.of);
  assert.equal(first.rate.value, p.mortgage.new_business.value_pct);

  // The years are the city table's, so the page has one measure of them: the
  // capital's own cell, and the city the most years are needed in.
  const afford = marketCityAffordability(p.cityPrice, p.regionSalary, p.payroll);
  const years = Object.fromEntries(afford.rows.map((r) => [r.code, r.latest.value]));
  assert.equal(first.years.value, years[first.years.capital.code]);
  assert.equal(first.years.capital.code, "sofiya");
  const most = Math.max(...Object.values(years));
  assert.equal(first.years.highest.latest.value, most);
  assert.ok(most > first.years.value, "the tile's second line is not above its first");
});

test("the loan rate a year earlier is the same month of the year before, never across the splice", () => {
  // Before the euro the ECB's key counted the lev loans alone, so a month on
  // the far side of `splice` is another population and no year-earlier figure
  // at all.
  const months = { "2025-03": 3.1, "2025-10": 2.9, "2026-03": 2.6, "2026-10": 2.4 };
  const nb = (ref, splice = null) => ({
    new_business: { value_pct: months[ref], ref_period: ref, series_by_period: months, splice },
  });
  const after = { last_month_before: "2025-12", first_month_after: "2026-01" };
  assert.deepEqual(marketFirstScreen({ mortgage: nb("2026-10") }).rate.yearAgo, {
    value: 2.9,
    refPeriod: "2025-10",
  });
  assert.equal(marketFirstScreen({ mortgage: nb("2026-10", after) }).rate.yearAgo, null);
  const later = { last_month_before: "2024-12", first_month_after: "2025-01" };
  assert.equal(marketFirstScreen({ mortgage: nb("2026-03", later) }).rate.yearAgo.value, 3.1);
  assert.equal(marketFirstScreen({ mortgage: nb("2025-03") }).rate.yearAgo, null);
});

test("a tile whose figure is ours says so, and no other does", () => {
  // Eurostat permit a derivation on condition the reader is told, and a tile is
  // where most of them stop. `ours` is what the tile prints it from.
  const { deal, years, rate, rank } = marketFirstScreen(firstScreenPayloads());
  assert.deepEqual([deal.ours, years.ours, rate.ours, rank.ours], ["all", "all", null, null]);
});

test("the rate's history is the published months, with the splice marked as a break", () => {
  const p = firstScreenPayloads();
  const { series } = marketFirstScreen(p).rate;
  const { series_by_period: months, splice, ref_period: latest } = p.mortgage.new_business;
  assert.equal(series.points.length, Object.keys(months).length);
  assert.equal(series.latest.period, latest);
  assert.equal(
    series.flags[splice.first_month_after],
    "b",
    "the chart draws no line at the splice"
  );
});

test("an absent payload gives empty tiles, never a throw", () => {
  const first = marketFirstScreen({});
  assert.equal(first.prices.value, null);
  assert.equal(first.deal.value, null);
  assert.equal(first.years, null);
  assert.equal(first.rank, null);
  assert.equal(first.rate.value, null);
  assert.equal(first.rate.yearAgo, null);
});
