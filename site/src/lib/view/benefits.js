/**
 * `/obezshteteniya/`: what НОИ and the employer pay for a sick note, a
 * maternity leave or a lost job, for one pay that has not moved.
 *
 * The sums are `lib/benefits.js`'s. What this module decides is which law and
 * which months go into them, and each of those is a wrong number that looks
 * right: last year's ceiling over the whole average, today's minimum wage under
 * a benefit that began in December, a net fed where the act reads the gross.
 * So every function takes the published payloads and the reader's day, and no
 * caller hands over a rate, a limit or a month.
 *
 * **Every sum is for a case that begins in one month**, the reader's own or,
 * while a printed law waits for its first day, the month it starts in
 * (`caseDay`). The month fixes the law, the window of the average and the length
 * of the employer's day, and it is in every answer so the page can say it.
 *
 * Paired with `scripts/verify_view_benefits.mjs`; the law, article by article,
 * is `docs/sources/benefits.md`.
 */

import {
  averagedPay,
  averageMonth,
  dailyFromPay,
  maternityMonth,
  monthsBefore,
  sickLeave,
  unemploymentDay,
} from "../benefits.js";
import { bgNetSalary, payrollParams } from "../mirror.js";
import { SHOWN_AHEAD_DAYS, payrollInForce, payslipPanel } from "./payroll.js";

const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

export const CASES = Object.freeze(["sick", "maternity", "unemployment"]);

/**
 * The pay the page works its example on before a reader types one, and the sick
 * note it opens on. Round, so nobody takes it for a published average.
 */
export const EXAMPLE_PAY = Object.freeze({ basis: "net", amounts: Object.freeze([1000]) });
export const EXAMPLE_DAYS = 5;

/** The longest sick note the page works out, in working days: three months. */
export const SICK_DAYS_MAX = 66;

/** Under a euro apart is the same pay: two roundings, not a difference. */
const SAME_PAY_EUR = 1;

/**
 * The law in force on a day: the published year, or `next` from its own first
 * day on.
 *
 * @param {object|null} benefits  data.benefits (payroll_benefits.json), unmodified
 * @param {string} day
 */
export function benefitsInForce(benefits, day) {
  if (!benefits) return null;
  const { next, ...published } = benefits;
  const arrived = isDay(day) && isDay(next?.effective_from) && next.effective_from <= day;
  return arrived ? { ...published, ...next } : published;
}

/**
 * The day a case is worked out on.
 *
 * Within `SHOWN_AHEAD_DAYS` of a printed law's first day that is the first day
 * itself, as `/salary/` has it, and `ahead` says so until it comes. A right that
 * begins before it is paid under the law in force now, so there `start: "now"`
 * asks for today; the rest of the year there is nothing to ask. The build has no
 * reader and reads the payload's own day.
 *
 * @param {object} args
 * @param {object|null} args.benefits  data.benefits, unmodified
 * @param {string} args.today  `view/freshness.js#sofiaDay`, "" at build
 * @param {'next'|'now'} [args.start]
 * @returns {{day:string, today:string, shown:string, ahead:null|{from:string}}}
 */
export function caseDay({ benefits, today, start = "next" }) {
  const own = isDay(today) ? today : (benefits?.as_of ?? "");
  const from = benefits?.next?.effective_from;
  const away = isDay(own) && isDay(from) ? (Date.parse(from) - Date.parse(own)) / 86400000 : 0;
  const ahead = away > 0 && away <= SHOWN_AHEAD_DAYS ? { from } : null;
  const shown = ahead ? from : own;
  return { day: start === "now" ? own : shown, today: own, shown, ahead };
}

/**
 * That the year's amounts are a year behind, or null.
 *
 * From 1 January until somebody enters the new act every amount here is last
 * year's and looks ordinary, so the page says which year it is showing.
 *
 * @returns {null|{year:number, now:number}}
 */
export function benefitsLag(benefits, today) {
  const law = benefitsInForce(benefits, today);
  if (!law || !isDay(today) || !(law.effective_to < today)) return null;
  return { year: law.effective_year, now: Number(today.slice(0, 4)) };
}

