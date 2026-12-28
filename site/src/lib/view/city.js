/**
 * Everything one city's page prints, from the payloads and a city code.
 *
 * A page is generated for every row `city_price.json` carries (`/market/<code>/`),
 * so nothing here names a city: a row added to the payload is a page with no
 * edit, and a row missing a field is a page missing that figure rather than one
 * printing a zero. Every function returns null, or omits the row, where its
 * inputs are absent.
 *
 * No function here takes a figure the reader typed. The inputs besides the
 * payloads are the code, which is the page's own address, `today`, which picks
 * the БНБ limits in force (empty at build, as on `/credit/`), and the size of
 * the home the page's slider stands at, `HOME.m2Default` until it is moved.
 *
 * Paired with `scripts/verify_view_city.mjs`.
 */

import { COPY, HOME, t } from "../content.js";
import { mortgageLendingLimits } from "../data.js";
import { bgIn, dateShort, euro, ordinalDay, percentSigned } from "../format.js";
import { payrollParams } from "../mirror.js";
import { imotDay } from "../payloads.js";
import { forPeriod } from "./calendar.js";
import { both } from "./card.js";
import { creditRates } from "./credit.js";
import { payrollShown } from "./payroll.js";
import {
  clampTerm,
  downPaymentAhead,
  lendingLimitsAhead,
  mortgageInForce,
  mortgagePanel,
  offlineLendingLimits,
} from "./home.js";
import {
  marketCities,
  marketCityAffordability,
  marketCityPrices,
  marketRegionPopulation,
  plotSeries,
  yearsOfPayPoints,
} from "./market.js";
import { CITY_CODE } from "../city-path.js";
import {
  cityRow,
  openPayYears,
  payIsPreliminary,
  regionDisplayName,
  regionRow,
  SOFIA_CITY_CODE,
} from "./region.js";

/**
 * What the size slider runs over, in m²: a room to a house, in steps a listing
 * is told apart by. It holds `HOME.m2Default`, so the page opens on the home
 * every other page prices.
 */
export const HOME_SIZES = Object.freeze({ min: 30, max: 150, step: 5 });

/** What the box over the slider takes: a listing says 83, and a house 220. */
export const TYPED_SIZES = Object.freeze({ min: 10, max: 500 });

/**
 * A typed size as the whole metres every figure on the page is printed for, or
 * null where no home is that size.
 *
 * @param {number|null} m2
 * @returns {number|null}
 */
export function homeSize(m2) {
  const whole = Math.round(m2 ?? 0);
  return whole >= TYPED_SIZES.min && whole <= TYPED_SIZES.max ? whole : null;
}

/**
 * The sum `/kvadrati/` opens on, in euro. Here and not in `view/squares.js`,
 * which brings the map's outlines: the masthead's tile prints it on every page.
 */
export const SQUARES_EXAMPLE = 100_000;

/**
 * From this many districts up, a change over a year is printed.
 *
 * The figure is the middle district's, so in a short list one new district
 * slides it a rank: under twenty the median and the mean of the same districts
 * moved in opposite directions in 38 of the published years.
 */
const ENOUGH_DISTRICTS = 20;

/**
 * The first month in which the change on the year before may stand beside НСИ's.
 *
 * НСИ's is over twelve months. Ours is against имот.bg's page for last year,
 * which in January is a few days old. That page's middle is June, so from July
 * the two prices are about a year apart or more.
 */
const YEAR_APART_FROM = 7;

/** Whether a price read on `day` («3.12.2026») is a year on from `before`'s page. */
function yearApart(day, before) {
  const [, month, year] = String(day ?? "")
    .split(".")
    .map(Number);
  return year === before + 1 && month >= YEAR_APART_FROM;
}

/** A city page's Bulgarian path. The English one is `stores.js#langHref`'s. */
export const cityHref = (code) => `/market/${code}/`;

