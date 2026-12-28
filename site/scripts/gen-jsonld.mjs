#!/usr/bin/env node
/**
 * Post-build step: fill the `dateModified` slot in each entry's JSON-LD, and
 * the year in the titles that name one.
 *
 * ## Why the date is not written into the entry
 *
 * Freshness is what this product claims, and `dateModified` is where a machine
 * reads it: Google takes it off the node, and so do the answer surfaces that
 * weight recency. Neither reads the sitemap for it, so `lastmod` there answers
 * a different consumer and leaves this one with nothing.
 *
 * The entries are static `.html` with no templating, so a literal date in them
 * would be a second copy of one that moves on every pipeline refresh — wrong
 * from the first refresh that forgot it, and wrong in the one place a crawler
 * treats as authoritative. So each entry carries a token and this step
 * substitutes, as `vite.config.js#buildStamp` does for the build's own name.
 *
 * **`npm run dev` therefore serves the token verbatim.** It is a wart and it is
 * the cheap side of the trade: dev has no post-build step to run, and the
 * alternative is a date maintained by hand in every entry.
 *
 * ## What decides the value
 *
 * The same rule the prerender follows — **what a published payload decides may
 * be filled in, what the CLOCK decides may not**. `dataLastmod()` is the newest
 * `as_of` among the payloads the page fetches, which is genuinely when what a
 * visitor sees there last changed; it is imported from `gen-sitemap.mjs` rather
 * than reimplemented, so `<lastmod>` and `dateModified` cannot answer the same
 * question differently. `new Date()` never appears here: a page stamped with
 * the day it was built claims a freshness the data does not have.
 *
 * `/legal/` takes `LEGAL_LASTMOD`, which tracks the documents' effective date
 * in `src/lib/legal.js`. `/support/` takes nothing, on `gen-sitemap.mjs`'s own
 * reasoning: its content changes when a channel opens or the copy is edited,
 * and neither is a date anything in this build can read. An omitted field costs
 * a crawler nothing next to a false one.
 *
 * ## Why an unfilled slot fails the build
 *
 * A sitemap can omit an optional `<lastmod>`. An entry cannot omit anything —
 * the token is already inside its JSON-LD, so a step that declined to run
 * serves `"dateModified": "__DATA_LASTMOD__"` to every parser that reads the
 * node. Failing is unreachable in practice: `prerender.mjs` runs first and
 * fails the build on a payload it cannot read, so by the time this runs they
 * have all parsed.
 */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve, join } from "node:path";

import { LEGAL_LASTMOD, dataLastmod } from "./gen-sitemap.mjs";
import { readPayloads } from "./read-payloads.mjs";
import { cityPagePaths } from "./city-pages.mjs";
import { benefitsRules } from "../src/lib/view/benefits.js";
import { contractRules } from "../src/lib/view/contracts.js";
import { inflationYear } from "../src/lib/view/country.js";
import { pricesYear } from "../src/lib/view/market.js";
import { payrollShown } from "../src/lib/view/payroll.js";
import { reliefShown } from "../src/lib/view/taxback.js";

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Which entry takes which date, and the token that marks the slot.
 *
 * A page absent from this list is a page whose JSON-LD carries no
 * `dateModified`, which is the correct answer for `/support/` and the wrong one
 * for anything a payload dates. `verify_render_prerender.mjs` reads the served
 * value back against the payloads shipped in the same `dist/`.
 *
 * A page and its English counterpart take the same date from the same route.
 * They are one component rendered from one set of payloads in one build, so a
 * pair whose dates could differ would be two answers to a question with one.
 * `route` is the `payloads.js` key the page's bootstrap fetches.
 */
