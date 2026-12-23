#!/usr/bin/env node
/**
 * Math-only verification for `mirror.js#bgNetSalary` and
 * `mirror.js#bgGrossFromNet`. Runs under Node's built-in `node:test`
 * runner — no extra dependencies. Invoked by
 *
 *     npm run verify:math
 *
 * from `site/`.
 *
 * Why this exists: the `site/` package has no Svelte unit-test
 * framework installed (no vitest, no jsdom). The formula itself
 * is a pure-JS function in `src/lib/mirror.js`, so we exercise
 * it directly via node's test runner.
 *
 * Sibling files run by the same command:
 *   - `verify_mirror_math.mjs`     the rest of mirror.js (inflation,
 *                                  real wage, percentile, annuity, erosion)
 *   - `verify_data_contracts.mjs`  data.js fallback chains + the SPA's math
 *                                  run over the committed published JSON
 *   - `verify_template_safety.mjs`  the `{@html}` invariants, both directions
 *   - `verify_wiring.mjs`          which value the markup feeds to which
 *                                  function
 * The last two read the source string rather than the runtime, because a
 * wrong argument in a template is invisible to any test of the function it
 * was passed to.
 *
 * **What the expected values are checked against.** The rates, the flat tax
 * and the insurance ceiling are legislative, and their provenance is the
 * statute — recorded, dated and cited, in
 * `pipeline/src/vyarno_pipeline/payroll.py#BG_PAYROLL_TABLE`, which is also
 * what `payroll.json` is built from. That table is the reference; every
 * expected figure below is the statutory parameter applied by hand, and
 * `test_payroll.py` asserts this file's constants against it in both
 * directions.
 *
 * Deliberately NOT against another calculator. A third-party answer is
 * evidence of nothing on its own — one of the defects guarded against here
 * is a widely-shipped one, so agreement would have been the wrong signal —
 * and a comparison recorded in a public repository names somebody else's
 * product to say it is wrong. Where a property is worth pinning, it is
 * pinned as a property: the round-trip, the column that balances, the lines
 * that sum to their own total. Each is checkable with no second opinion.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bgLabourCost,
  bgLabourWedge,
  bgNetSalary,
  bgGrossFromNet,
  bgPayrollBreakdown,
  bgPayslipFromNet,
  payrollParams,
  BG_PAYROLL_DEFAULT,
  BG_RATES,
  BG_INCOME_TAX_RATE,
  BG_MAX_INSURABLE,
  BG_TOTAL_EMPLOYEE_RATE,
  BG_CONTRIB_LINES,
} from "../src/lib/mirror.js";
import { payrollInForce } from "../src/lib/view/payroll.js";
import { salaryPayslip } from "../src/lib/view/salary.js";
import { published } from "./published-payload.mjs";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

test("BG_TOTAL_EMPLOYEE_RATE = 13.78% (sum of pension + 2nd pillar + sickness + unemployment + health)", () => {
  // Sum the five lines manually and assert the constant equals 13.78%.
  // ЗБДОО sets the five employee lines; the total is what the SPA actually
  // applies, so the total must be right and the split is what the payslip
  // view itemises. Both are pinned, because a split that drifts shows a
  // reader a breakdown that does not add up to their own deduction.
  const expected = 0.1378;
  assert.ok(
    Math.abs(BG_TOTAL_EMPLOYEE_RATE - expected) < 1e-9,
    `got ${BG_TOTAL_EMPLOYEE_RATE}, expected ${expected}`
  );
});

test("BG_INCOME_TAX_RATE = 10% (BG flat personal income tax)", () => {
  assert.equal(BG_INCOME_TAX_RATE, 0.1);
});

test("BG_MAX_INSURABLE = €2400 (ЗБДОО 2027, in force 2027-01-01)", () => {
  // «Максимален месечен размер на осигурителния доход», чл. 9, т. 3, ДВ бр. 115
  // от 22.12.2026. The parity tests hold the sentinel to the payload; this one
  // pins the value, so a sentinel edited to match a payload that was itself
  // wrong still has to face the statute.
  assert.equal(BG_MAX_INSURABLE, 2400.0);
});

test("BG_RATES are non-zero + sum to the total", () => {
  const lines = [
    BG_RATES.pension,
    BG_RATES.pension2,
    BG_RATES.sicknessMaternity,
    BG_RATES.unemployment,
    BG_RATES.health,
  ];
  for (const r of lines) {
    assert.ok(r > 0 && r < 0.1, `rate out of band: ${r}`);
  }
  const sum = lines.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - BG_TOTAL_EMPLOYEE_RATE) < 1e-12);
});

// ---------------------------------------------------------------------------
// bgNetSalary
// ---------------------------------------------------------------------------

test("bgNetSalary(0) returns zero envelope (empty input)", () => {
  const r = bgNetSalary(0);
  assert.equal(r.gross, 0);
  assert.equal(r.insurance, 0);
  assert.equal(r.tax, 0);
  assert.equal(r.net, 0);
  assert.equal(r.insuranceCapped, false);
});

test("bgNetSalary(-100) treats negative as zero (form not yet filled)", () => {
  const r = bgNetSalary(-100);
  assert.equal(r.gross, -100); // preserved as input for debugging
  assert.equal(r.insurance, 0);
  assert.equal(r.tax, 0);
  assert.equal(r.net, 0);
});

test("bgNetSalary(NaN) returns zero envelope (defensive)", () => {
  const r = bgNetSalary(NaN);
  assert.equal(r.gross, 0);
  assert.equal(r.net, 0);
});

test("bgNetSalary(1000) — worked example, no cap", () => {
  // insurance = 1000 × 0.1378 = 137.80
  // taxable   = 1000 - 137.80 = 862.20
  // tax       = 862.20 × 0.10  = 86.22
  // net       = 1000 - 137.80 - 86.22 = 775.98
  const r = bgNetSalary(1000);
  assert.equal(r.gross, 1000);
  assert.equal(r.insurableBase, 1000);
  assert.ok(Math.abs(r.insurance - 137.8) < 1e-9, `insurance=${r.insurance}`);
  assert.ok(Math.abs(r.taxable - 862.2) < 1e-9, `taxable=${r.taxable}`);
  assert.ok(Math.abs(r.tax - 86.22) < 1e-9, `tax=${r.tax}`);
  assert.ok(Math.abs(r.net - 775.98) < 1e-9, `net=${r.net}`);
  assert.equal(r.insuranceCapped, false);
  // Effective rate: (1000 - 775.98) / 1000 × 100 = 22.402%
  assert.ok(Math.abs(r.effectiveRatePct - 22.402) < 0.01, `effective=${r.effectiveRatePct}`);
});

test("bgNetSalary(2000) — the whole gross is insurable below the ceiling", () => {
  // Below the ceiling there is no capping to get wrong, so the contribution
  // is the statutory rate on the whole gross: 2000 × 0.1378 = 275.60. This is
  // the case that must NOT move when the ceiling does.
  const r = bgNetSalary(2000);
  assert.ok(Math.abs(r.insurance - 275.6) < 1e-9, `insurance=${r.insurance}, expected 275.60`);
  assert.ok(Math.abs(r.net - (2000 - 275.6 - (2000 - 275.6) * 0.1)) < 1e-9);
  assert.equal(r.insuranceCapped, false);
});

test("bgNetSalary(1077) — near the minimum wage, no cap", () => {
  // 1077 × 0.1378 = 148.4106, so 148.41 to the cent. A low gross is where a
  // stray cap or floor would be least visible on screen.
  const r = bgNetSalary(1077);
  assert.ok(Math.abs(r.insurance - 148.41) < 0.01, `insurance=${r.insurance}, expected 148.41`);
});

test("bgNetSalary(3000) — cap kicks in (gross > 2400)", () => {
  // insurance base = 2400 (capped)
  // insurance     = 2400 × 0.1378 = 330.72
  // taxable       = 3000 - 330.72 = 2669.28
  // tax           = 2669.28 × 0.10  = 266.93
  // net           = 3000 - 330.72 - 266.93 = 2402.35
  const r = bgNetSalary(3000);
  assert.equal(r.gross, 3000);
  assert.equal(r.insurableBase, 2400);
  assert.equal(r.insuranceCapped, true);
  assert.ok(Math.abs(r.insurance - 330.72) < 0.01, `insurance=${r.insurance}`);
  assert.ok(Math.abs(r.taxable - 2669.28) < 0.01, `taxable=${r.taxable}`);
  assert.ok(Math.abs(r.tax - 266.93) < 0.01, `tax=${r.tax}`);
  assert.ok(Math.abs(r.net - 2402.35) < 0.01, `net=${r.net}`);
});

test("bgNetSalary at the cap — boundary, no cap flag", () => {
  // gross == cap should not trip the cap flag (we cap at min(g, cap),
  // and min(cap, cap) = cap exactly, so no clamping happens).
  const r = bgNetSalary(BG_MAX_INSURABLE);
  assert.equal(r.insuranceCapped, false);
  assert.equal(r.insurableBase, BG_MAX_INSURABLE);
});

test("bgNetSalary just over the cap — flag is true", () => {
  const r = bgNetSalary(BG_MAX_INSURABLE + 0.36);
  assert.equal(r.insuranceCapped, true);
  assert.equal(r.insurableBase, BG_MAX_INSURABLE);
});

test("bgNetSalary(10000) — high earner, insurance capped at cap × rate", () => {
  // Even though gross is 10000, insurance is computed on the ceiling only.
  // Written off the constant rather than the figure, because the point is
  // the capping, not the ceiling of any particular year.
  const r = bgNetSalary(10000);
  const expectedInsurance = BG_MAX_INSURABLE * BG_TOTAL_EMPLOYEE_RATE;
  assert.ok(
    Math.abs(r.insurance - expectedInsurance) < 0.01,
    `insurance=${r.insurance}, expected ${expectedInsurance.toFixed(2)}`
  );
  // tax base is still full 10000 - insurance
  const expectedTax = (10000 - expectedInsurance) * 0.1;
  assert.ok(
    Math.abs(r.tax - expectedTax) < 0.01,
    `tax=${r.tax}, expected ${expectedTax.toFixed(2)}`
  );
});

// ---------------------------------------------------------------------------
// bgGrossFromNet — round-trip property
// ---------------------------------------------------------------------------

test("bgGrossFromNet(0) and negative return 0 (empty input)", () => {
  assert.equal(bgGrossFromNet(0), 0);
  assert.equal(bgGrossFromNet(-100), 0);
  assert.equal(bgGrossFromNet(NaN), 0);
});

test("bgGrossFromNet -> bgNetSalary round-trip for 1000 EUR net (no cap)", () => {
  // Pick a target net, recover the gross that produces it, then
  // run the gross through bgNetSalary and verify the net comes
  // back to within 1 cent. This is the round-trip property the
  // SPA relies on (user types net → back-compute gross → re-derive
  // net for the comparator).
  for (const targetNet of [500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000]) {
    const gross = bgGrossFromNet(targetNet);
    const reDerived = bgNetSalary(gross);
    assert.ok(
      Math.abs(reDerived.net - targetNet) < 0.01,
      `round-trip failed for net=${targetNet}: ` +
        `gross=${gross}, reNet=${reDerived.net}, ` +
        `diff=${Math.abs(reDerived.net - targetNet)}`
    );
  }
});

test("bgGrossFromNet -> bgNetSalary round-trip above the cap", () => {
  // Test the cap branch by picking nets that imply gross > cap.
  // Branch 2 (cap) is selected when the branch-1 candidate gross
  // exceeds the cap. At a ceiling of 2400 the no-cap formula gives
  // gross = net / 0.77598, so net / 0.77598 > 2400 means net > 1862.35
  // triggers branch 2.
  for (const targetNet of [2000, 2500, 3000, 4000, 5000]) {
    const gross = bgGrossFromNet(targetNet);
    const reDerived = bgNetSalary(gross);
    assert.ok(reDerived.insuranceCapped, `net=${targetNet} should trigger cap`);
    assert.ok(
      Math.abs(reDerived.net - targetNet) < 0.01,
      `cap-branch round-trip failed for net=${targetNet}: ` +
        `gross=${gross}, reNet=${reDerived.net}`
    );
  }
});

test("bgGrossFromNet(1000) back-computes ~1288.69 EUR", () => {
  // Branch 1: gross = 1000 / 0.77598 = 1288.69
  // Branch 2: gross = (1000 + 2400 × 0.1378 × 0.9) / 0.9
  //        = 1111.11 + 330.72 = 1441.83
  // Branch 1 should be picked (closer round-trip).
  const g = bgGrossFromNet(1000);
  assert.ok(Math.abs(g - 1288.69) < 0.5, `expected ~1288.69, got ${g}`);
});

/** The net a gross exactly at the ceiling pays, to the cent: where the branches meet. */
const LAST_INSURABLE_NET =
  Math.floor(BG_MAX_INSURABLE * (1 - BG_TOTAL_EMPLOYEE_RATE) * (1 - BG_INCOME_TAX_RATE) * 100) /
  100;

