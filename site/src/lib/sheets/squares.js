/**
 * `/kvadrati/`'s sum on one sheet: the reader's, city by city, and the round one
 * the page sends, which is the map of it.
 */
import { COPY, t } from "../content.js";
import { bgIn, dateShort, euro, number } from "../format.js";
import { m2Digits, pictureRows, printedM2 } from "../view/squares.js";
import { sendable, sheetOf } from "../view/sheet.js";

const PATH = "/kvadrati/";
const nameOf = (row, lang) => (lang === "en" ? row.enName : row.bgName);

/** A city as a place something is in: «в София», "in Sofia". */
export const inCity = (row, lang) =>
  lang === "en" ? `in ${row.enName}` : `${bgIn(row.bgName)} ${row.bgName}`;

const metres = (m2, lang) => number(printedM2(m2), m2Digits(m2), lang);

/** Square metres as the page prints them. */
export const sizeOf = (m2, lang) => t(COPY.sqrSize, lang, { m: metres(m2, lang) });

const sourceOf = (asOf, lang) => t(COPY.sqrCardSource, lang, { d: dateShort(asOf, lang) });

/**
 * @param {ReturnType<typeof import("../view/squares.js").squaresPage>} page
 * @param {"bg"|"en"} lang
 * @returns {import("../view/sheet.js").Sheet | null}
 */
export function squaresSheet(page, lang) {
  if (!page.most) return null;
  const e = euro(page.amount, lang);
  const mine = page.mine?.row;
  return sheetOf({
    path: PATH,
    lang,
    title: t(COPY.sqrSheetTitle, lang, { e }),
    example: page.example,
    value: mine
      ? sizeOf(mine.value, lang)
      : t(COPY.sqrRange, lang, {
          a: metres(page.least.value, lang),
          b: metres(page.most.value, lang),
        }),
    says: mine ? t(COPY.sqrMineK, lang, { in: inCity(mine, lang) }) : t(COPY.sqrRangeK, lang),
    lines: page.list.map((row) => [nameOf(row, lang), sizeOf(row.value, lang)]),
    sources: [sourceOf(page.asOf, lang)],
    label: e,
  });
}

/**
 * The map `/kvadrati/` sends, for one round sum. `Squares.svelte` draws it in.
 *
 * @param {object} payloads  keyed like `loadAll("squares")`
 * @param {"bg"|"en"} lang
 */
export function squaresSent(payloads, lang) {
  const { amount, rows, asOf } = pictureRows(payloads);
  const by = rows.filter((row) => row.value !== null).sort((a, b) => a.value - b.value);
  if (!by.length) return null;
  const end = (copy, row) => [t(copy, lang, { c: nameOf(row, lang) }), sizeOf(row.value, lang)];
  return sendable({
    path: PATH,
    lang,
    says: t(COPY.sqrSent, lang, { e: euro(amount, lang) }),
    sheet: {
      title: t(COPY.sqrCardTitle, lang),
      value: euro(amount, lang),
      says: t(COPY.sqrCardSays, lang),
      lines: [end(COPY.sqrLeast, by[0]), end(COPY.sqrMost, by.at(-1))],
      sources: [sourceOf(asOf, lang)],
    },
  });
}
