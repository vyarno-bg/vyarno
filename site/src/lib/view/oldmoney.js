/**
 * What a sum from an earlier year is worth today, and what stood beside it.
 *
 * **One measure, the savings card's.** A year is its December index and "now"
 * is the newest month Eurostat have published, through `mirror.js#rateFor`, so
 * this page and `view/results.js#savingsSince2020` print one figure for one
 * year. `docs/math.md` §"What a sum from an earlier year is worth" carries why
 * the first year offered is 2000 and why the December.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_oldmoney.mjs`.
 */
import { BGN_PER_EUR } from "../deal-law.js";
import { number, periodLong, yearText } from "../format.js";
import { cashErosion, metresOfPay, rateFor, worthNow } from "../mirror.js";
import { COPY, t } from "../content.js";
import { isoDay } from "../payloads.js";
import { cityIn } from "./city.js";
import { nationalQuarter, nationalRow } from "./country.js";
import { payIsPreliminary, SOFIA_CITY_CODE } from "./region.js";
import { SHARE_ORIGIN } from "./share.js";

/** The round sum the picture, the example and the share card are worked for. */
export const ROUND_SUM = 100;

/** The rate the changeover was made at, for the method's one line on it. */
export const LEVA_PER_EURO = BGN_PER_EUR.bgn / BGN_PER_EUR.eur;

/** How far back the page opens: a year most readers were paid in or remember. */
const OPENS_YEARS_BACK = 20;

const positive = (x) => Number.isFinite(x) && x > 0;

/**
 * Whether `period`, an ISO day or "YYYY-Qn", is after `year`. The index enters
 * a new year in February and НСИ's quarters in May, and until then their
 * newest figure is the year's own: beside itself it says nothing moved.
 */
const isAfter = (period, year) => Number(String(period ?? "").slice(0, 4)) > year;

/**
 * The years a sum can be from, oldest first: every December the index holds
 * before the year of its newest month. That year's own December is either not
 * here or is "now" itself, and a sum from now to now is no answer.
 *
 * @param {object|null} headline  data.hicpHeadline
 * @returns {number[]}
 */
export function oldMoneyYears(headline) {
  const latest = headline?.latest_index;
  if (!positive(latest?.value) || !/^\d{4}-\d{2}$/.test(latest?.time ?? "")) return [];
  const now = Number(latest.time.slice(0, 4));
  return Object.entries(headline.index_by_year ?? {})
    .filter(([year, value]) => positive(value) && Number(year) < now)
    .map(([year]) => Number(year))
    .sort((a, b) => a - b);
}

/** The year the page opens on, or null before the payload is here. */
export function openingYear(years) {
  if (!years.length) return null;
  const back = years.at(-1) - OPENS_YEARS_BACK;
  return years.includes(back) ? back : years[0];
}

/**
 * The answer both ways.
 *
 * @param {object|null} headline
 * @param {number|null} sum   euro
 * @param {number|null} year  one of `oldMoneyYears`
 * @returns {null | {sum: number, year: number, month: string, pct: number,
 *   now: number, then: number}}
 *   `now` is what buys today what the sum bought then; `then` is what bought
 *   then what the sum buys today. Both in euro, whatever the year paid in.
 */
export function oldMoney(headline, sum, year) {
  if (!positive(sum) || !oldMoneyYears(headline).includes(year)) return null;
  const pct = rateFor(headline, year);
  return {
    sum,
    year,
    month: headline.latest_index.time,
    pct,
    now: worthNow(sum, pct),
    then: cashErosion(sum, pct).valueToday,
  };
}

/** Every year's round sum in today's money, oldest first: the picture. */
export function oldMoneyPath(headline) {
  return oldMoneyYears(headline).map((year) => ({
    year,
    value: worthNow(ROUND_SUM, rateFor(headline, year)),
  }));
}

/**
 * The average gross pay a month, then and now.
 *
 * Now, and from 2020 on, it is НСИ's own quarterly cell, a year read at the
 * quarter the newest one is for: pay has a season, and the same quarter leaves
 * it out. НСИ's file starts in 2020, so an earlier year is Eurostat's annual
 * figure over twelve, and `period` says which of the two it is. Null for a year
 * the newest quarter is still in (`isAfter`).
 *
 * @param {object|null} euCompare     data.euCompare
 * @param {object|null} sectorSalary  data.sectorSalary
 * @param {number} year
 */
