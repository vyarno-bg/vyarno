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
import { civil, civilFloor, employed, grossFromCost, selfEmployed } from "../contracts.js";
import { toCent } from "../taxback.js";
import { convertPay, payrollNotice, payrollShown } from "./payroll.js";

/** The page opens on a round sum, which states no claim about what work pays. */
export const EXAMPLE_AMOUNT = 1500;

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
 * The three answers for one amount, each from `low` to `high`, and the `cost`
 * they share: what the client or the employer pays in a month, all in.
 *
 * The spans are ТЗПБ's, which the employer pays by their activity. A `cost`
 * fixes the two fees and leaves the salary between the act's highest rate and
 * its lowest; a `gross`, which is what somebody in work knows, fixes the salary
 * and leaves what it costs, and so the two fees of that size, between them.
 *
 * @param {number} amount
 * @param {ReturnType<typeof contractRules>} law
 * @param {"gross" | "cost"} [basis]  which of the two `amount` is
 */
export function contractAnswers(amount, law, basis = "cost") {
  if (!law || !(amount > 0)) return null;
  const { params, fee } = law;
  const { min, max } = params.workAccident;
  const costOf = (gross, rate) => bgLabourCost(gross, params, rate).labourCost;
  const isGross = basis === "gross";
  const cost = isGross
    ? { low: costOf(amount, min), high: costOf(amount, max) }
    : { low: amount, high: amount };
  const civilFrom = civilFloor(fee, params);
  const salaryFrom = isGross ? params.minWageGross : costOf(params.minWageGross, max);
  const ends = (of) => ({ low: of(cost.low), high: of(cost.high) });
  const own = ends((c) => selfEmployed(c, fee, params));
  return {
    cost,
    salary:
      amount < salaryFrom
        ? { from: isGross ? salaryFrom : Math.ceil(salaryFrom) }
        : isGross
          ? { low: employed(cost.high, params, max), high: employed(cost.low, params, min) }
          : { low: employed(amount, params, max), high: employed(amount, params, min) },
    // Named on the side the amount was typed on. The lowest rate makes the
    // least of a gross, so past the one named here both ends are answered.
    civil:
      cost.low < civilFrom
        ? { from: Math.ceil(isGross ? grossFromCost(civilFrom, params, min) : civilFrom) }
        : ends((c) => civil(c, fee, params)),
    self:
      own.low.onHand > 0
        ? { ...own, atMinimum: own.low.insuredOn > cost.low * (1 - fee.expensesRate) }
        : { owed: own.low.contributions },
    selfWithSickness: ends((c) => selfEmployed(c, fee, params, { sickness: true })),
  };
}

/**
 * The kept pay as a gross, which is the side this page asks for: the reader's
 * own and not a household's, since a contract is one person's.
 *
 * @param {{basis:"net"|"gross", amounts:Array<number|null>}|null} kept  `stores.js#keptPay`
 * @param {object|null} payroll
 * @param {string} today
 * @returns {number|null}
 */
export function keptGross(kept, payroll, today) {
  if (!kept) return null;
  const [first] = kept.amounts;
  if (kept.basis === "gross") return first;
  return convertPay({ basis: "net", amounts: [first] }, payrollShown(payroll, today))[0];
}

/**
 * One contract's amount line by line. Each line is rounded and the last is what
 * the others leave, so the column adds up to the cent it prints.
 */
export function contractReceipt(cost, one) {
  const [paid, gross, own, tax] = [cost, one.gross, one.contributions, one.tax].map(toCent);
  return { paid, payer: toCent(paid - gross), gross, own, tax, keep: toCent(gross - own - tax) };
}
