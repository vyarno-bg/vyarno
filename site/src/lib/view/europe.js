/**
 * Bulgaria among the 27: where each of six published figures puts the country.
 *
 * **Every value is Eurostat's cell and every rank is ours.** The payload is six
 * cross-sections read as published (`eu_compare.json`); what this module adds
 * is the order, done on the figures as the page prints them
 * (`mirror.js#rankDescending`), and one ratio, Bulgaria's take-home pay over
 * the EU's. A member with no figure at the block's period is named, never
 * ranked, and `of` counts the members that were.
 *
 * The EU figure is Eurostat's own EU27_2020 aggregate, drawn beside the
 * ranking and never inside it: it is not a member, and a mean of the members'
 * figures would be a different number, each country counting once rather than
 * by its weight.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_europe.mjs`.
 */
import { rankDescending } from "../mirror.js";
import { euro, integer, percentShare, periodLong } from "../format.js";
import { rankedWithAverages } from "./market.js";
import { payrollInForce } from "./payroll.js";

export const EU_AGGREGATE = "EU27_2020";

/**
 * The six, in the order the page draws them: prices and pay first, the pair
 * the page opens on, then the minimum wage, the two monthly rates, and the
 * economy's output per head. `anchor` is the section's id, which other pages
 * link to; `decimals` is the precision the figure is printed and ranked at.
 */
export const EU_FIGURES = Object.freeze(
  [
    { key: "price_level", anchor: "prices", decimals: 1 },
    { key: "net_earnings", anchor: "pay", decimals: 0 },
    { key: "minimum_wage", anchor: "min-wage", decimals: 0 },
    { key: "inflation", anchor: "inflation", decimals: 1 },
    { key: "unemployment", anchor: "unemployment", decimals: 1 },
    { key: "gdp_per_head", anchor: "gdp", decimals: 0 },
  ].map(Object.freeze)
);

const figure = (key) => EU_FIGURES.find((f) => f.key === key) ?? null;

/**
 * A figure of one block written the way the page writes it, unit included.
 *
 * The two indices are EU = 100, so a value IS a percentage of the EU's and is
 * written as one: «63,2%» reads where «63,2 (ЕС = 100)» has to be explained.
 * The minimum wage's second column is in purchasing power standards, which
 * Eurostat abbreviate СПС in Bulgarian and PPS in English.
 *
 * @param {string} key
 * @param {number|null|undefined} value
 * @param {"bg"|"en"} lang
 * @param {"eur"|"pps"} [unit]
 */
export function euFigureText(key, value, lang, unit = "eur") {
  const f = figure(key);
  if (!f || !Number.isFinite(value)) return "—";
  if (unit === "pps") return `${integer(value, lang)}\u00a0${lang === "bg" ? "СПС" : "PPS"}`;
  if (key === "net_earnings" || key === "minimum_wage") return euro(value, lang, f.decimals);
  return percentShare(value, f.decimals, lang);
}

/**
 * The period a block is for, the way a sentence says it: «2025 г.», «ноември
 * 2026 г.», and for the minimum wage the day its half-year's rate is in force,
 * «1 юли 2026 г.», because that is what Eurostat's S2 means.
 *
 * @param {string|null|undefined} period
 * @param {"bg"|"en"} lang
 */
