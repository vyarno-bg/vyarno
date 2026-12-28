/**
 * What is new and what is due next, as `/kalendar/` shows it and its feed
 * carries it (`view/feed.js`).
 *
 * One row per payload in the manifest, so a payload added to `payloads.js`
 * reaches the page with its name, its period and the day we read it before
 * anybody edits this file. Three things a row cannot take by rule:
 *
 *   - **its figure**, the one its own page leads with, read through that
 *     page's `view/` module so a reader who follows the link finds the same
 *     digits (`LEADS`; `verify_render_calendar.mjs` opens each page to check);
 *   - **which page that is**, also `LEADS`;
 *   - **when the next one is due**: the day the publisher's own calendar names
 *     for that period (`namedDays`), or, where none does, the window
 *     `release_calendar.py` watches the cube, series or file named in the
 *     payload's `source_url`, read forward to its next opening (`landingDays`).
 *     Both are in `data/release_calendar.json`. A window is where releases have
 *     landed so far, so it prints as a stretch of days and a named day as one.
 *
 * **Nothing here reads a clock.** The rows are built once, at build time, into
 * the page. `lateAfter` is the last day a row is on time, counted from the
 * days printed beside it (`onTimeThrough`); past it is
 * `view/calendar.js#releaseIsLate`, asked in the reader's tab, because a
 * verdict baked into the build goes stale before the next one. That module is
 * everything the page runs, kept apart so the page does not ship the view
 * modules a figure is chosen through.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_releases.mjs`.
 */
import { COPY, t } from "../content.js";
import { PAYLOADS } from "../payloads.js";
import { PRICE_NAMES } from "../price-names.js";
import {
  dateLong,
  euro,
  integer,
  moneyExact,
  percentShare,
  percentSigned,
  yearText,
} from "../format.js";
import { RELEASE_SLIP_DAYS, alertAfterDays } from "./freshness.js";
import { benefitsRules } from "./benefits.js";
import { figuresOf } from "./board.js";
import { oneChildBack, toolFigures } from "./nav.js";
import { headlineMovers, priceList } from "./prices.js";
import { divisionRateState, fastestRisingDivision } from "./basket.js";
import { payrollNotice } from "./payroll.js";
import { salaryAverages, salaryPresets } from "./salary.js";
import { SOFIA_CITY_CODE } from "./region.js";
import { marketHeadlinePrice, marketStructure, marketVolume } from "./market.js";
import { creditGlance } from "./credit.js";
import { countryFirstScreen } from "./country.js";
import { euFigureText, euPeriodText, europeFirstScreen } from "./europe.js";

const both = (fill) => ({ bg: fill("bg"), en: fill("en") });

/**
 * The publishers whose own release calendar dates a row here, by the
 * `publisher` of the release that brings it. Each address opened on 27 December
 * 2026; БНБ's names every month's «Лихвена статистика» at 14:00.
 */
export const OFFICIAL_CALENDARS = Object.freeze({
  eurostat: Object.freeze({
    href: {
      bg: "https://ec.europa.eu/eurostat/news/release-calendar",
      en: "https://ec.europa.eu/eurostat/news/release-calendar",
    },
    name: COPY.calOfficialEurostat,
  }),
  nsi: Object.freeze({
    href: { bg: "https://www.nsi.bg/calendar", en: "https://www.nsi.bg/en/calendar" },
    name: COPY.srcNsi,
  }),
  bnb: Object.freeze({
    href: {
      bg: "https://www.bnb.bg/AboutUs/PressOffice/POCalendar/index.htm",
      en: "https://www.bnb.bg/AboutUs/PressOffice/POCalendar/index.htm?toLang=_EN",
    },
    name: COPY.srcBnb,
  }),
});

/**
 * What moves the figures of an arm `release_calendar.py` does not watch.
 * `verify_view_releases.mjs` fails an unwatched arm with no sentence here.
 */
export const UNWATCHED = Object.freeze({
  payroll: COPY.calWhyPayroll,
  "city-price": COPY.calWhyCityPrice,
});

