/**
 * What the results card claims about a reader's own year.
 *
 * The headline is Eurostat's all-items figure verbatim and never Σ(w·r) over
 * the divisions — the two differ by the chain link, so a card that derives it
 * prints a rate no publisher stands behind. `headlineRate` therefore takes
 * only the headline payload: there is no parameter to hand it the categories
 * through. Savings are deflated by the published all-items index rather than
 * by the reader's basket, and the ranked column has to add up to the sum above
 * it with the folded tail included.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_results.mjs`; `docs/site.md` §"`src/lib/view/` — one
 * module per subject" says which one a new derived value goes in.
 */

import {
  allItemsCumulativeSince2020,
  cashErosion,
  officialCumulativeSince2020,
  officialInflation,
  rateFor,
} from "../mirror.js";
import { percentSigned } from "../format.js";
import { divisionRateState } from "./basket.js";

/**
 * Eurostat's official all-items 12-month rate, exactly as published.
 *
 * This function takes the headline payload and nothing else, on purpose: it
 * physically cannot be handed the category list and quietly become Σ(w·r). The
 * two differ by the December chain link (docs/math.md §"Two reconciliations"),
 * by a different amount every month, so the strip carries the official figure
 * whichever way that gap happens to fall.
 *
 * Null where there is no figure, because 0 is one: prices that stood still.
 *
 * @param {{headline_rate_pct?: number} | null | undefined} payload
 * @returns {number|null}
 */
export function headlineRate(payload) {
  const v = payload?.headline_rate_pct;
  return Number.isFinite(v) ? v : null;
}

/**
 * Whether the published headline is Eurostat's flash estimate.
 *
 * Read off the payload's own `is_flash`, never inferred from the months. The
 * two are gated to agree at publish time (`validate.py#validate_headline_flash`),
 * so inferring would give the same answer today and for a worse reason: a
 * payload whose index half is absent has no months to compare, and the
 * inference's answer there is "settled" — a marker missing from a figure that
 * needs it, which is the one direction that misleads a reader rather than
 * merely hedging at them.
 *
 * Absent reads as false, and that is the safe end: it prints the figure with no
 * marker, which is what an envelope written before the field existed means.
 *
 * @param {{is_flash?: boolean} | null | undefined} payload
 * @returns {boolean}
 */
export function headlineIsFlash(payload) {
  return payload?.is_flash === true;
}

/**
 * Whether the all-items headline and the per-division figures are at DIFFERENT
 * months — the state in which the gap between them is mostly not the method.
 *
 * Eurostat's flash publishes the all-items rate about two weeks before any
 * division, so `hicp_headline.json` can sit at 2026-07 while
 * `hicp_categories.json` is wholly at 2026-06 (docs/math.md §"Per-field
 * provenance"). Both figures are theirs at the months they name, and every page
 * that prints them side by side states each period beside its own number.
 *
 * **The PROSE over them is what this exists for.** While the two describe one
 * month the gap Σ(w·r) − headline is the January re-weighting and the December
 * chain link and nothing else. During the flash it is mostly the month, so a
 * paragraph explaining the whole difference as the re-weighting is false
 * exactly when a reader is most likely to stop and check — the same failure
 * `COPY.explainSameMonth` would be. Static copy cannot be right in both states,
 * so both surfaces branch here rather than each carrying its own comparison to
 * keep in step.
 *
 * Two months or neither: with one payload missing there is nothing to compare,
 * and false is the safer answer — it claims nothing about a month the page
 * cannot name.
 *
 * @param {object} args
 * @param {string} args.headlineMonth  hicp_headline.json's ref_period, "YYYY-MM"
 * @param {string} args.basketMonth    the divisions' ref_period, "YYYY-MM"
 * @returns {boolean}
 */
export function monthsSplit({ headlineMonth, basketMonth }) {
  return Boolean(headlineMonth) && Boolean(basketMonth) && headlineMonth !== basketMonth;
}

/**
 * What cash held since 2020 buys today.
 *
 * Takes PAYLOADS, never a rate, so the cumulative can only ever be a
 * since-2020 figure. Passing the user's own basket rate here would answer a
 * different question in the same sentence — the card says "от 2020 г." /
 * "since 2020" in fixed copy — and there is no argument to pass it through.
 *
 * **Prefers Eurostat's own all-items index** (`hicp_headline.json`'s CP00
 * `latest_index / index_by_year["2020"]`, both their published values), and
 * falls back to rebuilding the
 * cumulative from the divisions only when the headline payload has no index.
 * The two are points apart over this span, and only the first is a figure
 * Eurostat publishes.
 *
 * **`basis` is returned, and the copy must follow it.** The fallback is a
 * legitimate number but a different one, so it must not inherit the sentence
 * that calls the figure Eurostat's: labelled as the official rate, our
 * reconstruction is a false claim whenever the payload degrades.
 *
 * @param {number} cash
 * @param {object|null} headline    published hicp_headline.json
 * @param {Array} categories        published hicp_categories.json entries
 * @returns {{valueToday:number, eaten:number, cumulativePct:number,
 *            basis:'all_items'|'average_basket'|'none'}}
 */