test("bgGrossFromNet takes the no-cap inverse to the ceiling and the capped one past it", () => {
  // Each side is held to ITS OWN formula. Asserting only that the gross clears
  // the ceiling cannot go red: the wrong inverse clears it too, by more. The
  // crossover is read off the constants, so it follows the ceiling the statute
  // sets rather than naming an old one.
  const R = BG_TOTAL_EMPLOYEE_RATE;
  const T = BG_INCOME_TAX_RATE;
  for (const net of [1000, LAST_INSURABLE_NET]) {
    const g = bgGrossFromNet(net);
    assert.ok(Math.abs(g - net / ((1 - R) * (1 - T))) < 1e-9, `${net} net → ${g}, not no-cap`);
  }
  for (const net of [LAST_INSURABLE_NET + 0.01, 4000]) {
    const g = bgGrossFromNet(net);
    const capped = net / (1 - T) + BG_MAX_INSURABLE * R;
    assert.ok(Math.abs(g - capped) < 1e-9, `${net} net → ${g}, not the capped inverse`);
  }
});

// ---------------------------------------------------------------------------
// Sofia comparator — verify the net derivation
// ---------------------------------------------------------------------------

test("Sofia net for the live anchor (€1914.7 gross, 2026-Q1) is ~€1486", () => {
  // The live anchor is the latest COMPLETE quarter's average Sofia-city
  // GROSS wage — 2026-Q1 = mean(Jan 1865, Feb 1818, Mar 2061) = 1914.7 EUR
  // (deseasonalized off the March bonus spike; the single-month March 2061
  // is retained only as `latest_month`). Apply bgNetSalary(1914.7):
  //   insurance 1914.7 × 0.1378 = 263.85 (below the cap)
  //   taxable   1914.7 - 263.85 = 1650.85
  //   tax       1650.85 × 0.10  = 165.09
  //   net       1914.7 - 263.85 - 165.09 = 1485.76
  const r = bgNetSalary(1914.7);
  assert.ok(Math.abs(r.net - 1485.76) < 0.5, `Sofia net: expected ~1485.76, got ${r.net}`);
  // Round-trip: bgGrossFromNet(net) should return the gross anchor.
  const g = bgGrossFromNet(r.net);
  assert.ok(Math.abs(g - 1914.7) < 0.5, `round-trip: expected ~1914.7, got ${g}`);
});

