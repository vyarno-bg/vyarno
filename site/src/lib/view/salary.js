/**
 * `/salary/`: one contract's pay opened out line by line, what the employer
 * pays on top of it, and the published averages a pay is read against.
 *
 * Every formula is `mirror.js`'s and most of the wiring is `payroll.js`'s and
 * `employer.js`'s. What this module decides is which payload STATE each figure
 * is computed from: the set the whole site shows on the reader's day in Sofia
 * (`payrollShown`), or, while its first day has not come and the reader asks for
 * it, the one a payslip still follows (`payRules`). A figure computed from the
 * payload as published is off by a rate from 1 January and looks right.
 *
 * Paired with `scripts/verify_view_salary.mjs`; `docs/site.md` §"`src/lib/view/`
 * — one module per subject" says which module a new derived value goes in.
 */

import { bgNetSalary, BG_CONTRIB_LINES, payrollParams, wageGap } from "../mirror.js";
import { employerCostPanel } from "./employer.js";
import {
  netsOf,
  payrollInForce,
  payrollNotice,
  payrollShown,
  payslipPanel,
  SECTOR_TOTAL_KEY,
} from "./payroll.js";
import { regionOptions, regionQuarter } from "./region.js";

const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const round2 = (x) => Math.round(x * 100) / 100;
const pct = (fraction) => 100 * fraction;

/**
 * One figure's citation as the payload carries it: the gazette issue and day
 * together or nothing. A caption reading «бр. 68 от —» is the one shape a
 * hand-edited payload could otherwise reach the page in.
 */
function cited(issue, date, url, provision) {
  if (!Number.isInteger(issue) || !isDay(date)) return null;
  return {
    issue,
    date,
    year: Number(date.slice(0, 4)),
    url: typeof url === "string" ? url : "",
    provision: typeof provision === "string" ? provision : "",
  };
}

/**
 * The acts the contribution rates stand in, each beside the worker's and the
 * employer's rate it was read for (`docs/sources/legislative.md`). The payload
 * carries no act for them: КСО reached its wording over several issues, so its
 * articles have no one address, and ЗБНЗОК sets health's 8% for its year alone.
 * A rate that moves has left its act, and is then cited to nothing.
 */
const HEALTH = { health: [0.032, 0.048] };
const CONTRIB_ACTS = Object.freeze([
  {
    act: "kso6",
    of: "social",
    rates: {
      pension: [0.0658, 0.0822],
      sicknessMaternity: [0.014, 0.021],
      unemployment: [0.004, 0.006],
    },
  },
  { act: "kso157", of: "social", rates: { pension2: [0.022, 0.028] } },
  { act: "zzo40", of: "health", rates: HEALTH },
  {
    act: "nzok2",
    of: "health",
    rates: HEALTH,
    urls: {
      2026: "https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=244981",
      2027: "https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=248406",
    },
  },
]);

/** The acts above that still set the rates in force, under what they are of. */
function contributionActs(payroll) {
  if (!payroll) return { social: [], health: [] };
  const { rates, employerRates } = payrollParams(payroll);
  const same = (a, b) => Math.abs((a ?? NaN) - b) < 1e-9;
  const year = payroll.effective_year;
  const holds = ({ urls, rates: read }) =>
    (!urls || urls[year]) &&
    Object.entries(read).every(
      ([line, [worker, employer]]) =>
        same(rates[line], worker) && same(employerRates[line], employer)
    );
  const of = (what) =>
    CONTRIB_ACTS.filter((a) => a.of === what && holds(a)).map(({ act, urls }) => ({
      act,
      year: urls ? year : null,
      url: urls?.[year] ?? "",
    }));
  return { social: of("social"), health: of("health") };
}

