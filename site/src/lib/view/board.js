/**
 * The newest figures as `/kalendar/` draws them: which figures of each payload
 * a reader who follows the market comes back for, and the picture each is read
 * in, a series ending on the new period or the five that lead a ranking.
 *
 * One entry per figure and not per payload, because НСИ's housing quarter is
 * three pieces of news, prices, sales and permits, on one day. A payload with
 * nothing here keeps its row among the other data (`view/releases.js#LEADS`).
 *
 * **Every point is a cell its publisher printed**, because a card is what gets
 * quoted: the sales are НСИ's own change over a year and never the count
 * `/market/` works out from it.
 *
 * Built at build time like the rows it hangs on, so the page ships its answers
 * and not the modules they are chosen through; `view/calendar.js` says them.
 * `/market/` takes three of its makers, for the figures it lets a reader send.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_board.mjs`.
 */
import { COPY, t } from "../content.js";
import { PRICE_NAMES } from "../price-names.js";
import { nsiPages } from "../data.js";
import { dateShort, ecbPage, ordinalDay, periodMonths } from "../format.js";
import { atMonth } from "./basket.js";
import { forPeriod, unitText } from "./calendar.js";
import { euGeo, euRanking } from "./europe.js";
import { bankOf } from "./lending.js";
import { marketHeadlinePrice, nsiHousingPreliminary } from "./market.js";
import { MOVER_MIN_WEIGHT_PCT, ofHundred, priceList, sortedRows } from "./prices.js";
import { breaksIn } from "./reading.js";
import { openPayYears, regionNames } from "./region.js";
import { direction, listed } from "../words.js";

const both = (fill) => ({ bg: fill("bg"), en: fill("en") });

/** How a figure is written, on its card, on its axis and under a finger. */
const UNITS = Object.freeze({
  /** A change over a year: it has a direction, so it carries its sign. */
  change: { kind: "change", digits: 1 },
  /** A level that is a percentage. */
  share: { kind: "share", digits: 1 },
  /** An interest rate, to the two decimals the ЕЦБ print. */
  rate: { kind: "share", digits: 2 },
  euro: { kind: "euro", digits: 0 },
  count: { kind: "count", digits: 0 },
});

/** The first year a picture starts in: five years back say what is usual. */
const SINCE = "2020";

/**
 * A `{period: value}` map as the points of a chart, oldest first.
 *
 * @param {Record<string, number|object>|undefined} series
 * @param {(cell: any) => number} [read]
 */
function pointsOf(series, read = (cell) => cell) {
  return Object.keys(series ?? {})
    .filter((period) => period >= SINCE && Number.isFinite(read(series[period])))
    .sort()
    .map((period) => ({ period, value: read(series[period]) }));
}

/** The month or the quarter before one, as the payloads key them. */
function periodBefore(period) {
  const [, year, quarter, part] = /^(\d{4})-(Q?)(\d+)$/.exec(period) ?? [];
  if (!year) return null;
  const one = quarter ? "1" : "01";
  if (part === one) return `${year - 1}-${quarter ? "Q4" : "12"}`;
  return `${year}-${quarter}${String(part - 1).padStart(one.length, "0")}`;
}

/** What a change over a year is called, by the way it goes. */
const MOVES = Object.freeze({
  prices: { up: COPY.newPricesRise, down: COPY.newPricesFall },
  sales: { up: COPY.newSalesRise, down: COPY.newSalesFall },
});

/** A change over a year beside the one before it: a rise that shrank is still a rise. */
function moveSays(now, then, names, digits) {
  const [way, was] = [now, then].map((value) => direction(value, digits));
  if (way !== was) return { copy: COPY.newMoveTurned };
  const copy = Math.abs(now) > Math.abs(then) ? COPY.newMoveMore : COPY.newMoveLess;
  return { copy, move: names[way] };
}

