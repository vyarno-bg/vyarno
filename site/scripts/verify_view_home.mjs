#!/usr/bin/env node
/**
 * What a home costs the reader who is buying one.
 *
 * Every input the annuity takes is a wrong number waiting to be plausible.
 * The AAR is what the payment is amortised from — the APRC is for comparing
 * offers and the outstanding-stock rate answers a third question (docs/math.md
 * §"Three rates"). The down payment comes from the published БНБ minimum
 * rather than from the caller, the term is clamped to the published maturity
 * ceiling before anything is quoted, and the affordability line is drawn at
 * our 30% of net rather than the 50% the regulator permits. A €/m² has to
 * price the home the bracket beside it names, or the total and the rate it was
 * built from describe two different cities.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  MAX_HOME_M2,
  clampTerm,
  homeArea,
  homePriceBasis,
  homePriceFor,
  downPaymentAhead,
  lendingLimitsAhead,
  lendingLimitsOn,
  mortgageInForce,
  mortgagePanel,
  offlineLendingLimits,
  termIsUsable,
} from "../src/lib/view/home.js";
import { loanRate } from "../src/lib/view/loan.js";
import { HOME } from "../src/lib/content.js";
import { mortgageLendingLimits } from "../src/lib/data.js";
import { annuityPayment } from "../src/lib/mirror.js";
import { number } from "../src/lib/format.js";
import { published } from "./published-payload.mjs";
import { near } from "./near.mjs";

const read = published;

/**
 * The BNB limits as published — the shape `mortgagePanel` consumes.
 *
 * **Every DSTI figure published carries a different number, and the fixture has
 * to keep them different.** A `limits` that omits `observedDstiPct` cannot tell
 * a cap read from our prudent line apart from one read from the market's
 * observed average: both land on the `?? 30` fallback, so `capPct === 30` holds
 * either way. On the published 38.5 the cap on €1486 net moves €446 → €572,
 * `maxPrice` rises ~28%, and the over-the-line warning stops firing for the band
 * of readers between the two.
 */
const LIMITS = {
  minDownPaymentPct: 15,
  dstiMaxPct: 50,
  maturityMaxYears: 30,
  prudentDstiPct: 30,
  observedDstiPct: 38.5,
};

// ---------------------------------------------------------------------------
// The home block
// ---------------------------------------------------------------------------

test("homePriceFor uses the typed price only in manual mode", () => {
  const real = { eurPerM2: 2500, m2: 70 };
  assert.equal(homePriceFor({ priceMode: "auto", manualPrice: 99999, ...real }), 175000);
  assert.equal(homePriceFor({ priceMode: "manual", manualPrice: 150000, ...real }), 150000);
  // Manual mode with nothing typed yet falls back to the market price rather
  // than pricing a €0 home.
  assert.equal(homePriceFor({ priceMode: "manual", manualPrice: 0, ...real }), 175000);
});

test("homePriceFor prices nothing where the city has no €/m²", () => {
  // An ordinary state: a reader who has picked no област, and one whose област
  // имот.bg publish no city for. Null and undefined are what a payload without
  // the row hands over, and either would print as NaN euro.
  for (const eurPerM2 of [0, null, undefined]) {
    const none = { eurPerM2, m2: 70 };
    assert.equal(homePriceFor({ priceMode: "auto", manualPrice: 0, ...none }), 0);
    assert.equal(
      homePriceFor({ priceMode: "auto", manualPrice: 99999, ...none }),
      0,
      "auto mode reached for a price the reader typed for a different question"
    );
    assert.equal(homePriceFor({ priceMode: "manual", manualPrice: 0, ...none }), 0);
    // A price the reader typed stands whatever имот.bg publish — it is the one
    // they are asking about.
    assert.equal(homePriceFor({ priceMode: "manual", manualPrice: 150000, ...none }), 150000);
  }
});

