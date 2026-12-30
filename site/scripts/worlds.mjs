/**
 * The published payloads as they could be on another day.
 *
 * Each world moves figures and dates and never the shape, so whatever breaks in
 * one is a page's fault and not the world's. `verify_worlds.mjs` renders the
 * site from them all.
 */
import { atItsNewest } from "../src/lib/view/lending.js";

const PERIOD = /^(?:19|20)\d\d(?:-(?:Q[1-4]|\d\d|S[12]))?$/;
/** Figures that are changes already: a world gives them its sign. */
const RATE = /annual_rate|yoy|headline_rate|since_baseline|^inflation$/;
/** What says which row it is, or what it stands under, and not how much. */
const NAMES = /name|label|code|geo|nuts|url|_role|dataset|level|pair|groups|ref_period/;

const num = (x) => typeof x === "number" && Number.isFinite(x);
const isObject = (x) => Boolean(x) && typeof x === "object" && !Array.isArray(x);
const entries = (o, fn) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fn(k, v)]));

const isSeries = (o) =>
  isObject(o) && Object.keys(o).length > 2 && Object.keys(o).every((k) => PERIOD.test(k));
const isCountries = (o) => isObject(o) && "BG" in o && Object.keys(o).length > 4;
/** Rows with a year or a period of their own are a series written as a list. */
const datedBy = (list) =>
  ["year", "period"].find((k) => list.length > 2 && list.every((row) => isObject(row) && k in row));

/** Every column of a series through `turn`, which gets its values oldest first. */
function columns(rows, turn) {
  const names = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const out = rows.map((row) => ({ ...row }));
  for (const name of names) {
    const has = out.filter((row) => num(row[name]));
    if (!has.length) continue;
    const turned = turn(
      has.map((row) => row[name]),
      name
    );
    has.forEach((row, i) => (row[name] = turned[i]));
  }
  return out;
}

/**
 * Walks a payload, handing each series to `series`, each published change to
 * `rate`, each table of countries to `countries` and each list of places or
 * goods to `rows`.
 */
function reshape(payload, { series, rate, countries = (o) => o, rows = (o) => o }) {
  const walk = (o, key, moving) => {
    const signed = moving || RATE.test(key);
    if (num(o)) return signed ? rate(o) : o;
    if (Array.isArray(o)) {
      const by = datedBy(o);
      if (!by) return rows(o.map((v) => walk(v, key, signed)));
      const order = [...o].sort((a, b) => (String(a[by]) < String(b[by]) ? -1 : 1));
      const turned = columns(
        order.map(({ [by]: _, ...row }) => row),
        (v, name) => (signed || RATE.test(name) ? v.map(rate) : series(v))
      );
      return o.map((row) => ({ [by]: row[by], ...turned[order.indexOf(row)] }));
    }
    if (!isObject(o)) return o;
    if (isSeries(o)) {
      const at = Object.keys(o).sort();
      const flat = at.every((k) => num(o[k]) || o[k] === null);
      const turned = columns(
        at.map((k) => (flat ? { v: o[k] } : isObject(o[k]) ? o[k] : {})),
        (v) => (signed ? v.map(rate) : series(v))
      );
      return Object.fromEntries(
        at.map((k, i) => [k, flat ? turned[i].v : isObject(o[k]) ? turned[i] : o[k]])
      );
    }
    const walked = entries(o, (k, v) => walk(v, k, signed));
    return isCountries(o) ? countries(walked) : standing(walked, o);
  };
  return entries(payload, (key, v) => walk(v, key, false));
}

/** The one figure published beside a series is that series' newest. */
function standing(out, was) {
  const key = Object.keys(out).find(
    (k) => /^(?:series_by_period|index_by_year)$/.test(k) && isSeries(out[k])
  );
  const last = key && Object.values(out[key]).at(-1);
  if (num(last)) {
    for (const k of ["value_pct", "value_eur"]) if (num(out[k])) out[k] = last;
    if (out.latest_index) out.latest_index = { ...out.latest_index, value: last };
  }
  if (isObject(last) && isObject(out.latest)) out.latest = { ...out.latest, ...last };
  if (isObject(last) && isObject(out.value_pct)) out.value_pct = { ...out.value_pct, ...last };
  const past = Array.isArray(out.historical) ? out.historical : [];
  if (past.length && num(was.eur_per_m2_median)) {
    const { year: _, ...newest } = past.reduce((a, b) => (a.year > b.year ? a : b));
    for (const k of Object.keys(newest)) if (num(out[k])) out[k] = newest[k];
  }
  return out;
}

/** Bulgaria first of a table, or last, at every period it is given for. */
function placed(table, dir) {
  const beyond = (all) => {
    const [low, high] = [Math.min(...all), Math.max(...all)];
    const step = 0.1 * (high - low || Math.abs(high) || 1);
    return Number((dir > 0 ? high + step : low - step).toFixed(2));
  };
  const others = Object.entries(table)
    .filter(([geo]) => geo !== "BG")
    .map(([, v]) => v);
  if (num(table.BG)) return { ...table, BG: beyond(others.filter(num)) };
  if (!isSeries(table.BG) || !Object.values(table.BG).some(num)) return table;
  const at = (k) => others.map((v) => v?.[k]).filter(num);
  return {
    ...table,
    BG: entries(table.BG, (k, v) => (num(v) && at(k).length ? beyond(at(k)) : v)),
  };
}

