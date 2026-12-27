/**
 * Data layer — fetches the published JSONs from /data/published/.
 *
 * Production contract: the SPA fetches ONLY from /data/<file>.json.
 * Dev server proxies ../data/published/*.json into /data/published/*.json
 * via vite.config.js fs.allow. Production CDN serves them next to the
 * bundle. The user browser NEVER calls upstream APIs.
 *
 * Graceful degradation: if any file 404s or the body is invalid JSON,
 * we return null and surface a non-fatal warning. The page renders
 * with whatever subset loaded.
 */

import { HOME } from "./content.js";
import { payloadsFor } from "./payloads.js";
import { atItsNewest } from "./view/lending.js";

const BASE = "/data/published";

/** Where one payload is served. */
export const payloadUrl = (name) => `${BASE}/${name}.json`;

/**
 * The address this page's head preloaded a payload from, so the fetch takes
 * that response over (`prerender.mjs#preloadPayloads`). It carries a stamp of
 * the contents, so no browser can answer it with an older file. The plain
 * address in dev, whose pages preload nothing.
 */
const askedUrl = (name) =>
  globalThis.document?.querySelector(`link[data-payload="${name}"]`)?.getAttribute("href") ??
  payloadUrl(name);

/**
 * How long one payload may take, body included, before it counts as missing.
 * A request the network holds open never rejects on its own, so without this a
 * page waits for ever on a stalled file it is about, with nothing on screen
 * saying why. Past it the payload is `null`, and the banner names it like any
 * other that failed (P4).
 */
export const FETCH_TIMEOUT_MS = 15_000;

/**
 * How long the browser's own copy may take. It is on the device or it is not;
 * but a request for it queues behind the stalled one for the same address, and
 * on the network's limit the page waited for that one twice.
 */
const COPY_TIMEOUT_MS = 1000;

/** Before a server that answered with its own error is asked again. */
const RETRY_AFTER_MS = 600;

/**
 * One payload, asked for twice at most, or null.
 *
 * A file that never arrived is taken from the browser's own copy, if it has one
 * of the contents this page was served with (`askedUrl`): a missing one costs
 * the reader the card. A server's own error passes in a moment. A
 * 404 and a file that is not JSON are the same the second time.
 */
async function fetchJson(name) {
  // The options the preload sends. With the default `cors`, or with a cache
  // mode of its own, Safari and Firefox download every payload a second time.
  const first = await ask(name, FETCH_TIMEOUT_MS, { mode: "no-cors", credentials: "include" });
  if (first.body !== undefined) return first.body;
  let again = null;
  if (first.status >= 500) {
    await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
    again = await ask(name, FETCH_TIMEOUT_MS, { cache: "no-cache" });
  } else if (first.lost) {
    again = await ask(name, COPY_TIMEOUT_MS, { cache: "only-if-cached", mode: "same-origin" });
  }
  if (again?.body !== undefined) return again.body;
  console.warn(`[vyarno] ${name}.json: ${first.why}`);
  return null;
}

