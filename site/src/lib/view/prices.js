/**
 * Which published field feeds which figure on `/ceni/`, the price list.
 *
 * Every row is one ECOICOP code Bulgaria's basket weights, read off
 * `hicp_items.json`, and the three changes beside it are the calculator's own
 * windows: since the euro and since a December are `mirror.js#rateFor` over
 * the row's own index, twelve months is Eurostat's published rate. What can go
 * wrong here is a hole filled in (a series that starts in 2024 shown "since
 * 2020"), a duplicate row read as a second fact, and a ranking led by an item
 * so small that a handful of prices moves it.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_prices.mjs`.
 */

import { COPY, t } from "../content.js";
import { euro, monthShort, number, percentSigned } from "../format.js";
import { rateFor } from "../mirror.js";
import { EURO_BASE_YEAR, euroWindow, isAYear, verifyUrl } from "./basket.js";
import { forPeriod } from "./calendar.js";
import { both } from "./card.js";
import { statusLettersUsed } from "./flags.js";

/**
 * Below a tenth of a percent of the basket an item is ranked apart: it moves
 * the all-items index by under a thousandth of its own change, so leading the
 * list with it would make the headline a price that barely touches a budget.
 */
export const MOVER_MIN_WEIGHT_PCT = 0.1;

/**
 * The three windows, in the order the page offers them, and it opens on the
 * first. Twelve months, because it sets a month against the same month: a
 * window from December to any other names plane tickets and citrus for the
 * season they are sold in.
 */
export const WINDOWS = Object.freeze(["y1", "euro", "long"]);

/** The ranked sorts read the list in these three parts, in this order. */
export const SECTIONS = Object.freeze(["movers", "small", "groups"]);

/**
 * Children that cover less of their parent's weight than this, in percent
 * points, leave the rest of the parent unpublished: olive oil is 0.11 of
 * vegetable oils' 0.351. A complete family closes to within its rounding,
 * (n+1) × 0.0005, so this sits well clear of both.
 */
const PARTIAL_GAP_PCT = 0.01;

/**
 * The things a household buys or pays for again and again, which is what the
 * page opens on. **A choice of ours, fixed here and blind to the figures**: led
 * by whatever moved most, the page would show gas and plane tickets, and a
 * reader looking for bread would learn that prices are not about them. One row
 * a thing, the finest Eurostat publish and none under `MOVER_MIN_WEIGHT_PCT`,
 * in their order. The page says the choice is ours.
 */
export const EVERYDAY_ITEMS = Object.freeze([
  "CP011131", // bread
  "CP011222", // pork
  "CP011224", // chicken
  "CP01141", // milk
  "CP01145", // cheese
  "CP01146", // yoghurt
  "CP01148", // eggs
  "CP01151", // cooking oil
  "CP01172", // tomatoes, cucumbers, peppers
  "CP011751", // potatoes
  "CP01220", // coffee
  "CP04110", // rent
  "CP04411", // water
  "CP04510", // electricity
  "CP06111", // medicines
  "CP07221", // diesel
  "CP07222", // petrol
  "CP07321", // the bus
  "CP08320", // the mobile phone
]);

/** The menu's first entry, in the place of a division's code. */
export const EVERYDAY = "everyday";

/**
 * Words a reader types that no official name contains, each pointing at the
 * row that answers it. Search vocabulary only, never shown; a code here that
 * the payload stops carrying fails `verify_view_prices.mjs`.
 */
export const EVERYDAY_WORDS = Object.freeze({
  CP07221: ["нафта"],
  CP07223: ["автогаз", "пропан", "метан"],
  CP04522: ["пропан", "бутан", "газова бутилка"],
  CP04510: ["ток", "power"],
  CP04550: ["парно", "топлофикация", "district heating"],
  CP04542: ["дърва", "firewood"],
  CP04420: ["смет", "боклук", "garbage", "rubbish"],
  CP04441: ["вход", "входна такса"],
  CP0733: ["самолет", "самолетни билети", "plane", "flights"],
  CP07312: ["метро", "metro", "subway"],
  CP0711: ["кола", "коли", "car"],
  CP06111: ["аптека", "pharmacy"],
  CP06229: ["зъболекар", "стоматолог", "dentist"],
  CP06310: ["болница", "hospital"],
  CP10400: ["университет", "семестриална такса", "university", "tuition"],
  CP121: ["застраховка", "гражданска"],
  CP12220: ["банка", "банкови такси", "bank fees"],
  CP07411: ["поща", "post office"],
  CP01151: ["олио", "слънчогледово олио", "sunflower oil"],
  CP011224: ["пиле", "пилешко", "chicken"],
  CP011222: ["свинско", "pork"],
  CP011221: ["говеждо", "beef"],
  CP01125: ["колбаси", "салам", "луканка", "sausages", "ham"],
  CP02110: ["ракия", "водка", "уиски"],
  CP0212: ["вино"],
  CP01163: ["ябълки", "круши", "праскови", "череши", "apples"],
  CP01162: ["портокали", "лимони", "мандарини", "oranges", "lemons"],
  CP01161: ["банани", "bananas"],
  CP01172: ["домати", "краставици", "чушки", "tomatoes", "cucumbers", "peppers"],
  CP01176: ["боб", "леща", "beans", "lentils"],
});

