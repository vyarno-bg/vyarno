/**
 * The towns `/market/`'s table has a row for, read off the committed data.
 *
 * Built into the page as `virtual:priced-towns` (`vite.config.js`): `/salary/`
 * links each област on its map to that row, and fetching every city's prices to
 * learn which rows are there would be 11 KB gzipped for a list of names. A town
 * имот.bg stops listing leaves the table, and its link with it.
 *
 * The filename carries no `verify_` prefix: nothing here is a test.
 */
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { cityTable } from "../src/lib/view/city.js";

const CITY_PRICE = join(
  resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "published"),
  "city_price.json"
);

/** What the list is read from, and what a dev server watches. */
export const INPUTS = Object.freeze([CITY_PRICE]);

/** The codes of the towns with a price, in the table's own order. */
export async function buildPricedTowns() {
  const cityPrice = JSON.parse(await readFile(CITY_PRICE, "utf8"));
  return cityTable({ cityPrice }).rows.map((row) => row.code);
}
