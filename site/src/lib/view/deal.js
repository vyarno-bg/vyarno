/**
 * What a property deal costs each side, on the day it is signed.
 *
 * The formulas are `mirror.js`'s DEAL block and the figures are
 * `deal-law.js`'s. What is decided here is which goes in: the base every fee
 * is charged on is the higher of the price and the tax valuation, the rows are
 * the ones in force on the DEAL's date rather than today's, and a loan is the
 * one `view/home.js#mortgagePanel` prices, so the down payment, the AAR and
 * the 30% line are the calculator's own and cannot be re-argued on this page.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_deal.mjs`.
 */

import {
  buyerCosts,
  bgnToEurCents,
  firstDayPastYears,
  notaryTariffEur,
  saleExemption,
  saleTax,
  sellerKeeps,
  toCents,
} from "../mirror.js";
import {
  BGN_PER_EUR,
  DEAL_LAW_READ,
  EURO_ACT,
  NOTARY_ACT,
  NOTARY_TARIFF,
  REGISTRY_TARIFF,
  SALE_INCOME_TAX,
  TRANSFER_TAX,
  VAT,
  YOUNG_FAMILY_RELIEF,
} from "../deal-law.js";
import { mortgageDefaultRate } from "../data.js";
import { lendingLimitsAhead, lendingLimitsOn, mortgagePanel } from "./home.js";
import { rateIsUsable } from "./loan.js";

const isDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/**
 * The law a deal signed on `day` is priced by, every lev figure already in
 * euro. `day` "" is the build, which has no deal: it gets the rows that bind
 * without a date, and no чл. 47а, which only a date can switch on.
 *
 * @param {string} day  ISO day in Sofia, or ""
 */
export function dealLawInForce(day) {
  const relief = isDay(day) && day >= YOUNG_FAMILY_RELIEF.from;
  return {
    notary: notaryTariffEur(NOTARY_TARIFF, BGN_PER_EUR),
    registry: {
      rateMilli: REGISTRY_TARIFF.rateMilli,
      minCents: bgnToEurCents(REGISTRY_TARIFF.minSt, BGN_PER_EUR),
    },
    vatPct: VAT.pct,
    transfer: TRANSFER_TAX,
    relief: relief ? YOUNG_FAMILY_RELIEF : null,
    reliefFrom: YOUNG_FAMILY_RELIEF.from,
    sale: SALE_INCOME_TAX,
  };
}

/**
 * The notary table as «Как е сметнато» prints it: every row in euro beside
 * the lev figure it was converted from, so a reader can hold one against the
 * gazette. The registry's floor goes with it for the same reason.
 */
export function dealTariffTable() {
  const eur = notaryTariffEur(NOTARY_TARIFF, BGN_PER_EUR);
  return {
    rows: NOTARY_TARIFF.brackets.map((b, i) => ({
      overSt: b.overSt,
      fixedSt: b.fixedSt,
      rateMilli: b.rateMilli,
      overCents: eur.brackets[i].overCents,
      fixedCents: eur.brackets[i].fixedCents,
    })),
    capSt: NOTARY_TARIFF.capSt,
    capCents: eur.capCents,
    registryMinSt: REGISTRY_TARIFF.minSt,
    registryMinCents: bgnToEurCents(REGISTRY_TARIFF.minSt, BGN_PER_EUR),
    bgnPerEur: BGN_PER_EUR.bgn / BGN_PER_EUR.eur,
    read: DEAL_LAW_READ,
  };
}

/**
 * The day three pickers name, or "" until they name a real one. A 31 February
 * is no day at all, and pricing it as 3 March would date the deal to a
 * different set of rows than the one the reader chose.
 *
 * @param {{y: string|number, m: string|number, d: string|number}} parts
 */
export function dayOf({ y, m, d }) {
  const [yy, mm, dd] = [y, m, d].map(Number);
  if (![yy, mm, dd].every(Number.isInteger) || yy < 1 || mm < 1 || dd < 1) return "";
  const at = new Date(Date.UTC(yy, mm - 1, dd));
  if (at.getUTCFullYear() !== yy || at.getUTCMonth() !== mm - 1 || at.getUTCDate() !== dd)
    return "";
  return at.toISOString().slice(0, 10);
}

/**
 * Every text a figure on the page was computed from, by a short name the
 * component labels. Constants, because the acts are; `deal-law.js` says which
 * gazette issue each one is.
 */