export function payThenAndNow(euCompare, sectorSalary, year) {
  const latest = nationalQuarter(sectorSalary);
  if (!positive(latest.value) || !isAfter(latest.refPeriod, year)) return null;
  const now = {
    eur: latest.value,
    period: latest.refPeriod,
    preliminary: latest.isPreliminary,
    sourceUrl: sectorSalary.source_url ?? null,
    sourceUrlBg: sectorSalary.source_url_bg ?? null,
  };
  const quarter = `${year}-${latest.refPeriod.slice(5)}`;
  const cell = nationalRow(sectorSalary)?.series_by_period?.[quarter];
  if (positive(cell)) {
    const preliminary = payIsPreliminary(sectorSalary, quarter);
    return { then: { ...now, eur: cell, period: quarter, preliminary }, now };
  }
  const span = (euCompare?.pay_history?.spans ?? []).find((s) => positive(s?.by_year?.[year]));
  if (!span) return null;
  const then = {
    eur: span.by_year[year] / 12,
    period: String(year),
    preliminary: false,
    eurostat: true,
    // The extract: the table itself opens on another kind of pay.
    sourceUrl: span.api_url ?? span.source_url ?? null,
    sourceUrlBg: null,
  };
  return { then, now };
}

/**
 * The years each of the three pay series answers for, for the method's line on
 * them: Eurostat's first to `full`, their second `from`..`to`, НСИ's from `nsi`.
 */
export function payYears(euCompare, sectorSalary) {
  const [first, second] = (euCompare?.pay_history?.spans ?? []).map(({ by_year }) =>
    Object.keys(by_year ?? {}).sort()
  );
  const nsi = Object.keys(nationalRow(sectorSalary)?.series_by_period ?? {}).sort()[0];
  if (!first?.length || !second?.length || !nsi) return null;
  const starts = Number(nsi.slice(0, 4));
  return {
    full: Number(first.at(-1)),
    from: Number(second[0]),
    to: Math.min(Number(second.at(-1)), starts - 1),
    nsi: starts,
  };
}

/**
 * The cities имот.bg have a price for in that year, by name in the reader's
 * alphabet, София first: it is where the archive goes back to 2000. A city with
 * too few years for the payload to call a trend is not one to compare across,
 * nor is one whose page was last read in that same year (`isAfter`).
 *
 * @param {object|null} cityPrice  data.cityPrice
 * @param {number} year
 * @param {"bg"|"en"} lang
 */
export function oldMoneyCities(cityPrice, year, lang) {
  const name = (c) => (lang === "bg" ? c.bgName : c.enName);
  return (Array.isArray(cityPrice?.cities) ? cityPrice.cities : [])
    .filter((c) => c?.trend_publishable === true && positive(c.eur_per_m2_median))
    .filter((c) => isAfter(isoDay(c.snapshot_date) ?? cityPrice.as_of, year))
    .flatMap((c) => {
      const then = (c.historical ?? []).find((h) => h?.year === year)?.eur_per_m2_median;
      if (!positive(then)) return [];
      return {
        code: c.code,
        bgName: c.bg_name,
        enName: c.en_name,
        then,
        now: c.eur_per_m2_median,
        pageDate: c.snapshot_date ?? null,
        sourceUrl: c.source_url ?? null,
      };
    })
    .sort(
      (a, b) =>
        (b.code === SOFIA_CITY_CODE) - (a.code === SOFIA_CITY_CODE) ||
        name(a).localeCompare(name(b), lang)
    );
}

/** The two everyday rows, in the order the page draws them. */
const EVERYDAY = Object.freeze([
  { key: "bread", cpCode: "CP0111" },
  { key: "fuel", cpCode: "CP0722" },
]);