/**
 * The biggest riser over the window `/ceni/` opens on, as that page names it.
 * `of` is the one thing the figure is about: under the payload's own name
 * alone, diesel's +47,5% reads as what all prices did.
 */
function riser({ hicpItems = null }) {
  const top = headlineMovers(priceList({ hicpItems }, PRICE_NAMES).rows, "y1").riser;
  if (!top) return null;
  return {
    of: both((lang) => top.name[lang]),
    value: both((lang) => percentSigned(top.change.y1, 1, lang)),
    what: both((lang) => t(COPY.calFigRiser, lang, { name: top.name[lang] })),
  };
}

/** The group that rose most over a year: the sentence `/how/#basket` opens on. */
function fastestGroup({ hicpCategories = null }) {
  const top = fastestRisingDivision(hicpCategories?.categories ?? []);
  if (!top || divisionRateState(top.annual_rate_pct) !== "up") return null;
  return {
    of: both((lang) => top[`${lang}_name`]),
    value: both((lang) => percentSigned(top.annual_rate_pct, 1, lang)),
    what: both((lang) => t(COPY.calFigFastest, lang, { name: top[`${lang}_name`] })),
  };
}

/**
 * A figure of a printed set, by the day it starts in place of its year: «2027 г.»
 * alone reads as paid already, and a day beside a year is two periods.
 */
const startsOn = (from) =>
  from
    ? { from, period: both((lang) => t(COPY.payrollFrom, lang, { from: dateLong(from, lang) })) }
    : {};

/** The minimum wage, the first of the amounts `/salary/` offers to start from. */
function minWage({ payroll = null, sectorSalary = null }) {
  const found = salaryPresets({ payroll, sectorSalary }).find((p) => p.key === "minWage");
  if (!found) return null;
  return {
    of: COPY.calOfMinWage,
    value: both((lang) => moneyExact(found.gross, lang)),
    what: COPY.howKMinWage,
    ...startsOn(payrollNotice(payroll, "").ahead?.from),
  };
}

/** What comes back for one child, for the year `/za-decata/` answers with. */
function oneChild({ taxRules = null }) {
  const child = oneChildBack(taxRules);
  if (!child) return null;
  return {
    value: both((lang) => moneyExact(child.eur, lang)),
    what: COPY.calFigOneChild,
    period: both((lang) => t(COPY.calFigIncomeOf, lang, { year: yearText(child.year) })),
  };
}

/**
 * What НОИ pay a month for raising a child to two, the one amount of the three
 * benefits that is the same for everybody, with its first day while that has
 * not come: the row is built once and read on both sides of 1 January.
 */
function childCare({ benefits = null }) {
  const law = benefitsRules({ benefits, today: "" });
  if (!law) return null;
  return {
    value: both((lang) => moneyExact(law.maternity.child_care_month_eur, lang)),
    what: COPY.calFigChildCare,
    ...startsOn(law.ahead?.from),
  };
}

/** The averages table on `/salary/`, in each language for the names. */
const averages = (payloads, lang) =>
  salaryAverages({
    regionSalary: payloads.regionSalary ?? null,
    sectorSalary: payloads.sectorSalary ?? null,
    payroll: payloads.payroll ?? null,
    lang,
  });

/** Sofia-city's average gross, the row of `/salary/`'s table a tile would pick. */
function sofiaWage(payloads) {
  const named = both((lang) =>
    averages(payloads, lang).regions.rows.find((row) => row.code === SOFIA_CITY_CODE)
  );
  if (!(named.bg?.gross > 0)) return null;
  return {
    of: both((lang) => named[lang].name),
    value: both((lang) => euro(named.bg.gross, lang)),
    what: both((lang) => t(COPY.calFigWageIn, lang, { region: named[lang].name })),
  };
}

/** The all-activities row, which `/salary/`'s second table opens on. */
function nationalWage(payloads) {
  const total = averages(payloads, "bg").sectors.rows.find((row) => row.total);
  if (!(total?.gross > 0)) return null;
  return {
    of: COPY.calOfCountry,
    value: both((lang) => euro(total.gross, lang)),
    what: COPY.calFigWageAll,
  };
}

