/**
 * Rent or buy: which figure goes into which of the two paths.
 *
 * The arithmetic is `mirror.js`'s RENT OR BUY block. What is decided here is
 * what it is fed: the loan at the rate and the kind of rate `view/loan.js`
 * chose, what the deal costs by `/sdelka/`'s own function and rows, the
 * example the page opens on, and what the published series did, which stands
 * beside the reader's assumption and never becomes it (P5).
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_rentbuy.mjs`.
 */

import {
  annuityPayment,
  buyerCosts,
  deepestFall,
  levelAt,
  pathsCross,
  rentOrBuy,
  toCents,
  yearlyPacePct,
} from "../mirror.js";
import { HOME } from "../content.js";
import { creditLoanBasis, creditProducts } from "./credit.js";
import { dealLawInForce } from "./deal.js";
import { clampTerm, downPaymentAhead, termIsUsable } from "./home.js";
import { loanRate, rateIsUsable } from "./loan.js";
import { marketAverageDeal, marketPriceIndexSeries } from "./market.js";

/** How far ahead the paths are worked out, and the furthest a reader can look. */
export const YEARS_MAX = 30;
/** How far ahead the page looks until the reader says otherwise. */
export const YEARS_DEFAULT = 10;

/**
 * The yearly changes in price each household is worked at, side by side.
 * Fixed steps of arithmetic, never a forecast (P5): nothing here says which of
 * them will happen.
 */
export const PRICE_STEPS = Object.freeze([-3, 0, 3, 6]);

/** The stretches the published series are measured over, in years. */
export const PAST_YEARS = Object.freeze([5, 10, 15]);

/** A yearly change nobody has to type: percent, kept off −100 and absurdity. */
const changeIsUsable = (pct) => Number.isFinite(pct) && pct > -100 && pct < 100;

/**
 * The published figures the page offers: the average rate on a new home loan
 * and БНБ's limits on the day, which are `/credit/`'s own, and what a term
 * deposit pays, for the money not spent.
 *
 * @param {object|null} mortgage
 * @param {object|null} credit
 * @param {string} day  ISO day in Sofia, "" at build
 */
export function rentBuyBasis(mortgage, credit, day) {
  const deposit = creditProducts(credit).find((p) => p.key === "deposit_term")?.rate ?? null;
  return {
    ...creditLoanBasis(mortgage, day),
    deposit: deposit && deposit.value !== null ? deposit : null,
  };
}

/**
 * What buying costs on the day on top of the price, by `/sdelka/`'s function:
 * the highest municipal rate, no valuation above the price, no draft by the
 * notary, and the loan's own deed where there is a loan.
 *
 * @param {number} price
 * @param {number} loan
 * @param {number|null} commissionPct  blank for no broker
 * @param {string} day
 */
function purchaseCosts(price, loan, commissionPct, day) {
  const law = dealLawInForce(day);
  const priceCents = toCents(price);
  return (
    buyerCosts({
      priceCents,
      baseCents: priceCents,
      transferBp: Math.round(law.transfer.maxPct * 100),
      reliefPct: 0,
      notary: law.notary,
      registry: law.registry,
      vatPct: law.vatPct,
      notaryDrafts: false,
      commissionBp: rateIsUsable(commissionPct) ? Math.round(commissionPct * 100) : 0,
      loanCents: toCents(loan),
    }).costsCents / 100
  );
}

/**
 * `parts` in whole euros that add up to `total`: rounded down, and what is
 * left over given to the largest remainders. Rounded one by one, a column of
 * six can miss the sum printed under it by two euros. A part that is nothing
 * stays nothing.
 *
 * @param {number[]} parts
 * @param {number} total  whole
 */
function wholeEuros(parts, total) {
  const out = parts.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = parts
    .map((x, i) => ({ i, rest: x - out[i], any: x !== 0 }))
    .filter((p) => p.any)
    .sort((a, b) => b.rest - a.rest);
  for (const { i } of left < 0 ? order.reverse() : order) {
    if (left === 0) break;
    out[i] += Math.sign(left);
    left -= Math.sign(left);
  }
  return out;
}

/**
 * Everything the two paths come to, from one call. `missing` lists the boxes
 * the answer still waits for, in the order they stand on the page; the rent
 * and the reader's own money may each be a plain 0. Every sum comes back in
 * whole euros, and the ones the page prints as a column add up as printed.
 *
 * @param {object} a
 * @param {number|null} a.rent       € a month
 * @param {number|null} a.price      €
 * @param {number|null} a.own        € of the price the reader pays themselves
 * @param {{pct:number|null, basis:"effective"|"nominal"}} a.rate  `loanRate(...)`
 * @param {number|null} a.termYears
 * @param {number|null} a.years      how far ahead to look
 * @param {number} a.pricePct        the reader's assumption, percent a year
 * @param {number} a.rentPct         the reader's assumption, percent a year
 * @param {number|null} a.upkeep     € a year, blank is not counted
 * @param {number|null} a.savePct    percent a year, blank is not counted
 * @param {number|null} a.commissionPct
 * @param {{minDownPaymentPct:number, maturityMaxYears:number}} a.limits
 * @param {string} a.day
 */