/**
 * Which act each figure on the page is printed in, from the payload in force.
 *
 * **A figure is cited to its own act or to none.** The entry's gazette pair is
 * the one ЗБДОО came out in, which prints the insurance ceiling and not the tax
 * or the minimum wage: a reader who opened it for either would find the page
 * wrong about its own source. So only the ceiling falls back to it. ТЗПБ is the
 * one figure read out of the gazette rather than transcribed, so it carries its
 * appendix and its own permalink, or no citation at all.
 *
 * @param {object|null} payroll  a payroll payload, already resolved to a day
 * @returns {{ceiling: object|null, minWage: object|null, incomeTax: object|null,
 *   relief: object|null, workAccident: object|null, social: Array<object>, health: Array<object>}}
 */
export function salaryCitations(payroll) {
  const p = payroll ?? {};
  const own = (src) =>
    cited(src?.gazette_issue, src?.gazette_date, src?.source_url, src?.provision);
  const wa = p.work_accident ?? {};
  return {
    ceiling:
      own(p.max_insurable_income_source) ??
      cited(p.gazette_issue, p.gazette_date, p.source_url, ""),
    minWage: own(p.min_wage_gross_source),
    incomeTax: own(p.income_tax_rate_source),
    relief: own(p.tax_relief_source),
    workAccident:
      wa.appendix && wa.source_url
        ? cited(wa.gazette_issue, wa.gazette_date, wa.source_url, wa.appendix)
        : null,
    ...contributionActs(payroll),
  };
}

/**
 * The source line under each table: what is cited, with the acts it is in.
 * Said figure by figure, because three acts under one table and no word on
 * which is whose is how a figure ends up beside an act that never set it.
 *
 * @param {ReturnType<typeof salaryCitations>} cites
 */
export function salarySources(cites) {
  const { social, health } = cites;
  const line = (entries) =>
    Object.entries(entries)
      .map(([of, acts]) => ({ of, acts: acts.filter(Boolean) }))
      .filter((e) => e.acts.length);
  return {
    payslip: line({
      social,
      health,
      ceiling: [cites.ceiling],
      tax: [cites.incomeTax],
      relief: [cites.relief],
    }),
    employer: line({ social, health, accident: [cites.workAccident] }),
  };
}

/**
 * The payroll of a reader who has lost 50% or more of their working capacity by
 * a decision in force (ЗДДФЛ чл. 18): each printed set, with what comes off its
 * own year's taxable base every month. Without `on` it is the payload untouched.
 *
 * **On the payload, so every figure of the reader's follows it at once**, the
 * payslip, the flip and what January changes. The published averages are other
 * people's pay and are never handed this one.
 *
 * @param {object} args
 * @param {object|null} args.payroll  data.payroll (payroll.json), unmodified
 * @param {Array<object>|undefined} args.relief  data.taxRules.disability_relief
 * @param {boolean} args.on  the reader says it is theirs
 */
export function payrollWithRelief({ payroll, relief, on }) {
  if (!on || !payroll) return payroll;
  const withIt = (set) => {
    const row = (relief ?? []).filter((r) => r.from_income_year <= set.effective_year).at(-1);
    return row
      ? { ...set, tax_relief_month_eur: row.month_eur, tax_relief_source: row.source }
      : set;
  };
  return { ...withIt(payroll), ...(payroll.next ? { next: withIt(payroll.next) } : {}) };
}

/** The day before `day`, as "YYYY-MM-DD". */
const eveOf = (day) => new Date(Date.parse(day) - 86400000).toISOString().slice(0, 10);

/** The set a payslip still follows today, with nothing dated ahead left in it. */
function setInForce(payroll, today) {
  const { next: _next, ...now } = payrollInForce(payroll, today);
  return now;
}

/**
 * Which of two printed sets the page works with, while there are two: the next
 * one, which the whole site shows, or the one a payslip still follows.
 *
 * **The choice is made here once, by handing the page a payload.** Every
 * function below takes that `payroll` with the same `today`, so no table can be
 * left on the other year. `rules` is null from the set's first day on, and the
 * switch and its sentence go with it.
 *
 * @param {object} args
 * @param {object|null} args.payroll  data.payroll (payroll.json), unmodified
 * @param {string} [args.today]  `view/freshness.js#sofiaDay`, "" at build
 * @param {boolean} [args.old]  the reader asked for the set still in force
 * @returns {{payroll: object|null, rules: null | {from: string, until: string,
 *   years: {next: number, now: number}, old: boolean}}}
 */