/** The dwellings sold in the quarter: the sentence `/market/#volume` opens on. */
function deals({ houseMarket = null }) {
  const { value } = marketVolume(houseMarket).deals;
  if (!(value > 0)) return null;
  return { value: both((lang) => integer(value, lang)), what: COPY.calFigDeals };
}

/** The share of people in a home they own: the sentence `/market/#tenure` opens on. */
function owners({ houseMarketStructure = null }) {
  const { owner } = marketStructure(houseMarketStructure);
  if (!Number.isFinite(owner.value)) return null;
  return {
    of: COPY.calOfOwners,
    value: both((lang) => percentShare(owner.value, 1, lang)),
    what: COPY.calFigOwners,
  };
}

/** The consumer-loan rate from `/credit/`'s glance tiles. */
function consumerRate({ mortgage = null, credit = null }) {
  const row = creditGlance(mortgage, credit).rows.find((r) => r.key === "consumer");
  if (!row) return null;
  return {
    of: COPY.calOfConsumer,
    value: both((lang) => percentShare(row.value, 2, lang)),
    what: COPY.calFigConsumer,
  };
}

/** Unemployment as `/how/`'s first screen tiles it. */
function jobless(payloads) {
  const { unemployment } = countryFirstScreen(payloads);
  if (!unemployment) return null;
  return {
    value: both((lang) => percentShare(unemployment.value, 1, lang)),
    what: COPY.howKUnempShare,
  };
}

/**
 * The price level `/evropa/` opens on. Its year is not the row's month, which
 * is the inflation block's, so it carries its own `period` for every place the
 * figure is quoted beside the row's.
 */
function euPrices({ euCompare = null }) {
  const { prices } = europeFirstScreen(euCompare);
  if (!prices) return null;
  return {
    of: COPY.calOfEuPrices,
    value: both((lang) => euFigureText("price_level", prices.value, lang)),
    what: COPY.navFigEurope,
    period: both((lang) => euPeriodText(prices.period, lang)),
  };
}

/** A tile's figure under the calendar's own words for what it counts. */
const retold = (figure, what) => figure && { value: figure.value, what };

/** A tile's figure with the part of its release it is about. */
const partOf = (figure, of) => figure && { ...figure, of };

/** The city `/market/`'s tile quotes, by the name the payload gives it. */
const tileCity = ({ cityPrice = null }) => {
  const city = cityPrice?.cities?.find(({ code }) => code === SOFIA_CITY_CODE);
  return city && both((lang) => city[`${lang}_name`]);
};

/**
 * Each payload's page and the figure that page leads with.
 *
 * `figure` is null where the page has no figure of this payload's own:
 * `salary_dist` is the SHAPE of the distribution, and every number the site
 * prints from it is a level re-taken from НСИ's quarter, so heading the row
 * with one would date НСИ's figure by a 2022 survey.
 */
export const LEADS = Object.freeze({
  hicpHeadline: { href: "/", figure: (_, tiles) => retold(tiles.inflation, COPY.calFigYear) },
  hicpCategories: { href: "/how/#basket", figure: fastestGroup },
  hicpItems: { href: "/ceni/", figure: riser },
  payroll: { href: "/salary/", figure: minWage },
  taxRules: { href: "/za-decata/", figure: oneChild },
  benefits: { href: "/obezshteteniya/", figure: childCare },
  regionSalary: { href: "/salary/", figure: sofiaWage },
  sectorSalary: { href: "/salary/", figure: nationalWage },
  salaryDist: { href: "/", figure: null },
  cityPrice: { href: "/market/#m2", figure: (all, tiles) => partOf(tiles.cities, tileCity(all)) },
  houseMarket: { href: "/market/", figure: deals },
  houseMarketStructure: { href: "/market/#tenure", figure: owners },
  nsiHousing: { href: "/market/", figure: (_, tiles) => partOf(tiles.market, COPY.calOfHomes) },
  mortgage: { href: "/credit/", figure: (_, tiles) => tiles.credit },
  credit: { href: "/credit/", figure: consumerRate },
  unemployment: { href: "/how/", figure: jobless },
  euCompare: { href: "/evropa/", figure: euPrices },
});

