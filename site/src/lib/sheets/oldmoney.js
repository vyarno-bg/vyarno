/**
 * `/inflacia/` on one sheet: the reader's sum in today's money, and the round
 * one the page sends, for the year they are looking at.
 */
import { COPY, t } from "../content.js";
import { amountText, euro, integer, number, periodLong, yearText } from "../format.js";
import { ROUND_SUM, moneyDigits, oldMoney, priceDigits } from "../view/oldmoney.js";
import { divisionRateState } from "../view/basket.js";
import { sendable, sheetOf } from "../view/sheet.js";

const PATH = "/inflacia/";
const money = (x, lang) => euro(x, lang, moneyDigits(x));

/** The sum as it was typed: «300», «12,50». */
export const asTyped = (x, lang) => (Number.isInteger(x) ? integer(x, lang) : amountText(x, lang));

// A month into a year the two readings can print one index.
const MOVED = { up: COPY.omUp, down: COPY.omDown, flat: COPY.omFlat };

/** Which way prices went since, and how far, in a sentence. */
export const movedSince = (pct, lang) =>
  t(MOVED[divisionRateState(pct)], lang, { p: number(Math.abs(pct), priceDigits(pct), lang) });

/**
 * @param {ReturnType<typeof oldMoney>} answer
 * @param {boolean} example
 * @param {"bg"|"en"} lang
 * @returns {import("../view/sheet.js").Sheet | null}
 */
export function oldmoneySheet(answer, example, lang) {
  if (!answer) return null;
  const sum = asTyped(answer.sum, lang);
  const y = yearText(answer.year);
  return sheetOf({
    path: PATH,
    lang,
    title: t(COPY.omSheetTitle, lang, { sum, y }),
    example,
    value: money(answer.now, lang),
    says: t(COPY.omSheetSays, lang, { sum, y }),
    lines: [[t(COPY.omSheetBack, lang, { sum, y }), money(answer.then, lang)]],
    note: movedSince(answer.pct, lang),
    sources: [t(COPY.omCardSource, lang, { m: periodLong(answer.month, lang) })],
    label: t(COPY.omKept, lang, { sum, y }),
  });
}

/**
 * What `/inflacia/` sends: a round 100 € of one year, and an address that opens
 * on it. `OldMoney.svelte` draws every other year's beside it.
 *
 * @param {object|null} headline  data.hicpHeadline
 * @param {number|null} year      one of `view/oldmoney.js#oldMoneyYears`
 * @param {"bg"|"en"} lang
 */
export function oldmoneySent(headline, year, lang) {
  const answer = oldMoney(headline, ROUND_SUM, year);
  if (!answer) return null;
  return sendable({
    path: PATH,
    hash: `#${yearText(year)}`,
    lang,
    says: t(COPY.omSay, lang, {
      sum: ROUND_SUM,
      y: yearText(year),
      now: money(answer.now, lang),
      m: periodLong(answer.month, lang),
    }),
    sheet: oldmoneySheet(answer, false, lang),
  });
}
