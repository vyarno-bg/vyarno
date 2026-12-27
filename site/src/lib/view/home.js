/**
 * What a home costs the reader who is buying one.
 *
 * Every input the annuity takes is a wrong number waiting to be plausible, so
 * the signatures refuse the wrong ones rather than being tested against them:
 * `mortgagePanel` reads the down payment, the maturity ceiling and both DSTI
 * figures out of the published БНБ limits instead of accepting them, so no
 * caller can quote a 0%-down loan or adopt the regulator's 50% line in place
 * of our 30% one. The rate it amortises is the AAR — the APRC is for comparing
 * offers, and compounding its fees monthly overstates the payment
 * (`docs/math.md` §"Which rate goes into the annuity").
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_home.mjs`; `docs/site.md` §"`src/lib/view/` — one
 * module per subject" says which one a new derived value goes in.
 */

import { HOME } from "../content.js";
import { mortgageLendingLimits } from "../data.js";
import { annuityPayment, annuityReverse } from "../mirror.js";
import { lawDay } from "./freshness.js";
import { lineVerdict } from "./results.js";

/** Past this a size is a price typed into the wrong box, not a home. */
export const MAX_HOME_M2 = 1000;

/** The size a home is priced at: 0 for an empty box and for one past the limit. */
export const homeArea = (m2) => (m2 > 0 && m2 <= MAX_HOME_M2 ? m2 : 0);

/**
 * The total asking price the mortgage math runs on.
 *
 * "auto" → имот.bg's median for the reader's own град × the size they picked.
 * "manual" → the price they typed for a home they already found.
 *
 * With no €/m² behind the reader's city there is no price: zero, which every
 * consumer already gates on, and the row says what it is waiting for.
 *
 * @param {{priceMode:string, manualPrice:number, eurPerM2:number, m2:number}} args
 * @returns {number}
 */
export function homePriceFor({ priceMode, manualPrice, eurPerM2, m2 }) {
  if (priceMode === "manual" && manualPrice > 0) return manualPrice;
  return (eurPerM2 || 0) * (m2 || 0);
}

/**
 * The €/m² the price on screen is actually built from, and whose it is.
 *
 * **The sentence quotes a per-square-metre figure in the same breath as the
 * total, so the two have to be the same number.** They were not in manual
 * mode: «70 м² в София ≈ €200 000 (≈2501€/м², медиана)» over a price the
 * reader typed, where 200 000 ÷ 70 is 2857. Both figures were real and the
 * bracket explained the other one — имот.bg's median, captioned as the basis of
 * a price имот.bg had nothing to do with.
 *
 * Same shape as `homePriceFor`, and it takes the same arguments so the two
 * cannot answer about different prices. `isOwn` is a fact rather than a word;
 * the component picks the words.
 *
 * @param {{priceMode:string, manualPrice:number, eurPerM2:number, m2:number}} args
 * @returns {{eurPerM2:number, isOwn:boolean}}
 */
export function homePriceBasis({ priceMode, manualPrice, eurPerM2, m2 }) {
  if (priceMode === "manual" && manualPrice > 0) {
    return { eurPerM2: m2 > 0 ? manualPrice / m2 : 0, isOwn: true };
  }
  return { eurPerM2: eurPerM2 || 0, isOwn: false };
}

const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/**
 * `mortgage.json` with the БНБ limits that bind on `today`, in its own shape.
 *
 * A Governing Council decision is announced weeks before it applies, and the
 * payload carries the limits in force when it was built with the announced
 * set under `lending_limits.next`. Waiting for a refresh to swap them would
 * quote a down payment no bank may accept from the decision's day until БНБ
 * next let a runner in, so the reader's date in Sofia picks, and every caller
 * passes the result where it passed the payload.
 *
 * @param {object|null} mortgage  data.mortgage, unmodified
 * @param {string} today  `view/freshness.js#sofiaDay`, "" at build (`lawDay`)
 * @returns {object|null}
 */
export function mortgageInForce(mortgage, today) {
  const next = mortgage?.lending_limits?.next;
  const day = lawDay(mortgage, today);
  if (!next || !day || !isDay(next.effective_from)) return mortgage ?? null;
  if (next.effective_from > day) return mortgage;
  return { ...mortgage, lending_limits: next };
}

/**
 * The offline row for `today`: the newest whose day has come, else the first.
 *
 * @param {Array<{from:string}>} rows  `content.js#HOME.lendingLimits`, oldest first
 * @param {string} today  `view/freshness.js#sofiaDay`
 */