export const DEAL_ACTS = Object.freeze({
  notaryTariff: NOTARY_TARIFF.url,
  notaryAct: NOTARY_ACT.url,
  registryTariff: REGISTRY_TARIFF.url,
  euroAct: EURO_ACT.url,
  vat: VAT.url,
  localTax: TRANSFER_TAX.url,
  sofia: TRANSFER_TAX.sofia.url,
  relief: YOUNG_FAMILY_RELIEF.url,
  incomeTax: SALE_INCOME_TAX.originalUrl,
  incomeTax2009: SALE_INCOME_TAX.url,
  incomeTaxRate: SALE_INCOME_TAX.rateUrl,
});

/**
 * Which of those each receipt line was computed from, so the tap beside a
 * figure opens its own text. The base the notary and the tax are charged on is
 * ЗННД's, so those lines carry the act as well as the tariff.
 */
export const DEAL_LINE_SOURCES = Object.freeze({
  notary: ["notaryTariff", "notaryAct", "euroAct"],
  notaryDraft: ["notaryTariff"],
  notaryVat: ["vat"],
  registry: ["registryTariff", "euroAct"],
  transferTax: ["localTax", "sofia"],
  transferRelief: ["relief"],
  commission: [],
  mortgageNotary: ["notaryTariff", "notaryAct"],
  mortgageNotaryVat: ["vat"],
  mortgageRegistry: ["registryTariff"],
  incomeTax: ["incomeTax", "incomeTax2009", "incomeTaxRate"],
  inheritedTax: ["incomeTax"],
});

/**
 * The loan a deal signed on `day` can have: the AAR the calculator amortises
 * and the БНБ limits that bind on THAT day, not today. A buyer signing after a
 * decision applies gets the down payment the bank must then ask for.
 *
 * `ratePct` is null while no published rate has loaded, and then there is no
 * payment to print: one worked at a rate of ours would read as the market's.
 *
 * @param {object|null} mortgage  data.mortgage, unmodified
 * @param {string} day
 */
export function dealMortgage(mortgage, day) {
  const rate = mortgageDefaultRate(mortgage);
  const tier = { new_business: "new_business", outstanding_stock: "outstanding_stock" }[rate.label];
  return {
    ratePct: tier ? rate.pct : null,
    rateLabel: tier ?? null,
    rateRefPeriod: rate.refPeriod,
    rateSource: rate.source,
    rateUrl: tier ? (mortgage?.[tier]?.source_url ?? null) : null,
    limits: lendingLimitsOn(mortgage, day),
    limitsAhead: lendingLimitsAhead(mortgage, day),
  };
}

/**
 * A percentage a reader typed, as hundredths of a percent inside the range the
 * law allows. Out of range is pulled to the nearer end and said so, which is
 * what the loan term does at the БНБ ceiling: a figure the act forbids cannot
 * be priced, and a blank where the total was is worse than the bound.
 *
 * @param {number} pct
 * @param {number} min
 * @param {number} max
 * @returns {{bp:number, pct:number, clamped:boolean}}
 */
export function pctInRange(pct, min, max) {
  if (!Number.isFinite(pct)) return { bp: Math.round(max * 100), pct: max, clamped: false };
  const used = Math.min(max, Math.max(min, pct));
  return { bp: Math.round(used * 100), pct: used, clamped: used !== pct };
}

/**
 * Everything the buyer's side shows, from one call. Null until there is a
 * price, because every line is a function of it.
 *
 * @param {object} a
 * @param {number|null} a.price            what the reader typed, €
 * @param {number|null} a.taxValuation     €, blank when not known
 * @param {number} a.transferPct           the municipal rate typed, %
 * @param {boolean} a.reliefClaimed        the reader ticked чл. 47а
 * @param {boolean} a.notaryDrafts
 * @param {number|null} a.commissionPct    blank for no broker
 * @param {boolean} a.withLoan
 * @param {number|null} [a.ownMoney]       towards the price; blank is the least БНБ allow
 * @param {number|null} a.netSalary        monthly net, for the 30% line
 * @param {number|null} a.termYears
 * @param {object|null} a.mortgage         data.mortgage, unmodified
 * @param {string} a.day                   the deal's date
 */