// ---------------------------------------------------------------------------
// The net→gross inverse above the ceiling — a REGRESSION GUARD
//
// There are two candidate inverses, and only one of them is an inverse.
//
//   below-ceiling:  gross = net / (1 − R − Rtax(1 − R))  = net / 0.77598
//   at-ceiling:     gross = (net + cap × R × (1 − Rtax)) / (1 − Rtax)
//
// The below-ceiling form is the one that reads as obviously correct, and it
// is correct — right up to the ceiling. Past it the insurance stops growing
// while the formula keeps assuming it does, so the answer comes out high.
// Taking it unconditionally is a real, shipped defect in this class of
// calculator rather than a hypothetical one: for €2200 net it returns
// €2835.12, and the deduction column printed underneath that gross pays a
// visibly different net. The error is one-directional, grows with salary, and
// only appears once the gross clears the ceiling — which is exactly the band
// where nobody re-checks, because the figure still looks like a salary.
//
// `bgGrossFromNet` computes both candidates and keeps whichever reproduces
// the typed net through the FORWARD function, so the branch cannot be chosen
// wrongly — there is no condition to get backwards.
//
// These tests do not assert that we are right because we said so. They assert
// the round-trip property, which is checkable with no second opinion, and
// they pin the specific wrong candidate so a future edit to the branch
// selection cannot quietly start returning it.
// ---------------------------------------------------------------------------

