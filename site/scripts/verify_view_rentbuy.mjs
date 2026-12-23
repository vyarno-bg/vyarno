#!/usr/bin/env node
/**
 * `src/lib/view/rentbuy.js`: which figure goes into which of the two paths.
 *
 * `verify_rent_or_buy.mjs` holds the arithmetic. What is held here is the
 * wiring no formula can see: that the loan is at the published AAR as an
 * effective rate and a typed one as a contract's, that the deal costs what
 * `/sdelka/` says it does, that a blank box is not counted and not guessed,
 * and that the past is read off both ends of the stretch it names.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PAST_YEARS,
  PRICE_STEPS,
  YEARS_DEFAULT,
  YEARS_MAX,
  changeRange,
  rentBuyBasis,
  rentBuyExample,
  rentBuyLeast,
  rentBuyPanel,
  rentBuyPast,
} from "../src/lib/view/rentbuy.js";
import { loanPanel, loanRate } from "../src/lib/view/loan.js";
import { buyerPanel } from "../src/lib/view/deal.js";
import { annuityPayment } from "../src/lib/mirror.js";
import { near } from "./near.mjs";
import { published } from "./published-payload.mjs";

const mortgage = published("mortgage");
const credit = published("credit");
const houseMarket = published("house_market");
const hicp = published("hicp_categories");

const DAY = "2026-12-22";
const basis = rentBuyBasis(mortgage, credit, DAY);
const same = (got, want, eps, what) =>
  assert.ok(near(got, want, eps), `${what}: ${got}, expected ${want}`);

/** A household with every box it needs and none of the optional ones. */
const ASKED = {
  rent: 600,
  price: 150000,
  own: 30000,
  rate: loanRate(3, null),
  termYears: 25,
  years: YEARS_DEFAULT,
  pricePct: 0,
  rentPct: 0,
  upkeep: null,
  savePct: null,
  commissionPct: null,
  limits: basis.limits,
  day: DAY,
};
const at = (over = {}) => rentBuyPanel({ ...ASKED, ...over });

test("the loan inside the comparison is the one /credit/ quotes", () => {
  for (const rate of [loanRate(null, basis.rate.value), loanRate(3.4, basis.rate.value)]) {
    const credit = loanPanel({
      ask: "pay",
      amount: 120000,
      payment: null,
      rate,
      termYears: 25,
      netIncome: null,
      price: null,
      limits: basis.limits,
    });
    const panel = at({ rate });
    // `/credit/` quotes a payment in cents, as a bank charges it; the paths here
    // run on the unrounded one and print whole euros.
    assert.equal(Math.round(panel.payment * 100) / 100, credit.payment, "the payment");
    same(panel.buying.owed, credit.years[YEARS_DEFAULT - 1].owed, 1, "still owed");
  }
});

test("the purchase costs are /sdelka/'s, to the cent", () => {
  // The deal page prices the loan with the least down payment БНБ allows, so
  // that is the household the two pages can be held together on.
  const price = 150000;
  const min = (price * basis.limits.minDownPaymentPct) / 100;
  for (const withLoan of [true, false]) {
    const deal = buyerPanel({
      price,
      taxValuation: null,
      transferPct: 3,
      reliefClaimed: false,
      notaryDrafts: false,
      commissionPct: 2,
      withLoan,
      netSalary: null,
      termYears: 25,
      mortgage,
      day: DAY,
    });
    const panel = at({ price, own: withLoan ? min : price, commissionPct: 2 });
    assert.equal(Math.round(panel.costs * 100), deal.costsCents);
    assert.equal(Math.round(panel.cash * 100), deal.cashCents);
  }
});

test("a blank optional box is not counted and is not filled in", () => {
  const panel = at();
  assert.equal(panel.hasUpkeep, false);
  // A sum typed where a percentage goes: thirty homes' worth of commission.
  assert.equal(at({ commissionPct: 3000 }).costs, panel.costs);
  assert.equal(panel.hasSaving, false);
  assert.ok(!panel.lines.some((l) => l.key === "upkeep" || l.key === "earned"));
  const full = at({ upkeep: 900, savePct: basis.deposit.value });
  assert.equal(full.lines.find((l) => l.key === "upkeep").eur, -9000);
  assert.equal(full.buying.paid, panel.buying.paid + 9000);
  assert.ok(full.lines.some((l) => l.key === "earned" && l.eur < 0));
});

