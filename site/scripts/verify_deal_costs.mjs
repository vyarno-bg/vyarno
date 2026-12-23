#!/usr/bin/env node
/**
 * The property-deal arithmetic in `mirror.js`: the notary tariff, the
 * registration fee, the municipal tax and the seller's income tax.
 *
 * Its own suite for the reason `verify_net_salary.mjs` is one: every figure
 * here is a legal amount to the cent, and the cases that matter are the
 * boundaries the acts draw, not the middle of a bracket.
 *
 * **What the expected values are checked against.** The printed acts, applied
 * by hand. The lev figures are `deal-law.js`'s, which cites the gazette for
 * each; every euro figure below was worked out by hand from that text through
 * ЗВЕРБ чл. 12–13 (÷ 1,95583, half up on the third decimal) and is written
 * here as a literal, so a wrong conversion and a wrong table cannot agree with
 * each other. No figure is checked against another calculator, for the reason
 * `verify_net_salary.mjs` gives.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bgnToEurCents,
  buyerCosts,
  firstDayPastYears,
  notaryFeeCents,
  notaryTariffEur,
  registryFeeCents,
  saleExemption,
  saleTax,
  sameDayYearsLater,
  sellerKeeps,
  shareCents,
} from "../src/lib/mirror.js";
import {
  BGN_PER_EUR,
  NOTARY_TARIFF,
  REGISTRY_TARIFF,
  SALE_INCOME_TAX,
  VAT,
  YOUNG_FAMILY_RELIEF,
} from "../src/lib/deal-law.js";
import { published } from "./published-payload.mjs";

const NOTARY = notaryTariffEur(NOTARY_TARIFF, BGN_PER_EUR);
const REGISTRY = {
  rateMilli: REGISTRY_TARIFF.rateMilli,
  minCents: bgnToEurCents(REGISTRY_TARIFF.minSt, BGN_PER_EUR),
};
const fee = (eur) => notaryFeeCents(Math.round(eur * 100), NOTARY);

// ---------------------------------------------------------------------------
// ЗВЕРБ: the printed leva, as euro
// ---------------------------------------------------------------------------

test("each printed figure of the notary tariff converts to the cent ЗВЕРБ gives", () => {
  // Тарифа т. 8, column by column: lev ÷ 1,95583, third decimal decides.
  // 30 → 15,3387…; 43,50 → 22,2411…; 160,50 → 82,0623…; 480,50 → 245,6757…;
  // 730,50 → 373,4987…; 1530,50 → 782,5322…; the cap 6000 → 3067,7516…
  assert.deepEqual(
    NOTARY.brackets.map((b) => b.fixedCents),
    [1534, 1534, 2224, 8206, 24568, 37350, 78253]
  );
  // The floors «над 100 / 1000 / 10 000 / 50 000 / 100 000 / 500 000 лв.»:
  // 51,1291…; 511,2918…; 5112,9188…; 25 564,5942…; 51 129,1881…; 255 645,9408…
  assert.deepEqual(
    NOTARY.brackets.map((b) => b.overCents),
    [0, 5113, 51129, 511292, 2556459, 5112919, 25564594]
  );
  assert.equal(NOTARY.capCents, 306775);
  // The rates are percentages and ЗВЕРБ converts amounts only.
  assert.deepEqual(
    NOTARY.brackets.map((b) => b.rateMilli),
    [0, 15, 13, 8, 5, 2, 1]
  );
});

test("the registration floor of 10 лв. is €5.11", () => {
  // Тарифа на АВ чл. 2, ал. 1: «не по-малко от 10 лв.» → 5,1129… → 5,11.
  assert.equal(REGISTRY.minCents, 511);
});

test("the conversion rounds on the third decimal, half up", () => {
  // ЗВЕРБ чл. 13, ал. 1: a third decimal of five or more raises the second.
  // 1,00 лв. = 0,511291… € → 0,51; 0,01 лв. = 0,005113 € → 0,01;
  // 2,93 лв. = 1,498085… € → 1,50 (third decimal 8).
  assert.equal(bgnToEurCents(100, BGN_PER_EUR), 51);
  assert.equal(bgnToEurCents(1, BGN_PER_EUR), 1);
  assert.equal(bgnToEurCents(293, BGN_PER_EUR), 150);
  // 0,97 лв. = 0,495952… € → 0,50: the third decimal is 5, so it goes up,
  // where truncating to the cent would print 0,49.
  assert.equal(bgnToEurCents(97, BGN_PER_EUR), 50);
});

// ---------------------------------------------------------------------------
// The notary tariff, т. 8, at every floor
// ---------------------------------------------------------------------------

test("a base exactly on a floor stays in the bracket below it", () => {
  // «до 100 лв. включително» and «за горницата над …»: the floor belongs to
  // the lower line. Each pair below is the floor and the cent after it.
  const cases = [
    // €51,13: the flat €15,34 of the first line.
    [51.13, 1534],
    [51.14, 1534], // 15,34 + 1,5% × 0,01 = 15,34015
    // €511,29: 15,34 + 1,5% × 460,16 = 22,2424 → 22,24.
    [511.29, 2224],
    [511.3, 2224], // 22,24 + 1,3% × 0,01
    // €5112,92: 22,24 + 1,3% × 4601,63 = 82,0612 → 82,06.
    [5112.92, 8206],
    [5112.93, 8206],
    // €25 564,59: 82,06 + 0,8% × 20 451,67 = 245,6734 → 245,67, a cent under
    // the next line's 245,68 because each printed figure was rounded alone.
    [25564.59, 24567],
    [25564.6, 24568],
    // €51 129,19: 245,68 + 0,5% × 25 564,60 = 373,503 → 373,50.
    [51129.19, 37350],
    [51129.2, 37350],
    // €255 645,94: 373,50 + 0,2% × 204 516,75 = 782,5335 → 782,53.
    [255645.94, 78253],
    [255645.95, 78253],
  ];
  for (const [eur, cents] of cases) assert.equal(fee(eur), cents, `fee on €${eur}`);
});

test("a deed in the middle of the market, worked by hand", () => {
  // €150 000: the sixth line. 373,50 + 0,2% × (150 000 − 51 129,19)
  // = 373,50 + 197,74162 = 571,24.
  assert.equal(fee(150000), 57124);
  // €40 000: the fifth line. 245,68 + 0,5% × (40 000 − 25 564,59)
  // = 245,68 + 72,17705 = 317,86.
  assert.equal(fee(40000), 31786);
});

test("the fee stops at the cap of €3067.75", () => {
  // 782,53 + 0,1% × (b − 255 645,94) reaches 3067,75 at b ≈ €2 540 860,94.
  assert.equal(fee(2540860.0), 306774);
  assert.equal(fee(2540861.0), 306775);
  assert.equal(fee(3000000), 306775);
  assert.equal(fee(50000000), 306775);
});

test("the notary fee never falls as the base rises", () => {
  // The rounded floors leave the brackets a fraction of a cent out of step;
  // the printed fee still has to be monotone across every one of them.
  let last = -1;
  const check = (cents) => {
    const f = notaryFeeCents(cents, NOTARY);
    assert.ok(f >= last, `fee fell to ${f} at ${cents} cents`);
    last = f;
  };
  for (const floor of NOTARY.brackets.map((b) => b.overCents)) {
    last = -1;
    for (let c = Math.max(0, floor - 400); c <= floor + 400; c++) check(c);
  }
  last = -1;
  for (let c = 0; c <= 300000000; c += 99991) check(c);
});

// ---------------------------------------------------------------------------
// Registration, Тарифа на АВ чл. 2, ал. 1
// ---------------------------------------------------------------------------

test("registration is 0.1% of the base, never under €5.11", () => {
  const reg = (eur) => registryFeeCents(Math.round(eur * 100), REGISTRY);
  assert.equal(reg(150000), 15000); // €150,00
  assert.equal(reg(5000), 511); // €5,00 is under the floor
  assert.equal(reg(5114), 511); // €5,114
  assert.equal(reg(5115), 512); // €5,115 → half up
  assert.equal(reg(100), 511);
});

// ---------------------------------------------------------------------------
// The buyer's receipt
// ---------------------------------------------------------------------------

const BUYER = {
  notary: NOTARY,
  registry: REGISTRY,
  vatPct: VAT.pct,
  notaryDrafts: false,
  commissionBp: 0,
  loanCents: 0,
  reliefPct: 0,
  transferBp: 300,
};

test("a €150 000 home in Sofia, cash, worked by hand", () => {
  // notary 571,24; VAT 20% = 114,248 → 114,25; registration 150,00;
  // municipal tax 3% = 4500,00. Costs 5335,49 on top of the price.
  const r = buyerCosts({ ...BUYER, priceCents: 15000000, baseCents: 15000000 });
  assert.deepEqual(
    r.lines.map((l) => [l.key, l.cents]),
    [
      ["notary", 57124],
      ["notaryVat", 11425],
      ["registry", 15000],
      ["transferTax", 450000],
    ]
  );
  assert.equal(r.costsCents, 533549);
  assert.equal(r.totalCents, 15533549);
});

test("the same home with a loan of 85% adds the mortgage deed and its registration", () => {
  // Loan €127 500. Mortgage deed: 373,50 + 0,2% × 76 370,81 = 526,24166 →
  // 526,24; VAT 105,248 → 105,25; registration 0,1% = 127,50.
  const r = buyerCosts({
    ...BUYER,
    priceCents: 15000000,
    baseCents: 15000000,
    loanCents: 12750000,
  });
  const by = Object.fromEntries(r.lines.map((l) => [l.key, l.cents]));
  assert.equal(by.mortgageNotary, 52624);
  assert.equal(by.mortgageNotaryVat, 10525);
  assert.equal(by.mortgageRegistry, 12750);
  assert.equal(r.costsCents, 533549 + 52624 + 10525 + 12750);
});

test("a tax valuation above the price moves the fees and the tax, not the commission", () => {
  // ЗННД чл. 96, ал. 3 and ЗМДТ чл. 46, ал. 2, т. 1 charge on the higher of
  // the two; the agent's percentage is of the agreed price.
  const r = buyerCosts({
    ...BUYER,
    priceCents: 10000000,
    baseCents: 12000000,
    commissionBp: 300,
  });
  const by = Object.fromEntries(r.lines.map((l) => [l.key, l.cents]));
  assert.equal(by.transferTax, 360000); // 3% of €120 000
  assert.equal(by.registry, 12000); // 0,1% of €120 000
  assert.equal(by.commission, 300000); // 3% of €100 000
});

test("чл. 47а takes 23% off the municipal tax and nothing else", () => {
  // 3% of €150 000 = 4500,00; 23% of it = 1035,00 off.
  const r = buyerCosts({ ...BUYER, priceCents: 15000000, baseCents: 15000000, reliefPct: 23 });
  const by = Object.fromEntries(r.lines.map((l) => [l.key, l.cents]));
  assert.equal(by.transferRelief, -103500);
  assert.equal(r.costsCents, 533549 - 103500);
  assert.equal(YOUNG_FAMILY_RELIEF.pct, 23);
  assert.equal(YOUNG_FAMILY_RELIEF.maxBaseCents, 30000000);
});

test("a notary who also writes the draft charges the т. 8 fee twice, and VAT on both", () => {
  // Тарифа т. 20, б. „а“: the draft of a deed is charged «таксата по т. 8».
  const r = buyerCosts({ ...BUYER, priceCents: 15000000, baseCents: 15000000, notaryDrafts: true });
  const by = Object.fromEntries(r.lines.map((l) => [l.key, l.cents]));
  assert.equal(by.notaryDraft, 57124);
  assert.equal(by.notaryVat, shareCents(2 * 57124, 2000)); // 228,496 → 228,50
  assert.equal(by.notaryVat, 22850);
});

/** A small deterministic generator, so a failing case can be replayed. */
function lcg(seed) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

