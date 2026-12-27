/**
 * Which published field feeds which figure on `/market/`.
 *
 * The arithmetic is in `mirror.js` and the words are in the component; what
 * lives here is the wiring, so that "the average deal is divided by НСИ's gross
 * wage" is a claim a test can hold rather than an expression inside a
 * `$derived` nothing can reach. What is left to get wrong is a figure read off
 * the wrong block, a card dated by the wrong publisher's clock, a table
 * captioned with a period none of its cells describes, or two index lines drawn
 * on one axis from two different bases — each of them a number that is correct
 * under a claim that is not.
 *
 * Every function takes payloads. None takes a scalar, and that is what keeps
 * the page inputless: there is no signature here a reader's own salary could be
 * threaded into, so `/market/` cannot quietly become a calculator.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_market.mjs`; `docs/site.md` §"`src/lib/view/` — one
 * module per subject" says which one a new derived value goes in.
 */

import {
  bgNetSalary,
  carriedForward,
  changePoints,
  dealInYearsOfPay,
  dealsAtQuarter,
  firstQuartersTotals,
  homeYears,
  lessSharePct,
  payrollParams,
  quarterYearAgo,
  rankDescending,
  rebaseToYear,
  sharePctByKey,
  toNearest,
  trailingYearGrowth,
  trailingYearTotals,
  unoccupiedSharePct,
  changePct,
} from "../mirror.js";
// The size the calculator itself defaults to, so the two pages quote one home.
// A second constant here would be a second answer to "how big", differing from
// the one a reader has already been shown, with nothing on either page saying so.
import { HOME } from "../content.js";
import { imotDay } from "../payloads.js";
import { divisionRateState } from "./basket.js";
import { payIsPreliminary, regionDisplayName, SOFIA_CITY_CODE } from "./region.js";
import { creditRates } from "./credit.js";
import { rateBanks } from "./lending.js";
import { payrollShown } from "./payroll.js";

/**
 * A figure with everything the page has to print beside it.
 *
 * The shape exists because the requirement is uniform: under every digit, the
 * publisher, the period it describes, a link to the exact table, and — where
 * the number is ours — the arithmetic that produced it and the queries that
 * reproduce it. Returning them together means a caller cannot render the value
 * and forget the provenance, because it arrives in the same object.
 *
 * `method` and `derivedFrom` are null for a figure read verbatim. A renderer
 * shows the derivation note when they are present, so "is this ours?" is
 * answered by the data rather than by whoever wrote the template.
 *
 * @typedef {object} SourcedFigure
 * @property {number|null} value
 * @property {string|null} refPeriod   the period the figure DESCRIBES
 * @property {string|null} sourceUrl   the table a reader opens
 * @property {string|null} apiUrl      the query that returns it
 * @property {string|null} dataset
 * @property {string|null} method      how it was computed, when it is ours
 * @property {string[]|null} derivedFrom  the queries that reproduce it
 */

/**
 * Wrap a published block's figure with its provenance.
 *
 * @param {number|null|undefined} value
 * @param {object|null|undefined} block  the payload block the value came from
 * @param {{method?: string, derivedFrom?: string[], refPeriod?: string}} [extra]
 * @returns {SourcedFigure}
 */
function sourced(value, block, extra = {}) {
  return {
    value: Number.isFinite(value) ? value : null,
    refPeriod: extra.refPeriod ?? block?.ref_period ?? null,
    sourceUrl: block?.source_url ?? null,
    apiUrl: block?.api_url ?? null,
    dataset: block?.dataset ?? null,
    method: extra.method ?? null,
    derivedFrom: extra.derivedFrom ?? null,
  };
}

/** The purchase types both publishers split every housing figure by. */
const PURCHASES = Object.freeze(["total", "new", "existing"]);

/**
 * The step each carried figure is rounded to, wider than what a change printed
 * to a tenth of a point leaves unknown: about 14 of 20 700 sales, a million of
 * the 1,6 billion € paid, 100 € of an average deal, 0,2 of an index at 300. Of
 * 6000 sales it is 4, and a hundred there would put the sum over the count 700 €
 * off the average beside it.
 */
const CARRIED_STEPS = Object.freeze({
  deals: (yearAgo) => (yearAgo / 2000 < 10 ? 10 : 100),
  value: () => 1e6,
  average: () => 100,
  index: () => 1,
});

/** A block's newest quarter, off its series: the last one its publisher has out. */
const newestIn = (block) =>
  Object.keys(block?.series_by_period ?? {})
    .sort()
    .at(-1) ?? "";

/**
 * The quarters НСИ have a change for and `block` stops short of, each as the
 * block's own quarter a year earlier moved by that change. All three purchase
 * types or none: a quarter with one missing would drop a line off the chart.
 */
function carriedPast(block, changes) {
  const after = newestIn(block);
  const out = {};
  for (const [quarter, change] of Object.entries(changes?.series_by_period ?? {})) {
    if (!after || quarter <= after) continue;
    const yearAgo = block.series_by_period[quarterYearAgo(quarter) ?? ""];
    const row = PURCHASES.map((kind) => [kind, carriedForward(yearAgo?.[kind], change?.[kind])]);
    if (row.every(([, value]) => value !== null)) out[quarter] = Object.fromEntries(row);
  }
  return out;
}

/** `block` with the carried `rows` on the end of its series, or `block` itself. */
function withCarried(block, rows, step, url) {
  const quarters = Object.keys(rows).sort();
  if (!block || !quarters.length) return block;
  const yearAgo = (quarter, kind) =>
    block.series_by_period[quarterYearAgo(quarter) ?? ""]?.[kind] ?? 0;
  const rounded = Object.fromEntries(
    quarters.map((quarter) => [
      quarter,
      Object.fromEntries(
        PURCHASES.map((kind) => [
          kind,
          toNearest(rows[quarter][kind], step(yearAgo(quarter, kind))),
        ])
      ),
    ])
  );
  return {
    ...block,
    series_by_period: { ...block.series_by_period, ...rounded },
    carried: {
      after: newestIn(block),
      to: quarters.at(-1),
      from: quarterYearAgo(quarters.at(-1)),
      url: url ?? null,
    },
  };
}

/**
 * Eurostat's sales, sums paid and price index, up to the newest quarter НСИ
 * have announced (`docs/math.md` §"The quarter НСИ have announced"), in
 * `house_market.json`'s own shape. **In the reader's tab and in no file**:
 * НСИ's terms forbid passing on a figure worked out from theirs, so a download
 * is built from the payload as it came (`docs/legal.md` §НСИ).
 *
 * @param {object|null} houseMarket
 * @param {object|null} nsiHousing
 * @returns {object|null}
 */
export function newestHousing(houseMarket, nsiHousing) {
  if (!houseMarket || !nsiHousing) return houseMarket ?? null;
  const { deals, value, avg_deal_eur: average, price_index: index } = houseMarket;
  const soldChange = nsiHousing.national_deals_yoy ?? null;
  const paidChange = nsiHousing.national_value_yoy ?? null;
  const priceChange = nsiHousing.national_price_index_yoy ?? null;

  const sold = carriedPast(deals, soldChange);
  const paid = carriedPast(value, paidChange);
  const soldAt = (quarter) => sold[quarter] ?? deals?.series_by_period?.[quarter];
  const paidAt = (quarter) => paid[quarter] ?? value?.series_by_period?.[quarter];
  // A quarter of sales is the count and the sum together, since the page divides
  // one by the other. Either may be Eurostat's own already: their sums come out
  // about a week after their counts, and the page may not step back meanwhile.
  const quarters = Object.keys(soldChange?.series_by_period ?? {})
    .filter((q) => q > (houseMarket.ref_period ?? "") && soldAt(q) && paidAt(q))
    .sort();
  const only = (rows) =>
    Object.fromEntries(quarters.filter((q) => rows[q]).map((q) => [q, rows[q]]));
  const averages = Object.fromEntries(
    quarters
      .filter((q) => !average?.series_by_period?.[q])
      .map((q) => [
        q,
        Object.fromEntries(PURCHASES.map((kind) => [kind, paidAt(q)[kind] / soldAt(q)[kind]])),
      ])
  );
  const averaged = withCarried(
    average,
    averages,
    CARRIED_STEPS.average,
    paidChange?.source_url ?? null
  );
  return {
    ...houseMarket,
    ref_period: quarters.at(-1) ?? houseMarket.ref_period,
    deals: deals && {
      ...withCarried(deals, only(sold), CARRIED_STEPS.deals, soldChange?.source_url),
      announced: soldChange,
    },
    value: withCarried(value, only(paid), CARRIED_STEPS.value, paidChange?.source_url),
    avg_deal_eur:
      averaged === average
        ? average
        : {
            ...averaged,
            derived_from_api_urls: [
              ...(average.derived_from_api_urls ?? []),
              ...[soldChange?.source_url, paidChange?.source_url].filter(Boolean),
            ],
          },
    price_index: index && {
      ...withCarried(
        index,
        carriedPast(index, priceChange),
        CARRIED_STEPS.index,
        priceChange?.source_url
      ),
      announced: priceChange,
    },
  };
}

/**
 * Whether a series' reading at `period` is ours, carried past the publisher's
 * last one, rather than a figure they printed.
 *
 * @param {{carried?: {after: string}|null}|null} series
 * @param {string} period
 */
export const isCarried = (series, period) =>
  Boolean(series?.carried) && String(period) > series.carried.after;

/**
 * How much changed hands, and how that compares with a year earlier.
 *
 * The quarter reported is the payload's own `ref_period` rather than the last
 * key in the series: the two are the same today and the payload is the one
 * that states which quarter it is describing. Reading the maximum key instead
 * would silently report a quarter the gates never looked at.
 *
 * The change is НСИ's own where they have announced the quarter, and otherwise
 * ours, worked out from the two counts: `method` says which.
 *
 * @param {object|null} houseMarket
 * @returns {{period: string|null, deals: SourcedFigure, carried: object|null,
 *            newBuild: number|null, existing: number|null, changePct: SourcedFigure}}
 */
export function marketVolume(houseMarket) {
  const block = houseMarket?.deals ?? null;
  const period = houseMarket?.ref_period ?? null;
  const series = block?.series_by_period ?? {};
  const { count, changePct: yoy } = dealsAtQuarter(series, period ?? "");
  const at = series?.[period ?? ""] ?? {};
  const said = block?.announced?.series_by_period?.[period ?? ""] ?? null;
  return {
    period,
    carried: isCarried(block, period ?? "") ? block.carried : null,
    deals: sourced(count, block, { refPeriod: period }),
    newBuild: Number.isFinite(at.new) ? at.new : null,
    existing: Number.isFinite(at.existing) ? at.existing : null,
    // Per purchase type as well as in total, because new builds and existing
    // dwellings move differently in volume and the split is why the payload
    // carries them apart. One year-on-year figure for the total leaves the
    // table's other two rows to be read as though they had not moved.
    changeNewPct: said?.new ?? dealsAtQuarter(series, period ?? "", "new").changePct,
    changeExistingPct: said?.existing ?? dealsAtQuarter(series, period ?? "", "existing").changePct,
    changePct: said
      ? sourced(said.total, block.announced, { refPeriod: period })
      : sourced(yoy, block, {
          refPeriod: period,
          method:
            "This quarter's dwelling count against the same quarter one year " +
            "earlier, both as published. Year-on-year rather than against last " +
            "quarter, because transactions have a seasonal shape and a " +
            "quarter-on-quarter fall would partly measure the calendar.",
          derivedFrom: block?.api_url ? [block.api_url] : null,
        }),
  };
}

