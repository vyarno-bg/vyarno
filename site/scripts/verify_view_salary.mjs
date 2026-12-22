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
  payRules,
  payrollWithRelief,
  rulesChange,
  salaryAverages,
  salaryCitations,
  salaryFlip,
  salaryPayslip,
  salaryPresets,
  salaryRates,
  salaryShown,
  salarySources,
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

/** The set in force alone. Where a second one matters, `withNext` stages it. */
const PAYROLL = (() => {
  const { next: _next, ...one } = published("payroll") ?? {};
  return one.effective_year ? one : null;
})();
const REGIONS = published("region_salary");
const SECTORS = published("sector_salary");
const RELIEF = published("payroll_tax_rules")?.disability_relief;

const r2 = (x) => Math.round(x * 100) / 100;
const gross = (amount) => ({ basis: "gross", amounts: [amount] });
const net = (amount) => ({ basis: "net", amounts: [amount] });

/** The set in force, read a month early, and a following one whose employee rate is higher. */
function withNext(payload, over = {}) {
  const bump = 0.01;
  const rates = { ...payload.employee_contrib_rates };
  rates.pension += bump;
  rates.total += bump;
  return {
    ...payload,
    as_of: "2026-12-01",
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

test("the payslip is the set shown on the reader's day, and at build on the payload's", () => {
  if (!PAYROLL) return;
  const payload = withNext(PAYROLL);
  const build = salaryPayslip({ payroll: payload, today: "", pay: gross(1500) });
  const january = salaryPayslip({ payroll: payload, today: "2027-01-02", pay: gross(1500) });
  assert.equal(build.net, bgPayrollBreakdown(1500, payrollParams(payload)).net);
  assert.equal(january.net, bgPayrollBreakdown(1500, payrollParams(payload.next)).net);
  assert.ok(january.net < build.net, "a higher rate from 1 January has to reach the payslip on it");
  assert.equal(january.year, 2027);
  // Two weeks ahead it is January's payslip a reader is asking about, and the
  // page a build serves in that time opens on it too.
  const at = (over, today) =>
    salaryPayslip({ payroll: { ...payload, ...over }, today, pay: gross(1500) }).year;
  assert.equal(at({}, "2026-12-18"), 2027);
  assert.equal(at({}, "2026-12-17"), 2026);
  assert.equal(at({ as_of: "2026-12-22" }, ""), 2027);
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

test("each figure is cited to the act that prints it, and moves with the decree", () => {
  if (!PAYROLL) return;
  const before = salaryCitations(payrollInForce(PAYROLL, "2026-12-20"));
  for (const [figure, field] of [
    ["ceiling", "max_insurable_income_source"],
    ["minWage", "min_wage_gross_source"],
    ["incomeTax", "income_tax_rate_source"],
  ]) {
    assert.equal(before[figure].provision, PAYROLL[field].provision, figure);
    assert.equal(before[figure].issue, PAYROLL[field].gazette_issue, figure);
    assert.equal(before[figure].url, PAYROLL[field].source_url, figure);
  }
  // The entry's own issue is ЗБДОО's, which prints the ceiling and neither of
  // the other two. Without its act a figure is cited to nothing, never to that.
  const bare = salaryCitations({
    ...PAYROLL,
    max_insurable_income_source: undefined,
    min_wage_gross_source: undefined,
    income_tax_rate_source: undefined,
  });
  assert.equal(bare.ceiling.issue, PAYROLL.gazette_issue);
  assert.equal(bare.incomeTax, null, "the tax is cited to an act that does not set it");
  assert.equal(bare.minWage, null, "the minimum wage is cited to an act that does not set it");

  const row = PAYROLL.scheduled_changes.find((r) => r.field === "min_wage_gross");
  if (!row) return;
  const after = salaryCitations(payrollInForce(PAYROLL, row.effective_from));
  assert.equal(after.minWage.issue, row.gazette_issue);
  assert.equal(after.minWage.url, row.source_url);
  assert.equal(after.incomeTax.issue, PAYROLL.income_tax_rate_source.gazette_issue);
});

test("a contribution is cited to its article only at the rate the article sets", () => {
  if (!PAYROLL) return;
  const acts = (payload) => {
    const { social, health } = salaryCitations(payload);
    return { social: social.map((a) => a.act), health: health.map((a) => a.act) };
  };
  const now = { social: ["kso6", "kso157"], health: ["zzo40", "nzok2"] };
  const in2026 = { ...PAYROLL, effective_year: 2026 };
  assert.deepEqual(acts(in2026), now);
  const [, nzok] = salaryCitations(in2026).health;
  assert.match(nzok.url, /^https:\/\/dv\.parliament\.bg\/.*idMat=244981$/);
  assert.equal(nzok.year, 2026);

  // Either side of a line moving takes that line's acts with it and no other's.
  for (const [line, left] of [
    ["pension", { ...now, social: ["kso157"] }],
    ["sickness_maternity", { ...now, social: ["kso157"] }],
    ["unemployment", { ...now, social: ["kso157"] }],
    ["pension2", { ...now, social: ["kso6"] }],
    ["health", { ...now, health: [] }],
  ]) {
    for (const side of ["employee_contrib_rates", "employer_contrib_rates"]) {
      const moved = { ...PAYROLL[side], [line]: PAYROLL[side][line] + 0.001 };
      assert.deepEqual(acts({ ...in2026, [side]: moved }), left, `${side}.${line}`);
    }
  }
  // ЗБНЗОК sets one year's rate and each has its own address; a year nobody has
  // read one for keeps ЗЗО's split, which stands until somebody changes it.
  const in2027 = { ...PAYROLL, effective_year: 2027 };
  assert.deepEqual(acts(in2027), now);
  assert.match(salaryCitations(in2027).health[1].url, /idMat=248406$/);
  assert.deepEqual(acts({ ...PAYROLL, effective_year: 2028 }), { ...now, health: ["zzo40"] });
  assert.deepEqual(acts(null), { social: [], health: [] }, "no payload was read, so no act was");
});

test("a source line says which figure each act is for, and drops one that has none", () => {
  if (!PAYROLL) return;
  const cites = salaryCitations(PAYROLL);
  const { payslip, employer } = salarySources(cites);
  assert.deepEqual(
    payslip.map((e) => e.of),
    ["social", "health", "ceiling", "tax"]
  );
  assert.deepEqual(payslip.at(-1).acts, [cites.incomeTax]);
  assert.deepEqual(payslip.at(-2).acts, [cites.ceiling]);
  assert.deepEqual(
    employer.map((e) => e.of),
    ["social", "health", "accident"]
  );
  assert.deepEqual(employer.at(-1).acts, [cites.workAccident]);
  assert.deepEqual(salarySources(salaryCitations(null)), { payslip: [], employer: [] });
});

test("half a citation is none", () => {
  const out = salaryCitations({
    gazette_issue: 68,
    gazette_date: "",
    work_accident: { appendix: "x" },
  });
  assert.equal(out.ceiling, null);
  assert.equal(out.workAccident, null);
});

// ---------------------------------------------------------------------------
// The weeks two sets are printed: the switch, and what changes
// ---------------------------------------------------------------------------

/** The two sets as the acts of December 2026 print them, whatever has shipped since. */
const twoSets = (over = {}) => {
  const rates = PAYROLL.employee_contrib_rates;
  return {
    ...withNext(PAYROLL, { employee_contrib_rates: rates, ...over }),
    effective_year: 2026,
    effective_from: "2026-08-01",
    max_insurable_income_eur: 2300,
    min_wage_gross_eur: 620.2,
    scheduled_changes: [],
  };
};

test("while two sets are printed the reader can have either, and not after", () => {
  if (!PAYROLL) return;
  const payroll = twoSets();
  const today = "2026-12-22";
  const next = payRules({ payroll, today });
  assert.deepEqual(next.rules, {
    from: "2027-01-01",
    until: "2026-12-31",
    years: { next: 2027, now: 2026 },
    old: false,
  });
  // Every figure on the page is computed from the payload the choice hands it.
  const old = payRules({ payroll, today, old: true });
  assert.equal(old.rules.old, true);
  for (const [law, year, ceiling, floor] of [
    [next.payroll, 2027, 2400, 660],
    [old.payroll, 2026, 2300, 620.2],
  ]) {
    const rates = salaryRates({ payroll: law, today });
    assert.deepEqual([rates.year, rates.maxInsurable, rates.minWage], [year, ceiling, floor]);
    assert.equal(salaryPayslip({ payroll: law, today, pay: gross(3000) }).year, year);
    assert.equal(salaryPresets({ payroll: law, sectorSalary: null, today })[0].gross, floor);
    const { year: table } = salaryAverages({ payroll: law, today, lang: "bg" });
    assert.equal(table, year);
  }
  // From the day itself there is one set, and a choice left over changes nothing.
  for (const day of ["2027-01-01", "2027-01-02"]) {
    const law = payRules({ payroll, today: day, old: true });
    assert.equal(law.rules, null, `${day}: the switch outlived the old rules`);
    assert.equal(salaryRates({ payroll: law.payroll, today: day }).year, 2027);
  }
  assert.equal(payRules({ payroll, today: "2026-12-17" }).rules, null);
  assert.equal(payRules({ payroll: PAYROLL, today }).rules, null, "a switch with one set to show");
  assert.equal(payRules({ payroll: null, today }).payroll, null);
});

test("what changes is the same contract's take-home under both sets, with its reason", () => {
  if (!PAYROLL) return;
  const today = "2026-12-22";
  const change = (amount, payroll = twoSets(), day = today) => {
    const found = rulesChange({ payroll, today: day, gross: amount });
    return found && [found.kind, found.diff];
  };
  // 100 € more under the ceiling: 13.78% of it, less the 10% tax it no longer pays.
  assert.deepEqual(change(3000), ["cap", 12.4]);
  assert.deepEqual(change(1438), ["same", 0]);
  assert.deepEqual(change(2300), ["same", 0]);
  assert.equal(change(2350)[0], "cap");
  // A full-time pay between the two minimum wages has to rise to the new one.
  const [was, will] = [620.2, 660].map((g) => bgPayrollBreakdown(g, payrollParams(PAYROLL)).net);
  for (const amount of [620.2, 650, 660]) {
    assert.deepEqual(change(amount), ["minWage", r2(will - was)], `${amount}`);
  }
  const min = rulesChange({ payroll: twoSets(), today, gross: 620.2 });
  assert.equal(min.gross, 660);
  assert.equal(change(620.19)[0], "same", "a part-time pay was told it is the minimum wage");
  assert.equal(change(660.01)[0], "same");

  // A rate that moves is not the ceiling's doing, whichever way it goes.
  const dearer = withNext(PAYROLL).next.employee_contrib_rates;
  assert.equal(change(3000, twoSets({ employee_contrib_rates: dearer }))[0], "less");
  assert.equal(change(1500, twoSets({ income_tax_rate: 0.08 }))[0], "more");

  assert.equal(change(3000, twoSets(), "2027-01-01"), null);
  assert.equal(change(null), null);
});

test("a relief for lost working capacity is each set's own year's, and only when asked for", () => {
  if (!PAYROLL || !RELIEF) return;
  const today = "2026-12-22";
  const own = payrollWithRelief({ payroll: twoSets(), relief: RELIEF, on: true });
  const off = payrollWithRelief({ payroll: twoSets(), relief: RELIEF, on: false });
  const slip = (payroll, old) =>
    salaryPayslip({ payroll: payRules({ payroll, today, old }).payroll, today, pay: gross(1500) });

  assert.deepEqual(off, twoSets(), "nobody asked for it");
  // 660 лв. of the act of 2007 until New Year, and the 440 € of the one of 2026.
  assert.deepEqual([slip(own, true).relief, slip(own, true).reliefTax], [337.45, 33.74]);
  assert.deepEqual([slip(own, false).relief, slip(own, false).reliefTax], [440, 44]);
  assert.equal(slip(own, false).net, r2(slip(off, false).net + 44));
  // Each cited to its own act, and nobody else's table has the line.
  const sources = (payroll) => salarySources(salaryCitations(payroll)).payslip.map((e) => e.of);
  assert.ok(sources(payRules({ payroll: own, today, old: true }).payroll).includes("relief"));
  assert.ok(!sources(off).includes("relief"));
  // The same contract gains the difference of the two years on 1 January.
  assert.equal(rulesChange({ payroll: own, today, gross: 1500 }).diff, 10.26);
});

test("a reader with the relief is held against an average by their contract", () => {
  if (!PAYROLL || !RELIEF || !REGIONS || !SECTORS) return;
  const own = payrollWithRelief({ payroll: PAYROLL, relief: RELIEF, on: true });
  const against = (payroll, over, pay) =>
    salaryAverages({
      regionSalary: REGIONS,
      sectorSalary: SECTORS,
      payroll,
      pay,
      lang: "bg",
      ...over,
    }).sectors.rows;
  const plain = against(PAYROLL, {}, gross(1500));
  assert.deepEqual(against(PAYROLL, { own }, gross(1500)), plain);
  const take = salaryPayslip({ payroll: own, pay: gross(1500) }).net;
  assert.deepEqual(against(PAYROLL, { own }, net(take)), plain);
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