test("the €/m² in the bracket is the one the total beside it was built from", () => {
  // **The sentence quotes both in one breath, so they have to be the same
  // price.** They were not in manual mode: «70 м² в София ≈ €200 000
  // (≈2501€/м², медиана)» over a price the reader typed, where 200 000 ÷ 70 is
  // 2857. Both figures were real, and the bracket explained the other one —
  // имот.bg's median, captioned as the basis of a price имот.bg had nothing to
  // do with.
  const real = { eurPerM2: 2500, m2: 70 };
  const auto = homePriceBasis({ priceMode: "auto", manualPrice: 0, ...real });
  assert.deepEqual(auto, { eurPerM2: 2500, isOwn: false });

  const own = homePriceBasis({ priceMode: "manual", manualPrice: 200000, ...real });
  assert.equal(own.isOwn, true);
  assert.ok(near(own.eurPerM2, 200000 / 70, 1e-9));
  // The identity that matters: the quoted €/m² times the area IS the total in
  // the same sentence, whichever mode produced it.
  for (const args of [
    { priceMode: "auto", manualPrice: 0, ...real },
    { priceMode: "manual", manualPrice: 200000, ...real },
    { priceMode: "manual", manualPrice: 0, ...real },
  ]) {
    assert.ok(
      near(homePriceBasis(args).eurPerM2 * args.m2, homePriceFor(args), 1e-6),
      `the bracket describes a different price from the total: ${JSON.stringify(args)}`
    );
  }
  // And with no published median the auto reading is nothing, matching the
  // zero `homePriceFor` returns there.
  const none = { eurPerM2: null, m2: 70 };
  assert.deepEqual(homePriceBasis({ priceMode: "auto", manualPrice: 0, ...none }), {
    eurPerM2: 0,
    isOwn: false,
  });
});

test("clampTerm holds the term at the BNB maturity ceiling", () => {
  // The input's `max` stops the spinner but not a typed or restored value.
  // A 40-year quote is a payment no BG bank can legally originate.
  assert.equal(clampTerm(40, LIMITS), 30);
  assert.equal(clampTerm(25, LIMITS), 25);
  assert.equal(clampTerm(40, {}), 30, "with no published limits, still cap at 30");
});

test("clampTerm leaves an emptied term empty rather than making it a zero-year loan", () => {
  // The clamp is written back into the bound box on every pass, so a reader
  // clearing the term to retype it watched «0» appear under the cursor and
  // typed «020» — and the zero-year annuity it priced is an infinite payment.
  assert.equal(clampTerm(null, LIMITS), null);
  assert.ok(Number.isNaN(clampTerm(NaN, LIMITS)));
});

test("mortgagePanel quotes nothing over a term it cannot price", () => {
  // The box's `min` does not stop a typed, cleared or restored value. A
  // zero-year annuity is an infinite payment, and a negative term gives a
  // negative one — which sat "under the line".
  const args = { price: 150000, ratePct: 2.43, netSalary: 2500, eurPerM2: 2000, limits: LIMITS };
  for (const termYears of [null, NaN, 0, -5, 0.5]) {
    assert.equal(termIsUsable(termYears), false, `${termYears} passed as a term`);
    const p = mortgagePanel({ ...args, termYears });
    assert.equal(p.termMissing, true, `term ${termYears} was priced`);
    for (const key of ["payment", "sharePct", "capGap", "maxLoan", "maxPrice", "maxM2"]) {
      assert.equal(p[key], 0, `${key} is ${p[key]} over a term of ${termYears}`);
    }
    assert.equal(p.overCap, false);
    // The loan does not depend on the term, so it is still what the price says.
    assert.ok(near(p.loan, 127500, 1e-9));
  }
  const priced = mortgagePanel({ ...args, termYears: 25 });
  assert.equal(priced.termMissing, false);
  assert.ok(priced.payment > 0 && Number.isFinite(priced.payment));
});

test("mortgagePanel quotes nothing without a rate", () => {
  // `Math.pow(1 + null / 100, …)` is 1, so a rate that never loaded prices the
  // loan at 0%: the smallest payment there is, under the line for everybody.
  const args = { price: 150000, termYears: 25, netSalary: 2500, eurPerM2: 2000, limits: LIMITS };
  for (const ratePct of [null, undefined, NaN]) {
    const p = mortgagePanel({ ...args, ratePct });
    assert.equal(p.rateMissing, true, `a rate of ${ratePct} was priced`);
    for (const key of ["payment", "sharePct", "capGap", "maxLoan", "maxPrice", "maxM2"]) {
      assert.equal(p[key], 0, `${key} is ${p[key]} at a rate of ${ratePct}`);
    }
    assert.equal(p.overCap, false);
  }
  // A real 0% is a rate, and somebody can be offered one.
  const free = mortgagePanel({ ...args, ratePct: 0 });
  assert.equal(free.rateMissing, false);
  assert.ok(near(free.payment, 127500 / 300, 1e-9));
});

