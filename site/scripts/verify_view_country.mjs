#!/usr/bin/env node
/**
 * The figures `/how/` renders with nobody in them.
 *
 * Everything here answers a question about Bulgaria rather than about the
 * person reading, which is what lets that page render with no inputs on it at
 * all — and, because none of these can take a reader's figure as an argument,
 * what keeps it on the right side of P1 and P2 by construction rather than by
 * review. The wrong numbers are anchoring the ladder on one област's average
 * instead of the country's, a rung that misses the insurance ceiling so the
 * wedge's peak falls off the table, a citation taken from a publisher that
 * does not own the figure, and a city's trend drawn from another city's
 * series.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  systemWedgeLadder,
  wedgeCurve,
  payLadder,
  cityHomeAtAverageWage,
  cityTrend,
  seriesCells,
  quarterGrid,
  QUARTERS,
  nationalQuarter,
  nationalRow,
  unemploymentHistory,
  inflationByYear,
  inflationSent,
  jobless,
  pricesSinceEuro,
  countryFirstScreen,
  datasetIds,
  groupsUp,
  hundredAYearOn,
  hundredOfPay,
  tenPeople,
} from "../src/lib/view/country.js";
import { EURO_BASE_YEAR } from "../src/lib/view/basket.js";
import { sectorOptions, SECTOR_TOTAL_KEY } from "../src/lib/view/payroll.js";
import { regionQuarter, regionRow, cityRow, SOFIA_CITY_CODE } from "../src/lib/view/region.js";
import { bgNetSalary, flooredCuts, payrollParams, rateFor } from "../src/lib/mirror.js";
import { percentSigned } from "../src/lib/format.js";
import { forPeriod } from "../src/lib/view/calendar.js";
import { published } from "./published-payload.mjs";
import { near } from "./near.mjs";

const read = published;

/** The published payroll payload, which the wedge ladder and the net wage read. */
const PAYROLL = read("payroll");

// ---------------------------------------------------------------------------
// THE COUNTRY, WITH NOBODY IN IT
//
// The four values `/how/` renders. What they have in common is the property
// that page is built on: each takes published payloads and no scalar a reader
// could have typed, so the wrong wiring — a personal figure on a page with no
// reader — is not expressible rather than merely untested.
// ---------------------------------------------------------------------------

test("systemWedgeLadder reads the ceiling, the rates and the minimum wage from the payload", () => {
  if (!PAYROLL) return;
  const ladder = systemWedgeLadder({ payroll: PAYROLL });
  assert.ok(
    near(ladder.maxInsurable, PAYROLL.max_insurable_income_eur, 1e-9),
    "the ladder's ceiling is not payroll.json's"
  );
  // The fourth figure the ДВ citation dates, and the one whose slot sits beside
  // a number four times its size. `/how/` renders it as Bulgaria's statutory
  // minimum wage; filled from the insurance ceiling the page would state €2,300
  // as the lowest lawful monthly pay in the country, from a payload that
  // publishes both and a caption that dates both to the same act.
  assert.ok(
    near(ladder.minWageGross, PAYROLL.min_wage_gross_eur, 1e-9),
    "the minimum wage on the page is not payroll.json's"
  );
  assert.notEqual(ladder.minWageGross, ladder.maxInsurable);
  assert.ok(
    near(ladder.incomeTaxRatePct, 100 * PAYROLL.income_tax_rate, 1e-9),
    "the flat tax rate is not payroll.json's"
  );
  assert.ok(
    near(ladder.contributionRatePct, 100 * PAYROLL.employee_contrib_rates.total, 1e-9),
    "the contribution rate is not payroll.json's"
  );
  // And it genuinely follows the payload rather than closing over the offline
  // default, which carries the same figures today.
  const raised = systemWedgeLadder({ payroll: { ...PAYROLL, max_insurable_income_eur: 3000 } });
  assert.ok(near(raised.maxInsurable, 3000, 1e-9), "the ceiling is hardcoded, not read");
  assert.ok(
    raised.rungs.some((r) => r.gross === 3000 && r.atCeiling),
    "a moved ceiling did not move the rung that marks it"
  );
  const lifted = systemWedgeLadder({ payroll: { ...PAYROLL, min_wage_gross_eur: 700 } });
  assert.ok(near(lifted.minWageGross, 700, 1e-9), "the minimum wage is hardcoded, not read");
  assert.ok(near(lifted.maxInsurable, PAYROLL.max_insurable_income_eur, 1e-9));
});

test("the wedge ladder carries the ДВ issue the four figures are cited by", () => {
  if (!PAYROLL) return;
  const ladder = systemWedgeLadder({ payroll: PAYROLL });
  assert.equal(ladder.gazetteIssue, PAYROLL.gazette_issue ?? null);
  assert.equal(ladder.gazetteDate, PAYROLL.gazette_date ?? "");
  // A published set assembled from several acts has no single issue, and the
  // caption falls back to the year. Both halves go together — «бр. 68 от —»
  // is a citation ДВ's archive cannot be searched with, and it is the shape a
  // payload edited by hand produces.
  const half = systemWedgeLadder({ payroll: { ...PAYROLL, gazette_date: null } });
  assert.equal(half.gazetteIssue, null, "an issue with no date reached the caption");
  const other = systemWedgeLadder({ payroll: { ...PAYROLL, gazette_issue: null } });
  assert.equal(other.gazetteDate, "", "a date with no issue reached the caption");
  // Read, not closed over: the next ЗБДОО moves the issue.
  const moved = systemWedgeLadder({
    payroll: { ...PAYROLL, gazette_issue: 3, gazette_date: "2027-01-09" },
  });
  assert.equal(moved.gazetteIssue, 3);
  assert.equal(moved.gazetteDate, "2027-01-09");
});

test("the ceiling, the tax and the minimum wage each carry the act that prints them", () => {
  if (!PAYROLL) return;
  const own = {
    ceilingGazette: "max_insurable_income_source",
    incomeTaxGazette: "income_tax_rate_source",
    minWageGazette: "min_wage_gross_source",
  };
  const ladder = systemWedgeLadder({ payroll: PAYROLL });
  for (const [act, key] of Object.entries(own)) {
    const source = PAYROLL[key];
    assert.deepEqual(
      ladder[act],
      { issue: source.gazette_issue, date: source.gazette_date, url: source.source_url },
      `${act} is not ${key}`
    );
    // No act, or half of one, and the caption falls back to the set's.
    for (const broken of [undefined, { ...source, gazette_date: null }]) {
      const without = systemWedgeLadder({ payroll: { ...PAYROLL, [key]: broken } });
      assert.equal(without[act], null, `${act} is cited from half a source`);
    }
  }
});

