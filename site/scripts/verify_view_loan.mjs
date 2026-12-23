#!/usr/bin/env node
/**
 * What a loan on the reader's own terms costs them (`view/loan.js`).
 *
 * The expected figures are worked by hand from `docs/math.md` §"Mortgage
 * math", never read back off the code: m = (1 + r)^(1/12) − 1 for the published
 * rate, m = r/12 for the reader's own, and the payment loan × m / (1 − (1 + m)^−n).
 * What can go wrong here is not the formula, which `verify_mirror_math.mjs`
 * holds, but which figure it is handed: the kind of rate, the line a share is
 * read against, the loan a step re-prices, the term after БНБ's cap.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { RATE_STEPS, loanExample, loanPanel, loanRate } from "../src/lib/view/loan.js";
import { near } from "./near.mjs";

/** БНБ's limits with every figure different, so a swapped field shows. */
const LIMITS = Object.freeze({
  minDownPaymentPct: 15,
  dstiMaxPct: 45,
  maturityMaxYears: 30,
  prudentDstiPct: 30,
});

const typed = (over) => ({
  ask: "pay",
  amount: 100000,
  payment: null,
  rate: loanRate(null, 2.43),
  termYears: 25,
  netIncome: null,
  price: null,
  limits: LIMITS,
  ...over,
});
const ask = (over) => loanPanel(typed(over));

test("the reader's own rate is used where it is one, the published one where it is not", () => {
  const own = { own: true, basis: "nominal" };
  assert.deepEqual(loanRate(3.1, 2.43), { pct: 3.1, ...own });
  assert.deepEqual(loanRate(0, 2.43), { pct: 0, ...own }, "a 0% offer is one");
  for (const typed of [null, NaN, -1, 250]) {
    const r = loanRate(typed, 2.43);
    assert.equal(r.pct, 2.43, `${typed} typed`);
    assert.equal(r.own, false);
    assert.equal(r.basis, "effective");
  }
  assert.deepEqual(loanRate(null, null), { pct: null, own: false, basis: "effective" });
});

test("a rate the reader typed is a contract rate, worked as the bank works it", () => {
  // By hand: m = 0.0243 / 12 = 0.002025 and 100000 × m / (1 − (1 + m)^−300)
  // = 445.10, where the published 2.43% gives 443.76. Three hundred payments
  // of that come to 133,530.00; the first year's interest is 2,397.36.
  const p = ask({ rate: loanRate(2.43, 3) });
  assert.equal(p.basis, "nominal");
  assert.equal(p.payment, 445.1);
  assert.ok(near(p.totalPaid, 133530, 1e-9));
  assert.ok(near(p.years[0].interest, 2397.36, 0.005), "the first year's interest");
  assert.equal(ask().basis, "effective");
});

test("a €100,000 loan over 25 years at 2.43% is the receipt worked by hand", () => {
  // m = 1.0243^(1/12) − 1 = 0.00200279; 100000 × m / (1 − (1 + m)^−300)
  // = 443.7648, charged as 443.76; × 300 = 133,128.00, of which 33,128.00 is
  // interest, so the lines under each other work out on a calculator.
  const p = ask();
  assert.equal(p.missing, null);
  assert.equal(p.payment, 443.76);
  assert.equal(p.loan, 100000);
  assert.equal(p.months, 300);
  assert.ok(near(p.totalPaid, 133128, 1e-9));
  assert.ok(near(p.interest, 33128, 1e-9));
  assert.equal(p.years.length, 25);
  assert.ok(near(p.years[0].interest, 2370.95, 0.005), "the first year's interest");
});

test("a loan at 0% costs nothing, to the cent", () => {
  // 100000 / 300 rounds down to 333.33, and three hundred of those are a euro
  // short of the loan: «Лихва за целия срок −1,00 €».
  const p = ask({ rate: loanRate(0, 2.43) });
  assert.equal(p.payment, 333.33);
  assert.deepEqual([p.interest, p.totalPaid], [0, 100000]);
});

test("the two questions are one loan read from either end, at either kind of rate", () => {
  for (const rate of [loanRate(null, 2.43), loanRate(2.43, 3)]) {
    const forward = ask({ rate });
    const back = ask({ rate, ask: "borrow", amount: null, payment: forward.payment });
    // To within what rounding the payment to a cent moves: half a cent for
    // three hundred months, which is worth 1.13 € today.
    assert.ok(near(back.loan, 100000, 1.2), `${rate.basis}: buys back ${back.loan}`);
    assert.ok(near(back.totalPaid, forward.totalPaid, 1e-9));
    // And the other way round, from a payment somebody can carry.
    const carry = ask({ rate, ask: "borrow", amount: null, payment: 600 });
    assert.ok(near(ask({ rate, amount: carry.loan }).payment, 600, 1e-9));
  }
});

test("each step re-prices the same loan over the same term, a point at a time", () => {
  // By hand, as above at 3.43%, 4.43% and 5.43%: 494.0635, 546.9317, 602.1640,
  // each to the cent, and the difference is taken between the printed two.
  const p = ask();
  assert.deepEqual(
    p.steps.map((s) => s.plus),
    [...RATE_STEPS]
  );
  for (const [i, want] of [494.06, 546.93, 602.16].entries()) {
    assert.equal(p.steps[i].payment, want, `+${p.steps[i].plus}`);
    assert.ok(near(p.steps[i].more, want - 443.76, 1e-9));
    // Over the whole loan it is the monthly difference three hundred times.
    assert.ok(near(p.steps[i].moreInAll, (want - 443.76) * 300, 1e-6), `${p.steps[i].moreInAll}`);
  }
  // Asked from the payment, the steps are still that loan's, not a new one.
  const back = ask({ ask: "borrow", amount: null, payment: p.payment });
  assert.ok(near(back.steps[0].payment, 494.06, 0.011));
  // A typed rate steps as a contract rate: 3.43%, 4.43% and 5.43% a twelfth a
  // month are 496.8772, 551.8667 and 609.9142.
  const own = ask({ rate: loanRate(2.43, 3) });
  for (const [i, want] of [496.88, 551.87, 609.91].entries())
    assert.equal(own.steps[i].payment, want, `own +${i + 1}`);
});