/**
 * What people remember of a year, beside now: pay, a square metre, bread and
 * fuel, and how much of the second one month of the first bought.
 *
 * **A row whose year nobody published is absent, never filled in** from the
 * year beside it. Bread and fuel are an index, so what is known is what one
 * euro of them then costs now and never what a loaf cost.
 *
 * @param {object} payloads  the page's data
 * @param {number|null} year
 * @param {string} city      the reader's, or "" for none
 * @param {"bg"|"en"} [lang]  what the list of cities is sorted in
 */
export function rememberedFor(payloads, year, city, lang = "bg") {
  if (!oldMoneyYears(payloads.hicpHeadline).includes(year)) {
    return { pay: null, home: null, cities: [], everyday: [], metres: null };
  }
  const pay = payThenAndNow(payloads.euCompare, payloads.sectorSalary, year);
  const cities = oldMoneyCities(payloads.cityPrice, year, lang);
  const home = cities.find((c) => c.code === city) ?? cities[0] ?? null;
  const rows = payloads.hicpHeadline.everyday ?? [];
  const everyday = EVERYDAY.flatMap(({ key, cpCode }) => {
    const row = rows.find((r) => r?.cp_code === cpCode);
    if (!positive(row?.index_by_year?.[year]) || !positive(row?.latest_index?.value)) return [];
    const now = worthNow(1, rateFor(row, year));
    return { key, now, month: row.latest_index.time, apiUrl: row.api_url_index ?? null };
  });
  const metres =
    pay && home
      ? { then: metresOfPay(pay.then.eur, home.then), now: metresOfPay(pay.now.eur, home.now) }
      : null;
  return { pay, home, cities, everyday, metres };
}

/** An amount as this page prints one: cents only where a whole euro hides them. */
export const moneyDigits = (x) => (Math.abs(x) < 20 ? 2 : 0);

/** How far prices moved, as the share a reader says: 5,9% on a short span, 108% on a long. */
export const priceDigits = (pct) => (Math.abs(pct) < 20 ? 1 : 0);

/** The page's own address on a year, as `yearOf` reads it back. */
export const yearLink = (year, lang) =>
  `${SHARE_ORIGIN}${lang === "en" ? "/en" : ""}/inflacia/#${yearText(year)}`;

/** The year an address's fragment names, or null when it is not one we hold. */
export function yearOf(fragment, years) {
  const found = /^#(\d{4})$/.exec(String(fragment ?? ""));
  return found && years.includes(Number(found[1])) ? Number(found[1]) : null;
}

/**
 * What the picture a reader sends may carry, as a closed set.
 *
 * **No parameter takes the reader's sum**, so none can reach it (P2): the
 * figure is the country's, for a round 100 € of the year they looked at.
 *
 * @param {object|null} headline
 * @param {number|null} year
 */
export function oldMoneyShare(headline, year) {
  const answer = oldMoney(headline, ROUND_SUM, year);
  if (!answer) return null;
  return {
    year,
    month: answer.month,
    sum: ROUND_SUM,
    now: answer.now,
    pct: answer.pct,
    path: oldMoneyPath(headline),
  };
}

/**
 * The line that goes with it: the round sum, the pay in square metres where
 * both ends are published, and the address that opens on the same year.
 *
 * @param {{share: object, remembered: object, lang: "bg"|"en"}} args
 */
export function oldMoneyMessage({ share, remembered, lang }) {
  const lines = [
    t(COPY.omSay, lang, {
      sum: share.sum,
      y: yearText(share.year),
      now: number(share.now, 0, lang),
      m: periodLong(share.month, lang),
    }),
  ];
  const metres = metresLine({ remembered, year: share.year, lang });
  if (metres) lines.push(metres);
  return `${lines.join(" ")} ${yearLink(share.year, lang)}`;
}

/** «През 2005 г. с една средна заплата се купуваше …», or "" with an end missing. */
export function metresLine({ remembered, year, lang }) {
  const { metres, home } = remembered;
  if (!positive(metres?.then) || !positive(metres?.now)) return "";
  return t(COPY.omMetres, lang, {
    y: yearText(year),
    then: number(metres.then, 2, lang),
    now: number(metres.now, 2, lang),
    where: cityIn(home)[lang],
  });
}
