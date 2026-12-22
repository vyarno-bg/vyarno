#!/usr/bin/env node
/**
 * The salary page: which payload state each of its figures is computed from.
 *
 * The arithmetic is `verify_net_salary.mjs`'s. This subject's wrong numbers are
 * all a right formula fed the wrong state: a payslip at the payload's rates on a
 * day the law has moved on, an employer's side costed on a second inversion a
 * cent away from the payslip above it, a reader's net compared with an average
 * gross.
 * Each is inside every plausible band, so each is held here.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  actsOf,
  salaryAverages,
  salaryCitations,
  salaryFlip,
  salaryPayslip,
  salaryPresets,
  salaryRates,
  salaryShown,
  salarySplit,
} from "../src/lib/view/salary.js";
import { payrollInForce } from "../src/lib/view/payroll.js";
import { regionOptions, regionQuarter } from "../src/lib/view/region.js";
import {
  bgGrossFromNet,
  bgLabourCost,
  bgNetSalary,
  bgPayrollBreakdown,
  payrollParams,
  wageGap,
} from "../src/lib/mirror.js";
import { published } from "./published-payload.mjs";

const PAYROLL = published("payroll");
const REGIONS = published("region_salary");
const SECTORS = published("sector_salary");

const r2 = (x) => Math.round(x * 100) / 100;
const gross = (amount) => ({ basis: "gross", amounts: [amount] });
const net = (amount) => ({ basis: "net", amounts: [amount] });

/** The published payload with a whole following set whose employee rate is higher. */
function withNext(payload, over = {}) {
  const bump = 0.01;
  const rates = { ...payload.employee_contrib_rates };
  rates.pension += bump;
  rates.total += bump;
  return {
    ...payload,
    next: {
      gazette_issue: 110,
      gazette_date: "2026-12-22",
      effective_year: 2027,
      effective_from: "2027-01-01",
      employee_contrib_rates: rates,
      employer_contrib_rates: { ...payload.employer_contrib_rates },
      work_accident: { ...payload.work_accident },
      income_tax_rate: payload.income_tax_rate,
      max_insurable_income_eur: 2400,
      max_insurable_income_bgn: 4694,
      min_wage_gross_eur: 660,
      min_wage_gross_bgn: 1290.85,
      ...over,
    },
  };
}

// ---------------------------------------------------------------------------
// The payslip and the employer's side
// ---------------------------------------------------------------------------

test("the payslip is the law on the reader's day, and the build's is the payload's", () => {
  if (!PAYROLL) return;
  const payload = withNext(PAYROLL);
  const build = salaryPayslip({ payroll: payload, today: "", pay: gross(1500) });
  const january = salaryPayslip({ payroll: payload, today: "2027-01-02", pay: gross(1500) });
  assert.equal(build.net, bgPayrollBreakdown(1500, payrollParams(payload)).net);
  assert.equal(january.net, bgPayrollBreakdown(1500, payrollParams(payload.next)).net);
  assert.ok(january.net < build.net, "a higher rate from 1 January has to reach the payslip on it");
  assert.equal(january.year, 2027);
});

test("one contract: a second amount does not reach the payslip", () => {
  if (!PAYROLL) return;
  const one = salaryPayslip({ payroll: PAYROLL, pay: gross(1500) });
  const two = salaryPayslip({ payroll: PAYROLL, pay: { basis: "gross", amounts: [1500, 900] } });
  assert.deepEqual(two, one);
  assert.equal(salaryPayslip({ payroll: PAYROLL, pay: gross(null) }), null);
  assert.equal(salaryPayslip({ payroll: PAYROLL, pay: gross(0) }), null);
});

test("the employer's side is costed on the payslip's own cent gross", () => {
  // €805 net inverts to €1037.3979; the payslip's gross is the cent that pays
  // €805 back, €1037.39, and 18.52% of the two rounds to different cents.
  if (!PAYROLL) return;
  const params = payrollParams(PAYROLL);
  const slip = salaryPayslip({ payroll: PAYROLL, pay: net(805) });
  assert.equal(slip.net, 805);
  assert.equal(slip.gross, 1037.39);
  assert.notEqual(
    r2(bgGrossFromNet(805, params) * params.totalEmployerRate),
    r2(1037.39 * params.totalEmployerRate)
  );
  assert.equal(slip.employer.social, r2(1037.39 * params.totalEmployerRate));
});

