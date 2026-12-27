/**
 * The published HICP divisions the sliders start from, and the link back out.
 *
 * Three wrong numbers live here and each survives a correct formula. Rounding
 * the seeded weights to whole percents makes the default basket sum to 97 and
 * puts a third headline on the page that matches neither Eurostat's rate nor
 * the official-weight one. A verify link pinned to a single category points
 * every row at somebody else's extract, so the reader who checks is shown a
 * different number than the one they clicked. And the fastest-rising card is a
 * comparison with a direction in it, which is exactly backwards when it slips.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_basket.mjs`; `docs/site.md` §"`src/lib/view/` — one
 * module per subject" says which one a new derived value goes in.
 */
import { direction } from "../words.js";

/**
 * The weights the sliders are seeded with, straight from the published
 * payload.
 *
 * Deliberately NOT rounded. Rounding each division to a whole percent looks
 * like honesty about slider precision, but it makes the default basket sum to
 * 97 and produces a third headline figure that matches neither Eurostat's
 * all-items rate nor the official-weight basket. The slider's own `step` still
 * governs what the *user* can enter; the seed is exact, so the default view is
 * exactly "the average Bulgarian's basket".
 *
 * @param {Array<{weight_pct:number}>} categories
 * @returns {number[]}
 */
export function officialBasketWeights(categories) {
  return (categories ?? []).map((c) => c.weight_pct);
}

/**
 * A sum divided in given shares, as whole numbers that still add up to it.
 *
 * Thirteen shares rounded one by one can come to a euro or two more than the
 * money they divide, and the page then tells a reader who only pressed a preset
 * that they spend more than they have. So all are rounded down and the euros
 * short go one each to the parts that lost the most. The shares are weighed
 * against their own sum: Eurostat's thirteen print to 99,999 some years, and a
 * hundredth of that is a euro nobody left out.
 *
 * @param {number} total
 * @param {number[]} shares
 * @returns {number[]}
 */
export function wholeShares(total, shares) {
  const sum = (list) => list.reduce((a, b) => a + b, 0);
  const real = shares.map((share) => (share > 0 ? share : 0));
  const all = sum(real);
  const parts = real.map((share) => (all > 0 && total > 0 ? (total * share) / all : 0));
  const whole = parts.map(Math.floor);
  // The hair over: 0.1 + 0.2 is a sum of parts too.
  const short = Math.floor(sum(parts) + 1e-6) - sum(whole);
  const byLoss = parts.map((_, i) => i).sort((a, b) => parts[b] - whole[b] - (parts[a] - whole[a]));
  for (const i of byLoss.slice(0, short)) whole[i] += 1;
  return whole;
}

/**
 * The basket a remembered snapshot comes back as.
 *
 * "Official" names the published basket, not thirteen numbers on a device:
 * restored verbatim after Eurostat's annual reweighting, the page would go on
 * calling last year's basket the official one. So a saved official preset is
 * re-read from today's weights, the reader's € total kept in € mode; a basket
 * the reader shaped themselves comes back exactly as saved.
 *
 * @param {{weights:number[], splits:Array<number[]|null>, activePreset:string|null,
 *          spendMode:'pct'|'eur'}} saved  a `stores.js#readInputs` result
 * @param {Array<{weight_pct:number}>} categories
 * @returns {{weights:number[], splits:Array<number[]|null>}}
 */
export function restoredBasket(saved, categories) {
  if (saved.activePreset !== "official" || !categories?.length) {
    return { weights: [...saved.weights], splits: saved.splits.map((s) => (s ? [...s] : null)) };
  }
  const official = officialBasketWeights(categories);
  const splits = official.map(() => null);
  if (saved.spendMode !== "eur") return { weights: official, splits };
  const total = saved.weights.reduce((s, w) => s + Math.max(0, w), 0);
  return { weights: wholeShares(total, official), splits };
}

const ESTAT_DATASET_FALLBACK =
  "https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table?lang=en";