/**
 * The page's title, heading and the two descriptions, in one language.
 *
 * One function for the entry's head (`scripts/city-pages.mjs`) and the
 * component's `<svelte:head>`, so a crawler that runs the bundle and one that
 * does not read the same title (docs/seo.md). The description carries the
 * figure and its date; the summary, which unfurlers cache, carries neither.
 *
 * @param {NonNullable<ReturnType<typeof cityPage>>} page
 * @param {"bg"|"en"} lang
 */
export function cityHead(page, lang) {
  const where = { in: page.in[lang] };
  const year = /(\d{4})$/.exec(String(page.price.pageDate ?? ""))?.[1] ?? "";
  const from = page.history.years[0]?.year;
  const summary = t(COPY.citySummary, lang, where);
  return {
    title: t(COPY.cityTitle, lang, { ...where, year: year && ` ${year}` }),
    heading: t(COPY.cityHeading, lang, where),
    summary,
    description:
      page.standing && from && page.price.pageDate
        ? t(COPY.cityDescription, lang, {
            ...where,
            price: euro(page.price.eurPerM2, lang),
            date: dateShort(page.price.pageDate, lang),
            nth: ordinalDay(page.standing.rank, lang),
            count: page.standing.count,
            from,
          })
        : summary,
  };
}

/**
 * «във Варна», «в Пловдив»: the phrase a sentence puts a city in.
 *
 * Built by `format.js#bgIn`, the one place the в/във rule lives, and not from a
 * table of the 27 names: a table is an edit every new имот.bg city would need
 * before its page read right, and the page is generated so that it needs none.
 * `verify_view_city.mjs` holds every payload city's phrase to the rule.
 *
 * @param {{bgName: string, enName: string}} city
 * @returns {{bg: string, en: string}}
 */
export function cityIn({ bgName, enName }) {
  return { bg: `${bgIn(bgName)} ${bgName}`, en: `in ${enName}` };
}

/**
 * Every city with a price, dearest first, each with its rank and its page.
 *
 * The order and the ties are `marketCityPrices`', so rank 1 here is the top row
 * of `/market/#m2` and the two can never disagree about who is third.
 *
 * @param {object|null} cityPrice
 */
export function cityRoster(cityPrice) {
  const rows = marketCityPrices(cityPrice)
    .rows.filter((row) => CITY_CODE.test(row.code))
    .map((row, i) => ({ ...row, rank: i + 1, href: cityHref(row.code) }));
  return { rows };
}

/**
 * The asking price now: имот.bg's districts, our median, their date.
 *
 * `min` and `max` are the cheapest and the dearest district average, which the
 * payload carries for every city; no district is named, because the payload
 * names none (docs/legal.md §имот.bg).
 *
 * @param {object|null} cityPrice
 * @param {string} code
 * @param {number} [m2]  the size every sum of a whole home is for
 */
export function cityPriceNow(cityPrice, code, m2 = HOME.m2Default) {
  const city = cityRow(cityPrice, code);
  const eurPerM2 = city?.eur_per_m2_median;
  if (!Number.isFinite(eurPerM2) || eurPerM2 <= 0) return null;
  const finite = (v) => (Number.isFinite(v) && v > 0 ? v : null);
  const min = finite(city.eur_per_m2_min);
  const max = finite(city.eur_per_m2_max);
  const districts = Number.isInteger(city.n_districts) ? city.n_districts : null;
  return {
    code,
    bgName: String(city.bg_name ?? ""),
    enName: String(city.en_name ?? ""),
    eurPerM2,
    min,
    max,
    districts,
    few: districts !== null && districts < ENOUGH_DISTRICTS,
    pageDate: city.snapshot_date ?? null,
    sourceUrl: city.source_url ?? null,
    m2,
    // Off the price as printed, so a reader who multiplies it agrees.
    homePrice: Math.round(eurPerM2) * m2,
    homeMin: min === null ? null : Math.round(min) * m2,
    homeMax: max === null ? null : Math.round(max) * m2,
  };
}