/**
 * One pay and everything the three cases read off it.
 *
 * The pay is the one taken home today, so its gross is read under today's
 * payroll set whatever month the case begins in: the months of the average were
 * paid that way. `caseGross` is the pay of that month, which the new minimum
 * wage lifts where it passes it.
 *
 * `low` is a pay under the minimum wage: a shorter working day, which the page
 * does not work out. A euro of slack, because 481 typed as net comes back a few
 * cents under the minimum gross it was rounded from.
 *
 * @param {object} args
 * @param {object|null} args.benefits  data.benefits, unmodified
 * @param {object|null} args.payroll   data.payroll (payroll.json), unmodified
 * @param {string} args.today
 * @param {'next'|'now'} [args.start]  `caseDay`'s
 * @param {{basis:'net'|'gross', amounts:Array<number|null>}} args.pay
 * @returns {null|object} null with no positive amount or no payload. `from` is
 *   the first day of the law it is under while that day has not come
 */
export function benefitsPay({ benefits, payroll, today, start, pay }) {
  const at = caseDay({ benefits, today, start });
  const law = benefitsInForce(benefits, at.day);
  const now = payrollInForce(payroll, at.today);
  const slip = payslipPanel({ payroll: now, pay })?.earners[0];
  if (!law || !slip) return null;
  const params = payrollParams(now);
  const minWageNow = params.minWageGross;
  const minWage = payrollParams(payrollInForce(payroll, at.day)).minWageGross;
  return {
    law,
    month: at.day.slice(0, 7),
    from: at.day > at.today ? at.day : null,
    gross: slip.gross,
    caseGross: Math.max(slip.gross, minWage),
    net: slip.net,
    minWage,
    minWageNow,
    minWageNowNet: bgNetSalary(minWageNow, params).net,
    low: slip.gross < minWageNow - SAME_PAY_EUR,
  };
}

/** The pay averaged over a case's months, each under its own ceiling and tax. */
function basisOf({ law, month, gross }, kind) {
  const steps = law.pay_steps.map((s) => ({
    from: s.from,
    ceiling: s.max_insurable_income_eur,
    employeeRate: s.employee_rate,
    taxRate: s.income_tax_rate,
  }));
  const months = monthsBefore(month, law[kind].average_months);
  return averagedPay(gross, months, steps, law.working_days_by_month);
}

/** A month of benefit beside the take-home pay it replaces. */
function against(benefit, net) {
  const gap = benefit - net;
  const direction = Math.abs(gap) < SAME_PAY_EUR ? "same" : gap < 0 ? "less" : "more";
  return { net, benefit, gap: Math.abs(gap), direction, sharePct: (100 * benefit) / net };
}

/** The ceiling, the personal share and the tax a month is paid under. */
const payStep = (law, month) => law.pay_steps.filter((s) => s.from <= month).at(-1);

/**
 * A sick note of `daysOff` working days.
 *
 * @returns {null|object} the two payers' days and sums on hand and the total,
 *   НОИ's day and an average month of it against the pay
 */
export function sickPanel({ daysOff, ...args }) {
  const paid = benefitsPay(args);
  if (!paid || paid.low || !(daysOff >= 1)) return null;
  const { law, month, caseGross, net } = paid;
  const basis = basisOf(paid, "sick");
  const monthDays = law.working_days_by_month[month];
  if (!basis || !monthDays) return null;
  const daily = dailyFromPay(basis, law.sick.rate);
  const step = payStep(law, month);
  const parts = sickLeave({
    gross: caseGross,
    monthDays,
    daily,
    daysOff: Math.min(Math.round(daysOff), SICK_DAYS_MAX),
    employerDays: law.sick.employer_days,
    employerRate: law.sick.employer_rate,
    employeeRate: step.employee_rate,
    ceiling: step.max_insurable_income_eur,
  });
  return { month, daily, ...parts, ...against(averageMonth(daily, basis), net) };
}

/**
 * What a law pays by the calendar and not by when the case began: the month of
 * childcare and what is left of the benefit after an early return. A leave that
 * starts this month reaches both under a later law, so they are the shown one's,
 * and `before` is what they are until its first day.
 */
function byCalendar(args) {
  const { today, shown, ahead } = caseDay(args);
  const read = (day) => {
    const law = benefitsInForce(args.benefits, day);
    return {
      childCare: law.maternity.child_care_month_eur,
      returnPct: 100 * law.maternity.return_rate,
      year: law.effective_year,
    };
  };
  return { ...read(shown), before: ahead ? { ...read(today), from: ahead.from } : null };
}