/**
 * What a dwelling changed hands for on average, and what it is made of.
 *
 * The value and the count travel with it deliberately. This is the page's
 * signature figure and the one a sceptic reaches for first, so the two numbers
 * it is built from are rendered beside it rather than left in the payload.
 *
 * @param {object|null} houseMarket
 * @returns {{period: string|null, carried: object|null, avg: SourcedFigure, newBuild: number|null,
 *            existing: number|null, totalValue: number|null, deals: number|null}}
 */
export function marketAverageDeal(houseMarket) {
  const block = houseMarket?.avg_deal_eur ?? null;
  const period = houseMarket?.ref_period ?? null;
  const at = block?.series_by_period?.[period ?? ""] ?? {};
  return {
    period,
    carried: isCarried(block, period ?? "") ? block.carried : null,
    avg: sourced(at.total, houseMarket?.value ?? null, {
      refPeriod: period,
      method: block?.method ?? null,
      derivedFrom: block?.derived_from_api_urls ?? null,
    }),
    newBuild: Number.isFinite(at.new) ? at.new : null,
    existing: Number.isFinite(at.existing) ? at.existing : null,
    // Both sides of every row's division, per purchase type. The page prints
    // them beside the quotient and asks the reader to check it, and a row whose
    // numerator and denominator are not on the page is a row they cannot.
    totalValue: houseMarket?.value?.series_by_period?.[period ?? ""]?.total ?? null,
    newValue: houseMarket?.value?.series_by_period?.[period ?? ""]?.new ?? null,
    existingValue: houseMarket?.value?.series_by_period?.[period ?? ""]?.existing ?? null,
    deals: houseMarket?.deals?.series_by_period?.[period ?? ""]?.total ?? null,
    newDeals: houseMarket?.deals?.series_by_period?.[period ?? ""]?.new ?? null,
    existingDeals: houseMarket?.deals?.series_by_period?.[period ?? ""]?.existing ?? null,
  };
}

/**
 * Eurostat's own annual rate of change on the house price index.
 *
 * **Read, never computed.** The index level is in the same payload and the
 * temptation is to divide two of its members — but НСИ rebased the series and
 * warn that a rate recomputed across the two bases can differ in the last
 * decimal from the one both publishers print. The rate we show is the rate
 * they publish, which is also the figure the cross-publisher gate reconciles.
 *
 * @param {object|null} houseMarket
 * @returns {{period: string|null, total: SourcedFigure, newBuild: number|null,
 *            existing: number|null}}
 */
export function marketPriceRate(houseMarket) {
  const block = houseMarket?.price_index ?? null;
  const period = block?.rate_ref_period ?? null;
  const at = block?.annual_rate_pct?.[period ?? ""] ?? {};
  return {
    period,
    total: sourced(at.total, block, { refPeriod: period }),
    newBuild: Number.isFinite(at.new) ? at.new : null,
    existing: Number.isFinite(at.existing) ? at.existing : null,
  };
}

/**
 * Who owns, who owes, and how much of the stock stood empty.
 *
 * The unoccupied share is derived here from the two published counts; both
 * counts come back with it so the division is checkable on the page.
 *
 * @param {object|null} structure
 * @returns {object}
 */
export function marketStructure(structure) {
  const tenure = structure?.tenure ?? null;
  const census = structure?.census_dwellings ?? null;
  return {
    owner: sourced(tenure?.owner_pct, tenure),
    ownerWithMortgage: sourced(tenure?.owner_with_mortgage_pct, tenure),
    // The whole split rather than the three figures a card row happened to
    // want. Every one of these is a share of the POPULATION on the same base,
    // so owners and renters add to the published total — which is what makes
    // them a table a reader can add up rather than three unrelated percentages.
    // The two rows a four-row table left out, and they are the ones that make
    // the other four add up. Owners without a loan are the overwhelming
    // majority of the country and the page leans on that in two places; a
    // reader had to subtract to find the figure. Reduced-rent and rent-free is
    // the other side of the same identity — with both here every published
    // share is on the page and the column visibly sums to the published total,
    // which is the check a reader can make without leaving it.
    ownerNoMortgage: sourced(tenure?.owner_no_mortgage_pct, tenure),
    renter: sourced(tenure?.rent_pct, tenure),
    renterAtMarketPrice: sourced(tenure?.rent_market_price_pct, tenure),
    renterReducedOrFree: sourced(tenure?.rent_reduced_or_free_pct, tenure),
    dwellings: sourced(census?.total, census),
    occupied: sourced(census?.occupied, census),
    unoccupied: sourced(census?.unoccupied, census),
    unoccupiedPct: sourced(unoccupiedSharePct(census), census, {
      method:
        "Dwellings recorded as unoccupied at the census, over all conventional " +
        "dwellings recorded at the same census. Both counts are published " +
        "beside this figure. 'Unoccupied' is a usual-residence test rather " +
        "than a presence one: the dwelling was nobody's usual residence at the " +
        "census, so second homes, holiday properties and dwellings whose " +
        "occupants were counted elsewhere are all inside it.",
      derivedFrom: census?.api_url ? [census.api_url] : null,
    }),
    // The overburden share is NOT here, and its absence is the wiring saying
    // where it belongs. It is read as a series (`marketOverburdenSeries`),
    // which carries its own newest reading and its own period — so a page
    // drawing the chart and quoting the latest figure takes both from one call
    // and cannot caption a chart with a period the number beside it does not
    // share.
  };
}

/**
 * The average deal expressed in years of the national gross wage.
 *
 * **The one cross-publisher figure on the page.** Eurostat's transaction value
 * over НСИ's published average wage, joined here because neither published
 * file may carry the other's number — the rule that keeps both of them
 * redistributable (`docs/legal.md` §НСИ).
 *
 * It reads the all-activities row rather than any sector, and gross rather than
 * net: the sector rows answer a different question, and a net figure would
 * depend on the payroll table of whichever year converted it, which is a third
 * publisher's law inside a two-publisher ratio.
 *
 * **The wage is the deal's own quarter where НСИ have published it.** Eurostat
 * disseminate a quarter's transactions weeks after НСИ publish its wages, so
 * the newest wage usually runs a quarter ahead of the newest deal, and НСИ's
 * wages are seasonal enough (2025-Q4 sat 5.1% over Q3) that the mismatch moves
 * the ratio. Both periods still come back, because they part where НСИ carry
 * no cell for the deal's quarter, and a card dated by one would hide that.
 *
 * @param {object|null} houseMarket
 * @param {object|null} sectorSalary
 * @returns {SourcedFigure & {monthlyGrossEur: number|null, dealPeriod: string|null,
 *                            wagePeriod: string|null, wagePreliminary: boolean,
 *                            wageUrl: string|null}}
 */
export function marketDealInYearsOfPay(houseMarket, sectorSalary) {
  const period = houseMarket?.ref_period ?? null;
  const deal = houseMarket?.avg_deal_eur?.series_by_period?.[period ?? ""]?.total ?? null;
  const all = (sectorSalary?.sectors ?? []).find((s) => s?.en_name === "Total") ?? null;
  const sameQuarter = all?.series_by_period?.[period ?? ""];
  const aligned = Number.isFinite(sameQuarter);
  const wage = aligned ? sameQuarter : (all?.value_eur ?? null);
  const wagePeriod = aligned ? period : (sectorSalary?.ref_period ?? null);
  return {
    ...sourced(dealInYearsOfPay(deal, wage), houseMarket?.value ?? null, {
      refPeriod: period,
      method:
        "Eurostat's average dwelling transaction divided by twelve times " +
        "НСИ's published average GROSS monthly wage across all activities. " +
        "Two publishers, joined in your browser: neither published file " +
        "carries the other's figure. Gross rather than net, because a net " +
        "wage depends on the payroll table of the year it was worked out in.",
      derivedFrom: houseMarket?.avg_deal_eur?.derived_from_api_urls ?? null,
    }),
    monthlyGrossEur: wage,
    dealPeriod: period,
    wagePeriod,
    wagePreliminary: payIsPreliminary(sectorSalary, wagePeriod),
    wageUrl: sectorSalary?.source_url ?? null,
  };
}

/**
 * The first year НСИ work the city price indices out from the Property Register.
 *
 * Their own footnote on HPI_2.6 calls it a break in the series («прекъснат
 * динамичен ред»). It is a fact about their method that no payload carries, so
 * it changes when that footnote does and never with a refresh.
 */
export const NSI_REGISTER_YEAR = 2022;

/**
 * The six cities, price movement beside sales movement.
 *
 * **Change against change, and never a level against a level.** Every НСИ city
 * series is an index or a percentage, and their own лв./кв.м survey ran to
 * 2014-Q2 and was discontinued, so no transaction price per square metre exists
 * for any Bulgarian city from any publisher. The имот.bg figures the calculator
 * shows are ASKING prices from listings — a different measurement, and putting
 * the two in one column would invent a comparison neither publisher supports.
 *
 * The two blocks are joined on the city code rather than zipped by position:
 * they come from two workbooks with two different coverage windows, and НСИ
 * publish the sales series over a shorter one.
 *
 * **Each column is dated by its own workbook and each cell by its own city, and
 * the table has no single period to be captioned with.** Three periods can
 * disagree here: HPI_2.6 and HSI_2.4.5 are separate files on НСИ's portal and
 * either can be republished first, and `build_nsi_housing_payload` dates every
 * city row by the newest quarter THAT city carries rather than by the block's,
 * so a city missing from the newest release keeps the quarter it has. The
 * payload's own `ref_period` is a fourth thing again — it belongs to the
 * national block, which this table does not draw. A caption naming one quarter
 * for all of it would put figures from two periods under a heading claiming
 * one, which is the failure that needs no wrong number to mislead.
 *
 * @param {object|null} nsiHousing
 * @param {object|null} [houseMarket]  where the page has it, for its flag
 * @returns {{pricePeriod: string|null, dealsPeriod: string|null,
 *            priceUrl: string|null, dealsUrl: string|null,
 *            cities: Array<object>}}
 */
export function marketCities(nsiHousing, houseMarket = null) {
  const price = nsiHousing?.city_price_index_yoy ?? null;
  const deals = nsiHousing?.city_deals_yoy ?? null;
  const dealsBy = new Map((deals?.cities ?? []).map((c) => [c.code, c]));
  const cities = (price?.cities ?? []).map((c) => {
    const d = dealsBy.get(c.code) ?? null;
    return {
      code: c.code,
      nameBg: c.name_bg,
      nameEn: c.name_en,
      pricePct: c.value_pct ?? null,
      pricePeriod: c.ref_period ?? null,
      pricePreliminary: nsiHousingPreliminary(c.ref_period, price.ref_period, houseMarket),
      dealsPct: d?.value_pct ?? null,
      dealsPeriod: d?.ref_period ?? null,
      // Eurostat's letter is on the price index, and says nothing of a count.
      dealsPreliminary: nsiHousingPreliminary(d?.ref_period, deals?.ref_period),
      // Each city's own history. The cross-city table prints the newest
      // quarter; whether Русе has been falling for a year or for six is what
      // the quarters before it answer, in the numbers tables under it.
      priceSeries: plotSeries(c.series_by_period, { reference: 0 }),
      dealsSeries: plotSeries(d?.series_by_period, { reference: 0 }),
    };
  });
  return {
    pricePeriod: price?.ref_period ?? null,
    dealsPeriod: deals?.ref_period ?? null,
    priceUrl: price?.source_url ?? null,
    dealsUrl: deals?.source_url ?? null,
    cities,
  };
}