/** `CP07221` → `07.2.2.1`, the way the regulation prints the code; search only. */
export function dottedCode(code) {
  const digits = String(code ?? "").replace(/^CP/, "");
  if (!/^\d{2,}$/.test(digits)) return "";
  return [digits.slice(0, 2), ...digits.slice(2)].join(".");
}

/** The fragment a row answers to: `#cp07221`. */
export function rowId(code) {
  return String(code ?? "").toLowerCase();
}

/**
 * Everything `/ceni/` prints, off the one payload that feeds it.
 *
 * @param {{hicpItems?: object|null}} data  the `loadAll("prices")` result
 * @param {Record<string, {bg: string, en: string}>} [names]  the page's own
 *   names by code (`price-names.js`); a row without one keeps the official
 */
export function priceList(data = {}, names = {}) {
  const payload = data.hicpItems ?? null;
  return {
    windows: priceWindows(payload),
    rows: priceRows(payload, names),
    splits: basketSplits(payload, names),
    law: lawUrl(payload?.names?.eli),
    refPeriod: payload?.ref_period ?? null,
    weightYear: payload?.classification?.weights_ref_year ?? null,
    // What the head of the list as a file names (`lib/reuse.js#csvText`).
    datasets: String(payload?.dataset ?? "").replaceAll("+", " ") || null,
    read: payload?.as_of ?? null,
    source: payload?.source_url ?? null,
  };
}

/** The regulation's ELI, over https: the identifier is http, the page is not. */
function lawUrl(eli) {
  return /^https?:\/\/data\.europa\.eu\/eli\//.test(String(eli ?? ""))
    ? String(eli).replace(/^http:/, "https:")
    : null;
}

/**
 * The months each window is read between, or null where the payload cannot
 * answer it. `euro` is `view/basket.js#euroWindow` over every row, so the list
 * and the calculator name the same two months; `long` is the earliest December
 * the all-items row carries, because that is how far the payload reaches.
 *
 * In the release that is itself a year past that December, twelve months and
 * since the euro are the same two months, and one figure listed twice reads as
 * two: the twelve months stay, being Eurostat's own.
 *
 * @param {object|null} payload  `hicp_items.json`
 * @returns {{euro:{from:string,to:string}|null, y1:{from:string,to:string}|null, long:{year:number,from:string,to:string}|null}}
 */
export function priceWindows(payload) {
  const to = String(payload?.ref_period ?? "");
  if (!/^\d{4}-\d{2}$/.test(to)) return { euro: null, y1: null, long: null };
  const rows = [payload.total, ...(payload.aggregates ?? []), ...(payload.items ?? [])];
  const years = Object.keys(payload?.total?.index_by_year ?? {})
    .map(Number)
    .sort((a, b) => a - b);
  const first = years[0];
  const y1 = { from: `${Number(to.slice(0, 4)) - 1}${to.slice(4)}`, to };
  const euro = euroWindow(rows);
  return {
    euro: euro && !isAYear(euro) ? euro : null,
    y1,
    long: first < EURO_BASE_YEAR ? { year: first, from: `${first}-12`, to } : null,
  };
}

/**
 * One row's change over one window, or null where its series does not reach.
 * Nothing is filled: a series that starts in December 2024 has no change since
 * 2020, and the row says when it starts instead.
 */
function changeIn(row, kind, windows) {
  if (kind === "y1") return Number.isFinite(row?.annual_rate_pct) ? row.annual_rate_pct : null;
  const span = windows[kind];
  if (!span) return null;
  const year = kind === "euro" ? EURO_BASE_YEAR : span.year;
  const base = row?.index_by_year?.[String(year)];
  if (!(base > 0) || row?.latest_index?.time !== span.to) return null;
  return rateFor(row, year);
}

/** The changes a row carries in every window. */
function changes(row, windows) {
  return Object.fromEntries(WINDOWS.map((w) => [w, changeIn(row, w, windows)]));
}

/**
 * What the page calls a row, and the name it is published under. `ours` marks
 * the rows whose published Bulgarian name is already a translation of ours.
 */
function namesOf(row, names) {
  const official = { bg: row.bg_name, en: row.en_name };
  return { name: names[row.cp_code] ?? official, official, ours: Boolean(row.names_ours) };
}

/** Eurostat's flag letters on the readings this row's figures are read from. */
function flagsOf(row, windows) {
  const shown = new Set([windows.euro?.from, windows.long?.from, windows.y1?.to].filter(Boolean));
  const status = Object.fromEntries(
    Object.entries(row?.status_by_period ?? {}).filter(([period]) => shown.has(period))
  );
  return statusLettersUsed([status, { rate: row?.annual_rate_status ?? "" }]);
}