export function payRules({ payroll, today = "", old = false }) {
  const { ahead } = payrollNotice(payroll, today);
  if (!ahead || !payroll.next) return { payroll, rules: null };
  const now = setInForce(payroll, today);
  return {
    payroll: old ? now : payroll,
    rules: {
      from: ahead.from,
      until: eveOf(ahead.from),
      years: { next: payroll.next.effective_year, now: now.effective_year },
      old,
    },
  };
}

/**
 * What the next set changes for one contract: its take-home under both, as the
 * page prints each, and why where the ceiling alone is the reason.
 *
 * **The same gross under both sets, and never the same net**: the contract is
 * what stays as it is over 1 January. A pay between the two minimum wages is
 * the exception, because no full-time contract can stay there, so it is
 * answered with the minimum wage itself.
 *
 * @param {object} args
 * @param {object|null} args.payroll  data.payroll (payroll.json), unmodified
 * @param {string} [args.today]  `view/freshness.js#sofiaDay`, "" at build
 * @param {number|null|undefined} args.gross  the contract, EUR a month
 * @returns {null | {kind: 'same'|'more'|'less'|'cap'|'minWage', gross: number,
 *   diff: number, from: string, caps: {now: number, next: number}}}
 */
export function rulesChange({ payroll, today = "", gross }) {
  const { rules } = payRules({ payroll, today });
  if (!rules || !(gross > 0)) return null;
  const [now, next] = [setInForce(payroll, today), payrollShown(payroll, today)];
  const net = (set, amount) => slipOf(set, { basis: "gross", amounts: [amount] }).net;
  const [was, will] = [payrollParams(now), payrollParams(next)];
  const said = { from: rules.from, caps: { now: was.maxInsurable, next: will.maxInsurable } };

  const [low, high] = [was.minWageGross, will.minWageGross];
  if (low < high && gross >= low && gross <= high) {
    return { ...said, kind: "minWage", gross: high, diff: round2(net(next, high) - net(now, low)) };
  }
  const diff = round2(net(next, gross) - net(now, gross));
  const ratesHold =
    was.totalEmployeeRate === will.totalEmployeeRate && was.incomeTaxRate === will.incomeTaxRate;
  const kind = !diff ? "same" : diff > 0 ? "more" : ratesHold ? "cap" : "less";
  return { ...said, kind, gross, diff: Math.abs(diff) };
}

/**
 * The rates themselves, with nobody's pay in them: what the page serves before
 * a figure is typed and what a crawler reads.
 *
 * `today` is "" at build, which reads the payload on its own date
 * (`payrollShown`), the way `/how/` prints the same rates.
 *
 * @param {object} args
 * @param {object|null} args.payroll  data.payroll (payroll.json), unmodified
 * @param {string} [args.today]  `view/freshness.js#sofiaDay`, "" at build
 */
export function salaryRates({ payroll, today = "" }) {
  const now = payrollShown(payroll, today);
  const params = payrollParams(now);
  return {
    year: Number.isInteger(now?.effective_year) ? now.effective_year : null,
    lines: BG_CONTRIB_LINES.map((key) => ({
      key,
      employeePct: pct(params.rates[key] ?? 0),
      employerPct: pct(params.employerRates[key] ?? 0),
    })),
    employeeTotalPct: pct(params.totalEmployeeRate),
    employerTotalPct: pct(params.totalEmployerRate),
    incomeTaxRatePct: pct(params.incomeTaxRate),
    workAccident: { minPct: pct(params.workAccident.min), maxPct: pct(params.workAccident.max) },
    maxInsurable: params.maxInsurable,
    minWage: params.minWageGross,
    cites: salaryCitations(now),
  };
}