/** @returns {Promise<{body?: object, status?: number, lost?: boolean, why?: string}>} */
async function ask(name, timeoutMs, how) {
  // A controller and a timer rather than `AbortSignal.timeout`, which Safari
  // before 16 lacks: there it would throw inside the `try` and every payload
  // would come back null.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    const res = await fetch(askedUrl(name), { ...how, signal: abort.signal });
    if (!res.ok) return { status: res.status, why: `HTTP ${res.status}` };
    return { body: await res.json() };
  } catch (e) {
    if (abort.signal.aborted) return { lost: true, why: `no answer within ${timeoutMs / 1000} s` };
    return { lost: !(e instanceof SyntaxError), why: e.message };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Load one route's payloads, in parallel; return whichever succeeded.
 *
 * The list is the manifest's, so adding or removing a payload needs no edit
 * here. Failures become `null` (see `fetchJson`) and the page renders whatever
 * subset loaded, so one 404 costs one card rather than the whole calculator.
 *
 * **The route is required, and `payloadsFor` throws on one no row names.** The
 * argument could default to fetching everything, and that default would be
 * wrong in the direction nothing catches: a page whose key was misspelled would
 * quietly download every payload on the site and still render, so the mistake
 * would show up as a slow page rather than as an error.
 *
 * What the less obvious payloads are, since the manifest names them only for the
 * reader:
 *
 * - `cityPrice` — per-district €/m² scraped from imot.bg/sredni-ceni. On a
 *   miss the home block prices nothing: Eurostat's hpi_ndh_q is a rate of
 *   change, so there is no other €/m² to take instead.
 * - `regionSalary` — average monthly GROSS wage per област, by quarter (НСИ
 *   Labour_1.1.2.2_EUR_EN.xlsx, the "{year}trimes" sheets, all 28 rows). On a
 *   miss the comparator declines rather than substituting a region
 *   (`view/region.js#regionQuarter` — a real wage under the wrong place name
 *   is the failure that module exists to end).
 * - `salaryDist` — the individual gross-earnings percentile ladder: Eurostat
 *   SES distribution shape re-levelled to the live НСИ national average. The unit
 *   is what matters — individual EARNINGS, not household disposable income,
 *   which mixes units and pushes almost every Sofia salary into the top few
 *   percent. `ilc_di01` is the wrong unit for this and is not published.
 *
 * @param {string} page  the route key, matched against each row's `pages`
 * @returns {Promise<Record<string, object|null>>} keyed by `PAYLOADS[].key`
 */
export async function loadAll(page) {
  const wanted = payloadsFor(page);
  const loaded = await Promise.all(wanted.map(fetchRow));
  return Object.fromEntries(wanted.map((entry, i) => [entry.key, loaded[i]]));
}

const fetchRow = async ({ key, file }) => atItsNewest(key, await fetchJson(file));

/** How long a page that could be drawn waits for one more of its files. */
export const GRACE_MS = 2000;

/**
 * `loadAll`, except that a stalled file holds back only what is drawn from it.
 *
 * Resolves with all of them, or once those the page is about (`essential`) are
 * here or lost and nothing more has come for two seconds. A later one is put in
 * the same object when it comes, so a caller that draws from it hands in `$state`.
 *
 * @param {string} page  the route key, as `loadAll` takes it
 * @param {Record<string, object|null>} into
 */
export function loadSoon(page, into) {
  const open = new Set(payloadsFor(page));
  for (const { key } of open) into[key] = null;
  return new Promise((ready) => {
    let quiet;
    const wait = () => {
      clearTimeout(quiet);
      if (!open.size) return ready(into);
      const drawable = ![...open].some(({ essential }) => essential?.includes(page));
      if (drawable) quiet = setTimeout(ready, GRACE_MS, into);
    };
    for (const row of [...open]) {
      fetchRow(row).then((payload) => {
        into[row.key] = payload;
        open.delete(row);
        wait();
      });
    }
    wait();
  });
}

/**
 * The rate the mortgage calculator starts from (mortgage.json schema 2.0).
 *
 * Leads with `new_business` — the average interest rate on home loans BG
 * banks actually signed last month, from ECB MIR or, for the days their table
 * is a month behind, from БНБ (`view/lending.js`). That is the honest answer to
 * "what will this cost me", and it is the AAR specifically, because the
 * annuity formula needs the interest rate. The APRC (same loans, fees
 * included) is a strictly higher number shown alongside it, never used as
 * the payment rate — using it would overstate the monthly payment.
 *
 * There is deliberately no "best offer" tier. See
 * docs/data-sources.md §"Not available (do not cite as a working source)".
 *
 *   1. new_business.value_pct        ECB MIR new business AAR — the default
 *   2. outstanding_stock.value_pct   BNB housing book. Only if tier 1 is
 *                                    missing, and it answers a DIFFERENT
 *                                    question (what existing borrowers
 *                                    average), so the UI must relabel — the
 *                                    returned `label` is how it knows.
 *   3. no rate                       nothing published reached the page. Every
 *                                    field is null, and the caller asks the
 *                                    reader for theirs: a rate nobody loaded
 *                                    is not one to price a loan at.
 *
 * `refPeriod` rides along with the tier: the ECB (or БНБ) reference month the
 * figure describes, so the caption can date the rate rather than calling it
 * "current". That word is exactly what the README's provenance section holds
 * the page away from — every number carries the publisher's date, not a vague
 * "current".
 *
 * @returns {{pct: number|null, label: "new_business"|"outstanding_stock"|null,
 *   refPeriod: string|null, source: string|null}} `label` and `source` drive the
 *   provenance caption, so the user always sees which tier the number came from
 *   and which bank printed it, and `refPeriod` dates it.
 */
export function mortgageDefaultRate(mortgage) {
  const nb = mortgage?.new_business;
  if (nb && nb.value_pct != null) {
    return {
      pct: nb.value_pct,
      label: "new_business",
      refPeriod: nb.ref_period ?? null,
      source: nb.source ?? null,
    };
  }
  const os = mortgage?.outstanding_stock;
  if (os && os.value_pct != null) {
    return {
      pct: os.value_pct,
      label: "outstanding_stock",
      refPeriod: os.ref_period ?? null,
      source: os.source ?? null,
    };
  }
  return { pct: null, label: null, refPeriod: null, source: null };
}

/**
 * НСИ's workbook in each language: its sheets and headings are in one only, so
 * a reader sent to the other's cannot find the row the figure is in.
 */
export const nsiPages = (payload) => ({
  bg: payload?.source_url_bg ?? payload?.source_url ?? "",
  en: payload?.source_url ?? "",
});

/**
 * The all-in cost of the same new loans — APRC (ГПР), fees included.
 * Shown next to the rate so "what it really costs" is never hidden.
 * Null when unavailable, so callers can omit the line entirely.
 *
 * @returns {{pct: number, refPeriod: string, url: string} | null}
 */
export function mortgageAprc(mortgage) {
  const a = mortgage?.new_business?.aprc;
  if (!a || a.value_pct == null) return null;
  return { pct: a.value_pct, refPeriod: a.ref_period, url: a.source_url };
}

/**
 * BNB borrower-based limits, binding on every BG mortgage: the LTV-O cap as
 * the minimum down payment it implies, DSTI-O as a share of net income, and
 * the longest term.
 *
 * Published in mortgage.json so the calculator's caps are data-driven. Which
 * set applies on the reader's date is the caller's to decide, on both sides:
 * `view/home.js#mortgageInForce` for the payload and `offlineLendingLimits`
 * for `offline`, the row used when no payload arrived.
 *
 * @param {object|null} mortgage  mortgage.json, its `lending_limits` in force
 * @param {{minDownPaymentPct:number, dstiMaxPct:number, maturityMaxYears:number}} [offline]
 * @returns {{minDownPaymentPct: number, dstiMaxPct: number,
 *            maturityMaxYears: number, prudentDstiPct: number,
 *            observedDstiPct: number|null, observedDstiPeriod: string|null,
 *            sourceUrl: string|null}}
 */
export function mortgageLendingLimits(mortgage, offline = HOME.lendingLimits[0]) {
  const l = mortgage?.lending_limits;
  return {
    minDownPaymentPct: l?.min_down_payment_pct ?? offline.minDownPaymentPct,
    dstiMaxPct: l?.dsti_max_pct ?? offline.dstiMaxPct,
    maturityMaxYears: l?.maturity_max_years ?? offline.maturityMaxYears,
    prudentDstiPct: l?.prudent_dsti_pct ?? 30,
    observedDstiPct: l?.observed_weighted_avg_dsti_pct ?? null,
    // Years behind every other figure beside it, so it is never quoted without it.
    observedDstiPeriod: l?.observed_dsti_ref_period ?? null,
    sourceUrl: l?.source_url ?? null,
  };
}

/*
 * Freshness is not computed here. `view/freshness.js#dataAge` owns it, and returns both
 * aggregates together with the per-payload rows behind them — so a caller
 * reaching for "the site's date" has to say which one it means, next to the
 * eight it was derived from.
 */
