#!/usr/bin/env node
/**
 * `/honorar/`: which day's rules one amount is worked under, and which case is
 * answered with an amount and which with the amount it starts at.
 *
 * The arithmetic is `verify_taxback.mjs`'s. What can go wrong here is the pair
 * of sets: the pay rules and the fee rules are two files, and a salary under
 * one year beside a fee under the other is a comparison of two laws that reads
 * as one of two contracts.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { contractAnswers, contractReceipt, contractRules } from "../src/lib/view/contracts.js";
import { bgLabourCost } from "../src/lib/mirror.js";
import { published } from "./published-payload.mjs";

const RULES = published("payroll_tax_rules");
const PAYROLL = published("payroll");
const on = (today) => contractRules({ rules: RULES, payroll: PAYROLL, today });

test("the pay rules and the fee rules are never of two years", () => {
  if (!RULES.next || !PAYROLL.next) return;
  const from = RULES.next.effective_from;
  const eve = (n) => new Date(Date.parse(from) - n * 86400000).toISOString().slice(0, 10);
  // Two weeks ahead the printed set is shown and dated; before that it is not.
  assert.equal(on(eve(15)).minWage, PAYROLL.min_wage_gross_eur);
  assert.equal(on(eve(15)).fee.selfMin, RULES.self_employed_min_eur);
  assert.equal(on(eve(15)).ahead, null);
  assert.equal(on(eve(14)).minWage, PAYROLL.next.min_wage_gross_eur);
  assert.equal(on(eve(14)).fee.selfMin, RULES.next.self_employed_min_eur);
  assert.deepEqual(on(eve(14)).ahead, { from });
  assert.equal(on(from).ahead, null);
  assert.equal(on(from).year, RULES.next.effective_year);
  assert.equal(contractRules({ rules: null, payroll: PAYROLL }), null);
});

test("three answers come from one cost, and the salary is a span", () => {
  const law = on(RULES.next?.effective_from ?? "");
  const a = contractAnswers(1500, law);
  const { min, max } = law.params.workAccident;
  for (const [side, rate] of [
    [a.salary.low, max],
    [a.salary.high, min],
  ]) {
    const back = bgLabourCost(side.gross, law.params, rate);
    assert.ok(Math.abs(back.labourCost - 1500) < 0.005);
    assert.ok(Math.abs(back.net - side.onHand) < 0.005);
  }
  assert.ok(a.salary.low.onHand < a.salary.high.onHand);
  assert.equal(a.self.gross, 1500);
  assert.ok(a.selfWithSickness.onHand < a.self.onHand);
  assert.equal(contractAnswers(0, law), null);
  assert.equal(contractAnswers(null, law), null);
});

test("an amount under a line the act draws is answered with the line", () => {
  const law = on(RULES.next?.effective_from ?? "");
  const { from } = contractAnswers(100, law).civil;
  // At the amount named the case is answered, and a euro below it is not.
  assert.ok(contractAnswers(from, law).civil.insuredOn >= law.minWage);
  assert.equal(contractAnswers(from - 1, law).civil.from, from);
  const pay = contractAnswers(100, law).salary.from;
  assert.ok(contractAnswers(pay, law).salary.low.gross >= law.minWage - 0.005);
  assert.equal(contractAnswers(pay - 1, law).salary.from, pay);
  // The self-employed owe on the minimum however little comes in.
  assert.equal(contractAnswers(600, law).self.atMinimum, true);
  assert.equal(contractAnswers(1500, law).self.atMinimum, false);
  const { owed } = contractAnswers(100, law).self;
  assert.ok(Math.abs(owed - law.fee.selfMin * law.fee.selfRate) < 1e-9);
});

test("each receipt adds up to the cent it prints, from what is paid to what is kept", () => {
  const law = on(RULES.next?.effective_from ?? "");
  const cent = (x) => Math.round(100 * x);
  for (const cost of [1000, 1234.56, 1500, 2999.99, 7000]) {
    const a = contractAnswers(cost, law);
    for (const one of [a.salary.high, a.civil, a.self]) {
      const r = contractReceipt(cost, one);
      assert.equal(cent(r.payer) + cent(r.gross), cent(r.paid));
      assert.equal(cent(r.own) + cent(r.tax) + cent(r.keep), cent(r.gross));
      assert.ok(Math.abs(r.keep - one.onHand) < 0.015, `${r.keep} against ${one.onHand}`);
    }
    assert.equal(contractReceipt(cost, a.self).payer, 0);
  }
});
