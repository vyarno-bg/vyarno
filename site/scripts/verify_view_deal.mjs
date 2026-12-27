#!/usr/bin/env node
/**
 * What a property deal costs each side, on the day it is signed.
 *
 * The arithmetic is `verify_deal_costs.mjs`'s. What is held here is which
 * number goes into it: the base is the higher of the price and the tax
 * valuation and the agent's share is of the price alone; the rows and the БНБ
 * limits are the deal date's; the loan is the calculator's own, at the AAR; a
 * figure the reader has not given is asked for rather than assumed.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  DEAL_ACTS,
  DEAL_EXAMPLE_BOUGHT,
  DEAL_EXAMPLE_PRICE,
  DEAL_LINE_SOURCES,
  buyerPanel,
  dayOf,
  dealLawInForce,
  dealExample,
  dealMortgage,
  dealTariffTable,
  pctInRange,
  priceAsked,
  sellerExample,
  sellerPanel,
} from "../src/lib/view/deal.js";
import { HOME } from "../src/lib/content.js";
import { BGN_PER_EUR, NOTARY_TARIFF } from "../src/lib/deal-law.js";
import { bgnToEurCents } from "../src/lib/mirror.js";
import { published } from "./published-payload.mjs";

const BUYER = {
  price: 150000,
  taxValuation: null,
  transferPct: 3,
  reliefClaimed: false,
  notaryDrafts: false,
  commissionPct: null,
  withLoan: false,
  netSalary: null,
  termYears: 25,
  mortgage: null,
  day: "2026-12-20",
};
const line = (panel, key) => panel.lines.find((l) => l.key === key)?.cents;

test("no price, no panel", () => {
  assert.equal(buyerPanel({ ...BUYER, price: null }), null);
  assert.equal(buyerPanel({ ...BUYER, price: 0 }), null);
  assert.equal(sellerPanel({ price: null, how: "bought" }), null);
});

test("a tax valuation above the price is what the fees are charged on, and not the agent", () => {
  // ЗННД чл. 96, ал. 3 and ЗМДТ чл. 46, ал. 2, т. 1 take the higher of the
  // two. The commission is a share of what the buyer agreed to pay.
  const p = buyerPanel({ ...BUYER, price: 100000, taxValuation: 120000, commissionPct: 3 });
  assert.equal(p.baseCents, 12000000);
  assert.equal(p.baseIsValuation, true);
  assert.equal(line(p, "transferTax"), 360000);
  assert.equal(line(p, "registry"), 12000);
  assert.equal(line(p, "commission"), 300000);
});

test("a tax valuation below the price changes nothing", () => {
  const plain = buyerPanel(BUYER);
  const low = buyerPanel({ ...BUYER, taxValuation: 40000 });
  assert.equal(low.baseIsValuation, false);
  assert.deepEqual(low.lines, plain.lines);
});

test("чл. 47а starts on 1 January 2027 and stops at a base of €300 000", () => {
  assert.equal(dealLawInForce("2026-12-31").relief, null);
  assert.ok(dealLawInForce("2027-01-01").relief);
  // A build has no deal date, so no relief can be switched on by it.
  assert.equal(dealLawInForce("").relief, null);

  const at = (day, price, reliefClaimed = true) =>
    buyerPanel({ ...BUYER, day, price, reliefClaimed });
  assert.equal(at("2026-12-31", 150000).reliefOffered, false);
  assert.equal(at("2027-01-01", 150000).reliefOffered, true);
  // «не е по-висока от 300 000 евро включително».
  assert.equal(at("2027-01-01", 300000).reliefOffered, true);
  assert.equal(at("2027-01-01", 300000.01).reliefOffered, false);
  // Offered is not claimed: the six conditions are the reader's to say.
  assert.equal(at("2027-01-01", 150000, false).reliefApplied, false);
  assert.equal(line(at("2027-01-01", 150000, false), "transferRelief"), undefined);
  assert.equal(line(at("2027-01-01", 150000), "transferRelief"), -103500);
});

test("the valuation, not the price, is what the €300 000 is measured on", () => {
  // чл. 47а, ал. 1, т. 5 names «основата … по реда на чл. 46, ал. 2, т. 1».
  const p = buyerPanel({
    ...BUYER,
    day: "2027-03-01",
    price: 290000,
    taxValuation: 310000,
    reliefClaimed: true,
  });
  assert.equal(p.reliefOffered, false);
});

test("a municipal rate outside the law is pulled to the nearer end, and says so", () => {
  assert.deepEqual(pctInRange(2.6, 0.1, 3), { bp: 260, pct: 2.6, clamped: false });
  assert.deepEqual(pctInRange(4, 0.1, 3), { bp: 300, pct: 3, clamped: true });
  assert.deepEqual(pctInRange(0, 0.1, 3), { bp: 10, pct: 0.1, clamped: true });
  // An emptied box prices at the ceiling, which is never an understatement.
  assert.deepEqual(pctInRange(NaN, 0.1, 3), { bp: 300, pct: 3, clamped: false });
  const p = buyerPanel({ ...BUYER, transferPct: 5 });
  assert.equal(p.transfer.clamped, true);
  assert.equal(line(p, "transferTax"), 450000);
});

test("the loan is the calculator's: the AAR, at the down payment the deal day's limits demand", () => {
  const mortgage = published("mortgage");
  const credit = dealMortgage(mortgage, "2026-12-20");
  // The AAR, never the APRC (docs/math.md §"Which rate goes into the annuity").
  assert.equal(credit.ratePct, mortgage.new_business.value_pct);
  assert.notEqual(credit.ratePct, mortgage.new_business.aprc?.value_pct);
  const p = buyerPanel({ ...BUYER, withLoan: true, mortgage });
  assert.equal(
    p.mortgage.downPaymentPct,
    100 - mortgage.lending_limits.ltv_max_pct,
    "the down payment is the published LTV-O's"
  );
  assert.equal(p.loanCents, Math.round(150000 * (1 - p.mortgage.downPaymentPct / 100) * 100));
});

test("a БНБ decision dated before the deal binds the deal, even if it is not in force today", () => {
  // The payload carries the announced set under `next`; a deal signed on or
  // after its day must be priced on it. Both sets are spelled out: the refresh
  // of 1 February 2027 puts the second at the top of the published file.
  const base = published("mortgage");
  const mortgage = {
    ...base,
    // Both sets by hand: the payload's own becomes the second on that day.
    lending_limits: {
      ...base.lending_limits,
      effective_from: "2024-10-01",
      ltv_max_pct: 85,
      min_down_payment_pct: 15,
      dsti_max_pct: 50,
      next: {
        ...base.lending_limits,
        effective_from: "2027-02-01",
        ltv_max_pct: 80,
        min_down_payment_pct: 20,
        dsti_max_pct: 45,
      },
    },
  };
  const before = buyerPanel({ ...BUYER, withLoan: true, mortgage, day: "2027-01-31" });
  const after = buyerPanel({ ...BUYER, withLoan: true, mortgage, day: "2027-02-01" });
  assert.equal(before.mortgage.downPaymentPct, 15);
  assert.equal(after.mortgage.downPaymentPct, 20);
  assert.ok(before.credit.limitsAhead, "the coming decision is announced before its day");
  assert.equal(after.credit.limitsAhead, null);
});

test("with no payload, the offline БНБ rows are picked by the deal's date too", () => {
  const rows = HOME.lendingLimits;
  const later = rows.at(-1);
  const p = buyerPanel({ ...BUYER, withLoan: true, mortgage: null, day: later.from });
  assert.equal(p.mortgage.downPaymentPct, later.minDownPaymentPct);
});

test("with no published rate the loan and its fees stand and no payment is worked out", () => {
  const whole = published("mortgage");
  const typed = { ...BUYER, withLoan: true, netSalary: 3000 };
  const priced = buyerPanel({ ...typed, mortgage: whole });
  assert.ok(priced.mortgage.payment > 0 && priced.mortgage.sharePct > 0);
  const rateless = { ...whole, new_business: null, outstanding_stock: null };
  for (const mortgage of [null, rateless]) {
    const p = buyerPanel({ ...typed, mortgage });
    assert.equal(p.credit.ratePct, null, "a rate nobody published");
    assert.deepEqual([p.mortgage.payment, p.mortgage.sharePct], [null, null]);
    assert.ok(p.loanCents > 0 && line(p, "mortgageNotary") > 0 && line(p, "mortgageRegistry") > 0);
  }
  assert.deepEqual(buyerPanel({ ...typed, mortgage: rateless }).lines, priced.lines);
});

test("the cash a buyer needs is the price the bank does not lend, plus every charge", () => {
  const p = buyerPanel({ ...BUYER, withLoan: true, mortgage: published("mortgage") });
  const charges = p.lines.reduce((s, l) => s + l.cents, 0);
  assert.equal(p.cashCents, p.priceCents - p.loanCents + charges);
  // The mortgage deed is charged on the loan, which is what it secures.
  assert.ok(line(p, "mortgageNotary") > 0);
  assert.equal(line(p, "mortgageRegistry"), Math.round(p.loanCents / 1000));
  assert.equal(p.downCents + p.loanCents, p.priceCents);
  const cash = buyerPanel(BUYER);
  assert.equal(cash.cashCents, cash.totalCents);
  assert.equal(cash.downCents, cash.priceCents);
  // 5 335.49 € on a price of 150 000 €, the receipt `verify_deal_costs` adds up.
  assert.equal(cash.costsPct.toFixed(4), "3.5570");
  assert.equal(line(cash, "mortgageNotary"), undefined);
});

test("money of the reader's own makes the loan smaller, and never larger than БНБ allow", () => {
  const mortgage = published("mortgage");
  const panel = (ownMoney) => buyerPanel({ ...BUYER, withLoan: true, mortgage, ownMoney });
  const most = panel(null);
  const least = (150000 * most.mortgage.downPaymentPct) / 100;
  assert.ok(most.loanIsMost && most.ownShort === null && !most.ownCovers);

  const half = panel(75000);
  assert.deepEqual([half.loanCents, half.downCents, half.loanPct], [7500000, 7500000, 50]);
  assert.equal(half.loanIsMost, false);
  // The payment and the two fees on the loan go down with it; the rest stands.
  assert.ok(
    Math.abs(half.mortgage.payment / half.loanCents - most.mortgage.payment / most.loanCents) < 1e-9
  );
  assert.equal(line(half, "mortgageRegistry"), 7500);
  assert.equal(line(half, "transferTax"), line(most, "transferTax"));

  // Under the least a bank may take, the sums are the least's, and it is named.
  const short = panel(least - 1000);
  assert.equal(short.loanCents, most.loanCents);
  assert.equal(short.ownShort, least);
  assert.equal(panel(least).ownShort, null);

  // The whole price is no loan at all, and then no mortgage to pay fees on.
  for (const own of [150000, 200000]) {
    const covers = panel(own);
    assert.ok(covers.ownCovers);
    assert.deepEqual([covers.loanCents, covers.mortgage], [0, null]);
    assert.deepEqual(covers.lines, buyerPanel(BUYER).lines);
  }
  // Typed and then the mortgage unticked: the box is gone and counts for nothing.
  assert.deepEqual(buyerPanel({ ...BUYER, ownMoney: 75000 }), buyerPanel(BUYER));
});

test("every receipt line names the texts it was computed from, and every name is a link", () => {
  const p = buyerPanel({
    ...BUYER,
    withLoan: true,
    notaryDrafts: true,
    commissionPct: 2,
    day: "2027-01-05",
    reliefClaimed: true,
  });
  const s = sellerPanel({ ...SELLER, acquired: "2025-01-01" });
  for (const l of [...p.lines, ...s.lines]) {
    assert.ok(Array.isArray(l.sources), `${l.key} carries no sources`);
    for (const id of l.sources) assert.match(DEAL_ACTS[id] ?? "", /^https:\/\//, `${l.key}: ${id}`);
    if (l.key !== "commission") assert.ok(l.sources.length > 0, `${l.key} cites nothing`);
  }
  for (const key of Object.keys(DEAL_LINE_SOURCES))
    assert.ok(Array.isArray(DEAL_LINE_SOURCES[key]), key);
});

const SELLER = {
  price: 200000,
  how: "bought",
  acquisitionPrice: 120000,
  home: true,
  acquired: "2015-06-01",
  sold: "2026-12-20",
  homesUsed: 0,
  anyUsed: 0,
  commissionPct: null,
};

test("a sale the page does not price says so instead of pricing it", () => {
  assert.deepEqual(sellerPanel({ ...SELLER, how: "other" }), { covered: false });
});

test("an inherited property is sold without tax, whatever it cost and since when", () => {
  // чл. 13, ал. 1, т. 26: 200 000 € less a 2% commission, by hand.
  for (const acquired of ["", "2026-01-01"]) {
    const p = sellerPanel({
      ...SELLER,
      how: "inherited",
      acquired,
      acquisitionPrice: null,
      commissionPct: 2,
    });
    assert.equal(p.exemption, "inherited");
    assert.deepEqual([p.needsDates, p.needsAcquisition, p.datesReversed], [false, false, false]);
    assert.equal(p.keptCents, 19600000);
    const tax = p.lines.find((l) => l.key === "inheritedTax");
    assert.equal(Math.abs(tax.cents), 0);
    assert.deepEqual(tax.sources, ["incomeTax"]);
  }
});

test("without both dates there is no verdict and no tax", () => {
  const p = sellerPanel({ ...SELLER, acquired: "" });
  assert.equal(p.needsDates, true);
  assert.equal(p.datesReversed, false);
  assert.equal(p.ready, false);
  const reversed = sellerPanel({ ...SELLER, acquired: "2027-01-01" });
  assert.equal(reversed.needsDates, true);
  assert.equal(reversed.datesReversed, true);
  assert.equal(p.keptCents, null);
  assert.equal(
    p.lines.find((l) => l.key === "incomeTax"),
    undefined
  );
});

test("a sale with no dates still knows the two ways it can go", () => {
  // Three years for a home and five for anything else (чл. 13, ал. 1, т. 1),
  // and until then 10% of the 90% that is taxed: 90 € on a 1000 € gain.
  const p = sellerPanel({ ...SELLER, acquired: "" });
  assert.equal(p.taxFreeYears, 3);
  assert.equal(p.taxPer1000Cents, 9000);
  assert.equal(sellerPanel({ ...SELLER, acquired: "", home: false }).taxFreeYears, 5);
  // 200 000 € less a 2% commission, and no figure where the dates are reversed.
  const kept = (more) => sellerPanel({ ...SELLER, commissionPct: 2, ...more }).untaxedCents;
  assert.equal(kept({ acquired: "", acquisitionPrice: null }), 19600000);
  assert.equal(kept({ acquired: "2027-01-01" }), null);
});

test("a sale past the year's count is taxed whenever the place was bought", () => {
  // чл. 13, ал. 1, т. 1 frees one home and two other properties a year. A home
  // past its one still has the letter for any property, after five years.
  const undated = (more) => sellerPanel({ ...SELLER, acquired: "", ...more });
  assert.equal(undated({ homesUsed: 1 }).taxFreeYears, 5);
  for (const spent of [
    { homesUsed: 1, anyUsed: 2 },
    { home: false, anyUsed: 2 },
  ]) {
    const p = undated({ ...spent, acquisitionPrice: null });
    assert.deepEqual([p.taxFreeYears, p.needsDates, p.untaxedCents], [null, false, null]);
    assert.equal(p.needsAcquisition, true);
    assert.equal(undated(spent).tax.taxCents > 0, true);
  }
});

test("an empty price box is the example, and an unreadable one is not", () => {
  assert.deepEqual(priceAsked("", null), { example: true, price: DEAL_EXAMPLE_PRICE });
  assert.deepEqual(priceAsked("  ", null), { example: true, price: DEAL_EXAMPLE_PRICE });
  assert.deepEqual(priceAsked("150000 лв.", null), { example: false, price: null });
  assert.deepEqual(priceAsked("0", 0), { example: true, price: DEAL_EXAMPLE_PRICE });
  // What the page opens on is what the deal tile quotes, to the cent.
  const opens = buyerPanel({ ...BUYER, price: priceAsked("", null).price });
  assert.equal(opens.costsCents, dealExample(BUYER.day).costsCents);
});

test("the seller's example owes a tax on every day of the year, and keeps what is typed", () => {
  const blank = { ...SELLER, price: DEAL_EXAMPLE_PRICE, acquisitionPrice: null, acquired: "" };
  for (const home of [true, false])
    for (const sold of ["2027-01-01", "2028-02-29", "2026-12-31"]) {
      const p = sellerPanel(sellerExample({ ...blank, home, sold }));
      // 10% of 90% of the 50 000 € between the two round prices.
      assert.equal(p.tax?.taxCents, 450000, `sold ${sold}, home ${home}`);
      assert.equal(p.tax.gainCents, (DEAL_EXAMPLE_PRICE - DEAL_EXAMPLE_BOUGHT) * 100);
    }
  const typed = sellerExample({ ...blank, acquired: "2015-06-01", acquisitionPrice: 90000 });
  assert.equal(typed.acquisitionPrice, 90000);
  assert.equal(sellerPanel(typed).exemption, "a");
});

test("a taxable sale with no purchase price typed asks for it, rather than taxing the whole price", () => {
  // Zero is what чл. 33, ал. 6, т. 3 reads for a deed with no price. An empty
  // box is not that statement, and treating it as one would print the
  // largest possible tax over a field the reader has not reached.
  const p = sellerPanel({ ...SELLER, acquired: "2025-01-01", acquisitionPrice: null });
  assert.equal(p.exemption, "");
  assert.equal(p.needsAcquisition, true);
  assert.equal(p.ready, false);
  const zero = sellerPanel({ ...SELLER, acquired: "2025-01-01", acquisitionPrice: 0 });
  assert.equal(zero.tax.taxCents, 1800000);
});

test("an exempt sale needs no purchase price and owes nothing", () => {
  const p = sellerPanel({ ...SELLER, acquisitionPrice: null });
  assert.equal(p.exemption, "a");
  assert.equal(p.ready, true);
  assert.equal(p.tax, null);
  assert.equal(p.keptCents, p.priceCents);
});

test("a taxed sale names the first day the same sale would owe nothing", () => {
  const p = sellerPanel({ ...SELLER, acquired: "2025-01-15" });
  assert.equal(p.exemption, "");
  assert.equal(p.taxFreeFrom, "2028-01-16");
  const other = sellerPanel({ ...SELLER, home: false, acquired: "2025-01-15" });
  assert.equal(other.taxFreeFrom, "2030-01-16");
  // Held past three years with this year's home exemption spent: the letter
  // comes back on 1 January, ahead of the five-year one in 2028.
  const spent = sellerPanel({ ...SELLER, acquired: "2023-06-01", homesUsed: 1 });
  assert.equal(spent.exemption, "");
  assert.equal(spent.taxFreeFrom, "2027-01-01");
  const both = sellerPanel({ ...SELLER, home: false, acquired: "2021-06-01", anyUsed: 2 });
  assert.equal(both.taxFreeFrom, "2027-01-01");
  assert.equal(sellerPanel({ ...SELLER }).taxFreeFrom, null);
});

test("what the seller keeps is the price less the tax and the agent", () => {
  const p = sellerPanel({ ...SELLER, acquired: "2025-01-01", commissionPct: 3 });
  // 200 000 − 120 000 = 80 000 gain; 72 000 taxable; 7 200 tax; 6 000 to the agent.
  assert.equal(p.tax.taxCents, 720000);
  assert.equal(p.keptCents, 20000000 - 720000 - 600000);
});

test("three pickers name a day only when the calendar has it", () => {
  assert.equal(dayOf({ y: "2026", m: "12", d: "20" }), "2026-12-20");
  assert.equal(dayOf({ y: 2028, m: 2, d: 29 }), "2028-02-29");
  // Rolled over by `Date`, which would date the deal to 3 March.
  assert.equal(dayOf({ y: "2027", m: "2", d: "31" }), "");
  assert.equal(dayOf({ y: "2027", m: "2", d: "29" }), "");
  assert.equal(dayOf({ y: "", m: "2", d: "1" }), "");
  assert.equal(dayOf({ y: "2027", m: "13", d: "1" }), "");
});

test("the printed notary table pairs every euro row with the lev row it came from", () => {
  const table = dealTariffTable();
  assert.equal(table.rows.length, NOTARY_TARIFF.brackets.length);
  for (const [i, row] of table.rows.entries()) {
    const lev = NOTARY_TARIFF.brackets[i];
    assert.equal(row.overSt, lev.overSt);
    assert.equal(row.overCents, bgnToEurCents(lev.overSt, BGN_PER_EUR), `row ${i}`);
    assert.equal(row.fixedCents, bgnToEurCents(lev.fixedSt, BGN_PER_EUR), `row ${i}`);
  }
  assert.equal(table.capCents, 306775);
  assert.equal(table.registryMinCents, 511);
});