test("mortgagePanel amortises the AAR, never the fee-inclusive APRC", () => {
  // docs/data-sources.md §"A plausible number is not a verified number". The
  // APRC (2.77% at 2026-05) folds fees into an annualised
  // figure; compounding them monthly overstates the payment. At the published
  // Sofia median this is ~€24/month — plausible enough that no sanity band
  // would catch it, which is exactly why it needs a test.
  const args = {
    price: 175070,
    ratePct: 2.43,
    termYears: 25,
    netSalary: 1486,
    eurPerM2: 2501,
    limits: LIMITS,
  };
  const aar = mortgagePanel(args);
  const aprc = mortgagePanel({ ...args, ratePct: 2.77 });
  assert.ok(near(aar.payment, annuityPayment(175070 * 0.85, 2.43, 25), 1e-9));
  assert.ok(
    aprc.payment - aar.payment > 15,
    `APRC vs AAR must be a visible €/month gap, got ${aprc.payment - aar.payment}`
  );
  // Pin the shipped figure so a silent rate swap moves it.
  assert.ok(aar.payment > 655 && aar.payment < 670, aar.payment);
});

test("a typed rate costs here what the same rate costs on /credit/", () => {
  // 85% of the price at a contract's rate, a twelfth of it a month
  // (`docs/math.md`). The same digits taken for a published average pay 3 to 7
  // euro less, which no band catches.
  for (const [price, typed, termYears, payment] of [
    [175350, 3, 25, 706.8],
    [100000, 3.5, 30, 381.69],
    [100000, 5, 20, 560.96],
    [200000, 4, 30, 811.61],
  ]) {
    const { pct, basis } = loanRate(typed, 2.43);
    const p = mortgagePanel({
      price,
      ratePct: pct,
      rateBasis: basis,
      termYears,
      netSalary: 2000,
      eurPerM2: 2000,
      limits: LIMITS,
    });
    assert.ok(near(p.payment, payment, 0.005), `${typed}% over ${termYears}: ${p.payment}`);
    // …and back: what the 30% line pays for, at the same kind of rate.
    assert.ok(near(annuityPayment(p.maxLoan, pct, termYears, basis), p.capEur, 1e-6));
  }
});

test("a price typed into the size box prices no home", () => {
  assert.equal(homeArea(70), 70);
  assert.equal(homeArea(MAX_HOME_M2), MAX_HOME_M2);
  for (const m2 of [0, -5, null, undefined, NaN, 120000]) assert.equal(homeArea(m2), 0, `${m2}`);
});

test("mortgagePanel takes the down payment from the published BNB cap, not the caller", () => {
  // LTV-O is capped at 85%, so 15% down is the largest loan a BG bank may
  // legally write. A caller must not be able to quote a 0%-down payment.
  const p = mortgagePanel({
    price: 200000,
    ratePct: 2.5,
    termYears: 25,
    netSalary: 1500,
    eurPerM2: 2500,
    limits: LIMITS,
    // these are ignored on purpose — the function reads `limits`
    downPaymentPct: 0,
    minDownPaymentPct: 0,
  });
  assert.equal(p.downPaymentPct, 15);
  assert.equal(p.loan, 170000);
  assert.equal(p.downPayment, 30000);
});

test("mortgagePanel draws the affordability line at OUR 30%, not the regulator's 50%", () => {
  // docs/principles.md P7. A payment a bank will approve is not a payment that leaves
  // room to live; adopting the legal ceiling would make homes look reachable.
  const p = mortgagePanel({
    price: 175070,
    ratePct: 2.43,
    termYears: 25,
    netSalary: 1486,
    eurPerM2: 2501,
    limits: LIMITS,
  });
  assert.equal(p.capPct, 30);
  assert.ok(near(p.capEur, 1486 * 0.3, 1e-9));
  assert.ok(p.capPct < LIMITS.dstiMaxPct, "our line must stay stricter than the law");
  assert.ok(
    p.capPct < LIMITS.observedDstiPct,
    "our line must stay stricter than what the average BG borrower actually carries"
  );
  // At the published Sofia median this purchase IS a stretch, and the app has
  // to keep saying so.
  assert.ok(p.overCap, "the Sofia median at the average wage must read as over the line");
  assert.ok(p.sharePct > 40 && p.sharePct < 50, p.sharePct);
});