/**
 * The yearly medians as a series, each year with the districts behind it.
 *
 * **A change is printed only where one can be read.** The payload has to say a
 * trend may be (`trend_publishable`, five consecutive years of comparable
 * coverage, docs/sources/imot.md) and the city has to have `ENOUGH_DISTRICTS`
 * behind its price. The levels are shown for every city: they are not in doubt,
 * the change is.
 *
 * `move` is the newest change as a reader holds it: the year before's price
 * and the euro between the two. `yearApart` says whether it may be set beside a
 * change over twelve months.
 *
 * @param {object|null} cityPrice
 * @param {string} code
 */
export function cityHistory(cityPrice, code) {
  const city = cityRow(cityPrice, code);
  const rows = (Array.isArray(city?.historical) ? city.historical : [])
    .filter((h) => Number.isInteger(h?.year) && Number.isFinite(h?.eur_per_m2_median))
    .sort((a, b) => a.year - b.year);
  const series = plotSeries(
    Object.fromEntries(rows.map((h) => [String(h.year), h.eur_per_m2_median]))
  );
  const trend = city?.trend_publishable === true && city?.n_districts >= ENOUGH_DISTRICTS;
  const years = rows.map((h, i) => {
    const before = rows[i - 1];
    const follows = before && before.year === h.year - 1;
    return {
      year: h.year,
      eurPerM2: h.eur_per_m2_median,
      districts: Number.isInteger(h.n_districts) ? h.n_districts : null,
      changePct:
        trend && follows ? (h.eur_per_m2_median / before.eur_per_m2_median - 1) * 100 : null,
    };
  });
  const last = years.at(-1) ?? null;
  const before = years.at(-2) ?? null;
  return {
    series,
    years,
    move:
      last && before && last.changePct !== null
        ? {
            year: before.year,
            eurPerM2: before.eurPerM2,
            // Between the two as printed, so a reader who subtracts them agrees.
            eur: Math.round(last.eurPerM2) - Math.round(before.eurPerM2),
            pct: last.changePct,
            yearApart: yearApart(city?.snapshot_date, before.year),
          }
        : null,
    trendPublishable: trend,
    baselineYear: trend && Number.isInteger(city?.baseline_year) ? city.baseline_year : null,
    sinceBaselinePct:
      trend && Number.isFinite(city?.since_baseline_median_pct)
        ? city.since_baseline_median_pct
        : null,
    lastChange: last && last.changePct !== null ? { year: last.year, pct: last.changePct } : null,
  };
}

/**
 * Where the city stands among every city with a price.
 *
 * `nearest` is the four cities closest to it in price, dearest first: the ones
 * a reader weighing this city would weigh it against. By distance rather than
 * by place: next in the ranking can still be far in price, as София is.
 *
 * `above` and `below` count the cities strictly dearer and strictly cheaper, so
 * a tie is in neither and the page never calls an equal price a higher one.
 *
 * @param {object|null} cityPrice
 * @param {string} code
 */
export function cityStanding(cityPrice, code) {
  const { rows } = cityRoster(cityPrice);
  const at = rows.findIndex((row) => row.code === code);
  if (at < 0) return null;
  const me = rows[at];
  const apart = (row) => Math.abs(row.eurPerM2 - me.eurPerM2);
  return {
    rank: me.rank,
    count: rows.length,
    above: rows.filter((row) => row.eurPerM2 > me.eurPerM2).length,
    below: rows.filter((row) => row.eurPerM2 < me.eurPerM2).length,
    eurPerM2: me.eurPerM2,
    dearest: rows[0],
    cheapest: rows.at(-1),
    nearest: rows
      .filter((row) => row.code !== code)
      .sort((a, b) => apart(a) - apart(b))
      .slice(0, 4)
      .sort((a, b) => a.rank - b.rank),
    rows,
  };
}