export const DATED = Object.freeze(
  [
    { page: ["index.html"], slot: "__DATA_LASTMOD__", route: "home" },
    { page: ["how", "index.html"], slot: "__DATA_LASTMOD__", route: "home" },
    { page: ["market", "index.html"], slot: "__DATA_LASTMOD__", route: "market" },
    { page: ["credit", "index.html"], slot: "__DATA_LASTMOD__", route: "credit" },
    { page: ["salary", "index.html"], slot: "__DATA_LASTMOD__", route: "salary" },
    { page: ["obezshteteniya", "index.html"], slot: "__DATA_LASTMOD__", route: "benefits" },
    { page: ["sdelka", "index.html"], slot: "__DATA_LASTMOD__", route: "deal" },
    { page: ["naem-ili-pokupka", "index.html"], slot: "__DATA_LASTMOD__", route: "rentbuy" },
    { page: ["kvadrati", "index.html"], slot: "__DATA_LASTMOD__", route: "squares" },
    { page: ["ceni", "index.html"], slot: "__DATA_LASTMOD__", route: "prices" },
    { page: ["evropa", "index.html"], slot: "__DATA_LASTMOD__", route: "europe" },
    { page: ["inflacia", "index.html"], slot: "__DATA_LASTMOD__", route: "oldmoney" },
    { page: ["za-decata", "index.html"], slot: "__DATA_LASTMOD__", route: "taxback" },
    { page: ["honorar", "index.html"], slot: "__DATA_LASTMOD__", route: "contracts" },
    { page: ["legal", "index.html"], slot: "__LEGAL_LASTMOD__" },
    { page: ["vsichko", "index.html"], slot: "__DATA_LASTMOD__", route: "directory" },
    { page: ["kalendar", "index.html"], slot: "__DATA_LASTMOD__", route: "calendar" },
    { page: ["en", "index.html"], slot: "__DATA_LASTMOD__", route: "home" },
    { page: ["en", "how", "index.html"], slot: "__DATA_LASTMOD__", route: "home" },
    { page: ["en", "market", "index.html"], slot: "__DATA_LASTMOD__", route: "market" },
    { page: ["en", "credit", "index.html"], slot: "__DATA_LASTMOD__", route: "credit" },
    { page: ["en", "salary", "index.html"], slot: "__DATA_LASTMOD__", route: "salary" },
    { page: ["en", "obezshteteniya", "index.html"], slot: "__DATA_LASTMOD__", route: "benefits" },
    { page: ["en", "sdelka", "index.html"], slot: "__DATA_LASTMOD__", route: "deal" },
    { page: ["en", "naem-ili-pokupka", "index.html"], slot: "__DATA_LASTMOD__", route: "rentbuy" },
    { page: ["en", "kvadrati", "index.html"], slot: "__DATA_LASTMOD__", route: "squares" },
    { page: ["en", "ceni", "index.html"], slot: "__DATA_LASTMOD__", route: "prices" },
    { page: ["en", "evropa", "index.html"], slot: "__DATA_LASTMOD__", route: "europe" },
    { page: ["en", "inflacia", "index.html"], slot: "__DATA_LASTMOD__", route: "oldmoney" },
    { page: ["en", "za-decata", "index.html"], slot: "__DATA_LASTMOD__", route: "taxback" },
    { page: ["en", "honorar", "index.html"], slot: "__DATA_LASTMOD__", route: "contracts" },
    { page: ["en", "legal", "index.html"], slot: "__LEGAL_LASTMOD__" },
    { page: ["en", "vsichko", "index.html"], slot: "__DATA_LASTMOD__", route: "directory" },
    { page: ["en", "kalendar", "index.html"], slot: "__DATA_LASTMOD__", route: "calendar" },
  ].map(Object.freeze)
);

/**
 * `html` with every occurrence of `slot` replaced by `value`.
 *
 * Kept pure and exported so `verify_static_assets.mjs` can test it without a
 * build — a generator with no test is a file nobody checks
 * (docs/testing-strategy.md). It throws on a slot that is not there rather than
 * returning the input unchanged, for the reason every post-build step in this
 * directory throws: a step that quietly did nothing looks exactly like a build
 * that worked, and the artefact it did not write is the only evidence.
 *
 * @param {string} html  the built entry
 * @param {string} slot  the token to substitute
 * @param {string | null} value  an ISO day
 * @returns {string}
 */
