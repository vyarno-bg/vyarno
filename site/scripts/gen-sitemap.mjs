#!/usr/bin/env node
/**
 * Post-build step: write `dist/sitemap.xml`.
 *
 * Generated rather than committed, for one reason: `lastmod`. A hand-written
 * sitemap's dates are wrong the day after they are written, and a sitemap that
 * lies about freshness is worse than none — it teaches a crawler to ignore the
 * field. A page of figures takes the newest `as_of` among the payloads ITS
 * bootstrap fetches (`payloadsFor`), which is when its content last changed: a
 * HICP refresh moves `/` and leaves `/credit/` where its rates are. The legal
 * page's is its effective date.
 *
 * Ten routes, each at a Bulgarian and an English address, and a page per city
 * in both (`citySitemapPages`): that is the whole site. `/404.html` is
 * deliberately absent (it is `noindex`, and listing an error page is a
 * crawl-budget bug), and `/data/published/*` is absent because `robots.txt`
 * disallows it — a sitemap that lists a disallowed path is a contradiction a
 * crawler reports back as an error.
 *
 * **Both languages are listed, and neither is a duplicate of the other.** They
 * are separate documents with separate canonicals, each declaring the other as
 * its `hreflang` alternate; a sitemap naming only the Bulgarian half would
 * leave the English one discoverable by link alone, which is what the whole
 * `/en/` tree exists to stop being true (docs/seo.md).
 *
 * A page and its counterpart take the SAME `lastmod`, and that is a statement
 * about the pair rather than a convenience: they are one component prerendered
 * from one set of payloads in one build, so nothing can move on one and not the
 * other. `/how/` takes the calculator's route, because that is what it fetches.
 *
 * `/support/` carries no `lastmod`, in either language. Its content changes
 * when a channel opens or the copy is edited, and neither is a date anything in
 * this build can read; a hand-maintained constant beside `LEGAL_LASTMOD` would
 * be wrong from the first commit that forgot it. The field is optional, and an
 * omitted `lastmod` costs a crawler nothing next to a false one.
 */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve, join } from "node:path";

import { PAYLOADS, payloadsFor } from "../src/lib/payloads.js";
import { DEAL_LAW_READ } from "../src/lib/deal-law.js";
import { cityPagePaths } from "./city-pages.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA = resolve(__dirname, "../../data/published");
const DIST = resolve(__dirname, "../dist");

export const ORIGIN = "https://vyarno.bg";

/** The legal documents' effective date — see `src/lib/legal.js`. */
export const LEGAL_LASTMOD = "2026-12-23";

/**
 * Newest `as_of` across the published payloads, as `YYYY-MM-DD`.
 *
 * Newest, not oldest: this answers "when did what a visitor sees last change",
 * and one refreshed payload does change the page. (The staleness banner asks
 * the opposite question and correctly uses the oldest — see `view/freshness.js#dataAge`.)
 * Falls back to `null` when there is nothing to read, and a `lastmod` is then
 * omitted rather than invented.
 *
 * @param {Array<{as_of?: string}>} payloads
 * @returns {string | null}
 */
export function newestAsOf(payloads) {
  const dates = payloads
    .map((p) => p?.as_of)
    .filter((d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d))
    .map((d) => d.slice(0, 10))
    .sort();
  return dates.length ? dates[dates.length - 1] : null;
}

/**
 * The day a route's figures were last read off something that is not a
 * payload. `/sdelka/` prices by acts transcribed into `deal-law.js`, and
 * `/naem-ili-pokupka/` by the same rows, so the day they were read dates the
 * page as much as a refreshed rate does.
 */
const READ_ON = Object.freeze({ deal: DEAL_LAW_READ, rentbuy: DEAL_LAW_READ });

/**
 * The `lastmod` of a page that fetches `route`'s payloads: the newest `as_of`
 * among those and no others, so a page is never dated by a refresh it does not
 * show, or `READ_ON`'s day where that is later. `byKey` is keyed like
 * `loadAll()`'s result.
 *
 * @param {string} route  a `payloads.js` route key
 * @param {Record<string, {as_of?: string} | null>} byKey
 * @returns {string | null}
 */