export function euPeriodText(period, lang) {
  const text = String(period ?? "");
  if (/^\d{4}$/.test(text)) return lang === "bg" ? `${text} г.` : text;
  const day = halfYearDay(text);
  if (day) {
    return new Date(`${day}T00:00:00Z`).toLocaleDateString(lang === "bg" ? "bg-BG" : "en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }
  return periodLong(text, lang);
}

/**
 * The day a half-year's minimum wage is in force, which is what Eurostat's
 * S1 and S2 stand for: 1 January and 1 July (`earn_minw_esms` §5).
 *
 * @param {string|null|undefined} period  "2026-S2"
 * @returns {string|null} ISO day
 */
export function halfYearDay(period) {
  const m = /^(\d{4})-S([12])$/.exec(String(period ?? ""));
  return m ? `${m[1]}-${m[2] === "1" ? "01" : "07"}-01` : null;
}

/**
 * One figure's ranking of the members, highest first.
 *
 * `unit` is "pps" only for the minimum wage, the one block carrying a second
 * column; there is no EU figure in either. `ties` names the members sharing
 * Bulgaria's place, so a sentence can say so rather than leave a reader to
 * find two equal bars. `table` is the ranking with the EU placed where its
 * figure falls and unranked (`view/market.js#rankedWithAverages`), and `scale`
 * spans every bar, the EU's mark and zero.
 *
 * @param {object|null} euCompare
 * @param {string} key  one of `EU_FIGURES`
 * @param {"eur"|"pps"} [unit]
 */
export function euRanking(euCompare, key, unit = "eur") {
  const spec = figure(key);
  const block = euCompare?.[key] ?? null;
  if (!spec || !block) return null;
  const pps = unit === "pps" && Boolean(block.values_pps);
  const values = (pps ? block.values_pps : block.values) ?? {};
  const flags = (pps ? block.status_pps : block.status) ?? {};
  const rows = rankDescending(values, spec.decimals).map(({ key: geo, value, rank }) => ({
    geo,
    value,
    rank,
    flag: flags[geo] ?? null,
  }));
  const bg = rows.find((r) => r.geo === "BG") ?? null;
  if (!bg) return null;
  const eu =
    !pps && Number.isFinite(block.eu)
      ? { geo: EU_AGGREGATE, value: block.eu, flag: block.eu_status ?? null }
      : null;
  const table = rankedWithAverages({ rows, eu });
  return {
    key,
    anchor: spec.anchor,
    decimals: spec.decimals,
    unit: pps ? "pps" : "eur",
    period: block.ref_period ?? null,
    frequency: block.frequency ?? null,
    dataset: block.dataset ?? null,
    sourceUrl: block.source_url ?? null,
    apiUrl: block.api_url ?? null,
    rows,
    of: rows.length,
    bg,
    bgIndex: rows.indexOf(bg),
    eu,
    ties: rows.filter((r) => r.rank === bg.rank && r !== bg).map((r) => r.geo),
    missing: [...(block.missing ?? [])],
    excused: Object.keys(block.not_applicable ?? {}).sort(),
    table: table.rows,
    scale: table.scale,
  };
}

/**
 * What the page opens on: prices and take-home pay as shares of the EU's,
 * each with its own period, and a tile per figure.
 *
 * **The pay share is ours**: Bulgaria's published net earnings over the EU's,
 * two cells of one cube at one period. The price level needs no arithmetic,
 * being an index on EU = 100. Each half keeps its own period, because the two
 * cubes are released on different calendars and a sentence quoting one year
 * for both would be quoting a year one of them is not for.
 *
 * @param {object|null} euCompare
 */
export function europeFirstScreen(euCompare) {
  const level = euCompare?.price_level;
  const pay = euCompare?.net_earnings;
  const prices = Number.isFinite(level?.values?.BG)
    ? { value: level.values.BG, period: level.ref_period, apiUrl: level.api_url ?? null }
    : null;
  const payShare =
    Number.isFinite(pay?.values?.BG) && pay?.eu > 0
      ? {
          value: (100 * pay.values.BG) / pay.eu,
          bg: pay.values.BG,
          eu: pay.eu,
          period: pay.ref_period,
          apiUrl: pay.api_url ?? null,
        }
      : null;
  const tiles = EU_FIGURES.map(({ key }) => euRanking(euCompare, key)).filter(Boolean);
  return {
    prices,
    pay: payShare,
    samePeriod: Boolean(prices && payShare && prices.period === payShare.period),
    tiles,
  };
}

/**
 * Eurostat's minimum wage for Bulgaria beside the one the law sets on the same
 * day, which `/salary/` and `/how/` print.
 *
 * Eurostat give every member's minimum wage in whole euro, so Bulgaria's
 * €620.20 reaches the ranking as €620: `agrees` is the two within a euro. A day
 * before the payroll table's own year is one it does not describe, and is
 * compared with nothing.
 *
 * @param {object|null} euCompare
 * @param {object|null} payroll
 * @returns {{eurostat: number, law: number, day: string, agrees: boolean}|null}
 */
export function minimumWageAgainstLaw(euCompare, payroll) {
  const block = euCompare?.minimum_wage;
  const day = halfYearDay(block?.ref_period);
  const eurostat = block?.values?.BG;
  if (!day || !Number.isFinite(eurostat) || !(day >= `${payroll?.effective_year}-01-01`)) {
    return null;
  }
  const law = payrollInForce(payroll, day)?.min_wage_gross_eur;
  if (!Number.isFinite(law)) return null;
  return { eurostat, law, day, agrees: Math.abs(law - eurostat) < 1 };
}

/**
 * Everything `/evropa/` draws, from the page's `loadAll()` result.
 *
 * `units` carries the minimum wage's switch, euro or purchasing power, which is
 * the one choice a reader makes on the page; every other ranking is in its
 * block's only unit.
 *
 * @param {Record<string, object|null>} data  `loadAll("europe")`
 * @param {Record<string, "eur"|"pps">} [units]
 */
export function europeView(data, units = {}) {
  const euCompare = data.euCompare ?? null;
  return {
    first: europeFirstScreen(euCompare),
    rankings: Object.fromEntries(
      EU_FIGURES.map(({ key }) => [key, euRanking(euCompare, key, units[key])])
    ),
    minimumWage: minimumWageAgainstLaw(euCompare, data.payroll ?? null),
    asOf: euCompare?.as_of ?? null,
  };
}
