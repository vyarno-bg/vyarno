/**
 * What the results card claims about a reader's own year.
 *
 * The headline is Eurostat's all-items figure verbatim and never Σ(w·r) over
 * the divisions — the two differ by the chain link, so a card that derives it
 * prints a rate no publisher stands behind. `headlineRate` therefore takes
 * only the headline payload: there is no parameter to hand it the categories
 * through. Savings are deflated by the published all-items index rather than
 * by the reader's basket, and the ranked column has to add up to what the
 * sentence above it promises with the folded tail included.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_results.mjs`; `docs/site.md` §"`src/lib/view/` — one
 * module per subject" says which one a new derived value goes in.
 */

import {
  allItemsCumulativeSince2020,
  cashErosion,
  officialCumulativeSince2020,
  rateFor,
} from "../mirror.js";
import { percentSigned } from "../format.js";
import { allItemsIndexQuery, divisionRateState } from "./basket.js";

/**
 * Eurostat's official all-items 12-month rate, exactly as published.
 *
 * This function takes the headline payload and nothing else, on purpose: it
 * physically cannot be handed the category list and quietly become Σ(w·r).
 * The two differ by the December chain link (docs/math.md §"Two
 * reconciliations") — 0.16 pp apart in one month and 0.02 pp in another — so
 * the strip carries the official figure whichever way that gap happens to fall.
 *
 * @param {{headline_rate_pct?: number} | null | undefined} payload
 * @returns {number}
 */
export function headlineRate(payload) {
  const v = payload?.headline_rate_pct;
  return Number.isFinite(v) ? v : 0;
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
 * **The PROSE over them is what this exists for.** The gap Σ(w·r) − headline is
 * ~0.16 pp when the two describe one month, which is the January re-weighting
 * and the December chain link and nothing else. During the flash it is several
 * times that and the extra is the month, so a paragraph explaining the whole
 * difference as the re-weighting is false exactly when a reader is most likely
 * to stop and check — the same failure `COPY.explainSameMonth` would be. Static
 * copy cannot be right in both states, so both surfaces branch here rather than
 * each carrying its own comparison to keep in step.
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
 * The two differ by ~1.9 pp over this span — 39.9% vs 41.8% today — and only
 * the first is a figure Eurostat publishes.
 *
 * **`basis` is returned, and the copy must follow it.** The fallback is a
 * legitimate number but a different one, so it must not inherit the sentence
 * that calls the figure Eurostat's. Labelling our reconstruction as the
 * official rate is the exact defect this function was changed to fix; a silent
 * fallback would reintroduce it whenever the payload degraded.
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
 * Which basket `off` is at a since-anchor, and Eurostat's all-items change over
 * the same window. Today's weights carried back past the December they are
 * chained to part from Eurostat's re-weighted index (docs/math.md §"Two
 * since-2020 cumulatives"). `allItems` is null where its link could not return
 * the digits: another month, another base, or no such December.
 *
 * @param {object} args
 * @param {object|null} args.headline  published hicp_headline.json
 * @param {Array} args.categories      published hicp_categories.json entries
 * @param {'y1'|number} args.anchor
 * @returns {null | {reweighted:boolean, allItems: null | {pct:number, url:string}}}
 */
export function averageBasketSince({ headline, categories, anchor }) {
  const rows = categories ?? [];
  const month = rows[0]?.latest_index?.time;
  if (anchor === "y1" || !month) return null;
  const reweighted = Number(anchor) < Number(month.slice(0, 4)) - 1;
  const base = headline?.index_by_year?.[String(anchor)];
  const sameWindow =
    base > 0 &&
    Number.isFinite(headline.latest_index?.value) &&
    headline.latest_index.time === month &&
    rows.every((r) => r?.latest_index?.time === month);
  const sameBase = rows.every((r) => r?.index_base_year === headline?.index_base_year);
  const url = sameWindow && sameBase ? allItemsIndexQuery(rows) : "";
  return { reweighted, allItems: url ? { pct: rateFor(headline, anchor), url } : null };
}

/**
 * How many rows the ranked view draws before folding the rest: the ones that
 * carry most of the figure, in a card that has to fit a laptop window whole.
 */
export const RANK_ROWS_SHOWN = 5;

/**
 * Split `mirror.js#contributions` output into the rows the ranked view draws
 * and one remainder, such that the two together still sum to π.
 *
 * The lead sentence over that list says the rows add up to exactly the user's
 * number, and `contributions` makes that true of all of them: Σ contributionPp
 * === π, exactly. The list is capped for readability, though —
 * and on the default Bulgarian basket twelve divisions score above the
 * rendering threshold, so the visible column summed to 5.1 points against a
 * stated 5.4. The sentence was false on screen while every formula behind it
 * was right (docs/site.md §"A correct formula fed the wrong number" rule 4).
 *
 * So the remainder is returned rather than dropped, and it is computed from
 * the WHOLE list minus what is shown — not from the rows that happened to
 * clear the per-row display threshold. A row too small to draw still carries
 * points, and they belong in the total or the identity breaks again.
 *
 * @param {Array<{contributionPp:number}>} ranked  contributions(), sorted
 * @param {number} [limit]  rows to draw
 * @returns {{shown:Array, restN:number, restPp:number}}
 */
export function rankedSplit(ranked, limit = RANK_ROWS_SHOWN) {
  const rows = ranked ?? [];
  const shown = rows.filter((r) => Math.abs(r.contributionPp) >= 0.005).slice(0, limit);
  const total = rows.reduce((s, r) => s + r.contributionPp, 0);
  const drawn = shown.reduce((s, r) => s + r.contributionPp, 0);
  return { shown, restN: rows.length - shown.length, restPp: total - drawn };
}

/**
 * Which of the seven pocket verdicts a raise and a real change land in.
 *
 * Decided here rather than in `PocketRow`, which has a sentence for each of the
 * seven, so a unit test can reach the thresholds.
 *
 * The ±1 pp dead zone has three insides on purpose. «Точно» is bound to
 * `pocket === 0` and nothing else: printed beside a figure reading «−0,3%» it
 * is a false sentence over correct arithmetic. A pay CUT is its own state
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
  if (pocketPct >= 1) return "ahead";
  if (pocketPct <= -1) return "behind";
  if (pocketPct === 0) return "level";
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
 * figures that read the same, so it is asked of the digits on screen.
 */
export function ratesPrintApart(headlinePct, averagePct) {
  return percentSigned(headlinePct, 1, "en") !== percentSigned(averagePct, 1, "en");
}
