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
  EURO_ACT,
  NOTARY_ACT,
  NOTARY_TARIFF,
  REGISTRY_TARIFF,
  SALE_INCOME_TAX,
  TRANSFER_TAX,
  VAT,
  YOUNG_FAMILY_RELIEF,
} from "../deal-law.js";
import { HOME } from "../content.js";
import { mortgageDefaultRate, mortgageLendingLimits } from "../data.js";
import {
  lendingLimitsAhead,
  mortgageInForce,
  mortgagePanel,
  offlineLendingLimits,
} from "./home.js";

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
});

/**
 * The loan a deal signed on `day` can have: the AAR the calculator amortises
 * and the БНБ limits that bind on THAT day, not today. A buyer signing after a
 * decision applies gets the down payment the bank must then ask for.
 *
 * @param {object|null} mortgage  data.mortgage, unmodified
 * @param {string} day
 */
export function dealMortgage(mortgage, day) {
  const rate = mortgageDefaultRate(mortgage);
  return {
    ratePct: rate.pct,
    rateLabel: rate.label,
    rateRefPeriod: rate.refPeriod,
    limits: mortgageLendingLimits(
      mortgageInForce(mortgage, day),
      offlineLendingLimits(HOME.lendingLimits, day)
    ),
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
 * @param {boolean} a.notaryVat
 * @param {boolean} a.notaryDrafts
 * @param {number|null} a.commissionPct    blank for no agent
 * @param {boolean} a.withLoan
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
  const commission = a.commissionPct > 0 ? Math.round(a.commissionPct * 100) : 0;

  const credit = dealMortgage(a.mortgage ?? null, a.day);
  const mortgage = a.withLoan
    ? mortgagePanel({
        price: a.price,
        ratePct: credit.ratePct,
        termYears: a.termYears,
        netSalary: a.netSalary > 0 ? a.netSalary : 0,
        eurPerM2: 0,
        limits: credit.limits,
      })
    : null;
  const loanCents = mortgage ? toCents(mortgage.loan) : 0;

  const costs = buyerCosts({
    priceCents,
    baseCents,
    transferBp: transfer.bp,
    reliefPct: reliefApplied ? law.relief.pct : 0,
    notary: law.notary,
    registry: law.registry,
    vatPct: a.notaryVat ? law.vatPct : 0,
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
    mortgage,
    credit,
    hasNet: a.netSalary > 0,
  };
}

/**
 * Everything the seller's side shows. `covered: false` for an acquisition this
 * page does not price (an inheritance, a gift, a home built rather than
 * bought), where ЗДДФЛ reads a different price and the page says so instead.
 *
 * @param {object} a
 * @param {number|null} a.price
 * @param {"bought"|"other"} a.how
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
  if (a.how !== "bought") return { covered: false };
  const rule = SALE_INCOME_TAX;
  const priceCents = toCents(a.price);
  const exemption = saleExemption({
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
  const commission = a.commissionPct > 0 ? Math.round(a.commissionPct * 100) : 0;
  const keeps = sellerKeeps({
    priceCents,
    taxCents: tax ? tax.taxCents : 0,
    commissionBp: commission,
  });
  const lines = (ready ? keeps.lines : keeps.lines.filter((l) => l.key !== "incomeTax")).map(
    (line) => ({ ...line, sources: DEAL_LINE_SOURCES[line.key] ?? [] })
  );
  return {
    covered: true,
    priceCents,
    ready,
    needsDates: exemption === null,
    needsAcquisition: exemption === "" && !hasAcquisition,
    exemption,
    tax,
    lines,
    keptCents: ready ? keeps.keptCents : null,
    // The first day each letter frees this property, for the sentence that
    // says when the tax stops being owed. Null without an acquisition date.
    freeFrom: isDay(a.acquired)
      ? {
          home: a.home ? firstDayPastYears(a.acquired, rule.homeYears) : null,
          any: firstDayPastYears(a.acquired, rule.anyYears),
        }
      : null,
  };
}
