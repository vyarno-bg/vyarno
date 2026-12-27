/**
 * The newest figures as `/kalendar/` draws them: which figures of each payload
 * a reader who follows the market comes back for, and the picture each is read
 * in, a series ending on the new period or the five that lead a ranking.
 *
 * One entry per figure and not per payload, because НСИ's housing quarter is
 * three pieces of news, prices, sales and permits, on one day. A payload with
 * nothing here keeps its row among the other data (`view/releases.js#LEADS`).
 *
 * **Every point is a cell its publisher printed.** These are built into the
 * page and НСИ's terms leave a derived figure to the reader's own tab, so the
 * sales are their change over a year and never the count `/market/` works out.
 *
 * Built at build time like the rows it hangs on, so the page ships its answers
 * and not the modules they are chosen through; `view/calendar.js` says them.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_board.mjs`.
 */
import { COPY, t } from "../content.js";
import { PRICE_NAMES } from "../price-names.js";
import { nsiPages } from "../data.js";
import { dateShort, ecbPage } from "../format.js";
import { atMonth } from "./basket.js";
import { forPeriod, unitText } from "./calendar.js";
import { euGeo, euRanking } from "./europe.js";
import { bankOf } from "./lending.js";
import { marketHeadlinePrice, nsiHousingPreliminary } from "./market.js";
import { MOVER_MIN_WEIGHT_PCT, ofHundred, priceList, sortedRows } from "./prices.js";
import { breaksIn } from "./reading.js";
import { payIsPreliminary, regionNames } from "./region.js";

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
  thousands: { kind: "thousands", digits: 1 },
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

/**
 * A figure and the run of readings it ends.
 *
 * `back` is how many points before the newest one is the reading to set it
 * beside: the one before for a rate, a year for a level that has seasons. НСИ
 * print permits and pay by the quarter, and a spring beside a winter is news
 * about the weather. `open` says whether that reading may still be corrected.
 */
function series({ form = "line", unit, points, back = 1, open = () => false, ...rest }) {
  const last = points.at(-1);
  if (points.length < 2) return null;
  const was = points.at(-1 - back) ?? null;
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
    was:
      was &&
      both(
        (lang) =>
          `${forPeriod(was.period, lang)}: ${unitText(was.value, unit, lang)}` +
          (open(was.period) ? t(COPY.srcPrelim, lang) : "")
      ),
  };
}

const RANKS = 5;

/**
 * The five that lead a ranking, each bar as a share of the longest. `own` is
 * the row the card is about, the first unless it says otherwise: it is drawn
 * whatever its place, so five countries dearer than ours never leave us out.
 */
function ranks({ unit, rows, own = rows[0], ...rest }) {
  if (!rows.length) return null;
  const top = rows.slice(0, RANKS);
  const shown = top.includes(own) ? top : [...top.slice(0, RANKS - 1), own];
  const longest = Math.max(...shown.map((row) => Math.abs(row.value))) || 1;
  return {
    ...rest,
    form: "ranks",
    when: rest.when ?? both((lang) => forPeriod(rest.period, lang)),
    value: rest.value ?? both((lang) => unitText(top[0].value, unit, lang)),
    was: null,
    rows: shown.map((row) => ({
      name: row.name,
      text: both((lang) => unitText(row.value, unit, lang)),
      width: Math.round((1000 * Math.abs(row.value)) / longest) / 10,
      own: row === own,
    })),
  };
}

/** НСИ's housing quarter: what homes cost, how many were sold, how many are coming. */
function homes({ nsiHousing = null, houseMarket = null }) {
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
      href: "/market/#supply",
      form: "columns",
      unit: UNITS.thousands,
      back: 4,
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
      what: COPY.newEuropeWhat,
      href: "/evropa/",
      period: ranking.period,
      unit: UNITS.share,
      rows,
      own: rows.find((r) => r.geo === "BG"),
      from: { who: COPY.navWhoEurostat, href: ranking.apiUrl },
    }),
  ];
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
const loan = (id, name, href, block) =>
  series({
    id,
    name,
    what: COPY.newLoanWhat,
    href,
    unit: UNITS.rate,
    points: pointsOf(block?.series_by_period),
    // Lev loans to the last month before the euro and euro ones since, so a year
    // across that month is no comparison.
    breaks: block?.splice ? [block.splice.first_month_after] : [],
    from: { who: bankOf(block?.source), href: ecbPage(block?.source_url) },
  });

const homeLoan = ({ mortgage = null }) => [
  loan("mortgage", COPY.newMortgage, "/credit/#glance", mortgage?.new_business),
];
const otherLoan = ({ credit = null }) => [
  loan("consumer", COPY.newConsumer, "/credit/#other", credit?.consumer),
];

const jobless = ({ unemployment = null }) => [
  series({
    id: "jobless",
    name: COPY.newJobless,
    what: COPY.howKUnempShare,
    href: "/how/#work",
    unit: UNITS.share,
    points: pointsOf(unemployment?.series_by_period),
    breaks: breaksIn(unemployment?.status_by_period),
    from: { who: COPY.navWhoEurostat, href: unemployment?.source_url },
  }),
];

function pay({ sectorSalary = null }) {
  const total = (sectorSalary?.sectors ?? []).find((row) => row.en_name === "Total");
  return [
    series({
      id: "pay",
      name: COPY.newPay,
      what: COPY.newPayWhat,
      href: "/salary/#over-time",
      mark: sectorSalary?.is_preliminary ? COPY.srcPrelim : null,
      form: "columns",
      unit: UNITS.euro,
      back: 4,
      open: (period) => payIsPreliminary(sectorSalary, period),
      points: pointsOf(total?.series_by_period),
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