export function offlineLendingLimits(rows, today) {
  const come = isDay(today) ? rows.filter((r) => r.from <= today) : [];
  return come.at(-1) ?? rows[0];
}

/**
 * The БНБ limits a loan signed on `day` is bound by, from the payload when one
 * arrived and from `HOME.lendingLimits` when none did. The one choice every
 * page that prices a loan makes, so `/sdelka/` and `/credit/` cannot disagree
 * about the down payment on the same day.
 *
 * @param {object|null} mortgage  data.mortgage, unmodified
 * @param {string} day  ISO day in Sofia, "" when there is no reader
 */
export function lendingLimitsOn(mortgage, day) {
  return mortgageLendingLimits(
    mortgageInForce(mortgage, day),
    offlineLendingLimits(HOME.lendingLimits, day)
  );
}

/**
 * The БНБ decision that is announced and not yet in force, as the limits it
 * moves: each with today's figure beside the coming one.
 *
 * Null when nothing is dated ahead, and when the set ahead moves none of the
 * three limits a reader meets here. A household saving for a down payment is
 * planning a purchase months out, and the figure it is saving towards is the
 * one in force on that day, which is why this is said before the day comes.
 *
 * At build the day is the build's own (`lawDay`), as it is for the limits in
 * force, so the served page says what follows them until it has come.
 *
 * @param {object|null} mortgage  data.mortgage, unmodified
 * @param {string} today  `view/freshness.js#sofiaDay`, "" at build
 * @returns {null|{effectiveFrom:string, sourceUrl:string,
 *                 changes:Array<{limit:"down"|"dsti"|"term", now:number, next:number}>}}
 */
export function lendingLimitsAhead(mortgage, today) {
  const now = mortgage?.lending_limits;
  const next = now?.next;
  const day = lawDay(mortgage, today);
  if (!next || !day || !isDay(next.effective_from)) return null;
  if (next.effective_from <= day) return null;
  const changes = [
    ["down", "min_down_payment_pct"],
    ["dsti", "dsti_max_pct"],
    ["term", "maturity_max_years"],
  ]
    .map(([limit, key]) => ({ limit, now: now[key], next: next[key] }))
    .filter((c) => Number.isFinite(c.now) && Number.isFinite(c.next) && c.now !== c.next);
  if (!changes.length) return null;
  return {
    effectiveFrom: next.effective_from,
    sourceUrl: typeof next.source_url === "string" ? next.source_url : "",
    changes,
  };
}

/**
 * The own money a home takes under the limits `lendingLimitsAhead` announces:
 * the same price at the coming share, and the day it starts.
 *
 * Null on every ordinary day, for a decision that leaves the down payment
 * alone, and with no price, so a surface that states today's sum states this
 * one beside it and drops it by itself when the day comes.
 *
 * @param {number|null} price  the home's price, in euro
 * @param {ReturnType<typeof lendingLimitsAhead>} ahead
 * @returns {null|{from:string, pct:number, eur:number, nowEur:number, sourceUrl:string}}
 */
export function downPaymentAhead(price, ahead) {
  const down = ahead?.changes.find((c) => c.limit === "down");
  if (!down || !Number.isFinite(price) || price <= 0) return null;
  return {
    from: ahead.effectiveFrom,
    pct: down.next,
    eur: (price * down.next) / 100,
    nowEur: (price * down.now) / 100,
    sourceUrl: ahead.sourceUrl,
  };
}

/**
 * Clamp the term to the BNB maturity ceiling.
 *
 * The input's `max` stops the spinner but not a typed or restored value, and
 * quoting a payment over a term no BG bank can legally originate would be a
 * made-up number.
 *
 * An emptied box comes back as it went in. The clamp is written back into the
 * bound field, and `Math.min(null, 30)` is 0: a «0» under the cursor of a
 * reader clearing the term to retype it.
 *
 * @param {number|null} termYears
 * @param {{maturityMaxYears:number}} limits
 * @returns {number|null}
 */
export function clampTerm(termYears, limits) {
  if (termYears === null || Number.isNaN(termYears)) return termYears;
  const max = limits?.maturityMaxYears ?? 30;
  return Math.min(termYears, max);
}

/**
 * Whether the term is one a payment can be quoted over.
 *
 * The box's `min` stops the spinner and nothing else, so a cleared, zero or
 * negative term reaches the annuity: an infinite payment, or a negative one
 * that sits "under the line". The box steps in whole years,
 * so anything short of one is a keystroke on the way to a term.
 *
 * @param {number|null} termYears
 * @returns {boolean}
 */
export function termIsUsable(termYears) {
  return typeof termYears === "number" && Number.isFinite(termYears) && termYears >= 1;
}

