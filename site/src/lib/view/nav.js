/**
 * Which live figure an entry of the menu carries, and whether it may carry one.
 *
 * The tiles of `/vsichko/` and the masthead's panels show one published number
 * beside the question an entry answers: the reason to open it, and the proof
 * that what is behind it is live. A figure on a tile is quoted out of the
 * context its page gives it, so each one is the plainest reading of its
 * payload, with its publisher and its period, and a reader who opens the page
 * finds the same digits on its first screen: each is read through the function
 * the page itself prints it with. `nav.js#TOOLS` says which entry shows which.
 *
 * **A payload that is missing or overdue gives no figure**, rather than an old
 * one. A tile is a promise about the page behind it, and a stale number on it
 * is the one place on the site where nothing beside the figure says it is
 * late: the page has the banner, the tile has one line. `today` is the
 * reader's day; with none, at build, only a payload with no date is refused,
 * the way `prerender.mjs` leaves every clock-dependent verdict to the tab.
 *
 * The deal's figure is the one no payload carries: a receipt at a round
 * price, by the law in force on `today`.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_nav.mjs`.
 */
import { COPY, t } from "../content.js";
import { PAYLOADS } from "../payloads.js";
import {
  moneyExact,
  dateLong,
  dateShort,
  decimalText,
  euro,
  number,
  percentShare,
  percentSigned,
  periodLong,
  periodMonths,
  yearText,
} from "../format.js";
import { payloadStatus } from "./freshness.js";
import { marketHeadlinePrice } from "./market.js";
import { creditRates } from "./credit.js";
import { bankOf } from "./lending.js";
import {
  EXAMPLE_DAYS,
  EXAMPLE_PAY,
  caseDay,
  maternityPanel,
  sickPanel,
  unemploymentPanel,
} from "./benefits.js";
import { nationalQuarter } from "./country.js";
import { payrollNotice, payrollShown } from "./payroll.js";
import { moneyAfter } from "./prices.js";
import { minimumWageNet } from "./salary.js";
import { reliefShown, reliefTable } from "./taxback.js";
import { SOFIA_CITY_CODE } from "./region.js";
import { SQUARES_EXAMPLE } from "./city.js";
import { DEAL_EXAMPLE_PRICE, dealExample } from "./deal.js";
import { euFigureText, euPeriodText, europeFirstScreen } from "./europe.js";
import { ROUND_SUM, oldMoney, oldMoneyYears, openingYear } from "./oldmoney.js";

export { DEAL_EXAMPLE_PRICE };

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

/** An act as a tile cites it, or null where the payload names no issue and day. */
const gazette = (act) =>
  Number.isInteger(act?.gazette_issue) && act.gazette_date
    ? both((lang) =>
        t(COPY.navFigGazette, lang, {
          issue: act.gazette_issue,
          date: dateShort(act.gazette_date, lang),
        })
      )
    : null;

/** The headline's month, marked while it is Eurostat's first estimate. */
const headlineMonth = (headline, lang) =>
  periodLong(headline.ref_period, lang) + (headline.is_flash ? COPY.srcFlash[lang] : "");

/** Official inflation, which `/how/` opens on. */
function inflationFigure(headline) {
  const rate = headline?.headline_rate_pct;
  if (!Number.isFinite(rate) || !headline?.ref_period) return null;
  return {
    value: both((lang) => percentSigned(rate, 1, lang)),
    what: COPY.navFigInflation,
    source: source(COPY.navWhoEurostat, (lang) => headlineMonth(headline, lang)),
  };
}

/**
 * What a year did to 100 €: `/ceni/`'s first row, «Всички стоки и услуги», over
 * the window it opens on. In money, because the percent is the entry beside it.
 * None on a first estimate: that is of the total alone, and until the rest comes
 * `/ceni/` is a month behind it.
 */
function pricesFigure(headline) {
  if (headline?.is_flash) return null;
  const now = moneyAfter({ change: { y1: headline?.headline_rate_pct } }, "y1");
  if (now === null || !headline.ref_period) return null;
  return {
    value: both((lang) => euro(now, lang, 2)),
    what: COPY.navFigPrices,
    source: source(COPY.navWhoEurostat, (lang) => headlineMonth(headline, lang)),
  };
}

/** The round sum `/inflacia/` opens on, from the year it opens on. */
function oldMoneyFigure(headline) {
  const answer = oldMoney(headline, ROUND_SUM, openingYear(oldMoneyYears(headline)));
  if (!answer) return null;
  return {
    value: both((lang) => euro(answer.now, lang)),
    what: both((lang) =>
      t(COPY.navFigOldMoney, lang, { sum: ROUND_SUM, y: yearText(answer.year) })
    ),
    source: source(COPY.navWhoEurostat, (lang) => periodLong(answer.month, lang)),
  };
}

