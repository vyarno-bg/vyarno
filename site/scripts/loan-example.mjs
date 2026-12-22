/**
 * The home `/credit/`'s worked example buys, read off the committed data.
 *
 * Built into the page as `virtual:loan-example` (`vite.config.js`), for the
 * reason `release-rows.mjs` gives: the example quotes one price out of
 * `house_market.json`, which weighs 23 KB gzipped, and the calculator would
 * wait for all of it before drawing a field. The price is read through the
 * function `/market/#deal` prints it with, so the two pages say one figure.
 *
 * The filename carries no `verify_` prefix: nothing here is a test.
 */
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { marketAverageDeal } from "../src/lib/view/market.js";

const HOUSE_MARKET = join(
  resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "published"),
  "house_market.json"
);

/** What the example is read from, and what a dev server watches. */
export const INPUTS = Object.freeze([HOUSE_MARKET]);

/** The average sale and its quarter, both null where the payload has neither. */
export async function buildExampleHome() {
  const { avg, period } = marketAverageDeal(JSON.parse(await readFile(HOUSE_MARKET, "utf8")));
  return { price: avg.value, period: avg.value === null ? null : period };
}