/** Two rows are one bucket when every figure they publish is the same. */
function sameReadings(a, b) {
  return (
    a.weight_pct === b.weight_pct &&
    (a.annual_rate_pct ?? null) === (b.annual_rate_pct ?? null) &&
    a.latest_index?.time === b.latest_index?.time &&
    a.latest_index?.value === b.latest_index?.value &&
    JSON.stringify(a.index_by_year ?? {}) === JSON.stringify(b.index_by_year ?? {}) &&
    JSON.stringify(a.status_by_period ?? {}) === JSON.stringify(b.status_by_period ?? {})
  );
}

/**
 * Every item as one table row, in Eurostat's order.
 *
 * **A parent with one child that publishes the same readings is shown once**,
 * as the child, carrying the parent's code too: «Кафе» at 01.2.2 and at
 * 01.2.2.0 is one bucket, and two rows of it would read as two facts. Where
 * the two histories differ both rows stay, because then they are two series.
 *
 * Each row says which part of the ranked list it belongs to: `movers` is the
 * finest items at or above `MOVER_MIN_WEIGHT_PCT`, `small` the finest below it,
 * `groups` everything that sums other rows. A parent whose children cover only
 * part of it (vegetable oils over olive oil) counts as finest, since the rest of
 * it is published nowhere else.
 *
 * @param {object|null} payload  `hicp_items.json`
 * @param {Record<string, {bg: string, en: string}>} [names]  see `priceList`
 * @returns {Array<object>}
 */
export function priceRows(payload, names = {}) {
  const items = payload?.items ?? [];
  if (!items.length) return [];
  const windows = priceWindows(payload);
  const byCode = new Map(items.map((it) => [it.cp_code, it]));
  const kids = new Map();
  for (const it of items) {
    if (!kids.has(it.parent_cp_code)) kids.set(it.parent_cp_code, []);
    kids.get(it.parent_cp_code).push(it);
  }

  // A folded parent hands its codes and names to the child that replaces it.
  const foldedInto = new Map();
  for (const it of items) {
    const children = kids.get(it.cp_code) ?? [];
    if (children.length === 1 && sameReadings(it, children[0])) {
      foldedInto.set(it.cp_code, children[0].cp_code);
    }
  }
  const keeper = (code) => {
    let at = code;
    while (foldedInto.has(at)) at = foldedInto.get(at);
    return at;
  };
  const absorbed = new Map();
  for (const code of foldedInto.keys()) {
    const into = keeper(code);
    if (!absorbed.has(into)) absorbed.set(into, []);
    absorbed.get(into).push(byCode.get(code));
  }

  const keptParent = (it) => {
    let up = it.parent_cp_code;
    while (foldedInto.has(up)) up = byCode.get(up)?.parent_cp_code;
    return byCode.has(up) ? up : null;
  };

  const kept = items.filter((it) => !foldedInto.has(it.cp_code));
  const keptKids = new Map();
  for (const it of kept) {
    const up = keptParent(it);
    if (!keptKids.has(up)) keptKids.set(up, []);
    keptKids.get(up).push(it);
  }

  const depthOf = (it) => {
    let depth = 0;
    for (let up = keptParent(it); up; up = keptParent(byCode.get(up))) depth += 1;
    return depth;
  };

  const rows = kept.map((it) => {
    const below = keptKids.get(it.cp_code) ?? [];
    const covered = below.reduce((sum, k) => sum + k.weight_pct, 0);
    const finest = below.length === 0 || covered < it.weight_pct - PARTIAL_GAP_PCT;
    const folded = absorbed.get(it.cp_code) ?? [];
    const codes = [...folded.map((f) => f.cp_code), it.cp_code].sort();
    const years = Object.keys(it.index_by_year ?? {}).sort();
    return {
      code: it.cp_code,
      codes,
      ids: codes.map(rowId),
      parent: keptParent(it),
      division: it.cp_code.slice(0, 4),
      depth: depthOf(it),
      ...namesOf(it, names),
      names: [it, ...folded].map((r) => ({ bg: r.bg_name, en: r.en_name })),
      weight: it.weight_pct,
      change: changes(it, windows),
      firstDecember: years[0] ? `${years[0]}-12` : null,
      flags: flagsOf(it, windows),
      url: linksOf(it),
      readings: readingsOf(it, payload.index_base_year),
      section: !finest ? "groups" : it.weight_pct >= MOVER_MIN_WEIGHT_PCT ? "movers" : "small",
      search: searchKeys(it, folded, names[it.cp_code]),
      within: { bg: null, en: null },
    };
  });

  // A name the list holds twice («Обувки» is a group and the one class in
  // it) says which group each sits in: the code told them apart, and the
  // page shows no codes.
  const nameOf = new Map(rows.map((r) => [r.code, r.name]));
  for (const l of ["bg", "en"]) {
    const seen = new Map();
    for (const r of rows) seen.set(r.name[l], (seen.get(r.name[l]) ?? 0) + 1);
    for (const r of rows) {
      if (seen.get(r.name[l]) > 1) r.within[l] = nameOf.get(r.parent)?.[l] ?? null;
    }
  }
  return rows;
}