test("every column on the page adds up as printed, to the euro", () => {
  for (const price of [150000, 84139, 123456.78])
    for (const over of [{}, { upkeep: 911, savePct: 1.45 }, { pricePct: -3, rentPct: 5 }])
      for (const years of [1, 7, 30]) {
        const panel = at({ price, years, ...over });
        const { renting, buying } = panel;
        const what = JSON.stringify({ price, years, ...over });
        assert.equal(buying.home - buying.owed + buying.keeps, buying.has, what);
        assert.equal(buying.has - renting.has, panel.gap, what);
        assert.equal(
          panel.lines.reduce((sum, line) => sum + line.eur, 0),
          panel.gap,
          what
        );
        assert.equal(panel.ahead, panel.gap > 0 ? "buying" : "renting", what);
      }
});

test("each box is waited for by name, and only those that decide the answer", () => {
  const blank = { rent: null, price: null, own: null, termYears: null, years: null };
  assert.deepEqual(at({ ...blank, rate: loanRate(null, null) }).missing, [
    "rent",
    "price",
    "own",
    "term",
    "rate",
    "years",
  ]);
  // Unreadable is as unanswered as blank, and 0 is an answer.
  assert.deepEqual(at({ rent: NaN }).missing, ["rent"]);
  assert.deepEqual(at({ rent: 0, own: 0 }).missing, []);
  // No loan needs neither a term nor a rate.
  assert.deepEqual(at({ own: 150000, termYears: null, rate: loanRate(null, null) }).missing, []);
});

test("own money past the price is no loan, not a negative one", () => {
  const panel = at({ own: 200000 });
  assert.equal(panel.loan, 0);
  assert.equal(panel.own, 150000);
  assert.equal(panel.payment, 0);
});

test("the least own money is offered on the day's limits, and the next one until its day", () => {
  const next = {
    ...mortgage.lending_limits,
    effective_from: "2031-03-01",
    min_down_payment_pct: 40,
  };
  const staged = { ...mortgage, lending_limits: { ...mortgage.lending_limits, next } };
  const now = { from: null, pct: 15, eur: 22500 };
  staged.lending_limits.min_down_payment_pct = now.pct;
  const on = (own, day) => rentBuyLeast(150000, own, rentBuyBasis(staged, null, day));
  const soon = { from: "2031-03-01", pct: 40, eur: 60000 };
  assert.deepEqual(on(null, "2031-02-28"), [now, soon]);
  assert.deepEqual(on(15000, "2031-02-28"), [now, soon]);
  // Enough for today and short by the day: only what is still to come is said.
  assert.deepEqual(on(30000, "2031-02-28"), [soon]);
  assert.deepEqual(on(60000, "2031-02-28"), []);
  // From the day the coming share is the only one, and it is in force.
  assert.deepEqual(on(30000, "2031-03-01"), [{ ...soon, from: null }]);
  assert.deepEqual(rentBuyLeast(null, null, basis), []);
});

test("the lines are drawn as far as the years asked for, and past where they meet", () => {
  const ten = at();
  assert.ok(ten.crossings[0].year <= 10);
  assert.equal(ten.months.length, 121);
  const late = at({ pricePct: -3, years: 5 });
  assert.ok(late.crossings[0].year > 5);
  const drawn = (late.months.length - 1) / 12;
  assert.ok(Number.isInteger(drawn) && drawn <= YEARS_MAX);
  assert.ok(drawn >= late.crossings[0].year * 1.25, "the crossing is on the picture's edge");
  assert.equal(at({ years: 80 }).years, YEARS_MAX);
});

test("each step is the reader's own household at that change, and nothing else", () => {
  const steps = at({ rentPct: 2, upkeep: 600 }).steps;
  assert.deepEqual(
    steps.map((s) => s.pct),
    [...PRICE_STEPS]
  );
  for (const step of steps) {
    const own = at({ rentPct: 2, upkeep: 600, pricePct: step.pct });
    assert.deepEqual(step.first, own.crossings[0] ?? null);
  }
});

test("each figure that levels the paths does so at the years being looked at", () => {
  for (const years of [3, 10, 25]) {
    const { level, gap } = at({ years });
    assert.ok(Math.abs(gap) > 1);
    assert.equal(at({ years, rent: level.rent }).ahead, "level", `the rent over ${years}`);
    assert.equal(at({ years, pricePct: level.pricePct }).ahead, "level", `prices over ${years}`);
  }
});