/**
 * The newest reading against the one before it, in words the figures choose as
 * they are PRINTED, or null: with a period missing between them, and across a
 * break, the one before is not the reading beside it. A rate comes out by the
 * month and a change over a year by the quarter.
 *
 * @param {{says?: "rate"|keyof typeof MOVES, unit: object, points: object[],
 *          breaks?: string[]}} card
 */
function told({ says, unit, points, breaks = [] }) {
  const [then, now] = points.slice(-2);
  if (!says || then.period !== periodBefore(now.period) || breaks.includes(now.period)) return null;
  const { copy, move = null } =
    says === "rate"
      ? { copy: COPY.newMonthAgo }
      : unitText(now.value, unit, "bg") === unitText(then.value, unit, "bg")
        ? { copy: COPY.newSame }
        : moveSays(now.value, then.value, MOVES[says], unit.digits);
  return both((lang) =>
    t(copy, lang, {
      before: t(COPY.newBeforeQuarter, lang),
      v: unitText(then.value, unit, lang),
      ...(move && { move: t(move, lang) }),
    })
  );
}

/**
 * A figure and the run of readings it ends. `told` sets it beside the reading
 * before, for the figures that have one: pay and permits have seasons, and a
 * spring beside a winter is news about the weather. `yearly` is a change over a
 * year already, so its card sets no second year beside it.
 */
function series({ form = "line", unit, points, says, ...rest }) {
  const last = points.at(-1);
  if (points.length < 2) return null;
  return {
    ...rest,
    form,
    unit,
    points,
    // A scale from zero, so a rate that moved a tenth is drawn as one that did.
    min: Math.min(0, ...points.map((p) => p.value)),
    max: Math.max(0, ...points.map((p) => p.value)),
    when: both((lang) => forPeriod(last.period, lang)),
    value: both((lang) => unitText(last.value, unit, lang)),
    told: told({ says, unit, points, breaks: rest.breaks }),
  };
}

const RANKS = 5;

/**
 * The five that lead a ranking, each bar as a share of the longest. `own` is
 * the row the card is about, the first unless it says otherwise: it is drawn
 * whatever its place, so five countries dearer than ours never leave us out.
 * `average` is the row of them all, in its place among the ones drawn, where the
 * card's own figure is that average.
 */
