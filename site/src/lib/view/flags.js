/**
 * Which of Eurostat's marks a page has to explain.
 *
 * A chart, a price list and a ranking all print a letter beside a figure, and
 * the key under each names only the letters that are there: one that lists them
 * all sends a reader looking for a mark nobody drew.
 *
 * A module of its own because every page that prints a series needs it, and
 * from `market.js` the price list downloads the property market to have it.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_flags.mjs`; `docs/site.md` §"`src/lib/view/` — one
 * module per subject" says which one a new derived value goes in.
 */

/**
 * What Eurostat's flag letters mean, as a key a page can print.
 *
 * `b` break in series, `e` estimated, `p` provisional, `d` definition differs.
 * A letter carries no meaning to a reader on its own, so a chart that marks a
 * point has to be able to say what the mark is — and a marker nobody can look
 * up is worse than none.
 */
export const STATUS_LETTERS = Object.freeze(["b", "e", "p", "d"]);

/**
 * Which flags a series actually carries, in a stable order.
 *
 * Read off the data rather than listed in the template, so a page that prints a
 * key prints the entries it needs and no others — a legend naming a marker that
 * is nowhere on the chart is a question a reader cannot answer.
 *
 * @param {Array<Record<string, string>>} flagMaps
 * @returns {string[]}
 */
export function statusLettersUsed(flagMaps) {
  const seen = new Set();
  for (const map of flagMaps) {
    for (const letter of Object.values(map ?? {})) {
      for (const ch of String(letter)) seen.add(ch);
    }
  }
  return STATUS_LETTERS.filter((letter) => seen.has(letter));
}