/**
 * One contract's payslip, then what the employer pays on top of it.
 *
 * **One contract, because the insurance ceiling is one contract's.** The page
 * asks for one pay and itemises one; a household belongs on `/`, where
 * `bgHouseholdPayroll` keeps each contract under its own ceiling.
 *
 * **The employer's side is computed on the payslip's own gross**, the cent
 * figure the reader sees above it, rather than on a second inversion of a typed
 * net. `bgPayslipFromNet` picks whichever neighbouring cent pays the typed net
 * back exactly, and `bgGrossFromNet` does not, so two inversions could put the
 * two tables a cent apart over the same contract.
 *
 * **Every amount is cents and every total is the sum of the cents above it**,
 * the rule `bgPayrollBreakdown` keeps for the worker's side: a labour cost
 * rounded on its own can sit a cent off the column it totals, and that column
 * is what a reader checks against a payslip.
 *
 * @param {object} args
 * @param {object|null} args.payroll  data.payroll (payroll.json), unmodified
 * @param {string} [args.today]  `view/freshness.js#sofiaDay`, "" at build
 * @param {{basis:'net'|'gross', amounts:Array<number|null|undefined>}} args.pay
 *   the first amount is the contract; the rest are ignored
 * @returns {null | object} null until a positive amount is typed
 */
export function salaryPayslip({ payroll, today = "", pay }) {
  return slipOf(payrollShown(payroll, today), pay);
}

/** `salaryPayslip` over a payload already resolved to a day. */
function slipOf(now, pay) {
  const one = { basis: pay?.basis === "gross" ? "gross" : "net", amounts: [pay?.amounts?.[0]] };
  const slip = payslipPanel({ payroll: now, pay: one })?.earners?.[0];
  if (!slip) return null;

  const cost = employerCostPanel({ payroll: now, pay: { basis: "gross", amounts: [slip.gross] } });
  const e = cost.earners[0];
  const social = round2(e.employerSocial);
  const accidentLow = round2(e.accidentLow);
  const accidentHigh = round2(e.accidentHigh);

  return {
    basis: one.basis,
    year: slip.effectiveYear,
    gross: slip.gross,
    insurableBase: slip.insurableBase,
    insuranceCapped: slip.insuranceCapped,
    maxInsurable: slip.maxInsurable,
    lines: slip.lines,
    insurance: slip.insurance,
    employeeRatePct: pct(payrollParams(now).totalEmployeeRate),
    taxable: slip.taxable,
    relief: slip.relief,
    reliefTax: round2(round2((slip.taxable * slip.incomeTaxRatePct) / 100) - slip.tax),
    incomeTaxRatePct: slip.incomeTaxRatePct,
    tax: slip.tax,
    totalDeductions: slip.totalDeductions,
    effectiveRatePct: slip.effectiveRatePct,
    net: slip.net,
    employer: {
      ratePct: cost.employerRatePct,
      social,
      ambiguous: cost.ambiguous,
      accidentMinPct: pct(cost.workAccident.min),
      accidentMaxPct: pct(cost.workAccident.max),
      accidentLow,
      accidentHigh,
      labourCostLow: round2(slip.gross + social + accidentLow),
      labourCostHigh: round2(slip.gross + social + accidentHigh),
      // What reaches the worker out of what the job costs. The dearer end of
      // ТЗПБ leaves the smaller share, so the ends cross over.
      netShareLowPct: 100 - e.wedgePctHigh,
      netShareHighPct: 100 - e.wedgePctLow,
    },
  };
}

/**
 * The same contract in the other basis, for the moment the reader flips the
 * toggle: the box takes the payslip's own counterpart figure.
 *
 * Not `payroll.js#convertPay`, which rounds the full-precision inverse and can
 * land a cent away from the gross the payslip prints. The figure the reader
 * just read is the one they expect to see in the box, and typing it back has
 * to pay the net they started from (`verify_net_salary.mjs` holds that).
 *
 * @returns {{basis:'net'|'gross', amounts:Array<number|null>}}
 */