/**
 * The verify link for one HICP row, pointing at the extract that actually
 * contains the number shown beside it.
 *
 * `unit` follows the anchor, not the row: at the "last 12 months" anchor the
 * number is the published annual rate (RCH_A), and at a year anchor it is
 * derived from the monthly index (I15). Sending someone to the index cube to
 * check a rate means they cannot find the figure they clicked.
 *
 * We deliberately do NOT link to the rendered Data Browser table: its query
 * params only bind single-select "page" dimensions, so a `coicop18=CPxx` param
 * is silently ignored and every category degrades to the same default table
 * (CP01, Food). The dissemination extract is the only stable, per-row-correct
 * target — and it is the same URL the publish-time link gate verifies.
 *
 * Takes the row it is describing, so it cannot be closed over one fixed
 * category: pointing every link at CP01 now requires changing the call site to
 * pass the wrong row, not just editing one lookup.
 *
 * @param {{api_url?:string, api_url_index?:string}} row  division or group
 * @param {'y1'|number|string} anchor
 * @returns {string}
 */
export function verifyUrl(row, anchor) {
  const url = anchor === "y1" ? row?.api_url : row?.api_url_index;
  return url || ESTAT_DATASET_FALLBACK;
}

/**
 * An extract at the one month a figure is for. Eurostat answer a window as
 * numbered values and keep the months in another list, so beside one figure
 * the whole window (`verifyUrl`) hides it among eighty.
 */
export const atMonth = (url, month) =>
  month ? String(url ?? "").replace(/(?:since|last)TimePeriod=[^&]+/, `time=${month}`) : url;

/**
 * The one extract that returns every rate Σ(w·r) is summed from.
 *
 * `verifyUrl` above answers "where do I check THIS row"; this answers "where
 * do I check the figure printed over all of them", which `/how/` puts on a
 * card of its own beside Eurostat's all-items headline. A derivation that says
 * it is ours has to carry its own way to re-run the sum, and a link to one
 * division is not it.
 *
 * **Built from the rows' own `api_url`s rather than from a URL written here.**
 * The first row's extract already carries the endpoint, the geography, the
 * unit and the window Eurostat published this figure at, so what a second
 * division adds to it is its own `coicop18` — the one dimension the query
 * varies. Spelling the base out in this module would freeze BG, RCH_A and a
 * twelve-month window into the front end and let a pipeline that retargets any
 * of them keep a link that returns different digits than the page shows. The
 * count follows the payload for the same reason nothing else about the
 * classification is written here: thirteen divisions is Eurostat's answer for
 * Bulgaria today, not a constant.
 *
 * The other half of Σ(w·r), the shares, is `basketSharesQuery` below.
 *
 * @param {Array<{api_url?:string, cp_code?:string}>} categories
 * @returns {string} empty where no row carries an extract, so a caller falls
 *          back rather than rendering a link to nothing
 */
export function basketSumQuery(categories) {
  const rows = (categories ?? []).filter((c) => c?.cp_code);
  const base = rows.find((c) => typeof c.api_url === "string" && c.api_url.startsWith("https://"));
  if (!base) return "";
  return rows
    .filter((c) => c !== base)
    .reduce((url, c) => `${url}&coicop18=${encodeURIComponent(c.cp_code)}`, base.api_url);
}

/**
 * The extract that returns the shares the basket's column is drawn from.
 *
 * `basketSumQuery`'s request with the cube swapped for the weights' own, which
 * has no unit and holds one reading a year. **It answers out of a thousand**
 * («223,23» for a page showing 22 €), so whoever links it says so: Eurostat's
 * own table opens on «1000» for every country and shows no share at all.
 *
 * @param {object|null} payload  data.hicpCategories
 * @returns {string} empty where the payload names no cube or no year
 */
export function basketSharesQuery(payload) {
  const { weights_dataset: cube, weights_ref_year: year } = payload?.classification ?? {};
  const rates = basketSumQuery(payload?.categories);
  if (!rates || !cube || !year) return "";
  const url = new URL(rates);
  url.pathname = url.pathname.replace(/[^/]+$/, cube);
  url.searchParams.delete("unit");
  url.searchParams.delete("lastTimePeriod");
  url.searchParams.set("time", year);
  return url.href;
}

/**
 * Which way a published rate points, as a state the component turns into words.
 *
 * Three surfaces print a rate under a fixed verb: the rank row's «поскъпна с
 * {r}%», the strip's «най-бързо поскъпващата група» and the share image's
 * «Най-тежко удря». Each takes a MAXIMUM or a row off a sorted list, and
 * nothing guarantees the maximum is above zero — in a broad price fall the
 * highest rate there is, is still a negative one, which `NationalStrip` says
 * in a comment and then labels as a rise anyway.
 *
 * The dead band is the printed precision: rates draw at one decimal, so
 * anything inside ±0,05 pp reads as «0,0%» and a verb there names a direction
 * the digits do not show. Same refusal as `pocketVerdictState`'s ±1 pp.
 *
 * @param {number|null|undefined} ratePct  a 12-month rate in percent
 * @returns {'up'|'down'|'flat'|'unsaid'}
 */