test("the labour cost is the sum of the cents above it, at both ends of ТЗПБ", () => {
  // At €1000.08 the full-precision labour cost rounds a cent away from gross +
  // contributions + ТЗПБ as printed, which is the column a reader adds up.
  if (!PAYROLL) return;
  const params = payrollParams(PAYROLL);
  for (const amount of [1000.08, 1000.24, 1500, 2300, 4000]) {
    const { employer, gross: g } = salaryPayslip({ payroll: PAYROLL, pay: gross(amount) });
    assert.equal(employer.labourCostLow, r2(g + employer.social + employer.accidentLow));
    assert.equal(employer.labourCostHigh, r2(g + employer.social + employer.accidentHigh));
    assert.equal(
      employer.accidentLow,
      r2(bgLabourCost(g, params, params.workAccident.min).employerAccident)
    );
  }
  const odd = salaryPayslip({ payroll: PAYROLL, pay: gross(1000.08) }).employer;
  assert.notEqual(
    odd.labourCostLow,
    r2(bgLabourCost(1000.08, params, params.workAccident.min).labourCost)
  );
});

test("flipping the basis puts the payslip's own counterpart in the box", () => {
  // €805 net is a €1037.39 contract on the payslip; the rounded inverse is
  // €1037.40, and the box showing that would be a figure the page never printed.
  if (!PAYROLL) return;
  const toGross = salaryFlip({ payroll: PAYROLL, pay: net(805) });
  assert.deepEqual(toGross, { basis: "gross", amounts: [1037.39] });
  assert.deepEqual(salaryFlip({ payroll: PAYROLL, pay: toGross }), {
    basis: "net",
    amounts: [805],
  });
  assert.deepEqual(salaryFlip({ payroll: PAYROLL, pay: gross(null) }), {
    basis: "net",
    amounts: [null],
  });
});

test("the share that reaches the worker runs the other way to ТЗПБ", () => {
  if (!PAYROLL) return;
  const params = payrollParams(PAYROLL);
  const { employer, gross: g } = salaryPayslip({ payroll: PAYROLL, pay: gross(1500) });
  const cheap = bgLabourCost(g, params, params.workAccident.min);
  const dear = bgLabourCost(g, params, params.workAccident.max);
  assert.ok(Math.abs(employer.netShareHighPct - cheap.netSharePct) < 1e-9);
  assert.ok(Math.abs(employer.netShareLowPct - dear.netSharePct) < 1e-9);
  assert.ok(employer.netShareLowPct < employer.netShareHighPct);
});

// ---------------------------------------------------------------------------
// Which act each rate is printed in
// ---------------------------------------------------------------------------

test("a figure's own citation wins over the set's, and moves with the decree", () => {
  if (!PAYROLL) return;
  const before = salaryCitations(payrollInForce(PAYROLL, "2026-12-20"));
  assert.equal(before.ceiling.provision, PAYROLL.max_insurable_income_source.provision);
  assert.equal(before.minWage.issue, PAYROLL.min_wage_gross_source.gazette_issue);
  assert.notEqual(before.minWage.issue, before.set.issue, "ЗБДОО does not print the minimum wage");
  const row = PAYROLL.scheduled_changes.find((r) => r.field === "min_wage_gross");
  if (!row) return;
  const after = salaryCitations(payrollInForce(PAYROLL, row.effective_from));
  assert.equal(
    after.minWage.issue,
    row.gazette_issue,
    "the decree prints the new minimum, not the set"
  );
  assert.equal(after.minWage.url, row.source_url);
  assert.equal(after.set.issue, PAYROLL.gazette_issue);
});

test("half a citation is none", () => {
  const out = salaryCitations({
    gazette_issue: 68,
    gazette_date: "",
    work_accident: { appendix: "x" },
  });
  assert.equal(out.set, null);
  assert.equal(out.ceiling, null);
  assert.equal(out.workAccident, null);
});

test("the rates served before a pay is typed are the payload's at build", () => {
  if (!PAYROLL) return;
  const payload = withNext(PAYROLL);
  assert.equal(
    salaryRates({ payroll: payload }).employeeTotalPct,
    100 * PAYROLL.employee_contrib_rates.total
  );
  assert.equal(
    salaryRates({ payroll: payload, today: "2027-01-01" }).employeeTotalPct,
    100 * payload.next.employee_contrib_rates.total
  );
});

// ---------------------------------------------------------------------------
// The first screen: the buttons that fill the box, and the bar under it
// ---------------------------------------------------------------------------