/** How many units of its period a payload's cadence spans, and which unit. */
const UNITS = [
  { unit: "month", shape: /^(\d{4})-(\d{2})$/, per: 12, days: 365.25 / 12 },
  { unit: "quarter", shape: /^(\d{4})-Q([1-4])$/, per: 4, days: 365.25 / 4 },
  { unit: "year", shape: /^(\d{4})$/, per: 1, days: 365.25 },
];

/**
 * The period after `period`, a cadence on: November's HICP is followed by
 * December's, a 2022 SES wave by 2026's. Null for a day-dated payload, which
 * has no period to follow.
 *
 * @param {string|null} period  "YYYY-MM", "YYYY-Qn" or "YYYY"
 * @param {number} cadenceDays
 * @returns {{period: string, step: number, unit: string} | null}
 */
export function nextPeriod(period, cadenceDays) {
  for (const { unit, shape, per, days } of UNITS) {
    const found = shape.exec(String(period ?? ""));
    if (!found) continue;
    const step = Math.max(1, Math.round(cadenceDays / days));
    const at = Number(found[1]) * per + (per > 1 ? Number(found[2]) - 1 : 0) + step;
    const year = Math.floor(at / per);
    const part = (at % per) + 1;
    const label =
      unit === "month"
        ? `${year}-${String(part).padStart(2, "0")}`
        : unit === "quarter"
          ? `${year}-Q${part}`
          : String(year);
    return { period: label, step, unit };
  }
  return null;
}

/** `iso` plus `days`, as an ISO day. */
function addDays(iso, days) {
  const t0 = Date.parse(`${iso}T00:00:00Z`);
  return Number.isFinite(t0) ? new Date(t0 + days * 86400000).toISOString().slice(0, 10) : null;
}

/** The last day of a month, a quarter or a year. */
function lastDay(period) {
  for (const { shape, per } of UNITS) {
    const found = shape.exec(String(period ?? ""));
    if (!found) continue;
    const month = per === 1 ? 12 : (Number(found[2]) * 12) / per;
    return new Date(Date.UTC(Number(found[1]), month, 0)).toISOString().slice(0, 10);
  }
  return null;
}

/**
 * Where a period's figure does not wait for the first window to open once the
 * period is over. `opens` is in days from its last one; `spans` is how many
 * openings carry it.
 */
const LANDS = Object.freeze({
  // A first count from the 24th of the month itself, then the full one. At -6 a
  // 31-day month starts inside that window, and `landingDays` passes it over.
  hicpHeadline: { opens: -7, spans: 2 },
  // The window right after the period still carries the one before it.
  unemployment: { opens: 20 },
  houseMarket: { opens: 30 },
});

/**
 * January's inflation alone: Eurostat hold the full release back for the year's
 * new weights, to 25 February in 2026 and the 24th in 2027. Mid-month brings
 * nothing, so the first count is the headline's only stretch.
 */
const LANDS_JANUARY = Object.freeze({
  hicpHeadline: { opens: -7 },
  hicpCategories: { opens: 24 },
  hicpItems: { opens: 24 },
  euCompare: { opens: 24 },
});

const landsFor = (key, period) =>
  (String(period).endsWith("-01") && LANDS_JANUARY[key]) || LANDS[key];

/**
 * What a row waits for next: the period after its own, or, once a first count
 * is in, that same period again. The full figure comes with the groups', on
 * the days theirs does, so `as` is the key it lands by.
 */
const waitsFor = ({ key, cadenceDays }, period, isFlash) =>
  isFlash
    ? { period, step: 1, unit: "month", as: "hicpCategories" }
    : { ...nextPeriod(period, cadenceDays), as: key };

/** The table's longest gap between two windows of one release is a year's. */
const WALK_DAYS = 800;