/**
 * One scale covering several series, so charts drawn side by side compare.
 *
 * Runs through the same clamp `plotSeries` applies: zero is inside every scale
 * on this page, including a shared one.
 *
 * @param {Array<{min: number, max: number}>} series
 */
function sharedScale(series) {
  return {
    min: Math.min(0, ...series.map((s) => s.min)),
    max: Math.max(0, ...series.map((s) => s.max)),
  };
}

/**
 * НСИ's national house price index change — the same statistic Eurostat
 * disseminate, published here by the body that compiles it.
 *
 * Both are on the page deliberately. They agree to the decimal, and a reader
 * who checks one against the other finds that out — which is worth more than
 * either figure alone on a page arguing that its numbers are checkable.
 *
 * @param {object|null} nsiHousing
 * @returns {SourcedFigure & {newBuild: number|null, existing: number|null}}
 */
export function marketNsiNationalRate(nsiHousing) {
  const block = nsiHousing?.national_price_index_yoy ?? null;
  const at = block?.value_pct ?? {};
  return {
    ...sourced(at.total, block),
    newBuild: Number.isFinite(at.new) ? at.new : null,
    existing: Number.isFinite(at.existing) ? at.existing : null,
  };
}

/**
 * The site's one answer to "how much did homes go up in a year": НСИ's national
 * index on the same quarter a year before. The market tool's tile and the first
 * line of `/market/` both read it here, so the tile a reader taps and the
 * sentence it opens on cannot quote two figures for one fact.
 *
 * НСИ's copy of the statistic rather than Eurostat's: НСИ compile it and publish
 * about a week sooner, and theirs is the small payload the calculator, `/how/`
 * and the menu already fetch, where Eurostat's is six times the size and feeds
 * nothing else there. Eurostat's keeps its column in the rate table as the check.
 *
 * @param {object|null} nsiHousing
 * @param {object|null} [houseMarket]  where the page has it, for its flag
 * @returns {SourcedFigure & {period: string|null, preliminary: boolean}}
 */
export function marketHeadlinePrice(nsiHousing, houseMarket = null) {
  const rate = marketNsiNationalRate(nsiHousing);
  return {
    ...rate,
    period: rate.refPeriod,
    preliminary: nsiHousingPreliminary(rate.refPeriod, rate.refPeriod, houseMarket),
  };
}

/**
 * Whether НСИ may still correct a housing change they print for `period`.
 *
 * Each of their housing workbooks says it in a footnote about its newest quarter
 * («Предварителни данни за трето тримесечие»), which the payload does not carry.
 * Eurostat flag the same figure and their letter decides once they have the
 * quarter; before that, or on a page that does not load them, the newest is.
 *
 * @param {string|null} period
 * @param {string|null} newest  `ref_period` of the НСИ block `period` is from
 * @param {object|null} [houseMarket]
 */
export function nsiHousingPreliminary(period, newest, houseMarket = null) {
  if (!period) return false;
  const index = houseMarket?.price_index;
  if (period <= (index?.rate_ref_period ?? "")) {
    const flag = index.status_by_period?.[period]?.total;
    return typeof flag === "string" && flag.includes("p");
  }
  return period === newest;
}

/**
 * A published `{period: value}` map, shaped for the plot and for the table that
 * has to sit under it.
 *
 * One core for every series on `/market/`, because they differ only in where
 * the numbers come from and every one of them needs the same six things: the
 * ordered points, the extent to build an axis from, the peak and the trough and
 * the latest reading for the text alternative, and the reference the figure is
 * defined against where it has one.
 *
 * **`min` is clamped at or below zero and there is no way to raise it.** That
 * is the whole honesty contract of this file rather than a default: a y-axis
 * cropped to a property series' own range turns any of them into a cliff, and
 * the way to keep that off this page is to leave no caller a floor to set. A
 * signed series — Eurostat's annual rate ran from +34.6% to −26.8% — needs its
 * negative half, so the clamp is `min(0, smallest)` rather than a constant 0:
 * the drawn scale always CONTAINS zero, which is the property that matters, and
 * `verify_view_market.mjs` asserts it over every series function here.
 *
 * @param {Record<string, number>|null|undefined} entries
 * @param {{reference?: number|null}} [opts]  a level the figure is defined
 *   against — 100 for an index, 0 for a rate — included in the extent, because
 *   a plot whose own reference line is off the top has drawn everything except
 *   the thing it is about
 * @returns {{points: Array<{period: string, value: number}>, min: number,
 *            max: number, peak: object|null, trough: object|null,
 *            first: object|null, latest: object|null, from: string|null,
 *            to: string|null, reference: number|null}}
 */
export function plotSeries(entries, { reference = null } = {}) {
  const points = Object.keys(entries ?? {})
    .sort()
    .map((period) => ({ period, value: entries[period] }))
    .filter((p) => Number.isFinite(p.value));
  const values = points.map((p) => p.value);
  const bounds = Number.isFinite(reference) ? [...values, reference] : values;
  return {
    points,
    min: Math.min(0, ...bounds),
    max: Math.max(0, ...bounds),
    peak: points.reduce((best, p) => (best && best.value >= p.value ? best : p), null),
    trough: points.reduce((worst, p) => (worst && worst.value <= p.value ? worst : p), null),
    first: points[0] ?? null,
    latest: points[points.length - 1] ?? null,
    from: points[0]?.period ?? null,
    to: points[points.length - 1]?.period ?? null,
    reference: Number.isFinite(reference) ? reference : null,
  };
}

/**
 * A series with the provenance the caption under it has to print.
 *
 * The data and its publisher come back in one object for the reason `sourced`
 * exists: a chart is a figure, it carries the same obligation as a number, and
 * a renderer that has to fetch its source separately is one that can draw the
 * chart and forget the line.
 *
 * @param {Record<string, number>|null|undefined} entries
 * @param {object|null|undefined} block  the payload block the entries came from
 * @param {{reference?: number|null, unit?: string|null}} [opts]
 */
function sourcedSeries(entries, block, opts = {}) {
  const plotted = plotSeries(entries, opts);
  return {
    ...plotted,
    // Only where the series does run past its publisher's last quarter: a line
    // cut short of it (`marketSupply`) is all the publisher's own.
    carried: isCarried(block, plotted.to ?? "") ? block.carried : null,
    sourceUrl: block?.source_url ?? null,
    apiUrl: block?.api_url ?? null,
    dataset: block?.dataset ?? null,
    unit: opts.unit ?? block?.unit ?? null,
  };
}

/**
 * A euro series in millions of euro, which is the unit both lenders publish in.
 *
 * Eurostat's value cube is `unit: "eur"` and carries whole euro, ten digits to
 * the quarter, while `credit.json` and `mortgage.json` are both in millions of
 * them. A ratio taken across that seam is out by a factor of a million and
 * lands as a share of 0.0%, which reads as a payload that failed to fetch
 * rather than as a units error and would sit on the page unquestioned.
 */
const inMillions = (entries) =>
  Object.fromEntries(Object.entries(entries ?? {}).map(([key, value]) => [key, value / 1e6]));

/** One of a quarter's three months, from 0: the last of 2026-Q3 is 2026-09. */
const monthOf = (quarter, i) =>
  `${quarter.slice(0, 4)}-${String(3 * Number(quarter.slice(-1)) - 2 + i).padStart(2, "0")}`;

/** The month a quarter ends with: 2026-Q3 closes with 2026-09. */
export const closingMonth = (quarter) => monthOf(quarter, 2);

/** The month a year closing with `month` opens with: 2025-10 for 2026-09. */
const openingMonth = (month) => {
  const [year, m] = month.split("-").map(Number);
  return m === 12 ? `${year}-01` : `${year - 1}-${String(m + 1).padStart(2, "0")}`;
};

/** One field lifted out of a `{period: {total, new, existing}}` map. */
function field(series, name) {
  return Object.fromEntries(
    Object.entries(series ?? {})
      .map(([period, row]) => [period, row?.[name]])
      .filter(([, value]) => Number.isFinite(value))
  );
}

/**
 * The quarterly transaction count as a series, for drawing.
 *
 * The page's lead finding is a change in VOLUME over time and it was one number
 * and a percentage — the shape that number sits in is the argument, and thirty-
 * seven quarters of it are already in the payload. What comes back is the data;
 * the geometry is the component's, the way `systemWedgeLadder` feeds the tax
 * wedge. `moves` is the change over a year НСИ print for each quarter.
 *
 * @param {object|null} houseMarket
 */
export function marketVolumeSeries(houseMarket) {
  const block = houseMarket?.deals ?? null;
  return {
    ...sourcedSeries(field(block?.series_by_period, "total"), block),
    moves: field(block?.announced?.series_by_period, "total"),
  };
}

/**
 * **Twenty-one years of the official house price index**, as НСИ compile it and
 * Eurostat disseminate it.
 *
 * Eighty-five quarters were in the payload and the page rendered one number out
 * of that block. What the series carries and the number cannot: the index
 * doubled to 2008, gave back more than a third of it by 2012, and has tripled
 * since — so a reader asking "can this fall" has the publisher's own answer
 * instead of ours. **That is the reason it is here and also the reason the page
 * may not caption it**: showing a bust and today's level on one line is a fact;
 * saying what the pair means is a position.
 *
 * The reference is 100, which is the 2015 base the index is defined against and
 * not a judgement about 2015. **Nominal**, and the page has to say so — nothing
 * published here deflates a quarterly series back to 2005, because the HICP
 * index on this site is annual and starts at 2020.
 *
 * @param {object|null} houseMarket
 * @param {"total"|"new"|"existing"} [purchase]
 */
export function marketPriceIndexSeries(houseMarket, purchase = "total") {
  const block = houseMarket?.price_index ?? null;
  return {
    ...sourcedSeries(field(block?.series_by_period, purchase), block, {
      reference: 100,
      unit: block?.unit ?? null,
    }),
    // Eurostat's own letters on their own points, for the quarters they flagged.
    flags: flagsFor(block?.status_by_period, purchase),
    // The change over a year as its publisher prints it, Eurostat's as far as
    // they have got: 286 € over 256 € is a tenth off the +11,8% НСИ announce.
    moves: {
      ...field(block?.announced?.series_by_period, purchase),
      ...field(block?.annual_rate_pct, purchase),
    },
    // **The base year travels with the series, and it is never written down.**
    // Every sentence that makes the index readable names it — «×1 = колкото
    // през 2015 г.» — and Eurostat rebase: `I25_Q` is the same measurement
    // putting today at 109 instead of 273. A year typed into the copy stays
    // right for one rebasing and is then a claim contradicted by every digit
    // beside it, silently, because nothing recomputes prose.
    baseYear: block?.base_year ?? null,
  };
}

/**
 * The SAME index deflated, on the same base and the same quarters.
 *
 * A column of the numbers table and never a line of the chart: a deflated level
 * is a price nobody paid. Eurostat's deflator is their own too, so nothing on
 * the page sets this column against the site's inflation.
 *
 * `tipsho30` has no purchase dimension: Eurostat deflate the total only, so
 * there is no split to be had and nothing here may imply one.
 *
 * @param {object|null} houseMarket
 */
export function marketPriceIndexRealSeries(houseMarket) {
  const block = houseMarket?.price_index_real ?? null;
  return {
    ...sourcedSeries(block?.series_by_period, block, {
      reference: 100,
      unit: block?.unit ?? null,
    }),
    flags: flagsFor(block?.status_by_period, null),
    baseYear: block?.base_year ?? null,
  };
}

