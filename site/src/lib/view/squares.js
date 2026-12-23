/**
 * How many square metres a sum buys in every city, on `/kvadrati/`.
 *
 * One division a city, the sum over имот.bg's median asking price, and the
 * price is the one `/market/` and the city's own page print. What this file is
 * careful about is what goes round the division:
 *
 * - **An empty box is an example and never the reader's answer.** The page opens
 *   on a round sum so it shows what it does before anybody types, `example`
 *   says it is one, and the sentence over the map says so in words.
 * - **The shades do not follow the sum.** Twice the money is twice the metres
 *   everywhere, so a map that recoloured as a reader typed would be moving with
 *   nothing to say. They are worked out once, at the example.
 * - **Counts compare what is printed.** Two cities at 74 кв. м are the same to
 *   the reader looking at them, whatever the third decimal says.
 *
 * `pictureRows` is what may be drawn on a picture that leaves the page, and it
 * takes no sum: the reader's own cannot get on one by any route (P2).
 *
 * Paired with `scripts/verify_view_squares.mjs`.
 */
import { naturalCuts, shadeOf } from "../plot.js";
import { SQUARES_EXAMPLE, cityPriceNow } from "./city.js";
import { priceMap } from "./map.js";

/** The sums one tap fills the box with. */
export const QUICK_SUMS = Object.freeze([50_000, 100_000, 150_000, 200_000]);

/**
 * The most the page works out. Past it a figure on the map is five digits, too
 * wide for the области of the north-east, and the sum is a slipped finger.
 */
export const SQUARES_MAX = 5_000_000;

/** Under this many square metres a figure keeps its first decimal. */
const SMALL = 10;

/**
 * Square metres as the page prints them: whole, or one decimal when small, and
 * never more than the money buys. The city's own page rounds the same way.
 */
export const printedM2 = (m2) => (m2 < SMALL ? Math.floor(m2 * 10) / 10 : Math.floor(m2));

/** How many decimals `printedM2` left, for the formatter. */
export const m2Digits = (m2) => (printedM2(m2) < SMALL ? 1 : 0);

/**
 * Every област with what `amount` buys in its town.
 *
 * @param {Record<string, any>} payloads  keyed like `loadAll("squares")`
 * @param {number} amount
 */
const rowsFor = (payloads, amount) => {
  const prices = priceMap(payloads);
  const at = (sum) => (row) => (row.value === null ? null : sum / row.value);
  const cuts = naturalCuts(prices.rows.map(at(SQUARES_EXAMPLE)));
  return {
    cuts,
    asOf: prices.asOf,
    rows: prices.rows.map((row) => ({
      ...row,
      eurPerM2: row.value,
      value: at(amount)(row),
      shade: shadeOf(at(SQUARES_EXAMPLE)(row), cuts),
    })),
  };
};

/**
 * @param {Record<string, any>} payloads  keyed like `loadAll("squares")`
 * @param {number|null} typed  what the reader's box holds, null for nothing
 * @param {string} [code]  the reader's own city, "" for none
 */
export const squaresPage = (payloads, typed, code = "") => {
  const own = Number.isFinite(typed) && typed > 0 && typed <= SQUARES_MAX;
  const amount = own ? typed : SQUARES_EXAMPLE;
  const { rows, cuts, asOf } = rowsFor(payloads, amount);
  const list = rows
    .filter((row) => row.value !== null)
    .sort((a, b) => b.value - a.value || a.bgName.localeCompare(b.bgName, "bg"));
  const me = list.find((row) => row.code === code) ?? null;
  const than = (test) => list.filter((row) => test(printedM2(row.value) - printedM2(me.value)));
  return {
    amount,
    example: !own,
    rows,
    cuts,
    list: list.map((row) => ({
      ...row,
      width: row.value / list[0].value,
      // The city pages' own rule for a price that rests on few districts.
      few: cityPriceNow(payloads.cityPrice, row.code)?.few === true,
    })),
    most: list[0] ?? null,
    least: list.at(-1) ?? null,
    mine: me && {
      row: me,
      more: than((gap) => gap > 0).length,
      less: than((gap) => gap < 0).length,
    },
    count: list.length,
    asOf,
  };
};

/** The picture's rows: the example's, whoever is looking and whatever they typed. */
export const pictureRows = (payloads) => {
  const { rows, cuts, asOf } = rowsFor(payloads, SQUARES_EXAMPLE);
  return { amount: SQUARES_EXAMPLE, rows, cuts, asOf };
};