test("the example is the average home, the least down payment and a rent of one payment", () => {
  const eg = rentBuyExample(houseMarket, basis);
  assert.equal(eg.price, Math.round(houseMarket.avg_deal_eur.series_by_period[eg.period].total));
  same(eg.own / eg.price, basis.limits.minDownPaymentPct / 100, 1e-4, "own money");
  assert.equal(eg.termYears, 25);
  assert.equal(eg.rate.basis, "effective", "the published rate is an effective one");
  same(eg.rent, annuityPayment(eg.price - eg.own, eg.rate.pct, eg.termYears, "effective"), 0.5, "");
  const panel = at({ ...eg, rate: eg.rate });
  assert.deepEqual(panel.missing, []);
  const today = rentBuyLeast(eg.price, eg.own, basis).filter((row) => row.from === null);
  assert.deepEqual(today, [], "the example would be refused a loan");
  // The rent stays the payment when the reader moves the rate or the term.
  const mine = rentBuyExample(houseMarket, basis, loanRate(5, null), 80);
  assert.equal(mine.termYears, basis.limits.maturityMaxYears);
  assert.equal(mine.rent, Math.round(at({ ...mine }).payment));
  assert.equal(rentBuyExample(null, basis), null);
  assert.equal(rentBuyExample(houseMarket, rentBuyBasis(null, null, DAY)), null);
});

test("the past is read off both ends it names", () => {
  const past = rentBuyPast(houseMarket, hicp);
  assert.deepEqual(
    past.prices.map((r) => r.years),
    [...PAST_YEARS]
  );
  const index = houseMarket.price_index.series_by_period;
  for (const row of past.prices) {
    assert.equal(Number(row.to.slice(0, 4)) - Number(row.from.slice(0, 4)), row.years);
    assert.equal(row.to.slice(4), row.from.slice(4), "a quarter against another quarter");
    same(
      index[row.from].total * (1 + row.pct / 100) ** row.years,
      index[row.to].total,
      1e-6,
      `prices over ${row.years}`
    );
  }
  const rent = hicp.categories.flatMap((c) => c.groups ?? []).find((g) => g.cp_code === "CP041");
  // The address beside each is the query for that very series and unit.
  assert.match(past.rentsUrl, /prc_hicp_minr\?.*coicop18=CP041&unit=I/);
  assert.match(past.pricesUrl, /\/data\/prc_hpi_q\?/);
  assert.equal(past.rents.length, PAST_YEARS.length);
  assert.equal(past.rents[0].to, Object.keys(rent.index_by_year).sort().at(-1), "not the newest");
  assert.equal(past.prices[0].to, houseMarket.price_index.rate_ref_period, "not the newest");
  for (const row of past.rents)
    same(
      rent.index_by_year[row.from] * (1 + row.pct / 100) ** row.years,
      rent.index_by_year[row.to],
      1e-6,
      `rents over ${row.years}`
    );
});

test("the fall beside the rises is the deepest the series holds", () => {
  const { fall } = rentBuyPast(houseMarket, hicp);
  const index = Object.entries(houseMarket.price_index.series_by_period).sort();
  let deepest = 0;
  for (const [from, a] of index)
    for (const [to, b] of index) if (to > from) deepest = Math.min(deepest, b.total / a.total - 1);
  same(fall.totalPct, 100 * deepest, 1e-9, "the fall");
  same((1 + fall.pct / 100) ** fall.years, 1 + deepest, 1e-9, "a year of it");
});

test("a stretch the series does not reach is left out", () => {
  const short = {
    price_index: { series_by_period: { "2020-Q1": { total: 100 }, "2025-Q1": { total: 110 } } },
  };
  const past = rentBuyPast(short, null);
  assert.deepEqual(
    past.prices.map((r) => r.years),
    [5]
  );
  assert.deepEqual(past.rents, []);
  assert.equal(past.fall, null);
  // Down for two quarters and up again: a dip, and no stretch of years.
  const dip = { "2020-Q1": { total: 100 }, "2020-Q3": { total: 90 }, "2021-Q1": { total: 120 } };
  assert.equal(rentBuyPast({ price_index: { series_by_period: dip } }, null).fall, null);
  assert.deepEqual(rentBuyPast(null, null).prices, []);
});

test("no slider ends short of what happened", () => {
  assert.deepEqual(changeRange([{ pct: 14.3 }, { pct: -9.1 }, null], -10, 10), {
    min: -10,
    max: 14,
  });
  const past = rentBuyPast(houseMarket, hicp);
  const range = changeRange([...past.prices, past.fall], -5, 5);
  for (const row of [...past.prices, past.fall])
    assert.ok(Math.round(row.pct) >= range.min && Math.round(row.pct) <= range.max);
});