/**
 * What everything people buy costs together, on the price index's own base:
 * the site's one measure of inflation, set beside the homes line.
 *
 * Not the deflator inside `tipsho30`. That one is a national-accounts price of
 * household spending, it stands at 180 where the consumer index stands at 149,
 * and a reader who has been to `/inflacia/` would find two answers here to what
 * 100 € of 2015 is. Null unless both indices are on one base year.
 *
 * @param {object|null} hicpHeadline
 * @param {number|null} baseYear  the house price index's own
 * @returns {null|{value: number, refPeriod: string, sourceUrl: string|null,
 *            apiUrl: string|null}}
 */
export function marketGeneralPrices(hicpHeadline, baseYear) {
  const latest = hicpHeadline?.latest_index ?? null;
  if (!Number.isFinite(latest?.value) || !latest.time) return null;
  if (!Number.isInteger(baseYear) || hicpHeadline?.index_base_year !== baseYear) return null;
  return {
    value: latest.value,
    refPeriod: latest.time,
    sourceUrl: hicpHeadline.source_url ?? null,
    apiUrl: hicpHeadline.api_url_index ?? null,
  };
}

/**
 * The publisher's flags at the periods they apply to, keyed by period.
 *
 * Sparse in, sparse out. A quarter Eurostat did not flag has no entry, so the
 * presence of one MEANS something rather than being a default a renderer has to
 * filter — and a chart marking every quarter marks nothing.
 *
 * @param {Record<string, string|Record<string,string>>|null|undefined} status
 * @param {string|null} purchase  the field, or null where the cube has no split
 */
function flagsFor(status, purchase) {
  return Object.fromEntries(
    Object.entries(status ?? {})
      .map(([period, value]) => [
        period,
        typeof value === "string" ? value : (value?.[purchase ?? ""] ?? null),
      ])
      .filter(([, letter]) => Boolean(letter))
  );
}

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

/**
 * What a dwelling changed hands for, quarter by quarter, split by purchase type.
 *
 * **Split rather than total, and that is what makes it drawable.** The average
 * deal is a mean over whatever was sold that quarter, so a total line moves with
 * the mix of new builds and existing dwellings as well as with prices — and a
 * line chart invites exactly the reading that mix will not support. Within one
 * purchase type the mix is far narrower, and the two lines drawn apart show the
 * gap between them, which is the thing the mix caveat is about.
 *
 * @param {object|null} houseMarket
 * @param {"total"|"new"|"existing"} [purchase]
 */
export function marketAverageDealSeries(houseMarket, purchase = "existing") {
  const block = houseMarket?.avg_deal_eur ?? null;
  return {
    // Attributed to the VALUE cube, which is where the euro figure comes from
    // and the only block of the three carrying a page to link. `avg_deal_eur`
    // is ours and has no `source_url` of its own by design — a derived block
    // that cited a publisher's page would be attributing our division to them.
    ...sourcedSeries(field(block?.series_by_period, purchase), houseMarket?.value ?? null),
    // The disclosure travels with the drawing: this is the one series on the
    // page that is ours rather than a publisher's.
    derivedFrom: block?.derived_from_api_urls ?? null,
  };
}

/**
 * How much of what households paid for homes came from a bank loan — counted
 * two ways, neither of them captioned as the true one.
 *
 * **Nobody publishes this and every half of it is published** (P11): Eurostat
 * carry what households paid for dwellings, БНБ the housing loan book and ЕЦБ
 * the monthly new business. The division happens in the reader's own tab
 * because no file here may hold a second publisher's number (`docs/legal.md`).
 *
 * `net` is БНБ's book at one month-end against the same month a year before, so
 * everything repaid is already out of it; it reaches back to the first year
 * Eurostat's value cube covers whole and goes below zero in a year the book
 * shrank. `gross` is every euro ЕЦБ record as lent on a new home loan, less the
 * part they mark as a household repricing one it already had; it starts where
 * that split series starts. The two bracket the answer, which is why both are
 * drawn and neither is drawn alone.
 *
 * **`axis`, `offset` and `span` are what let them share one x-axis.** The two
 * records are of different lengths, and a shorter line placed at its own
 * indices is stretched across the whole box with every reading under a year it
 * does not describe. Cutting both to one window would cure that and throw away
 * the reach-back that is the longer line's whole point, so the window is the
 * union and each line carries where it starts inside it.
 *
 * **Twelve months that end with a quarter, on both sides of the division**, and
 * the newest quarter's year rather than the last whole calendar one. Three
 * quarters of spending under twelve months of lending would be a share wrong by
 * the missing quarter, with nothing on the picture to say the windows differ.
 *
 * @param {object|null} houseMarket
 * @param {object|null} credit
 * @param {object|null} mortgage
 */
export function marketBorrowedShare(houseMarket, credit, mortgage) {
  const value = houseMarket?.value ?? null;
  const paid = inMillions(trailingYearTotals(field(value?.series_by_period, "total"), 4));

  const book = credit?.outstanding ?? null;
  const net = sharePctByKey(trailingYearGrowth(book?.volume_by_period?.housing), paid);

  const volume = mortgage?.new_business?.monthly_volume ?? null;
  const split = mortgage?.new_business_split ?? null;
  // Read only when the payload says it is euro throughout: ЕЦБ publish the
  // months before the changeover in leva, and a series that still carried them
  // would draw that half 1.96 times too high against a euro denominator.
  const inEuro = volume?.currency === "EUR" ? volume.series_by_period : null;
  const lent = trailingYearTotals(lessSharePct(inEuro, split?.renegotiated_share_by_period), 12);
  const gross = sharePctByKey(lent, paid);

  const axis = [...new Set([...Object.keys(net), ...Object.keys(gross)])].sort();
  const placed = (entries, opts) => {
    const series = sourcedSeries(entries, value, opts);
    return { ...series, span: axis.length, offset: axis.indexOf(series.from ?? "") };
  };

  // The newest year BOTH counts have, as the two ends of one answer. One that
  // only one of them reaches is in the numbers table and not in the sentence:
  // "between 56 and 78" over two different years is a range nobody measured.
  const both = axis.filter((y) => Number.isFinite(net[y]) && Number.isFinite(gross[y])).at(-1);
  const ends = both ? [net[both], gross[both]].sort((a, b) => a - b) : null;

  return {
    axis,
    // The year's first and last month, which is how a sentence names it: the
    // quarter's own months would say the share is of those three.
    between: ends
      ? {
          period: both,
          opens: openingMonth(closingMonth(both)),
          closes: closingMonth(both),
          low: ends[0],
          high: ends[1],
        }
      : null,
    // Attributed to the VALUE cube, which is the denominator of both lines and
    // the only block among the four carrying a page a reader can browse. Each
    // lender's own file is cited beside it rather than folded in: the claim is
    // that three publishers were joined here and not by any of them.
    net: placed(net, {
      // Zero is a reading on this line: below it, the banks' book shrank over
      // the year, which is a different statement from lending a little.
      reference: 0,
      unit: "percent_of_value_paid",
    }),
    gross: placed(gross, { unit: "percent_of_value_paid" }),
    // ONE disclosure for one chart, so the queries travel together. Split per
    // line it would be two `p.ours` blocks three paragraphs apart, each
    // discharging half of a licence condition on one picture.
    derivedFrom: [
      value?.api_url,
      paid[value?.carried?.to ?? ""] ? value.carried.url : null,
      book?.source_url,
      volume?.source_url,
      split?.source_url,
    ].filter(Boolean),
    lenderUrls: { net: book?.source_url ?? null, gross: volume?.source_url ?? null },
    // The changeover the copy names, from the payload that did the converting.
    convertedBefore: inEuro ? (volume.converted_before ?? null) : null,
  };
}

/**
 * The share of people whose housing costs pass 40% of their household income,
 * every year EU-SILC has published one.
 *
 * Twenty annual points, of which the page showed the newest. The series is not
 * a trend — 21.2% in 2007, 5.9% in 2010, 20.7% in 2016, 6.9% in 2025 — and a
 * single reading of a figure that has swung by fifteen points twice tells a
 * reader almost nothing about it.
 *
 * @param {object|null} structure
 */
export function marketOverburdenSeries(structure) {
  const block = structure?.housing_cost_overburden ?? null;
  return {
    ...sourcedSeries(block?.series_by_period, block),
    // The newest reading and the year it belongs to, so a sentence naming the
    // figure takes it from the same place the chart does. Read off the block
    // rather than off the last point: the payload states which year it is
    // describing, and the last key in a series is a different fact that
    // happens to agree.
    value: Number.isFinite(block?.value_pct) ? block.value_pct : null,
    refPeriod: block?.ref_period ?? null,
  };
}

/**
 * What renting costs against a year earlier — the calculator's own line, read
 * here rather than fetched again.
 *
 * **The `source_url` is the payload's and the `api_url` is the row's**, and
 * that pairing is the whole reason this is wiring rather than a lookup in the
 * template. `hicp_categories.json` carries one publisher page for the whole
 * cube and a query per row, so a caption built from the row alone has no
 * databrowser link to offer and sends a reader to raw JSON as its FIRST
 * destination — on the page whose argument is that a sceptic can follow the
 * link and check.
 *
 * CP041 is actual rents paid for housing, not imputed rent and not the whole of
 * CP04, which sweeps in water, electricity and gas. A section asking what
 * housing costs against incomes would read very differently on CP04.
 *
 * **It is every actual rent, not only a tenant's own home.** Eurostat's label
 * for the code is «Actual rental payments made for housing», and it splits one
 * level down into CP0411 (a tenant's main residence) and CP0412 (other actual
 * rentals — a second home, a garage). We publish level 2 and not level 3, so
 * the split is not in the payload and the copy beside this figure says «наемите»
 * rather than naming a tenant's own rent. Narrowing that sentence would claim
 * CP0411 while showing CP041.
 *
 * @param {object|null} hicpCategories
 */
export function marketRent(hicpCategories) {
  const row =
    (hicpCategories?.categories ?? [])
      .flatMap((c) => c.groups ?? [])
      .find((g) => g?.cp_code === "CP041") ?? null;
  if (!row) return null;
  return {
    ...sourced(row.annual_rate_pct, null, { refPeriod: row.ref_period ?? null }),
    sourceUrl: hicpCategories?.source_url ?? null,
    apiUrl: row.api_url ?? null,
  };
}

/**
 * Rents by month from the year both indices are set to 100 in, with home prices
 * beside them: Eurostat's own levels, so either line reads as what a hundred
 * euro of that year has become.
 *
 * Prices are a quarter's and rents a month's, on one scale of months. `grid`
 * puts a quarter at the middle one of its three, and `byMonth` answers for each
 * of the three, so a finger on August reads the quarter August is in, its dot
 * on the line at `drawn`. The two end where their publishers do: rents are out
 * months ahead.
 *
 * @param {object|null} hicpCategories
 * @param {ReturnType<typeof marketPriceIndexSeries>} homes
 */
export function marketRentSeries(hicpCategories, homes) {
  const block = hicpCategories?.rents ?? null;
  const base = block?.index_base_year ?? null;
  const since = (entries) => entries.filter(([period]) => period >= String(base));
  const rents = plotSeries(Object.fromEntries(since(Object.entries(block?.index_by_period ?? {}))));
  if (!Number.isInteger(base) || !rents.points.length) return null;
  const quarters = since((homes?.points ?? []).map((p) => [p.period, p.value])).filter(
    ([quarter]) => monthOf(quarter, 1) <= rents.to
  );
  const beside = homes?.baseYear === base && quarters.length > 1;
  const first = rents.points.findIndex((p) => beside && p.period === monthOf(quarters[0][0], 1));
  return {
    baseYear: base,
    rents: {
      ...rents,
      sourceUrl: hicpCategories.source_url ?? null,
      apiUrl: block.api_url_index ?? null,
    },
    homes:
      first < 0
        ? null
        : {
            ...homes,
            ...plotSeries(Object.fromEntries(quarters)),
            grid: { n: (rents.points.length + 2) / 3, offset: first / 3 },
            byMonth: quarters.flatMap(([quarter, value], q) =>
              [0, 1, 2].map((i) => {
                const toward = i === 1 ? value : quarters[q + i - 1]?.[1];
                return {
                  period: monthOf(quarter, i),
                  value,
                  drawn: toward === undefined ? null : value + (toward - value) / 3,
                };
              })
            ),
          },
  };
}

