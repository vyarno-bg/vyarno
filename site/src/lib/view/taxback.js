/**
 * `/za-decata/`: which year's child relief a parent is asking about, what it is
 * worth against their own pay, and which of the two roads to it is open today.
 *
 * The sums are `lib/taxback.js`'s. What is decided here is the YEAR. A relief
 * belongs to the year the income was earned in, so the calendar never swaps one
 * year's sums for the next one's: the year answered first is the oldest whose
 * return can still be filed, and it stays first until the 30th of April after.
 *
 * Paired with `scripts/verify_view_taxback.mjs`.
 */
import { bgGrossFromNet, payrollParams } from "../mirror.js";
import { childRelief, toCent, yearTaxable } from "../taxback.js";

const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** The published income years somebody can still claim for, oldest first. */
export function reliefYears(rules, today = "") {
  const all = rules?.child_relief?.years ?? [];
  const open = all.filter((y) => !isDay(today) || y.return_until >= today);
  return open.length ? open : all.slice(-1);
}

/** Before it opens, while it is open, after it closed; null with no reader. */
const roadState = (from, until, today) => {
  if (!isDay(today)) return null;
  return today < from ? "ahead" : today > until ? "closed" : "open";
};

/** The two roads to one year's relief, with their days as the act prints them. */
export function reliefRoads(year, today = "") {
  return {
    employer: {
      from: year.employer_from,
      until: year.employer_until,
      paidBy: year.employer_pays_by,
      state: roadState(year.employer_from, year.employer_until, today),
    },
    filing: {
      from: year.return_from,
      until: year.return_until,
      state: roadState(year.return_from, year.return_until, today),
    },
  };
}

/**
 * The payroll set a year's income was taxed under. A set that left the payload
 * is stood in for by the oldest one it carries: the relief binds far below the
 * ceiling, and under it a year's sets differ in nothing the taxable base reads.
 */
const setOf = (payroll, year) =>
  [payroll, payroll?.next].find((s) => s?.effective_year === year) ?? payroll;

/**
 * The net whose year of tax is the whole relief: what is left of the base once
 * its tenth is gone. Under it, less comes back.
 */
const wholeFrom = (relief, taxRate) => Math.ceil((relief / 12) * (1 - taxRate));

/**
 * One year's answer.
 *
 * `month` is the same relief taken while the year runs: the act lets a monthly
 * base be lowered by its twelfth, down to nothing, so it stops at that month's
 * tax the way the year's stops at the year's.
 *
 * @param {object} year  one row of `child_relief.years`
 * @param {object} rules  payroll_tax_rules.json
 * @param {object} payroll  payroll.json
 * @param {{children:number, disability:boolean}} family
 * @param {{basis:"net"|"gross", amount:number|null, months:number}} pay
 */
export function reliefAnswer({ year, rules, payroll, family, pay }) {
  const taxRate = rules.child_relief.income_tax_rate;
  const yearly = { children: year.children_eur, disability: year.disability_eur, taxRate };
  const monthly = {
    children: year.month_children_eur,
    disability: year.month_disability_eur,
    taxRate,
  };
  const told = Number.isFinite(pay?.amount) && pay.amount >= 0;
  const params = payrollParams(setOf(payroll, year.income_year));
  const gross =
    told && pay.basis === "net" ? bgGrossFromNet(pay.amount, params) : (pay?.amount ?? 0);
  const base = told ? yearTaxable(gross, 1, params) : null;
  const taxable = told ? yearTaxable(gross, pay.months, params) : null;
  const answer = childRelief(family, yearly, taxable);
  return {
    year: year.income_year,
    told,
    ...answer,
    fullFrom: wholeFrom(answer.relief, taxRate),
    // What the year's tax comes to, for the sentence that says why it is less.
    tax: told ? toCent(taxable * taxRate) : null,
    month: childRelief(family, monthly, base).back,
  };
}

/** An everyday bill, to show what a tenth of one is. */
const BILL_EUR = 500;

/**
 * The relief for money paid for the child (чл. 22ж), for the first published
 * year the act gives it for, or null before there is one.
 *
 * `from` is the day a payment starts to count. It stands for as long as the page
 * answers for an earlier year first, past the day itself: a return filed in
 * March for the year before takes nothing off for that year's lessons.
 */
export function spendingAnswer({ rules, today = "", family }) {
  const years = reliefYears(rules, today);
  const year = years.find((y) => y.spending);
  if (!year) return null;
  const taxRate = rules.child_relief.income_tax_rate;
  const first = childRelief(family, {
    children: year.children_eur,
    disability: year.disability_eur,
    taxRate,
  });
  const { relief, most } = childRelief(
    { children: family.children, disability: false },
    { children: year.spending.children_eur, disability: 0, taxRate }
  );
  return {
    ...{ relief, most, taxRate },
    // Both come off one base, so the pay that brings both is the pay for their sum.
    both: toCent(first.most + most),
    bothFrom: wholeFrom(first.relief + relief, taxRate),
    from: year === years[0] ? null : `${year.income_year}-01-01`,
    bill: { spent: BILL_EUR, back: toCent(BILL_EUR * taxRate) },
    source: year.spending.source,
  };
}

/** Every sum of one year as the act has it, for the table the answer is out of. */
export function reliefTable(year, taxRate) {
  const row = (key, off) => ({ key, off, back: toCent(off * taxRate) });
  return [
    ...year.children_eur.map((off, i) => row(`c${i + 1}`, off)),
    row("disability", year.disability_eur),
  ];
}
