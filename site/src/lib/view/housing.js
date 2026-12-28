/**
 * What homes cost, as cards: the ones `/kalendar/` has, and the three figures
 * `/market/` lets a reader send. Apart from `board.js`, which has every other
 * page's figures in it and would bring their words to `/market/`.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_housing.mjs`.
 */
import { COPY, t } from "../content.js";
import { ecbPage, number, ordinalDay, periodLong, periodMonths } from "../format.js";
import { unitText } from "./calendar.js";
import { UNITS, both, pointsOf, ranks, series } from "./card.js";
import { euMembers } from "./europe.js";
import { bankOf } from "./lending.js";
import { marketHeadlinePrice, nsiHousingPreliminary } from "./market.js";

/** НСИ's housing quarter: what homes cost, how many were sold, how many are coming. */
export function homes({ nsiHousing = null, houseMarket = null }) {
  const total = (cell) => cell?.total;
  const prices = nsiHousing?.national_price_index_yoy;
  const sales = nsiHousing?.national_deals_yoy;
  const permits = nsiHousing?.building_permits;
  const open = marketHeadlinePrice(nsiHousing, houseMarket).preliminary;
  const nsi = { who: COPY.navWhoNsi };
  return [
    series({
      id: "prices",
      here: true,
      name: COPY.newPrices,
      what: COPY.calFigYear,
      draws: COPY.newPricesDraws,
      says: "prices",
      yearly: true,
      href: "/market/#prices",
      mark: open ? COPY.srcPrelim : null,
      form: "columns",
      unit: UNITS.change,
      points: pointsOf(prices?.series_by_period, { read: total }),
      from: { ...nsi, href: prices?.source_url },
    }),
    series({
      id: "sales",
      here: true,
      name: COPY.newSales,
      what: COPY.calFigYear,
      draws: COPY.newSalesDraws,
      says: "sales",
      yearly: true,
      href: "/market/#volume",
      form: "columns",
      mark: nsiHousingPreliminary(sales?.ref_period, sales?.ref_period) ? COPY.srcPrelim : null,
      unit: UNITS.change,
      points: pointsOf(sales?.series_by_period, { read: total }),
      from: { ...nsi, href: sales?.source_url },
    }),
    series({
      id: "permits",
      here: true,
      name: COPY.newPermits,
      what: COPY.newPermitsWhat,
      draws: COPY.newPermitsDraws,
      href: "/market/#supply",
      form: "columns",
      unit: UNITS.count,
      // Announced two months before the prices, and final from the start.
      since: permits?.released_on,
      points: pointsOf(permits?.series_by_period),
      from: { ...nsi, href: permits?.source_url },
    }),
  ];
}

/** What a new loan costs, of the kind `block` describes. */
export const loan = (id, name, draws, href, block) =>
  series({
    id,
    here: true,
    name,
    draws,
    says: "rate",
    what: COPY.newLoanWhat,
    href,
    unit: UNITS.rate,
    points: pointsOf(block?.series_by_period),
    // Lev loans to the last month before the euro and euro ones since, so a year
    // across that month is no comparison.
    breaks: block?.splice ? [block.splice.first_month_after] : [],
    from: { who: bankOf(block?.source), href: ecbPage(block?.source_url) },
  });

export const homeLoan = ({ mortgage = null }) => [
  loan(
    "mortgage",
    COPY.newMortgage,
    COPY.newMortgageDraws,
    "/credit/#glance",
    mortgage?.new_business
  ),
];

/**
 * What the home loans already being repaid cost, over the whole of БНБ's record,
 * as `/credit/#stock-history` draws it. One figure of theirs, so it may be sent.
 */
export function oldHomeLoans({ mortgage = null }) {
  const block = mortgage?.outstanding_stock;
  const points = pointsOf(block?.series_by_period, { since: "2000" });
  const card = series({
    here: true,
    name: COPY.crdSentStock,
    draws: COPY.crdSentStockDraws,
    what: COPY.crdSentStockWhat,
    href: "/credit/#stock-history",
    unit: UNITS.rate,
    points,
    from: { who: COPY.crdWhoseBnb, href: block?.source_url },
  });
  const [first] = points;
  const told = (lang) =>
    t(COPY.crdStockSaid, lang, {
      from: periodLong(first.period, lang),
      a: number(first.value, 2, lang),
    });
  return card && { ...card, told: both(told) };
}

/**
 * Where Bulgaria's home prices stand among the members', as the two switches of
 * `/market/#eu` have the ranking, or null where Eurostat have no rate for us.
 *
 * @param {ReturnType<typeof import("./market.js").marketEuComparison>} eu
 * @param {"nominal"|"real"} side
 * @param {string} span  one of `view/market.js#EU_HORIZONS`
 */
export function euPrices(eu, side, span) {
  const { rankings, baseYear } = eu[side];
  const ranking = rankings[span];
  if (!ranking?.bg) return null;
  return ranks({
    here: true,
    name: COPY.newPrices,
    value: both((lang) => unitText(ranking.bg.value, UNITS.change, lang)),
    what: both((lang) =>
      t(COPY.mktEuSentWhat, lang, {
        span: t(COPY.mktEuSpans[span], lang, { year: baseYear }),
        real: side === "real" ? `, ${t(COPY.mktKeyReal, lang)}` : "",
        n: ordinalDay(ranking.bg.rank, lang),
        of: ranking.of,
      })
    ),
    over: COPY.mktEuSentDraws,
    overLast: COPY.mktEuSentDrawsLast,
    href: "/market/#eu",
    // The other two spans end on the quarter this one is for.
    when: both((lang) => periodMonths(ranking.to, lang)),
    unit: UNITS.change,
    ...euMembers(ranking),
    ours: Boolean(ranking.method),
    from: { who: COPY.srcEurostat },
  });
}