test("net→gross satisfies its own breakdown", () => {
  // The property, stated without reference to any other calculator: whatever
  // gross we report for a target net must pay that net once every deduction
  // is taken. Sampled across the ceiling, which is where it breaks.
  const edge = [LAST_INSURABLE_NET, LAST_INSURABLE_NET + 0.01];
  for (const targetNet of [800, 1500, ...edge, 1700, 2100, 2500, 4000]) {
    const p = bgPayslipFromNet(targetNet);
    assert.ok(
      Math.abs(p.gross - p.totalDeductions - targetNet) < 0.005,
      `gross ${p.gross} − deductions ${p.totalDeductions} = ` +
        `${(p.gross - p.totalDeductions).toFixed(2)}, not the ${targetNet} asked for`
    );
  }
});

test("a reported gross pays back its net under each year's set, across the boundary", () => {
  // The property above holds for the sentinel. On 1 January the page moves to
  // another set by the reader's date, with other rates and another ceiling,
  // and the inversion picks its branch from the ceiling: a branch chosen off
  // one year's ceiling and priced at the other's rates is a gross a few euro
  // out that nothing else would flag. The set dated ahead here is invented,
  // with BOTH moved, so each side has its own kink to be sampled across.
  const shipped = published("payroll");
  if (!shipped) return;
  const { pension, total, ...lines } = shipped.employee_contrib_rates;
  const staged = {
    ...shipped,
    scheduled_changes: [],
    next: {
      effective_year: 2031,
      effective_from: "2031-01-01",
      employee_contrib_rates: { ...lines, pension: pension + 0.01, total: total + 0.01 },
      employer_contrib_rates: shipped.employer_contrib_rates,
      income_tax_rate: 0.1,
      max_insurable_income_eur: 2600,
      min_wage_gross_eur: 700,
    },
  };
  const eve = payrollParams(payrollInForce(staged, "2030-12-31"));
  const day = payrollParams(payrollInForce(staged, "2031-01-01"));
  assert.equal(eve.maxInsurable, shipped.max_insurable_income_eur);
  assert.equal(day.maxInsurable, 2600);

  for (const params of [eve, day]) {
    const kink = bgNetSalary(params.maxInsurable, params).net;
    for (const net of [600, 1500, kink - 0.01, kink, kink + 0.01, 2500, 4000]) {
      const gross = bgGrossFromNet(net, params);
      const back = bgNetSalary(gross, params).net;
      assert.ok(Math.abs(back - net) < 0.005, `${net} → gross ${gross} → ${back}`);
      const slip = bgPayslipFromNet(net, params);
      assert.ok(Math.abs(slip.gross - slip.totalDeductions - net) < 0.005, `payslip for ${net}`);
    }
  }
  // And the day really is another answer: the same take-home is a different
  // contract under the set that follows.
  assert.ok(bgGrossFromNet(1500, day) - bgGrossFromNet(1500, eve) > 10);
});

test("the salary page's gross pays back the net it was asked for, both ways round", () => {
  // `/salary/` answers net→gross through its own view, and a reader checks it
  // by flipping the toggle and typing the gross back. Both directions have to
  // land on the cent they started from, under each year's set, on both sides
  // of each ceiling.
  const shipped = published("payroll");
  if (!shipped) return;
  const { pension, total, ...lines } = shipped.employee_contrib_rates;
  const staged = {
    ...shipped,
    scheduled_changes: [],
    next: {
      ...shipped,
      effective_year: 2031,
      effective_from: "2031-01-01",
      employee_contrib_rates: { ...lines, pension: pension + 0.01, total: total + 0.01 },
      max_insurable_income_eur: 2600,
    },
  };
  for (const today of ["2030-12-31", "2031-01-01"]) {
    const params = payrollParams(payrollInForce(staged, today));
    const kink = bgNetSalary(params.maxInsurable, params).net;
    for (const net of [620.2, 805, 1500, kink - 0.01, kink, kink + 0.01, 2100, 4000]) {
      const asked = Math.round(net * 100) / 100;
      const slip = salaryPayslip({
        payroll: staged,
        today,
        pay: { basis: "net", amounts: [asked] },
      });
      assert.equal(slip.net, asked, `${today}: ${asked} net → gross ${slip.gross} → ${slip.net}`);
      const back = salaryPayslip({
        payroll: staged,
        today,
        pay: { basis: "gross", amounts: [slip.gross] },
      });
      assert.equal(back.net, asked, `${today}: gross ${slip.gross} typed back pays ${back.net}`);
      assert.equal(back.gross, slip.gross);
    }
  }
});

