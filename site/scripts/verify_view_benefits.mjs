#!/usr/bin/env node
/**
 * The benefits page: which law, which months and which pay each sum is of.
 *
 * The arithmetic is `verify_benefits.mjs`'s. The wrong numbers of this subject
 * are a right formula fed the wrong thing: next year's amounts before their
 * day, this year's after it, a net where the act reads the gross, today's
 * ceiling over a year that had a lower one.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  SICK_DAYS_MAX,
  benefitsInForce,
  benefitsLag,
  benefitsPay,
  benefitsRules,
  caseDay,
  maternityPanel,
  serviceBands,
  sickPanel,
  unemploymentPanel,
} from "../src/lib/view/benefits.js";
import { bgNetSalary, bgPayrollBreakdown, payrollParams } from "../src/lib/mirror.js";
import { published } from "./published-payload.mjs";

// Written out rather than read from data/published/, because every literal
// below is of these days and these limits and the shipped file moves on a year.
const PAYROLL = {
  effective_year: 2026,
  effective_from: "2026-08-01",
  max_insurable_income_eur: 2300,
  min_wage_gross_eur: 620.2,
  income_tax_rate: 0.1,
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
  scheduled_changes: [{ field: "min_wage_gross", value_eur: 660, effective_from: "2027-01-01" }],
};
const step = (from, max) => ({
  from,
  max_insurable_income_eur: max,
  employee_rate: 0.1378,
  income_tax_rate: 0.1,
});
const CALENDAR = {
  2024: [22, 21, 20, 22, 19, 20, 23, 22, 19, 23, 21, 19],
  2025: [22, 20, 20, 20, 19, 21, 23, 21, 20, 23, 20, 19],
  2026: [20, 20, 21, 20, 18, 22, 23, 21, 20, 22, 21, 20],
  2027: [20, 20, 22, 21, 17, 22, 22, 22, 20, 21, 22, 20],
};
const SICK = {
  insured_months: 6,
  employer_days: 2,
  employer_rate: 0.7,
  rate: 0.8,
  average_months: 18,
};
const maternity = (childCare, returnRate) => ({
  insured_months: 12,
  rate: 0.9,
  average_months: 24,
  days: 410,
  days_before_birth: 45,
  return_rate: returnRate,
  father_days: 15,
  father_insured_months: 6,
  child_care_month_eur: childCare,
});
const unemployment = (min, max) => ({
  insured_months: 12,
  insured_within_months: 18,
  register_working_days: 7,
  apply_months: 3,
  rate: 0.6,
  average_months: 24,
  duration: [
    [3, 4],
    [7, 6],
    [11, 8],
    [15, 10],
    [null, 12],
  ].map(([up_to_years, months]) => ({ up_to_years, months })),
  reduced_months: 4,
  repeat_within_years: 3,
  day_min_eur: min,
  day_max_eur: max,
});
const LAW = {
  as_of: "2026-12-22",
  effective_year: 2026,
  effective_from: "2026-01-01",
  effective_to: "2026-12-31",
  sick: SICK,
  maternity: maternity(398.81, 0.5),
  unemployment: unemployment(9.21, 54.78),
  amounts_source: { provision: "ЗБДОО 2026 чл. 11 и 12" },
  next: {
    effective_year: 2027,
    effective_from: "2027-01-01",
    effective_to: "2027-12-31",
    sick: SICK,
    maternity: maternity(450, 0.75),
    unemployment: unemployment(13, 60.76),
    amounts_source: { provision: "ЗБДОО 2027 чл. 11, чл. 12 и § 5" },
  },
  pay_steps: [
    step("2024-01", 1917.34),
    step("2025-04", 2111.64),
    step("2026-01", 2111.64),
    step("2026-08", 2300),
    step("2027-01", 2400),
  ],
  working_days_by_month: Object.fromEntries(
    Object.entries(CALENDAR).flatMap(([year, days]) =>
      days.map((n, i) => [`${year}-${String(i + 1).padStart(2, "0")}`, n])
    )
  ),
};
// Before the 2027 law is close enough to be the one shown, so a case in one of
// the tests below is of 2026 unless it says otherwise.
const DAY = "2026-12-10";
const gross = (amount) => ({ basis: "gross", amounts: [amount] });
const net = (amount) => ({ basis: "net", amounts: [amount] });
const ask = (pay, over = {}) => ({ benefits: LAW, payroll: PAYROLL, today: DAY, pay, ...over });
const jobLost = { ownWill: false, repeat: false, band: null };

const near = (got, want, message) =>
  assert.ok(Math.abs(got - want) < 0.005, `${message ?? ""} got ${got}, want ${want}`);

/** The working days of `count` months before `month`, added up the long way. */
function daysBefore(month, count) {
  const keys = Object.keys(LAW.working_days_by_month).filter((k) => k < month);
  return keys.slice(-count).reduce((sum, k) => sum + LAW.working_days_by_month[k], 0);
}

