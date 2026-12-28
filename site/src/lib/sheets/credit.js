/** `/credit/`'s loan on one sheet: the reader's own, and the example it sends. */
import { COPY, HOME, t } from "../content.js";
import { dateLong, euro, integer, number, periodLong } from "../format.js";
import { bankOf } from "../view/lending.js";
import { loanExample, loanRate } from "../view/loan.js";
import { linesOf, sendable, sheetOf } from "../view/sheet.js";

const PATH = "/credit/";
const cents = (x, lang) => euro(x, lang, 2);
const rateShown = (pct, lang) => `${number(pct, 2, lang)}%`;

/** The receipt under the answer, line for line, as the page prints it. */
const receiptOf = (loan, rateRow, lang) => [
  [t(COPY.crdRowLoan, lang), cents(loan.loan, lang)],
  [
    t(COPY.crdRowTerm, lang),
    t(COPY.crdRowTermV, lang, { t: integer(loan.term, lang), n: integer(loan.months, lang) }),
  ],
  [rateRow, rateShown(loan.ratePct, lang)],
  [t(COPY.crdRowPayment, lang), cents(loan.payment, lang), true],
  [t(COPY.crdRowInterest, lang), cents(loan.interest, lang)],
  [t(COPY.crdRowTotal, lang), cents(loan.totalPaid, lang), true],
];

const publishedRate = (basis, lang) => ({
  row: t(COPY.crdRowRatePub, lang, { p: periodLong(basis.rate.refPeriod, lang) }),
  source: t(COPY.crdSheetRate, lang, {
    bank: t(bankOf(basis.rate.source), lang),
    p: periodLong(basis.rate.refPeriod, lang),
  }),
});

/**
 * The loan `/credit/` sends: its worked example at the published rate and the
 * default term, whatever is in the boxes. `view/sheet.js` says why it takes
 * none of them.
 *
 * @param {{price:number|null, period:string|null}|null} home
 * @param {ReturnType<typeof import("../view/credit.js").creditLoanBasis>} basis
 * @param {"bg"|"en"} lang
 */
export function loanSent(home, basis, lang) {
  const example = loanExample(home, {
    ask: "pay",
    amount: null,
    payment: null,
    rate: loanRate(null, basis.rate?.value ?? null),
    termYears: HOME.termDefaultYears,
    netIncome: null,
    price: null,
    limits: basis.limits,
  });
  if (!example) return null;
  const { loan } = example;
  const { row, source } = publishedRate(basis, lang);
  return sendable({
    path: PATH,
    lang,
    says: t(COPY.crdSent, lang, {
      loan: euro(loan.loan, lang),
      t: integer(loan.term, lang),
      pay: cents(loan.payment, lang),
      r: number(loan.ratePct, 2, lang),
      bank: t(bankOf(basis.rate.source), lang),
      p: periodLong(basis.rate.refPeriod, lang),
    }),
    sheet: {
      title: t(COPY.crdSheetPay, lang),
      example: true,
      value: cents(loan.payment, lang),
      says: t(COPY.crdPayK, lang, { t: integer(loan.term, lang) }),
      lines: receiptOf(loan, row, lang),
      sources: [source],
    },
  });
}

/**
 * The reader's loan on one sheet, or the example's while they have typed none.
 *
 * @param {object} a
 * @param {ReturnType<typeof import("../view/loan.js").loanPanel>} a.loan
 * @param {"pay"|"borrow"} a.ask
 * @param {boolean} a.example
 * @param {boolean} a.rateOwn
 * @param {number|null} a.netIncome
 * @param {ReturnType<typeof import("../view/credit.js").creditLoanBasis>} a.basis
 * @param {string|null} [a.limitsFrom]  the day БНБ's limits started
 * @param {"bg"|"en"} lang
 * @returns {import("../view/sheet.js").Sheet | null}
 */
export function loanSheet({ loan, ask, example, rateOwn, netIncome, basis, limitsFrom }, lang) {
  if (loan.missing) return null;
  const { limits } = basis;
  const term = integer(loan.term, lang);
  const value = cents(ask === "pay" ? loan.payment : loan.loan, lang);
  const rate = rateOwn
    ? { row: t(COPY.crdRowRateOwn, lang), source: t(COPY.crdSheetRateOwn, lang) }
    : publishedRate(basis, lang);
  const { share, price } = loan;
  return sheetOf({
    path: PATH,
    lang,
    title: t(ask === "pay" ? COPY.crdSheetPay : COPY.crdSheetBorrow, lang),
    example,
    value,
    says:
      ask === "pay"
        ? t(COPY.crdPayK, lang, { t: term })
        : t(loan.fromNet ? COPY.crdBorrowNetK : COPY.crdBorrowK, lang, {
            pay: cents(loan.payment, lang),
            t: term,
            cap: integer(limits.prudentDstiPct, lang),
          }),
    asked: linesOf(
      share && [t(COPY.crdSheetNet, lang), euro(netIncome, lang)],
      share && [t(COPY.crdSheetShare, lang), `${integer(share.shown, lang)}%`],
      price && !example && [t(COPY.crdPriceK, lang), euro(price.price, lang)],
      price &&
        !example &&
        price.side !== "past" && [t(COPY.crdSheetDown, lang), euro(price.downPayment, lang)]
    ),
    lines: receiptOf(loan, rate.row, lang),
    sources: linesOf(
      rate.source,
      (share || price) &&
        !example &&
        limitsFrom &&
        t(COPY.crdSheetLimits, lang, { d: dateLong(limitsFrom, lang) })
    ),
    label: t(ask === "pay" ? COPY.crdKept : COPY.crdKeptBorrow, lang, {
      loan: euro(loan.loan, lang),
      pay: cents(loan.payment, lang),
      t: term,
      r: number(loan.ratePct, 2, lang),
    }),
  });
}
