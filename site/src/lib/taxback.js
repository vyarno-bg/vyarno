/**
 * What a parent gets back for their children, as arithmetic.
 *
 * `mirror.js`'s sibling and held to its rule: numbers in, numbers out, nothing
 * read from a payload by name and no date taken from a clock. A file of its own
 * because one page needs it and `mirror.js` is in every page's bundle.
 * `view/taxback.js` decides which year's sums and which pay go in.
 */
import { bgNetSalary } from "./mirror.js";

/** Half up to the cent, the way the acts print a tenth of 3 067,75 € as 306,78 €. */
export function toCent(value) {
  return Math.round((value + Number.EPSILON * Math.abs(value)) * 100) / 100;
}

/** What a steady pay leaves to be taxed over `months` of one year. */
export function yearTaxable(gross, months, params) {
  return bgNetSalary(gross, params).taxable * months;
}

/**
 * The relief and the money it is worth.
 *
 * It comes off the year's taxable base and stops there, so the most that comes
 * back is the year's own tax. `taxable` null is a reader who has not said what
 * they earn: the answer is the most the relief can be.
 *
 * @param {{children:number, disability:boolean}} family  children counted 1, 2, 3+
 * @param {{children:number[], disability:number, taxRate:number}} sums
 * @param {number|null} taxable
 */
export function childRelief(family, sums, taxable = null) {
  const relief =
    sums.children[Math.min(family.children, sums.children.length) - 1] +
    (family.disability ? sums.disability : 0);
  const limited = taxable !== null && taxable < relief;
  const most = toCent(relief * sums.taxRate);
  const back = limited ? toCent(Math.max(taxable, 0) * sums.taxRate) : most;
  return { relief, limited, most, back, left: toCent(most - back) };
}