export function fillDate(html, slot, value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ""))) {
    throw new Error(
      `gen-jsonld: ${JSON.stringify(value)} is not an ISO day, and ` +
        `${slot} names the field a crawler reads this page's freshness off. ` +
        "The date is what a payload decided, so an unreadable one is a broken " +
        "checkout rather than a field to invent."
    );
  }
  if (!html.includes(slot)) {
    throw new Error(
      `gen-jsonld: no ${slot} in the built entry. The token and this step move ` +
        "together — without it the page's JSON-LD carries no dateModified, and " +
        "nothing else in the build would report that."
    );
  }
  // A replacer function, not a replacement string: `$&` in a value would be
  // read as a capture reference.
  return html.replaceAll(slot, () => value);
}

/**
 * The entries whose title names a year, and what decides it.
 *
 * The same rule as the date: the year a search result reads is that of the law
 * or the figures the page opens on, asked of the function the page itself asks.
 * It is never the build's clock, or one commit builds two titles.
 */
export const YEAR_SLOT = "__PAGE_YEAR__";
export const YEARED = Object.freeze(
  [
    { route: "salary", year: ({ payroll }) => payrollShown(payroll, "")?.effective_year },
    {
      route: "obezshteteniya",
      year: ({ benefits }) => benefitsRules({ benefits })?.effective_year,
    },
    { route: "za-decata", year: ({ taxRules }) => reliefShown(taxRules)?.year.income_year },
    {
      route: "honorar",
      year: ({ taxRules: rules, payroll }) => contractRules({ rules, payroll })?.year,
    },
    { route: "how", year: ({ hicpHeadline }) => inflationYear(hicpHeadline) },
    { route: "market", year: ({ cityPrice }) => pricesYear(cityPrice) },
  ].flatMap(({ route, year }) =>
    [[route], ["en", route]].map((at) => Object.freeze({ page: [...at, "index.html"], year }))
  )
);

/**
 * `html` with every `slot` replaced by a four-digit year. Throws on a slot that
 * is not there and on a year nothing decided, for the reasons `fillDate` does.
 *
 * @param {string} html  the built entry
 * @param {string} slot  the token to substitute
 * @param {number | string | null} value  the year `YEARED` read off a payload
 * @returns {string}
 */
export function fillYear(html, slot, value) {
  if (!/^\d{4}$/.test(String(value ?? ""))) {
    throw new Error(
      `gen-jsonld: ${JSON.stringify(value)} is not a year, and ${slot} names the ` +
        "law or the figures of this page in its title. An unreadable one is a " +
        "broken payload rather than a year to invent."
    );
  }
  if (!html.includes(slot)) {
    throw new Error(
      `gen-jsonld: no ${slot} in the built entry. The token and this step move ` +
        "together, and a title that lost it would carry no year at all."
    );
  }
  return html.replaceAll(slot, () => String(value));
}

// --- The build step itself. Skipped when imported by the test. --------------
//
// `pathToFileURL`, never `` `file://${process.argv[1]}` ``. Node hands argv[1]
// an absolute native path, and on Windows that is `D:\a\...` — concatenating
// it produces `file://D:\a\...` against an `import.meta.url` of
// `file:///D:/a/...`, so the guard is false and the step silently does nothing
// while the build reports success.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const payloads = await readPayloads();
  for (const { page, slot, route } of DATED) {
    const date = route ? dataLastmod(route, payloads) : LEGAL_LASTMOD;
    const file = join(SITE, "dist", ...page);
    await writeFile(file, fillDate(await readFile(file, "utf8"), slot, date), "utf8");
    console.log(`[gen-jsonld] dist/${page.join("/")} — dateModified ${date}`);
  }
  // The city pages, one per payload row, so they cannot be a list above.
  const cityDate = dataLastmod("city", payloads);
  const cities = cityPagePaths(payloads.cityPrice);
  for (const { page } of cities) {
    const file = join(SITE, "dist", ...page);
    await writeFile(file, fillDate(await readFile(file, "utf8"), "__DATA_LASTMOD__", cityDate));
  }
  console.log(`[gen-jsonld] ${cities.length} city pages — dateModified ${cityDate}`);
  for (const { page, year } of YEARED) {
    const file = join(SITE, "dist", ...page);
    const named = year(payloads);
    await writeFile(file, fillYear(await readFile(file, "utf8"), YEAR_SLOT, named), "utf8");
    console.log(`[gen-jsonld] dist/${page.join("/")} — the title's year ${named}`);
  }
}