/**
 * What 100 € of the base year became as rent and as a home, for the sentence
 * that reads prices against incomes. `reversed` is when the two disagree: homes
 * under their usual ratio to incomes and still ahead of rents, or the other way.
 * No percentage of one against the other leaves here (`docs/math.md` §"House
 * prices against income").
 *
 * @param {ReturnType<typeof marketRentSeries>} lines
 * @param {number} offPct  `marketPriceToIncome().reading.offPct`
 */
export function homesAgainstRents(lines, offPct) {
  if (!lines?.homes) return null;
  const [rent, home] = [lines.rents.latest.value, lines.homes.latest.value];
  return {
    year: lines.baseYear,
    rent,
    home,
    reversed: offPct * (Math.round(home) - Math.round(rent)) < 0,
  };
}

/** Софийска област, whose offices sit in the capital: it has no city of its own. */
const SOFIA_REGION_CODE = "sofia-oblast";

/**
 * How many years of the local average pay one home costs, in every city with
 * both halves published.
 *
 * **THE JOIN HAPPENS HERE AND MAY NEVER HAPPEN IN A PAYLOAD.** имот.bg's median
 * is ours over their district averages; the wage is НСИ's cell, unmodified.
 * НСИ's licence §2.1.1 forbids distributing производни и сборни произведения,
 * so no file this repository publishes may carry a figure computed over their
 * cells — the division exists in the reader's tab and nowhere else, exactly as
 * `view/payroll.js#regionGap` does it (docs/legal.md §НСИ). Moving this into
 * the pipeline to simplify the wiring would breach the licence.
 *
 * **The wage is SELECTED at one quarter, never averaged over the year.** НСИ
 * publish quarters; a year's mean is a figure they did not print, and the newest
 * year has two quarters in it rather than four — so a mean would compare half a
 * year against a whole one, on a series that rises through the year, and the
 * bias would run in the direction of the finding. The anchor is the quarter the
 * payload's own `ref_period` names, read at that same quarter in every earlier
 * year, so both ends of a comparison describe the same season.
 *
 * **NET, at the payroll table this build ships.** The reader's own years-to-buy
 * in `HomeRow` divides by take-home, and two figures called the same thing on
 * one site may not be a third apart. The conversion is `bgNetSalary`, the same
 * one the calculator runs on the reader's own pay, and the section says whose
 * table it is: below the insurance ceiling it is one factor applied to every
 * city and every year, so it moves the level and no comparison here.
 *
 * **A city missing either half is NAMED, not dropped.** имот.bg serve no page
 * for Софийска област and their archive reaches back further for some cities
 * than others, so НСИ's области outnumber the rows. A reader who knows their
 * own place is absent and cannot find out that it is absent has been told the
 * table is the country. `why` keeps the reasons apart, because each is false of
 * the others: `noTown` is an област with no city of its own to price, `noPrice`
 * a city имот.bg give no price for this year, and `short` one whose archive
 * starts after the base year.
 *
 * @param {object|null} cityPrice     data.cityPrice (city_price.json)
 * @param {object|null} regionSalary  data.regionSalary (region_salary.json)
 * @param {object|null} payroll       data.payroll (payroll.json)
 * @returns {{rows: Array<object>, omitted: Array<object>, quarter: string|null,
 *            baseYear: number|null, latestYear: number|null, years: number[],
 *            refPeriod: string|null, preliminary: boolean, m2: number,
 *            against: {state: "dearer"|"cheaper", cities: number},
 *            medianChangePct: number|null, aboveCapital: Array<object>,
 *            capital: object|null, most: object|null,
 *            priceUrl: string|null, wageUrl: string|null,
 *            wageUrlBg: string|null}}
 */
export function marketCityAffordability(cityPrice, regionSalary, payroll) {
  const empty = {
    rows: [],
    omitted: [],
    quarter: null,
    baseYear: null,
    latestYear: null,
    years: [],
    refPeriod: null,
    preliminary: false,
    m2: HOME.m2Default,
    against: { state: "dearer", cities: 0 },
    medianChangePct: null,
    aboveCapital: [],
    most: null,
    priceUrl: null,
    wageUrl: null,
    wageUrlBg: null,
  };

  const refPeriod = String(regionSalary?.ref_period ?? "");
  const match = /^(\d{4})-(Q[1-4])$/.exec(refPeriod);
  if (!match) return empty;
  const [, refYearText, quarter] = match;
  const refYear = Number(refYearText);

  const regions = Array.isArray(regionSalary?.regions) ? regionSalary.regions : [];
  const cities = Array.isArray(cityPrice?.cities) ? cityPrice.cities : [];
  if (!regions.length || !cities.length) return empty;

  /**
   * **THE WINDOW IS THE OVERLAP, AND NEITHER PUBLISHER SETS IT ALONE.**
   *
   * The two release on their own clocks: НСИ publish a quarter of the new year
   * around the middle of it, имот.bg's archive gains its row whenever they
   * recompute. Ended at НСИ's own year, the first release of a January nobody
   * had scraped yet failed EVERY city's newest-year check at once and the whole
   * section stopped rendering — 25 cities gone, no error, no empty state,
   * because a table of nothing is what "no city has both halves" produces.
   *
   * So the window is the years both sides carry: the anchor quarter present for
   * every област, and a price published for at least one град. Whichever
   * publisher is ahead, the table shows the newest year that can actually be
   * computed, and it moves on its own when the other one catches up.
   */
  const wageYears = new Set(
    regions.length
      ? Object.keys(regions[0]?.series_by_period ?? {})
          .filter((key) => key.endsWith(`-${quarter}`))
          .map((key) => Number(key.slice(0, 4)))
          .filter((year) =>
            regions.every((region) =>
              Number.isFinite(region?.series_by_period?.[`${year}-${quarter}`])
            )
          )
      : []
  );
  const priceYears = new Set(
    cities.flatMap((city) =>
      (Array.isArray(city?.historical) ? city.historical : [])
        .filter((entry) => Number.isFinite(entry?.eur_per_m2_median))
        .map((entry) => entry.year)
    )
  );
  const shared = [...wageYears].filter((year) => priceYears.has(year) && year <= refYear).sort();
  // The set of the build's day, as every pay on the site is worked out.
  const params = payrollParams(payrollShown(payroll, ""));
  if (shared.length < 2 || !params) return empty;
  const baseYear = shared[0];
  const latestYear = shared[shared.length - 1];

  const years = [];
  for (let year = baseYear; year <= latestYear; year += 1) years.push(year);
  const priceBy = new Map(cities.map((city) => [city?.code, city]));
  const m2 = HOME.m2Default;

  const rows = [];
  // Every city with this year's figure, including one with no row for want of
  // the base year: where a home takes the most years is a question about now.
  const today = [];
  const omitted = [];
  for (const region of regions) {
    const code = region?.code ?? "";
    const city = priceBy.get(code) ?? null;
    // Through the picker's own renamer, so «София(столица)» reaches this table
    // as «София» and Софийска област is not the row above it wearing the same
    // word. One implementation with the control a reader picked their област in.
    const names = {
      code,
      bgName: regionDisplayName(region?.bg_name, "bg"),
      enName: regionDisplayName(region?.en_name, "en"),
    };
    if (!city) {
      omitted.push({ ...names, why: code === SOFIA_REGION_CODE ? "noTown" : "noPrice" });
      continue;
    }

    const points = yearsOfPayPoints(city, region, { quarter, years, params, m2 });

    // Both ends or no row. A city имот.bg's archive reaches back three years for
    // is a real reading and an unreal comparison: printed in a column headed
    // with the base year it would report a change over a window it does not
    // cover, and the digits either side of it would be right.
    const first = points[0] ?? null;
    const last = points[points.length - 1] ?? null;
    if (last?.year !== latestYear) {
      omitted.push({ ...names, why: "noPrice" });
      continue;
    }
    today.push({ ...names, latest: last });
    if (first.year !== baseYear) {
      omitted.push({ ...names, why: "short" });
      continue;
    }

    rows.push({
      ...names,
      points,
      base: first,
      latest: last,
      changePct: ((last.value - first.value) / first.value) * 100,
    });
  }

  // Most years first, which is the order the finding is in: the capital is not
  // at the top of it. Ties by код, so the order is stable across builds.
  const byYears = (a, b) => b.latest.value - a.latest.value || a.code.localeCompare(b.code);
  rows.sort(byYears);

  const capital = rows.find((row) => row.code === SOFIA_CITY_CODE) ?? null;
  const went = (way) => rows.filter((row) => divisionRateState(row.changePct) === way).length;
  const [dearer, cheaper] = [went("up"), went("down")];

  return {
    rows,
    omitted,
    quarter,
    baseYear,
    latestYear,
    years,
    refPeriod,
    // Of the newest wage the table divides by, which is a year older than НСИ's
    // newest while имот.bg's archive trails it.
    preliminary: payIsPreliminary(regionSalary, latestYear),
    m2,
    // Which way most of the cities went against pay, and how many of them:
    // counted off the changes as the table prints them.
    against:
      cheaper > dearer
        ? { state: "cheaper", cities: cheaper }
        : { state: "dearer", cities: dearer },
    medianChangePct: median(rows.map((row) => row.changePct)),
    aboveCapital: capital
      ? rows.filter((row) => row.code !== capital.code && row.latest.value >= capital.latest.value)
      : [],
    capital,
    most: today.sort(byYears)[0] ?? null,
    priceUrl: cityPrice?.source_url ?? null,
    wageUrl: regionSalary?.source_url ?? null,
    wageUrlBg: regionSalary?.source_url_bg ?? null,
  };
}

/**
 * One city's years of pay, a point per year that has both halves at `quarter`.
 *
 * The one definition of «години заплата»: `marketCityAffordability` above and
 * each city's own page both read it, so the figure a reader meets in the
 * cross-city table and on the city's page cannot be two sums.
 *
 * @param {object} city    a `city_price.json` row
 * @param {object} region  the `region_salary.json` row with the same code
 * @param {{quarter: string, years: number[], params: object, m2: number}} at
 * @returns {Array<{year: number, value: number, gross: number, net: number, eurPerM2: number}>}
 */
export function yearsOfPayPoints(city, region, { quarter, years, params, m2 }) {
  const priceBy = new Map(
    (Array.isArray(city?.historical) ? city.historical : [])
      .filter((entry) => Number.isFinite(entry?.eur_per_m2_median))
      .map((entry) => [entry.year, entry])
  );
  const points = [];
  for (const year of years) {
    const entry = priceBy.get(year);
    const gross = region?.series_by_period?.[`${year}-${quarter}`];
    if (!entry || !Number.isFinite(gross) || gross <= 0) continue;
    const net = bgNetSalary(gross, params).net;
    const value = homeYears(entry.eur_per_m2_median * m2, net);
    if (!Number.isFinite(value)) continue;
    points.push({ year, value, gross, net, eurPerM2: entry.eur_per_m2_median });
  }
  return points;
}

