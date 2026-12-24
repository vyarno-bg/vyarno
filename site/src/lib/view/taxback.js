/**
 * `/za-decata/`: which year's child relief a parent is asking about, what it is
 * worth against their own pay, and which of the roads to it is open today.
 *
 * The sums are `lib/taxback.js`'s. What is decided here is the YEAR. A relief
 * belongs to the year the income was earned in, so two of them can be claimed
 * at once: the one that runs, whose sums the page answers with, and until its
 * return closes the one before, which the page names without an amount.
 *
 * Paired with `scripts/verify_view_taxback.mjs`.
 */
import { bgGrossFromNet, payrollParams } from "../mirror.js";
import { childRelief, toCent, yearTaxable } from "../taxback.js";
import { lawDay } from "./freshness.js";
import { SHOWN_AHEAD_DAYS } from "./payroll.js";

const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const firstDay = (year) => `${year.income_year}-01-01`;
const daysBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;

/** Whether no sum of `a` is over `b`'s and one is under it. */
function lowerThan(a, b) {
  const [was, is] = [a, b].map((y) => [...y.children_eur, y.disability_eur]);
  return was.every((x, i) => x <= is[i]) && was.some((x, i) => x < is[i]);
}

/**
 * The income year the page answers for: the newest published one that has begun
 * or begins within `SHOWN_AHEAD_DAYS`, by the reader's day or the build's.
 *
 * `last` is the year before it while its return can still be filed. Its sums
 * may be lower, and a parent filing in April must not expect the ones above.
 *
 * @param {object|null} rules  payroll_tax_rules.json
 * @param {string} [today]  `view/freshness.js#sofiaDay`, "" at build
 * @returns {null | {year: object, ahead: null|{from: string},
 *   last: null|{year: object, lower: boolean}}}
 */
export function reliefShown(rules, today = "") {
  const all = rules?.child_relief?.years ?? [];
  const day = lawDay(rules, today);
  const near = all.findLastIndex((y) => daysBetween(day, firstDay(y)) <= SHOWN_AHEAD_DAYS);
  const at = Math.max(near, 0);
  const year = all[at];
  if (!year) return null;
  const before = all[at - 1];
  return {
    year,
    ahead: day < firstDay(year) ? { from: firstDay(year) } : null,
    last:
      before && day <= before.return_until
        ? { year: before, lower: lowerThan(before, year) }
        : null,
  };
}

/**
 * The acts the page rests on, each once: two years the law left alone name the
 * same provision, and the list is keyed by it.
 *
 * @param {object} rules  payroll_tax_rules.json
 * @param {ReturnType<typeof reliefShown>} shown
 */
export function reliefActs(rules, shown) {
  if (!shown) return [];
  const acts = [
    shown.year.source,
    ...Object.values(shown.year.spending?.rules ?? {}),
    ...Object.values(rules.child_relief.rules),
    ...(shown.last ? [shown.last.year.source] : []),
  ];
  return acts.filter((act, i) => acts.findIndex((a) => a.provision === act.provision) === i);
}

/** Before it opens, while it is open, after it closed; null with no reader. */
const roadState = (from, until, today) => {
  if (!isDay(today)) return null;
  return today < from ? "ahead" : today > until ? "closed" : "open";
};

/**
 * The roads to one year's relief, with their days as the act prints them: a
 * part of it with each month's pay (чл. 22г¹), or the whole once the year ends,
 * through the employer or by a return.
 */
export function reliefRoads(year, today = "") {
  return {
    monthly: { state: roadState(firstDay(year), `${year.income_year}-12-31`, today) },
    employer: {
      from: year.employer_from,
      until: year.employer_until,
      paidBy: year.employer_pays_by,
      state: roadState(year.employer_from, year.employer_until, today),
      /** The deadline is over and the money of whoever met it is on its way. */
      paying: isDay(today) && today > year.employer_until && today <= year.employer_pays_by,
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
 * @param {object|null} payroll  payroll.json; without it no pay is worked out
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
  const told = Boolean(payroll) && Number.isFinite(pay?.amount) && pay.amount >= 0;
  const params = told ? payrollParams(setOf(payroll, year.income_year)) : null;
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
 * The relief for money paid for the child (чл. 22ж) in `year`, or null for one
 * whose act has none.
 */
export function spendingAnswer({ year, rules, family }) {
  if (!year?.spending) return null;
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
    bill: { spent: BILL_EUR, back: toCent(BILL_EUR * taxRate) },
    source: year.spending.source,
  };
}

/** Every sum of one year as the act has it, a year's and a month's. */
export function reliefTable(year, taxRate) {
  const row = (key, off, month) => ({
    key,
    back: toCent(off * taxRate),
    month: toCent(month * taxRate),
  });
  return [
    ...year.children_eur.map((off, i) => row(`c${i + 1}`, off, year.month_children_eur[i])),
    row("disability", year.disability_eur, year.month_disability_eur),
  ];
}
