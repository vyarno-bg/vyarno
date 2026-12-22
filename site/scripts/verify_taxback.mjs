#!/usr/bin/env node
/**
 * The child relief and the three contracts, `src/lib/taxback.js` and
 * `src/lib/contracts.js`, against the acts' own printed amounts.
 *
 * Its own suite for the reason `verify_net_salary.mjs` is one: every figure is
 * money somebody claims or is paid. **No expected value here comes from another
 * calculator.** Each is printed in an act `docs/sources/tax-rules.md` links, or
 * is that act applied by hand with the working beside it. Which published figure
 * reaches each argument is `verify_view_taxback.mjs`'s.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { bgLabourCost, bgNetSalary } from "../src/lib/mirror.js";
import { childRelief, toCent, yearTaxable } from "../src/lib/taxback.js";
import { civil, civilFloor, employed, grossFromCost, selfEmployed } from "../src/lib/contracts.js";

const Y2026 = { children: [3067.75, 6135.5, 9203.25], disability: 6135.5, taxRate: 0.1 };
const Y2027 = { children: [5000, 10000, 15000], disability: 12000, taxRate: 0.1 };
const PAY = {
  rates: {},
  totalEmployeeRate: 0.1378,
  employerRates: {},
  totalEmployerRate: 0.1852,
  workAccident: { min: 0.004, max: 0.011 },
  incomeTaxRate: 0.1,
  maxInsurable: 2400,
  minWageGross: 660,
};
const FEE = {
  expensesRate: 0.25,
  civilPersonRate: 0.1198,
  civilPayerRate: 0.1582,
  selfRate: 0.278,
  selfSicknessRate: 0.035,
  selfMin: 660,
  taxRate: 0.1,
};
const near = (a, b, note) => assert.ok(Math.abs(a - b) < 0.005, `${note ?? ""} ${a} ≠ ${b}`);

test("the relief is worth the four quarters of tax each act prints for it", () => {
  // ЗДБРБ 2026, § 3, ал. 10 and ЗДДФЛ чл. 22г1, ал. 1, т. 2: a quarter's tax off,
  // rounded to a cent, so four of them are within two cents of the year.
  const printed = [
    [Y2026, [76.69, 153.39, 230.08], 153.39],
    [Y2027, [125, 250, 375], 300],
  ];
  for (const [sums, quarters, disability] of printed) {
    quarters.forEach((q, i) => {
      const { most } = childRelief({ children: i + 1, disability: false }, sums);
      assert.ok(Math.abs(most - 4 * q) <= 0.02 + 1e-9, `${most} against 4 × ${q}`);
      const both = childRelief({ children: i + 1, disability: true }, sums).most;
      assert.ok(Math.abs(both - most - 4 * disability) <= 0.021, `${both}`);
    });
  }
  assert.equal(childRelief({ children: 1, disability: false }, Y2026).most, 306.78);
  assert.equal(childRelief({ children: 3, disability: false }, Y2026).most, 920.33);
  assert.equal(childRelief({ children: 5, disability: false }, Y2027).most, 1500);
});

test("nobody gets back more than their own tax for the year", () => {
  // The 2026 minimum wage for a year: 620,20 less 13,78% is 534,74 a month,
  // 6 416,84 a year, so two children take the whole relief and three do not.
  const taxable = yearTaxable(620.2, 12, PAY);
  near(taxable, 6416.84);
  assert.equal(childRelief({ children: 2, disability: false }, Y2026, taxable).limited, false);
  const three = childRelief({ children: 3, disability: false }, Y2026, taxable);
  assert.equal(three.limited, true);
  assert.equal(three.back, 641.68);
  assert.equal(three.back, toCent(12 * bgNetSalary(620.2, PAY).tax));
  near(three.back + three.left, three.most);
  assert.equal(childRelief({ children: 1, disability: false }, Y2026, 0).back, 0);
});

test("the gross found from a cost is the one that costs it, across the ceiling", () => {
  for (const cost of [700, 984.41, 1500, 2850, 2880, 2900, 6000]) {
    for (const rate of [0.004, 0.011]) {
      const gross = grossFromCost(cost, PAY, rate);
      near(bgLabourCost(gross, PAY, rate).labourCost, cost, `${cost} at ${rate}`);
      near(employed(cost, PAY, rate).onHand, bgNetSalary(gross, PAY).net);
    }
  }
});

test("a civil contract splits its contributions and counts a quarter as expenses", () => {
  // 1 500 / (1 + 0,75 × 15,82%) = 1 340,90 fee; 1 005,68 after expenses;
  // 11,98% of that is 120,48; tax a tenth of 885,20 is 88,52.
  const at = civil(1500, FEE, PAY);
  near(at.gross, 1340.9);
  near(at.contributions, 120.48);
  near(at.tax, 88.52);
  near(at.onHand, 1131.9);
  for (const cost of [1000, 1500, 3579, 3580, 5000]) {
    const { gross, insuredOn } = civil(cost, FEE, PAY);
    near(gross + FEE.civilPayerRate * insuredOn, cost, `${cost}`);
    assert.ok(insuredOn <= PAY.maxInsurable + 1e-9);
  }
  // КСО чл. 4, ал. 3, т. 5: a minimum wage AFTER expenses, so 880 € of fee.
  near(civilFloor(FEE, PAY), 880 + 0.1582 * 660);
  near(civil(civilFloor(FEE, PAY), FEE, PAY).insuredOn, 660);
});

test("the self-employed pay the whole of it, between the minimum and the ceiling", () => {
  // 1 500 × 75% = 1 125; 27,8% is 312,75; tax a tenth of 812,25 is 81,23.
  const at = selfEmployed(1500, FEE, PAY);
  near(at.contributions, 312.75);
  near(at.onHand, 1106.03);
  // НОИ's table: 23,3% with sickness and maternity, and ЗБНЗОК's 8 for health.
  near(selfEmployed(1500, FEE, PAY, { sickness: true }).contributions, 1125 * 0.313);
  assert.equal(selfEmployed(500, FEE, PAY).insuredOn, 660);
  assert.equal(selfEmployed(9000, FEE, PAY).insuredOn, 2400);
  // On a fee that does not cover the minimum's contributions there is no tax.
  assert.equal(selfEmployed(200, FEE, PAY).tax, 0);
});