export function dataLastmod(route, byKey) {
  const read = READ_ON[route] ? [{ as_of: READ_ON[route] }] : [];
  // `/kalendar/` fetches nothing and lists every payload, so every one dates it.
  const rows = route === "calendar" ? PAYLOADS : payloadsFor(route);
  return newestAsOf([...rows.map((row) => byKey[row.key]), ...read]);
}

/**
 * Every city page, both trees, dated by the payloads a city page reads.
 *
 * From the payload rather than listed, so a city имот.bg add is in the
 * sitemap on the build that first writes its page.
 *
 * @param {Record<string, object>} byKey  payloads keyed like `loadAll()`
 * @returns {Array<{loc: string, lastmod: string|null, changefreq: string}>}
 */
export function citySitemapPages(byKey) {
  const lastmod = dataLastmod("city", byKey);
  return cityPagePaths(byKey.cityPrice ?? null).map(({ page }) => ({
    loc: `/${page.slice(0, -1).join("/")}/`,
    lastmod,
    changefreq: "monthly",
  }));
}

/**
 * The sitemap XML for a list of `{ loc, lastmod, priority }` entries.
 *
 * Kept pure and exported so `verify_static_assets.mjs` can test it without a
 * build. A generator with no test is a file nobody checks
 * (docs/testing-strategy.md).
 *
 * @param {Array<{loc: string, lastmod?: string|null, changefreq?: string}>} pages
 * @returns {string}
 */
export function sitemapXml(pages) {
  const body = pages
    .map(({ loc, lastmod, changefreq }) => {
      const lines = [`    <loc>${ORIGIN}${loc}</loc>`];
      if (lastmod) lines.push(`    <lastmod>${lastmod}</lastmod>`);
      if (changefreq) lines.push(`    <changefreq>${changefreq}</changefreq>`);
      return `  <url>\n${lines.join("\n")}\n  </url>`;
    })
    .join("\n");
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    `${body}\n` +
    "</urlset>\n"
  );
}