/**
 * The link beside a row for the window on screen: the rate extract for twelve
 * months, the index extract for a change worked out from the index. The same
 * rule as the calculator's verify link, `view/basket.js#verifyUrl`.
 */
export function rowUrl(row, kind) {
  return kind === "y1" ? row.url.y1 : row.url.index;
}

/**
 * The rows in the order a sort reads them. The three ranked sorts keep the
 * three sections apart, so a small item's swing never outranks a big one's;
 * `tree` is Eurostat's order and ignores them. A row with no figure in the
 * window goes last in its section, and ties keep Eurostat's order.
 *
 * @param {Array<object>} rows  from `priceRows`
 * @param {"rise"|"fall"|"weight"|"tree"} sort  `tree` is Eurostat's own order
 * @param {string} kind  one of `WINDOWS`
 */
export function sortedRows(rows, sort, kind) {
  const order = new Map(rows.map((r, i) => [r.code, i]));
  if (sort === "tree") return [...rows];
  const section = (r) => SECTIONS.indexOf(r.section);
  const key = (r) => {
    if (sort === "weight") return r.weight;
    const v = r.change[kind];
    if (!Number.isFinite(v)) return null;
    return sort === "rise" ? v : -v;
  };
  return [...rows].sort((a, b) => {
    const bySection = section(a) - section(b);
    if (bySection) return bySection;
    const ka = key(a);
    const kb = key(b);
    if (ka === null || kb === null) {
      if (ka !== kb) return ka === null ? 1 : -1;
    } else if (kb !== ka) return kb - ka;
    return order.get(a.code) - order.get(b.code);
  });
}

/**
 * Whether a window sets a month against a different one, so that the season is
 * in its change: Eurostat do not adjust the index for it (`prc_hicp_esms`,
 * read 2026-12-27: «Data are not seasonally adjusted»).
 */
export const crossesSeasons = (span) =>
  Boolean(span?.from && span?.to) && span.from.slice(5) !== span.to.slice(5);

/**
 * The year nearly all of a row's long change came in, or null. Hospital care
 * fell 82,8% in 2025 and moved in no other year, which «от края на 2020 г.»
 * alone reads as six years of falling. The other years, ups and downs counted
 * alike, may add up to a tenth of that one, and a change under 10% is no story.
 */
export function yearOfChange(row, windows) {
  const start = windows?.long?.year;
  const { years = {}, latest = null } = row?.readings ?? {};
  if (!start || !(Math.abs(row?.change?.long) >= 10)) return null;
  const at = Object.keys(years)
    .filter((y) => Number(y) >= start)
    .sort()
    .map((y) => ({ year: y, value: years[y] }));
  if (latest && !latest.time.endsWith("-12")) {
    at.push({ year: latest.time.slice(0, 4), value: latest.value });
  }
  const steps = at
    .slice(1)
    .map((r, i) => ({ year: r.year, moved: Math.abs(r.value / at[i].value - 1) }))
    .sort((a, b) => b.moved - a.moved);
  const rest = steps.slice(1).reduce((sum, s) => sum + s.moved, 0);
  return steps.length > 1 && rest <= steps[0].moved / 10 ? steps[0].year : null;
}

/** The most-risen and most-fallen of the movers in one window, or nulls. */
export function headlineMovers(rows, kind) {
  const movers = rows.filter((r) => r.section === "movers" && Number.isFinite(r.change[kind]));
  if (!movers.length) return { riser: null, faller: null };
  const ranked = sortedRows(movers, "rise", kind);
  const riser = ranked[0];
  const faller = ranked.at(-1);
  return {
    riser: riser.change[kind] > 0 ? riser : null,
    faller: faller.change[kind] < 0 ? faller : null,
  };
}

/**
 * The scale of the bars in one window: where on the track no change stands and
 * how much of it one per cent takes, so a rise and a fall of one size draw one
 * length on the two sides of one line. Set by the movers, the rows a reader
 * reads first; a small item past them stops at the end of the track.
 */
export function barScale(rows, kind) {
  const moved = rows
    .filter((r) => r.section === "movers" && Number.isFinite(r.change[kind]))
    .map((r) => r.change[kind]);
  const rise = Math.max(0, ...moved);
  const fall = Math.max(0, ...moved.map((v) => -v));
  const whole = rise + fall;
  return whole > 0 ? { zero: fall / whole, perPct: 1 / whole } : null;
}