/**
 * The days on which the figure for `period` usually lands: the first stretch
 * of the release's own days to open once it can carry that period, passing
 * over any that had closed by `asOf`, when we last looked.
 *
 * @param {{months: number[], days: number[]}} release
 * @returns {Array<{from: string, to: string}>} ISO days, both ends included
 */
export function landingDays(release, period, asOf, { opens = 1, spans = 1 } = {}) {
  const end = lastDay(period);
  if (!release || !end || !asOf) return [];
  const open = (iso) =>
    (!release.months.length || release.months.includes(Number(iso.slice(5, 7)))) &&
    release.days.includes(Number(iso.slice(8)));
  const found = [];
  let run = null;
  // A stretch already under way when the period can first appear belongs to
  // the period before, so the walk starts a day early to see it.
  let passed = open(addDays(end, opens - 1));
  for (let i = opens; i < WALK_DAYS && found.length < spans; i += 1) {
    const day = addDays(end, i);
    if (!open(day)) {
      if (run && run.to >= asOf) found.push(run);
      run = null;
      passed = false;
    } else if (!passed) run = { from: run?.from ?? day, to: day };
  }
  return found;
}

/**
 * The days the publisher's own calendar names for `period`, each a stretch of
 * one. A month's inflation has two, and every row but the headline waits for
 * the second. Named days stand whatever we have read since: past one the
 * figure is late, and not due in the next window.
 */
export const namedDays = (release, period, key) =>
  (release?.dated?.[period] ?? [])
    .slice(key === "hicpHeadline" ? 0 : -1)
    .map((day) => ({ from: day, to: day }));

/** The whole month `iso` falls in, for a figure due about then and on no day. */
function monthOf(iso) {
  const month = iso.slice(0, 7);
  return { from: `${month}-01`, to: lastDay(month) };
}

/**
 * The arm that owns a published file: `release_calendar.payload_stems`'s rule,
 * a file whose stem starts with the arm's name.
 *
 * @returns {Array<object>} every arm that claims it; one, when the table is right
 */
export function armsOf(file, windows) {
  const arms = [...(windows?.watched ?? []), ...(windows?.not_watched ?? [])];
  return arms.filter((arm) => String(file).startsWith(arm.owns));
}

/**
 * The release in `arm` that dates a payload: the one whose name is a segment
 * of the payload's `source_url`, which cites the cube, series or file its
 * period is read from. Null unless exactly one matches.
 */
export function releaseOf(arm, sourceUrl) {
  let segments;
  try {
    segments = new URL(String(sourceUrl)).pathname.split("/");
  } catch {
    return null;
  }
  const found = (arm?.releases ?? []).filter((release) => segments.includes(release.names));
  return found.length === 1 ? found[0] : null;
}

/** The file a new loan's rates are in before the ЕЦБ's table (`view/lending.js`). */
const OUT_FIRST = Object.freeze({
  mortgage: "s_ir_loan_nbf_hh_bg.xlsx",
  credit: "s_ir_loan_nbf_hh_bg.xlsx",
});

/** The release that brings a payload's next period soonest. */
export const firstOut = (key, arm, sourceUrl) =>
  arm.releases.find((release) => release.names === OUT_FIRST[key]) ?? releaseOf(arm, sourceUrl);

/**
 * What a payload says of its own newest figure, in the words every other page
 * prints after that period: Eurostat's first estimate, or a quarter НСИ have
 * still to close. The housing file holds no mark of its own, so there it is what
 * `/market/` says of the same quarter.
 */
function markOf(key, payloads) {
  const payload = payloads?.[key];
  if (payload?.is_flash) return COPY.srcFlash;
  const open =
    key === "nsiHousing"
      ? marketHeadlinePrice(payload ?? null, payloads.houseMarket ?? null).preliminary
      : payload?.is_preliminary;
  return open ? COPY.srcPrelim : null;
}

/**
 * The block of a payload its publisher releases on days of its own, and what
 * the rest of the file is called once that block has a line to itself.
 */
const APART = Object.freeze({
  nsiHousing: { block: "building_permits", name: COPY.newPermits, rest: COPY.calNextHomes },
});