test("the wedge ladder always has a rung ON the ceiling, and it is the peak", () => {
  // The curve's only kink is at the ceiling: below it the effective rate is
  // constant, above it every further euro is taxed at less than the average so
  // far. A table sampled at round numbers alone steps over that and describes a
  // straight line — the same reason `mirror.js#bgTaxWedge` forces the cap into
  // its own sample.
  if (!PAYROLL) return;
  const ladder = systemWedgeLadder({ payroll: PAYROLL, grossLevels: [1000, 5000] });
  const marked = ladder.rungs.filter((r) => r.atCeiling);
  assert.equal(marked.length, 1, "the ceiling is not a rung of its own");
  assert.equal(marked[0].gross, ladder.maxInsurable);
  const peak = Math.max(...ladder.rungs.map((r) => r.effectivePct));
  assert.ok(
    near(marked[0].effectivePct, peak, 1e-9),
    `the rung at the ceiling takes ${marked[0].effectivePct}% where the ` +
      `steepest rung takes ${peak}% — the peak of the curve is not at the kink`
  );
  // Sorted, so the table reads as a curve rather than as a set.
  const grosses = ladder.rungs.map((r) => r.gross);
  assert.deepEqual(
    grosses,
    [...grosses].sort((a, b) => a - b)
  );
});

test("the wedge ladder's share falls above the ceiling and its parts add up", () => {
  // The finding the section exists to show, and the one a reader checks by
  // adding two columns: net + taken = gross, on every rung.
  if (!PAYROLL) return;
  const ladder = systemWedgeLadder({ payroll: PAYROLL, grossLevels: [1000, 5000] });
  for (const rung of ladder.rungs) {
    assert.ok(
      near(rung.net + rung.deductions, rung.gross, 1e-6),
      `at €${rung.gross} the table's own columns do not add up`
    );
  }
  const low = ladder.rungs.find((r) => r.gross === 1000);
  const high = ladder.rungs.find((r) => r.gross === 5000);
  assert.ok(
    high.effectivePct < low.effectivePct,
    `the effective rate at €5,000 (${high.effectivePct}%) is not below the one ` +
      `at €1,000 (${low.effectivePct}%) — the ceiling has stopped biting`
  );
  assert.ok(
    high.marginalPct < low.marginalPct,
    "the marginal rate above the ceiling is not below the one under it"
  );
});

test("wedgeCurve has no parameter a reader's own figure could arrive through", () => {
  // What keeps a personal effective rate off a page with no input is that there
  // is nothing here to pass it through: P2, made unexpressible.
  assert.equal(wedgeCurve.length, 1, "wedgeCurve takes more than its one options bag");
  const arg = String(wedgeCurve).slice(0, String(wedgeCurve).indexOf(")") + 1);
  assert.ok(
    !/\bpay\b|earners|amounts|salary|gross\s*[,}]/.test(arg),
    `wedgeCurve's signature has grown a way in for a reader's own figure: ${arg}`
  );
  assert.equal(
    wedgeCurve({ payroll: PAYROLL }).earners,
    undefined,
    "wedgeCurve returned markers, so the country page can draw somebody onto its curve"
  );
});

test("wedgeCurve keeps the ceiling as a sample, so the kink is where the law is", () => {
  // A curve whose only kink is stepped over is drawn as a straight line, which
  // is a wrong picture rather than a coarse one — and the fall above the
  // ceiling is the section's whole finding.
  if (!PAYROLL) return;
  const { points, capGross } = wedgeCurve({ payroll: PAYROLL });
  assert.ok(
    points.some((p) => p.gross === capGross),
    "the insurance ceiling is not one of the sampled points"
  );
  const below = points.filter((p) => p.gross < capGross);
  const above = points.filter((p) => p.gross > capGross);
  assert.ok(below.length > 1 && above.length > 1, `the curve has ${points.length} points`);
  // Flat below, falling above: the two facts the picture exists to carry.
  assert.ok(
    below.every((p) => near(p.effectivePct, below[0].effectivePct, 1e-9)),
    "the effective rate is not constant below the ceiling"
  );
  assert.ok(
    above.at(-1).effectivePct < below[0].effectivePct,
    "the effective rate does not fall above the ceiling"
  );
  assert.ok(
    above.every((p) => p.marginalPct < below[0].marginalPct),
    "the marginal rate does not step down above the ceiling"
  );
});

test("payLadder pairs each rung with its cut, and says which were surveyed", () => {
  const dist = read("salary_dist");
  const wage = read("sector_salary");
  if (!dist || !wage || !PAYROLL) return;
  const ladder = payLadder({ salaryDist: dist, sectorSalary: wage, payroll: PAYROLL });

  assert.equal(ladder.rungs.length, 11, "the ladder no longer has one row per published cut");
  assert.deepEqual(
    ladder.rungs.map((r) => r.cut),
    [1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 99],
    "the cuts are out of order or out of step with the published ladder"
  );
  // Rising in both columns: a table where a higher rung pays less is a
  // re-levelling that went wrong, and it looks entirely ordinary.
  //
  // **Weakly, and only because the statutory floor binds.** A scalar re-level
  // moves the whole shape by however much the MEAN moved, and Bulgaria's
  // minimum wage has moved faster, so the bottom of the scaled shape lands
  // under a wage it is not lawful to pay — `mirror.js#composeLadder` floors
  // every rung there. Two rungs sharing the floor are the floor doing its job;
  // anything above it that fails to rise is the re-levelling going wrong, and
  // the second loop is what keeps this from being a weaker test than it reads.
  const params = payrollParams(PAYROLL);
  const floor = params.minWageGross;
  // **Every rung's net is the net OF ITS OWN GROSS, and P1 is where that is
  // decided.** The two columns arrive from two calls over one cut list, so a
  // whole-column shift pairs each rung with the take-home of the cut below it —
  // monotonic in both directions, every figure a real Bulgarian net wage, and
  // the bottom rung reading €0/month. The monotonicity loop below starts at
  // index 1, so the shifted-in zero sits outside every comparison it makes.
  for (const rung of ladder.rungs) {
    assert.ok(
      near(rung.net, bgNetSalary(rung.gross, params).net, 1e-9),
      `P${rung.cut} shows €${rung.net} net against €${rung.gross} gross`
    );
    assert.ok(rung.net > 0, `P${rung.cut} takes home nothing`);
  }
  for (let i = 1; i < ladder.rungs.length; i += 1) {
    assert.ok(ladder.rungs[i].gross >= floor, "a rung composes below the statutory minimum wage");
    assert.ok(ladder.rungs[i].gross >= ladder.rungs[i - 1].gross, "the gross rungs are not rising");
    assert.ok(ladder.rungs[i].net >= ladder.rungs[i - 1].net, "the net rungs are not rising");
    assert.ok(ladder.rungs[i].net < ladder.rungs[i].gross, "a net rung is not below its gross");
  }
  const abovefloor = ladder.rungs.filter((r) => r.gross > floor);
  for (let i = 1; i < abovefloor.length; i += 1) {
    assert.ok(
      abovefloor[i].gross > abovefloor[i - 1].gross,
      "two rungs clear of the minimum wage carry the same gross"
    );
  }

  // SES publishes three points for BG. Everything else is interpolated, and
  // the page has to be able to say so per row — a table that called every rung
  // surveyed would present eight interpolations as measurements.
  //
  // **Minus whichever of the three the statutory floor replaced.** D1 re-levels
  // under the minimum wage on the payloads shipped today, so what P10 publishes
  // is the minimum wage; calling that row «измерено» credits Eurostat with a
  // figure that came out of the ЗБДОО, on the one column whose job is telling a
  // measurement from a model.
  //
  // The floored set is recomputed from the payloads rather than read back off
  // the rungs under test: an expectation built out of each rung's own
  // `atMinWage` agrees with whatever the rungs say, including a `surveyed` that
  // stopped subtracting the floor at all.
  const floored = flooredCuts(dist, ladder.anchorGross, params);
  assert.deepEqual(
    ladder.rungs.filter((r) => r.atMinWage).map((r) => r.cut),
    [...floored].sort((a, b) => a - b),
    "the rungs marked as replaced by the floor are not the ones the floor replaced"
  );
  assert.deepEqual(
    ladder.rungs.filter((r) => r.surveyed).map((r) => r.cut),
    [10, 50, 90].filter((cut) => !floored.has(cut)),
    "the surveyed rungs are not D1, the median and D9 less the floored ones"
  );
  // No row carries both markers, and every floored row is at the floor. The
  // pair is what the basis column branches on, so a row that answered to both
  // would render whichever branch happened to be written first.
  for (const rung of ladder.rungs) {
    assert.ok(!(rung.surveyed && rung.atMinWage), `P${rung.cut} is marked surveyed and floored`);
    if (rung.atMinWage)
      assert.equal(rung.gross, floor, `P${rung.cut} is marked floored but is not`);
  }
});