export function savingsSince2020(cash, headline, categories) {
  const official = allItemsCumulativeSince2020(headline);
  if (official != null) {
    return { ...cashErosion(cash, official), cumulativePct: official, basis: "all_items" };
  }
  if ((categories ?? []).length) {
    const pct = officialCumulativeSince2020(categories);
    return { ...cashErosion(cash, pct), cumulativePct: pct, basis: "average_basket" };
  }
  return { ...cashErosion(cash, 0), cumulativePct: 0, basis: "none" };
}

/** What the savings card works its example on until a reader types a sum. */
export const SAVINGS_EXAMPLE_EUR = 1000;

/** The year whose end the savings row counts from: the base of both indexes. */
export const SAVINGS_BASE_YEAR = 2020;

/**
 * What the average basket did over the chosen window: Eurostat's own all-items
 * figure, so `/`, the strip over it and `/inflacia/` answer one question with
 * one number. `url` is the extract that returns it.
 *
 * Eurostat publishes the all-items rate two weeks before the groups, and for
 * that fortnight it is another month's than the rows under it. The average is
 * then put together from the groups, and has no single extract to link to.
 *
 * @param {object} args
 * @param {object|null} args.headline  published hicp_headline.json
 * @param {Array} args.categories      published hicp_categories.json entries
 * @param {'y1'|number} args.anchor
 * @returns {{pct:number, url:string}}
 */
export function averageRate({ headline, categories, anchor }) {
  const rows = categories ?? [];
  if (!rows.length) return { pct: 0, url: "" };
  const isY1 = anchor === "y1";
  const theirs = isY1
    ? headline?.ref_period === rows[0].ref_period
    : headline?.latest_index?.time === rows[0].latest_index?.time &&
      headline?.index_by_year?.[String(anchor)] > 0;
  const pct = theirs
    ? isY1
      ? headline.headline_rate_pct
      : rateFor(headline, anchor)
    : officialInflation(rows, anchor);
  if (!Number.isFinite(pct)) return { pct: officialInflation(rows, anchor), url: "" };
  return { pct, url: theirs ? ((isY1 ? headline.api_url : headline.api_url_index) ?? "") : "" };
}

/**
 * How the reader's basket did against the average one, as the words over the two
 * printed rates.
 *
 * Told by `alike`, the average basket worked out the way the reader's is: past a
 * January Eurostat re-weights theirs, and that alone is a point or two over five
 * years. Too close to call is "close", and so is a gap the printed rates would deny.
 *
 * @param {object} args
 * @param {number} args.mine     the reader's rate, percent
 * @param {number} args.average  `averageRate`, the figure printed beside it
 * @param {number} args.alike    `mirror.js#personalInflation` at official weights
 * @returns {'dearer'|'cheaper'|'close'}
 */
export function basketVerdict({ mine, average, alike }) {
  const gap = mine - alike;
  const close = Math.abs(gap) < Math.max(0.5, Math.abs(average) * 0.05);
  if (close || !ratesPrintApart(mine, average) || gap > 0 !== mine > average) return "close";
  return gap > 0 ? "dearer" : "cheaper";
}

/**
 * How many rows the ranked view draws before folding the rest: the ones that
 * carry most of the figure, in a card that has to fit a laptop window whole.
 */
export const RANK_ROWS_SHOWN = 5;

const added = (list) => list.reduce((s, x) => s + x, 0);

/**
 * Amounts as whole euros that add up to `total` as it prints: each rounded
 * down, and what that leaves given to those that lost the most by it. Rounded
 * one by one, five groups and a rent came to 78 € under a 79.
 */
function wholeEuros(amounts, total) {
  // `+ 0`, or a group that fell by nothing prints «−0 €».
  const whole = amounts.map((x) => Math.floor(x) + 0);
  const left = Math.sign(total) * Math.round(Math.abs(total)) - added(whole);
  const lost = amounts.map((x, i) => [x - whole[i], i]).sort((a, b) => b[0] - a[0]);
  for (const [, i] of lost.slice(0, left)) whole[i] += 1;
  return whole;
}

/**
 * `mirror.js#contributions` as the rows the ranked view draws and what the
 * folded ones come to, so the column reaches the sum over it either way. `eur`
 * is what a row prints, folded or not, and `now` less `was` is that same `eur`.
 *
 * A group nobody spends on is no row at all. One group is never folded alone:
 * it takes the line its own name would.
 *
 * @param {Array<{share:number, eurPerMonth:number, spendEur:number}>} ranked  sorted
 * @param {number} [limit]  rows to draw
 * @param {{extra?:number, rentExtra?:number}} [over]  the sum over the list, signed,
 *   and the rent's own part of it
 * @returns {{shown:Array, count:number, rest:{n:number, eur:number}, rentEur:number}}
 */