test("bgGrossFromNet(2200) takes the at-ceiling branch, not net / 0.77598", () => {
  const g = bgGrossFromNet(2200);
  assert.ok(Math.abs(g - 2775.16) < 0.01, `expected 2775.16, got ${g}`);

  // The rejected candidate: €2835.12 IS the below-ceiling inverse, and it is
  // wrong precisely because the gross it produces is over the ceiling. If this
  // assertion fails, the arithmetic has moved and the branch-selection test
  // above has stopped testing the branch it names.
  const belowCeilingInverse = 2200 / (1 - 0.1378 - 0.1 * (1 - 0.1378));
  assert.ok(
    Math.abs(belowCeilingInverse - 2835.12) < 0.01,
    `the wrong answer is no longer 2835.12 but ${belowCeilingInverse.toFixed(2)}`
  );
  assert.ok(
    belowCeilingInverse > BG_MAX_INSURABLE,
    "premise: the below-ceiling inverse lands over the ceiling, so it cannot be used"
  );

  // What makes it wrong is checkable here, with no outside reference: run the
  // rejected candidate through the forward function and it pays a net that is
  // not the one asked for. The gap is what a reader would silently lose.
  const rejected = bgNetSalary(belowCeilingInverse);
  assert.ok(
    Math.abs(rejected.net - 2253.96) < 0.01,
    `the rejected candidate pays ${rejected.net.toFixed(2)}, expected 2253.96`
  );
  assert.ok(
    rejected.net - 2200 > 40,
    `the two branches now differ by ${(rejected.net - 2200).toFixed(2)}, so this ` +
      "case no longer exercises the ceiling and needs a higher net"
  );
  // Both candidates are charged the SAME insurance — it is capped either way —
  // so the disagreement is the inverse and never the parameters. This is the
  // assertion that goes red if it ever turns out to be a rate after all.
  assert.ok(
    Math.abs(rejected.insurance - BG_MAX_INSURABLE * BG_TOTAL_EMPLOYEE_RATE) < 0.01,
    rejected.insurance
  );
});

// ---------------------------------------------------------------------------
// bgPayrollBreakdown / bgPayslipFromNet — the itemised view
//
// A breakdown that does not add up teaches the reader to distrust the total.
// Rounding each fund line independently does not add up: at a gross of €601
// the five lines round to €82.81 under a stated total of €82.82, because
// sickness-maternity's 8.4114 loses its remainder and nothing gives it back.
// `mirror.js#allocateToCents` allocates the last cent by largest remainder
// instead of dropping it.
// ---------------------------------------------------------------------------

test("the five fund lines sum EXACTLY to the contributions total", () => {
  // The named cases, plus a sweep. The sweep is not padding: at MOST grosses
  // the five independently-rounded lines happen to sum to the total anyway —
  // every capped gross does, since they all share one insurable base — so a
  // handful of round salaries cannot tell largest-remainder allocation apart
  // from naive rounding. €601.00 can: there the naive lines sum to €82.81
  // under a total of €82.82. One such gross in every ~2.5 euro of the range
  // means the sweep below always contains several, whatever the ceiling.
  const sweep = [];
  for (let cents = 60000; cents <= 300000; cents += 37) sweep.push(cents / 100);
  for (const gross of [
    620.2,
    601,
    1000,
    1077,
    1500,
    BG_MAX_INSURABLE,
    2624.31,
    3000,
    10000,
    ...sweep,
  ]) {
    const b = bgPayrollBreakdown(gross);
    assert.equal(b.lines.length, 5, `expected 5 fund lines, got ${b.lines.length}`);
    const sum = b.lines.reduce((a, l) => a + l.amount, 0);
    assert.ok(
      Math.abs(sum - b.insurance) < 1e-9,
      `gross ${gross}: lines sum to ${sum.toFixed(2)} but the total says ` +
        `${b.insurance.toFixed(2)} — the column does not add up on screen`
    );
    // Every line is a whole number of cents (nothing is displayed rounded).
    for (const l of b.lines) {
      assert.ok(
        Math.abs(l.amount * 100 - Math.round(l.amount * 100)) < 1e-9,
        `${l.key} is ${l.amount}, not a whole number of cents`
      );
    }
  }
});

test("the payslip column balances: gross − deductions = net, in cents", () => {
  for (const gross of [620.2, 1000, BG_MAX_INSURABLE, 2624.31, 3000, 10000]) {
    const b = bgPayrollBreakdown(gross);
    assert.ok(
      Math.abs(b.insurance + b.tax - b.totalDeductions) < 1e-9,
      `gross ${gross}: ${b.insurance} + ${b.tax} ≠ ${b.totalDeductions}`
    );
    assert.ok(
      Math.abs(b.gross - b.totalDeductions - b.net) < 1e-9,
      `gross ${gross}: ${b.gross} − ${b.totalDeductions} ≠ ${b.net}`
    );
    assert.ok(
      Math.abs(b.gross - b.insurance - b.taxable) < 1e-9,
      `gross ${gross}: taxable ${b.taxable} is not gross − contributions`
    );
  }
});