/**
 * НСИ's transaction-price and deals changes, for the six cities they publish.
 *
 * Null for the other twenty-one, which is a statement about what НСИ publish
 * (HPI_2.6 and HSI_2.4.5 cover the cities over 120 000 people) and not a gap.
 *
 * @param {object|null} nsiHousing
 * @param {string} code
 */
export function cityNsi(nsiHousing, code) {
  const all = marketCities(nsiHousing);
  const city = all.cities.find((c) => c.code === code);
  if (!city || (!Number.isFinite(city.pricePct) && !Number.isFinite(city.dealsPct))) return null;
  return {
    ...city,
    priceUrl: all.priceUrl,
    dealsUrl: all.dealsUrl,
  };
}

/**
 * The quarters behind those two figures, each drawn as НСИ's own cells.
 *
 * Prices are cut to where the sales begin, because the two stand side by side
 * and are read against each other: one column over another is one quarter.
 *
 * @param {ReturnType<typeof cityNsi>} nsi
 */
export function cityQuarters(nsi) {
  const drawn = (points) =>
    points.length < 5
      ? null
      : {
          form: "columns",
          yearly: true,
          unit: { kind: "change", digits: 1 },
          points,
          min: Math.min(0, ...points.map((p) => p.value)),
          max: Math.max(0, ...points.map((p) => p.value)),
        };
  const deals = nsi?.dealsSeries.points ?? [];
  const prices = nsi?.priceSeries.points ?? [];
  const sales = drawn(deals);
  const paid = drawn(sales ? prices.filter((p) => p.period >= deals[0].period) : prices);
  return sales || paid ? { sales, paid } : null;
}

/**
 * Pay in the city's област, and the years of it a home costs.
 *
 * The years are `yearsOfPayPoints`, inside the window and at the quarter
 * `marketCityAffordability` decides, so the figure is the one `/market/#m2`
 * prints for this city. A city that function leaves out for want of a base year
 * (its archive starts later) still gets its newest years here, and `first` is
 * then the oldest year it does have.
 *
 * @param {object|null} cityPrice
 * @param {object|null} regionSalary
 * @param {object|null} payroll
 * @param {string} code
 * @param {object} [afford]  the cross-city table, when the caller has it already
 * @param {number} [m2]  the home's size; the table's own until the slider moves
 */
export function cityPay(
  cityPrice,
  regionSalary,
  payroll,
  code,
  afford = marketCityAffordability(cityPrice, regionSalary, payroll),
  m2 = afford.m2
) {
  const city = cityRow(cityPrice, code);
  const region = regionRow(regionSalary, code);
  if (!city || !region || !afford.quarter) return null;
  const points = yearsOfPayPoints(city, region, {
    quarter: afford.quarter,
    years: afford.years,
    params: payrollParams(payrollShown(payroll, "")),
    m2,
  });
  const latest = points.at(-1);
  if (!latest) return null;
  const first = points.length > 1 ? points[0] : null;
  const refPeriod = `${latest.year}-${afford.quarter}`;
  return {
    regionBg: regionDisplayName(region.bg_name, "bg"),
    regionEn: regionDisplayName(region.en_name, "en"),
    refPeriod,
    preliminary: payIsPreliminary(regionSalary, refPeriod),
    openYears: openPayYears(
      regionSalary,
      points.map((point) => point.year)
    ),
    gross: latest.gross,
    net: latest.net,
    years: latest.value,
    m2,
    points,
    // The oldest year there is both a price and a wage for, which is the
    // table's base year for a city it carries and a later one for the rest.
    first: first && { year: first.year, years: first.value },
    wageUrl: regionSalary?.source_url ?? null,
    wageUrlBg: regionSalary?.source_url_bg ?? null,
  };
}