export function buyerPanel(a) {
  if (!(a.price > 0)) return null;
  const law = dealLawInForce(a.day);
  const priceCents = toCents(a.price);
  const valuationCents = a.taxValuation > 0 ? toCents(a.taxValuation) : 0;
  const baseCents = Math.max(priceCents, valuationCents);
  const transfer = pctInRange(a.transferPct, law.transfer.minPct, law.transfer.maxPct);
  const reliefOffered = Boolean(law.relief) && baseCents <= law.relief.maxBaseCents;
  const reliefApplied = reliefOffered && Boolean(a.reliefClaimed);
  const commission = rateIsUsable(a.commissionPct) ? Math.round(a.commissionPct * 100) : 0;

  const credit = dealMortgage(a.mortgage ?? null, a.day);
  const own = a.withLoan && a.ownMoney > 0 ? a.ownMoney : null;
  const leastOwn = Math.ceil((a.price * credit.limits.minDownPaymentPct) / 100);
  const ownCovers = own !== null && own >= a.price;
  const mortgage =
    a.withLoan && !ownCovers
      ? mortgagePanel({
          price: a.price,
          ratePct: credit.ratePct,
          termYears: a.termYears,
          ownMoney: own,
          netSalary: a.netSalary > 0 ? a.netSalary : 0,
          eurPerM2: 0,
          limits: credit.limits,
        })
      : null;
  // The loan and the fees on it are the price's and БНБ's, and hold without one.
  if (mortgage && credit.ratePct === null) {
    Object.assign(mortgage, { payment: null, sharePct: null, capVerdict: null });
  }
  const loanCents = mortgage ? toCents(mortgage.loan) : 0;

  const costs = buyerCosts({
    priceCents,
    baseCents,
    transferBp: transfer.bp,
    reliefPct: reliefApplied ? law.relief.pct : 0,
    notary: law.notary,
    registry: law.registry,
    vatPct: law.vatPct,
    notaryDrafts: Boolean(a.notaryDrafts),
    commissionBp: commission,
    loanCents,
  });

  return {
    priceCents,
    baseCents,
    baseIsValuation: valuationCents > priceCents,
    transfer,
    reliefOffered,
    reliefApplied,
    reliefFrom: law.reliefFrom,
    lines: costs.lines.map((line) => ({ ...line, sources: DEAL_LINE_SOURCES[line.key] ?? [] })),
    costsCents: costs.costsCents,
    totalCents: costs.totalCents,
    loanCents,
    // What has to be in hand on the day: the price the bank does not lend,
    // and every charge, the mortgage deed's included.
    cashCents: costs.totalCents - loanCents,
    downCents: priceCents - loanCents,
    // The loan's part of the price, and whether it is the most БНБ let a bank
    // give: `own` below their least is worked as the least, and said so.
    loanPct: (100 * loanCents) / priceCents,
    loanIsMost: own === null || own <= leastOwn,
    ownShort: own !== null && own < leastOwn ? leastOwn : null,
    ownCovers,
    costsPct: (100 * costs.costsCents) / priceCents,
    mortgage,
    credit,
    hasNet: a.netSalary > 0,
  };
}

/**
 * The price `/sdelka/`'s example is worked at. Round, and said to be one: an
 * example of the receipt, never a claim about what a home costs.
 */
export const DEAL_EXAMPLE_PRICE = 150000;

/** What the seller's example was bought for, round for the same reason. */
export const DEAL_EXAMPLE_BOUGHT = 100000;

/**
 * The price the page works with: the reader's, or the example's while the box
 * is empty or holds a zero, which the note under it asks about. A box holding
 * something the page cannot read is not empty, and its price is null: the
 * example under it would look like that text priced.
 *
 * @param {string} text        the box as typed
 * @param {number|null} read   `format.js#parseAmount` of it
 */
export function priceAsked(text, read) {
  const example = text.trim() === "" || read === 0;
  return { example, price: example ? DEAL_EXAMPLE_PRICE : read };
}

/**
 * `sellerPanel`'s arguments with the example's purchase in the boxes left
 * blank. It is dated the first day of the year before last, so on any day of
 * the sale's year it is under both terms after which the law asks no tax, and
 * the example shows the tax being worked out.
 */
export function sellerExample(a) {
  return {
    ...a,
    acquisitionPrice: a.acquisitionPrice ?? DEAL_EXAMPLE_BOUGHT,
    acquired: a.acquired || (isDay(a.sold) ? `${Number(a.sold.slice(0, 4)) - 2}-01-01` : ""),
  };
}

/**
 * The buyer's receipt at the example price with every other box as the page
 * opens it: the highest municipal rate, which is Sofia's, no loan, no broker,
 * no draft by the notary. The page's opening line and the deal tile
 * (`view/nav.js`) both print it, so the tile's digits are on the page.
 *
 * @param {string} day  the reader's day, "" at build
 */
export function dealExample(day) {
  return buyerPanel({
    price: DEAL_EXAMPLE_PRICE,
    taxValuation: null,
    transferPct: dealLawInForce(day).transfer.maxPct,
    reliefClaimed: false,
    notaryDrafts: false,
    commissionPct: null,
    withLoan: false,
    netSalary: null,
    termYears: null,
    mortgage: null,
    day,
  });
}