/**
 * The minimum wage's net under the rules `/salary/` opens on, cited to the
 * decree that sets it: the year's own issue prints the ceiling and not this.
 */
function salaryFigure(payroll, today) {
  const cite = gazette(payrollShown(payroll, today)?.min_wage_gross_source);
  const min = minimumWageNet({ payroll, today });
  if (!cite || !min) return null;
  const { ahead } = payrollNotice(payroll, today);
  return {
    value: both((lang) => euro(min.net, lang, 2)),
    what: both((lang) =>
      t(ahead ? COPY.navFigSalaryFrom : COPY.navFigSalary, lang, {
        gross: moneyExact(min.gross, lang),
        from: dateLong(ahead?.from, lang),
      })
    ),
    source: cite,
  };
}

/** НСИ's average gross pay: the first row of the table `/salary/#averages` opens on. */
function averageFigure(sectorSalary) {
  const { value, refPeriod, isPreliminary } = nationalQuarter(sectorSalary);
  if (!(value > 0) || !refPeriod) return null;
  return {
    value: both((lang) => euro(value, lang)),
    what: COPY.navFigAverage,
    source: source(
      COPY.navWhoNsi,
      (lang) => periodMonths(refPeriod, lang) + (isPreliminary ? COPY.srcPrelim[lang] : "")
    ),
  };
}

/**
 * The three cases `/obezshteteniya/` opens on, at the pay of its example, each
 * worked under the law shown that day.
 */
function benefitFigures(benefits, payroll, today) {
  const asked = { benefits, payroll, today, pay: EXAMPLE_PAY };
  const { ahead } = caseDay(asked);
  const figure = (panel, written, [now, from], cite) =>
    panel && {
      value: both((lang) => written(panel, lang)),
      what: both((lang) =>
        t(ahead ? from : now, lang, {
          n: EXAMPLE_DAYS,
          pay: euro(EXAMPLE_PAY.amounts[0], lang),
          from: dateLong(ahead?.from, lang),
        })
      ),
      source: cite,
    };
  // An average month, so in whole euro and «около», as the page prints it.
  const month = ({ benefit }, lang) => `${COPY.benAbout[lang]} ${euro(benefit, lang)}`;
  const law = benefits && payroll;
  return {
    benefits: figure(
      law ? sickPanel({ ...asked, daysOff: EXAMPLE_DAYS }) : null,
      ({ total }, lang) => euro(total, lang, 2),
      [COPY.navFigBenefits, COPY.navFigBenefitsFrom],
      COPY.navFigBenefitsSource
    ),
    maternity: figure(
      law ? maternityPanel(asked) : null,
      month,
      [COPY.navFigMaternity, COPY.navFigMaternityFrom],
      COPY.navFigMaternitySource
    ),
    jobless: figure(
      law ? unemploymentPanel({ ...asked, ownWill: false, repeat: false, band: null }) : null,
      month,
      [COPY.navFigJobless, COPY.navFigJoblessFrom],
      COPY.navFigJoblessSource
    ),
  };
}

/**
 * What comes back for one child, for the year `/za-decata/` answers with.
 *
 * @returns {null | {eur: number, year: number, act: object}}
 */
export function oneChildBack(taxRules, today = "") {
  const year = reliefShown(taxRules, today)?.year;
  if (!year) return null;
  const [one] = reliefTable(year, taxRules.child_relief.income_tax_rate);
  return { eur: one.back, year: year.income_year, act: year.source };
}

function taxbackFigure(taxRules, today) {
  const child = oneChildBack(taxRules, today);
  const cite = gazette(child?.act);
  if (!cite) return null;
  return {
    value: both((lang) => moneyExact(child.eur, lang)),
    what: both((lang) => t(COPY.navFigTaxback, lang, { year: yearText(child.year) })),
    source: cite,
  };
}

/** House prices over a year: `/market/`'s first line, through the one function both read. */
function marketFigure(nsiHousing, houseMarket) {
  const { value, period, preliminary } = marketHeadlinePrice(nsiHousing, houseMarket);
  if (value === null || !period) return null;
  return {
    value: both((lang) => percentSigned(value, 1, lang)),
    what: COPY.navFigMarket,
    source: source(
      COPY.navWhoNsi,
      (lang) => periodMonths(period, lang) + (preliminary ? COPY.srcPrelim[lang] : "")
    ),
  };
}