test("payLadder takes each provenance from the publisher that owns it", () => {
  // The level's URL and period come from the НСИ payload and the shape's from
  // the Eurostat one. Reading them crosswise would put НСИ's provenance on a
  // Eurostat figure, which is the page-side version of the defect
  // `no НСИ payload carries a second publisher's figures` prevents in the data.
  const dist = read("salary_dist");
  const wage = read("sector_salary");
  if (!dist || !wage || !PAYROLL) return;
  const ladder = payLadder({ salaryDist: dist, sectorSalary: wage, payroll: PAYROLL });
  assert.deepEqual(ladder.anchorUrl, { bg: wage.source_url_bg, en: wage.source_url });
  assert.equal(ladder.anchorPeriod, wage.ref_period);
  assert.equal(ladder.anchorGross, nationalQuarter(wage).value);
  // The query that returns the figures: the table's own page opens on others.
  assert.equal(ladder.shapeUrl, dist.shape.api_url);
  assert.equal(ladder.anchorIsPreliminary, wage.is_preliminary);
  assert.equal(ladder.shapeYear, String(dist.shape.ref_year));

  // Nothing at all rather than a ladder standing on a zero anchor: without the
  // НСИ level the rungs would be SES's 2022 euro amounts wearing this
  // quarter's date.
  const orphaned = payLadder({ salaryDist: dist, sectorSalary: null, payroll: PAYROLL });
  assert.equal(orphaned.anchorGross, 0);
  assert.deepEqual(
    orphaned.rungs.map((r) => r.gross),
    new Array(11).fill(0),
    "the ladder was re-levelled onto nothing and printed numbers anyway"
  );
});

test("the ladder is anchored on the country's average and never on one област's", () => {
  // **The failure this catches is invisible on screen.** Re-levelling
  // Eurostat's national spread onto София's mean rescales every rung by
  // 1915/1407 — the ladder stays monotonic, every rung stays a plausible
  // Bulgarian wage, and a reader in Видин is told they are ahead of 27% of
  // earners when the country's own ladder puts them at 49%. No gate, no
  // formula test and no render test can see it; only the identity below can.
  //
  // SES publish D1, the median and D9 for Bulgaria and nothing below that, at
  // any vintage, from any publisher, so a national spread times a national
  // mean is the only pair that describes one population.
  const dist = read("salary_dist");
  const sectors = read("sector_salary");
  if (!dist || !sectors || !PAYROLL) return;

  const ladder = payLadder({ salaryDist: dist, sectorSalary: sectors, payroll: PAYROLL });
  const national = nationalQuarter(sectors);
  assert.equal(ladder.anchorGross, national.value);

  // And it is the country's cell and nobody else's: an област's average may
  // come to the same euro, so the row carries a figure no other one has.
  const staged = structuredClone(sectors);
  nationalRow(staged).value_eur = 1234.5;
  assert.equal(
    payLadder({ salaryDist: dist, sectorSalary: staged, payroll: PAYROLL }).anchorGross,
    1234.5,
    "the ladder is anchored on another average than the country's"
  );
  // The all-activities row is not a sector, and the picker must keep refusing
  // it — this function is the one place the app wants it.
  assert.ok(
    !sectorOptions(sectors).some((o) => o.key === SECTOR_TOTAL_KEY),
    "the all-activities row the ladder is anchored on is offered as a sector"
  );
});

test("nationalQuarter reads НСИ's published quarter and computes nothing", () => {
  // The same property `regionQuarter` holds, on the row the ladder's level now
  // comes from: §2.1.1 of НСИ's licence forbids distributing производни
  // произведения, so the level has to BE a cell they printed (docs/legal.md
  // §НСИ). An averaging step here would move no figure a reader could check
  // against anything.
  const payload = read("sector_salary");
  if (!payload) return;
  const total = payload.sectors.find((s) => s.en_name === SECTOR_TOTAL_KEY);
  assert.ok(total, "sector_salary.json carries no all-activities row to anchor on");

  const q = nationalQuarter(payload);
  assert.match(q.refPeriod, /^\d{4}-Q[1-4]$/);
  assert.equal(q.value, total.value_eur);
  assert.equal(q.value, total.series_by_period[q.refPeriod]);
  const newest = Object.keys(total.series_by_period)
    .filter((k) => /^\d{4}-Q[1-4]$/.test(k))
    .sort()
    .at(-1);
  assert.equal(q.refPeriod, newest, "the level is not НСИ's newest published quarter");

  // A payload with no «Общо» row is the empty state, never the first sector:
  // «Добивна промишленост» in that position would re-level the whole ladder
  // onto mining pay and look exactly as ordinary.
  assert.deepEqual(nationalQuarter({ sectors: payload.sectors.filter((s) => s !== total) }), {
    value: 0,
    refPeriod: "",
    isPreliminary: false,
  });
  for (const junk of [null, undefined, {}, { sectors: [] }]) {
    assert.deepEqual(nationalQuarter(junk), { value: 0, refPeriod: "", isPreliminary: false });
  }
});