test("every receipt's lines add up to its own total, whatever the inputs", () => {
  const rnd = lcg(20261220);
  for (let i = 0; i < 2000; i++) {
    const priceCents = Math.floor(rnd() * 400000000);
    const baseCents = priceCents + (rnd() < 0.3 ? Math.floor(rnd() * 5000000) : 0);
    const r = buyerCosts({
      ...BUYER,
      priceCents,
      baseCents,
      transferBp: 10 + Math.floor(rnd() * 291),
      vatPct: rnd() < 0.5 ? VAT.pct : 0,
      notaryDrafts: rnd() < 0.5,
      commissionBp: rnd() < 0.5 ? Math.floor(rnd() * 600) : 0,
      loanCents: rnd() < 0.5 ? Math.floor(priceCents * 0.85) : 0,
      reliefPct: rnd() < 0.2 ? 23 : 0,
    });
    const sum = r.lines.reduce((s, l) => s + l.cents, 0);
    assert.equal(sum, r.costsCents, `case ${i}`);
    assert.equal(r.totalCents, priceCents + sum, `case ${i}`);
    assert.ok(
      r.lines.every((l) => Number.isInteger(l.cents)),
      `case ${i} has a fraction of a cent`
    );
  }
  for (let i = 0; i < 500; i++) {
    const priceCents = Math.floor(rnd() * 400000000);
    const tax = saleTax(priceCents, Math.floor(rnd() * priceCents * 1.2), SALE_INCOME_TAX);
    const r = sellerKeeps({
      priceCents,
      taxCents: tax.taxCents,
      commissionBp: Math.floor(rnd() * 600),
    });
    const sum = r.lines.reduce((s, l) => s + l.cents, 0);
    assert.equal(r.keptCents, priceCents + sum, `seller case ${i}`);
  }
});