test("each preset is a published figure: the law's on the reader's day, НСИ's as printed", () => {
  if (!PAYROLL || !SECTORS) return;
  const total = SECTORS.sectors.find((x) => x.en_name === "Total");
  const at = (payroll, today, sectorSalary = SECTORS) =>
    Object.fromEntries(salaryPresets({ payroll, sectorSalary, today }).map((p) => [p.key, p]));

  const build = at(PAYROLL, "");
  assert.equal(build.minWage.gross, PAYROLL.min_wage_gross_eur);
  assert.equal(build.average.gross, total.value_eur);
  assert.equal(build.average.refPeriod, SECTORS.ref_period);
  // What each leaves, printed on its button: the payslip's own net of it.
  const params = payrollParams(PAYROLL);
  assert.equal(build.minWage.net, bgPayrollBreakdown(build.minWage.gross, params).net);
  assert.equal(build.average.net, bgPayrollBreakdown(build.average.gross, params).net);

  // A decree dated ahead moves the button on its day, with its own act.
  const row = (PAYROLL.scheduled_changes ?? []).find((r) => r.field === "min_wage_gross");
  if (row) {
    const after = at(PAYROLL, row.effective_from);
    assert.equal(after.minWage.gross, row.value_eur);
    const law = payrollParams(payrollInForce(PAYROLL, row.effective_from));
    assert.equal(after.minWage.net, bgPayrollBreakdown(row.value_eur, law).net);
    assert.equal(after.minWage.cite.issue, row.gazette_issue);
  }

  // A figure the payload lacks is no button, never the offline fallback.
  const bare = { ...PAYROLL, min_wage_gross_eur: undefined, scheduled_changes: [] };
  assert.equal(at(bare, "").minWage, undefined, "a minimum wage no payload carried was offered");
  assert.equal(at(PAYROLL, "", null).average, undefined);
});

test("an empty box works out НСИ's average and says so, and an amount puts it away", () => {
  if (!PAYROLL || !SECTORS) return;
  const at = (pay, sectorSalary = SECTORS) => salaryShown({ payroll: PAYROLL, sectorSalary, pay });
  const total = SECTORS.sectors.find((x) => x.en_name === "Total");

  // Under either basis: the example is a gross whichever side the box asks for.
  for (const empty of [gross(null), net(null), gross(0)]) {
    const { slip, example } = at(empty);
    assert.equal(example.gross, total.value_eur);
    assert.equal(example.refPeriod, SECTORS.ref_period);
    assert.equal(slip.basis, "gross");
    assert.equal(slip.net, bgPayrollBreakdown(total.value_eur, payrollParams(PAYROLL)).net);
  }
  for (const typed of [gross(1500), net(805), gross(total.value_eur)]) {
    const { slip, example } = at(typed);
    assert.equal(example, null, "the reader's own pay was labelled an example");
    assert.deepEqual(slip, salaryPayslip({ payroll: PAYROLL, pay: typed }));
  }
  // No published average, no example: the figure left to show would be ours.
  assert.deepEqual(at(gross(null), null), { slip: null, example: null });
});

test("a source line names an act once, by the address that opens the act itself", () => {
  if (!PAYROLL) return;
  const { set, ceiling, workAccident } = salaryCitations(PAYROLL);
  assert.deepEqual(actsOf([ceiling, set]), [ceiling]);
  assert.deepEqual(actsOf([set, workAccident]), [workAccident]);
  const decree = { ...set, issue: set.issue + 1 };
  assert.deepEqual(actsOf([decree, set, null]), [decree, set]);
});

