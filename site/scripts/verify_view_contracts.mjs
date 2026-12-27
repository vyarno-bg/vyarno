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
import {
  contractAnswers,
  contractReceipt,
  contractRules,
  keptGross,
} from "../src/lib/view/contracts.js";
import { bgLabourCost } from "../src/lib/mirror.js";
import { SHOWN_AHEAD_DAYS } from "../src/lib/view/payroll.js";
import { published } from "./published-payload.mjs";

const RULES = published("payroll_tax_rules");
const PAYROLL = published("payroll");
const on = (today) => contractRules({ rules: RULES, payroll: PAYROLL, today });

test("the pay rules and the fee rules are never of two years", () => {
  // Two sets of our own, because the published files carry a second for a few
  // weeks of the year and this has to hold in the others.
  const from = "2032-01-01";
  const two = ({ next: _next, ...now }, field) => ({
    ...now,
    ...{ as_of: "2031-11-20", effective_year: 2031, effective_from: "2031-01-01", [field]: 700 },
    next: { ...now, effective_year: 2032, effective_from: from, [field]: 800 },
  });
  const rules = two(RULES, "self_employed_min_eur");
  const payroll = two(PAYROLL, "min_wage_gross_eur");
  const at = (today) => {
    const { year, notice, minWage, fee } = contractRules({ rules, payroll, today });
    return [year, notice.ahead, minWage, fee.selfMin];
  };
  const eve = (n) => new Date(Date.parse(from) - n * 86400000).toISOString().slice(0, 10);
  // Days ahead the printed set is shown and dated; before that it is not.
  assert.deepEqual(at(eve(SHOWN_AHEAD_DAYS + 1)), [2031, null, 700, 700]);
  assert.deepEqual(at(eve(SHOWN_AHEAD_DAYS)), [2032, { from }, 800, 800]);
  assert.deepEqual(at(from), [2032, null, 800, 800]);
  // A year nobody entered is said, not passed off as this one's.
  const late = contractRules({ rules, payroll, today: "2033-01-01" }).notice.lag;
  assert.deepEqual([late.year, late.currentYear], [2032, 2033]);
  assert.equal(contractRules({ rules: null, payroll }), null);
  assert.equal(contractRules({ rules, payroll: null }), null);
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
  assert.deepEqual(a.self.low, a.self.high, "a fee of a known size is one figure");
  assert.equal(a.self.low.gross, 1500);
  assert.ok(a.selfWithSickness.low.onHand < a.self.low.onHand);
  assert.equal(contractAnswers(0, law), null);
  assert.equal(contractAnswers(null, law), null);
});

test("a gross fixes the salary, and what it costs is the span the fees are worked on", () => {
  const law = on(RULES.next?.effective_from ?? "");
  const { min, max } = law.params.workAccident;
  // Under the ceiling and over it, where the contributions stand still.
  for (const gross of [1500, law.ceiling + 700]) {
    const a = contractAnswers(gross, law, "gross");
    const own = bgLabourCost(gross, law.params, min);
    for (const side of [a.salary.low, a.salary.high]) {
      assert.ok(Math.abs(side.gross - gross) < 0.005, `${side.gross} for a gross of ${gross}`);
      assert.ok(Math.abs(side.onHand - own.net) < 0.005);
    }
    assert.ok(Math.abs(a.cost.low - own.labourCost) < 1e-9);
    assert.ok(Math.abs(a.cost.high - bgLabourCost(gross, law.params, max).labourCost) < 1e-9);
    // Each end is the page's other question put with that much money.
    for (const end of ["low", "high"]) {
      const same = contractAnswers(a.cost[end], law);
      assert.deepEqual(a.civil[end], same.civil[end]);
      assert.deepEqual(a.self[end], same.self[end]);
    }
  }
});

test("a gross under a line is told the line in gross, and past it is answered", () => {
  const law = on(RULES.next?.effective_from ?? "");
  const { salary, civil } = contractAnswers(100, law, "gross");
  assert.equal(salary.from, law.minWage);
  assert.ok(contractAnswers(law.minWage, law, "gross").salary.low);
  assert.ok(contractAnswers(law.minWage - 0.01, law, "gross").salary.from);
  assert.ok(civil.from > law.minWage);
  assert.ok(contractAnswers(civil.from, law, "gross").civil.low.insuredOn >= law.minWage);
  assert.ok(contractAnswers(civil.from - 1, law, "gross").civil.from);
});

test("a kept pay arrives as the first person's gross", () => {
  const today = RULES.next?.effective_from ?? "";
  const { params } = on(today);
  assert.equal(keptGross({ basis: "gross", amounts: [1500, 900] }, PAYROLL, today), 1500);
  const gross = keptGross({ basis: "net", amounts: [1200, 900] }, PAYROLL, today);
  assert.ok(Math.abs(bgLabourCost(gross, params, 0).net - 1200) < 0.01, `${gross}`);
  assert.equal(keptGross(null, PAYROLL, today), null);
  assert.equal(keptGross({ basis: "net", amounts: [1200] }, null, today), null);
});

test("an amount under a line the act draws is answered with the line", () => {
  const law = on(RULES.next?.effective_from ?? "");
  const { from } = contractAnswers(100, law).civil;
  // At the amount named the case is answered, and a euro below it is not.
  assert.ok(contractAnswers(from, law).civil.low.insuredOn >= law.minWage);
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
  // Under these two lines a case has no receipt, and both move with the minimum
  // wage, so no amount asked about is less than the higher of them.
  const { salary, civil } = contractAnswers(1, law);
  const least = Math.max(salary.from, civil.from);
  for (const cost of [0, 1234.56, 1500, 2999.99, 7000].map((c) => Math.max(c, least))) {
    const a = contractAnswers(cost, law);
    for (const one of [a.salary.high, a.civil.low, a.self.low]) {
      const r = contractReceipt(cost, one);
      assert.equal(cent(r.payer) + cent(r.gross), cent(r.paid));
      assert.equal(cent(r.own) + cent(r.tax) + cent(r.keep), cent(r.gross));
      assert.ok(Math.abs(r.keep - one.onHand) < 0.015, `${r.keep} against ${one.onHand}`);
    }
    assert.equal(contractReceipt(cost, a.self.low).payer, 0);
  }
});
