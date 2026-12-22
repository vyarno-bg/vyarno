/**
 * What НОИ pay when somebody cannot work, as arithmetic: sick leave, maternity
 * and unemployment, from one steady pay.
 *
 * `mirror.js`'s sibling and held to its rule: numbers in, numbers out, nothing
 * read from a payload by name and no date taken from a clock. It is a file of
 * its own because one page needs it and `mirror.js` is in every page's bundle.
 * `view/benefits.js` decides which published figure goes into each argument.
 *
 * The steps and the roundings are the acts' own, in `docs/sources/benefits.md`
 * §"The arithmetic"; `verify_benefits.mjs` runs НОИ's own calculations through
 * them.
 */
import { bgNetSalary } from "./mirror.js";

/** Half up at `digits` decimals, a product like 1.005 × 100 included. */
export function roundTo(value, digits) {
  const scale = 10 ** digits;
  return Math.round((value + Number.EPSILON * Math.abs(value)) * scale) / scale;
}

/**
 * The `count` calendar months before `month`, oldest first.
 *
 * @param {string} month  "YYYY-MM"
 * @param {number} count
 * @returns {string[]}
 */
export function monthsBefore(month, count) {
  const end = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
  return Array.from({ length: count }, (_, i) => {
    const at = end - count + i;
    return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, "0")}`;
  });
}

/**
 * What a steady pay adds up to over the months a benefit averages.
 *
 * Each month is capped at its own ceiling and taxed under its own rates, so a
 * pay between two years' ceilings averages below today's. Null when a month has
 * no ceiling or no day count: a sum short of a month divides into a wrong day.
 *
 * @param {number} gross  one month's pay
 * @param {string[]} months  the months averaged
 * @param {Array<{from:string, ceiling:number, employeeRate:number, taxRate:number}>} steps
 *   in order, each holding from its month to the next
 * @param {Record<string, number>} workingDays  by month
 * @returns {null|{income:number, net:number, days:number, months:number}}
 */
export function averagedPay(gross, months, steps, workingDays) {
  let income = 0;
  let net = 0;
  let days = 0;
  for (const month of months) {
    const step = steps.filter((s) => s.from <= month).at(-1);
    const inMonth = workingDays[month];
    if (!step || !(inMonth > 0)) return null;
    income += Math.min(gross, step.ceiling);
    const params = {
      totalEmployeeRate: step.employeeRate,
      incomeTaxRate: step.taxRate,
      maxInsurable: step.ceiling,
    };
    net += Math.min(bgNetSalary(gross, params).net, step.ceiling);
    days += inMonth;
  }
  return { income, net, days, months: months.length };
}

/**
 * A day of sick leave or maternity: the share of gross, never over the net.
 * Four decimals, which is how НОИ carry a daily amount into a month's sum.
 */
export function dailyFromPay({ income, net, days }, rate) {
  return roundTo(Math.min((rate * income) / days, net / days), 4);
}

/**
 * A sick note of `daysOff` working days: the employer's first days, then НОИ's.
 *
 * The employer's day is a share of the month's own average day, with no ceiling
 * on it; НОИ's is `daily`. Both come back as they reach the account. НОИ's has
 * nothing taken from it. The employer's owes the person's contributions and no
 * income tax (ЗДДФЛ чл. 24, ал. 2, т. 14), on what still fits under the month's
 * ceiling beside the days worked, the note taken to end in the month it began.
 *
 * @param {object} args
 * @param {number} args.gross      the month's pay
 * @param {number} args.monthDays  working days in the month it began
 * @param {number} args.daily      `dailyFromPay`
 * @param {number} args.daysOff    working days on the note
 * @param {number} args.employerDays
 * @param {number} args.employerRate
 * @param {number} args.employeeRate  the person's contributions that month
 * @param {number} args.ceiling       that month's on insurable income
 */
export function sickLeave({
  gross,
  monthDays,
  daily,
  daysOff,
  employerDays,
  employerRate,
  employeeRate,
  ceiling,
}) {
  const theirs = Math.min(daysOff, employerDays);
  const nois = daysOff - theirs;
  const day = gross / monthDays;
  const due = day * employerRate * theirs;
  const worked = day * Math.max(0, monthDays - daysOff);
  const insured = Math.min(ceiling, worked + due) - Math.min(ceiling, worked);
  const employerPay = roundTo(due - employeeRate * insured, 2);
  const noiPay = roundTo(daily * nois, 2);
  return {
    employerDays: theirs,
    employerGross: roundTo(due, 2),
    employerPay,
    noiDays: nois,
    noiPay,
    total: roundTo(employerPay + noiPay, 2),
  };
}

/** An average month of a daily amount: the window's working days over its months. */
export const averageMonth = (daily, { days, months }) => (daily * days) / months;

/**
 * An average month of maternity, never under the minimum wage.
 *
 * @returns {{month:number, floored:boolean}}
 */
export function maternityMonth(daily, basis, minWage) {
  const month = averageMonth(daily, basis);
  return month < minWage ? { month: minWage, floored: true } : { month, floored: false };
}

/**
 * A day of unemployment benefit, held between the year's two limits.
 *
 * The average day is rounded to the cent and then its share, as НОИ do it.
 *
 * @returns {{daily:number, limit:null|'min'|'max'}}
 */
export function unemploymentDay({ income, days }, { rate, dayMin, dayMax }) {
  const daily = roundTo(roundTo(income / days, 2) * rate, 2);
  if (daily > dayMax) return { daily: dayMax, limit: "max" };
  if (daily < dayMin) return { daily: dayMin, limit: "min" };
  return { daily, limit: null };
}
