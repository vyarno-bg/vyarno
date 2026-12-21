/**
 * `/salary/`: one contract's pay opened out line by line, what the employer
 * pays on top of it, and the published averages a pay is read against.
 *
 * Every formula is `mirror.js`'s and most of the wiring is `payroll.js`'s and
 * `employer.js`'s. What this module decides is which payload STATE each figure
 * is computed from: the law in force on the reader's day in Sofia
 * (`payrollInForce`), for the payslip, the employer's side and the net column of
 * the averages, because a figure computed from the payload as published is off
 * by a rate from 1 January and looks right.
 *
 * Paired with `scripts/verify_view_salary.mjs`; `docs/site.md` §"`src/lib/view/`
 * — one module per subject" says which module a new derived value goes in.
 */

import { bgNetSalary, BG_CONTRIB_LINES, payrollParams, wageGap } from "../mirror.js";
import { employerCostPanel } from "./employer.js";
import { netsOf, payrollInForce, payslipPanel, SECTOR_TOTAL_KEY } from "./payroll.js";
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
 * Which act each rate on the page is printed in, from the payload in force.
 *
 * **A figure's own citation wins over the set's.** The payload carries one for
 * the insurance ceiling and, once a decree has moved it ahead of its year, for
 * the minimum wage; every other rate is cited to the act that published the
 * set, which is how `/how/` cites the same four figures. ТЗПБ is the one
 * figure read out of the gazette rather than transcribed, so it carries its
 * appendix and its own permalink, or no citation at all.
 *
 * @param {object|null} payroll  a payroll payload, already resolved to a day
 * @returns {{set: object|null, ceiling: object|null, minWage: object|null,
 *            workAccident: object|null}}
 */
export function salaryCitations(payroll) {
  const p = payroll ?? {};
  const set = cited(p.gazette_issue, p.gazette_date, p.source_url, "");
  const own = (src) =>
    cited(src?.gazette_issue, src?.gazette_date, src?.source_url, src?.provision);
  const wa = p.work_accident ?? {};
  return {
    set,
    ceiling: own(p.max_insurable_income_source) ?? set,
    minWage: own(p.min_wage_gross_source) ?? set,
    workAccident:
      wa.appendix && wa.source_url
        ? cited(wa.gazette_issue, wa.gazette_date, wa.source_url, wa.appendix)
        : null,
  };
}

/**
 * The rates themselves, with nobody's pay in them: what the page serves before
 * a figure is typed and what a crawler reads.
 *
 * `today` is "" at build, which leaves the payload as published; the reader's
 * own day moves it onto `next` or a dated decree from midnight on, the way
 * `/how/` prints the same rates.
 *
 * @param {object} args
 * @param {object|null} args.payroll  data.payroll (payroll.json), unmodified
 * @param {string} [args.today]  `view/freshness.js#sofiaDay`, "" at build
 */
export function salaryRates({ payroll, today = "" }) {
  const now = payrollInForce(payroll, today);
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
  const now = payrollInForce(payroll, today);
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
 * The three figures a tap can put in the box, each a published number with
 * its source: the minimum wage and the insurance ceiling of the law in force on
 * the reader's day, and НСИ's all-activities average gross as printed. None is
 * a starting value (P7): nothing is in the box until the reader taps one.
 *
 * Each is read off the payload's own field, so a payload missing one drops that
 * button rather than offering `payrollParams`' offline fallback as the law.
 *
 * @param {object} args
 * @param {object|null} args.payroll  data.payroll (payroll.json), unmodified
 * @param {object|null} args.sectorSalary  data.sectorSalary (sector_salary.json)
 * @param {string} [args.today]  `view/freshness.js#sofiaDay`, "" at build
 * @returns {Array<{key:'minWage'|'average'|'ceiling', gross:number, year:number|null,
 *   cite:object|null, refPeriod:string, isPreliminary:boolean, sourceUrl:string,
 *   sourceUrlBg:string}>}
 */
export function salaryPresets({ payroll, sectorSalary, today = "" }) {
  const now = payrollInForce(payroll, today);
  const cites = salaryCitations(now);
  const year = Number.isInteger(now?.effective_year) ? now.effective_year : null;
  const total = (Array.isArray(sectorSalary?.sectors) ? sectorSalary.sectors : []).find(
    (s) => s?.en_name === SECTOR_TOTAL_KEY
  );
  const law = { year, refPeriod: "", isPreliminary: false, sourceUrl: "", sourceUrlBg: "" };
  return [
    { key: "minWage", gross: Number(now?.min_wage_gross_eur), ...law, cite: cites.minWage },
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
    { key: "ceiling", gross: Number(now?.max_insurable_income_eur), ...law, cite: cites.ceiling },
  ].filter((p) => Number.isFinite(p.gross) && p.gross > 0);
}

/**
 * The minimum wage and its net under the law in force on `today`, or null:
 * the line `/salary/` opens with under its buttons, and the salary tile's
 * figure (`view/nav.js`), so a reader who taps the tile finds its digits.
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
  if (!min) return null;
  const slip = salaryPayslip({ payroll, today, pay: { basis: "gross", amounts: [min.gross] } });
  return slip?.net > 0 ? { gross: min.gross, net: slip.net } : null;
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
 * What the job costs, split four ways, and the three headline figures, for a
 * month or for `months` of them.
 *
 * **Drawn at the cheap end of ТЗПБ**, the end the employer's table starts at,
 * with the dear end carried alongside so the page can say the range in words:
 * a bar has one length, and the 0.4–1.1% spread is a fact about the firm, not
 * about this pay. The four parts are cents and sum to the labour cost exactly,
 * because net, tax and the worker's contributions are the payslip's own and
 * the employer's are its own social plus ТЗПБ.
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
    { key: "tax", amount: slip.tax },
    { key: "employee", amount: slip.insurance },
    { key: "employer", amount: round2(e.social + e.accidentLow) },
  ];
  const shares = tenthsOf(parts.map((p) => p.amount));
  return {
    months,
    net: m(slip.net),
    gross: m(slip.gross),
    deductions: m(slip.totalDeductions),
    effectiveRatePct: slip.effectiveRatePct,
    labourCost: m(e.labourCostLow),
    labourCostHigh: m(e.labourCostHigh),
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
 * the reader's figure goes through `netsOf`, which takes either basis.
 *
 * Областите alphabetically in the reader's language, as the calculator's
 * picker lists them, and the activities in НСИ's own order with their
 * all-activities row first, as НСИ print it. Sorted by wage, either table
 * would be a league table, which is a claim neither publisher makes.
 *
 * @param {object} args
 * @param {object|null} args.regionSalary  data.regionSalary (region_salary.json)
 * @param {object|null} args.sectorSalary  data.sectorSalary (sector_salary.json)
 * @param {object|null} args.payroll  data.payroll (payroll.json), unmodified
 * @param {string} [args.today]  `view/freshness.js#sofiaDay`, "" at build
 * @param {{basis:'net'|'gross', amounts:Array<number|null|undefined>}} [args.pay]
 * @param {'bg'|'en'} args.lang  which language the областите are sorted in
 */
export function salaryAverages({
  regionSalary,
  sectorSalary,
  payroll,
  today = "",
  pay = null,
  lang,
}) {
  const now = payrollInForce(payroll, today);
  const params = payrollParams(now);
  const own = pay ? netsOf({ basis: pay.basis, amounts: [pay.amounts?.[0]] }, now)[0] : null;
  const row = (gross) => {
    const net = bgNetSalary(gross, params).net;
    return { gross, net, gap: own ? wageGap(own, net) : null };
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