test("a dearer home never costs less to buy", () => {
  let last = -1;
  for (let c = 0; c <= 100000000; c += 12347) {
    const { costsCents } = buyerCosts({ ...BUYER, priceCents: c, baseCents: c });
    assert.ok(costsCents >= last, `costs fell to ${costsCents} at ${c}`);
    last = costsCents;
  }
});

// ---------------------------------------------------------------------------
// The seller, ЗДДФЛ
// ---------------------------------------------------------------------------

const RULE = SALE_INCOME_TAX;
const ex = (over) => saleExemption({ home: true, homesUsed: 0, anyUsed: 0, rule: RULE, ...over });

test("a home is free of tax from the day after its third anniversary", () => {
  // чл. 13, ал. 1, т. 1, б. „а“: «повече от три години». Bought 10 May 2023,
  // three years are up on 10 May 2026, so that day is not «more than».
  assert.equal(ex({ acquired: "2023-05-10", sold: "2026-05-10" }), "");
  assert.equal(ex({ acquired: "2023-05-10", sold: "2026-05-11" }), "a");
  assert.equal(ex({ acquired: "2023-05-10", sold: "2025-12-31" }), "");
});

test("three years from 29 February end on 28 February", () => {
  assert.equal(sameDayYearsLater("2024-02-29", 3), "2027-02-28");
  assert.equal(sameDayYearsLater("2024-02-29", 4), "2028-02-29");
  assert.equal(ex({ acquired: "2024-02-29", sold: "2027-02-28" }), "");
  assert.equal(ex({ acquired: "2024-02-29", sold: "2027-03-01" }), "a");
});