function ranks({ unit, rows, own = rows[0], average = null, ...rest }) {
  if (!rows.length) return null;
  const top = rows.slice(0, RANKS);
  const shown = top.includes(own) ? top : [...top.slice(0, RANKS - 1), own];
  if (average) {
    const under = shown.findIndex((row) => row.value < average.value);
    shown.splice(under < 0 ? shown.length : under, 0, average);
  }
  const longest = Math.max(...shown.map((row) => Math.abs(row.value))) || 1;
  return {
    ...rest,
    form: "ranks",
    when: rest.when ?? both((lang) => forPeriod(rest.period, lang)),
    value: rest.value ?? both((lang) => unitText(top[0].value, unit, lang)),
    rows: shown.map((row) => ({
      name: row.name,
      text: both((lang) => unitText(row.value, unit, lang)),
      width: Math.round((1000 * Math.abs(row.value)) / longest) / 10,
      own: row === own,
      average: row === average,
    })),
  };
}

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
      name: COPY.newPrices,
      what: COPY.calFigYear,
      draws: COPY.newPricesDraws,
      says: "prices",
      yearly: true,
      href: "/market/#prices",
      mark: open ? COPY.srcPrelim : null,
      form: "columns",
      unit: UNITS.change,
      points: pointsOf(prices?.series_by_period, total),
      from: { ...nsi, href: prices?.source_url },
    }),
    series({
      id: "sales",
      name: COPY.newSales,
      what: COPY.calFigYear,
      draws: COPY.newSalesDraws,
      says: "sales",
      yearly: true,
      href: "/market/#volume",
      form: "columns",
      mark: nsiHousingPreliminary(sales?.ref_period, sales?.ref_period) ? COPY.srcPrelim : null,
      unit: UNITS.change,
      points: pointsOf(sales?.series_by_period, total),
      from: { ...nsi, href: sales?.source_url },
    }),
    series({
      id: "permits",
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

/** The all-items rate, a month at a time. */
const inflation = ({ hicpHeadline = null }) => [
  series({
    id: "inflation",
    name: COPY.navInflation,
    what: COPY.calFigYear,
    draws: COPY.newInflationDraws,
    of: "prices",
    says: "rate",
    yearly: true,
    href: "/how/#inflation",
    mark: hicpHeadline?.is_flash ? COPY.srcFlash : null,
    unit: UNITS.share,
    points: pointsOf(hicpHeadline?.rate_by_period),
    from: {
      who: COPY.navWhoEurostat,
      href: atMonth(hicpHeadline?.api_url, hicpHeadline?.ref_period),
    },
  }),
];

/** The goods and services that rose most, as `/ceni/` lists them. */
function goods({ hicpItems = null }) {
  const listed = priceList({ hicpItems }, PRICE_NAMES).rows.filter((r) => r.section === "movers");
  const rows = sortedRows(listed, "rise", "y1")
    .filter((r) => r.change.y1 > 0)
    .map((r) => ({ name: r.name, value: r.change.y1 }));
  if (!rows.length) return [];
  return [
    ranks({
      id: "goods",
      name: COPY.newGoods,
      of: "prices",
      what: both((lang) => t(COPY.newGoodsWhat, lang, { name: rows[0].name[lang] })),
      href: "/ceni/",
      period: hicpItems.ref_period,
      unit: UNITS.change,
      rows,
      // Smaller things rise more and are left out, on `/ceni/` as here.
      note: both((lang) =>
        t(COPY.newGoodsFloor, lang, { w: ofHundred(MOVER_MIN_WEIGHT_PCT, lang) })
      ),
      from: { who: COPY.navWhoEurostat, href: hicpItems.source_url },
    }),
  ];
}

/** Where Bulgaria's rate stands among the members'. */
function europe({ euCompare = null }) {
  const ranking = euRanking(euCompare, "inflation");
  if (!ranking?.eu) return [];
  const rows = ranking.rows.map((r) => ({ name: euGeo(r.geo), value: r.value, geo: r.geo }));
  return [
    ranks({
      id: "europe",
      name: COPY.newEurope,
      value: both((lang) => unitText(ranking.eu.value, UNITS.share, lang)),
      what: COPY.calFigYear,
      over: COPY.newEuropeDraws,
      of: "prices",
      href: "/evropa/",
      period: ranking.period,
      unit: UNITS.share,
      rows,
      own: rows.find((r) => r.geo === "BG"),
      average: { name: COPY.geoEU, value: ranking.eu.value },
      from: { who: COPY.navWhoEurostat, href: ranking.apiUrl },
    }),
  ];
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
  const rows = ranking.rows.map((r) => ({ name: euGeo(r.geo), value: r.value, geo: r.geo }));
  return ranks({
    name: COPY.mktEuSentName,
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
    href: "/market/#eu",
    // The other two spans end on the quarter this one is for.
    when: both((lang) => periodMonths(ranking.to, lang)),
    unit: UNITS.change,
    rows,
    own: rows.find((r) => r.geo === "BG"),
    average: ranking.eu && { name: COPY.geoEU, value: ranking.eu.value },
    ours: Boolean(ranking.method),
    from: { who: COPY.srcEurostat },
  });
}

/** What a square metre is asked for, city by city. */
function cities({ cityPrice = null }) {
  const rows = (cityPrice?.cities ?? [])
    .filter((c) => c?.eur_per_m2_median > 0)
    .map((c) => ({
      name: { bg: c.bg_name, en: c.en_name },
      value: c.eur_per_m2_median,
      day: c.snapshot_date,
    }))
    .sort((a, b) => b.value - a.value);
  if (!rows.length) return [];
  return [
    ranks({
      id: "cities",
      name: COPY.newCities,
      what: both((lang) => t(COPY.navFigCities, lang, { city: rows[0].name[lang] })),
      href: "/market/#m2",
      period: rows[0].day,
      when: both((lang) => dateShort(rows[0].day, lang)),
      unit: UNITS.euro,
      rows,
      from: { who: COPY.navWhoImot, href: cityPrice.source_url },
    }),
  ];
}

/** What a new loan costs, of the kind `block` describes. */
const loan = (id, name, draws, href, block) =>
  series({
    id,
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
const otherLoan = ({ credit = null }) => [
  loan("consumer", COPY.newConsumer, COPY.newConsumerDraws, "/credit/#other", credit?.consumer),
];

const jobless = ({ unemployment = null }) => [
  series({
    id: "jobless",
    name: COPY.newJobless,
    what: COPY.howKUnempShare,
    draws: COPY.newJoblessDraws,
    says: "rate",
    href: "/how/#work",
    unit: UNITS.share,
    points: pointsOf(unemployment?.series_by_period),
    breaks: breaksIn(unemployment?.status_by_period),
    from: { who: COPY.navWhoEurostat, href: unemployment?.source_url },
  }),
];

function pay({ sectorSalary = null }) {
  const total = (sectorSalary?.sectors ?? []).find((row) => row.en_name === "Total");
  const points = pointsOf(total?.series_by_period);
  const open = openPayYears(
    sectorSalary,
    points.map((p) => p.period)
  );
  return [
    series({
      id: "pay",
      name: COPY.newPay,
      what: COPY.newPayWhat,
      draws: COPY.salHistoryTitle,
      of: "pay",
      href: "/salary/#over-time",
      mark: sectorSalary?.is_preliminary ? COPY.srcPrelim : null,
      form: "columns",
      unit: UNITS.euro,
      points,
      // The line over the plot reads every column, so the years are named once
      // and not at each of them.
      note: open.length
        ? both((lang) => t(COPY.nsiOpenYears, lang, { years: listed(open, lang) }))
        : null,
      from: { who: COPY.navWhoNsi, href: nsiPages(sectorSalary) },
    }),
  ];
}

function regions({ regionSalary = null }) {
  const rows = (regionSalary?.regions ?? [])
    .filter((r) => r?.value_eur > 0)
    .map((r) => ({ name: regionNames(regionSalary, r.code), value: r.value_eur }))
    .sort((a, b) => b.value - a.value);
  if (!rows.length) return [];
  return [
    ranks({
      id: "regions",
      name: COPY.newRegions,
      of: "pay",
      what: both((lang) => t(COPY.calFigWageIn, lang, { region: rows[0].name[lang] })),
      href: "/salary/#averages",
      period: regionSalary.ref_period,
      mark: regionSalary.is_preliminary ? COPY.srcPrelim : null,
      unit: UNITS.euro,
      rows,
      from: { who: COPY.navWhoNsi, href: nsiPages(regionSalary) },
    }),
  ];
}

/** The figures of each payload, in the order a reader is told them. */
export const FIGURES = Object.freeze({
  hicpHeadline: inflation,
  hicpItems: goods,
  regionSalary: regions,
  sectorSalary: pay,
  cityPrice: cities,
  nsiHousing: homes,
  mortgage: homeLoan,
  credit: otherLoan,
  unemployment: jobless,
  euCompare: europe,
});

/**
 * A payload's cards, ready for JSON: a link for each language and a figure the
 * file does not hold left out.
 *
 * @param {string} key  a payload's name in `payloads.js`
 * @param {Record<string, object|null>} payloads
 */
export const figuresOf = (key, payloads) =>
  (FIGURES[key]?.(payloads) ?? []).filter(Boolean).map((figure) => {
    const { who, href } = figure.from;
    return {
      ...figure,
      from: { who, href: typeof href === "string" ? { bg: href, en: href } : href },
    };
  });
