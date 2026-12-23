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
 * Its kind goes with where it came from, decided here and nowhere else: the
 * published average is effective and a rate from the reader's offer is the
 * contract's nominal one (`mirror.js#monthlyRate`).
 *
 * @param {number|null} typed  `parsePercent` of the box, null while untouched
 * @param {number|null} published  `creditLoanBasis(...).rate.value`
 * @returns {{pct:number|null, own:boolean, basis:"effective"|"nominal"}}
 */
export function loanRate(typed, published) {
  if (rateIsUsable(typed)) return { pct: typed, own: true, basis: "nominal" };
  return { pct: rateIsUsable(published) ? published : null, own: false, basis: "effective" };
}

/** A bank charges cents, so a payment is cents before anything is worked from it. */
const roundToCent = (eur) => Math.round(eur * 100) / 100;

/**
 * Everything the calculator draws, from one call.
 *
 * `ask` is the question: "pay" reads `amount` and answers with the payment,
 * "borrow" reads `payment` and answers with the loan. Both then describe the
 * same loan, so the receipt, the split and the steps are one shape whichever
 * way it was asked. `missing` names the first box the answer is waiting for.
 *
 * The payment is rounded once and the total, the interest and every step's
 * difference are taken from the rounded one, or under two printed payments
 * stands a difference that is not theirs.
 *
 * Asked how much they can borrow, a reader who gives their pay and no payment,
 * or one of nought, is answered at the payment our 30% line leaves them, and
 * `fromNet` says so.
 *
 * @param {object} a
 * @param {"pay"|"borrow"} a.ask
 * @param {number|null} a.amount      € the reader wants to borrow
 * @param {number|null} a.payment     € a month the reader can carry; null for
 *   an empty box only, NaN for one that holds something else
 * @param {{pct:number|null, basis:"effective"|"nominal"}} a.rate  `loanRate(...)`,
 *   whole, so the rate never reaches the annuity without its kind
 * @param {number|null} a.termYears
 * @param {number|null} a.netIncome   € a month, optional
 * @param {number|null} a.price       € the home costs, optional
 * @param {{minDownPaymentPct:number, dstiMaxPct:number, maturityMaxYears:number,
 *          prudentDstiPct:number}} a.limits  `creditLoanBasis(...).limits`
 */
export function loanPanel(a) {
  const clamped = clampTerm(a.termYears, a.limits);
  const term = termIsUsable(clamped) ? Math.floor(clamped) : null;
  const fromNet = a.ask === "borrow" && (a.payment ?? 0) === 0 && a.netIncome > 0;
  const carried = fromNet ? (a.netIncome * linePctOf(a.limits)) / 100 : a.payment;
  const typed = a.ask === "borrow" ? roundToCent(carried) : a.amount;
  const { pct, basis } = a.rate ?? {};
  const missing = !(typed > 0)
    ? a.ask === "borrow"
      ? "payment"
      : "amount"
    : term === null
      ? "term"
      : !rateIsUsable(pct)
        ? "rate"
        : null;
  if (missing) return { missing };

  const loan = a.ask === "borrow" ? roundToCent(annuityReverse(typed, pct, term, basis)) : typed;
  const payment = a.ask === "borrow" ? typed : roundToCent(annuityPayment(loan, pct, term, basis));
  const months = term * 12;
  // At 0% the payment rounds down to the cent, and nobody gives back less than
  // they took: the last payment makes up the difference.
  const totalPaid = Math.max(payment * months, loan);
  const years = amortisationByYear(loan, pct, term, basis);
  return {
    missing: null,
    fromNet,
    loan,
    payment,
    ratePct: pct,
    basis,
    term,
    termCut: Number.isFinite(a.termYears) && a.termYears > clamped,
    months,
    totalPaid,
    interest: totalPaid - loan,
    years,
    // What a year of payments comes to, before the cent: a loan of a euro has
    // a year of it to draw and a monthly payment of 0,00 €.
    aYear: years[0].interest + years[0].principal,
    share: shareOfNet(payment, a.netIncome, a.limits),
    price: againstPrice(loan, a.price, a.limits),
    steps: RATE_STEPS.map((plus) => {
      const pay = roundToCent(annuityPayment(loan, pct + plus, term, basis));
      const more = pay - payment;
      return { plus, ratePct: pct + plus, payment: pay, more, moreInAll: more * months };
    }),
  };
}

/**
 * The loan the answer shows while the boxes are empty: the average home sold
 * in the newest published quarter, bought with the least down payment БНБ
 * lets a bank take. In whole euros, so a reader who types the example's sum is
 * given the example's answer.
 *
 * Null once the reader has answered, and for a box that holds something the
 * page could not read, which is an answer too: an example under it would look
 * like that figure priced. A zero is not one. It has no loan in it, the note
 * under its box says so, and taking the example away would empty the page.
 *
 * @param {{price:number|null, period:string|null}|null} home  the average sale,
 *   as `scripts/loan-example.mjs` reads it at build
 * @param {object} a  the calculator's own arguments; what it asks for is
 *   replaced, and the rate, the term and the limits stay the page's
 */
export function loanExample(home, a) {
  const boxes = a.ask === "borrow" ? [a.payment, a.netIncome] : [a.amount];
  const answered = boxes.some((value) => value !== null && value !== 0);
  if (answered || !(home?.price > 0) || !home.period) return null;
  const price = Math.round(home.price);
  const minDownPct = a.limits?.minDownPaymentPct ?? 15;
  const amount = Math.round(price * (1 - minDownPct / 100));
  const loan = loanPanel({ ...a, ask: "pay", amount, netIncome: null, price });
  return loan.missing ? null : { price, period: home.period, minDownPct, loan };
}

/** Our line on what a payment may take of net pay, never БНБ's. */
const linePctOf = (limits) => limits?.prudentDstiPct ?? 30;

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
  const linePct = linePctOf(limits);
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
 * "past" is a loan over the whole price, where there is no down payment and so
 * nothing for it to be short of.
 */
function againstPrice(loan, price, limits) {
  if (!(price > 0)) return null;
  const minDownPct = limits?.minDownPaymentPct ?? 15;
  const maxLtvPct = 100 - minDownPct;
  const ltvPct = (100 * loan) / price;
  const downPayment = price - loan;
  const minDown = (price * minDownPct) / 100;
  const short = Math.round(minDown - downPayment);
  const side = loan > price ? "past" : short > 0 ? "over" : short < 0 ? "under" : "at";
  let digits = 0;
  while (side !== "at" && digits < 2 && Number(ltvPct.toFixed(digits)) === maxLtvPct) digits++;
  return {
    price,
    ltvPct,
    ltvDigits: digits,
    maxLtvPct,
    maxLoan: price - minDown,
    side,
    downPayment,
    minDown,
    short,
  };
}