test("next year's law waits for its own first day in Sofia", () => {
  const max = (today) => benefitsInForce(LAW, today).unemployment.day_max_eur;
  assert.equal(max("2026-12-31"), 54.78);
  assert.equal(max("2027-01-01"), 60.76);
  assert.equal("next" in benefitsInForce(LAW, DAY), false, "a page could still read next year");
});

test("a printed law is shown two weeks early, and marked until its day", () => {
  const at = (today) => caseDay({ benefits: LAW, today });
  const year = (today) => benefitsPay(ask(gross(1000), { today })).law.effective_year;
  assert.deepEqual([at("2026-12-17").ahead, year("2026-12-17")], [null, 2026]);
  assert.deepEqual([at("2026-12-18").ahead, year("2026-12-18")], [{ from: "2027-01-01" }, 2027]);
  // The case is one that begins on that day, so its month is the new year's.
  assert.equal(benefitsPay(ask(gross(1000), { today: "2026-12-18" })).month, "2027-01");
  // On the day itself the mark goes and the sum stays.
  assert.deepEqual([at("2027-01-01").ahead, year("2027-01-01")], [null, 2027]);
  // The build stands on the day the payload was written.
  assert.deepEqual([at("").day, at("").ahead], ["2027-01-01", { from: "2027-01-01" }]);
  assert.equal(caseDay({ benefits: null, today: "" }).ahead, null);
});

test("a minimum-wage pay of December is worked out for a case in January", () => {
  const now = { today: "2026-12-22" };
  const paid = benefitsPay(ask(gross(620.2), now));
  assert.deepEqual([paid.low, paid.minWage], [false, 660]);
  assert.equal(maternityPanel(ask(gross(620.2), now)).benefit, 660);
  // The employer's two days are of January's pay, over its 20 working days.
  near(sickPanel(ask(gross(620.2), { ...now, daysOff: 5 })).employerGross, (2 * 0.7 * 660) / 20);
  // Turned away, a part-time pay is told the minimum of the case and the net a
  // payslip prints for it, on the eve as after it.
  const turned = benefitsPay(ask(gross(500), now));
  const { net } = bgPayrollBreakdown(660, payrollParams(PAYROLL));
  assert.deepEqual([turned.low, turned.minWage, turned.minWageNet], [true, 660, net]);
});

test("amounts whose year has ended say so, and the ones that moved over do not", () => {
  const { next, ...alone } = LAW;
  assert.equal(benefitsLag(LAW, "2027-01-01"), null);
  assert.equal(benefitsLag(alone, "2026-12-31"), null);
  assert.deepEqual(benefitsLag(alone, "2027-01-01"), { year: 2026, now: 2027 });
  assert.deepEqual(benefitsLag(LAW, "2028-01-01"), { year: next.effective_year, now: 2028 });
});

test("a net pay is read back to the gross the acts average", () => {
  const paid = benefitsPay(ask(net(775.98)));
  near(paid.gross, 1000, "gross");
  const from = (pay) => sickPanel(ask(pay, { daysOff: 5 })).noiPay;
  near(from(net(775.98)), from(gross(1000)));
});

test("a sick note is averaged over the 18 months before this one", () => {
  const got = sickPanel(ask(gross(1000), { daysOff: 5 }));
  assert.equal(got.month, "2026-12");
  // The net cap: 18 net pays over the working days of June 2025 to November 2026.
  const daily = Math.round((1e4 * (18 * 775.978)) / daysBefore("2026-12", 18)) / 1e4;
  near(got.daily, daily, "НОИ's day");
  near(got.noiPay, 3 * daily, "НОИ's three days");
  // The employer's day is this month's, which has 20 working days.
  assert.equal(LAW.working_days_by_month["2026-12"], 20);
  near(got.employerPay, ((2 * 0.7 * 1000) / 20) * (1 - 0.1378), "the employer's two days");
  near(got.total, got.employerPay + got.noiPay, "the two sums on hand");
  assert.equal(got.direction, "same");
});

test("the employer's days are held to the ceiling of the month they fall in", () => {
  // 15 days worked of 3 000 € are 2 250: under December's 2 300 there is room
  // for 50 of the employer's 210, and under January's 2 400 for 150.
  const from = (over) => sickPanel(ask(gross(3000), { daysOff: 5, ...over })).employerPay;
  near(from({}), 210 - 0.1378 * 50, "December");
  near(from({ today: "2026-12-20" }), 210 - 0.1378 * 150, "January");
});

