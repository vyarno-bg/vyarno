/**
 * `/obezshteteniya/` on one sheet: a sick note, a maternity leave or a lost job,
 * at the reader's pay and at the round one the page sends.
 */
import { COPY, t } from "../content.js";
import { euro, moneyExact, periodLong, provisionText, yearText } from "../format.js";
import {
  EXAMPLE_DAYS,
  EXAMPLE_PAY,
  benefitsPay,
  benefitsRules,
  maternityPanel,
  sickPanel,
  unemploymentPanel,
} from "../view/benefits.js";
import { linesOf, sendable, sheetOf } from "../view/sheet.js";

const PATH = "/obezshteteniya/";
const cents = (x, lang) => euro(x, lang, 2);
const about = (x, lang) => `${t(COPY.benAbout, lang)} ${euro(x, lang)}`;

const TITLES = {
  sick: COPY.benSheetSick,
  maternity: COPY.benSheetMaternity,
  unemployment: COPY.benSheetOut,
};

/** What each payer pays of a sick note, named by whose day it is. */
export const sickEmployer = (sick, lang) =>
  t(sick.employerDays === 1 ? COPY.benSickEmployerOne : COPY.benSickEmployer, lang, {
    n: sick.employerDays,
  });
export const sickNoi = (sick, lang) =>
  t(sick.noiDays === 1 ? COPY.benSickNoiOne : COPY.benSickNoi, lang, { n: sick.noiDays });

/** The sum of a sick note in words: all of it, or the employer's days alone. */
export const sickSays = (sick, lang) =>
  sick.noiDays
    ? t(COPY.benSickTotal, lang, { n: sick.employerDays + sick.noiDays })
    : t(sick.employerDays === 1 ? COPY.benSickAloneOne : COPY.benSickAlone, lang, {
        n: sick.employerDays,
      });

/** How long the benefit for a lost job is paid, one length or a range. */
export const outMonths = (out, lang) =>
  out.monthsMin === out.monthsMax
    ? t(COPY.benOutMonths, lang, { n: out.monthsMin })
    : t(COPY.benOutRange, lang, { min: out.monthsMin, max: out.monthsMax });

const START = {
  sick: COPY.benStartSick,
  maternity: COPY.benStartMaternity,
  unemployment: COPY.benStartOut,
};

/** Who and when the sum is for: a full-time worker whose pay has not moved. */
export const benefitsAssumed = (law, kind, lang) =>
  t(COPY.benAssume, lang, {
    start: t(START[kind], lang, { month: periodLong(law.month, lang) }),
    n: law[kind].average_months,
  });

const CASE = {
  sick: ({ panel }, lang) => ({
    value: cents(panel.total, lang),
    says: sickSays(panel, lang),
    lines: linesOf(
      [sickEmployer(panel, lang), cents(panel.employerPay, lang)],
      panel.noiDays > 0 && [sickNoi(panel, lang), cents(panel.noiPay, lang)],
      [t(COPY.benSheetDay, lang), cents(panel.daily, lang)]
    ),
  }),
  maternity: ({ panel }, lang) => ({
    value: about(panel.benefit, lang),
    says: t(COPY.benMatFirst, lang, { days: panel.days }),
    lines: [
      [t(COPY.benMatFirst, lang, { days: panel.days }), about(panel.benefit, lang)],
      [t(COPY.benMatSecond, lang), moneyExact(panel.childCare, lang)],
    ],
  }),
  unemployment: ({ panel, law, ended, repeat, years }, lang) => ({
    value: about(panel.benefit, lang),
    says: t(COPY.benOutMonth, lang),
    asked: linesOf(
      [t(COPY.benSheetEnd, lang), t(ended === "mine" ? COPY.benSheetMine : COPY.benSheetNot, lang)],
      repeat && [
        t(COPY.benSheetRepeat, lang, { n: law.unemployment.repeat_within_years }),
        t(COPY.benSheetYes, lang),
      ],
      years && [t(COPY.benSheetYears, lang), years]
    ),
    lines: [
      [t(COPY.benOutMonth, lang), about(panel.benefit, lang)],
      [t(COPY.benSheetLong, lang), outMonths(panel, lang)],
      [t(COPY.benSheetDay, lang), cents(panel.daily, lang)],
    ],
  }),
};