test("mortgagePanel's fallback affordability line is 30%, not the regulator's 50%", () => {
  // The `?? 30` default holds when a degraded mortgage.json carries no
  // `prudent_dsti_pct`. The test above always passes a complete `limits`, so
  // that branch was unexercised — `?? 30` could become `?? 50` (the ceiling the
  // 30% line exists to undercut, docs/principles.md P7) with every suite green.
  const partial = { minDownPaymentPct: 15, maturityMaxYears: 30 };
  const p = mortgagePanel({
    price: 175070,
    ratePct: 2.43,
    termYears: 25,
    netSalary: 1486,
    eurPerM2: 2501,
    limits: partial,
  });
  assert.equal(p.capPct, 30, "the fallback line must be our 30%, not the 50% BNB permits");
  assert.ok(near(p.capEur, 1486 * 0.3, 1e-9));
});

test("mortgagePanel's fallback down payment is the 15% BNB minimum, not nothing", () => {
  // The sibling of the branch above, on the other constant a degraded
  // mortgage.json can leave out. Every test that quotes a payment passes a
  // complete `limits`, so `?? 15` could become `?? 0` and quote a 100% loan —
  // €200,000 borrowed against a home a BG bank may only write 85% of, with a
  // payment ~18% higher than any offer the reader could sign.
  const partial = { prudentDstiPct: 30, maturityMaxYears: 30 };
  const p = mortgagePanel({
    price: 200000,
    ratePct: 2.43,
    termYears: 25,
    netSalary: 1486,
    eurPerM2: 2501,
    limits: partial,
  });
  assert.equal(p.downPaymentPct, 15, "the fallback deposit must be the published LTV-O floor");
  assert.equal(p.loan, 170000);
  assert.equal(p.downPayment, 30000);
});

test("capGap is signed from the reader's side of the line, over and under", () => {
  // `HomeRow.svelte` branches on `mortCapGap > 0` for the whole verdict — the
  // bar colour, the «над»/«под» word and the euro figure beside it. With the
  // subtraction the other way round a reader €215/month OVER the line is told
  // in the green colour that they are €215 under it, and the sentence and the
  // number are both wrong in the direction that sells the purchase. Zero has no
  // sign, so the round-trip case below cannot see this.
  const base = { ratePct: 2.43, termYears: 25, netSalary: 1486, eurPerM2: 2501, limits: LIMITS };
  const over = mortgagePanel({ ...base, price: 175070 });
  assert.ok(over.overCap);
  assert.ok(over.capGap > 0, `over the line the gap must read positive, got ${over.capGap}`);
  assert.ok(near(over.capGap, over.payment - over.capEur, 1e-9));

  const under = mortgagePanel({ ...base, price: 90000 });
  assert.ok(!under.overCap);
  assert.ok(under.capGap < 0, `under the line the gap must read negative, got ${under.capGap}`);
  assert.ok(near(-under.capGap, under.capEur - under.payment, 1e-9));
});