/** A list of cities, sectors or goods with the first of it last: names stay, figures change hands. */
function reversed(list) {
  const measure = ["annual_rate_pct", "eur_per_m2_median", "value_eur", "value_pct"].find((k) =>
    list.every((row) => isObject(row) && num(row[k]))
  );
  const named = list.filter((row) => measure && !/^(?:Total|All items)$/.test(row.en_name));
  if (named.length < 4) return list;
  const order = [...named].sort((a, b) => a[measure] - b[measure]);
  return list.map((row) => {
    if (!named.includes(row)) return row;
    const from = order[order.length - 1 - order.indexOf(row)];
    return entries(row, (k, v) => (NAMES.test(k) || /weight/.test(k) ? v : from[k]));
  });
}

/**
 * Everything goes one way: `dir` 1 is up, with Bulgaria first in the EU, and -1
 * is down, with it last and every list of cities or goods the other way round.
 */
export const oneWay = (payloads, dir) =>
  reshape(payloads, {
    series: (v) => [...v].sort((a, b) => dir * (a - b)),
    rate: (v) => dir * Math.max(Math.abs(v), 0.4),
    countries: (o) => placed(o, dir),
    rows: dir > 0 ? (o) => o : reversed,
  });

/** Nothing has moved: a series is its newest figure throughout, and every change is nought. */
export const still = (payloads) =>
  reshape(payloads, { series: (v) => v.map(() => v.at(-1)), rate: () => 0 });

/** `YYYY` anywhere in a text a year on, but in an address. */
const yearOn = (s) =>
  /^https?:/.test(s) ? s : s.replace(/(?<!\d)(?:19|20)\d\d(?!\d)/g, (y) => String(Number(y) + 1));

/**
 * The same figures a year on: every date in them, and the laws', has moved by
 * one. A wage of 2026 € is no year, and goes where nobody takes it for one.
 */
export function aYearOn(o, key = "") {
  if (typeof o === "string") return /code$/.test(key) ? o : yearOn(o);
  if (num(o)) return o > 1900 && o < 2100 ? o + (/year(?!s)/.test(key) ? 1 : 200) : o;
  if (Array.isArray(o)) return o.map((v) => aYearOn(v, key));
  if (!isObject(o)) return o;
  return Object.fromEntries(
    Object.entries(o).map(([k, v]) => [PERIOD.test(k) ? yearOn(k) : k, aYearOn(v, k)])
  );
}

const FIRST_AT_BNB = Object.freeze({ mortgage: "new_business", credit: "consumer" });

const monthAfter = (period) => {
  const [year, month] = period.split("-").map(Number);
  return new Date(Date.UTC(year, month)).toISOString().slice(0, 7);
};
/** Every month a block anywhere in `o` is dated by, the newest last. */
const monthsOf = (o) =>
  Object.entries(Object(o))
    .flatMap(([key, v]) =>
      typeof v === "string" ? (/ref_period$/.test(key) ? [v] : []) : monthsOf(v)
    )
    .filter((v) => /^\d{4}-\d\d$/.test(v))
    .sort();

/** БНБ's months of a rate, from the one after `block`'s own through `ref_period`. */
function bnbMonths(block, ref_period) {
  const value_pct = Math.round((block.value_pct + 0.12) * 100) / 100;
  const series_by_period = {};
  for (let m = monthAfter(block.ref_period); m <= ref_period; m = monthAfter(m)) {
    series_by_period[m] = value_pct;
  }
  return {
    source: "bnb",
    dataset: "first.xlsx",
    source_url: "https://www.bnb.bg/first.xlsx",
    ref_period,
    value_pct,
    series_by_period,
  };
}

/**
 * The days БНБ have a new loan's rate and the ЕЦБ do not, which are in every
 * month. БНБ's newest month here is past every month the ЕЦБ have of anything
 * in the two files: BSI reach a month before MIR do, and a month the ЕЦБ have
 * a balance for says nothing of whose a rate is.
 */
export function firstAtBnb(payloads) {
  const out = { ...payloads };
  const ref_period = monthAfter(
    monthsOf(Object.keys(FIRST_AT_BNB).map((key) => payloads[key])).at(-1)
  );
  for (const [key, at] of Object.entries(FIRST_AT_BNB)) {
    const { early: _, ...block } = payloads[key][at];
    const early = bnbMonths(block, ref_period);
    // A file БНБ are first in already has their months on it, and gets one more.
    const first = block.before
      ? {
          ...block,
          ref_period,
          value_pct: early.value_pct,
          series_by_period: { ...block.series_by_period, ...early.series_by_period },
        }
      : atItsNewest(key, { ...payloads[key], [at]: { ...block, early } })[at];
    out[key] = { ...payloads[key], [at]: first };
  }
  return out;
}

/**
 * A file as `publish.py` wrote it, with its loan rate in the state it is not in
 * today: БНБ's months taken off, or their next one put on (`rehearse.mjs`).
 */
export function otherRates(key, payload) {
  const at = FIRST_AT_BNB[key];
  const block = payload?.[at];
  if (!block) return payload;
  const early = block.early ? null : bnbMonths(block, monthAfter(block.ref_period));
  return { ...payload, [at]: { ...block, early } };
}

/** The same day with one file that did not arrive. */
export const without = (payloads, key) => ({ ...payloads, [key]: null });