/**
 * The asking price per m² in every city имот.bg publish one for, dearest first.
 *
 * Each row keeps its own page and its own snapshot day: 27 pages are read over
 * a couple of minutes and recomputed on имот.bg's schedule, so one date for
 * the table would misdate whichever city was not on it (`payloads.js` takes
 * the oldest for the same reason). The median is ours over their district
 * averages, which is why `ours` travels with the rows rather than the copy.
 *
 * @param {object|null} cityPrice  data.cityPrice (city_price.json)
 * @returns {{rows: Array<{code: string, bgName: string, enName: string,
 *            eurPerM2: number, districts: number|null, pageDate: string|null,
 *            sourceUrl: string|null}>, asOf: string|null, sourceUrl: string|null}}
 */
export function marketCityPrices(cityPrice) {
  const cities = Array.isArray(cityPrice?.cities) ? cityPrice.cities : [];
  const rows = cities
    .filter((city) => Number.isFinite(city?.eur_per_m2_median) && city.eur_per_m2_median > 0)
    .map((city) => ({
      code: String(city.code ?? ""),
      bgName: String(city.bg_name ?? ""),
      enName: String(city.en_name ?? ""),
      eurPerM2: city.eur_per_m2_median,
      districts: Number.isFinite(city.n_districts) ? city.n_districts : null,
      pageDate: city.snapshot_date ?? null,
      sourceUrl: city.source_url ?? null,
    }))
    .sort((a, b) => b.eurPerM2 - a.eurPerM2 || a.code.localeCompare(b.code));
  return {
    rows,
    asOf: imotDay(cityPrice),
    sourceUrl: cityPrice?.source_url ?? null,
  };
}

/**
 * The middle of a list, or null where there is nothing to take a middle of.
 *
 * @param {number[]} values
 * @returns {number|null}
 */
export function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// ---------------------------------------------------------------------------
// Bulgaria against the EU
// ---------------------------------------------------------------------------

/**
 * The neighbour named beside the EU average: Romania, the one bordering member
 * Eurostat publish a house price index for (the payload's `not_published` says
 * why Greece is absent). Exported so a page names it from here, never from a
 * literal of its own.
 */
export const EU_NEIGHBOUR = "RO";
const EU_AVERAGE = "EU27_2020";
const EURO_AREA = "EA21";

/**
 * The three spans a country is ranked over: a year, five years, and since the
 * base year, which is the average of its four quarters and so 100 by definition.
 */
export const EU_HORIZONS = Object.freeze(["year", "five", "base"]);

/**
 * Where Bulgaria stands among the EU members on one span, nominal or deflated.
 *
 * **The 1-year nominal change is Eurostat's own `RCH_A`, read rather than
 * computed**: from the index it misses theirs by up to 0,05 pp, enough to swap
 * two neighbours. Every other change is ours, two cells of one country's
 * series divided, and comes back with `method` and the query that reproduces
 * it. Ranked among member states only; the EU and the euro area are reported
 * beside the ranking, never inside it. A country without both cells has no row
 * rather than a blank one, and `of` counts the rows that are there. Every member
 * outside that count is named: `missing` has no figure for this span, and
 * `unpublished` has no index at all (the payload's `not_published`).
 *
 * @param {object|null} block  price_index_eu or price_index_real_eu
 * @param {"year"|"five"|"base"} horizon
 * @param {string} neighbour
 */
function euRanking(block, horizon, neighbour) {
  const series = block?.series_by_geo ?? {};
  const quarters = Object.keys(series.BG ?? {}).sort();
  const to = quarters[quarters.length - 1] ?? null;
  const years = { year: 1, five: 5 }[horizon];
  const base = Number.isFinite(block?.base_year) ? String(block.base_year) : null;
  const from = years ? quarterYearAgo(to, years) : base;
  const verbatim =
    horizon === "year" && block?.rate_ref_period === to && Boolean(block?.annual_rate_pct);
  const change = (geo) => {
    if (verbatim) return block.annual_rate_pct[geo] ?? null;
    const now = series[geo]?.[to ?? ""];
    // The base year averages 100 by the index's definition, which the
    // pipeline gates on every country; dividing by 100 is reading that base.
    return horizon === "base" ? changePct(now, 100) : changePct(now, series[geo]?.[from ?? ""]);
  };
  const flag = (geo) =>
    (verbatim ? block?.rate_status?.[geo] : block?.status_by_geo?.[geo]?.[to ?? ""]) ?? null;
  const members = Object.keys(series).filter((geo) => geo !== EU_AVERAGE && geo !== EURO_AREA);
  const rows = rankDescending(Object.fromEntries(members.map((geo) => [geo, change(geo)])), 1).map(
    ({ key, value, rank }) => ({ geo: key, value, rank, flag: flag(key) })
  );
  const row = (geo) => rows.find((r) => r.geo === geo) ?? null;
  const aggregate = (geo) => {
    const value = change(geo);
    return Number.isFinite(value) ? { geo, value, flag: flag(geo) } : null;
  };
  return {
    horizon,
    from,
    to,
    rows,
    of: rows.length,
    bg: row("BG"),
    neighbour: row(neighbour),
    eu: aggregate(EU_AVERAGE),
    euroArea: aggregate(EURO_AREA),
    missing: members.filter((geo) => !row(geo)).sort(),
    // The pipeline types the list, so a member whose series has since arrived
    // is still on it, and is ranked above by its own figure.
    unpublished: Object.keys(block?.not_published ?? {})
      .filter((geo) => !series[geo])
      .sort(),
    sourceUrl: block?.source_url ?? null,
    apiUrl: verbatim ? (block?.api_url_rate ?? null) : (block?.api_url ?? null),
    method: verbatim
      ? null
      : horizon === "base"
        ? "Each country's index at the quarter Bulgaria's series ends, against its own " +
          "base-year average of 100, as a percentage change."
        : "Each country's index at the quarter Bulgaria's series ends, against the same " +
          "quarter " +
          (horizon === "five" ? "five years" : "one year") +
          " earlier in that country's own series, as a percentage change.",
    derivedFrom: verbatim ? null : block?.api_url ? [block.api_url] : null,
  };
}

/**
 * Bulgaria's house prices against every EU member, the EU and the euro area.
 *
 * Six rankings, a year, five years and since the base year, each nominal and
 * deflated, and one chart per side: Bulgaria, the EU average and the neighbour
 * on one shared scale from zero, each line with Eurostat's flags on it. The
 * deflated side is the one that answers "did homes get dearer than everything
 * else", and it can lag the nominal one by a quarter, so each side carries its
 * own `to`.
 *
 * @param {object|null} houseMarket
 * @param {string} [neighbour]
 */
export function marketEuComparison(houseMarket, neighbour = EU_NEIGHBOUR) {
  const side = (block) => {
    const lines = [EU_AVERAGE, "BG", neighbour]
      .filter((geo) => block?.series_by_geo?.[geo])
      .map((geo) => ({
        geo,
        ...sourcedSeries(block.series_by_geo[geo], block, { reference: 100 }),
        flags: flagsFor(block?.status_by_geo?.[geo], null),
      }));
    return {
      rankings: Object.fromEntries(EU_HORIZONS.map((h) => [h, euRanking(block, h, neighbour)])),
      lines,
      scale: sharedScale(lines),
      baseYear: block?.base_year ?? null,
    };
  };
  return {
    neighbour,
    nominal: side(houseMarket?.price_index_eu ?? null),
    real: side(houseMarket?.price_index_real_eu ?? null),
  };
}

/**
 * A ranking of the members as the table the page draws it: the members in rank
 * order, and the EU and euro-area averages placed where their own figure falls
 * but never given a rank (`euRanking` says why they are not in it). `scale`
 * spans every row and zero, so each row's bar is read from the same baseline.
 *
 * @param {{rows?: Array<{geo: string, value: number, rank: number}>,
 *          eu?: {geo: string, value: number}|null,
 *          euroArea?: {geo: string, value: number}|null}|null} ranking
 */
export function rankedWithAverages(ranking) {
  const averages = [ranking?.eu, ranking?.euroArea]
    .filter((a) => a && Number.isFinite(a.value))
    .map((a) => ({ ...a, rank: null }));
  // A stable sort over members-then-averages: an average level with a member
  // sits under it, so the ranked row is never the one displaced.
  const rows = [...(ranking?.rows ?? []), ...averages].sort((a, b) => b.value - a.value);
  const values = rows.map((r) => r.value);
  return { rows, scale: { min: Math.min(0, ...values), max: Math.max(0, ...values) } };
}

// ---------------------------------------------------------------------------
// Supply: permits and the cost of building
// ---------------------------------------------------------------------------

/**
 * A construction block's newest quarter: the index, Eurostat's own change on
 * the same quarter a year earlier, and that rate's flag. Dated by the block's
 * own `ref_period`, which runs on another clock than the deals beside it.
 *
 * @param {object|null} block  building_permits or construction_cost
 */
function supplyQuarter(block) {
  const period = block?.ref_period ?? null;
  return {
    period,
    index: sourced(block?.series_by_period?.[period ?? ""], block, { refPeriod: period }),
    changePct: sourced(block?.annual_rate_pct?.[period ?? ""], block, { refPeriod: period }),
    flag: block?.rate_status_by_period?.[period ?? ""] ?? null,
  };
}

/**
 * The permits' newest quarter: Eurostat's own change, or for the weeks НСИ are a
 * quarter ahead, the change between two of НСИ's counts.
 *
 * @param {object|null} permits  Eurostat's block
 * @param {object|null} counted  НСИ's
 */
function permitsQuarter(permits, counted) {
  const theirs = supplyQuarter(permits);
  const period = counted?.ref_period ?? null;
  if (!period || period <= (theirs.period ?? "")) return theirs;
  const counts = counted.series_by_period ?? {};
  return {
    period,
    index: sourced(null, permits, { refPeriod: period }),
    changePct: sourced(changePct(counts[period], counts[quarterYearAgo(period) ?? ""]), counted, {
      refPeriod: period,
      method: "This quarter's permits against the same quarter one year earlier, both НСИ's.",
      derivedFrom: [counted.source_url],
    }),
    flag: null,
  };
}

/** Dwellings as thousands of them, the unit of Eurostat's yearly count. */
const inThousands = (count) => (Number.isFinite(count) ? count / 1000 : null);

/**
 * Permits by year, with the year still running as far as it has got.
 *
 * Eurostat's yearly count comes out once the year is over, so on its own the
 * chart ends a year behind the news. НСИ count each quarter about a month after
 * it, and theirs carry the picture on: `value` is the whole year where one is
 * out, and `sofar` the quarters the newest year has reached, **in every year**,
 * because nine months under a column of twelve read as a collapse.
 *
 * A year НСИ's sheet does not reach back to is split by Eurostat's own quarterly
 * index of the same permits. Once НСИ have the fourth quarter the year is whole
 * and nothing is split.
 *
 * @param {object|null} permits  `house_market.json`'s block
 * @param {object|null} counted  `nsi_housing.json`'s block
 */