export function rentBuyPanel(a) {
  const clamped = clampTerm(a.termYears, a.limits);
  const term = termIsUsable(clamped) ? Math.floor(clamped) : null;
  const years = termIsUsable(a.years) ? Math.min(YEARS_MAX, Math.floor(a.years)) : null;
  const typed = (v) => Number.isFinite(v) && v >= 0;
  const borrows = !typed(a.own) || !typed(a.price) || a.own < a.price;
  const missing = [
    typed(a.rent) ? null : "rent",
    a.price > 0 ? null : "price",
    typed(a.own) ? null : "own",
    borrows && term === null ? "term" : null,
    borrows && !rateIsUsable(a.rate?.pct) ? "rate" : null,
    years === null ? "years" : null,
  ].filter(Boolean);
  if (missing.length) return { missing };

  const own = Math.min(a.own, a.price);
  const loan = a.price - own;
  const costs = purchaseCosts(a.price, loan, a.commissionPct, a.day);
  const upkeep = a.upkeep > 0 ? a.upkeep : 0;
  const savePct = rateIsUsable(a.savePct) ? a.savePct : 0;
  const asked = {
    rent: a.rent,
    rentPct: changeIsUsable(a.rentPct) ? a.rentPct : 0,
    price: a.price,
    pricePct: changeIsUsable(a.pricePct) ? a.pricePct : 0,
    loan,
    costs,
    ratePct: a.rate.pct,
    basis: a.rate.basis,
    termYears: term,
    upkeep,
    savePct,
  };
  const run = rentOrBuy({ ...asked, years: YEARS_MAX });
  const end = run.months[years * 12];
  const crossings = pathsCross(run.months);
  const first = crossings[0] ?? null;
  const drawnTo = first ? Math.min(YEARS_MAX, Math.ceil(first.year * 1.25)) : 0;

  const renterHas = Math.round(end.renterHas);
  const buyerHas = Math.round(end.buyerHas);
  const gap = buyerHas - renterHas;
  const [home, owed, keeps] = wholeEuros([end.home, -end.owed, end.buyerKeeps], buyerHas);
  const lines = [
    { key: "rent", eur: end.rentPaid },
    { key: "home", eur: end.home - a.price },
    { key: "interest", eur: -end.interest },
    { key: "costs", eur: -costs },
    { key: "upkeep", eur: -end.upkeepPaid },
    { key: "earned", eur: end.earned },
  ];
  const whole = wholeEuros(
    lines.map((line) => line.eur),
    gap
  );

  return {
    missing,
    years,
    term,
    termCut: loan > 0 && Number.isFinite(a.termYears) && a.termYears > clamped,
    price: a.price,
    own,
    loan,
    costs,
    cash: run.cash,
    payment: run.payment,
    pricePct: asked.pricePct,
    rentPct: asked.rentPct,
    renting: { paid: Math.round(end.rentPaid), has: renterHas },
    buying: {
      paid: Math.round(run.cash + end.loanPaid + end.upkeepPaid),
      home,
      owed: 0 - owed,
      keeps,
      has: buyerHas,
    },
    gap,
    ahead: gap === 0 ? "level" : gap > 0 ? "buying" : "renting",
    crossings,
    // Past where the lines meet, not up to it: a crossing on the picture's own
    // edge does not read as one.
    months: run.months.slice(0, 12 * Math.max(years, drawnTo) + 1),
    lines: lines
      .map((line, i) => ({ key: line.key, eur: whole[i] }))
      .filter((line) => line.eur !== 0 || line.key === "home"),
    steps: PRICE_STEPS.map((pct) => ({
      pct,
      first: pathsCross(rentOrBuy({ ...asked, pricePct: pct, years: YEARS_MAX }).months)[0] ?? null,
    })),
    level: levelAt({ ...asked, years }),
    hasUpkeep: upkeep > 0,
    hasSaving: savePct > 0,
  };
}

/**
 * The least of their own money a bank may accept, as the page offers it: under
 * the limits of the day and, while БНБ have a decision ahead, under those too.
 * Each is offered while the box is empty or holds less, so once the day comes
 * the new one is the only one.
 *
 * @param {number|null} price
 * @param {number|null} own  what stands in the box, null while it is empty
 * @param {Pick<ReturnType<typeof rentBuyBasis>, "limits"|"limitsAhead">} basis
 * @returns {Array<{from: string|null, pct: number, eur: number}>}  `from` is
 *   the first day of a share not in force yet
 */