test("a sick note is held to the longest the page works out", () => {
  const days = (daysOff) => sickPanel(ask(gross(1000), { daysOff })).noiDays;
  assert.equal(days(500), SICK_DAYS_MAX - LAW.sick.employer_days);
  assert.equal(sickPanel(ask(gross(1000), { daysOff: 0 })), null);
  assert.equal(sickPanel(ask(gross(1000), { daysOff: NaN })), null);
});

test("a pay over the ceiling averages each month at that month's ceiling", () => {
  const months = Object.keys(LAW.working_days_by_month).filter((k) => k < "2026-12");
  const ceilingIn = (month) =>
    LAW.pay_steps.filter((s) => s.from <= month).at(-1).max_insurable_income_eur;
  const total = months.slice(-24).reduce((sum, m) => sum + ceilingIn(m), 0);
  // Two years with more than one ceiling in them, or this proves nothing.
  assert.ok(new Set(months.slice(-24).map(ceilingIn)).size > 1);

  const got = unemploymentPanel(ask(gross(5000), { ...jobLost, benefits: noLimit() }));
  near(got.daily, 0.6 * (total / daysBefore("2026-12", 24)), "the average day");
});

/** The same law with the daily limits out of the way. */
function noLimit() {
  return { ...LAW, unemployment: { ...LAW.unemployment, day_min_eur: 0.01, day_max_eur: 1e6 } };
}

test("maternity comes to the usual take-home pay and is never under the minimum wage", () => {
  const usual = maternityPanel(ask(gross(1438)));
  near(usual.net, bgNetSalary(1438, payrollParams(PAYROLL)).net, "net");
  assert.equal(usual.direction, "same");
  assert.equal(usual.floored, false);
  assert.deepEqual([usual.daysBefore, usual.daysAfter], [45, 365]);

  const minimum = maternityPanel(ask(gross(620.2)));
  assert.deepEqual([minimum.benefit, minimum.floored, minimum.direction], [620.2, true, "more"]);
  // From 1 January the floor is the new minimum wage, from ПМС № 235.
  assert.equal(maternityPanel(ask(gross(660), { today: "2027-01-01" })).benefit, 660);
});

test("the amounts beside the maternity benefit are the shown year's", () => {
  const amounts = (today) => {
    const m = maternityPanel(ask(gross(1000), { today }));
    return [m.childCare, m.returnRate, m.amountsYear];
  };
  assert.deepEqual(amounts(DAY), [398.81, 0.5, 2026]);
  for (const today of ["2026-12-18", "2027-01-01"]) {
    assert.deepEqual(amounts(today), [450, 0.75, 2027], today);
  }
});

test("unemployment is 60% of the average day, over the 24 months before", () => {
  const got = unemploymentPanel(ask(gross(1000), jobLost));
  const day = Math.round((100 * 24000) / daysBefore("2026-12", 24)) / 100;
  near(got.daily, Math.round(60 * day) / 100, "a day");
  near(got.benefit, (got.daily * daysBefore("2026-12", 24)) / 24, "a month");
  assert.equal(got.limit, null);
  near(got.sharePct, (100 * got.benefit) / 775.98, "the share of take-home pay");
  assert.equal(got.direction, "less");
});

test("the year's limits hold the daily benefit, and move on their day", () => {
  const top = (today) => unemploymentPanel(ask(gross(4000), { ...jobLost, today }));
  assert.deepEqual([top(DAY).daily, top(DAY).limit], [54.78, "max"]);
  assert.equal(top("2027-01-01").daily, 60.76);
});

test("the reader's own wish, or a benefit in the last three years, pays the minimum", () => {
  for (const how of [
    { ownWill: true, repeat: false },
    { ownWill: false, repeat: true },
    { ownWill: true, repeat: true },
  ]) {
    const got = unemploymentPanel(ask(gross(3000), { ...how, band: 4 }));
    assert.equal(got.daily, 9.21, JSON.stringify(how));
    // The years insured do not lengthen it.
    assert.deepEqual([got.monthsMin, got.monthsMax], [4, 4], JSON.stringify(how));
  }
});

test("a sum the pay of earlier months cannot move is not said to go by it", () => {
  const out = (pay, over) => unemploymentPanel(ask(gross(pay), { ...jobLost, ...over })).byAverage;
  const sick = (daysOff) => sickPanel(ask(gross(1000), { daysOff })).byAverage;
  const mother = (pay) => maternityPanel(ask(gross(pay))).byAverage;
  assert.deepEqual([out(1000), out(4000), sick(3), mother(1438)], [true, true, true, true]);
  assert.equal(out(1000, { ownWill: true }), false, "the least, whatever the pay was");
  assert.equal(out(1000, { repeat: true }), false, "the least, whatever the pay was");
  const highMin = { ...LAW, unemployment: unemployment(40, 54.78) };
  assert.equal(out(1000, { benefits: highMin }), false, "the year's own least");
  assert.equal(mother(620.2), false, "the minimum wage");
  assert.equal(sick(2), false, "the employer's days, on this month's pay");
});

