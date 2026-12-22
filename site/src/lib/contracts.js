/**
 * One amount somebody pays for a month's work, all in, as what is left of it on
 * hand under each kind of contract.
 *
 * `mirror.js`'s sibling and held to its rule: numbers in, numbers out, and no
 * date taken from a clock. The salary half is `mirror.js`'s own payroll run
 * backwards, never a second copy of it. The rules and their articles are in
 * `docs/sources/tax-rules.md` §"A fee: the arithmetic".
 */
import { bgNetSalary } from "./mirror.js";

/** The gross that costs an employer `cost` once their contributions are on top. */
export function grossFromCost(cost, params, accidentRate) {
  const rate = params.totalEmployerRate + accidentRate;
  const gross = cost / (1 + rate);
  // Past the ceiling the contributions stand still and only the gross grows.
  return gross <= params.maxInsurable ? gross : cost - params.maxInsurable * rate;
}

/** An employment contract that costs the employer exactly `cost`. */
export function employed(cost, params, accidentRate) {
  const at = bgNetSalary(grossFromCost(cost, params, accidentRate), params);
  return {
    gross: at.gross,
    insuredOn: at.insurableBase,
    contributions: at.insurance,
    tax: at.tax,
    onHand: at.net,
  };
}

/**
 * A fee's two halves once contributions are taken off what is left of it after
 * expenses. The tax is on the same remainder, less the contributions.
 */
function afterExpenses(gross, { expensesRate, personRate, taxRate }, insuredOn) {
  const kept = gross * (1 - expensesRate);
  const contributions = insuredOn * personRate;
  const tax = Math.max(kept - contributions, 0) * taxRate;
  return { gross, insuredOn, contributions, tax, onHand: gross - contributions - tax };
}

/** A civil contract that costs the client exactly `cost`, their share included. */
export function civil(cost, rules, params) {
  const share = 1 - rules.expensesRate;
  const fee = cost / (1 + rules.civilPayerRate * share);
  const capped = fee * share > params.maxInsurable;
  const paid = capped ? cost - rules.civilPayerRate * params.maxInsurable : fee;
  return afterExpenses(
    paid,
    { ...rules, personRate: rules.civilPersonRate },
    Math.min(paid * share, params.maxInsurable)
  );
}

/** What a client has to pay in a month for a civil contract to be insured at all. */
export function civilFloor(rules, params) {
  return (
    params.minWageGross / (1 - rules.expensesRate) + rules.civilPayerRate * params.minWageGross
  );
}

/** Self-employment, where the amount is the fee and the person pays everything. */
export function selfEmployed(cost, rules, params, { sickness = false } = {}) {
  const base = cost * (1 - rules.expensesRate);
  return afterExpenses(
    cost,
    { ...rules, personRate: rules.selfRate + (sickness ? rules.selfSicknessRate : 0) },
    Math.min(Math.max(base, rules.selfMin), params.maxInsurable)
  );
}