test("the first free day is the day after the anniversary, across a year end", () => {
  assert.equal(firstDayPastYears("2023-05-10", 3), "2026-05-11");
  assert.equal(firstDayPastYears("2024-02-29", 3), "2027-03-01");
  assert.equal(firstDayPastYears("2021-12-31", 5), "2027-01-01");
  // The date the page names and the verdict it gives agree on both sides of it.
  for (const acquired of ["2023-05-10", "2024-02-29", "2021-12-31", "2020-03-01"]) {
    const free = firstDayPastYears(acquired, 3);
    const [y, m, d] = free.split("-").map(Number);
    const before = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
    assert.equal(ex({ acquired, sold: free }), "a", `${acquired} on ${free}`);
    assert.notEqual(ex({ acquired, sold: before }), "a", `${acquired} on ${before}`);
  }
});

test("anything else is free after five years, and only for two a year", () => {
  // б. „б“: «до два недвижими имота … повече от 5 години».
  const other = (over) => ex({ home: false, acquired: "2021-03-15", ...over });
  assert.equal(other({ sold: "2026-03-15" }), "");
  assert.equal(other({ sold: "2026-03-16" }), "b");
  // The second property of the year still fits; the third does not.
  assert.equal(other({ sold: "2026-03-16", anyUsed: 1 }), "b");
  assert.equal(other({ sold: "2026-03-16", anyUsed: 2 }), "");
});