// --- The build step itself. Skipped when imported by the test. --------------
//
// `pathToFileURL`, never `` `file://${process.argv[1]}` ``. Node hands argv[1]
// an absolute native path, and on Windows that is `D:\a\...` — concatenating
// it produces `file://D:\a\...` against an `import.meta.url` of
// `file:///D:/a/...`, so the guard is false and the step silently does nothing
// while the build reports success. That is the one failure mode a post-build
// step must not have, and it is invisible to every suite that does not read
// the artefact afterwards.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // The manifest, not a directory listing: `lastmod` follows the payloads the
  // page actually serves, so a published file with no figure on the page cannot
  // date it.
  const byKey = {};
  for (const { key, file } of PAYLOADS) {
    try {
      byKey[key] = JSON.parse(await readFile(join(DATA, `${file}.json`), "utf8"));
    } catch {
      // A malformed or missing payload is CI's problem (the `data` job parses
      // every one); it must not take the sitemap down with it.
    }
  }

  const home = dataLastmod("home", byKey);
  const market = dataLastmod("market", byKey);
  const credit = dataLastmod("credit", byKey);
  const salary = dataLastmod("salary", byKey);
  const benefits = dataLastmod("benefits", byKey);
  const deal = dataLastmod("deal", byKey);
  const rentBuy = dataLastmod("rentbuy", byKey);
  const squares = dataLastmod("squares", byKey);
  const prices = dataLastmod("prices", byKey);
  const europe = dataLastmod("europe", byKey);
  const oldmoney = dataLastmod("oldmoney", byKey);
  const taxback = dataLastmod("taxback", byKey);
  const contracts = dataLastmod("contracts", byKey);
  const directory = dataLastmod("directory", byKey);
  const calendar = dataLastmod("calendar", byKey);
  const pages = [
    { loc: "/", lastmod: home, changefreq: "monthly" },
    { loc: "/how/", lastmod: home, changefreq: "monthly" },
    { loc: "/market/", lastmod: market, changefreq: "monthly" },
    { loc: "/credit/", lastmod: credit, changefreq: "monthly" },
    { loc: "/salary/", lastmod: salary, changefreq: "monthly" },
    { loc: "/obezshteteniya/", lastmod: benefits, changefreq: "monthly" },
    { loc: "/sdelka/", lastmod: deal, changefreq: "monthly" },
    { loc: "/naem-ili-pokupka/", lastmod: rentBuy, changefreq: "monthly" },
    { loc: "/kvadrati/", lastmod: squares, changefreq: "monthly" },
    { loc: "/ceni/", lastmod: prices, changefreq: "monthly" },
    { loc: "/evropa/", lastmod: europe, changefreq: "monthly" },
    { loc: "/inflacia/", lastmod: oldmoney, changefreq: "monthly" },
    { loc: "/za-decata/", lastmod: taxback, changefreq: "yearly" },
    { loc: "/honorar/", lastmod: contracts, changefreq: "yearly" },
    { loc: "/legal/", lastmod: LEGAL_LASTMOD, changefreq: "yearly" },
    { loc: "/support/", changefreq: "yearly" },
    { loc: "/vsichko/", lastmod: directory, changefreq: "monthly" },
    { loc: "/kalendar/", lastmod: calendar, changefreq: "weekly" },
    { loc: "/posetiteli/", changefreq: "daily" },
    { loc: "/en/", lastmod: home, changefreq: "monthly" },
    { loc: "/en/how/", lastmod: home, changefreq: "monthly" },
    { loc: "/en/market/", lastmod: market, changefreq: "monthly" },
    { loc: "/en/credit/", lastmod: credit, changefreq: "monthly" },
    { loc: "/en/salary/", lastmod: salary, changefreq: "monthly" },
    { loc: "/en/obezshteteniya/", lastmod: benefits, changefreq: "monthly" },
    { loc: "/en/sdelka/", lastmod: deal, changefreq: "monthly" },
    { loc: "/en/naem-ili-pokupka/", lastmod: rentBuy, changefreq: "monthly" },
    { loc: "/en/kvadrati/", lastmod: squares, changefreq: "monthly" },
    { loc: "/en/ceni/", lastmod: prices, changefreq: "monthly" },
    { loc: "/en/evropa/", lastmod: europe, changefreq: "monthly" },
    { loc: "/en/inflacia/", lastmod: oldmoney, changefreq: "monthly" },
    { loc: "/en/za-decata/", lastmod: taxback, changefreq: "yearly" },
    { loc: "/en/honorar/", lastmod: contracts, changefreq: "yearly" },
    { loc: "/en/legal/", lastmod: LEGAL_LASTMOD, changefreq: "yearly" },
    { loc: "/en/support/", changefreq: "yearly" },
    { loc: "/en/vsichko/", lastmod: directory, changefreq: "monthly" },
    { loc: "/en/kalendar/", lastmod: calendar, changefreq: "weekly" },
    { loc: "/en/posetiteli/", changefreq: "daily" },
  ];

  pages.push(...citySitemapPages(byKey));
  await writeFile(join(DIST, "sitemap.xml"), sitemapXml(pages), "utf8");
  console.log(
    `[gen-sitemap] wrote dist/sitemap.xml — ${pages.length} pages, lastmod ` +
      `home ${home ?? "omitted"}, market ${market ?? "omitted"}, credit ${credit ?? "omitted"}, ` +
      `salary ${salary ?? "omitted"}, benefits ${benefits ?? "omitted"}, deal ${deal ?? "omitted"}, ` +
      `squares ${squares ?? "omitted"}, rent or buy ${rentBuy ?? "omitted"}, prices ${prices ?? "omitted"}, ` +
      `europe ${europe ?? "omitted"}, oldmoney ${oldmoney ?? "omitted"}, ` +
      `taxback ${taxback ?? "omitted"}, contracts ${contracts ?? "omitted"}, directory ${directory ?? "omitted"}, calendar ${calendar ?? "omitted"}`
  );
}