test("the row's verdict, its share and its euro gap agree on which side of the line", () => {
  // The row prints the share to the whole percent and the gap in euros, and
  // states a side between them. Judged on the unrounded payment, «30%» stands
  // beside «€1/мес над» and, where the gap is under half a euro, beside «€0/мес
  // над». Swept across a band of incomes either side of the line.
  const base = { price: 175070, ratePct: 2.43, termYears: 25, eurPerM2: 2501, limits: LIMITS };
  const { payment } = mortgagePanel({ ...base, netSalary: 2000 });
  for (let net = payment / 0.32; net <= payment / 0.28; net += 0.37) {
    const p = mortgagePanel({ ...base, netSalary: net });
    const v = p.capVerdict;
    const share = number(v.shown, 0, "bg");
    assert.equal(share, number(p.sharePct, 0, "bg"), `the share is shown as ${v.shown}`);
    const gap = number(Math.abs(p.capGap), v.gapDigits, "bg");
    const label = `€${net.toFixed(2)} net: «${share}%», ${v.side}, gap «${gap}»`;
    if (v.side === "over")
      assert.ok(Number(share) > 30 && p.capGap > 0 && /[1-9]/.test(gap), label);
    if (v.side === "under")
      assert.ok(Number(share) < 30 && p.capGap < 0 && /[1-9]/.test(gap), label);
    if (v.side === "at") assert.equal(share, "30", label);
    assert.equal(v.onLine, v.side === "at" && !/[1-9]/.test(gap), label);
    if (p.sharePct > 30) assert.notEqual(v.side, "under", label);
  }
  // A small enough income puts a whole share point under half a euro, and the
  // gap prints in cents rather than as €0 beside "over".
  const tiny = mortgagePanel({ ...base, price: 5000, netSalary: 0 });
  const small = mortgagePanel({ ...base, price: 5000, netSalary: tiny.payment / 0.306 });
  assert.equal(small.capVerdict.side, "over");
  assert.equal(small.capVerdict.gapDigits, 2);
  assert.match(number(small.capGap, 2, "bg"), /[1-9]/);
});

test("mortgagePanel's reverse calc round-trips against its own forward calc", () => {
  const p = mortgagePanel({
    price: 175070,
    ratePct: 2.43,
    termYears: 25,
    netSalary: 1486,
    eurPerM2: 2501,
    limits: LIMITS,
  });
  // A home priced at exactly maxPrice must land exactly on the cap.
  const atCap = mortgagePanel({
    price: p.maxPrice,
    ratePct: 2.43,
    termYears: 25,
    netSalary: 1486,
    eurPerM2: 2501,
    limits: LIMITS,
  });
  assert.ok(near(atCap.payment, p.capEur, 1e-6), `${atCap.payment} vs ${p.capEur}`);
  assert.ok(near(atCap.capGap, 0, 1e-6));
  assert.ok(near(p.maxM2, p.maxPrice / 2501, 1e-9));
});

test("mortgagePanel clamps an over-long term before quoting anything", () => {
  const long = mortgagePanel({
    price: 175070,
    ratePct: 2.43,
    termYears: 40,
    netSalary: 1486,
    eurPerM2: 2501,
    limits: LIMITS,
  });
  const capped = mortgagePanel({
    price: 175070,
    ratePct: 2.43,
    termYears: 30,
    netSalary: 1486,
    eurPerM2: 2501,
    limits: LIMITS,
  });
  assert.ok(near(long.payment, capped.payment, 1e-9), "a 40y term must quote as 30y");
});

test("mortgagePanel degrades without a salary instead of dividing by zero", () => {
  const p = mortgagePanel({
    price: 175070,
    ratePct: 2.43,
    termYears: 25,
    netSalary: 0,
    eurPerM2: 2501,
    limits: LIMITS,
  });
  assert.equal(p.sharePct, 0);
  assert.equal(p.capEur, 0);
  assert.equal(p.maxLoan, 0);
});

// ---------------------------------------------------------------------------
// Which БНБ decision binds on the reader's date
// ---------------------------------------------------------------------------

/** A payload built between a decision's announcement and its first day. */
const ANNOUNCED = {
  as_of: "2030-05-10",
  new_business: { value_pct: 2.5 },
  lending_limits: {
    effective_from: "2024-10-01",
    ltv_max_pct: 85,
    min_down_payment_pct: 15,
    dsti_max_pct: 50,
    maturity_max_years: 30,
    prudent_dsti_pct: 30,
    observed_weighted_avg_dsti_pct: 38.5,
    source_url: "https://www.bnb.bg/old",
    next: {
      effective_from: "2030-06-01",
      ltv_max_pct: 80,
      min_down_payment_pct: 20,
      dsti_max_pct: 45,
      maturity_max_years: 30,
      prudent_dsti_pct: 30,
      observed_weighted_avg_dsti_pct: 38.5,
      source_url: "https://www.bnb.bg/new",
    },
  },
};

