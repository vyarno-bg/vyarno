/**
 * Which live figure a tool's tile carries, and whether it may carry one.
 *
 * The tiles under the calculator, the rows of `/vsichko/` and the masthead's
 * housing panel each show one published number beside a tool's name: the
 * reason to open it, and the proof that what is behind it is live. A figure on
 * a tile is quoted out of the context its page gives it, so each one is the
 * plainest reading of its payload, with its publisher and its period, and a
 * reader who opens the page finds the same digits at the top.
 *
 * **A payload that is missing or overdue gives no figure**, rather than an old
 * one. A tile is a promise about the page behind it, and a stale number on it
 * is the one place on the site where nothing beside the figure says it is
 * late: the page has the banner, the tile has one line. `today` is the
 * reader's day; with none, at build, only a payload with no date is refused,
 * the way `prerender.mjs` leaves every clock-dependent verdict to the tab.
 *
 * The deal's figure is the one no payload carries: a receipt at a round
 * price, by the law in force on `today`. `/how/` has none: it is a dozen
 * figures, none of which is its subject alone, and the date of a refresh is
 * the day our pipeline ran rather than a fact about any of them.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_nav.mjs`.
 */
import { COPY, t } from "../content.js";
import { PAYLOADS } from "../payloads.js";
import { bgNetSalary, payrollParams, rateFor } from "../mirror.js";
import { dateShort, decimalText, euro, number, percentSigned, periodLong } from "../format.js";
import { payloadStatus } from "./freshness.js";
import { marketHeadlinePrice } from "./market.js";
import { creditRates } from "./credit.js";
import { payrollInForce } from "./payroll.js";
import { EURO_BASE_YEAR, euroWindow } from "./basket.js";
import { SOFIA_CITY_CODE } from "./region.js";
import { buyerPanel, dealLawInForce } from "./deal.js";
import { euFigureText, euPeriodText } from "./europe.js";

/**
 * The gross the salary tile converts. A round figure, said to be one, so the
 * tile is an example of the conversion and never a claim about what people
 * earn (P7): the calculator's own €900 is a placeholder for the same reason.
 */
export const NET_EXAMPLE_GROSS = 1500;

/**
 * The price the deal tile prices. Round, and said to be one, for the reason
 * the salary tile's gross is: an example of the receipt, never a claim about
 * what a home costs.
 */
export const DEAL_EXAMPLE_PRICE = 150000;

/** The group of the basket the prices tile reads: food, «Храна». */
export const FOOD_GROUP = "CP011";

/**
 * The one block of `eu_compare.json` the tile of `/evropa/` quotes: the price
 * level, the half of the page's opening sentence that needs no arithmetic.
 */
export const EU_TILE_BLOCK = "price_level";

const both = (fill) => ({ bg: fill("bg"), en: fill("en") });

/**
 * The payload, if a tile may quote it on `today`; otherwise null.
 *
 * @param {Record<string, object|null>|null} payloads  a `loadAll()` result
 * @param {string} key
 * @param {string} today  ISO day, "" at build
 */
export function quotable(payloads, key, today) {
  const payload = payloads?.[key] ?? null;
  if (!payload || !/^\d{4}-\d{2}-\d{2}$/.test(String(payload.as_of ?? ""))) return null;
  if (!today) return payload;
  const row = PAYLOADS.find((entry) => entry.key === key);
  const { status } = payloadStatus(
    payload,
    row?.cadenceDays,
    Date.parse(`${today}T12:00:00Z`),
    row?.lapsesAfter?.(payload) ?? null
  );
  return status === "overdue" ? null : payload;
}

const source = (who, when) =>
  both((lang) => t(COPY.navFigSource, lang, { who: who[lang], when: when(lang) }));

/** Official inflation, the calculator's yardstick. */
function calcFigure(headline) {
  const rate = headline?.headline_rate_pct;
  if (!Number.isFinite(rate) || !headline?.ref_period) return null;
  const flash = headline.is_flash ? COPY.srcFlash : { bg: "", en: "" };
  return {
    value: both((lang) => `${number(rate, 1, lang)}%`),
    what: COPY.navFigCalc,
    source: both(
      (lang) =>
        t(COPY.navFigSource, lang, {
          who: COPY.navWhoEurostat[lang],
          when: periodLong(headline.ref_period, lang),
        }) + flash[lang]
    ),
  };
}

/**
 * Food since the euro: the basket's own «Храна» group, December 2025 to the
 * newest month, read the way the calculator reads its since-the-euro window.
 */
function pricesFigure(hicpCategories) {
  const categories = hicpCategories?.categories ?? [];
  const window = euroWindow(categories);
  const food = categories.flatMap((c) => c?.groups ?? []).find((g) => g?.cp_code === FOOD_GROUP);
  if (!window || !food?.index_by_year?.[String(EURO_BASE_YEAR)]) return null;
  const rate = rateFor(food, EURO_BASE_YEAR);
  if (!Number.isFinite(rate)) return null;
  return {
    value: both((lang) => percentSigned(rate, 1, lang)),
    what: COPY.navFigPrices,
    source: source(COPY.navWhoEurostat, (lang) => periodLong(window.to, lang)),
  };
}

