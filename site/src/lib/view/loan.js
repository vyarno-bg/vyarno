/**
 * What a loan on the reader's own terms costs them.
 *
 * The calculator at the top of `/credit/`. Every argument is a figure the
 * reader typed or one `view/credit.js#creditLoanBasis` chose for them, and no
 * payload comes in: which published rate and which БНБ limits apply is decided
 * there, where a test holds it to the AAR and the limits of the day, and this
 * module only does the reader's arithmetic with what it is handed.
 *
 * The 30% line and БНБ's ceiling are read out of `limits` rather than
 * accepted, for the reason `view/home.js#mortgagePanel` gives: no caller can
 * draw the reader's share against the regulator's 50% in place of our line.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_loan.mjs`.
 */

import { amortisationByYear, annuityPayment, annuityReverse } from "../mirror.js";
import { clampTerm, termIsUsable } from "./home.js";
import { lineVerdict } from "./results.js";

/**
 * The rises «Ако лихвата се промени» prices the same loan at, in percentage
 * points. Fixed steps of arithmetic, never a forecast (P5): nothing here says
 * the rate will move, or by how much.
 */
export const RATE_STEPS = Object.freeze([1, 2, 3]);

/** A rate the annuity can be priced at: a percentage, 0 up to 100. */
export const rateIsUsable = (pct) => Number.isFinite(pct) && pct >= 0 && pct < 100;

/**
 * The rate the loan is computed at: the reader's own where they typed one the
 * annuity can take, else the published one, else none.
 *
 * @param {number|null} typed  `parsePercent` of the box, null while untouched
 * @param {number|null} published  `creditLoanBasis(...).rate.value`
 * @returns {{pct:number|null, own:boolean}}
 */
export function loanRate(typed, published) {
  if (rateIsUsable(typed)) return { pct: typed, own: true };
  return { pct: rateIsUsable(published) ? published : null, own: false };
}

/**
 * Everything the calculator draws, from one call.
 *
 * `ask` is the question: "pay" reads `amount` and answers with the payment,
 * "borrow" reads `payment` and answers with the loan. Both then describe the
 * same loan, so the receipt, the split and the steps are one shape whichever
 * way it was asked. `missing` names the first box the answer is waiting for.
 *
 * @param {object} a
 * @param {"pay"|"borrow"} a.ask
 * @param {number|null} a.amount      € the reader wants to borrow
 * @param {number|null} a.payment     € a month the reader can carry
 * @param {number|null} a.ratePct     `loanRate(...).pct`
 * @param {number|null} a.termYears
 * @param {number|null} a.netIncome   € a month, optional
 * @param {number|null} a.price       € the home costs, optional
 * @param {{minDownPaymentPct:number, dstiMaxPct:number, maturityMaxYears:number,
 *          prudentDstiPct:number}} a.limits  `creditLoanBasis(...).limits`
 */
export function loanPanel(a) {
  const clamped = clampTerm(a.termYears, a.limits);
  const term = termIsUsable(clamped) ? Math.floor(clamped) : null;
  const typed = a.ask === "borrow" ? a.payment : a.amount;
  const missing = !(typed > 0)
    ? a.ask === "borrow"
      ? "payment"
      : "amount"
    : term === null
      ? "term"
      : !rateIsUsable(a.ratePct)
        ? "rate"
        : null;
  if (missing) return { missing };

  const loan = a.ask === "borrow" ? annuityReverse(a.payment, a.ratePct, term) : a.amount;
  const payment = a.ask === "borrow" ? a.payment : annuityPayment(loan, a.ratePct, term);
  const months = term * 12;
  return {
    missing: null,
    loan,
    payment,
    ratePct: a.ratePct,
    term,
    termCut: Number.isFinite(a.termYears) && a.termYears > clamped,
    months,
    totalPaid: payment * months,
    interest: payment * months - loan,
    years: amortisationByYear(loan, a.ratePct, term),
    share: shareOfNet(payment, a.netIncome, a.limits),
    price: againstPrice(loan, a.price, a.limits),
    steps: RATE_STEPS.map((plus) => {
      const pay = annuityPayment(loan, a.ratePct + plus, term);
      return { plus, ratePct: a.ratePct + plus, payment: pay, more: pay - payment };
    }),
  };
}

/**
 * The payment as a share of net income, against our line and БНБ's ceiling.
 *
 * Which side of each it is on is read off the share as printed
 * (`view/results.js#lineVerdict`), so «30%» never sits beside "over". The
 * scale runs ten points past the share or the ceiling, whichever is further,
 * and never short of 60%, so both lines are always on it and a share over the
 * top is drawn, not clipped.
 */
function shareOfNet(payment, net, limits) {
  if (!(net > 0)) return null;
  const pct = (100 * payment) / net;
  const linePct = limits?.prudentDstiPct ?? 30;
  const ceilingPct = limits?.dstiMaxPct ?? 50;
  const verdict = lineVerdict(pct, linePct);
  return {
    pct,
    shown: verdict.shown,
    side: verdict.side,
    overCeiling: verdict.shown > ceilingPct,
    linePct,
    ceilingPct,
    lineEur: (net * linePct) / 100,
    scaleMax: Math.max(60, Math.ceil((Math.max(verdict.shown, ceilingPct) + 10) / 10) * 10),
  };
}

/**
 * The loan against the price: its share of it beside the most БНБ lets a bank
 * lend, and the down payment that leaves beside the least it may take.
 *
 * The side is decided in whole euros of down payment, and the share is printed
 * with as many decimals as it takes not to read as the limit when it is not.
 */
function againstPrice(loan, price, limits) {
  if (!(price > 0)) return null;
  const minDownPct = limits?.minDownPaymentPct ?? 15;
  const maxLtvPct = 100 - minDownPct;
  const ltvPct = (100 * loan) / price;
  const downPayment = price - loan;
  const minDown = (price * minDownPct) / 100;
  const short = Math.round(minDown - downPayment);
  const side = short > 0 ? "over" : short < 0 ? "under" : "at";
  let digits = 0;
  while (side !== "at" && digits < 2 && Number(ltvPct.toFixed(digits)) === maxLtvPct) digits++;
  return { price, ltvPct, ltvDigits: digits, maxLtvPct, side, downPayment, minDown, short };
}