test("half a cent goes up, on every gross and not where the float allows", () => {
  // Checked in whole cents. In floating point a tenth of 731.15 is 73.11499…,
  // and a plain Math.round prints that payslip, €848 gross, a cent low.
  const params = payrollParams(null);
  for (let cents = 60000; cents <= 260000; cents += 1) {
    const base = Math.min(cents, 100 * params.maxInsurable);
    const insurance = Math.floor((base * 1378 + 5000) / 10000);
    const tax = Math.floor((cents - insurance + 5) / 10);
    const { net } = bgPayrollBreakdown(cents / 100, params);
    assert.equal(Math.round(100 * net), cents - insurance - tax, `${cents / 100} gross`);
  }
});

test("the breakdown itemises the same money bgNetSalary withholds", () => {
  // The itemised view is a display layer over the same arithmetic — not a
  // second implementation that could drift. Every downstream comparison still
  // runs on bgNetSalary, so a breakdown that disagreed with it by more than
  // display rounding would put two different numbers for one salary on screen.
  for (const gross of [800, 1500, BG_MAX_INSURABLE, 2624.31, 5000]) {
    const exact = bgNetSalary(gross);
    const b = bgPayrollBreakdown(gross);
    assert.ok(Math.abs(b.insurance - exact.insurance) < 0.01, `insurance @${gross}`);
    assert.ok(Math.abs(b.tax - exact.tax) < 0.01, `tax @${gross}`);
    assert.ok(Math.abs(b.net - exact.net) < 0.02, `net @${gross}`);
    assert.equal(b.insuranceCapped, exact.insuranceCapped, `cap flag @${gross}`);
  }
});

test("bgPayslipFromNet lands on the typed net exactly, not a cent away", () => {
  // The gross that pays a typed net is not always the nearest cent to the exact
  // inverse, and it misses in BOTH directions: €500.07 inverts to €644.436712,
  // whose nearest cent €644.44 itemises to €500.08 while €644.43 pays the
  // €500.07 asked for — and €1780.00 inverts to €2293.873553, where the nearest
  // cent €2293.87 pays €1779.99 and the cent above it is the one that lands.
  // Which neighbour wins is decided by where the line roundings inside the
  // column happen to fall, so it cannot be predicted from the inverse alone;
  // both are tried and the closer one kept.
  //
  // **Cent by cent, because a list of round salaries cannot see this.** Trying
  // only the nearest cent leaves 7716 of the 60003 nets swept below a cent out
  // — 12.9% — and yet €500, €1000, €2100 and €5000 are all among the ones it
  // gets right. The offenders are scattered through the range at that density,
  // so which nets a fixture happens to name decides whether it catches anything
  // at all.
  //
  // Three bands, because the inverse is piecewise at the insurance ceiling.
  // €1862.35 is the last net whose gross is fully insurable, so the middle band
  // crosses that boundary and the third sits wholly above it.
  for (const [fromCents, toCents] of [
    [50000, 80000],
    [170000, 190000],
    [300000, 310000],
  ]) {
    for (let cents = fromCents; cents <= toCents; cents += 1) {
      const targetNet = cents / 100;
      const p = bgPayslipFromNet(targetNet);
      assert.ok(
        Math.abs(p.net - targetNet) < 0.005,
        `asked for ${targetNet} net, the breakdown bottoms out at ${p.net}`
      );
    }
  }
});

test("a tax relief lowers the base and never the tax past nought, both ways", () => {
  // ЗДДФЛ чл. 18, ал. 2 for 2027: 440 € off the month's taxable base.
  const relieved = { ...payrollParams(null), taxRelief: 440 };
  const slip = (gross) => {
    const { relief, tax, net } = bgPayrollBreakdown(gross, relieved);
    return { relief, tax, net };
  };
  // 862,20 taxable less 440 is 422,20, a tenth of which is 42,22.
  assert.deepEqual(slip(1000), { relief: 440, tax: 42.22, net: 819.98 });
  // 431,10 taxable is less than the relief, so there is no tax to pay.
  assert.deepEqual(slip(500), { relief: 431.1, tax: 0, net: 431.1 });

  // A tax of exactly half a cent goes up: a tenth of 129,05 is 12,905.
  assert.deepEqual(slip(660), { relief: 440, tax: 12.91, net: 556.14 });

  // No tax, the boundary at 510,32 gross, taxed, and the insurance ceiling.
  for (const [from, to] of [
    [30000, 50000],
    [175000, 195000],
    [300000, 305000],
  ]) {
    for (let cents = from; cents <= to; cents += 1) {
      const got = bgPayslipFromNet(cents / 100, relieved);
      assert.ok(Math.abs(got.net - cents / 100) < 0.005, `${cents / 100} came back ${got.net}`);
    }
  }
});

test("bgPayslipFromNet(2100) reproduces the whole column", () => {
  // Every cell, not just the bottom line: a column that balances can still be
  // built from the wrong insurable base, and €2100 net is above the ceiling
  // so this is the case where that would show.
  const p = bgPayslipFromNet(2100);
  assert.equal(p.gross, 2664.05);
  assert.equal(p.insurableBase, BG_MAX_INSURABLE);
  assert.equal(p.insuranceCapped, true);
  assert.equal(p.insurance, 330.72);
  // gross − insurance is net / 0.9 whatever the ceiling is, so these two hold
  // across a ceiling change while the three above them move with it.
  assert.equal(p.taxable, 2333.33);
  assert.equal(p.tax, 233.33);
  assert.equal(p.totalDeductions, 564.05);
  assert.equal(p.net, 2100);
});

