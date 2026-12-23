/**
 * One published law as a test fixture: the set in force from 2027-01-01, typed
 * from ЗБДОО 2027 (ДВ бр. 115/2026), and the payroll formulas on it.
 *
 * The worked examples in `verify_net_salary.mjs` and `verify_mirror_math.mjs`
 * are sums done by hand on this law, so it stays this one when the next is
 * printed. `test_payroll.py` holds it to `BG_PAYROLL_TABLE`'s entry of the same
 * day. No page reads it: `mirror.js#payrollParams` has the published payload
 * or nothing.
 */
import * as mirror from "../src/lib/mirror.js";

export const EFFECTIVE_FROM = "2027-01-01";

export const BG_RATES = Object.freeze({
  pension: 0.0658,
  pension2: 0.022,
  sicknessMaternity: 0.014,
  unemployment: 0.004,
  health: 0.032,
});

export const BG_EMPLOYER_RATES = Object.freeze({
  pension: 0.0822,
  pension2: 0.028,
  sicknessMaternity: 0.021,
  unemployment: 0.006,
  health: 0.048,
});

const total = (lines) => Object.values(lines).reduce((sum, rate) => sum + rate, 0);

export const BG_TOTAL_EMPLOYEE_RATE = total(BG_RATES);
export const BG_INCOME_TAX_RATE = 0.1;
export const BG_MAX_INSURABLE = 2400.0;
export const BG_MIN_WAGE_GROSS = 660.0;

/** The shape `payrollParams` answers with. */
export const LAW_2027 = Object.freeze({
  rates: BG_RATES,
  totalEmployeeRate: BG_TOTAL_EMPLOYEE_RATE,
  employerRates: BG_EMPLOYER_RATES,
  totalEmployerRate: total(BG_EMPLOYER_RATES),
  workAccident: Object.freeze({ min: 0.004, max: 0.011 }),
  incomeTaxRate: BG_INCOME_TAX_RATE,
  maxInsurable: BG_MAX_INSURABLE,
  minWageGross: BG_MIN_WAGE_GROSS,
  taxRelief: 0,
});

// The formulas under that law, for a call that does not name another.
export const bgNetSalary = (gross, law = LAW_2027) => mirror.bgNetSalary(gross, law);
export const bgGrossFromNet = (net, law = LAW_2027) => mirror.bgGrossFromNet(net, law);
export const bgPayrollBreakdown = (gross, law = LAW_2027) => mirror.bgPayrollBreakdown(gross, law);
export const bgPayslipFromNet = (net, law = LAW_2027) => mirror.bgPayslipFromNet(net, law);
export const bgMarginalRatePct = (gross, law = LAW_2027) => mirror.bgMarginalRatePct(gross, law);
export const bgTaxWedge = (args = {}) => mirror.bgTaxWedge({ params: LAW_2027, ...args });
export const bgHouseholdPayroll = (amounts, law = LAW_2027, basis = "net") =>
  mirror.bgHouseholdPayroll(amounts, law, basis);
export const householdNetRaisePct = (pay, law = LAW_2027) => mirror.householdNetRaisePct(pay, law);
export const composeLadder = (dist, anchor, law = LAW_2027) =>
  mirror.composeLadder(dist, anchor, law);
export const flooredCuts = (dist, anchor, law = LAW_2027) => mirror.flooredCuts(dist, anchor, law);
export const buildLadder = (dist, anchor, law = LAW_2027) => mirror.buildLadder(dist, anchor, law);
export const bgLabourWedge = (args = {}) =>
  mirror.bgLabourWedge({ params: LAW_2027, workAccident: LAW_2027.workAccident, ...args });