export function divisionRateState(ratePct) {
  return direction(ratePct);
}

/**
 * The division whose 12-month rate is highest — the "fastest-rising group"
 * card. Sorted descending; a sign slip here advertises the *slowest*-rising
 * division as the fastest, which reads as plausible and is exactly backwards.
 *
 * @param {Array<{annual_rate_pct:number}>} categories
 * @returns {object|null}
 */
export function fastestRisingDivision(categories) {
  if (!categories?.length) return null;
  return categories.reduce((best, c) => (c.annual_rate_pct > best.annual_rate_pct ? c : best));
}

/**
 * The division the most money goes to, by Eurostat's published share: the
 * first half of `/how/`'s sentence over the basket, beside the fastest riser.
 * A selected row, never a sum, so the name and the share are both theirs.
 *
 * @param {Array<{weight_pct:number}>} categories
 * @returns {object|null}
 */
export function heaviestDivision(categories) {
  const rows = (categories ?? []).filter((c) => Number.isFinite(c?.weight_pct));
  if (!rows.length) return null;
  return rows.reduce((best, c) => (c.weight_pct > best.weight_pct ? c : best));
}

/**
 * The basket from the group that rose most to the one that rose least, each
 * with the bar that draws its rise and what of 100 € goes on it.
 *
 * One scale for every bar, from a zero that leaves room for the largest fall, so
 * a group that got cheaper grows the other way instead of looking like a small
 * rise. `ofHundred` is whole euros: Eurostat's third decimal is in the file.
 *
 * @param {Array<{annual_rate_pct:number, weight_pct:number}>} categories
 * @returns {{zero:number, rows:Array<object>}}  `zero`, `left` and `width` are
 *          shares of the bar's box, in percent
 */
export function basketByRise(categories) {
  const rows = (categories ?? [])
    .filter((c) => Number.isFinite(c?.annual_rate_pct))
    .sort((a, b) => b.annual_rate_pct - a.annual_rate_pct);
  const top = Math.max(0, rows[0]?.annual_rate_pct ?? 0);
  const fall = Math.max(0, -(rows.at(-1)?.annual_rate_pct ?? 0));
  const share = (x) => (top + fall > 0 ? (100 * x) / (top + fall) : 0);
  return {
    zero: share(fall),
    rows: rows.map((c) => ({
      ...c,
      left: share(fall + Math.min(0, c.annual_rate_pct)),
      width: share(Math.abs(c.annual_rate_pct)),
      ofHundred: Math.round(c.weight_pct),
    })),
  };
}

// Bulgaria changed over on 1 January 2026, so this year's December reading is
// the last price level before the euro (docs/math.md §"Since the euro").
export const EURO_BASE_YEAR = 2025;

/**
 * The first year-end the calculator counts from. What a household buys today is
 * no measure of 2005, so an older year is `/inflacia/`'s question, which it
 * answers on Eurostat's own index; 2020 is where `/ceni/` and the savings card
 * start too.
 */
export const FIRST_ANCHOR_YEAR = 2020;

/**
 * The year anchors the payload can actually answer, newest first.
 *
 * **The intersection across every published code, not the first one's keys.**
 * A year the selector offers is divided into by whichever rows the reader has
 * open, and the detailed mode divides by a GROUP's own index — Bulgaria's
 * `CP122` (banking and financial services) starts eleven years after most of
 * the basket, and a group short of the offered anchor renders `undefined` as a
 * percentage rather than as an error. Gate 5 refuses to publish such a payload;
 * this is the same rule stated where the option list is built, so the site
 * offers what its data can answer rather than what a constant here says it can.
 *
 * The newest year-end is excluded: `latest_index` is the numerator of every one
 * of these, and against its own December the answer is the months since it,
 * under a label naming the whole year. `EURO_BASE_YEAR` is excluded because
 * `euroWindow` offers that December under its own name, and one figure listed
 * twice reads as two.
 *
 * @param {Array<{index_by_year?:Record<string,number>}>} categories
 * @returns {number[]} newest first; empty where nothing is loaded
 */