/** A change's length along `barScale`'s track, 0 to 1, or null where there is no bar. */
export function barLength(value, scale) {
  if (!Number.isFinite(value) || !scale) return null;
  const room = value < 0 ? scale.zero : 1 - scale.zero;
  return Math.min(room, Math.abs(value) * scale.perPct);
}

/**
 * The bodies a sorted list is printed in: one per section for a ranking, so a
 * heading can say what the section is, and one for Eurostat's order.
 */
export function rowParts(ordered, sort) {
  if (sort === "tree") return [{ key: "tree", rows: ordered }];
  return SECTIONS.map((key) => ({ key, rows: ordered.filter((r) => r.section === key) }));
}

/** How many rows the whole list opens on: a phone's first few screens of it. */
export const LIST_FIRST = 30;

/**
 * The rows the whole list draws before the reader asks for the rest: the first
 * `LIST_FIRST` in the order on screen, and on through the row an address names,
 * so a link to the 250th lands on it. Null where every row is drawn: a menu
 * entry or a search, which narrowed it already, or the list opened whole.
 * Search, the file and the served page read every row whatever this says.
 *
 * @param {Array<{rows: Array<{code: string, ids: string[]}>}>} parts  `rowParts`
 * @param {{narrowed: boolean, whole: boolean, mark: string}} state
 * @returns {Set<string>|null}
 */
export function listCut(parts, { narrowed, whole, mark }) {
  if (narrowed || whole) return null;
  const order = parts.flatMap((part) => part.rows);
  const named = mark ? order.findIndex((row) => row.ids.includes(mark)) : -1;
  const through = Math.max(LIST_FIRST, named + 1);
  return order.length > through ? new Set(order.slice(0, through).map((row) => row.code)) : null;
}

/**
 * The order a page opens in. A link to a group (`#cp0722`, fuels) means "show
 * me what is in it", which Eurostat's order does and a ranking does not: there
 * the group sits among the other groups. A list narrowed by the menu opens in
 * that order for the same reason, and the everyday items because led by the
 * biggest rise they would read as a list of what rose.
 *
 * @param {Array<object>} rows
 * @param {string} fragment  the URL's, without the `#`
 * @param {string|null} [group]  the menu's entry the list is narrowed to
 */
export function startSort(rows, fragment, group = null) {
  if (group) return "tree";
  const id = String(fragment ?? "").toLowerCase();
  const row = id ? rows.find((r) => r.ids.includes(id)) : null;
  return row?.section === "groups" ? "tree" : "rise";
}

/**
 * The all-items row and Eurostat's three pairs of special aggregates, each
 * pair two halves of the same basket: goods and services, energy and the
 * rest, prices the state sets or steers and all others. The weights are
 * Eurostat's, so each pair closes to 100 by construction. `most` is the half
 * whose prices changed more in each window, whichever way they went.
 *
 * @param {object|null} payload
 * @param {Record<string, {bg: string, en: string}>} [names]  see `priceList`
 */
export function basketSplits(payload, names = {}) {
  const windows = priceWindows(payload);
  const base = payload?.index_base_year;
  const total = payload?.total ? figure(payload.total, windows, base, names) : null;
  const byCode = new Map((payload?.aggregates ?? []).map((a) => [a.cp_code, a]));
  const pairs = [];
  for (const left of payload?.aggregates ?? []) {
    const right = byCode.get(left.pair);
    if (!right || pairs.some((p) => p.right.code === left.cp_code)) continue;
    const halves = [left, right].map((row) => figure(row, windows, base, names));
    pairs.push({ left: halves[0], right: halves[1], most: movedMore(...halves) });
  }
  return { total, pairs };
}

/** The code of the half that moved further, or null where both print one size. */
function movedMore(left, right) {
  const size = (row, w) => Number(Math.abs(row.change[w] ?? NaN).toFixed(1));
  return Object.fromEntries(
    WINDOWS.map((w) => {
      const by = size(left, w) - size(right, w);
      return [w, by > 0 ? left.code : by < 0 ? right.code : null];
    })
  );
}

function figure(row, windows, base, names) {
  return {
    code: row.cp_code,
    ...namesOf(row, names),
    weight: row.weight_pct,
    change: changes(row, windows),
    url: linksOf(row),
    readings: readingsOf(row, base),
  };
}

/**
 * The index readings a row's story is told from (`priceStory`), and the period
 * they read 100 in: the envelope's base year, or the month Eurostat opened a
 * younger series at 100 under the same label (`docs/math.md` §"Which base").
 */
function readingsOf(row, baseYear) {
  return {
    years: { ...(row?.index_by_year ?? {}) },
    latest: row?.latest_index ?? null,
    base: row?.index_reference_period ?? (baseYear ? String(baseYear) : null),
  };
}

/** A rate link only beside a rate: the extract of a younger series is empty. */
function linksOf(row) {
  const rated = Number.isFinite(row?.annual_rate_pct) && Boolean(row?.api_url);
  return { y1: rated ? verifyUrl(row, "y1") : null, index: verifyUrl(row, EURO_BASE_YEAR) };
}