/**
 * One case on one sheet, or null for a pay the page does not work out.
 *
 * @param {object} a
 * @param {"sick"|"maternity"|"unemployment"} a.kind
 * @param {object|null} a.panel  the case's own, of `view/benefits.js`
 * @param {ReturnType<typeof benefitsRules>} a.law
 * @param {ReturnType<typeof benefitsPay>} a.paid
 * @param {"net"|"gross"} a.basis  the side the pay is read on
 * @param {boolean} a.example
 * @param {string} [a.ended]   why the job ended, `mine` or `not-mine`
 * @param {boolean} [a.repeat]
 * @param {string} [a.years]   the band of years insured, in words
 * @param {"bg"|"en"} lang
 * @returns {import("../view/sheet.js").Sheet | null}
 */
export function benefitsSheet(a, lang) {
  const { kind, panel, law, paid, basis, example } = a;
  if (!panel || !law) return null;
  const { value, says, asked = [], lines } = CASE[kind](a, lang);
  const pay = moneyExact(basis === "net" ? paid.net : paid.gross, lang);
  const side = t(basis === "net" ? COPY.benPayNet : COPY.benPayGross, lang);
  const texts = [...law.sources[kind], ...(kind === "sick" ? [] : [law.amounts_source])];
  return sheetOf({
    path: PATH,
    lang,
    title: t(TITLES[kind], lang),
    example,
    value,
    says,
    asked: [[t(COPY.benPayK, lang), `${pay} ${side}`], ...asked],
    lines,
    note: benefitsAssumed(law, kind, lang),
    sources: [
      t(COPY.sheetLaw, lang, {
        y: yearText(law.effective_year),
        acts: texts.map((one) => provisionText(one.provision, lang)).join("; "),
      }),
    ],
    label: t(COPY.benKept, lang, { pay, side }),
  });
}

const SENT = {
  sick: ({ panel, pay }, lang) =>
    t(COPY.benSentSick, lang, {
      pay,
      n: panel.employerDays + panel.noiDays,
      total: cents(panel.total, lang),
      boss: cents(panel.employerPay, lang),
      noi: cents(panel.noiPay, lang),
    }),
  maternity: ({ panel, pay }, lang) =>
    t(COPY.benSentMaternity, lang, {
      pay,
      sum: euro(panel.benefit, lang),
      days: panel.days,
      then: moneyExact(panel.childCare, lang),
    }),
  unemployment: ({ panel, pay }, lang) =>
    t(COPY.benSentOut, lang, {
      pay,
      sum: euro(panel.benefit, lang),
      months: outMonths(panel, lang),
    }),
};

/**
 * What `/obezshteteniya/` sends: the open case at the page's round pay.
 *
 * @param {object|null} benefits  data.benefits
 * @param {object|null} payroll   data.payroll
 * @param {"sick"|"maternity"|"unemployment"} tab
 * @param {string} today
 * @param {"bg"|"en"} lang
 */
export function benefitsSent(benefits, payroll, tab, today, lang) {
  const now = { benefits, payroll, today, pay: EXAMPLE_PAY };
  const panel = {
    sick: () => sickPanel({ ...now, daysOff: EXAMPLE_DAYS }),
    maternity: () => maternityPanel(now),
    unemployment: () => unemploymentPanel({ ...now, ownWill: false, repeat: false, band: null }),
  }[tab]();
  if (!panel) return null;
  const paid = benefitsPay(now);
  const a = { kind: tab, panel, law: benefitsRules(now), paid, basis: "net", example: true };
  return sendable({
    path: PATH,
    // Each case is an address of its own (`fragment.js`); the page opens on the first.
    hash: tab === "sick" ? "" : `#${tab}`,
    lang,
    says: SENT[tab]({ panel, pay: moneyExact(paid.net, lang) }, lang),
    sheet: benefitsSheet({ ...a, ended: "not-mine" }, lang),
  });
}