/** What a round gross takes home under the table in force on `today`. */
function salaryFigure(payroll, today) {
  const inForce = payrollInForce(payroll, today);
  if (!inForce || !Number.isInteger(inForce.gazette_issue) || !inForce.gazette_date) return null;
  const { net } = bgNetSalary(NET_EXAMPLE_GROSS, payrollParams(inForce));
  if (!(net > 0)) return null;
  return {
    value: both((lang) => euro(net, lang, 2)),
    what: both((lang) => t(COPY.navFigSalary, lang, { gross: euro(NET_EXAMPLE_GROSS, lang) })),
    source: both((lang) =>
      t(COPY.navFigGazette, lang, {
        issue: inForce.gazette_issue,
        date: dateShort(inForce.gazette_date, lang),
      })
    ),
  };
}

/** House prices over a year: `/market/`'s first line, through the one function both read. */
function marketFigure(nsiHousing) {
  const { value, period } = marketHeadlinePrice(nsiHousing);
  if (value === null || !period) return null;
  return {
    value: both((lang) => percentSigned(value, 1, lang)),
    what: COPY.navFigMarket,
    source: source(COPY.navWhoNsi, (lang) => periodLong(period, lang)),
  };
}

/** Sofia's median asking price per m², as имот.bg dated its page. */
function citiesFigure(cityPrice) {
  const sofia = (cityPrice?.cities ?? []).find((city) => city?.code === SOFIA_CITY_CODE);
  const price = sofia?.eur_per_m2_median;
  if (!Number.isFinite(price) || price <= 0 || !sofia.snapshot_date) return null;
  return {
    value: both((lang) => euro(price, lang)),
    what: both((lang) =>
      t(COPY.navFigCities, lang, { city: lang === "bg" ? sofia.bg_name : sofia.en_name })
    ),
    source: source(COPY.navWhoImot, (lang) => dateShort(sofia.snapshot_date, lang)),
  };
}

/**
 * The rate on home loans signed in the newest month: the AAR, never the APRC
 * and never the outstanding book (docs/math.md), because the tile is read as
 * "what a loan costs now".
 */
function creditFigure(mortgage) {
  const { value, refPeriod } = creditRates(mortgage).aar;
  if (value === null || !refPeriod) return null;
  return {
    value: both((lang) => `${number(value, 2, lang)}%`),
    what: COPY.navFigCredit,
    source: source(COPY.navWhoEcb, (lang) => periodLong(refPeriod, lang)),
  };
}

/**
 * The buyer's costs at the example price, every other box on `/sdelka/` as the
 * page opens it: the highest municipal rate, which is Sofia's, the notary's
 * VAT in, no loan, no broker. `buyerPanel` is the page's own call, so a reader
 * who types the price there finds these digits in «Разходи общо».
 */
function dealFigure(today) {
  const law = dealLawInForce(today);
  const buyer = buyerPanel({
    price: DEAL_EXAMPLE_PRICE,
    taxValuation: null,
    transferPct: law.transfer.maxPct,
    reliefClaimed: false,
    notaryDrafts: false,
    commissionPct: null,
    withLoan: false,
    netSalary: null,
    termYears: null,
    mortgage: null,
    day: today,
  });
  if (!buyer) return null;
  return {
    value: both((lang) => euro(buyer.costsCents / 100, lang, 2)),
    what: both((lang) => t(COPY.navFigDeal, lang, { price: euro(DEAL_EXAMPLE_PRICE, lang) })),
    assumes: both((lang) =>
      t(COPY.navFigDealAssumes, lang, { pct: decimalText(buyer.transfer.pct, lang) })
    ),
    source: COPY.navFigDealSource,
  };
}

/** Bulgaria's price level, as a share of the EU's, from the year it is for. */
function europeFigure(euCompare) {
  const block = euCompare?.[EU_TILE_BLOCK];
  const value = block?.values?.BG;
  if (!Number.isFinite(value) || !block.ref_period) return null;
  return {
    value: both((lang) => euFigureText(EU_TILE_BLOCK, value, lang)),
    what: COPY.navFigEurope,
    source: source(COPY.navWhoEurostat, (lang) => euPeriodText(block.ref_period, lang)),
  };
}

/**
 * Every tool's figure, by tool id; a tool with none is absent or null.
 *
 * @param {Record<string, object|null>|null} payloads  a `loadAll()` result
 * @param {string} [today]  `view/freshness.js#sofiaDay`, "" at build
 * @returns {Record<string, {value: {bg: string, en: string}, what: {bg: string, en: string},
 *           assumes?: {bg: string, en: string}, source: {bg: string, en: string}} | null>}
 */
export function toolFigures(payloads, today = "") {
  const read = (key) => quotable(payloads, key, today);
  return {
    calc: calcFigure(read("hicpHeadline")),
    prices: pricesFigure(read("hicpCategories")),
    salary: salaryFigure(read("payroll"), today),
    market: marketFigure(read("nsiHousing")),
    cities: citiesFigure(read("cityPrice")),
    deal: dealFigure(today),
    credit: creditFigure(read("mortgage")),
    europe: europeFigure(read("euCompare")),
  };
}
