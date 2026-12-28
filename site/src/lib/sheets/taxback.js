/**
 * `/za-decata/` on one sheet: what comes back for the reader's children, and the
 * act's own sums, which are the same for everybody and are what the page sends.
 */
import { COPY, t } from "../content.js";
import { integer, moneyExact, provisionText, yearText } from "../format.js";
import { reliefShown, reliefTable } from "../view/taxback.js";
import { linesOf, sendable, sheetOf } from "../view/sheet.js";

const PATH = "/za-decata/";
const ROWS = {
  c1: COPY.tbkRow1,
  c2: COPY.tbkRow2,
  c3: COPY.tbkRow3,
  disability: COPY.tbkRowDis,
};
const childrenOf = (n, lang) => t(ROWS[`c${n}`], lang);

const base = (year, lang) => ({
  path: PATH,
  lang,
  title: t(COPY.tbkSheetTitle, lang, { y: yearText(year.income_year) }),
  sources: [provisionText(year.source.provision, lang)],
});

/**
 * @param {object} a
 * @param {ReturnType<typeof import("../view/taxback.js").reliefAnswer>} a.now
 * @param {object} a.year       the row of `child_relief.years` it is for
 * @param {{children:number, disability:boolean}} a.family
 * @param {{basis:"net"|"gross", amount:number|null, months:number}} a.pay
 * @param {"bg"|"en"} lang
 * @returns {import("../view/sheet.js").Sheet | null}
 */
export function taxbackSheet({ now, year, family, pay }, lang) {
  if (!now) return null;
  const sum = (x) => moneyExact(x, lang);
  const most = (x) => t(COPY.tbkSheetUpTo, lang, { sum: sum(x) });
  const value = now.told
    ? now.limited
      ? `${t(COPY.benAbout, lang)} ${sum(now.back)}`
      : sum(now.back)
    : most(now.back);
  const kids = childrenOf(family.children, lang);
  return sheetOf({
    ...base(year, lang),
    value,
    says: t(COPY.tbkSheetSays, lang, { kids }),
    asked: linesOf(
      family.disability && [t(COPY.tbkSheetDis, lang), t(COPY.benSheetYes, lang)],
      now.told && [
        t(COPY.benPayK, lang),
        `${sum(pay.amount)} ${t(pay.basis === "net" ? COPY.salBasisNet : COPY.basisGross, lang)}`,
      ],
      now.told && [t(COPY.tbkSheetMonths, lang), integer(pay.months, lang)]
    ),
    lines: linesOf(
      [t(COPY.tbkColYear, lang), value],
      [t(COPY.tbkSheetMonth, lang), now.told ? sum(now.month) : most(now.month)],
      now.told && now.left >= 1 && [t(COPY.tbkSheetLeft, lang), sum(now.left)]
    ),
    note: t(now.told ? COPY.tbkWork2 : COPY.tbkSheetMost, lang),
    label: kids,
  });
}

/**
 * What `/za-decata/` sends: the act's sums for one, two and three children.
 *
 * @param {object|null} rules  data.taxRules
 * @param {string} today
 * @param {"bg"|"en"} lang
 */
export function taxbackSent(rules, today, lang) {
  const year = reliefShown(rules, today)?.year;
  if (!year) return null;
  const sum = (x) => moneyExact(x, lang);
  const table = reliefTable(year, rules.child_relief.income_tax_rate);
  const [one, two, most] = table.map((row) => sum(row.back));
  const { path, ...sheet } = base(year, lang);
  return sendable({
    path,
    lang,
    says: t(COPY.tbkSent, lang, { y: yearText(year.income_year), one, two, three: most }),
    sheet: {
      ...sheet,
      value: t(COPY.tbkSheetUpTo, lang, { sum: most }),
      says: t(COPY.tbkSheetSays, lang, { kids: childrenOf(3, lang) }),
      lines: table.map((row) => [
        t(ROWS[row.key], lang),
        t(COPY.tbkSheetBoth, lang, { sum: sum(row.back), month: sum(row.month) }),
      ]),
      note: t(COPY.tbkSheetMost, lang),
    },
  });
}