function permitsByYear(permits, counted) {
  const annual = permits?.annual ?? null;
  const counts = counted?.series_by_period ?? {};
  const newest = /^(\d{4})-Q([1-4])$/.exec(counted?.ref_period ?? "");
  const published = annual?.dwellings_thousands_by_year ?? {};
  const inYears = (totals) =>
    Object.fromEntries(Object.entries(totals).map(([year, n]) => [year, inThousands(n)]));

  const wholeYears = { ...inYears(firstQuartersTotals(counts, 4)), ...published };
  const lastWhole = Object.keys(wholeYears).sort().at(-1) ?? "";
  const quarters = newest && newest[1] > lastWhole ? Number(newest[2]) : 4;
  const nsiSofar = inYears(firstQuartersTotals(counts, quarters));
  const year = quarters < 4 && nsiSofar[newest[1]] ? newest[1] : null;

  const share = sharePctByKey(
    firstQuartersTotals(permits?.series_by_period, quarters),
    firstQuartersTotals(permits?.series_by_period, 4)
  );
  const sofar = year
    ? {
        ...Object.fromEntries(
          Object.keys(published)
            .filter((y) => Number.isFinite(share[y]))
            .map((y) => [y, (published[y] * share[y]) / 100])
        ),
        ...nsiSofar,
      }
    : {};
  const yearAgo = year ? (nsiSofar[String(Number(year) - 1)] ?? null) : null;
  return {
    whole: wholeYears,
    // The years whose total is НСИ's four quarters added up, still ahead of
    // Eurostat's own: the source line owes them the name.
    ahead: Object.keys(wholeYears).filter((y) => !(y in published)),
    running: year
      ? {
          year,
          quarters,
          value: sofar[year],
          yearAgo,
          changePct: changePct(sofar[year], yearAgo),
          byYear: sofar,
          derivedFrom: [counted?.source_url, annual?.api_url, permits?.api_url].filter(Boolean),
        }
      : null,
  };
}

/**
 * The supply behind the prices: how many dwellings were given a permit, and
 * how what building one costs moved against what a new one sells for.
 *
 * **The yearly count is the annual cube's, in thousands, and the year still
 * running is НСИ's quarters** (`permitsByYear`). The newest quarter alone comes
 * with Eurostat's own rate on a year earlier, because permits are seasonal and
 * lumpy: one quarter's fall can sit inside a year that has barely moved.
 *
 * **Cost against price is the one figure here that is ours.** Eurostat put
 * construction cost on 2021 and house prices on 2015, so the new-dwelling
 * index is divided by its own 2021 average and both lines run from that
 * year's first quarter to the last quarter both carry. New dwellings, not the
 * total: an existing flat's price has no construction cost in it.
 *
 * @param {object|null} houseMarket
 * @param {object|null} [nsiHousing]
 */
export function marketSupply(houseMarket, nsiHousing = null) {
  const permits = houseMarket?.building_permits ?? null;
  const annual = permits?.annual ?? null;
  const counted = nsiHousing?.building_permits ?? null;
  const byYear = permitsByYear(permits, counted);
  const running = byYear.running;
  const cost = houseMarket?.construction_cost ?? null;
  const prices = houseMarket?.price_index ?? null;

  const baseYear = cost?.base_year ?? null;
  const yearly = sourcedSeries(byYear.whole, annual, { unit: annual?.unit });
  const newBuild = rebaseToYear(field(prices?.series_by_period, "new"), baseYear) ?? {};
  const costSeries = cost?.series_by_period ?? {};
  const shared = Object.keys(costSeries)
    .filter((period) => period >= `${baseYear}-Q1` && Number.isFinite(newBuild[period]))
    .sort();
  const pick = (series) => Object.fromEntries(shared.map((period) => [period, series[period]]));
  const within = (flags) =>
    Object.fromEntries(Object.entries(flags).filter(([period]) => shared.includes(period)));
  const method =
    `Eurostat's house price index for new dwellings divided by its own ${baseYear} ` +
    `average, so that it reads 100 in ${baseYear} as the construction cost index does.`;
  const lines = [
    {
      key: "cost",
      ...sourcedSeries(pick(costSeries), cost, { reference: 100 }),
      flags: within(flagsFor(cost?.status_by_period, null)),
      method: null,
      derivedFrom: null,
    },
    {
      key: "newBuildPrice",
      ...sourcedSeries(pick(newBuild), prices, { reference: 100, unit: cost?.unit ?? null }),
      flags: within(flagsFor(prices?.status_by_period, "new")),
      method,
      derivedFrom: prices?.api_url ? [prices.api_url] : null,
    },
  ];
  const since = (line) => changePct(line.latest?.value, 100);

  const quarter = permitsQuarter(permits, counted);
  return {
    permits: {
      ...quarter,
      // The newest quarter's own count, where НСИ's is for the quarter the rate
      // beside it is about.
      count: sourced(counted?.series_by_period?.[quarter.period ?? ""], counted, {
        refPeriod: quarter.period,
      }),
      running,
      // What the chart draws: every whole year, and the running one as far as
      // it has got. `running.byYear` is the part of each column drawn solid.
      drawn: sourcedSeries(
        running ? { ...byYear.whole, [running.year]: running.value } : byYear.whole,
        annual,
        { unit: annual?.unit }
      ),
      counted: {
        refPeriod: counted?.ref_period ?? null,
        sourceUrl: counted?.source_url ?? null,
        years: byYear.ahead,
      },
      annual: {
        ...yearly,
        flags: flagsFor(annual?.status_by_year, null),
        refPeriod: annual?.ref_period ?? null,
        // The newest year is the most since the record starts: named as its own
        // peak, it would be compared with itself.
        latestIsMost: yearly.latest !== null && yearly.latest.value >= yearly.peak.value,
      },
    },
    cost: supplyQuarter(cost),
    costAgainstPrice: {
      baseYear,
      from: shared[0] ?? null,
      to: shared[shared.length - 1] ?? null,
      lines,
      scale: sharedScale(lines),
      costSincePct: since(lines[0]),
      newBuildPriceSincePct: since(lines[1]),
    },
  };
}

// ---------------------------------------------------------------------------
// House prices against income
// ---------------------------------------------------------------------------

/**
 * House prices against income per head, for Bulgaria and the EU average.
 *
 * **Every country is against its own average since 2000**, so a level says how
 * far a country is from its own past and nothing about which is cheaper. That
 * is why no ranking of the members leaves here: Bulgaria at 64 and Portugal at
 * 137 in one list read as Bulgaria being the cheap one.
 *
 * `reading` is Bulgaria's line in the words a sentence needs: how far from its
 * average, since when, the two ends, and whether prices are outrunning incomes
 * since the lowest year, null unless that year came after the highest and the
 * newest one went on rising.
 *
 * @param {object|null} structure  house_market_structure.json
 */
export function marketPriceToIncome(structure) {
  const block = structure?.price_to_income ?? null;
  const line = (geo) =>
    block?.series_by_geo?.[geo]
      ? {
          geo,
          ...sourcedSeries(block.series_by_geo[geo], block, { reference: 100 }),
          flags: flagsFor(block?.status_by_geo?.[geo], null),
        }
      : null;
  const lines = [line(EU_AVERAGE), line("BG")].filter(Boolean);
  const bg = lines.find((l) => l.geo === "BG") ?? null;
  const { latest, peak, trough, from } = bg ?? {};
  return {
    year: block?.ref_period ?? null,
    lines,
    scale: sharedScale(lines),
    reading: latest
      ? {
          offPct: Math.round(latest.value) - 100,
          from,
          peak,
          trough,
          risingSince:
            trough.period > peak.period && latest.value > bg.points.at(-2).value
              ? trough.period
              : null,
        }
      : null,
    sourceUrl: block?.source_url ?? null,
    apiUrl: block?.api_url ?? null,
  };
}

// ---------------------------------------------------------------------------
// Overcrowding and leaving home
// ---------------------------------------------------------------------------

/**
 * The precision both EU-SILC shares are published at, and so printed, ranked
 * and differenced at. Exported so the page prints what the rank was taken on.
 */
export const CONDITIONS_DECIMALS = 1;

/**
 * One EU-SILC share for every member, read the way `marketPriceToIncome` reads
 * its cube: Bulgaria and the EU on one scale from zero, the members ranked
 * highest first, the aggregates beside the rank. Unlike the price-to-income
 * ratio this IS a level every country shares, so the rank compares countries.
 *
 * `split` is Bulgaria's two halves, the ones the pipeline holds the headline
 * between, on a scale shared with the headline so the three lines compare.
 *
 * @param {object|null} block  overcrowding or with_parents
 */
function conditionsShare(block) {
  const series = block?.series_by_geo ?? {};
  const year = block?.ref_period ?? null;
  const line = (geo) =>
    series[geo]
      ? {
          geo,
          ...sourcedSeries(series[geo], block),
          flags: flagsFor(block?.status_by_geo?.[geo], null),
        }
      : null;
  const eu = line(EU_AVERAGE);
  const bg = line("BG");
  const lines = [eu, bg].filter(Boolean);

  const members = Object.keys(series).filter((geo) => geo !== EU_AVERAGE && geo !== EURO_AREA);
  const at = (geo) => series[geo]?.[year ?? ""] ?? null;
  const rows = rankDescending(
    Object.fromEntries(members.map((geo) => [geo, at(geo)])),
    CONDITIONS_DECIMALS
  ).map(({ key, value, rank }) => ({
    geo: key,
    value,
    rank,
    flag: block?.status_by_geo?.[key]?.[year ?? ""] ?? null,
  }));
  const aggregate = (geo) => (Number.isFinite(at(geo)) ? { geo, value: at(geo) } : null);

  const halves = Object.entries(block?.bg_halves ?? {}).map(([code, entries]) => ({
    code,
    ...sourcedSeries(entries, block),
    flags: flagsFor(block?.bg_halves_status?.[code], null),
  }));
  // Since the first year both lines carry, which is the pipeline's 2015 window
  // and not either line's own first point read separately.
  const from = [eu?.from, bg?.from].filter(Boolean).sort().pop() ?? null;
  const since = (l) =>
    changePoints(l?.latest?.value, series[l?.geo]?.[from ?? ""], CONDITIONS_DECIMALS);
  const peak = bg?.peak && bg.peak.period !== bg.latest?.period ? bg.peak : null;

  return {
    year,
    lines,
    scale: sharedScale(lines),
    rows,
    of: rows.length,
    bg: rows.find((r) => r.geo === "BG") ?? null,
    eu: aggregate(EU_AVERAGE),
    euroArea: aggregate(EURO_AREA),
    missing: members.filter((geo) => !rows.some((r) => r.geo === geo)).sort(),
    change: { from, to: year, bgPoints: since(bg), euPoints: since(eu) },
    bgPeak: peak
      ? {
          ...peak,
          pointsSince: changePoints(bg.latest.value, peak.value, CONDITIONS_DECIMALS),
        }
      : null,
    split: {
      dimension: block?.halves_dimension ?? null,
      halves,
      scale: sharedScale([...(bg ? [bg] : []), ...halves]),
    },
    definition: block?.note ?? null,
    sourceUrl: block?.source_url ?? null,
    apiUrl: block?.api_url ?? null,
  };
}

/**
 * How crowded Bulgarian homes are and how late Bulgarians leave their parents',
 * against every EU member: the two housing shortages a price index cannot show.
 *
 * Overcrowding is Eurostat's room standard, split by whether the household is
 * below the poverty line (`B_60`) or above it (`A_60`). Living with parents is
 * the 25-34 age band, split by sex (`M`, `F`); `docs/sources/eurostat.md` says
 * why not 18-34. Both are the published share, nothing derived, except the change
 * in points, which is two published cells of one series subtracted.
 *
 * @param {object|null} structure  house_market_structure.json
 */
export function marketHousingConditions(structure) {
  return {
    overcrowding: conditionsShare(structure?.overcrowding ?? null),
    withParents: conditionsShare(structure?.with_parents ?? null),
  };
}