/**
 * How many people live in the city's област: `/market/#people`'s count, read
 * and never recounted.
 *
 * The област is the row under the city's own code. The population block,
 * `region_salary.json` and `city_price.json` are keyed by `regions.py`'s codes,
 * the city's slug for the област it is the capital of, so `sofiya` is BG411,
 * Sofia-city, and Софийска област has no city page. `nuts3` is returned so the
 * test that walks every payload city can say which region it resolved to.
 * Null without a name for the област: a count under no name reads as the city's.
 *
 * @param {object|null} structure  house_market_structure.json
 * @param {object|null} regionSalary  region_salary.json, for the name
 * @param {string} code
 */
export function cityPeople(structure, regionSalary, code) {
  const people = marketRegionPopulation(structure, regionSalary);
  const row = people.rows.find((r) => r.code === code);
  if (!row || !row.bgName || !row.enName || !Number.isFinite(row.population)) return null;
  return {
    nuts3: row.nuts3,
    regionBg: row.bgName,
    regionEn: row.enName,
    population: row.population,
    year: people.year,
    sourceUrl: people.sourceUrl,
    apiUrl: people.apiUrl,
  };
}

/**
 * What a loan on the city's standard home costs today, and against which line.
 *
 * The home is the calculator's (`HOME.m2Default` at the city's median) until
 * the slider asks for another size, the term the calculator's default, the rate
 * the AAR and nothing else, and the limits the БНБ set in force on `today` — the
 * composition `calculator.svelte.js` makes for the reader's own home, here for
 * nobody's. `net` is the област's average take-home from `cityPay`; without it
 * the payment is still stated and the share of pay is not.
 *
 * @param {{cityPrice: object|null, mortgage: object|null, code: string,
 *          net: number|null, today: string, m2?: number}} args
 */
export function cityLoan({ cityPrice, mortgage, code, net, today, m2 = HOME.m2Default }) {
  const price = cityPriceNow(cityPrice, code, m2);
  const { aar, aprc } = creditRates(mortgage);
  if (!price || !Number.isFinite(aar.value) || aar.value <= 0) return null;
  const limits = mortgageLendingLimits(
    mortgageInForce(mortgage, today),
    offlineLendingLimits(HOME.lendingLimits, today)
  );
  const termYears = clampTerm(HOME.termDefaultYears, limits);
  const ahead = lendingLimitsAhead(mortgage, today);
  const hasNet = Number.isFinite(net) && net > 0;
  const panel = mortgagePanel({
    price: price.homePrice,
    ratePct: aar.value,
    termYears,
    netSalary: hasNet ? net : 0,
    eurPerM2: price.eurPerM2,
    limits,
  });
  return {
    price: price.homePrice,
    m2: price.m2,
    eurPerM2: price.eurPerM2,
    termYears,
    rate: aar,
    aprc: aprc.value === null ? null : aprc,
    limits,
    ahead,
    downPaymentPct: panel.downPaymentPct,
    downPayment: panel.downPayment,
    downAhead: downPaymentAhead(price.homePrice, ahead),
    loan: panel.loan,
    payment: panel.payment,
    // Everything measured against pay, or nothing: a share of zero pay is not
    // a share, and the verdict on it would be about nobody.
    afford: hasNet
      ? {
          net,
          sharePct: panel.sharePct,
          // As printed, since «103 € от всеки 100 €» is not a share of a wage.
          covers: Math.round(panel.sharePct) <= 100,
          capPct: panel.capPct,
          capEur: panel.capEur,
          verdict: panel.capVerdict,
          maxPrice: panel.maxPrice,
          maxM2: panel.maxM2,
        }
      : null,
  };
}

/**
 * The whole page for one city, or null for a code the payload does not carry.
 *
 * @param {Record<string, any>} payloads  keyed like `loadAll("city")`
 * @param {string} code
 * @param {string} [today]  `view/freshness.js#sofiaDay`, "" at build
 * @param {number} [m2]  one size for every whole-home figure on the page, so a
 *   comparison never sets this city's 90 m² beside another's 70
 */