export function rankedSplit(ranked, limit = RANK_ROWS_SHOWN, { extra, rentExtra = 0 } = {}) {
  const bought = (ranked ?? []).filter((r) => r.share > 0);
  const amounts = [...bought.map((r) => r.eurPerMonth), rentExtra];
  const whole = wholeEuros(amounts, extra ?? added(amounts));
  const rows = bought.map((r, i) => {
    const now = Math.round(r.spendEur);
    return { ...r, eur: whole[i], now, was: now - whole[i] };
  });
  const at = rows.length === limit + 1 ? rows.length : limit;
  const folded = rows.slice(at);
  return {
    shown: rows.slice(0, at),
    count: rows.length,
    rest: { n: folded.length, eur: added(folded.map((r) => r.eur)) },
    rentEur: whole.at(-1),
  };
}

/**
 * Which of the seven pocket verdicts a raise and a real change land in.
 *
 * Decided here rather than in `PocketRow`, which has a sentence for each of the
 * seven, so a unit test can reach the thresholds.
 *
 * The ±1 pp dead zone has three insides on purpose. «Точно» is bound to a
 * figure that prints as 0,0%, the tenth the row shows: beside «−0,3%» it is a
 * false sentence, and «съвсем малко изостава» beside «0,0%» is another. A pay CUT is its own state
 * whatever prices did, because «увеличението е изядено» describes a raise that
 * never happened.
 *
 * @param {number} raisePct   nominal change in take-home, percent
 * @param {number} pocketPct  the same change in real terms, percent
 * @returns {'ahead'|'behind'|'level'|'nearUp'|'nearDn'|'none'|'cut'|'unsaid'}
 */
export function pocketVerdictState(raisePct, pocketPct) {
  if (!Number.isFinite(raisePct) || !Number.isFinite(pocketPct)) return "unsaid";
  if (raisePct === 0) return "none";
  if (raisePct < 0) return "cut";
  if (Math.round(pocketPct * 10) === 0) return "level";
  if (pocketPct >= 1) return "ahead";
  if (pocketPct <= -1) return "behind";
  return pocketPct > 0 ? "nearUp" : "nearDn";
}

/**
 * Which side of a line a share of take-home falls, judged on the whole percent
 * the row prints, so "30%" never stands beside "over the line" or "under" it.
 *
 * A share that prints as the line itself is `at`, and a row treats `at` as not
 * within: every share above the line prints at or over it, so none of them is
 * read as under, and the only shares that move are those within half a point
 * below the line, which move to the stricter side.
 *
 * @param {number} sharePct  e.g. rent or a mortgage payment over net, percent
 * @param {number} linePct
 * @returns {{shown:number, side:'under'|'at'|'over'}}
 */
export function lineVerdict(sharePct, linePct) {
  const shown = Number.isFinite(sharePct) ? Math.round(sharePct) : 0;
  return { shown, side: shown > linePct ? "over" : shown < linePct ? "under" : "at" };
}

/** The conventional rent line `RentRow` draws and `COPY.rentBurdenTxt` names. */
export const RENT_LINE_PCT = 30;

/** `lineVerdict` against the rent line. */
export function rentVerdict(sharePct) {
  return lineVerdict(sharePct, RENT_LINE_PCT);
}

/**
 * What the same life now costs, as an amount and the direction it moved.
 *
 * `extraPerMonth` is signed, and a rise word over a falling basket would print
 * «≈ −12 € повече на месец», so the amount goes out unsigned for the words to
 * carry the sign. Flat inside `divisionRateState`'s band and where the euro
 * rounds to nothing, since «≈ 0 € повече» states a direction no figure on the
 * page has.
 *
 * @param {object} args
 * @param {number} args.ratePct      the headline rate over the chosen window
 * @param {number} args.extraEur     `calc.extra`, signed
 * @returns {{dir: 'up'|'down'|'flat', eur: number} | null}
 */
export function costLine({ ratePct, extraEur }) {
  const state = divisionRateState(ratePct);
  if (state === "unsaid" || !Number.isFinite(extraEur)) return null;
  const eur = Math.abs(extraEur);
  return { dir: state === "flat" || Math.round(eur) === 0 ? "flat" : state, eur };
}

/**
 * Whether Eurostat's published rate and the average basket's print differently.
 *
 * The two differ by the December chain link, and on some months by a rounding
 * no reader can see. A sentence offering to explain the gap is false over two
 * figures that read the same, so it is asked of the digits on screen, and it is
 * false over one figure alone.
 */
export function ratesPrintApart(headlinePct, averagePct) {
  if (!Number.isFinite(headlinePct) || !Number.isFinite(averagePct)) return false;
  return percentSigned(headlinePct, 1, "en") !== percentSigned(averagePct, 1, "en");
}