export function rentBuyLeast(price, own, { limits, limitsAhead }) {
  if (!Number.isFinite(price) || price <= 0) return [];
  const soon = downPaymentAhead(price, limitsAhead);
  return [{ from: null, pct: limits.minDownPaymentPct }, soon]
    .filter(Boolean)
    .map(({ from, pct }) => ({ from, pct, eur: Math.ceil((price * pct) / 100) }))
    .filter((row) => own === null || Math.round((price * row.pct) / 100 - own) > 0);
}

/**
 * The worked example the page opens on, so the answer is never an empty box:
 * the average home sold, the least of their own money БНБ lets a bank accept,
 * and a rent equal to the payment. Equal, because no official source publishes
 * a rent in euros and any other figure would be ours and would decide the
 * answer. The rate and the term are whatever stands in their boxes, or the
 * page's own where one cannot be used. Null where a published half is missing.
 *
 * @param {object|null} houseMarket
 * @param {ReturnType<typeof rentBuyBasis>} basis
 * @param {ReturnType<typeof loanRate>} [asked]  the rate in the box
 * @param {number|null} [askedTerm]  the term in the box
 */
export function rentBuyExample(houseMarket, basis, asked, askedTerm) {
  const { avg, period } = marketAverageDeal(houseMarket);
  const rate = rateIsUsable(asked?.pct) ? asked : loanRate(null, basis.rate?.value ?? null);
  if (avg.value === null || rate.pct === null) return null;
  const { minDownPaymentPct, maturityMaxYears } = basis.limits;
  const wanted = termIsUsable(askedTerm) ? Math.floor(askedTerm) : HOME.termDefaultYears;
  const termYears = Math.min(wanted, maturityMaxYears);
  const price = Math.round(avg.value);
  const own = Math.ceil((price * minDownPaymentPct) / 100);
  const rent = Math.round(annuityPayment(price - own, rate.pct, termYears, rate.basis));
  return { price, own, rent, rate, termYears, period };
}

/**
 * What home prices and rents did, as a steady change a year: over the last 5,
 * 10 and 15 years, and through the deepest fall in the price series.
 *
 * Prices are read quarter on the same quarter; rents December on December,
 * the reading `hicp_categories.json` keeps. Each stretch carries both its
 * ends, and one the series does not reach is dropped rather than shortened.
 * Ours, worked out from two published index levels, and the page says so.
 * Each link is the query that holds those levels: the dataset's own page opens
 * on other goods and later quarters.
 *
 * @param {object|null} houseMarket
 * @param {object|null} hicpCategories
 */
export function rentBuyPast(houseMarket, hicpCategories) {
  const index = marketPriceIndexSeries(houseMarket);
  const rents = (hicpCategories?.categories ?? [])
    .flatMap((c) => c.groups ?? [])
    .find((g) => g?.cp_code === "CP041");
  const quarters = Object.fromEntries(index.points.map((p) => [p.period, p.value]));
  const decembers = rents?.index_by_year ?? {};
  const pace = (series, to, back) =>
    PAST_YEARS.map((years) => {
      const from = back(years);
      return { years, from, to, pct: yearlyPacePct(series[to], series[from], years) };
    }).filter((row) => row.pct !== null);
  const quarter = index.to ?? "";
  const december = Object.keys(decembers).sort().at(-1) ?? "";
  return {
    prices: pace(quarters, quarter, (n) => `${Number(quarter.slice(0, 4)) - n}${quarter.slice(4)}`),
    fall: fallOf(Object.entries(quarters).sort(([a], [b]) => (a < b ? -1 : 1))),
    rents: pace(decembers, december, (n) => String(Number(december) - n)),
    pricesUrl: index.apiUrl,
    rentsUrl: rents?.api_url_index ?? null,
  };
}

/** The deepest fall in a quarterly series, as a change a year and in all. */
function fallOf(entries) {
  const fall = deepestFall(entries);
  if (!fall) return null;
  const quarters = (p) => 4 * Number(p.slice(0, 4)) + Number(p.slice(-1));
  const years = (quarters(fall.to) - quarters(fall.from)) / 4;
  const total = yearlyPacePct(fall.low, fall.high, 1);
  // A dip of a quarter or two is no stretch to put beside five years.
  if (years < 1) return null;
  return {
    from: fall.from,
    to: fall.to,
    years,
    totalPct: total,
    pct: yearlyPacePct(fall.low, fall.high, years),
  };
}

/**
 * The ends of an assumption's slider, in whole percent: `min` and `max`, moved
 * out where the published past goes further, so nothing that happened is off
 * the scale.
 *
 * @param {Array<{pct:number}|null>} past
 * @param {number} min
 * @param {number} max
 */
export function changeRange(past, min, max) {
  const seen = past.filter(Boolean).map((row) => Math.round(row.pct));
  return { min: Math.min(min, ...seen), max: Math.max(max, ...seen) };
}