test("asked how much, a reader with a pay and no payment is answered at the 30% line", () => {
  // 30% of 1,500 € is 450 € a month, which at 2.43% over 25 years repays
  // 450 / 443.7648 × 100,000 = 101,405.07 €. At БНБ's 45% it would be 152,107.
  const p = ask({ ask: "borrow", amount: null, netIncome: 1500 });
  assert.equal(p.payment, 450);
  assert.equal(p.fromNet, true);
  assert.ok(near(p.loan, 101405.07, 0.02), `loan ${p.loan}`);
  // A payment typed is the reader's own answer, and theirs is the one used; a
  // box holding something unreadable is not an empty box, and buys no loan.
  const own = ask({ ask: "borrow", amount: null, payment: 200, netIncome: 1500 });
  assert.equal(own.payment, 200);
  assert.equal(own.fromNet, false);
  const unread = ask({ ask: "borrow", amount: null, payment: NaN, netIncome: 1500 });
  assert.deepEqual(unread, { missing: "payment" });
  assert.equal(ask({ netIncome: 1500 }).fromNet, false, "asked the other way, pay prices nothing");
});

test("the example is the average home at БНБ's least down payment, to the euro", () => {
  // 84,138.72 € prints as 84,139 €; 85% of that is 71,518.15, printed and
  // priced as 71,518 €: 71,518 × 443.7648 / 100,000 = 317.37 € a month.
  const home = { price: 84138.72, period: "2026-Q2" };
  const empty = { amount: null, payment: null };
  const e = loanExample(home, typed(empty));
  assert.equal(e.price, 84139);
  assert.equal(e.period, "2026-Q2");
  assert.equal(e.minDownPct, LIMITS.minDownPaymentPct);
  assert.equal(e.loan.loan, 71518);
  assert.equal(e.loan.payment, 317.37);
  assert.deepEqual(
    { ...e.loan, price: null },
    ask({ amount: 71518 }),
    "typing the example's own sum gives another answer"
  );
  // The other question shows the same loan, read from its other end.
  assert.equal(loanExample(home, typed({ ...empty, ask: "borrow" })).loan.loan, 71518);
  // It follows the term and the rate, which hold a figure from the start.
  assert.equal(loanExample(home, typed({ ...empty, termYears: 10 })).loan.months, 120);
});

test("the example gives way to anything in the box, read or not", () => {
  const home = { price: 84138.72, period: "2026-Q2" };
  const shown = (over) => loanExample(home, typed({ amount: null, ...over })) !== null;
  assert.ok(shown({}));
  assert.ok(!shown({ amount: 5 }));
  assert.ok(!shown({ amount: NaN }), "an unreadable amount is answered by the example");
  assert.ok(!shown({ ask: "borrow", payment: 300 }));
  assert.ok(!shown({ ask: "borrow", payment: NaN }));
  for (const net of [1500, NaN])
    assert.ok(!shown({ ask: "borrow", netIncome: net }), `pay of ${net} answers this question`);
  // A nought has a note under its box and no loan in it: the page keeps its answer.
  assert.ok(shown({ amount: 0 }));
  assert.ok(shown({ ask: "borrow", payment: 0, netIncome: 0 }));
  assert.ok(!shown({ ask: "borrow", payment: 0, netIncome: 1500 }));
  assert.equal(ask({ ask: "borrow", amount: null, payment: 0, netIncome: 1500 }).fromNet, true);
  assert.ok(shown({ netIncome: 1500, price: 90000 }), "neither of these is the loan");
  // With no home, no quarter to date it by, or no rate, there is no example.
  assert.equal(loanExample(null, typed({ amount: null })), null);
  assert.equal(loanExample({ price: 84138.72, period: null }, typed({ amount: null })), null);
  assert.equal(loanExample(home, typed({ amount: null, rate: loanRate(null, null) })), null);
});

test("the answer names the box it is waiting for, and quotes nothing until then", () => {
  assert.deepEqual(ask({ amount: null }), { missing: "amount" });
  assert.deepEqual(ask({ amount: 0 }), { missing: "amount" });
  assert.deepEqual(ask({ ask: "borrow", amount: 100000 }), { missing: "payment" });
  assert.deepEqual(ask({ termYears: null }), { missing: "term" });
  assert.deepEqual(ask({ termYears: 0 }), { missing: "term" });
  assert.deepEqual(ask({ rate: loanRate(null, null) }), { missing: "rate" });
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
  // Past the price there is no down payment to be short of. The most a bank may
  // lend on it is what the reader needs, and nothing here is negative to them.
  const past = ask({ amount: 175550, price: 150000 }).price;
  assert.equal(past.side, "past");
  assert.equal(past.maxLoan, 127500);
  assert.equal(past.minDown, 22500);
  assert.equal(ask().price, null, "no price, no loan-to-value");
});