test("the announced limits bind from their own day and not before", () => {
  // The day is БНБ's. A payload rebuilt a week late must not leave the page
  // quoting a down payment no bank may accept, and one rebuilt early must not
  // apply a limit that does not bind yet.
  assert.equal(mortgageInForce(ANNOUNCED, "2030-05-31"), ANNOUNCED);
  const day = mortgageInForce(ANNOUNCED, "2030-06-01");
  assert.equal(day.lending_limits.min_down_payment_pct, 20);
  assert.equal(day.lending_limits.dsti_max_pct, 45);
  assert.equal(day.lending_limits.effective_from, "2030-06-01");
  assert.equal(day.lending_limits.source_url, "https://www.bnb.bg/new");
  // Only the limits move; the rates beside them are the payload's own.
  assert.equal(day.new_business, ANNOUNCED.new_business);
  assert.equal(ANNOUNCED.lending_limits.min_down_payment_pct, 15, "the payload was mutated");

  // What the formulas are handed, end to end: the loan is the price less the
  // down payment, so the same home is a smaller loan from the day.
  const panel = (today) =>
    mortgagePanel({
      price: 200000,
      ratePct: 2.5,
      termYears: 25,
      netSalary: 2500,
      eurPerM2: 2000,
      limits: mortgageLendingLimits(mortgageInForce(ANNOUNCED, today)),
    });
  assert.equal(panel("2030-05-31").loan, 170000);
  assert.equal(panel("2030-06-01").loan, 160000);
  assert.equal(panel("2030-06-01").downPayment, 40000);

  // No reader's date (the build), no `next`, or a `next` with no usable day:
  // the payload as it came.
  const { next: _next, ...alone } = ANNOUNCED.lending_limits;
  const plain = { ...ANNOUNCED, lending_limits: alone };
  const undated = { ...ANNOUNCED, lending_limits: { ...alone, next: { dsti_max_pct: 45 } } };
  assert.equal(mortgageInForce(ANNOUNCED, ""), ANNOUNCED);
  assert.equal(mortgageInForce(plain, "2031-01-01"), plain);
  assert.equal(mortgageInForce(undated, "2031-01-01"), undated);
  assert.equal(mortgageInForce(null, "2031-01-01"), null);
});

test("a decision ahead is announced with today's figure beside each one it moves", () => {
  const ahead = lendingLimitsAhead(ANNOUNCED, "2030-05-31");
  assert.equal(ahead.effectiveFrom, "2030-06-01");
  assert.equal(ahead.sourceUrl, "https://www.bnb.bg/new");
  // The term does not move, so it is not in the sentence: «30 г. (сега 30 г.)»
  // is a change announced where there is none.
  assert.deepEqual(ahead.changes, [
    { limit: "down", now: 15, next: 20 },
    { limit: "dsti", now: 50, next: 45 },
  ]);
  // From its day it is the law in force and no longer news.
  assert.equal(lendingLimitsAhead(ANNOUNCED, "2030-06-01"), null);
  // The build has no reader's day, so it is the payload's own: the served page
  // prints the limits of that day and says what follows them.
  assert.deepEqual(lendingLimitsAhead(ANNOUNCED, ""), ahead);
  assert.equal(lendingLimitsAhead({ ...ANNOUNCED, as_of: "2030-06-01" }, ""), null);
  assert.equal(lendingLimitsAhead(null, "2030-05-31"), null);
  // A set ahead that moves none of the three says nothing.
  const same = {
    lending_limits: {
      ...ANNOUNCED.lending_limits,
      next: { ...ANNOUNCED.lending_limits, next: undefined, effective_from: "2030-06-01" },
    },
  };
  assert.equal(lendingLimitsAhead(same, "2030-05-31"), null);
});

test("the own money a home takes from the day stands beside today's until the day", () => {
  const soon = (day, price = 100000) => downPaymentAhead(price, lendingLimitsAhead(ANNOUNCED, day));
  assert.deepEqual(soon("2030-05-31"), {
    from: "2030-06-01",
    pct: 20,
    eur: 20000,
    nowEur: 15000,
    sourceUrl: "https://www.bnb.bg/new",
  });
  // On the day it is the only one: nothing is ahead, and the panel asks it.
  assert.equal(soon("2030-06-01"), null);
  assert.equal(soon("2030-05-31", null), null);
  assert.equal(soon("2030-05-31", 0), null);
  // A decision that moves only the payment's share says nothing about it.
  const { next } = ANNOUNCED.lending_limits;
  const dstiOnly = {
    ...ANNOUNCED,
    lending_limits: { ...ANNOUNCED.lending_limits, next: { ...next, min_down_payment_pct: 15 } },
  };
  assert.equal(downPaymentAhead(100000, lendingLimitsAhead(dstiOnly, "2030-05-31")), null);
});

