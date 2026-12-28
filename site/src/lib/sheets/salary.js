/** `/salary/`'s payslip on one sheet: the reader's own, and the average it sends. */
import { COPY, t } from "../content.js";
import { euro, moneyExact, number, periodMonths, yearText } from "../format.js";
import { round2 } from "../mirror.js";
import { salaryRates, salaryShown, salarySplit } from "../view/salary.js";
import { linesOf, sendable, sheetOf } from "../view/sheet.js";

/** What each contribution on a payslip pays for, in the page's words. */
export const PAY_LINES = {
  pension: COPY.salLinePension,
  pension2: COPY.salLinePension2,
  sicknessMaternity: COPY.salLineSickness,
  unemployment: COPY.salLineUnemp,
  health: COPY.salLineHealth,
};

const cents = (x, lang) => euro(x, lang, 2);

/** The payslip as the page prints it, for `months` of them, as `salarySplit` is. */
function payRows({ slip, rates, months }, lang) {
  const at = (label, pct) => `${label} (${number(pct, 2, lang)}%)`;
  const sum = (x) => cents(round2(x * months), lang);
  return [
    [t(COPY.salRowGross, lang), sum(slip.gross)],
    ...rates.lines.map((line, i) => [
      at(t(PAY_LINES[line.key], lang), line.employeePct),
      sum(slip.lines[i].amount),
    ]),
    [t(COPY.salRowInsurance, lang), sum(slip.insurance), true],
    [at(t(COPY.salRowTax, lang), rates.incomeTaxRatePct), sum(slip.tax)],
    [t(COPY.salRowDeduct, lang), sum(slip.totalDeductions), true],
    [t(COPY.salRowNet, lang), sum(slip.net), true],
  ];
}

/**
 * One pay on one sheet: the reader's, or the average while the box is empty.
 *
 * @param {object} a
 * @param {ReturnType<typeof import("../view/salary.js").salaryPayslip>} a.slip
 * @param {ReturnType<typeof import("../view/salary.js").salaryRates>} a.rates
 * @param {{refPeriod: string}|null} [a.example]
 * @param {number} [a.months]  1 for a month, 12 for a year
 * @param {"bg"|"en"} lang
 * @returns {import("../view/sheet.js").Sheet | null}
 */
export function salarySheet({ slip, rates, example = null, months = 1 }, lang) {
  if (!slip) return null;
  const total = salarySplit(slip, months);
  const fromNet = slip.basis === "net";
  const per = t(months === 12 ? COPY.salPerYear : COPY.salPerMonth, lang);
  const says = t(fromNet ? COPY.salSheetGross : COPY.salSheetNet, lang, {
    gross: moneyExact(total.gross, lang),
    net: moneyExact(total.net, lang),
    // A net the relief is in is nobody else's net, so the line under it says so.
    per: slip.relief > 0 ? `${per} ${t(COPY.salWithTelk, lang)}` : per,
  });
  return sheetOf({
    path: "/salary/",
    lang,
    title: t(fromNet ? COPY.salSheetTitleGross : COPY.salSheetTitleNet, lang),
    example: Boolean(example),
    value: cents(fromNet ? total.gross : total.net, lang),
    says,
    asked: linesOf(
      slip.relief > 0 && [t(COPY.salSheetTelk, lang), cents(round2(slip.relief * months), lang)]
    ),
    lines: payRows({ slip, rates, months }, lang),
    sources: linesOf(
      t(COPY.sheetPayLaw, lang, { y: yearText(rates.year) }),
      example && t(COPY.salSheetAverage, lang, { p: periodMonths(example.refPeriod, lang) })
    ),
    label: says,
  });
}

/**
 * What `/salary/` sends: НСИ's average wage under everybody's law.
 *
 * @param {object|null} payroll       data.payroll, without the reader's relief
 * @param {object|null} sectorSalary  data.sectorSalary
 * @param {string} today
 * @param {"bg"|"en"} lang
 */
export function salarySent(payroll, sectorSalary, today, lang) {
  const { slip, example } = salaryShown({ payroll, sectorSalary, today, pay: null });
  if (!example) return null;
  return sendable({
    path: "/salary/",
    lang,
    says: t(COPY.salSent, lang, {
      gross: moneyExact(slip.gross, lang),
      net: cents(slip.net, lang),
      p: periodMonths(example.refPeriod, lang),
    }),
    sheet: salarySheet({ slip, rates: salaryRates({ payroll, today }), example }, lang),
  });
}