test("a second home in a year falls to the five-year rule", () => {
  // Б. „а“ frees ONE home a year. A second one held over five years can still
  // take a б. „б“ place; held four years, it is taxed.
  assert.equal(ex({ acquired: "2020-01-01", sold: "2026-06-01", homesUsed: 1 }), "b");
  assert.equal(ex({ acquired: "2022-01-01", sold: "2026-06-01", homesUsed: 1 }), "");
  // A home that fits both takes б. „а“ and leaves the б. „б“ places alone.
  assert.equal(ex({ acquired: "2015-01-01", sold: "2026-06-01" }), "a");
});

test("dates that cannot be read, or run backwards, give no verdict", () => {
  assert.equal(ex({ acquired: "", sold: "2026-06-01" }), null);
  assert.equal(ex({ acquired: "2026-07-01", sold: "2026-06-01" }), null);
});

test("the tax on a taxable sale, worked by hand", () => {
  // чл. 33, ал. 1 and чл. 48, ал. 1: sold €200 000, bought €120 000. Gain
  // 80 000; a tenth off as expenses, 8 000; 10% of 72 000 is 7 200.
  assert.deepEqual(saleTax(20000000, 12000000, RULE), {
    gainCents: 8000000,
    expensesCents: 800000,
    taxableCents: 7200000,
    taxCents: 720000,
  });
  // A loss is no income: nothing to tax.
  assert.equal(saleTax(10000000, 12000000, RULE).taxCents, 0);
  // чл. 33, ал. 6, т. 3: no documented price counts as zero, so €100 000
  // is all gain: 90 000 after expenses, 9 000 in tax.
  assert.equal(saleTax(10000000, 0, RULE).taxCents, 900000);
});

test("a sale is taxed at the rate pay is, in the year that runs and the one printed", () => {
  // One rate in one act (ЗДДФЛ чл. 48, ал. 1), held in two files by hand.
  const payroll = published("payroll");
  for (const law of [payroll, payroll.next].filter(Boolean)) {
    assert.equal(
      SALE_INCOME_TAX.ratePct,
      Math.round(1e4 * law.income_tax_rate) / 100,
      `the income tax of ${law.effective_year} in payroll.json and SALE_INCOME_TAX.ratePct in deal-law.js`
    );
  }
});

test("the seller's tax never falls as the price rises", () => {
  let last = -1;
  for (let c = 0; c <= 50000000; c += 7919) {
    const { taxCents } = saleTax(c, 12000000, RULE);
    assert.ok(taxCents >= last, `tax fell at ${c}`);
    last = taxCents;
  }
});

test("what the seller keeps is the price less the tax and the agent", () => {
  const r = sellerKeeps({ priceCents: 20000000, taxCents: 720000, commissionBp: 300 });
  assert.deepEqual(
    r.lines.map((l) => [l.key, l.cents]),
    [
      ["incomeTax", -720000],
      ["commission", -600000],
    ]
  );
  assert.equal(r.keptCents, 20000000 - 720000 - 600000);
});