/**
 * Everything the seller's side shows. An inherited property is sold without
 * tax whatever its price and its dates (чл. 13, ал. 1, т. 26), so neither is
 * asked for. `covered: false` for one that was a gift or was built, where
 * ЗДДФЛ reads another price and the page says so instead.
 *
 * @param {object} a
 * @param {number|null} a.price
 * @param {"bought"|"inherited"|"other"} a.how
 * @param {number|null} a.acquisitionPrice   the deed's price, €; blank is unanswered
 * @param {boolean} a.home
 * @param {string} a.acquired                ISO day, "" until all three parts are picked
 * @param {string} a.sold                    ISO day
 * @param {number} a.homesUsed
 * @param {number} a.anyUsed
 * @param {number|null} a.commissionPct
 */
export function sellerPanel(a) {
  if (!(a.price > 0)) return null;
  if (a.how !== "bought" && a.how !== "inherited") return { covered: false };
  const inherited = a.how === "inherited";
  const rule = SALE_INCOME_TAX;
  const priceCents = toCents(a.price);
  // The years after which this sale owes nothing. Null once the year's sales
  // without tax are used up: it is taxed then, whenever the place was bought.
  const taxFreeYears =
    a.home && a.homesUsed < rule.homesPerYear
      ? rule.homeYears
      : a.anyUsed < rule.anyPerYear
        ? rule.anyYears
        : null;
  const exemption = inherited
    ? "inherited"
    : taxFreeYears === null && !isDay(a.acquired)
      ? ""
      : saleExemption({
          home: Boolean(a.home),
          acquired: a.acquired,
          sold: a.sold,
          homesUsed: a.homesUsed,
          anyUsed: a.anyUsed,
          rule,
        });
  const hasAcquisition = a.acquisitionPrice !== null && a.acquisitionPrice >= 0;
  // Without both dates there is no telling whether the sale is taxed at all,
  // and without the price there is nothing to tax: the page asks for what is
  // missing instead of printing a tax on a guess.
  const ready = exemption !== null && (exemption !== "" || hasAcquisition);
  const tax =
    ready && exemption === "" ? saleTax(priceCents, toCents(a.acquisitionPrice), rule) : null;
  const commission = rateIsUsable(a.commissionPct) ? Math.round(a.commissionPct * 100) : 0;
  const keeps = sellerKeeps({
    priceCents,
    taxCents: tax ? tax.taxCents : 0,
    commissionBp: commission,
  });
  const lines = keeps.lines
    .filter((l) => ready || l.key !== "incomeTax")
    .map((l) => (inherited && l.key === "incomeTax" ? { ...l, key: "inheritedTax" } : l))
    .map((line) => ({ ...line, sources: DEAL_LINE_SOURCES[line.key] ?? [] }));
  // Both picked and in the wrong order, which asks for a different sentence
  // than a date not picked yet.
  const datesReversed = !inherited && isDay(a.acquired) && isDay(a.sold) && a.sold < a.acquired;
  return {
    covered: true,
    priceCents,
    ready,
    needsDates: exemption === null,
    datesReversed,
    needsAcquisition: exemption === "" && !hasAcquisition,
    exemption,
    tax,
    // The two ways a sale can go, for a reader who has not said when they
    // bought: what is kept once those years are in, and the tax until then.
    taxFreeYears,
    untaxedCents: exemption === null && !datesReversed ? keeps.keptCents : null,
    taxPer1000Cents: saleTax(toCents(1000), 0, rule).taxCents,
    lines,
    keptCents: ready ? keeps.keptCents : null,
    taxFreeFrom: exemption === "" && isDay(a.acquired) ? firstTaxFreeDay(a, rule) : null,
  };
}

/**
 * The first day a sale of the same property would owe nothing, for the
 * sentence under a taxed one. A letter already used up this year is free
 * again on 1 January, because чл. 13 counts the sales «през данъчната година».
 */
function firstTaxFreeDay(a, rule) {
  const soldYear = Number(a.sold.slice(0, 4));
  const free = (day, used, perYear) =>
    used < perYear || Number(day.slice(0, 4)) > soldYear ? day : `${soldYear + 1}-01-01`;
  const any = free(firstDayPastYears(a.acquired, rule.anyYears), a.anyUsed, rule.anyPerYear);
  if (!a.home) return any;
  const home = free(firstDayPastYears(a.acquired, rule.homeYears), a.homesUsed, rule.homesPerYear);
  return home < any ? home : any;
}
