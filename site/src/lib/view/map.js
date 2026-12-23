/**
 * What `BulgariaMap.svelte` is given to paint: one published figure an област,
 * its shade, and the page a tap opens.
 *
 * **Which place a figure is OF is the thing a map gets wrong.** A fill covers a
 * whole област and имот.bg's price is the town's alone, so every row of
 * `priceMap` is keyed to a town with a page of its own and Софийска област,
 * which has no such town, comes back with no figure instead of the capital's.
 * НСИ's wage is the whole област's, and all twenty-eight have one.
 *
 * Paired with `scripts/verify_view_map.mjs`.
 */
import { OUTLINES } from "../bulgaria.js";
import { TOWN_AT } from "../map.js";
import { naturalCuts, shadeOf } from "../plot.js";
import { cityHref, cityTable } from "./city.js";
import { regionNames, regionQuarter } from "./region.js";

/**
 * @typedef {object} MapRow
 * @property {string} code
 * @property {string} bgName
 * @property {string} enName
 * @property {number|null} value  null where nobody publishes one
 * @property {number|null} shade  0 to 4, least to most
 * @property {string} href        the page a tap opens, "" for none
 */

/**
 * Every област in the outlines' order, shaded by its own figure.
 *
 * @param {{code: string, bgName: string, enName: string, value: number|null, href: string}[]} given
 */
const shaded = (given) => {
  const byCode = new Map(given.map((row) => [row.code, row]));
  const values = given.map((row) => row.value);
  const cuts = naturalCuts(values);
  const real = values.filter((v) => Number.isFinite(v));
  return {
    rows: Object.keys(OUTLINES).map((code) => {
      const row = byCode.get(code) ?? { code, bgName: "", enName: "", value: null, href: "" };
      return { ...row, shade: shadeOf(row.value, cuts) };
    }),
    cuts,
    least: real.length ? Math.min(...real) : null,
    most: real.length ? Math.max(...real) : null,
  };
};

/**
 * имот.bg's median asking price in the town each област is named after.
 *
 * Read through `cityTable`, so the map, the table under it and the page a tap
 * opens are one figure.
 *
 * @param {Record<string, any>} payloads  keyed like `loadAll("market")`
 */
export const priceMap = (payloads) => {
  const table = cityTable(payloads);
  const priced = new Map(table.rows.map((row) => [row.code, row]));
  const rows = Object.keys(OUTLINES).map((code) => {
    const city = priced.get(code);
    const names = regionNames(payloads?.regionSalary ?? null, code);
    return {
      code,
      bgName: city?.bgName ?? names.bg,
      enName: city?.enName ?? names.en,
      value: city?.eurPerM2 ?? null,
      href: city ? cityHref(code) : "",
      change: city?.lastChange && { pct: city.lastChange.pct, since: city.lastChange.year - 1 },
      rank: city?.rank ?? null,
    };
  });
  return { ...shaded(rows), asOf: table.asOf, count: table.rows.length };
};

/**
 * НСИ's average gross monthly wage, which is the whole област's.
 *
 * A tap lands on the town's row of the property table, which says how many
 * years of this pay a home there takes. The row and not the town's page: the
 * wages are published without the prices, so a page reading only the first
 * cannot know which towns the second skipped, and a missing row is a table
 * where a missing page is a 404.
 *
 * @param {object|null} regionSalary  data.regionSalary (region_salary.json)
 */
export const wageMap = (regionSalary) => {
  const rows = Object.keys(OUTLINES).map((code) => {
    const quarter = regionQuarter(regionSalary, code);
    const names = regionNames(regionSalary, code);
    return {
      code,
      bgName: names.bg,
      enName: names.en,
      value: quarter.value > 0 ? quarter.value : null,
      href: TOWN_AT[code] ? `/market/#m2-${code}` : "",
    };
  });
  return {
    ...shaded(rows),
    refPeriod: String(regionSalary?.ref_period ?? ""),
    isPreliminary: Boolean(regionSalary?.is_preliminary),
  };
};
