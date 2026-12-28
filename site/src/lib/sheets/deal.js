/** `/sdelka/`'s deal on one sheet, either side of it, and the example it sends. */
import { COPY, t } from "../content.js";
import { dateShort, decimalText, euro, integer, number, periodLong } from "../format.js";
import {
  DEAL_EXAMPLE_PRICE,
  dealExample,
  dealLawInForce,
  sellerExample,
  sellerPanel,
} from "../view/deal.js";
import { bankOf } from "../view/lending.js";
import { linesOf, sendable, sheetOf } from "../view/sheet.js";

const PATH = "/sdelka/";

/** Each charge as the receipt names it. */
export const DEAL_LINES = {
  notary: COPY.dealLnNotary,
  notaryDraft: COPY.dealLnNotaryDraft,
  notaryVat: COPY.dealLnNotaryVat,
  registry: COPY.dealLnRegistry,
  transferTax: COPY.dealLnTransferTax,
  transferRelief: COPY.dealLnTransferRelief,
  commission: COPY.dealLnCommission,
  mortgageNotary: COPY.dealLnMortgageNotary,
  mortgageNotaryVat: COPY.dealLnMortgageNotaryVat,
  mortgageRegistry: COPY.dealLnMortgageRegistry,
  incomeTax: COPY.dealLnIncomeTax,
  inheritedTax: COPY.dealLnIncomeTax,
};

/** The texts the charges are read out of, as a citation names them. */
export const DEAL_ACT_NAMES = {
  notaryTariff: COPY.dealActNotaryTariff,
  notaryAct: COPY.dealActNotaryAct,
  registryTariff: COPY.dealActRegistryTariff,
  euroAct: COPY.dealActEuroAct,
  vat: COPY.dealActVat,
  localTax: COPY.dealActLocalTax,
  sofia: COPY.dealActSofia,
  relief: COPY.dealActRelief,
  incomeTax: COPY.dealActIncomeTax,
  incomeTax2009: COPY.dealActIncomeTax2009,
  incomeTaxRate: COPY.dealActIncomeTaxRate,
};

const money = (cents, lang) => euro(cents / 100, lang, 2);
const whole = (eur, lang) => euro(eur, lang);

/** The receipt, line for line, as the page prints it. */
function receiptOf({ buyer, seller }, lang) {
  const { lines, priceCents } = buyer ?? seller;
  const rate = { transferTax: buyer?.transfer.pct };
  const row = (copy, cents, sum) => [t(copy, lang), money(cents, lang), sum];
  return [
    row(COPY.dealRowPrice, priceCents),
    ...lines.map(({ key, cents }) => [
      t(DEAL_LINES[key], lang) + (rate[key] ? ` (${decimalText(rate[key], lang)}%)` : ""),
      money(cents, lang),
    ]),
    ...(buyer
      ? linesOf(
          row(COPY.dealRowCosts, buyer.costsCents, true),
          row(COPY.dealRowTotal, buyer.totalCents, true),
          buyer.loanCents > 0 && row(COPY.dealRowLoan, -buyer.loanCents),
          buyer.loanCents > 0 && row(COPY.dealRowCash, buyer.cashCents, true)
        )
      : [row(COPY.dealRowKept, seller.keptCents, true)]),
  ];
}

const actsOf = ({ buyer, seller }, lang) =>
  [...new Set((buyer ?? seller).lines.flatMap((line) => line.sources))]
    .map((id) => t(DEAL_ACT_NAMES[id], lang))
    .join("; ");

/** What the receipt does not say of a purchase: the loan, and what it is read against. */
function buyerAsked({ buyer, valuation, netSalary, term }, lang) {
  const { mortgage: loan, credit } = buyer;
  return linesOf(
    valuation > 0 && [t(COPY.dealValuationK, lang), whole(valuation, lang)],
    loan && [t(COPY.dealOwnK, lang), money(buyer.downCents, lang)],
    loan?.payment > 0 && [
      t(COPY.dealSheetLoan, lang, {
        t: integer(Math.min(term, credit.limits.maturityMaxYears), lang),
        r: decimalText(credit.ratePct, lang),
      }),
      whole(loan.payment, lang),
    ],
    loan && buyer.hasNet && [t(COPY.dealNetK, lang), whole(netSalary, lang)]
  );
}