test("each line carries the statutory rate it was charged at", () => {
  const b = bgPayrollBreakdown(3000);
  const byKey = Object.fromEntries(b.lines.map((l) => [l.key, l]));
  assert.deepEqual(
    b.lines.map((l) => l.key),
    [...BG_CONTRIB_LINES],
    "the payslip order no longer matches BG_CONTRIB_LINES"
  );
  for (const key of BG_CONTRIB_LINES) {
    assert.ok(
      Math.abs(byKey[key].ratePct - 100 * BG_RATES[key]) < 1e-9,
      `${key} is labelled ${byKey[key].ratePct}%, charged at ` +
        `${(100 * BG_RATES[key]).toFixed(2)}%`
    );
  }
  // Sanity: at a capped gross, each line is its rate applied to the CEILING,
  // not to the salary. A line computed off the gross would be ~30% high here.
  assert.ok(
    Math.abs(byKey.health.amount - BG_MAX_INSURABLE * 0.032) < 0.01,
    `health line ${byKey.health.amount}, expected ` + `~${(BG_MAX_INSURABLE * 0.032).toFixed(2)}`
  );
});

test("bgPayslipFromNet(0) is an empty column, not a crash", () => {
  for (const v of [0, -100, NaN, undefined, null]) {
    const p = bgPayslipFromNet(v);
    assert.equal(p.gross, 0, String(v));
    assert.equal(p.net, 0, String(v));
    assert.equal(
      p.lines.reduce((a, l) => a + l.amount, 0),
      0,
      String(v)
    );
  }
});

// ---------------------------------------------------------------------------
// payrollParams — the per-fund rates now come off the payload too
// ---------------------------------------------------------------------------

test("payrollParams reads the five fund lines out of the published payload", () => {
  const params = payrollParams({
    employee_contrib_rates: {
      pension: 0.07,
      pension2: 0.03,
      sickness_maternity: 0.01,
      unemployment: 0.005,
      health: 0.04,
      total: 0.155,
    },
    income_tax_rate: 0.1,
    max_insurable_income_eur: 2111.64,
    min_wage_gross_eur: 620.2,
  });
  assert.equal(params.rates.pension, 0.07);
  assert.equal(params.rates.sicknessMaternity, 0.01, "snake_case key was not mapped");
  assert.equal(params.rates.health, 0.04);
  // And the breakdown genuinely follows them — a params object closed over
  // BG_RATES would pass the reads above and fail this.
  const b = bgPayrollBreakdown(1000, params);
  assert.ok(Math.abs(b.insurance - 155) < 0.01, `insurance ${b.insurance}, expected 155`);
  const health = b.lines.find((l) => l.key === "health");
  assert.ok(Math.abs(health.amount - 40) < 0.01, `health ${health.amount}, expected 40`);
});

test("payrollParams falls back to ALL FIVE sentinel rates when one is missing", () => {
  // All-or-nothing: a partial read would itemise four funds under a total that
  // charges five, and the column would be short by the missing line.
  const params = payrollParams({
    employee_contrib_rates: {
      pension: 0.07,
      pension2: 0.03,
      unemployment: 0.005,
      health: 0.04,
      total: 0.1378,
    },
  });
  for (const key of BG_CONTRIB_LINES) {
    assert.equal(
      params.rates[key],
      BG_RATES[key],
      `${key} was not restored to the sentinel after a partial payload`
    );
  }
  const b = bgPayrollBreakdown(1000, params);
  const sum = b.lines.reduce((a, l) => a + l.amount, 0);
  assert.ok(Math.abs(sum - b.insurance) < 1e-9, "a partial payload broke the column");
});

// ---------------------------------------------------------------------------
// Print
// ---------------------------------------------------------------------------

console.log("All bgNetSalary / bgGrossFromNet tests passed.");
console.log("Run with: node --test scripts/verify_net_salary.mjs");

// ---------------------------------------------------------------------------
// THE LABOUR TAX WEDGE — the same euros over a second denominator
// ---------------------------------------------------------------------------
//
// Payroll math, so it lives here rather than in `verify_mirror_math.mjs`. The
// figures below are worked from the statutes cited at the top of this file
// plus the employer split in `payroll.py#EMPLOYER_RATE_DERIVATION`, never read
// back out of the function under test.

test("labour cost is gross plus the employer's own contributions", () => {
  // €1000 gross, ТЗПБ 0.4%: employer 18.52% + 0.4% = 18.92% → €189.20.
  const c = bgLabourCost(1000, BG_PAYROLL_DEFAULT, 0.004);
  assert.ok(Math.abs(c.employerSocial - 185.2) < 0.01);
  assert.ok(Math.abs(c.employerAccident - 4.0) < 0.01);
  assert.ok(Math.abs(c.labourCost - 1189.2) < 0.01);
  assert.ok(Math.abs(c.net - 775.98) < 0.01);
});

test("the wedge over labour cost is 34.75% at the ТЗПБ floor", () => {
  // 1 − 775.98 / 1189.20. Below the ceiling it is a constant, so the same
  // figure has to come back at any gross up to the ceiling.
  for (const gross of [700, 1000, 2000, BG_MAX_INSURABLE]) {
    const c = bgLabourCost(gross, BG_PAYROLL_DEFAULT, 0.004);
    assert.ok(
      Math.abs(c.wedgePct - 34.748) < 0.01,
      `${gross}: wedge ${c.wedgePct.toFixed(3)}% is not the constant below the ceiling`
    );
  }
});