export function salaryFlip({ payroll, today = "", pay }) {
  const to = pay?.basis === "gross" ? "net" : "gross";
  const slip = salaryPayslip({ payroll, today, pay });
  return { basis: to, amounts: [slip ? (to === "gross" ? slip.gross : slip.net) : null] };
}

/**
 * The two figures a tap can put in the box, each a published number with its
 * source: the minimum wage of the law in force on the reader's day, and НСИ's
 * all-activities average gross as printed. Neither is a starting value (P7):
 * nothing is in the box until the reader taps one. The insurance ceiling is not
 * a third: it is nobody's pay, and the payslip's own sentence says what it does.
 *
 * Each is read off the payload's own field, so a payload missing one drops that
 * button rather than offering `payrollParams`' offline fallback as the law.
 *
 * `net` is what that gross pays on the same day, so the minimum wage's answer
 * is on its button and nobody has to tap to read it.
 *
 * @param {object} args
 * @param {object|null} args.payroll  data.payroll (payroll.json), unmodified
 * @param {object|null} args.sectorSalary  data.sectorSalary (sector_salary.json)
 * @param {string} [args.today]  `view/freshness.js#sofiaDay`, "" at build
 * @returns {Array<{key:'minWage'|'average', gross:number, net:number,
 *   year:number|null, cite:object|null, refPeriod:string, isPreliminary:boolean, sourceUrl:string,
 *   sourceUrlBg:string}>}
 */
export function salaryPresets({ payroll, sectorSalary, today = "" }) {
  const now = payrollShown(payroll, today);
  const cites = salaryCitations(now);
  const year = Number.isInteger(now?.effective_year) ? now.effective_year : null;
  const total = (Array.isArray(sectorSalary?.sectors) ? sectorSalary.sectors : []).find(
    (s) => s?.en_name === SECTOR_TOTAL_KEY
  );
  return [
    {
      key: "minWage",
      gross: Number(now?.min_wage_gross_eur),
      year,
      cite: cites.minWage,
      refPeriod: "",
      isPreliminary: false,
      sourceUrl: "",
      sourceUrlBg: "",
    },
    {
      key: "average",
      gross: Number(total?.value_eur),
      year: null,
      cite: null,
      refPeriod: String(sectorSalary?.ref_period ?? ""),
      isPreliminary: Boolean(sectorSalary?.is_preliminary),
      sourceUrl: String(sectorSalary?.source_url ?? ""),
      sourceUrlBg: String(sectorSalary?.source_url_bg ?? sectorSalary?.source_url ?? ""),
    },
  ]
    .filter((p) => Number.isFinite(p.gross) && p.gross > 0)
    .map((p) => ({ ...p, net: slipOf(now, { basis: "gross", amounts: [p.gross] })?.net ?? 0 }));
}

/**
 * What the page works out: the reader's pay once there is one, and until then
 * НСИ's all-activities average, so the tool never opens onto a blank.
 *
 * **The box stays empty either way** (P7): `example` carries the published
 * gross and its period for the label that says whose pay this is, and is null
 * the moment an amount is typed. With no average in the payload there is no
 * example, because the one gross left to show would be ours.
 *
 * @param {object} args
 * @param {object|null} args.payroll  data.payroll (payroll.json), unmodified
 * @param {object|null} args.sectorSalary  data.sectorSalary (sector_salary.json)
 * @param {string} [args.today]  `view/freshness.js#sofiaDay`, "" at build
 * @param {{basis:'net'|'gross', amounts:Array<number|null|undefined>}} args.pay
 * @returns {{slip: ReturnType<typeof salaryPayslip>,
 *   example: null | ReturnType<typeof salaryPresets>[number]}}
 */