test("with no payload the page falls back to the limits of the reader's day", () => {
  const rows = [
    { from: "2024-10-01", minDownPaymentPct: 15, dstiMaxPct: 50, maturityMaxYears: 30 },
    { from: "2030-06-01", minDownPaymentPct: 20, dstiMaxPct: 45, maturityMaxYears: 30 },
  ];
  assert.equal(offlineLendingLimits(rows, "2030-05-31"), rows[0]);
  assert.equal(offlineLendingLimits(rows, "2030-06-01"), rows[1]);
  assert.equal(offlineLendingLimits(rows, ""), rows[0]);
  assert.equal(offlineLendingLimits(rows, "2020-01-01"), rows[0]);
  // And that row is what an absent payload is read as.
  const l = mortgageLendingLimits(null, offlineLendingLimits(rows, "2030-06-01"));
  assert.equal(l.minDownPaymentPct, 20);
  assert.equal(l.dstiMaxPct, 45);
  assert.equal(l.prudentDstiPct, 30, "our own line is not БНБ's to move");
});

test("a loan is bound by the limits of its own day, published or not", () => {
  // The one choice `/sdelka/` and `/credit/` both price a loan under: the
  // payload's decision in force on the day, and with no payload the offline
  // row for that same day rather than the first one ever written.
  assert.equal(lendingLimitsOn(ANNOUNCED, "2030-05-31").minDownPaymentPct, 15);
  assert.equal(lendingLimitsOn(ANNOUNCED, "2030-06-01").minDownPaymentPct, 20);
  assert.equal(lendingLimitsOn(ANNOUNCED, "2030-06-01").dstiMaxPct, 45);
  assert.equal(lendingLimitsOn(ANNOUNCED, "2030-06-01").sourceUrl, "https://www.bnb.bg/new");
  const later = HOME.lendingLimits.at(-1);
  assert.equal(lendingLimitsOn(null, later.from).minDownPaymentPct, later.minDownPaymentPct);
  assert.equal(
    lendingLimitsOn(null, "").minDownPaymentPct,
    HOME.lendingLimits[0].minDownPaymentPct
  );
  assert.equal(lendingLimitsOn(null, later.from).prudentDstiPct, 30);
});

test("the offline limits are the published ones, on each day the payload speaks for", () => {
  // `HOME.lendingLimits` is a second copy of a legal figure. The pipeline's
  // suite holds it to the table; this holds it to what actually shipped, on
  // the payload's own day and on the day its `next` starts.
  const m = read("mortgage");
  if (!m) return;
  const days = [m.as_of, m.lending_limits.next?.effective_from].filter(Boolean);
  for (const day of days) {
    const live = mortgageLendingLimits(mortgageInForce(m, day));
    const offline = offlineLendingLimits(HOME.lendingLimits, day);
    assert.equal(offline.minDownPaymentPct, live.minDownPaymentPct, day);
    assert.equal(offline.dstiMaxPct, live.dstiMaxPct, day);
    assert.equal(offline.maturityMaxYears, live.maturityMaxYears, day);
  }
  const from = HOME.lendingLimits.map((r) => r.from);
  assert.deepEqual(from, [...from].sort(), "offlineLendingLimits reads the rows oldest first");
});

test("the published limits keep our line stricter than the law and the market", () => {
  const m = read("mortgage");
  if (!m) return;
  const l = m.lending_limits;
  assert.ok(l.prudent_dsti_pct < l.observed_weighted_avg_dsti_pct);
  assert.ok(l.observed_weighted_avg_dsti_pct < l.dsti_max_pct);
  // The same ordering under a decision already announced: a tighter ceiling
  // may not come down to our line, or under what borrowers carry, unremarked.
  if (l.next) {
    assert.equal(l.next.prudent_dsti_pct, l.prudent_dsti_pct);
    assert.ok(l.next.prudent_dsti_pct < l.next.observed_weighted_avg_dsti_pct);
    assert.ok(l.next.observed_weighted_avg_dsti_pct < l.next.dsti_max_pct);
  }
});