test("what a sick note is said to come to follows the law's own rates", () => {
  const under = (sick, over = {}) => ({ ...LAW, sick: { ...SICK, ...sick }, ...over });
  const says = (benefits) => [
    sickPanel(ask(gross(1000), { benefits, daysOff: 5 })).firstDaysLess,
    benefitsRules({ benefits, today: DAY }).sickKeepsNet,
  ];
  assert.deepEqual(says(LAW), [true, true]);
  assert.deepEqual(says(under({ employer_rate: 1, rate: 0.75 })), [false, false]);
  // A lower tax leaves more on hand than 80% of the gross.
  const untaxed = LAW.pay_steps.map((s) => ({ ...s, income_tax_rate: 0 }));
  assert.deepEqual(says(under({}, { pay_steps: untaxed })), [true, false]);
});

test("the years insured decide the months, and unasked they are a range", () => {
  const months = (band) => {
    const u = unemploymentPanel(ask(gross(1000), { ...jobLost, band }));
    return [u.monthsMin, u.monthsMax];
  };
  assert.deepEqual(months(null), [4, 12]);
  assert.deepEqual(months(0), [4, 4]);
  assert.deepEqual(months(4), [12, 12]);
  assert.deepEqual(
    serviceBands({ benefits: LAW, today: DAY }).map((b) => [b.from, b.to, b.months]),
    [
      [null, 3, 4],
      [3, 7, 6],
      [7, 11, 8],
      [11, 15, 10],
      [15, null, 12],
    ]
  );
});

test("a pay under the minimum wage is not worked out, and the minimum itself is", () => {
  assert.equal(benefitsPay(ask(gross(400))).low, true);
  assert.equal(maternityPanel(ask(gross(400))), null);
  assert.equal(unemploymentPanel(ask(gross(400), jobLost)), null);
  // 481 is what a minimum-wage payslip rounds to, and it is not part-time pay.
  assert.equal(benefitsPay(ask(net(481))).low, false);
  // On 1 January the minimum moves, and yesterday's falls under it.
  assert.equal(benefitsPay(ask(gross(620.2), { today: "2027-01-01" })).low, true);
});

test("nothing typed and nothing loaded give no answer", () => {
  assert.equal(benefitsPay(ask(gross(null))), null);
  assert.equal(sickPanel(ask(gross(null), { daysOff: 5 })), null);
  assert.equal(benefitsPay(ask(gross(1000), { benefits: null })), null);
  assert.equal(benefitsPay(ask(net(1000), { payroll: null })), null, "a typed law stood in");
  assert.deepEqual(serviceBands({ benefits: null, today: DAY }), []);
});

test("the method's rates are the law in force's, with the month's ceiling", () => {
  const rulesOn = (today) => benefitsRules({ benefits: LAW, today });
  assert.equal(rulesOn("2026-07-31").ceiling, 2111.64);
  near(rulesOn("2026-07-31").netSharePct, 77.598);
  assert.equal(rulesOn(DAY).ceiling, 2300);
  const eve = rulesOn("2026-12-31");
  assert.deepEqual([eve.unemployment.day_max_eur, eve.ceiling], [60.76, 2400]);
  assert.match(eve.amounts_source.provision, /2027/);
  // A year after the law's own, its ceiling is still named by a month it covers.
  assert.equal(eve.ceilingMonth, "2027-01");
  assert.equal(rulesOn("2028-01-10").ceilingMonth, "2027-12");
});

test("the shipped payloads answer all three cases, today and into the year they carry", () => {
  const benefits = published("payroll_benefits");
  const payroll = published("payroll");
  // The year after comes into the file with its own act, in the last weeks of December.
  const next = benefits.next ? [`${benefits.next.effective_year}-01-31`] : [];
  for (const today of ["", benefits.as_of, ...next]) {
    const now = { benefits, payroll, today, pay: gross(1000) };
    for (const [kind, got] of [
      ["sick", sickPanel({ ...now, daysOff: 5 })],
      ["maternity", maternityPanel(now)],
      ["unemployment", unemploymentPanel({ ...now, ...jobLost })],
    ]) {
      assert.ok(
        got?.benefit > 0 && got.net > 0,
        `${kind} on ${today || "the build"} has no answer`
      );
    }
  }
});