// ---------------------------------------------------------------------------
// The divisions, and what a row's change means in money
// ---------------------------------------------------------------------------

/**
 * The divisions the list can be narrowed to, in Eurostat's order: the rows at
 * the top of the tree. Read off the rows rather than listed, so the menu never
 * offers a division the list has no row for.
 *
 * @param {Array<object>} rows  from `priceRows`
 * @returns {Array<{code:string, id:string}>}
 */
export function priceGroups(rows) {
  return rows
    .filter((r) => r.depth === 0)
    .map((r) => ({ code: r.division, id: rowId(r.division) }));
}

/** The query's word for the whole list, where a division has its code. */
const WHOLE = "all";

/**
 * The menu's entry an address opens on: the division a `?g=` names, or null,
 * the whole list, for `?g=all` and for a fragment that names a row, which can
 * be any of the 302. Everything else opens on the everyday items.
 *
 * @param {Array<object>} rows
 * @param {string|null} param  the URL's `g`
 * @param {string} [fragment]  the URL's, without the `#`
 * @returns {string|null}
 */
export function startGroup(rows, param, fragment = "") {
  const id = String(param ?? "").toLowerCase();
  const division = id && priceGroups(rows).find((g) => g.id === id)?.code;
  if (division) return division;
  const row = String(fragment ?? "").toLowerCase();
  return id === WHOLE || (row && rows.some((r) => r.ids.includes(row))) ? null : EVERYDAY;
}

/**
 * Whether a row stands in the menu's entry; every row does in the whole list.
 * By any code the row answers to, since an item folded into the one class under
 * it (`priceRows`) is that row now, and still bought every day.
 */
export function inGroup(row, group) {
  if (group === EVERYDAY) return row.codes.some((code) => EVERYDAY_ITEMS.includes(code));
  return !group || row.division === group;
}

/**
 * Whether a menu entry is long enough to be searched and put in order: past
 * what the whole list opens on. A shorter one is read from end to end, and a
 * box and an order over it only push its first price off a phone's screen.
 */
export const longList = (rows, group) => rows.filter((r) => inGroup(r, group)).length > LIST_FIRST;

/** The query that names a menu entry in the address; the everyday items have none. */
export function groupQuery(group) {
  if (group === EVERYDAY) return "";
  return `?g=${group ? rowId(group) : WHOLE}`;
}

/**
 * The list as the build serves it, which has no menu: the everyday items the
 * page opens on, then every other row in Eurostat's order. One table and each
 * row once, because a row's code is its anchor.
 */
export function servedParts(rows) {
  return [
    { key: "everyday", rows: rows.filter((r) => inGroup(r, EVERYDAY)) },
    { key: "rest", rows: rows.filter((r) => !inGroup(r, EVERYDAY)) },
  ];
}

/**
 * What 100 € at the start of a window became by its end, or null. A hundred
 * rather than a shop's sum, so nobody reads it as the price of one thing.
 */
export function moneyAfter(row, kind) {
  const change = row?.change?.[kind];
  return Number.isFinite(change) ? 100 + change : null;
}

/**
 * What of every 100 € households spend goes on a row, the way it is said over a
 * counter: whole euros from ten up, and cents under one. Eurostat's weight
 * to its last decimal is in the file (`priceSheet`).
 *
 * @param {number} weight  percent of the basket
 */
export function ofHundred(weight, lang) {
  const cents = Math.round(weight * 100);
  if (cents < 1) return t(COPY.prcUnderCent, lang);
  if (cents < 100) return t(cents === 1 ? COPY.prcOneCent : COPY.prcCents, lang, { n: cents });
  return euro(weight, lang, cents < 1000 ? 2 : 0);
}

/**
 * What a row's change means in money, read off the same two index readings
 * as the change itself: what cost 100 € at the start of a window costs
 * `100 + change` at its end. Arithmetic on Eurostat's index, so each figure
 * comes with the readings it is read from (`docs/principles.md` P3).
 *
 * `history` is every December from the long window's start and the latest
 * month, as 100 € of that first December. A series that starts later, or has a
 * December missing, gets no history and `late` says where it starts instead:
 * a bar standing for a December nobody published would be a figure we made.
 *
 * @param {object} row  a `priceRows` row or the all-items `figure`
 * @param {{euro:object|null, long:object|null}} windows  from `priceWindows`
 * @returns {{money:Array<{window:string, from:string, to:string, value:number}>,
 *   history:Array<{at:string, value:number, share:number, latest:boolean}>|null,
 *   late:string|null, inputs:Array<{at:string, value:number}>}}
 */