export function anchorYears(categories) {
  const rows = (categories ?? []).flatMap((c) => [c, ...(c?.groups ?? [])]);
  if (!rows.length) return [];
  const years = rows.map((r) => new Set(Object.keys(r?.index_by_year ?? {})));
  const shared = [...years[0]].filter((y) => years.every((set) => set.has(y))).map(Number);
  if (!shared.length) return [];
  const newest = Math.max(...shared);
  return shared
    .filter((y) => y >= FIRST_ANCHOR_YEAR && y < newest && y !== EURO_BASE_YEAR)
    .sort((a, b) => b - a);
}

/**
 * Which kind of window an anchor names. Since-the-euro IS the year anchor at
 * `EURO_BASE_YEAR`, so `mirror.js#rateFor` divides as it does for any year;
 * only the name differs: "since 2025" calls the months since December a year.
 *
 * @param {'y1'|number|string} anchor
 * @returns {'y1'|'euro'|'year'}
 */
export function anchorKind(anchor) {
  if (anchor === "y1") return "y1";
  return Number(anchor) === EURO_BASE_YEAR ? "euro" : "year";
}

/**
 * The two months the since-the-euro figure is read at, or null. Every code has
 * to carry that December and ONE later month between them: the label names a
 * single end, and each row divides its own `latest_index`.
 *
 * @param {Array<{index_by_year?:Record<string,number>, latest_index?:{time:string}}>} categories
 * @returns {{from:string, to:string}|null} two `YYYY-MM` periods off the payload
 */
export function euroWindow(categories) {
  const rows = (categories ?? []).flatMap((c) => [c, ...(c?.groups ?? [])]);
  const from = `${EURO_BASE_YEAR}-12`;
  const to = String(rows[0]?.latest_index?.time ?? "");
  if (!/^\d{4}-\d{2}$/.test(to) || to <= from) return null;
  const answers = (r) =>
    r?.index_by_year?.[String(EURO_BASE_YEAR)] > 0 && r?.latest_index?.time === to;
  return rows.every(answers) ? { from, to } : null;
}

/** Whether two months are a year to the month, as the twelve months always are. */
export const isAYear = ({ from, to }) => from === `${Number(to.slice(0, 4)) - 1}${to.slice(4)}`;

/**
 * The windows the select lists before the year-ends. In the release a year past
 * the euro's December the two are the same months, and one figure listed twice
 * reads as two. The twelve months stay, being Eurostat's own, unless the reader
 * is on the euro's: a select without its own value in it is drawn blank.
 *
 * @param {{from:string, to:string}|null} euro  `euroWindow(categories)`
 * @param {'y1'|number|string} anchor  the one in force
 * @returns {Array<'y1'|'euro'>}
 */
export function shortWindows(euro, anchor) {
  if (!euro) return ["y1"];
  if (!isAYear(euro)) return ["y1", "euro"];
  return anchorKind(anchor) === "euro" ? ["euro"] : ["y1"];
}

/** The end of a share rail: room for whoever spends most of it on one thing. */
export const RAIL_MAX_PCT = 80;

/**
 * One share moved, and the other twelve making room for it in the proportions
 * they had: the thirteen are always a hundred, so the number beside a rail is
 * the one under the thumb. A split inside a division moves with it. Where the
 * others hold nothing, the room is shared out by Eurostat's own weights.
 *
 * @param {object} args
 * @param {number[]} args.weights
 * @param {Array<number[]|null>} args.splits
 * @param {number} args.index       the share that was moved
 * @param {number} args.to          where to, percent
 * @param {number[]} args.official  `officialBasketWeights`
 * @returns {{weights:number[], splits:Array<number[]|null>}}
 */
export function moveShare({ weights, splits, index, to, official }) {
  const target = Math.min(100, Math.max(0, to || 0));
  const total = (list) => list.reduce((sum, x) => sum + Math.max(0, x), 0);
  const others = (list) => list.map((w, i) => (i === index ? 0 : Math.max(0, w)));
  const from = total(others(weights)) > 0 ? others(weights) : others(official);
  const scale = (100 - target) / (total(from) || 1);
  const next = from.map((w, i) => (i === index ? target : w * scale));
  return {
    weights: next,
    splits: splits.map((split, i) =>
      split && next[i] > 0 && total(split) > 0
        ? split.map((x) => (Math.max(0, x) * next[i]) / total(split))
        : split
    ),
  };
}