test("the bar's four parts are the payslip's cents and add up to the cost of the job", () => {
  if (!PAYROLL) return;
  for (const pay of [gross(620), gross(1500), gross(2300), gross(4321.09), net(805)]) {
    const slip = salaryPayslip({ payroll: PAYROLL, pay });
    const month = salarySplit(slip);
    const part = Object.fromEntries(month.parts.map((p) => [p.key, p.amount]));
    const label = `${pay.basis} ${pay.amounts[0]}`;
    assert.equal(
      r2(part.net + part.tax + part.employee),
      slip.gross,
      `${label}: the worker's side`
    );
    assert.equal(part.employer, r2(slip.employer.social + slip.employer.accidentLow), label);
    assert.equal(r2(part.net + part.tax + part.employee + part.employer), month.labourCost, label);
    assert.equal(month.labourCost, slip.employer.labourCostLow, `${label}: not ТЗПБ's cheap end`);
    // In the order the money leaves, which is the order the key says it in.
    assert.deepEqual(
      month.parts.map((p) => p.key),
      ["net", "employee", "tax", "employer"]
    );
    assert.equal(month.employerHigh, r2(slip.employer.social + slip.employer.accidentHigh), label);
    assert.deepEqual(
      month.netOf100,
      [slip.employer.netShareLowPct, slip.employer.netShareHighPct].map(Math.round),
      label
    );
    // Whole tenths that make a whole bar.
    const tenths = month.parts.reduce((a, p) => a + Math.round(p.sharePct * 10), 0);
    assert.equal(tenths, 1000, `${label}: the shares add up to ${tenths / 10}%`);

    const year = salarySplit(slip, 12);
    for (const [i, p] of year.parts.entries()) {
      assert.equal(p.amount, r2(month.parts[i].amount * 12), `${label}: a year of ${p.key}`);
      assert.equal(p.sharePct, month.parts[i].sharePct);
    }
    assert.equal(year.net, r2(slip.net * 12));
    assert.equal(year.gross, r2(slip.gross * 12));
    assert.equal(r2(year.parts.reduce((a, p) => a + p.amount, 0)), year.labourCost, label);
  }
  assert.equal(salarySplit(null), null);
});

// ---------------------------------------------------------------------------
// The published averages
// ---------------------------------------------------------------------------

test("every area's gross is НСИ's cell and its net is ours under the law in force", () => {
  if (!PAYROLL || !REGIONS || !SECTORS) return;
  const out = salaryAverages({
    regionSalary: REGIONS,
    sectorSalary: SECTORS,
    payroll: PAYROLL,
    lang: "bg",
  });
  const params = payrollParams(PAYROLL);
  assert.equal(out.regions.rows.length, REGIONS.regions.length);
  for (const r of out.regions.rows) {
    assert.equal(r.gross, regionQuarter(REGIONS, r.code).value);
    assert.equal(r.net, bgNetSalary(r.gross, params).net);
    assert.equal(r.gap, null, "no comparison before a pay is typed");
  }
  assert.equal(out.sectors.rows.length, SECTORS.sectors.length);
  assert.equal(out.regions.refPeriod, REGIONS.ref_period);
  assert.equal(out.sectors.sourceUrlBg, SECTORS.source_url_bg);
});

test("the reader is compared net against net, whichever figure they typed", () => {
  if (!PAYROLL || !REGIONS || !SECTORS) return;
  const params = payrollParams(PAYROLL);
  const typed = salaryAverages({
    regionSalary: REGIONS,
    sectorSalary: SECTORS,
    payroll: PAYROLL,
    pay: gross(1500),
    lang: "bg",
  });
  const asNet = salaryAverages({
    regionSalary: REGIONS,
    sectorSalary: SECTORS,
    payroll: PAYROLL,
    pay: net(bgNetSalary(1500, params).net),
    lang: "bg",
  });
  const own = bgNetSalary(1500, params).net;
  for (const [i, r] of typed.regions.rows.entries()) {
    assert.deepEqual(r.gap, wageGap(own, r.net));
    assert.deepEqual(asNet.regions.rows[i].gap, r.gap);
  }
  const total = typed.sectors.rows[0];
  assert.deepEqual(total.gap, wageGap(own, total.net));
});

test("областите are alphabetical in the reader's language, the activities in НСИ's order", () => {
  if (!PAYROLL || !REGIONS || !SECTORS) return;
  for (const lang of ["bg", "en"]) {
    const out = salaryAverages({
      regionSalary: REGIONS,
      sectorSalary: SECTORS,
      payroll: PAYROLL,
      lang,
    });
    assert.deepEqual(
      out.regions.rows.map((r) => r.code),
      regionOptions(REGIONS, null, lang).map((o) => o.code)
    );
  }
  const out = salaryAverages({
    regionSalary: REGIONS,
    sectorSalary: SECTORS,
    payroll: PAYROLL,
    lang: "bg",
  });
  const total = SECTORS.sectors.find((s) => s.en_name === "Total");
  const rest = SECTORS.sectors.filter((s) => s !== total);
  assert.equal(out.sectors.rows[0].key, "Total");
  assert.equal(out.sectors.rows[0].total, true);
  assert.deepEqual(
    out.sectors.rows.slice(1).map((r) => r.key),
    rest.map((s) => s.en_name),
    "a tie in the page's own sort keeps НСИ's order"
  );
});
