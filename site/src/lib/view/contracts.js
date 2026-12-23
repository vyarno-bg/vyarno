/**
 * `/honorar/`: the same monthly amount under an employment contract, a civil
 * contract and self-employment, and which day's rules each is worked under.
 *
 * The arithmetic is `lib/contracts.js`'s and `mirror.js`'s. What is decided
 * here is the pair of sets it runs on: the pay rules and the fee rules are two
 * files, both read through `payroll.js#payrollShown`, so the three answers are
 * never under two years. A case the acts settle by a fact the reader was not
 * asked for comes back as `from`, the amount it starts at, and not as a guess.
 *
 * Paired with `scripts/verify_view_contracts.mjs`.
 */
import { bgLabourCost, payrollParams } from "../mirror.js";
import { civil, civilFloor, employed, selfEmployed } from "../contracts.js";
import { toCent } from "../taxback.js";
import { payrollNotice, payrollShown } from "./payroll.js";

/** The page opens on a round sum, which states no claim about what work pays. */
export const EXAMPLE_COST = 1500;

/**
 * Two terms of the acts that no payload carries, each with the day it was read:
 * the least paid leave (КТ чл. 155, ал. 4) and the days a self-employed person
 * has to choose what they are insured for (Наредба за обществено осигуряване на
 * самоосигуряващите се лица, чл. 1, ал. 3; ал. 4 is the January after).
 */
export const CONTRACT_TERMS = Object.freeze({
  leaveDays: Object.freeze({ days: 20, read: "2026-12-22" }),
  choiceDays: Object.freeze({ days: 7, read: "2026-12-23" }),
});

/** Both sets for the reader's day, or null when either payload is missing. */
export function contractRules({ rules, payroll, today = "" }) {
  const pay = payrollShown(payroll, today);
  const fee = payrollShown(rules, today);
  if (!pay || !fee) return null;
  return {
    year: fee.effective_year,
    notice: payrollNotice(rules, today),
    minWage: pay.min_wage_gross_eur,
    ceiling: pay.max_insurable_income_eur,
    params: payrollParams(pay),
    fee: {
      expensesRate: fee.expenses_rate,
      civilPersonRate: fee.civil_person_rate,
      civilPayerRate: fee.civil_payer_rate,
      selfRate: fee.self_employed_rate,
      selfSicknessRate: fee.self_employed_sickness_rate,
      selfMin: fee.self_employed_min_eur,
      taxRate: pay.income_tax_rate,
    },
    amountsSource: fee.amounts_source ?? null,
  };
}

/**
 * The three answers for one amount.
 *
 * The salary is a span because ТЗПБ, which the employer pays, goes by their
 * activity: `low` is under the act's highest rate and `high` under its lowest.
 *
 * @param {number} cost  what the client or the employer pays in a month, all in
 * @param {ReturnType<typeof contractRules>} law
 */
export function contractAnswers(cost, law) {
  if (!law || !(cost > 0)) return null;
  const { params, fee } = law;
  const { min, max } = params.workAccident;
  const salaryFrom = bgLabourCost(params.minWageGross, params, max).labourCost;
  const civilFrom = civilFloor(fee, params);
  const own = selfEmployed(cost, fee, params);
  return {
    salary:
      cost < salaryFrom
        ? { from: Math.ceil(salaryFrom) }
        : { low: employed(cost, params, max), high: employed(cost, params, min) },
    civil: cost < civilFrom ? { from: Math.ceil(civilFrom) } : civil(cost, fee, params),
    self:
      own.onHand > 0
        ? { ...own, atMinimum: own.insuredOn > cost * (1 - fee.expensesRate) }
        : { owed: own.contributions },
    selfWithSickness: selfEmployed(cost, fee, params, { sickness: true }),
  };
}

/**
 * One contract's amount line by line. Each line is rounded and the last is what
 * the others leave, so the column adds up to the cent it prints.
 */
export function contractReceipt(cost, one) {
  const [paid, gross, own, tax] = [cost, one.gross, one.contributions, one.tax].map(toCent);
  return { paid, payer: toCent(paid - gross), gross, own, tax, keep: toCent(gross - own - tax) };
}