export function salaryShown({ payroll, sectorSalary, today = "", pay }) {
  const own = salaryPayslip({ payroll, today, pay });
  if (own) return { slip: own, example: null };
  const average =
    salaryPresets({ payroll, sectorSalary, today }).find((p) => p.key === "average") ?? null;
  const slip = average
    ? salaryPayslip({ payroll, today, pay: { basis: "gross", amounts: [average.gross] } })
    : null;
  return { slip, example: slip ? average : null };
}

/**
 * The minimum wage and its net under the law in force on `today`, or null:
 * the first of `/salary/`'s buttons, and the salary tile's figure
 * (`view/nav.js`), so a reader who taps the tile finds its digits.
 *
 * @param {object} args
 * @param {object|null} args.payroll  data.payroll (payroll.json), unmodified
 * @param {string} [args.today]  `view/freshness.js#sofiaDay`, "" at build
 * @returns {{gross: number, net: number}|null}
 */
export function minimumWageNet({ payroll, today = "" }) {
  const min = salaryPresets({ payroll, sectorSalary: null, today }).find(
    (p) => p.key === "minWage"
  );
  return min?.net > 0 ? { gross: min.gross, net: min.net } : null;
}

/**
 * Percentages of `parts` that sum to exactly 100 at one decimal: each is
 * rounded down and the tenths left over go to the largest remainders. Rounded
 * one by one, four shares can print 99.9 or 100.1 under a bar that is whole.
 *
 * @param {number[]} parts  non-negative amounts
 * @returns {number[]}
 */
function tenthsOf(parts) {
  const total = parts.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return parts.map(() => 0);
  const raw = parts.map((x) => (x / total) * 1000);
  const floor = raw.map(Math.floor);
  let left = 1000 - floor.reduce((a, b) => a + b, 0);
  const order = raw.map((x, i) => [x - floor[i], i]).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (left <= 0) break;
    floor[i] += 1;
    left -= 1;
  }
  return floor.map((x) => x / 10);
}

/**
 * What the job costs, split four ways, and the pay it is split from, for a
 * month or for `months` of them.
 *
 * **Drawn at the cheap end of ТЗПБ**, the end the employer's table starts at,
 * with the dear end carried alongside so the page can say the range in words:
 * a bar has one length, and the 0.4–1.1% spread is a fact about the firm, not
 * about this pay. The four parts are cents and sum to the labour cost exactly,
 * because net, tax and the worker's contributions are the payslip's own and
 * the employer's are its own social plus ТЗПБ. In the order the money leaves:
 * contributions first, then the tax on what is left, then what comes on top.
 *
 * A year is twelve months of the same payslip, every cent times twelve, so the
 * yearly figures add up as the monthly ones do. It is what a contract at that
 * pay comes to in a year, not an annual tax return.
 *
 * @param {null | ReturnType<typeof salaryPayslip>} slip
 * @param {number} [months]  1 for a month, 12 for a year
 */
export function salarySplit(slip, months = 1) {
  if (!slip) return null;
  const m = (x) => round2(x * months);
  const e = slip.employer;
  const parts = [
    { key: "net", amount: slip.net },
    { key: "employee", amount: slip.insurance },
    { key: "tax", amount: slip.tax },
    { key: "employer", amount: round2(e.social + e.accidentLow) },
  ];
  const shares = tenthsOf(parts.map((p) => p.amount));
  return {
    months,
    net: m(slip.net),
    gross: m(slip.gross),
    // Out of every 100 € the employer pays, in whole euro at both ends of ТЗПБ.
    netOf100: [Math.round(e.netShareLowPct), Math.round(e.netShareHighPct)],
    labourCost: m(e.labourCostLow),
    labourCostHigh: m(e.labourCostHigh),
    employerHigh: m(round2(e.social + e.accidentHigh)),
    accidentMinPct: e.accidentMinPct,
    accidentMaxPct: e.accidentMaxPct,
    parts: parts.map((p, i) => ({ key: p.key, amount: m(p.amount), sharePct: shares[i] })),
  };
}