/** That block's own line in «Какво предстои», shaped as a row for `comingUp`. */
function apartRow({ block, name }, payload, arm, asOf) {
  const { ref_period: period, source_url: href } = payload?.[block] ?? {};
  const next = nextPeriod(period, UNITS[1].days);
  const release = releaseOf(arm, href);
  const named = namedDays(release, next?.period);
  // Permits are out a month after the quarter: the window open on its first day
  // is the one before's.
  const days = named.length ? named : landingDays(release, next?.period, asOf, { opens: 20 });
  if (!days.length) return [];
  return [
    {
      key: block,
      name,
      next: { ...next, days, unwatched: null, why: null, calendar: null },
      lateAfter: onTimeThrough({ days }),
    },
  ];
}

/**
 * The last day a row is on time: a week past the last of the days printed on
 * it. The weekly alert counts from when we last read the file, which can fall
 * before a printed day or months after it; a row that prints no days has only
 * that. A law ends on its own last day.
 */
function onTimeThrough({ days, lapse, asOf, cadenceDays }) {
  if (lapse) return lapse;
  if (days.length) return addDays(days.at(-1).to, RELEASE_SLIP_DAYS);
  return asOf ? addDays(asOf, alertAfterDays(cadenceDays)) : null;
}

/**
 * Every payload's row, in the manifest's order.
 *
 * @param {Record<string, object|null>} payloads  keyed by `PAYLOADS[].key`
 * @param {object} windows  `data/release_calendar.json`
 */
export function releaseRows(payloads, windows) {
  const tiles = toolFigures(payloads, "");
  return PAYLOADS.map((entry) => {
    const payload = payloads?.[entry.key] ?? null;
    const lead = LEADS[entry.key] ?? null;
    const asOf = /^\d{4}-\d{2}-\d{2}$/.test(String(payload?.as_of ?? "")) ? payload.as_of : null;
    const period = payload ? (entry.refPeriod(payload) ?? null) : null;
    const [arm = null] = armsOf(entry.file, windows);
    const release = arm?.releases ? firstOut(entry.key, arm, payload?.source_url) : null;
    const lapse = payload ? (entry.lapsesAfter?.(payload) ?? null) : null;
    const next = entry.refPeriodIsDayDate
      ? null
      : waitsFor(entry, period, Boolean(payload?.is_flash));
    // A statute is due the day after its last, whenever we read it.
    const due = lapse ? addDays(lapse, 1) : asOf ? addDays(asOf, entry.cadenceDays) : null;
    const named = namedDays(release, next?.period, next?.as);
    // A survey taken every few years is out years after the year it is about,
    // and nothing here says how many, so it gets no month.
    const days =
      next?.step > 1
        ? []
        : named.length
          ? named
          : release
            ? landingDays(release, next?.period, asOf, landsFor(next?.as, next?.period))
            : lapse
              ? [{ from: due, to: due }]
              : due
                ? [monthOf(due)]
                : [];
    return {
      key: entry.key,
      file: entry.file,
      name: entry.name,
      href: lead?.href ?? null,
      period,
      periodIsDay: Boolean(entry.refPeriodIsDayDate),
      mark: markOf(entry.key, payloads),
      asOf,
      since: payload?.first_read ?? asOf,
      figures: figuresOf(entry.key, payloads ?? {}),
      figure: (payload && lead?.figure?.(payloads, tiles)) || null,
      lateAfter: onTimeThrough({ days, lapse, asOf, cadenceDays: entry.cadenceDays }),
      due,
      arm: arm?.arm ?? null,
      apart: APART[entry.key] ? apartRow(APART[entry.key], payload, arm, asOf) : [],
      next: {
        name: APART[entry.key]?.rest ?? null,
        period: next?.period ?? null,
        step: next?.step ?? null,
        unit: next?.unit ?? null,
        days,
        unwatched: arm && !arm.releases ? arm.arm : null,
        why: (arm && !arm.releases && UNWATCHED[arm.arm]) || null,
        calendar: OFFICIAL_CALENDARS[release?.publisher] ?? null,
      },
    };
  });
}
