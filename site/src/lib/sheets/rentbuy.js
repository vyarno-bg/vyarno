/**
 * `/naem-ili-pokupka/` on one sheet: when renting and buying come out even and
 * what each leaves, for the reader's home and for the average one it sends.
 *
 * The answer's words are here because the page and the sheet say it alike.
 */
import { bankOf } from "../view/lending.js";
import { COPY, t } from "../content.js";
import { bgWith, euro, integer, number, periodLong, periodMonths } from "../format.js";
import { YEARS_DEFAULT, YEARS_MAX, rentBuyExample, rentBuyPanel } from "../view/rentbuy.js";
import { linesOf, sendable, sheetOf } from "../view/sheet.js";
import { direction } from "../words.js";

const PATH = "/naem-ili-pokupka/";

/** «с 3%», «със 7%», in the word the figure is read with. */
export const by = (x, digits, l) =>
  `${l === "bg" ? bgWith(number(x, digits, l)) : "by"} ${number(x, digits, l)}%`;
export const digitsOf = (x) => (Number.isInteger(x) ? 0 : 1);
/** Whether it is printed as nought. */
export const stays = (x) => direction(x, digitsOf(x)) === "flat";

/** An assumption as a clause: «растат с 3%», or that nothing moves. */
export const moves = (x, l, still = COPY.rbStaying) =>
  stays(x)
    ? t(still, l)
    : `${t(x > 0 ? COPY.rbUp : COPY.rbDown, l)} ${by(Math.abs(x), digitsOf(x), l)}`;

export const movesAYear = (x, l, still) =>
  stays(x) ? moves(x, l, still) : `${moves(x, l)} ${t(COPY.rbAYear, l)}`;

/** What the answer rests on, as the end of its sentence. */
export const assumed = (p, l) =>
  stays(p.pricePct) && stays(p.rentPct)
    ? t(COPY.rbIfBoth, l)
    : `${t(COPY.rbIfPrices, l)} ${movesAYear(p.pricePct, l, COPY.rbStay)}, ` +
      `${t(COPY.rbAndRents, l)} ${movesAYear(p.rentPct, l, COPY.rbStay)}.`;

export const evenAt = (p, l) => {
  const first = p.crossings[0];
  if (!first) return t(COPY.rbEvenNever, l, { max: YEARS_MAX });
  return first.year === 1 ? t(COPY.rbEvenFirst, l) : t(COPY.rbEven, l, { n: first.year });
};

const pct = (x, l) => `${number(x, 2, l)}%`;

/** What each path comes to, as the page's table has it, a figure to a line. */
function pathsOf({ renting, buying, years }, lang) {
  const after = t(COPY.rbReadAt, lang, { n: years });
  const row = (k, eur, sum) => [t(k, lang, { after }), euro(eur, lang), sum];
  return [
    row(COPY.rbSheetRentHas, renting.has, true),
    row(COPY.rbSheetRentPaid, renting.paid),
    row(COPY.rbSheetBuyHas, buying.has, true),
    row(COPY.rbHome, buying.home),
    row(COPY.rbOwed, 0 - buying.owed),
    row(COPY.rbKeeps, buying.keeps),
    row(COPY.rbSheetBuyPaid, buying.paid),
  ];
}

/**
 * The two paths on one sheet, or null while a box the answer needs is empty.
 *
 * @param {object} a
 * @param {ReturnType<typeof rentBuyPanel>} a.shown
 * @param {ReturnType<typeof rentBuyExample>} a.example  null on the reader's own
 * @param {object} a.asked  what `rentBuyPanel` was asked
 * @param {ReturnType<typeof import("../view/rentbuy.js").rentBuyBasis>} a.basis
 * @param {"bg"|"en"} lang
 * @returns {import("../view/sheet.js").Sheet | null}
 */
export function rentbuySheet({ shown, example, asked, basis }, lang) {
  if (shown.missing.length) return null;
  const { rent, rate, upkeep, savePct, commissionPct } = { ...asked, ...example };
  const first = shown.crossings[0];
  const borrows = shown.loan > 0;
  return sheetOf({
    path: PATH,
    lang,
    title: t(COPY.rbSheetTitle, lang),
    example: Boolean(example),
    value: first
      ? first.year === 1
        ? t(COPY.rbSheetFirst, lang)
        : t(COPY.rbAfter, lang, { n: first.year })
      : t(COPY.rbSheetNever, lang, { max: YEARS_MAX }),
    says: assumed(shown, lang).slice(0, -1),
    asked: linesOf(
      [t(COPY.rbRentK, lang), euro(rent, lang)],
      [t(COPY.rbPriceK, lang), euro(shown.price, lang)],
      [t(COPY.rbOwnK, lang), euro(shown.own, lang)],
      borrows && [
        t(COPY.dealSheetLoan, lang, {
          t: integer(shown.term, lang),
          r: number(rate.pct, 2, lang),
        }),
        euro(shown.payment, lang),
      ],
      commissionPct > 0 && [t(COPY.rbBrokerK, lang), pct(commissionPct, lang)],
      savePct > 0 && [t(COPY.rbSaveK, lang), pct(savePct, lang)],
      [
        t(COPY.rbSheetUpkeep, lang),
        shown.hasUpkeep ? euro(upkeep, lang) : t(COPY.rbSheetUncounted, lang),
      ],
      [t(COPY.rbSheetSelling, lang), t(COPY.rbSheetUncounted, lang)]
    ),
    lines: pathsOf(shown, lang),
    sources: linesOf(
      borrows &&
        (rate.own
          ? t(COPY.crdSheetRateOwn, lang)
          : t(COPY.crdSheetRate, lang, {
              bank: t(bankOf(basis.rate.source), lang),
              p: periodLong(basis.rate.refPeriod, lang),
            })),
      example && t(COPY.rbSheetPrice, lang, { p: periodMonths(example.period, lang) }),
      t(COPY.rbSheetDeal, lang)
    ),
    label: t(COPY.rbKept, lang, { price: euro(shown.price, lang), rent: euro(rent, lang) }),
  });
}

/**
 * What `/naem-ili-pokupka/` sends: the average home, the least of one's own
 * money, a rent equal to the payment, and prices that stay as they are.
 *
 * @param {object|null} housing  `view/market.js#newestHousing`
 * @param {ReturnType<typeof import("../view/rentbuy.js").rentBuyBasis>} basis
 * @param {string} today
 * @param {"bg"|"en"} lang
 */
export function rentbuySent(housing, basis, today, lang) {
  const example = rentBuyExample(housing, basis);
  if (!example) return null;
  const asked = {
    ...{ upkeep: null, savePct: null, commissionPct: null, pricePct: 0, rentPct: 0 },
    ...{ years: YEARS_DEFAULT, limits: basis.limits, day: today },
  };
  const shown = rentBuyPanel({ ...asked, ...example });
  if (shown.missing.length) return null;
  return sendable({
    path: PATH,
    lang,
    says: t(COPY.rbSent, lang, {
      price: euro(example.price, lang),
      rent: euro(example.rent, lang),
      even: `${evenAt(shown, lang)} ${assumed(shown, lang)}`,
    }),
    sheet: rentbuySheet({ shown, example, asked, basis }, lang),
  });
}