export function priceStory(row, windows) {
  const years = row?.readings?.years ?? {};
  const latest = row?.readings?.latest ?? null;
  const money = ["euro", "long"]
    .filter((w) => windows?.[w] && Number.isFinite(row?.change?.[w]))
    .map((w) => ({
      window: w,
      from: windows[w].from,
      to: windows[w].to,
      value: moneyAfter(row, w),
    }));

  let history = null;
  const long = windows?.long;
  if (long && Number.isFinite(row?.change?.long)) {
    const base = years[String(long.year)];
    const last = Math.max(...Object.keys(years).map(Number));
    const decembers = [];
    for (let y = long.year; y <= last; y += 1) decembers.push(y);
    if (decembers.every((y) => years[String(y)] > 0)) {
      history = decembers.map((y) => ({
        at: `${y}-12`,
        value: 100 * (years[String(y)] / base),
        latest: false,
      }));
      if (latest.time !== `${last}-12`) {
        history.push({ at: latest.time, value: 100 + row.change.long, latest: true });
      } else {
        history.at(-1).latest = true;
      }
      // Bars from zero, the longest the whole track: a bar from 100 would
      // draw a 3% rise as a third of the way across.
      const peak = Math.max(...history.map((h) => h.value));
      for (const h of history) h.share = h.value / peak;
    }
  }

  const first = Object.keys(years).sort()[0];
  const late = !history && long && first && Number(first) > long.year ? `${first}-12` : null;

  const used = new Map();
  for (const m of money) {
    used.set(m.from, years[m.from.slice(0, 4)]);
    used.set(m.to, latest.value);
  }
  const inputs = [...used]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([at, value]) => ({ at, value }));
  return { money, history, late, inputs };
}

/**
 * One line of the price list over the window its reader has it on, with every
 * December since the long one's start where Eurostat have them all.
 *
 * The window that opens on the euro is said by its month: «от еврото насам» on a
 * picture, with no page to say otherwise, reads as «заради еврото».
 *
 * @param {object} row  `view/prices.js#priceList`
 * @param {object} windows
 * @param {string} win  one of `WINDOWS`
 */
export function priceOf(row, windows, win) {
  const change = row.change[win];
  const { from, to } = windows[win] ?? {};
  if (!Number.isFinite(change) || !to) return null;
  const { history } = priceStory(row, windows);
  return {
    form: "ranks",
    name: row.name,
    value: both((lang) => percentSigned(change, 1, lang)),
    what: both((lang) =>
      win === "y1"
        ? t(COPY.prcSentYear, lang)
        : t(COPY.prcSentSince, lang, { from: forPeriod(from, lang) })
    ),
    when: both((lang) => forPeriod(to, lang)),
    href: `/ceni/#${rowId(row.code)}`,
    ...(history && {
      // The picture's own way, which over twelve months can be the other one.
      of: history.at(-1).value > 100 ? "prices" : "pay",
      over: both((lang) => t(COPY.prcHistHead, lang, { from: forPeriod(history[0].at, lang) })),
      rows: history.map(({ at, value, share, latest }) => ({
        name: both((lang) => (at.endsWith("-12") ? at.slice(0, 4) : monthShort(at, lang))),
        text: both((lang) => euro(value, lang)),
        width: 100 * share,
        own: latest,
      })),
    }),
    ours: true,
    from: { who: COPY.srcEurostat },
  };
}

// ---------------------------------------------------------------------------
// The list as a file
// ---------------------------------------------------------------------------

/**
 * A row's code in the two datasets the file names, where all items are `TOTAL`:
 * a query there for our `CP00` comes back empty.
 */
export const eurostatCode = (code) => (code === "CP00" ? "TOTAL" : code);

/**
 * The rows a reader has on screen as a file's cells, in their order.
 *
 * Every figure is Eurostat's as published but the changes worked out from the
 * index (`ours`), and the readings each was worked out from stand in the same
 * row, so a spreadsheet can redo it. A change of ours carries the digits the
 * page prints, so file and screen never differ in the last one. The weight is
 * `prc_hicp_iw`'s per mille: the payload holds it over ten to three places.
 * Each row goes by its official name, the one its code is filed under, and
 * names the period its index reads 100 in, because five rows are not on the
 * base the rest are and a column header can name only one.
 *
 * @param {Array<object>} rows  `priceRows` rows, the all-items `figure` among them
 * @param {object} windows  from `priceWindows`
 * @param {"bg"|"en"} lang
 * @returns {{at: string[], windows: string[], ours: string[],
 *   rows: Array<Array<string|number|null>>}}
 */
export function priceSheet(rows, windows, lang) {
  const at = [...new Set([windows.long?.from, windows.euro?.from, windows.y1?.to])].filter(Boolean);
  const kinds = WINDOWS.filter((w) => windows[w]);
  return {
    at,
    windows: kinds,
    ours: kinds.filter((w) => w !== "y1"),
    rows: rows.map((r) => [
      eurostatCode(r.code),
      (r.official ?? r.name)[lang],
      Number.isFinite(r.weight) ? Math.round(r.weight * 1000) / 100 : null,
      r.readings?.base ?? null,
      ...at.map((m) => readingAt(r, m)),
      ...kinds.map((w) => (w === "y1" ? (r.change.y1 ?? null) : tenths(r.change[w]))),
    ]),
  };
}