/**
 * Maternity: the 410 days, then the year's fixed amount until the child is two.
 */
export function maternityPanel(args) {
  const paid = benefitsPay(args);
  if (!paid || paid.low) return null;
  const { law, month, net, minWage } = paid;
  const basis = basisOf(paid, "maternity");
  if (!basis) return null;
  const rule = law.maternity;
  const daily = dailyFromPay(basis, rule.rate);
  const first = maternityMonth(daily, basis, minWage);
  return {
    month,
    minWage,
    floored: first.floored,
    days: rule.days,
    daysBefore: rule.days_before_birth,
    daysAfter: rule.days - rule.days_before_birth,
    fatherDays: rule.father_days,
    fatherMonths: rule.father_insured_months,
    later: byCalendar(args),
    ...against(first.month, net),
  };
}

/**
 * Unemployment benefit.
 *
 * @param {object} args  `benefitsPay`'s, with:
 * @param {boolean} args.ownWill   the contract ended by the reader's wish, by
 *   agreement or through their fault
 * @param {boolean} args.repeat    a benefit was granted in the last three years
 * @param {number|null} args.band  which row of the years-insured table, or null
 */
export function unemploymentPanel({ ownWill, repeat, band, ...args }) {
  const paid = benefitsPay(args);
  if (!paid || paid.low) return null;
  const { law, month, net } = paid;
  const basis = basisOf(paid, "unemployment");
  if (!basis) return null;
  const rule = law.unemployment;
  // Either one alone is enough, and both together are the same four months.
  const reduced = ownWill || repeat;
  const full = unemploymentDay(basis, {
    rate: rule.rate,
    dayMin: rule.day_min_eur,
    dayMax: rule.day_max_eur,
  });
  const { daily, limit } = reduced ? { daily: rule.day_min_eur, limit: null } : full;
  const lengths = rule.duration.map((d) => d.months);
  return {
    month,
    reduced,
    daily,
    limit,
    amountsYear: law.effective_year,
    monthsMin: reduced ? rule.reduced_months : (lengths[band] ?? lengths[0]),
    monthsMax: reduced ? rule.reduced_months : (lengths[band] ?? lengths.at(-1)),
    longest: lengths.at(-1),
    ...against(averageMonth(daily, basis), net),
  };
}

/** The years-insured bands as the picker names them: over `from`, up to `to`. */
export function serviceBands(args) {
  const law = benefitsInForce(args.benefits, caseDay(args).day);
  const rows = law?.unemployment.duration ?? [];
  return rows.map((row, i) => ({
    index: i,
    from: i ? rows[i - 1].up_to_years : null,
    to: row.up_to_years,
    months: row.months,
  }));
}

/**
 * The rates the method is written from, whoever is reading: what a crawler and
 * a reader without scripts get in place of a sum.
 *
 * `netSharePct` is what is left of a pay under the ceiling, which is why sick
 * leave and maternity come to the usual take-home pay.
 */
export function benefitsRules(args) {
  const { day, shown, ahead } = caseDay(args);
  const law = benefitsInForce(args.benefits, day);
  if (!law) return null;
  const month = day.slice(0, 7);
  const step = payStep(law, month);
  return {
    ...law,
    month,
    ahead,
    later: byCalendar(args),
    laterSource: benefitsInForce(args.benefits, shown).amounts_source,
    ceiling: step.max_insurable_income_eur,
    employeePct: 100 * step.employee_rate,
    netSharePct: 100 * (1 - step.employee_rate) * (1 - step.income_tax_rate),
  };
}

const ENGLISH = [
  [/ЗБДОО (\d{4})/g, "Social Insurance Budget Act $1"],
  [/КСО/g, "Social Insurance Code"],
  [/ЗДДФЛ/g, "Personal Income Tax Act"],
  [/НЕВДПОВ/g, "Ordinance on Insurable Income"],
  [/чл\. /g, "art. "],
  [/ал\. /g, "para. "],
  [/т\. /g, "item "],
  [/ и /g, " and "],
  [/(\d)а/g, "$1a"],
  [/(\d)б/g, "$1b"],
  [/(\d)в/g, "$1v"],
];

/** An act and its articles as the payload cites them, in the page's language. */
export const provisionText = (provision, lang) =>
  lang === "bg"
    ? provision
    : ENGLISH.reduce((text, [from, to]) => text.replace(from, to), provision);