export function cityPage(payloads, code, today = "", m2 = HOME.m2Default) {
  const {
    cityPrice = null,
    regionSalary = null,
    payroll = null,
    nsiHousing = null,
    houseMarketStructure = null,
  } = payloads ?? {};
  const price = cityPriceNow(cityPrice, code, m2);
  if (!price) return null;
  const pay = cityPay(cityPrice, regionSalary, payroll, code, undefined, m2);
  return {
    code,
    bgName: price.bgName,
    enName: price.enName,
    in: cityIn(price),
    price,
    history: cityHistory(cityPrice, code),
    standing: cityStanding(cityPrice, code),
    nsi: cityNsi(nsiHousing, code),
    pay,
    people: cityPeople(houseMarketStructure, regionSalary, code),
    loan: cityLoan({
      cityPrice,
      mortgage: payloads?.mortgage ?? null,
      code,
      net: pay?.net ?? null,
      today,
      m2,
    }),
  };
}

/**
 * Two cities' headline figures side by side, a row per figure both can carry.
 *
 * A row where either side is missing is left out rather than drawn half empty:
 * a comparison with one side blank reads as a zero. So is a change measured
 * from two different years, which is what the days when имот.bg have started
 * the new year for one city and not for the other would print.
 *
 * @param {ReturnType<typeof cityPage>} a
 * @param {ReturnType<typeof cityPage>} b
 * @returns {Array<{key: string, a: number, b: number}>}
 */
export function cityCompare(a, b) {
  if (!a || !b) return [];
  const oneYear = a.history.lastChange?.year === b.history.lastChange?.year;
  const pick = {
    eurPerM2: (c) => c.price.eurPerM2,
    // Not the change since each city's baseline year: the baselines differ by
    // up to two decades between cities, so the two figures measure two windows.
    lastChange: (c) => (oneYear ? c.history.lastChange?.pct : null),
    homePrice: (c) => c.price.homePrice,
    payment: (c) => c.loan?.payment,
    net: (c) => c.pay?.net,
    years: (c) => c.pay?.years,
    people: (c) => c.people?.population,
  };
  return Object.entries(pick)
    .map(([key, of]) => ({ key, a: of(a), b: of(b) }))
    .filter((row) => Number.isFinite(row.a) && Number.isFinite(row.b));
}

/**
 * How much more or less the same home is asked for in `b`, in whole euro.
 *
 * Decided on the difference of the two prices as printed: under a euro apart
 * they print the same figure, and «повече» beside two equal figures is wrong.
 *
 * @param {ReturnType<typeof cityPage>} a
 * @param {ReturnType<typeof cityPage>} b
 * @returns {{eur: number, state: "more"|"less"|"same"}|null}
 */
export function cityGap(a, b) {
  if (!a || !b) return null;
  const eur = Math.round(b.price.homePrice) - Math.round(a.price.homePrice);
  return { eur: Math.abs(eur), state: eur > 0 ? "more" : eur < 0 ? "less" : "same" };
}

/**
 * The city a comparison opens on: the capital, or for the capital the city
 * ranked after it. A place to start rather than a claim about either.
 *
 * @param {ReturnType<typeof cityRoster>} roster
 * @param {string} code
 */
export function compareDefault(roster, code) {
  if (code !== SOFIA_CITY_CODE && roster.rows.some((r) => r.code === SOFIA_CITY_CODE)) {
    return SOFIA_CITY_CODE;
  }
  return roster.rows.find((r) => r.code !== code)?.code ?? "";
}

/**
 * Every city in one row each, the table `/market/#m2` draws and the index of
 * the city pages.
 *
 * Each row carries the figures its own page leads with, read by the same
 * functions (`cityRoster`, `cityHistory`, `cityPay`, `marketCities`), so the
 * table and the page cannot disagree about a city. НСИ's two changes are null
 * for the cities they do not publish, which is a statement about НСИ.
 *
 * @param {Record<string, any>} payloads  keyed like `loadAll("market")`
 */