/** A row's index for one month: a December, or the latest month it reached. */
function readingAt(row, at) {
  const latest = row.readings?.latest;
  if (latest?.time === at) return latest.value ?? null;
  return at.endsWith("-12") ? (row.readings?.years?.[at.slice(0, 4)] ?? null) : null;
}

/** A change at the page's precision, rounded by the formatter that prints it. */
function tenths(x) {
  if (!Number.isFinite(x)) return null;
  const digits = number(Math.abs(x), 1, "en").replaceAll(",", "");
  return Number(digits) === 0 ? 0 : Math.sign(x) * Number(digits);
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

/**
 * Cyrillic to the Latin a reader types it in, collapsed so that the usual
 * spellings meet: «ч» is ch or 4, «ш» sh or 6, «я» ya, ja, ia or q, «ъ» a or u.
 * Both sides of a comparison go through `skeleton`, so the table only has to
 * agree with itself.
 */
const CYRILLIC_LETTERS = [..."абвгдежзийклмнопрстуфхцчшщьюя"];
const CYRILLIC_SOUNDS = "a b v g d e j z i i k l m n o p r s t u f h c 4 6 6t i iu ia".split(" ");
const CYRILLIC = Object.fromEntries(CYRILLIC_LETTERS.map((ch, i) => [ch, CYRILLIC_SOUNDS[i]]));
const LATIN = [
  [/sht/g, "6t"],
  [/sh/g, "6"],
  [/ch/g, "4"],
  [/zh/g, "j"],
  [/t[sz]/g, "c"],
  [/[yji]u/g, "iu"],
  [/[yji]a/g, "ia"],
  [/q/g, "ia"],
  [/x/g, "h"],
  [/w/g, "v"],
  [/y/g, "i"],
];

/**
 * A string in the one alphabet search compares in. `hardSign` is what «ъ»
 * becomes, because typed Bulgarian writes it both ways: «зърно» is zarno to
 * the transliteration law and zurno to most keyboards.
 *
 * @param {string} text
 * @param {"a"|"u"} [hardSign]
 */
export function skeleton(text, hardSign = "a") {
  let out = "";
  for (const ch of String(text ?? "").toLowerCase()) {
    out += ch === "ъ" ? hardSign : (CYRILLIC[ch] ?? ch);
  }
  for (const [from, to] of LATIN) out = out.replace(from, to);
  return out.replace(/i+/g, "i");
}

function searchKeys(item, folded, own) {
  const rows = [item, ...folded];
  // The name on screen is searched too, or a reader types what they can see
  // and is told that nothing matches.
  const words = [
    ...rows.flatMap((r) => EVERYDAY_WORDS[r.cp_code] ?? []),
    ...(own ? [own.bg, own.en] : []),
  ];
  const bg = [...rows.map((r) => r.bg_name), ...words].join(" | ");
  const plain = [
    ...rows.flatMap((r) => [r.en_name, r.eurostat_label, r.cp_code, r.cp_code.slice(2)]),
    ...rows.map((r) => dottedCode(r.cp_code)),
    ...words,
  ]
    .join(" | ")
    .toLowerCase();
  return { plain, latin: `${skeleton(bg, "a")} | ${skeleton(bg, "u")}` };
}

/**
 * The words of a query, each to be found somewhere in a row. A query of digits
 * and dots is a code and is matched against codes only, so «4» does not find
 * every name with a «ч» in it. A word under four letters has to start a word
 * of the row: «ток» is electricity, and is also the middle of «портокали».
 *
 * @param {string} query
 * @returns {Array<{plain:string, latin:string|null, start:boolean}>}
 */
export function queryTerms(query) {
  return String(query ?? "")
    .toLowerCase()
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map((word) => ({
      plain: word.replace(/^cp(?=\d)/, ""),
      latin: /^[\d.]+$/.test(word) || /^cp\d/.test(word) ? null : skeleton(word),
      start: [...word].length < 4,
    }));
}

/** Whether `needle` occurs in `hay`, at the start of a word if `start`. */
function holds(hay, needle, start) {
  if (!start) return hay.includes(needle);
  for (let at = hay.indexOf(needle); at !== -1; at = hay.indexOf(needle, at + 1)) {
    if (at === 0 || !/[\p{L}\p{N}]/u.test(hay[at - 1])) return true;
  }
  return false;
}

/**
 * Whether a row answers every word of the query. An empty query matches all.
 *
 * @param {{search:{plain:string, latin:string}}} row
 * @param {Array<{plain:string, latin:string|null, start:boolean}>} terms  from `queryTerms`
 */
export function rowMatches(row, terms) {
  return terms.every(
    (t) =>
      holds(row.search.plain, t.plain, t.start) ||
      (t.latin !== null && holds(row.search.latin, t.latin, t.start))
  );
}
