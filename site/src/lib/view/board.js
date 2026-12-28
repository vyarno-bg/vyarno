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
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_board.mjs`.
 */
import { COPY, t } from "../content.js";
import { PRICE_NAMES } from "../price-names.js";
import { nsiPages } from "../data.js";
import { dateShort } from "../format.js";
import { unitText } from "./calendar.js";
import { UNITS, both, pointsOf, ranks, series } from "./card.js";
import { inflation, jobless } from "./country.js";
import { euMembers, euRanking } from "./europe.js";
import { homeLoan, homes, loan } from "./housing.js";
import { MOVER_MIN_WEIGHT_PCT, ofHundred, priceList, sortedRows } from "./prices.js";
import { openPayYears, regionNames } from "./region.js";
import { listed } from "../words.js";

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
      here: true,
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
  return [
    ranks({
      id: "europe",
      name: COPY.newEurope,
      value: both((lang) => unitText(ranking.eu.value, UNITS.change, lang)),
      what: COPY.calFigYear,
      over: COPY.newEuropeDraws,
      of: "prices",
      href: "/evropa/",
      period: ranking.period,
      unit: UNITS.change,
      ...euMembers(ranking),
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
      here: true,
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

const otherLoan = ({ credit = null }) => [
  loan("consumer", COPY.newConsumer, COPY.newConsumerDraws, "/credit/#other", credit?.consumer),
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
      here: true,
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
      here: true,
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