/**
 * Both shares in one table, a row per country, for `/market/#living`.
 *
 * **Joined on the geo code, never on position**: the two cubes rank their
 * members separately, so a row built by index would put one country's
 * crowding beside another's young adults. The aggregates are rows too,
 * marked `average` and never ranked. A note is both cubes' letters, once each.
 *
 * `halves` are Bulgaria's two splits at the headline's own year, or `null`
 * where a split is at another year: the sentence reads them beside it.
 *
 * @param {object|null} structure  house_market_structure.json
 */
export function marketConditionsTable(structure) {
  const { overcrowding, withParents } = marketHousingConditions(structure);
  const byGeo = (share) =>
    new Map([...share.rows, ...[share.eu, share.euroArea].filter(Boolean)].map((r) => [r.geo, r]));
  const crowded = byGeo(overcrowding);
  const parents = byGeo(withParents);
  const averages = [EU_AVERAGE, EURO_AREA];
  const geos = [...new Set([...crowded.keys(), ...parents.keys()])].sort(
    (a, b) => averages.includes(a) - averages.includes(b)
  );
  const rows = geos.map((geo) => {
    const a = crowded.get(geo);
    const b = parents.get(geo);
    const letters = [...new Set(`${a?.flag ?? ""}${b?.flag ?? ""}`)].join("");
    return {
      geo,
      average: averages.includes(geo),
      overcrowding: a?.value ?? null,
      overcrowdingRank: a?.rank ?? null,
      withParents: b?.value ?? null,
      withParentsRank: b?.rank ?? null,
      flag: letters || null,
    };
  });
  const half = (share, code) => {
    const at = share.split.halves.find((h) => h.code === code)?.latest ?? null;
    return at && at.period === share.year ? at.value : null;
  };
  return {
    rows,
    overcrowding,
    withParents,
    halves: {
      belowPoverty: half(overcrowding, "B_60"),
      abovePoverty: half(overcrowding, "A_60"),
      men: half(withParents, "M"),
      women: half(withParents, "F"),
    },
  };
}

// ---------------------------------------------------------------------------
// Population by област
// ---------------------------------------------------------------------------

/** The precision a population change is printed and ranked at. */
export const POPULATION_CHANGE_DECIMALS = 1;

/** `demo_r_pjanaggr3`'s three broad age groups, which add up to the total. */
const POPULATION_GROUPS = Object.freeze(["Y_LT15", "Y15-64", "Y_GE65"]);

/**
 * How many people each област has on 1 January, how that moved since the
 * first year published, and how old they are: the demand under every price on
 * this page, which a buyer and a seller read in opposite directions.
 *
 * **Ranked by the change, highest first**, at the printed precision. Every
 * figure is two published counts divided, a change on the first year or a
 * group's share of its own total, and `method` says which. Names are НСИ's
 * from `region_salary.json`, through the picker's renamer, so the two Софии
 * read as they do in the picker, and without that payload the name of the
 * област's own city, which is the same word. An област neither names is
 * counted and has no row: its code is not a name.
 *
 * `country` is what the sentence quotes, at the newest 1 January there is a
 * total for; `national` is the table's row, at the regions' own year, so every
 * row of it is one count.
 *
 * @param {object|null} structure  house_market_structure.json
 * @param {object|null} [regionSalary]  region_salary.json, for the names only
 * @param {object|null} [cityPrice]  city_price.json, for the names only
 */
export function marketRegionPopulation(structure, regionSalary = null, cityPrice = null) {
  const block = structure?.population ?? null;
  const year = block?.ref_period ?? null;
  const from = Object.keys(block?.national?.TOTAL ?? {}).sort()[0] ?? null;
  const at = (series, y) => series?.[y ?? ""] ?? null;
  const describe = (byAge) => {
    const total = at(byAge?.TOTAL, year);
    const shares = sharePctByKey(
      Object.fromEntries(POPULATION_GROUPS.map((age) => [age, at(byAge?.[age], year)])),
      Object.fromEntries(POPULATION_GROUPS.map((age) => [age, total]))
    );
    return {
      population: total,
      changePct: changePct(total, at(byAge?.TOTAL, from)),
      workingAgeChangePct: changePct(at(byAge?.["Y15-64"], year), at(byAge?.["Y15-64"], from)),
      under15Pct: shares.Y_LT15 ?? null,
      workingAgePct: shares["Y15-64"] ?? null,
      over65Pct: shares.Y_GE65 ?? null,
    };
  };

  const national = describe(block?.national ?? null);
  const ahead = block?.first_estimate ?? null;
  const total = ahead ? at(ahead.series_by_period, ahead.ref_period) : national.population;
  const country = {
    year: ahead?.ref_period ?? year,
    population: total,
    changePct: changePct(total, at(block?.national?.TOTAL, from)),
    // An estimate only where Eurostat flag it as one: a total out before the
    // regions can be a final count.
    first: ahead
      ? {
          refPeriod: ahead.ref_period,
          sourceUrl: ahead.source_url,
          apiUrl: ahead.api_url,
          estimate: /[ep]/.test(ahead.status_by_period?.[ahead.ref_period] ?? ""),
        }
      : null,
  };

  const described = Object.fromEntries(
    Object.entries(block?.series_by_region ?? {}).map(([code, byAge]) => [code, describe(byAge)])
  );
  // The renamer reads НСИ's labels, whose bare «София» is the област, so the
  // capital's own name from имот.bg does not go through it.
  const listed = (rows, name) =>
    (Array.isArray(rows) ? rows : []).map((r) => [
      r?.code,
      { bgName: name(r?.bg_name, "bg"), enName: name(r?.en_name, "en") },
    ]);
  const names = new Map([
    ...listed(cityPrice?.cities, (name) => String(name ?? "")),
    ...listed(regionSalary?.regions, regionDisplayName),
  ]);
  const ranked = rankDescending(
    Object.fromEntries(Object.entries(described).map(([code, d]) => [code, d.changePct])),
    POPULATION_CHANGE_DECIMALS
  ).map(({ key, rank }) => ({
    code: key,
    nuts3: block?.nuts3_by_region?.[key] ?? null,
    bgName: names.get(key)?.bgName ?? "",
    enName: names.get(key)?.enName ?? "",
    rank,
    ...described[key],
  }));

  return {
    year,
    from,
    rows: ranked.filter((r) => r.bgName && r.enName),
    of: ranked.length,
    grew: ranked.filter((r) => r.changePct > 0),
    national,
    country,
    definition: block?.note ?? null,
    sourceUrl: block?.source_url ?? null,
    apiUrl: block?.api_url ?? null,
    method:
      `Each count on 1 January ${year} against the same count on 1 January ${from}, ` +
      `as a percentage change; each age group as a share of its own total in ${year}.`,
    derivedFrom: block?.api_url ? [block.api_url, ahead?.api_url].filter(Boolean) : null,
  };
}

/**
 * One област's people over every year published, or the country's under
 * `"BG"`: the total, the working-age group and the over-65s, on one scale from
 * zero, each with Eurostat's flags.
 *
 * The country's total runs past its age groups by the years only the first
 * estimate has, so a shorter line carries the `grid` it is drawn on.
 *
 * @param {object|null} structure  house_market_structure.json
 * @param {string} code  a `region_salary.json` code, or "BG"
 */
export function marketRegionPopulationLines(structure, code) {
  const block = structure?.population ?? null;
  const national = code === "BG";
  const byAge = (national ? block?.national : block?.series_by_region?.[code]) ?? null;
  const status = (national ? block?.national_status : block?.status_by_region?.[code]) ?? null;
  const ahead = national ? (block?.first_estimate ?? null) : null;
  const counts = { ...byAge?.TOTAL, ...ahead?.series_by_period };
  const lines = byAge
    ? ["TOTAL", "Y15-64", "Y_GE65"].map((age) => {
        const first = age === "TOTAL" ? ahead : null;
        return {
          age,
          ...sourcedSeries(first ? counts : byAge[age], block),
          flags: flagsFor({ ...status?.[age], ...first?.status_by_period }, null),
          grid: { n: Object.keys(counts).length, offset: 0 },
        };
      })
    : [];
  return { code, lines, scale: sharedScale(lines) };
}

/**
 * What the first screen of `/market/` quotes: the sentence and the four tiles.
 *
 * Each figure is at its own period. Which figure is which tile is decided
 * here, and so is whether it is OURS: Eurostat permit a derivation that is
 * stated to the reader, and a tile takes that from `ours` rather than from
 * whoever next edits the template. The queries behind each are in the section
 * it links to.
 *
 * The sentence is `marketHeadlinePrice`, НСИ's. The years of pay are the
 * capital's, from the same table every city's figure is in, so the page prints
 * one measure of "years of pay" and not two that disagree. The loan rate a year
 * earlier is the published month, read, and only where no currency splice lies
 * between the two months: across one, the earlier month describes the lev loans
 * alone (`mortgage.json` `splice`).
 *
 * @param {{houseMarket?: object|null, nsiHousing?: object|null,
 *          mortgage?: object|null, cityPrice?: object|null,
 *          regionSalary?: object|null, payroll?: object|null}} payloads
 */
export function marketFirstScreen({
  houseMarket = null,
  nsiHousing = null,
  mortgage = null,
  cityPrice = null,
  regionSalary = null,
  payroll = null,
} = {}) {
  const nominal = marketEuComparison(houseMarket, EU_NEIGHBOUR).nominal.rankings.year;
  const deal = marketAverageDeal(newestHousing(houseMarket, nsiHousing));
  const afford = marketCityAffordability(cityPrice, regionSalary, payroll);
  const { aar } = creditRates(mortgage);
  const aarByMonth = mortgage?.new_business?.series_by_period ?? {};
  const [year, month] = String(aar.refPeriod ?? "").split("-");
  const splice = mortgage?.new_business?.splice ?? null;
  const crossesSplice = (from) =>
    Boolean(splice) &&
    from <= splice.last_month_before &&
    aar.refPeriod >= splice.first_month_after;
  const yearAgoMonth = year && month ? `${Number(year) - 1}-${month}` : null;
  const highest = afford.most;
  return {
    prices: marketHeadlinePrice(nsiHousing, houseMarket),
    deal: {
      ...deal.avg,
      carried: deal.carried,
      newBuild: deal.newBuild,
      existing: deal.existing,
      ours: "all",
    },
    years: afford.capital
      ? {
          value: afford.capital.latest.value,
          capital: afford.capital,
          // Where a home takes more years than in the capital, and nothing
          // where the capital leads: the tile then has no second line.
          highest: highest && highest.code !== afford.capital.code ? highest : null,
          m2: afford.m2,
          refPeriod: afford.latestYear ? `${afford.latestYear}-${afford.quarter}` : null,
          preliminary: afford.preliminary,
          priceUrl: afford.priceUrl,
          ours: "all",
        }
      : null,
    rate: {
      ...aar,
      yearAgo:
        Number.isFinite(aarByMonth[yearAgoMonth ?? ""]) && !crossesSplice(yearAgoMonth)
          ? { value: aarByMonth[yearAgoMonth], refPeriod: yearAgoMonth }
          : null,
      // Whose the months are: the ЕЦБ's, and БНБ's after their last one.
      banks: rateBanks(mortgage?.new_business),
      // Every month the ЕЦБ publish, with the splice marked where a chart draws
      // a break: either side of it the figure covers different loans.
      series: {
        ...plotSeries(aarByMonth),
        flags: splice ? { [splice.first_month_after]: "b" } : {},
      },
      ours: null,
    },
    rank: nominal.bg
      ? {
          rank: nominal.bg.rank,
          of: nominal.of,
          value: nominal.bg.value,
          refPeriod: nominal.to,
          sourceUrl: nominal.sourceUrl,
          apiUrl: nominal.apiUrl,
          ours: null,
        }
      : null,
  };
}