/**
 * The published averages by област and by economic activity, each with our
 * conversion to net and, once a pay is typed, how it sits against each.
 *
 * **The gross is НСИ's cell and the net is ours**, `bgNetSalary` under the law
 * in force, so the page labels the column as our conversion. It is not "the
 * average net": contributions stop at the ceiling, so the net of an average
 * gross is not the average of anybody's net. `docs/legal.md` §НСИ is why every
 * gross here is selected (`regionQuarter`, a row's own `value_eur`) and never
 * averaged.
 *
 * **Net against net**, as the calculator compares (`payroll.js#regionGap`):
 * the reader's figure goes through `netsOf`, which takes either basis. A reader
 * with a tax relief is compared at what their contract pays without it, because
 * the average beside them has none.
 *
 * Областите alphabetically in the reader's language, as the calculator's
 * picker lists them, and the activities in НСИ's own order with their
 * all-activities row first, as НСИ print it. The page reorders both by whichever
 * column the reader asks for (`sort.js`); the order here is what a tie keeps.
 *
 * @param {object} args
 * @param {object|null} args.regionSalary  data.regionSalary (region_salary.json)
 * @param {object|null} args.sectorSalary  data.sectorSalary (sector_salary.json)
 * @param {object|null} args.payroll  data.payroll (payroll.json), unmodified
 * @param {object|null} [args.own]  the reader's own payroll (`payrollWithRelief`)
 * @param {string} [args.today]  `view/freshness.js#sofiaDay`, "" at build
 * @param {{basis:'net'|'gross', amounts:Array<number|null|undefined>}} [args.pay]
 * @param {'bg'|'en'} args.lang  which language the областите are sorted in
 */
export function salaryAverages({
  regionSalary,
  sectorSalary,
  payroll,
  own = payroll,
  today = "",
  pay = null,
  lang,
}) {
  const now = payrollShown(payroll, today);
  const params = payrollParams(now);
  const typed = { basis: pay?.basis, amounts: [pay?.amounts?.[0]] };
  const contract =
    own === payroll
      ? typed
      : { basis: "gross", amounts: [salaryPayslip({ payroll: own, today, pay })?.gross] };
  const mine = pay ? netsOf(contract, now)[0] : null;
  const row = (gross) => {
    const net = bgNetSalary(gross, params).net;
    return { gross, net, gap: mine ? wageGap(mine, net) : null };
  };

  const regions = regionOptions(regionSalary, null, lang)
    .map(({ code, name }) => ({ code, name, quarter: regionQuarter(regionSalary, code) }))
    .filter(({ quarter }) => quarter.value > 0)
    .map(({ code, name, quarter }) => ({ code, name, ...row(quarter.value) }));

  const sectorRows = Array.isArray(sectorSalary?.sectors) ? sectorSalary.sectors : [];
  const sectors = sectorRows
    .filter((s) => s?.en_name && s?.bg_name && Number(s.value_eur) > 0)
    .map((s) => ({
      key: String(s.en_name),
      bg: String(s.bg_name),
      en: String(s.en_name),
      total: String(s.en_name) === SECTOR_TOTAL_KEY,
      ...row(Number(s.value_eur)),
    }))
    .sort((a, b) => Number(b.total) - Number(a.total));

  const meta = (payload) => ({
    refPeriod: String(payload?.ref_period ?? ""),
    isPreliminary: Boolean(payload?.is_preliminary),
    // One link per language edition, because the labels differ between them:
    // the link has to land on the file the row's label came from.
    sourceUrl: String(payload?.source_url ?? ""),
    sourceUrlBg: String(payload?.source_url_bg ?? payload?.source_url ?? ""),
  });

  return {
    year: Number.isInteger(now?.effective_year) ? now.effective_year : null,
    regions: { rows: regions, ...meta(regionSalary) },
    sectors: { rows: sectors, ...meta(sectorSalary) },
  };
}