/** Sofia's median asking price per m², as имот.bg dated its page, or null. */
function sofiaNow(cityPrice) {
  const sofia = (cityPrice?.cities ?? []).find((city) => city?.code === SOFIA_CITY_CODE);
  const price = sofia?.eur_per_m2_median;
  if (!Number.isFinite(price) || price <= 0 || !sofia.snapshot_date) return null;
  return {
    price,
    city: { bg: sofia.bg_name, en: sofia.en_name },
    source: source(COPY.navWhoImot, (lang) => dateShort(sofia.snapshot_date, lang)),
  };
}

function citiesFigure(cityPrice) {
  const sofia = sofiaNow(cityPrice);
  if (!sofia) return null;
  return {
    value: both((lang) => euro(sofia.price, lang)),
    what: both((lang) => t(COPY.navFigCities, lang, { city: sofia.city[lang] })),
    source: sofia.source,
  };
}

/** What `/kvadrati/`'s example buys in Sofia, which is on that page unasked. */
function squaresFigure(cityPrice) {
  const sofia = sofiaNow(cityPrice);
  if (!sofia) return null;
  // Down, as the page prints it: never more metres than the sum pays for.
  const m2 = Math.floor(SQUARES_EXAMPLE / sofia.price);
  return {
    value: both((lang) => t(COPY.navFigSquaresM2, lang, { m: number(m2, 0, lang) })),
    what: both((lang) =>
      t(COPY.navFigSquares, lang, { sum: euro(SQUARES_EXAMPLE, lang), city: sofia.city[lang] })
    ),
    source: sofia.source,
  };
}

/**
 * The rate on home loans signed in the newest month: the AAR, never the APRC
 * and never the outstanding book (docs/math.md), because the tile is read as
 * "what a loan costs now".
 */
function creditFigure(mortgage) {
  const { value, refPeriod, source: bank } = creditRates(mortgage).aar;
  if (value === null || !refPeriod) return null;
  return {
    value: both((lang) => percentShare(value, 2, lang)),
    what: COPY.navFigCredit,
    source: source(bankOf(bank), (lang) => periodLong(refPeriod, lang)),
  };
}

/**
 * The buyer's costs at the example price, which `/sdelka/` opens on and a
 * reader who types that price there finds again in «Разходи общо».
 */
function dealFigure(today) {
  const buyer = dealExample(today);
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

/**
 * Bulgaria's prices as a share of the EU's, and beside them its take-home pay
 * where the two are for one year, which is how `/evropa/` opens. Eurostat
 * publish the first; the second is our division, and the source line says so.
 */
function europeFigure(euCompare) {
  const { prices, pay, samePeriod } = europeFirstScreen(euCompare);
  if (!prices?.period) return null;
  const share = (value, lang) => euFigureText("price_level", value, lang);
  const from = (key) =>
    both((lang) =>
      t(key, lang, { who: COPY.navWhoEurostat[lang], when: euPeriodText(prices.period, lang) })
    );
  return {
    value: both((lang) => share(prices.value, lang)),
    what: samePeriod
      ? both((lang) => t(COPY.navFigEuropeBoth, lang, { pay: share(pay.value, lang) }))
      : COPY.navFigEurope,
    source: from(samePeriod ? COPY.navFigEuropeOurs : COPY.navFigSource),
  };
}

/**
 * Every figure by its name, null where its payload cannot be quoted. `cities`
 * is under no entry: it says whether имот.bg's prices may stand beside the
 * cities on `/vsichko/`, and it is a row of `/kalendar/`.
 *
 * @param {Record<string, object|null>|null} payloads  a `loadAll()` result
 * @param {string} [today]  `view/freshness.js#sofiaDay`, "" at build
 * @returns {Record<string, {value: {bg: string, en: string}, what: {bg: string, en: string},
 *           assumes?: {bg: string, en: string}, source: {bg: string, en: string}} | null>}
 */
export function toolFigures(payloads, today = "") {
  const read = (key) => quotable(payloads, key, today);
  return {
    inflation: inflationFigure(read("hicpHeadline")),
    prices: pricesFigure(read("hicpHeadline")),
    oldmoney: oldMoneyFigure(read("hicpHeadline")),
    salary: salaryFigure(read("payroll"), today),
    averages: averageFigure(read("sectorSalary")),
    ...benefitFigures(read("benefits"), read("payroll"), today),
    taxback: taxbackFigure(read("taxRules"), today),
    market: marketFigure(read("nsiHousing"), payloads?.houseMarket),
    cities: citiesFigure(read("cityPrice")),
    squares: squaresFigure(read("cityPrice")),
    deal: dealFigure(today),
    credit: creditFigure(read("mortgage")),
    europe: europeFigure(read("euCompare")),
  };
}