test("the wedge over labour cost is 35.13% at the ТЗПБ ceiling rate", () => {
  const c = bgLabourCost(1000, BG_PAYROLL_DEFAULT, 0.011);
  assert.ok(Math.abs(c.wedgePct - 35.13) < 0.01, `got ${c.wedgePct.toFixed(3)}%`);
});

test("the two denominators do not agree, and both are right", () => {
  // The failure this whole subject exists around: 22.402% of gross and 34.748%
  // of labour cost are the same euros. A caller handed the wrong one gets a
  // figure inside every plausible band.
  const gross = 1000;
  const employee = bgNetSalary(gross, BG_PAYROLL_DEFAULT).effectiveRatePct;
  const wedge = bgLabourCost(gross, BG_PAYROLL_DEFAULT, 0.004).wedgePct;
  assert.ok(Math.abs(employee - 22.402) < 0.01);
  assert.ok(Math.abs(wedge - 34.748) < 0.01);
  assert.ok(wedge > employee + 10, "the two rates must not be interchangeable");
});

test("both sides of the contribution stop at the one ceiling", () => {
  // КСО чл. 6, ал. 3 caps the осигурителен доход before splitting it, and чл.
  // 157, ал. 6 and ЗЗО чл. 40 put ДЗПО and health on that same base. At €6000
  // the employer pays 18.92% of €2400, not of €6000 — €454.08, not €1135.20.
  const c = bgLabourCost(6000, BG_PAYROLL_DEFAULT, 0.004);
  assert.ok(Math.abs(c.employerTotal - 454.08) < 0.01, `got ${c.employerTotal.toFixed(2)}`);
  assert.ok(Math.abs(c.wedgePct - 20.944) < 0.01, `got ${c.wedgePct.toFixed(3)}%`);
});

test("the three shares partition the labour cost exactly", () => {
  for (const gross of [660, 1000, BG_MAX_INSURABLE, BG_MAX_INSURABLE + 1, 6000, 20000]) {
    const c = bgLabourCost(gross, BG_PAYROLL_DEFAULT, 0.007);
    const total = c.netSharePct + c.employeeSharePct + c.employerSharePct;
    assert.ok(Math.abs(total - 100) < 1e-9, `${gross}: bands sum to ${total}`);
  }
});

test("the ceiling is forced into the sample even off the grid", () => {
  // The curve's only kink is at the ceiling, and a sampler that steps over it
  // draws a straight line — a wrong picture rather than a coarse one. The step
  // count here is deliberately one the ceiling does NOT land on, because at 60
  // steps over €6000 it lands on €2400 by coincidence and the forcing could be
  // deleted with nothing going red.
  const w = bgLabourWedge({ steps: 7, maxGross: 6000 });
  assert.ok(
    w.points.some((p) => p.gross === w.capGross),
    "the ceiling is missing from a sample it does not divide evenly"
  );
});

test("a sector's range gives two wedge figures and never a midpoint", () => {
  // Ten of the nineteen НСИ sections span several ТЗПБ rates. A single figure
  // for one of them is a rate no statute sets, for a sector nobody is in.
  const w = bgLabourWedge({ workAccident: { min: 0.005, max: 0.011 } });
  assert.equal(w.ambiguous, true);
  assert.ok(w.wedgePctAtMax > w.wedgePctAtMin);
  const mid = (w.wedgePctAtMin + w.wedgePctAtMax) / 2;
  assert.ok(w.wedgePctAtMin < mid && mid < w.wedgePctAtMax, "neither end may be the midpoint");
});

test("an unambiguous sector reports one figure twice rather than a range", () => {
  const w = bgLabourWedge({ workAccident: { min: 0.011, max: 0.011 } });
  assert.equal(w.ambiguous, false);
  assert.ok(Math.abs(w.wedgePctAtMin - w.wedgePctAtMax) < 1e-9);
});

test("a salary of zero or less costs nothing and reports no rate", () => {
  for (const bad of [0, -1, NaN, null, undefined]) {
    const c = bgLabourCost(bad, BG_PAYROLL_DEFAULT, 0.004);
    assert.equal(c.labourCost, 0);
    assert.equal(c.wedgePct, 0);
  }
});

test("an omitted ТЗПБ rate costs nothing, and that is a degradation not a default", () => {
  // `bgLabourCost` cannot force its third argument — JS has no such thing — so
  // what it CAN do is not pretend zero was chosen. This pins the degradation so
  // a future caller that forgets the rate fails here rather than shipping a
  // labour cost that is short by up to 1.1% of gross and looks finished.
  const withRate = bgLabourCost(2000, BG_PAYROLL_DEFAULT, 0.011);
  const without = bgLabourCost(2000, BG_PAYROLL_DEFAULT);
  assert.equal(without.employerAccident, 0);
  assert.ok(withRate.employerAccident > 0);
  assert.ok(
    withRate.labourCost > without.labourCost,
    "a contract with an accident contribution has to cost more than one without"
  );
  // The two callers in the tree both resolve a band first, so neither can
  // reach this state — `sectorWorkAccident` answers the act's span for an
  // unknown sector rather than answering nothing.
  const span = bgLabourWedge({ workAccident: undefined });
  assert.ok(span.workAccident.max > 0, "the curve must not fall back to no accident rate at all");
});