test("nationalQuarter falls back to НСИ's newest quarter, and to no month at all", () => {
  // Two branches a live payload never enters, because it carries both a
  // `value_eur` and a quarter-shaped `ref_period` and takes the headline path.
  // They are what an older envelope lands on, and both are one character from
  // the wrong cell: the OLDEST quarter instead of the newest re-levels the whole
  // ladder onto a wage from years back, and a monthly key read as a quarter
  // quotes one month as the quarterly level — March runs ~7.6% above its own
  // quarter on the published series.
  const totalRow = (series) => ({
    sectors: [{ en_name: SECTOR_TOTAL_KEY, series_by_period: series }],
  });

  const q = nationalQuarter(
    totalRow({ "2024-Q2": 1100, "2026-Q1": 1407, "2025-Q3": 1250, "2026-Q2": null })
  );
  assert.equal(q.refPeriod, "2026-Q1", "the fallback is not НСИ's newest published quarter");
  assert.equal(q.value, 1407);

  // Quarter-shaped keys only, both in the series and in the period the payload
  // states. The monthly key above sorts last of the four and is not a quarter;
  // this one is the whole series.
  const monthly = nationalQuarter(totalRow({ "2026-01": 1865, "2026-02": 1818, "2026-03": 2061 }));
  assert.equal(monthly.value, 0);
  assert.equal(monthly.refPeriod, "");

  // A stated `ref_period` that is not a quarter cannot date the headline either,
  // so the row's own quarters answer instead of a month wearing the label.
  const dated = nationalQuarter({
    ref_period: "2026-M05",
    sectors: [
      { en_name: SECTOR_TOTAL_KEY, value_eur: 1500, series_by_period: { "2026-Q1": 1407 } },
    ],
  });
  assert.equal(dated.refPeriod, "2026-Q1");
  assert.equal(dated.value, 1407);
});

test("nationalRow hands /how/'s wage grid the country's row and no sector's", () => {
  // The grid under the ladder prints НСИ's own quarterly cells, and it prints
  // the country's because the ladder above it is anchored on the country's. One
  // selector for both, so the table and the anchor cannot describe different
  // rows — and it selects «Общо» BY NAME. Selecting any other row draws one
  // industry's quarters under a heading that says Bulgaria, beside a ladder
  // still anchored on the real total: «Селско, горско и рибно стопанство» runs
  // well under the country's average and every cell of it is a figure НСИ
  // printed.
  const payload = read("sector_salary");
  if (!payload) return;
  const row = nationalRow(payload);
  assert.ok(row, "sector_salary.json carries no all-activities row for the grid");
  assert.equal(row.en_name, SECTOR_TOTAL_KEY);
  // The grid and the ladder's anchor are the same cell, which is the whole
  // reason there is one selector.
  assert.equal(row.value_eur, nationalQuarter(payload).value);
  assert.equal(
    quarterGrid(row).flatMap((r) => r.cells.filter(Boolean)).length,
    seriesCells(row).length
  );
  // Selected by name and not by position, wherever НСИ put the row.
  const shuffled = {
    sectors: [
      { en_name: "Agriculture, forestry and fishing", value_eur: 900 },
      { en_name: SECTOR_TOTAL_KEY, value_eur: 1407 },
      { en_name: "Information and communication", value_eur: 3900 },
    ],
  };
  assert.equal(nationalRow(shuffled).value_eur, 1407);
  // No «Общо» row is nothing rather than whichever sector is nearest.
  assert.equal(
    nationalRow({ sectors: payload.sectors.filter((s) => s.en_name !== SECTOR_TOTAL_KEY) }),
    null
  );
  for (const junk of [null, undefined, {}, { sectors: [] }]) assert.equal(nationalRow(junk), null);
});

test("the trend on a card is the card's own city's, at both ends", () => {
  // **The failure this exists for was on screen for twenty-six cities.** The
  // calculator read the baseline year and the since-baseline percentage off
  // `cityHome`, which is the country page's reference city and stays София on
  // purpose. So the housing card printed София's 2015 and София's +232% beside
  // Варна's €/m², under Варна's name, with the chart's own end labels
  // correctly Варна's. Every number was real; two of them were about somewhere
  // else, and nothing about the card looked wrong.
  const prices = read("city_price");
  if (!prices) return;
  for (const city of prices.cities) {
    const trend = cityTrend(prices, city.code);
    assert.equal(trend.baselineYear, city.baseline_year, city.code);
    assert.equal(trend.sinceBaselinePct, city.since_baseline_median_pct, city.code);
    assert.equal(trend.trendPublishable, Boolean(city.trend_publishable), city.code);
    assert.equal(trend.nDistricts, city.n_districts, city.code);
    // The baseline year is the OLDEST published year, never the newest — the
    // one-character difference the extraction exists to make once.
    if (city.historical.length) {
      assert.equal(trend.baselineYear, city.historical[0].year, city.code);
      assert.equal(
        trend.sinceBaselinePct,
        city.historical.at(-1).since_baseline_median_pct,
        city.code
      );
    }
  }
  // An unknown or absent city is zeroed, never the first row's.
  for (const code of ["", null, undefined, "atlantis"]) {
    assert.deepEqual(cityTrend(prices, code), {
      sinceBaselinePct: 0,
      baselineYear: 0,
      trendPublishable: false,
      nDistricts: 0,
    });
  }
});

test("a run too short to be a trend says no since-year at all", () => {
  // имот.bg's coverage of a city runs from one year to two decades, and «+4%
  // от 2024» in the voice of a two-decade series is the wrong claim rather
  // than a small one. The pipeline decides it over the whole series
  // (`sources/imot.py#MIN_TREND_YEARS`) and publishes the answer, so every
  // surface reaches the same one instead of counting rows.
  const short = { cities: [{ code: "x", baseline_year: 2024, since_baseline_median_pct: 3.7 }] };
  assert.equal(cityTrend(short, "x").trendPublishable, false);
  const long = { cities: [{ code: "x", baseline_year: 2003, trend_publishable: true }] };
  assert.equal(cityTrend(long, "x").trendPublishable, true);
  // And the percentage is still carried — the chart keeps every qualifying
  // year, it is only the sentence that waits.
  assert.equal(cityTrend(short, "x").sinceBaselinePct, 3.7);
});

