#!/usr/bin/env node
/**
 * What a loan on the reader's own terms costs them (`view/loan.js`).
 *
 * The expected figures are worked by hand from `docs/math.md` §"Mortgage
 * math", never read back off the code: m = (1 + r)^(1/12) − 1 and the payment
 * loan × m / (1 − (1 + m)^−n). What can go wrong here is not the formula, which
 * `verify_mirror_math.mjs` holds, but which figure it is handed: the line a
 * share is read against, the loan a step re-prices, the term after БНБ's cap.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { RATE_STEPS, loanPanel, loanRate } from "../src/lib/view/loan.js";
import { near } from "./near.mjs";

/** БНБ's limits with every figure different, so a swapped field shows. */
const LIMITS = Object.freeze({
  minDownPaymentPct: 15,
  dstiMaxPct: 45,
  maturityMaxYears: 30,
  prudentDstiPct: 30,
});

const ask = (over) =>
  loanPanel({
    ask: "pay",
    amount: 100000,
    payment: null,
    ratePct: 2.43,
    termYears: 25,
    netIncome: null,
    price: null,
    limits: LIMITS,
    ...over,
  });

test("the reader's own rate is used where it is one, the published one where it is not", () => {
  assert.deepEqual(loanRate(3.1, 2.43), { pct: 3.1, own: true });
  assert.deepEqual(loanRate(0, 2.43), { pct: 0, own: true }, "a 0% offer is an offer");
  assert.deepEqual(loanRate(null, 2.43), { pct: 2.43, own: false });
  assert.deepEqual(loanRate(NaN, 2.43), { pct: 2.43, own: false });
  assert.deepEqual(loanRate(-1, 2.43), { pct: 2.43, own: false });
  assert.deepEqual(loanRate(250, 2.43), { pct: 2.43, own: false });
  assert.deepEqual(loanRate(null, null), { pct: null, own: false });
});

test("a €100,000 loan over 25 years at 2.43% is the receipt worked by hand", () => {
  // m = 1.0243^(1/12) − 1 = 0.00200279; 100000 × m / (1 − (1 + m)^−300)
  // = 443.7648; × 300 = 133,129.44, of which 33,129.44 is interest.
  const p = ask();
  assert.equal(p.missing, null);
  assert.ok(near(p.payment, 443.7648, 5e-5), `payment ${p.payment}`);
  assert.equal(p.loan, 100000);
  assert.equal(p.months, 300);
  assert.ok(near(p.totalPaid, 133129.44, 0.005));
  assert.ok(near(p.interest, 33129.44, 0.005));
  assert.equal(p.years.length, 25);
  assert.ok(near(p.years[0].interest, 2370.95, 0.005), "the first year's interest");
});

test("the two questions are one loan read from either end", () => {
  const forward = ask();
  const back = ask({ ask: "borrow", amount: null, payment: forward.payment });
  assert.ok(near(back.loan, 100000, 1e-6), `the payment buys back ${back.loan}`);
  assert.ok(near(back.interest, forward.interest, 1e-6));
  // And the other way round, from a payment somebody can carry.
  const carry = ask({ ask: "borrow", amount: null, payment: 600 });
  assert.ok(near(ask({ amount: carry.loan }).payment, 600, 1e-9));
});

test("each step re-prices the same loan over the same term, a point at a time", () => {
  // By hand, as above at 3.43%, 4.43% and 5.43%: 494.0635, 546.9317, 602.1640.
  const p = ask();
  assert.deepEqual(
    p.steps.map((s) => s.plus),
    [...RATE_STEPS]
  );
  for (const [i, want] of [494.0635, 546.9317, 602.164].entries()) {
    assert.ok(near(p.steps[i].payment, want, 5e-4), `+${p.steps[i].plus}: ${p.steps[i].payment}`);
    assert.ok(near(p.steps[i].more, want - 443.7648, 5e-4));
  }
  // Asked from the payment, the steps are still that loan's, not a new one.
  const back = ask({ ask: "borrow", amount: null, payment: p.payment });
  assert.ok(near(back.steps[0].payment, 494.0635, 5e-4));
});

test("the answer names the box it is waiting for, and quotes nothing until then", () => {
  assert.deepEqual(ask({ amount: null }), { missing: "amount" });
  assert.deepEqual(ask({ amount: 0 }), { missing: "amount" });
  assert.deepEqual(ask({ ask: "borrow", amount: 100000 }), { missing: "payment" });
  assert.deepEqual(ask({ termYears: null }), { missing: "term" });
  assert.deepEqual(ask({ termYears: 0 }), { missing: "term" });
  assert.deepEqual(ask({ ratePct: null }), { missing: "rate" });
});

test("a term past БНБ's ceiling is priced at the ceiling, and says it was cut", () => {
  const p = ask({ termYears: 40 });
  assert.equal(p.term, 30);
  assert.equal(p.termCut, true);
  assert.ok(near(p.payment, ask({ termYears: 30 }).payment, 1e-9));
  assert.equal(ask().termCut, false);
});

test("the share of net pay is read against our 30%, with БНБ's ceiling beside it", () => {
  // 443.76 of 1,500 is 29.58%, printed 30, which is the line and not over it.
  const at = ask({ netIncome: 1500 }).share;
  assert.equal(at.shown, 30);
  assert.equal(at.side, "at");
  assert.equal(at.linePct, LIMITS.prudentDstiPct);
  assert.equal(at.ceilingPct, LIMITS.dstiMaxPct);
  assert.equal(at.lineEur, 450);
  // 443.76 of 1,200 is 37%: over our line, under БНБ's 45%.
  const over = ask({ netIncome: 1200 }).share;
  assert.equal(over.side, "over");
  assert.equal(over.overCeiling, false);
  // 443.76 of 900 is 49%: over both.
  const both = ask({ netIncome: 900 }).share;
  assert.equal(both.overCeiling, true);
  // A ceiling raised past the default scale stays on it, and so does a share
  // past every line.
  const raised = ask({ netIncome: 1500, limits: { ...LIMITS, dstiMaxPct: 70 } }).share;
  const far = ask({ netIncome: 500 }).share;
  for (const share of [at, over, both, raised, far]) {
    assert.ok(share.scaleMax >= 60 && share.scaleMax > share.shown, `scale ${share.scaleMax}`);
    assert.ok(share.scaleMax > share.ceilingPct, `БНБ's ${share.ceilingPct}% is off the scale`);
  }
  assert.equal(ask().share, null, "no net income, no share");
});

test("the loan against a price says the down payment БНБ requires and which side it is on", () => {
  const under = ask({ price: 150000 }).price;
  assert.equal(under.maxLtvPct, 85);
  assert.equal(under.side, "under");
  assert.equal(under.downPayment, 50000);
  assert.equal(under.minDown, 22500);
  // 127,500 on 150,000 is the limit exactly.
  assert.equal(ask({ amount: 127500, price: 150000 }).price.side, "at");
  // €100 short of it, which a share printed as «85%» would hide.
  const over = ask({ amount: 127600, price: 150000 }).price;
  assert.equal(over.side, "over");
  assert.equal(over.short, 100);
  assert.notEqual(Number(over.ltvPct.toFixed(over.ltvDigits)), 85);
  assert.equal(ask().price, null, "no price, no loan-to-value");
});