/**
 * Everything the home result row shows, from one call.
 *
 * `ratePct` is the **AAR** — the annualised agreed rate on new business. It is
 * the interest rate, and the annuity needs an interest rate. The APRC
 * (`mortgage.json → new_business.aprc`) folds fees into an annualised figure
 * and belongs beside the rate as "what it really costs", never inside this
 * formula: at 2026-05's 2.43% AAR vs 2.77% APRC it would overstate a €148,810
 * payment by ~€24/month, which no sanity band would catch. See docs/math.md
 * §"Which rate goes into the annuity", and
 * docs/data-sources.md §"A plausible number is not a verified number".
 *
 * The down payment and both DSTI figures are read out of `limits` (published
 * in `mortgage.json → lending_limits`) rather than accepted as arguments, so a
 * caller cannot pass 0% down or quietly adopt the regulator's 50% ceiling in
 * place of our 30% line. `ownMoney` is the reader's, and only ever makes the
 * loan smaller than the least down payment does.
 *
 * @param {object} args
 * @param {number} args.price        total asking price
 * @param {number|null} args.ratePct  the AAR, annual percent, or the reader's own;
 *   null where no rate was published or typed
 * @param {"effective"|"nominal"} [args.rateBasis]  which of the two it is, from
 *   `view/loan.js#loanRate`: a contract's rate is a twelfth of itself a month
 * @param {number} args.termYears
 * @param {number|null} [args.ownMoney]  what the reader puts towards the price
 * @param {number} args.netSalary    monthly NET take-home
 * @param {number} args.eurPerM2     for the "what could I afford" size
 * @param {{minDownPaymentPct:number, prudentDstiPct:number, maturityMaxYears:number}} args.limits
 * `capVerdict` is the side of the line the row states, decided on the share it
 * prints (`view/results.js#lineVerdict`), with the decimals the euro gap needs:
 * whole euros unless that prints a €0 beside "over" or "under". `onLine` is a
 * share printed as the line with a gap printed as €0, which needs no direction.
 *
 * @returns {{rateMissing:boolean, termMissing:boolean, downPaymentPct:number,
 *            downPayment:number, loan:number, payment:number, sharePct:number,
 *            capPct:number, capEur:number, capGap:number, overCap:boolean,
 *            maxLoan:number, maxPrice:number, maxM2:number,
 *            capVerdict:{shown:number, side:string, gapDigits:number, onLine:boolean}}}
 */
export function mortgagePanel({
  price,
  ratePct,
  rateBasis = "effective",
  termYears,
  ownMoney = null,
  netSalary,
  eurPerM2,
  limits,
}) {
  const downPaymentPct = limits?.minDownPaymentPct ?? 15;
  const capPct = limits?.prudentDstiPct ?? 30;
  const term = clampTerm(termYears, limits);
  // Zeros rather than a verdict: every figure below the loan is a function of
  // both, and the row says which one it is waiting for. A missing rate handed
  // to the annuity is a loan at 0%.
  const rateMissing = !Number.isFinite(ratePct);
  const termMissing = !termIsUsable(term);
  const unpriced = rateMissing || termMissing;

  const loanFraction = 1 - downPaymentPct / 100;
  const loan = Math.max(0, Math.min(price * loanFraction, price - (ownMoney ?? 0)));
  const payment = unpriced ? 0 : annuityPayment(loan, ratePct, term, rateBasis);
  const sharePct = netSalary > 0 ? (100 * payment) / netSalary : 0;

  const capEur = Math.max(0, netSalary) * (capPct / 100);
  const maxLoan = unpriced ? 0 : annuityReverse(capEur, ratePct, term, rateBasis);
  const maxPrice = loanFraction > 0 ? maxLoan / loanFraction : 0;
  const capGap = unpriced ? 0 : payment - capEur;
  const verdict = lineVerdict(sharePct, capPct);
  const gapIsZero = Math.round(Math.abs(capGap)) === 0;

  return {
    rateMissing,
    termMissing,
    downPaymentPct,
    downPayment: Math.max(0, price) - loan,
    loan,
    payment,
    sharePct,
    capPct,
    capEur,
    capGap,
    overCap: !unpriced && payment > capEur,
    maxLoan,
    maxPrice,
    maxM2: eurPerM2 > 0 ? maxPrice / eurPerM2 : 0,
    capVerdict: {
      ...verdict,
      gapDigits: verdict.side !== "at" && gapIsZero ? 2 : 0,
      onLine: verdict.side === "at" && gapIsZero,
    },
  };
}