test("cityHomeAtAverageWage prices a home against a NET wage, not a gross", () => {
  // Fed the gross, the years-of-salary figure is about a fifth too flattering
  // — the direction AGENTS.md forbids by name, on the one figure the page
  // exists to state plainly.
  const price = read("city_price");
  const wage = read("region_salary");
  if (!price || !wage || !PAYROLL) return;
  const home = cityHomeAtAverageWage({
    cityPrice: price,
    cityCode: SOFIA_CITY_CODE,
    regionSalary: wage,
    regionCode: SOFIA_CITY_CODE,
    payroll: PAYROLL,
    m2: 70,
  });
  const priceRow = cityRow(price, SOFIA_CITY_CODE);
  assert.equal(home.eurPerM2, priceRow.eur_per_m2_median);
  // The city's OWN page, because the median on screen is ours across that
  // page's district rows.
  assert.equal(home.sourceUrl, priceRow.source_url);
  assert.match(home.sourceUrl, /^https:\/\//);
  assert.equal(home.grossMonthly, regionQuarter(wage, SOFIA_CITY_CODE).value);
  assert.equal(home.wagePeriod, wage.ref_period);
  assert.ok(
    home.netMonthly < home.grossMonthly,
    "the wage the home is priced against was not converted to net"
  );
  assert.ok(near(home.price, priceRow.eur_per_m2_median * 70, 1e-9));
  assert.ok(
    near(home.years, home.price / (12 * home.netMonthly), 1e-9),
    "the years figure is not the price over a year of that take-home"
  );

  // The size is the caller's, so the page has to state it — a function that
  // picked its own would let a price be printed without saying what it prices.
  const smaller = cityHomeAtAverageWage({
    cityPrice: price,
    cityCode: SOFIA_CITY_CODE,
    regionSalary: wage,
    regionCode: SOFIA_CITY_CODE,
    payroll: PAYROLL,
    m2: 50,
  });
  assert.ok(smaller.price < home.price && smaller.years < home.years);

  // The two ends of the price ladder, and which end each figure comes from.
  // The strip renders the rise BESIDE the sparkline drawn from the same array,
  // so a swap prints the baseline level as this year's rise and neither figure
  // looks wrong on its own. `.at(-1)` against `[0]` is the whole difference,
  // which is why the selection is here rather than in a `$derived` no test
  // reaches — `calculator.svelte.js#citySinceBaselinePct` reads both from this.
  //
  // Both are read off the city's OWN row rather than off the array's ends: the
  // baseline is per-city now, chosen from how far back имот.bg's coverage of
  // that city holds, so the row and the chart have to agree about which year it
  // is and this is where that is checked.
  const row = cityRow(price, SOFIA_CITY_CODE);
  const history = row.historical ?? [];
  if (history.length > 1) {
    assert.equal(
      home.sinceBaselinePct,
      history.at(-1).since_baseline_median_pct,
      "the since-baseline rise came off the wrong end of the price history"
    );
    assert.equal(home.sinceBaselinePct, row.since_baseline_median_pct);
    assert.equal(
      home.baselineYear,
      history[0].year,
      "the baseline year came off the wrong end of the price history"
    );
    assert.equal(home.baselineYear, row.baseline_year);
    assert.ok(
      home.baselineYear < history.at(-1).year,
      "the baseline is not the oldest year in the ladder"
    );
  }

  // A payload with no historical block must report nothing rather than a zero
  // rise, which would render as «+0% от 2015 г.» over a year nobody published.
  const flat = cityHomeAtAverageWage({
    cityPrice: { ...price, historical: [] },
    regionSalary: wage,
    payroll: PAYROLL,
    m2: 70,
  });
  assert.equal(flat.sinceBaselinePct, 0);
  assert.equal(flat.baselineYear, 0);
});

test("the €/m² link follows the city, and is not one page's held beside it", () => {
  // София's page is имот.bg's bare `/sredni-ceni` and `prodazhbi-sofiya` 302s
  // to it, so a constant spelling that one URL is right for the city `/how/`
  // shows and wrong for twenty-six others — which is invisible while the
  // reference city never moves. Read off the row it cannot be: a caller has to
  // say which city it means, and gets that city's page.
  const price = read("city_price");
  if (!price || !PAYROLL) return;
  const of = (code) =>
    cityHomeAtAverageWage({
      cityPrice: price,
      cityCode: code,
      regionSalary: read("region_salary"),
      regionCode: code,
      payroll: PAYROLL,
      m2: 70,
    }).sourceUrl;
  const links = new Map(price.cities.map((c) => [c.code, of(c.code)]));
  for (const c of price.cities) {
    assert.equal(links.get(c.code), c.source_url, `${c.code} links to another city's page`);
  }
  assert.ok(
    new Set(links.values()).size >= price.cities.length - 1,
    "two cities share a €/m² link, so at least one of them cites district rows " +
      "that are not the ones its median was taken across"
  );
  assert.equal(of("no-such-city"), "", "a city with no row got a link to somewhere");
});

test("cityHomeAtAverageWage prints nothing when either end is missing", () => {
  const wage = read("region_salary");
  if (!wage || !PAYROLL) return;
  const noPrice = cityHomeAtAverageWage({
    cityPrice: null,
    regionSalary: wage,
    regionCode: SOFIA_CITY_CODE,
    payroll: PAYROLL,
    m2: 70,
  });
  assert.equal(noPrice.price, 0);
  assert.equal(noPrice.years, 0);
  const noWage = cityHomeAtAverageWage({
    cityPrice: read("city_price"),
    cityCode: SOFIA_CITY_CODE,
    regionSalary: null,
    payroll: PAYROLL,
    m2: 70,
  });
  assert.equal(noWage.netMonthly, 0);
  assert.equal(noWage.years, 0, "a home was priced in years of a wage nobody published");
});

test("seriesCells selects published cells, in order, and computes nothing", () => {
  // НСИ's licence forbids distributing производни и сборни произведения, so
  // the quarterly wage series may be shown cell by cell and may not be
  // averaged, rebased or differenced on the way to the screen. There is no
  // argument here through which a caller could ask for any of that.
  const cells = seriesCells({
    series_by_period: { "2021-Q1": 2, "2020-Q3": 1, "2020-Q1": 0, bad: "x" },
  });
  assert.deepEqual(cells, [
    { period: "2020-Q1", value: 0 },
    { period: "2020-Q3", value: 1 },
    { period: "2021-Q1", value: 2 },
  ]);
  assert.deepEqual(seriesCells(null), []);
  assert.deepEqual(seriesCells({}), []);

  // Against the real payload: every cell on the page is one НСИ published,
  // unchanged.
  const wage = regionRow(read("region_salary"), SOFIA_CITY_CODE);
  if (!wage) return;
  const published = wage.series_by_period;
  const rendered = seriesCells(wage);
  assert.equal(rendered.length, Object.keys(published).length);
  for (const { period, value } of rendered) {
    assert.equal(value, published[period], `${period} was changed on the way to the page`);
  }
});

test("quarterGrid lays the same cells out a year to a row, and combines nothing", () => {
  // Layout, not arithmetic. The row is four published cells side by side; the
  // fifth column a reader would expect at the end of it — the year's average —
  // is exactly what НСИ's licence does not allow us to distribute, so there is
  // no argument here that would produce one and no field on the row to hold it.
  const grid = quarterGrid({
    series_by_period: { "2021-Q1": 3, "2020-Q1": 1, "2020-Q3": 2, "2026-M05": 9 },
  });
  assert.deepEqual(
    grid.map((r) => r.year),
    ["2020", "2021"],
    "the years are out of order, or a monthly period was let into a quarterly grid"
  );
  assert.deepEqual(
    grid[0].cells.map((c) => c?.value ?? null),
    [1, null, 2, null],
    "a cell landed in the wrong quarter's column"
  );
  for (const row of grid) {
    assert.equal(row.cells.length, QUARTERS.length, `${row.year} is not four columns wide`);
    // No aggregate on the row. A year total or average is a производно
    // произведение over НСИ's cells (docs/legal.md §НСИ, §2.1.1), and the row
    // shape is where one would be added without anyone calling it that.
    assert.deepEqual(Object.keys(row).sort(), ["cells", "year"]);
  }
  assert.deepEqual(quarterGrid(null), []);

  // Against the real payload: every cell reaches its column unchanged, and
  // none is dropped on the way.
  const wage = regionRow(read("region_salary"), SOFIA_CITY_CODE);
  if (!wage) return;
  const flat = quarterGrid(wage).flatMap((r) => r.cells.filter(Boolean));
  assert.equal(flat.length, seriesCells(wage).length, "the grid lost a published quarter");
  for (const cell of flat) {
    assert.equal(
      cell.value,
      wage.series_by_period[cell.period],
      `${cell.period} was changed on the way into the grid`
    );
  }
});

test("the unemployment curve floors at zero, and its two ends come off the points", () => {
  // Cropped to its own band, any fall draws unemployment reaching nothing.
  // Against zero it draws the fraction of the old rate it actually is. There is
  // no argument here that would let a caller raise the floor.
  const payload = read("unemployment");
  if (!payload) return; // no refresh in this checkout
  const history = unemploymentHistory(payload);
  assert.equal(history.min, 0);
  const values = Object.values(payload.series_by_period);
  assert.equal(history.max, Math.max(...values));
  assert.equal(history.peak.value, Math.max(...values));
  assert.equal(history.trough.value, Math.min(...values));
  // The latest reading is the payload's own headline, so the figure above the
  // chart and the right-hand end of the line cannot disagree.
  assert.equal(history.latest.value, payload.value);
  assert.equal(history.latest.period, payload.ref_period);
  assert.equal(history.to, payload.ref_period);
});

test("the unemployment curve is published cells in order, and nothing else", () => {
  const history = unemploymentHistory({
    series_by_period: { "2020-04": 6.7, "2020-01": 5.2, "2026-06": 3.0 },
    source_url: "https://ec.europa.eu/eurostat/",
  });
  assert.deepEqual(
    history.points.map((p) => p.period),
    ["2020-01", "2020-04", "2026-06"]
  );
  assert.equal(history.peak.period, "2020-04");
  assert.equal(history.trough.period, "2026-06");
  assert.equal(history.sourceUrl, "https://ec.europa.eu/eurostat/");
});

test("a break the publisher declared reaches the chart as a mark of its own", () => {
  // Eurostat flag Bulgaria's series at a month of their own, and a chart that
  // joins the two stretches without saying so has made a claim on their behalf
  // that they declined to make. The months come off `status_by_period`, so a
  // flag Eurostat move or withdraw moves the rule with it.
  const history = unemploymentHistory({
    series_by_period: { "2000-01": 14.3, "2009-01": 6.4, "2026-06": 3.0 },
    status_by_period: { "2009-01": "b" },
  });
  assert.deepEqual(history.breaks, [{ period: "2009-01", i: 1 }]);

  // Only `b`. The other letters qualify a reading — estimated, provisional,
  // counted differently — and none of them says the line either side is two
  // measurements, which is the only thing a rule through the plot can mean.
  for (const letter of ["e", "p", "d", "", "bp"]) {
    const flagged = unemploymentHistory({
      series_by_period: { "2000-01": 14.3, "2009-01": 6.4, "2026-06": 3.0 },
      status_by_period: { "2009-01": letter },
    });
    assert.equal(
      flagged.breaks.length,
      letter.includes("b") ? 1 : 0,
      `${letter || "an unflagged month"} drew the wrong number of rules`
    );
  }

  // A break at the first point is not a break within the line — there is
  // nothing to its left for the rule to separate it from, and a rule on the
  // y-axis reads as furniture.
  const atStart = unemploymentHistory({
    series_by_period: { "2000-01": 14.3, "2026-06": 3.0 },
    status_by_period: { "2000-01": "b" },
  });
  assert.deepEqual(atStart.breaks, []);

  // The table and the file print the letter with the cell it qualifies, every
  // letter and not only the one the chart draws, and the first month's too.
  assert.deepEqual(
    atStart.points.map((p) => p.flag),
    ["b", ""]
  );

  // And a payload from before the flags were published draws no rules rather
  // than failing: `status_by_period` is a field the site reads, not one it
  // requires.
  assert.deepEqual(unemploymentHistory({ series_by_period: { a: 1, b: 2 } }).breaks, []);
});

test("a series with no line in it draws no chart rather than an empty box", () => {
  assert.equal(unemploymentHistory({ series_by_period: { "2026-06": 3.0 } }), null);
  assert.equal(unemploymentHistory({}), null);
  assert.equal(unemploymentHistory(null), null);
});

// ---------------------------------------------------------------------------
// THE ANSWERS
//
// The opening sentence and what stands over each section, each fed by one
// published field. The wrong wiring here is an answer quoting another's
// payload, a «year earlier» taken from the wrong quarter, and a comparison
// drawn across a break the publisher declared, and every one of them renders a
// plausible figure.
// ---------------------------------------------------------------------------

/** What the answers read, as shipped. */
const FIRST = {
  hicpHeadline: read("hicp_headline"),
  sectorSalary: read("sector_salary"),
  unemployment: read("unemployment"),
};

test("each answer reads its own payload's field", () => {
  if (Object.values(FIRST).some((p) => !p)) return;
  const first = countryFirstScreen(FIRST);

  assert.equal(first.inflation.value, FIRST.hicpHeadline.headline_rate_pct);
  assert.equal(first.inflation.refPeriod, FIRST.hicpHeadline.ref_period);
  assert.equal(first.inflation.isFlash, Boolean(FIRST.hicpHeadline.is_flash));

  // The wage is НСИ's «Общо» cell, and the year-earlier figure is the cell
  // they printed for the same quarter a year before: selected, never worked out.
  const total = nationalRow(FIRST.sectorSalary);
  assert.equal(first.wage.value, nationalQuarter(FIRST.sectorSalary).value);
  const [year, quarter] = first.wage.refPeriod.split("-");
  const before = `${Number(year) - 1}-${quarter}`;
  assert.equal(first.wage.yearAgo.refPeriod, before);
  assert.equal(first.wage.yearAgo.value, total.series_by_period[before]);
  assert.equal(
    first.wage.yearAgo.isPreliminary,
    FIRST.sectorSalary.preliminary_years.includes(before.slice(0, 4))
  );
  assert.equal(first.wage.isPreliminary, Boolean(FIRST.sectorSalary.is_preliminary));

  const u = FIRST.unemployment;
  assert.equal(first.unemployment.value, u.value);
  assert.equal(first.unemployment.refPeriod, u.ref_period);
  const [uy, um] = u.ref_period.split("-");
  const uBefore = `${Number(uy) - 1}-${um}`;
  assert.equal(first.unemployment.yearAgo?.value, u.series_by_period[uBefore]);
});

test("a comparison with a year earlier never reaches across a break the publisher declared", () => {
  // Eurostat flag a month `b` where their own series is not one measurement
  // either side of it. A year-earlier figure from the far side of one is two
  // different counts set side by side as if one had moved into the other.
  const unemployment = (flags) => ({
    value: 3.4,
    ref_period: "2026-10",
    series_by_period: { "2025-09": 3.6, "2025-10": 3.5, "2026-03": 3.0, "2026-10": 3.4 },
    status_by_period: flags,
  });
  assert.deepEqual(countryFirstScreen({ unemployment: unemployment({}) }).unemployment.yearAgo, {
    value: 3.5,
    refPeriod: "2025-10",
  });
  assert.equal(
    countryFirstScreen({ unemployment: unemployment({ "2026-03": "b" }) }).unemployment.yearAgo,
    null
  );
  // Before the window it divides nothing, and the comparison stands.
  assert.ok(
    countryFirstScreen({ unemployment: unemployment({ "2025-09": "b" }) }).unemployment.yearAgo
  );
});

test("an answer whose payload is missing is absent, never a zero", () => {
  // A zero reads as a figure: «0,0%» unemployment, a €0 wage. The page says
  // only what it has.
  const first = countryFirstScreen({});
  for (const [name, answer] of Object.entries(first)) {
    assert.equal(answer, null, `the ${name} answer is said with nothing under it`);
  }
  // A year-earlier cell НСИ have not printed is no comparison, not a €0 one.
  const sectorSalary = {
    ref_period: "2026-Q3",
    sectors: [
      { en_name: SECTOR_TOTAL_KEY, value_eur: 1438, series_by_period: { "2026-Q3": 1438 } },
    ],
  };
  assert.equal(countryFirstScreen({ sectorSalary }).wage.yearAgo, null);
});

test("inflation by year divides each December by the one before it, and bridges no gap", () => {
  const years = inflationByYear({
    index_by_year: { 2003: 100, 2004: 110, 2005: 99, 2007: 120 },
    api_url_index: "https://ec.europa.eu/eurostat/api/x",
  });
  assert.deepEqual(
    years.points.map((p) => p.period),
    ["2004", "2005"],
    "2007 has no 2006 to divide by, and a rate over two years under one year's name is wrong"
  );
  assert.ok(near(years.points[0].value, 10, 1e-9));
  assert.ok(near(years.points[1].value, -10, 1e-9));
  // From zero both ways, so a fall is drawn below the axis rather than as a
  // short column.
  assert.ok(near(years.min, -10, 1e-9));
  assert.ok(near(years.max, 10, 1e-9));
  assert.equal(years.peak.period, "2004");
  assert.equal(years.trough.period, "2005");
  assert.equal(years.apiUrl, "https://ec.europa.eu/eurostat/api/x");
  // The index itself travels with it, every December the payload carries,
  // and each column with the published December it was divided from.
  assert.deepEqual(
    years.index.map((p) => p.period),
    ["2003", "2004", "2005", "2007"]
  );
  assert.deepEqual(
    years.points.map((p) => p.december),
    [110, 99]
  );
  assert.equal(years.open, null);
  assert.equal(years.drawn.points.length, 2);
  assert.equal(inflationByYear({ index_by_year: { 2003: 100, 2004: 110 } }), null);
  assert.equal(inflationByYear(null), null);
});

test("the year still running is drawn by its newest month, and no year's figure moves for it", () => {
  // The chart ending with last year's column is a page a year behind the news. A
  // rate since December would be eleven months under a heading of twelve.
  const index_by_year = { 2023: 100, 2024: 102, 2025: 105 };
  const payload = { index_by_year, ref_period: "2026-11", headline_rate_pct: 6, api_url: "x" };
  const years = inflationByYear(payload);
  assert.deepEqual(years.open, {
    period: "2026",
    value: 6,
    month: "2026-11",
    from: "2025-11",
    yearAgo: null,
    apiUrl: "x",
  });
  assert.equal(years.drawn.points.at(-1), years.open);
  assert.equal(years.drawn.max, 6, "the newest column runs off the top of the chart");
  // The years themselves, their record and their file stay December on December.
  assert.equal(years.to, "2025");
  assert.equal(years.points.length, 2);
  assert.ok(near(years.peak.value, 100 * (105 / 102 - 1), 1e-9));
  // Its year before is the same month's rate and not last December's column.
  const rate_by_period = { "2025-11": 3.7, "2025-12": 3.5, "2026-11": 6 };
  assert.equal(inflationByYear({ ...payload, rate_by_period }).open.yearAgo, 3.7);
  // Once December's index is out the year is a year like the others.
  const closed = { ...payload, index_by_year: { ...index_by_year, 2026: 111 } };
  assert.equal(inflationByYear({ ...closed, ref_period: "2026-12" }).open, null);
  assert.equal(inflationByYear({ ...payload, headline_rate_pct: null }).open, null);
});

test("inflation by year runs over the shipped index to its newest December", () => {
  const payload = FIRST.hicpHeadline;
  if (!payload) return;
  const years = inflationByYear(payload);
  const newest = Object.keys(payload.index_by_year).sort().at(-1);
  assert.equal(years.to, newest);
  const last = payload.index_by_year[newest] / payload.index_by_year[String(Number(newest) - 1)];
  assert.ok(near(years.latest.value, 100 * (last - 1), 1e-9));
});

test("a file names each Eurostat dataset once, without the filters it was read with", () => {
  // A file's head is read by somebody looking the dataset up, and
  // «une_rt_m:s_adj=SA:sex=T» is the pipeline's key, not a name Eurostat's
  // search finds; a joined read lists both cubes, and a filter-only string none.
  assert.equal(datasetIds("une_rt_m:s_adj=SA:sex=T:age=TOTAL:unit=PC_ACT"), "une_rt_m");
  assert.equal(
    datasetIds("prc_hicp_minr+prc_hicp_iw", "prc_hicp_minr"),
    "prc_hicp_minr prc_hicp_iw"
  );
  assert.equal(datasetIds(null, undefined, "", "a=b"), "");
  // As shipped, the two series this page offers as files.
  for (const [key, id] of [
    ["hicpHeadline", "prc_hicp_minr"],
    ["unemployment", "une_rt_m"],
  ]) {
    if (FIRST[key]) assert.equal(datasetIds(FIRST[key].dataset), id, key);
  }
});

test("prices since the euro are the calculator's own window over the all-items index", () => {
  const payload = FIRST.hicpHeadline;
  if (!payload) return;
  const since = pricesSinceEuro(payload);
  assert.equal(since.from, `${EURO_BASE_YEAR}-12`);
  assert.equal(since.to, payload.latest_index.time);
  assert.equal(since.value, rateFor(payload, EURO_BASE_YEAR));
  // No December before the euro, or no month after it, and there is no window.
  assert.equal(pricesSinceEuro({ ...payload, index_by_year: {} }), null);
  assert.equal(
    pricesSinceEuro({ ...payload, latest_index: { time: `${EURO_BASE_YEAR}-12`, value: 1 } }),
    null
  );
});

// ---------------------------------------------------------------------------
// THE FIGURES SAID AS PEOPLE AND AS 100 €
//
// The page's own pictures. Each restates a published figure in units a reader
// holds, so what goes wrong is the restatement: 100 € that do not add up to
// 100 €, a year-ago month that is the wrong month, one person too many put
// under the average, and a last person drawn with a pay nobody published.
// ---------------------------------------------------------------------------

test("100 € a year on is the headline rate, with the month it is counted from", () => {
  const at = (headline_rate_pct, ref_period = "2026-11") =>
    hundredAYearOn({ headline_rate_pct, ref_period });
  assert.deepEqual(at(6), { now: 106, from: "2025-11", to: "2026-11" });
  // Cents, never a float's tail, and a fall is a smaller amount.
  assert.equal(at(5.9).now, 105.9);
  assert.equal(at(-1.3).now, 98.7);
  assert.equal(at(null), null);
  assert.equal(at(6, null), null);
});

test("the row of ten stands on the ladder's own rungs, in order", () => {
  if (!PAYROLL || !FIRST.salaryDist || !FIRST.sectorSalary) return;
  const ladder = payLadder(FIRST);
  const ten = tenPeople({ ladder, payroll: PAYROLL });
  const rung = (cut) => ladder.rungs.find((r) => r.cut === cut);
  assert.equal(ten.people.length, 10);
  for (const person of ten.people.slice(0, 9)) {
    assert.equal(person.net, rung(person.nth * 10).net, `person ${person.nth}`);
    assert.equal(person.open, false);
  }
  for (const [i, person] of ten.people.slice(1).entries()) {
    assert.ok(person.height >= ten.people[i].height, `person ${person.nth} is out of order`);
  }
  // Half of the ten are the half the middle divides.
  assert.deepEqual(
    ten.people.filter((p) => p.lower).map((p) => p.nth),
    [1, 2, 3, 4, 5]
  );
  assert.equal(ten.middleNet, rung(50).net);
  // The last tenth has a floor and no ceiling, so that person is the only one
  // without a pay of their own and the only one reaching the top.
  const last = ten.people.at(-1);
  assert.deepEqual([last.open, last.net, last.height], [true, rung(90).net, 100]);
  assert.ok(ten.people[8].height < 100);
  assert.ok(near(ten.people[4].height / ten.people[0].height, rung(50).net / rung(10).net, 1e-9));
});

test("nobody is counted under the average whose tenth reaches over it", () => {
  // «Поне шестима от десет» is a claim about people. A rung over the average
  // means some of its tenth earn more, so that tenth is not counted, and the
  // comparison is gross with gross: a net rung is under any gross average.
  const ladderAt = (anchorGross) => ({
    anchorGross,
    rungs: [10, 20, 30, 40, 50, 60, 70, 80, 90].map((cut) => ({
      cut,
      gross: cut * 20,
      net: cut * 15,
    })),
  });
  const under = (anchor) => tenPeople({ ladder: ladderAt(anchor), payroll: PAYROLL }).underAverage;
  assert.equal(under(1399), 6);
  assert.equal(under(1400), 7);
  assert.equal(under(1401), 7);
  // The line across the row is the same average, after tax like the people.
  const { average } = tenPeople({ ladder: ladderAt(1400), payroll: PAYROLL });
  assert.equal(average.gross, 1400);
  assert.equal(average.net, bgNetSalary(1400, payrollParams(PAYROLL)).net);
  // A ladder with no anchor or a missing rung is no row, not a short one.
  assert.equal(tenPeople({ ladder: ladderAt(0), payroll: PAYROLL }), null);
  assert.equal(tenPeople({ ladder: { anchorGross: 1400, rungs: [] }, payroll: PAYROLL }), null);
  assert.equal(tenPeople({ ladder: null, payroll: PAYROLL }), null);
});

test("100 € of pay are split into cents that add up to 100 €", () => {
  if (!PAYROLL) return;
  const params = payrollParams(PAYROLL);
  const split = hundredOfPay(PAYROLL);
  assert.equal(Math.round(100 * (split.net + split.contributions + split.tax)), 10000);
  assert.ok(near(split.contributions, 100 * params.totalEmployeeRate, 0.005));
  assert.ok(near(split.net, bgNetSalary(100, params).net, 0.011));
  // The page says «до {upTo} на месец», so it has to hold right up to there
  // and stop holding right after.
  const share = (gross) => (100 * bgNetSalary(gross, params).net) / gross;
  assert.equal(split.upTo, params.maxInsurable);
  assert.ok(near(share(split.upTo), split.net, 0.011));
  assert.ok(share(split.upTo + 100) > split.net + 0.011);
  // The employer's part is on top of the 100 €, over the act's whole span.
  assert.ok(split.employer.min < split.employer.max);
  assert.ok(near(split.employer.min, 100 * (params.totalEmployerRate + 0.004), 0.005));
  assert.ok(split.employerAbout >= Math.floor(split.employer.min));
  assert.ok(split.employerAbout <= Math.ceil(split.employer.max));
  assert.equal(hundredOfPay(null), null);
});

test("with no payroll.json the page keeps НСИ's gross and says nothing after tax", () => {
  // «Минималната заплата е 660 €», with its day, off a table typed here, under
  // a band that says the figures are missing and none was put in their place.
  const payroll = null;
  assert.equal(systemWedgeLadder({ payroll }), null);
  assert.equal(wedgeCurve({ payroll }), null);
  const sectorSalary = read("sector_salary");
  const salaryDist = read("salary_dist");
  if (!sectorSalary || !salaryDist) return;
  const ladder = payLadder({ salaryDist, sectorSalary, payroll });
  assert.equal(ladder.anchorGross, nationalQuarter(sectorSalary).value);
  assert.ok(ladder.rungs.every((r) => r.net === 0 && r.gross === 0));
  assert.equal(tenPeople({ ladder, payroll }), null);
});

test("the two charts of the page are sent as they are drawn on it", () => {
  const [hicpHeadline, unemployment] = [read("hicp_headline"), read("unemployment")];
  const sent = inflationSent({ hicpHeadline });
  assert.deepEqual(sent.points, inflationByYear(hicpHeadline).drawn.points);
  // The number over the columns is Eurostat's own rate for the month they print.
  assert.equal(sent.value.en, percentSigned(hicpHeadline.headline_rate_pct, 1, "en"));
  assert.equal(sent.when.en, forPeriod(hicpHeadline.ref_period, "en"));
  assert.equal(sent.ours, true, "whole years are our division of their index");
  assert.match(sent.note.bg, /а последната е за 12 месеца до/);
  // In January the year before is whole, and no column is part of one.
  const closed = { ...hicpHeadline, ref_period: "2025-12" };
  assert.doesNotMatch(inflationSent({ hicpHeadline: closed }).note.bg, /последната/);
  assert.equal(inflationSent({}), null);

  const line = jobless({ unemployment }, "2000")[0];
  const drawn = unemploymentHistory(unemployment);
  assert.deepEqual(
    line.points.map((p) => p.period),
    drawn.points.map((p) => p.period)
  );
  assert.deepEqual(
    line.breaks,
    drawn.breaks.map((b) => b.period),
    "a break the page marks and the picture does not"
  );
});

test("the groups are sent highest first, and none that fell is among what rose", () => {
  const group = (en, rate) => ({ bg_name: en, en_name: en, annual_rate_pct: rate });
  const categories = [group("fell", -2), group("a", 1), group("b", 9), group("flat", 0)];
  const card = groupsUp(categories, "2026-11");
  assert.deepEqual(
    card.rows.map((r) => r.name.en),
    ["b", "a"]
  );
  assert.equal(card.value.en, "+9.0%");
  assert.match(card.what.en, /^b\b/);
  assert.equal(groupsUp([group("fell", -2)], "2026-11"), null);
});