/** …and of a sale: when and for how much it was bought, and what the law asks of it. */
function sellerAsked({ sale, day }, lang) {
  const year = day.slice(0, 4);
  if (sale.how === "inherited") {
    return [[t(COPY.dealSheetGot, lang), t(COPY.dealSheetInherited, lang)]];
  }
  const used = Math.max(sale.homesUsed, sale.anyUsed);
  return linesOf(
    [t(COPY.dealAcqDateK, lang), dateShort(sale.acquired, lang)],
    sale.acquisitionPrice !== null && [
      t(COPY.dealAcqPriceK, lang),
      whole(sale.acquisitionPrice, lang),
    ],
    [
      t(COPY.dealSheetHome, lang),
      t(sale.home ? COPY.dealSheetIsHome : COPY.dealSheetNotHome, lang),
    ],
    used > 0 && [t(COPY.dealSheetUsed, lang, { y: year }), integer(used, lang)]
  );
}

/**
 * A deal on one sheet, or null while the page cannot work it out: a sale with no
 * date, or a property that was a gift.
 *
 * @param {object} a
 * @param {ReturnType<typeof import("../view/deal.js").buyerPanel>} a.buyer
 * @param {ReturnType<typeof sellerPanel>} a.seller
 * @param {object} a.sale  what `sellerPanel` was asked
 * @param {number|null} a.valuation
 * @param {number|null} a.netSalary
 * @param {number|null} a.term
 * @param {string} a.day
 * @param {boolean} a.example
 * @param {"bg"|"en"} lang
 * @returns {import("../view/sheet.js").Sheet | null}
 */
export function dealSheet(a, lang) {
  const { buyer, seller, day, example } = a;
  if (!buyer && !seller?.ready) return null;
  const { credit, mortgage: loan } = buyer ?? {};
  const { priceCents, lines } = buyer ?? seller;
  const price = money(priceCents, lang);
  // Off the receipt and not the tick, as on the page: a commission nobody typed
  // is not in the sum, and the line under the figure says so.
  const hasBroker = lines.some((line) => line.key === "commission");
  const [withIt, without] = buyer
    ? [COPY.dealPlusBroker, COPY.dealNoBroker]
    : [COPY.dealSellBroker, COPY.dealSellNoBroker];
  const broker = t(hasBroker ? withIt : without, lang);
  return sheetOf({
    path: PATH,
    lang,
    title: t(buyer ? COPY.dealSheetBuy : COPY.dealSheetSell, lang),
    example,
    value: money(buyer ? buyer.costsCents : seller.keptCents, lang),
    says: buyer
      ? t(COPY.dealBuyOnTopK, lang, { pct: number(buyer.costsPct, 1, lang), broker })
      : t(COPY.dealSellKeptK, lang, { broker }),
    asked: [
      [t(COPY.dealDateK, lang), dateShort(day, lang)],
      ...(buyer ? buyerAsked(a, lang) : sellerAsked(a, lang)),
    ],
    lines: receiptOf(a, lang),
    sources: linesOf(
      actsOf(a, lang),
      loan?.payment > 0 &&
        t(COPY.dealSheetRate, lang, {
          bank: t(bankOf(credit.rateSource), lang),
          p: periodLong(credit.rateRefPeriod, lang),
        })
    ),
    label: t(buyer ? COPY.dealKeptBuy : COPY.dealKeptSell, lang, { price }),
  });
}

/**
 * The deal `/sdelka/` sends: the example of the side that is open, signed today.
 *
 * @param {"buy"|"sell"} side
 * @param {string} today
 * @param {"bg"|"en"} lang
 */
export function dealSent(side, today, lang) {
  const buyer = side === "buy" ? dealExample(today) : null;
  const sale = sellerExample({
    price: DEAL_EXAMPLE_PRICE,
    how: "bought",
    acquisitionPrice: null,
    home: true,
    acquired: "",
    sold: today,
    homesUsed: 0,
    anyUsed: 0,
    commissionPct: null,
  });
  const seller = buyer ? null : sellerPanel(sale);
  const law = dealLawInForce(today);
  return sendable({
    path: PATH,
    // Selling is an address of its own (`fragment.js`); the page opens on buying.
    hash: buyer ? "" : "#sell",
    lang,
    says: buyer
      ? t(COPY.dealSentBuy, lang, {
          price: whole(DEAL_EXAMPLE_PRICE, lang),
          costs: money(buyer.costsCents, lang),
          pct: decimalText(law.transfer.maxPct, lang),
        })
      : t(COPY.dealSentSell, lang, {
          from: whole(sale.acquisitionPrice, lang),
          to: whole(DEAL_EXAMPLE_PRICE, lang),
          n: seller.taxFreeYears,
          tax: money(seller.tax.taxCents, lang),
          kept: money(seller.keptCents, lang),
        }),
    sheet: dealSheet({ buyer, seller, sale, day: today, example: true }, lang),
  });
}