export function cityTable(payloads) {
  const {
    cityPrice = null,
    regionSalary = null,
    payroll = null,
    nsiHousing = null,
  } = payloads ?? {};
  const roster = cityRoster(cityPrice);
  const nsi = marketCities(nsiHousing);
  const afford = marketCityAffordability(cityPrice, regionSalary, payroll);
  const byCode = new Map(nsi.cities.map((c) => [c.code, c]));
  const rows = roster.rows.map((row) => {
    const n = byCode.get(row.code) ?? null;
    const pay = cityPay(cityPrice, regionSalary, payroll, row.code, afford);
    return {
      ...row,
      lastChange: cityHistory(cityPrice, row.code).lastChange,
      years: pay?.years ?? null,
      payPeriod: pay?.refPeriod ?? null,
      payPreliminary: pay?.preliminary === true,
      nsiPricePct: Number.isFinite(n?.pricePct) ? n.pricePct : null,
      nsiPricePeriod: n?.pricePeriod ?? null,
      nsiDealsPct: Number.isFinite(n?.dealsPct) ? n.dealsPct : null,
      nsiDealsPeriod: n?.dealsPeriod ?? null,
    };
  });
  const changeYears = [...new Set(rows.map((r) => r.lastChange?.year).filter(Number.isInteger))];
  return {
    rows,
    asOf: imotDay(cityPrice),
    m2: afford.m2,
    // The newest year both publishers carry, which can trail НСИ's own
    // quarter: `marketCityAffordability` says why the window is the overlap.
    payPeriod: afford.latestYear ? `${afford.latestYear}-${afford.quarter}` : null,
    payPreliminary: rows.some((row) => row.payPreliminary),
    // The year every change in the column is against. Null while имот.bg have
    // started the new year for some cities only, or when no city has a change.
    changeSince: changeYears.length === 1 ? changeYears[0] - 1 : null,
    changes: changeYears.length > 0,
    changeFrom: ENOUGH_DISTRICTS,
    nsiPricePeriod: nsi.pricePeriod,
    nsiDealsPeriod: nsi.dealsPeriod,
    nsiCount: nsi.cities.length,
    priceUrl: afford.priceUrl,
    wageUrl: afford.wageUrl,
    wageUrlBg: afford.wageUrlBg,
    nsiPriceUrl: nsi.priceUrl,
    nsiDealsUrl: nsi.dealsUrl,
  };
}

/**
 * The figures of a city's page that may be sent on: what a square metre is
 * asked for, and НСИ's two changes over a year as they published them.
 *
 * @param {ReturnType<typeof cityPage>} page
 * @param {string} code
 */
export function cityCards(page, code) {
  const { nsi, price } = page;
  const past = cityQuarters(nsi);
  const moved = (name, series, value, period, preliminary) => {
    if (!Number.isFinite(value)) return null;
    const named = both((lang) => t(name, lang, { w: page.in[lang] }));
    return {
      ...series,
      name: named,
      draws: named,
      value: both((lang) => percentSigned(value, 1, lang)),
      what: COPY.calFigYear,
      when: both((lang) => forPeriod(period, lang)),
      href: `${cityHref(code)}#nsi`,
      mark: preliminary ? COPY.srcPrelim : null,
      from: { who: COPY.srcNsi },
    };
  };
  return {
    asked: price && {
      name: both((lang) => cityHead(page, lang).heading),
      value: both((lang) => euro(price.eurPerM2, lang)),
      what: COPY.citySentAsked,
      when: both((lang) => dateShort(price.pageDate, lang)),
      href: cityHref(code),
      from: { who: COPY.navWhoImot },
    },
    sales: moved(
      COPY.citySentSold,
      past?.sales,
      nsi?.dealsPct,
      nsi?.dealsPeriod,
      nsi?.dealsPreliminary
    ),
    paid: moved(
      COPY.citySentPaid,
      past?.paid,
      nsi?.pricePct,
      nsi?.pricePeriod,
      nsi?.pricePreliminary
    ),
  };
}
