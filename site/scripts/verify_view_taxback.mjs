#!/usr/bin/env node
/**
 * `/za-decata/`: which year's relief is answered, on which day, against whose
 * pay.
 *
 * The arithmetic is `verify_taxback.mjs`'s. The wrong numbers here are a right
 * formula fed the wrong year: a parent filing in April for the year before,
 * shown the sums that took effect in January, would be told of money the act
 * does not give them.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  reliefAnswer,
  reliefRoads,
  reliefTable,
  reliefYears,
  spendingAnswer,
} from "../src/lib/view/taxback.js";
import { bgNetSalary, payrollParams } from "../src/lib/mirror.js";
import { published } from "./published-payload.mjs";

const RULES = published("payroll_tax_rules");
const PAYROLL = published("payroll");
const YEAR = {
  2026: RULES.child_relief.years.find((y) => y.income_year === 2026),
  2027: RULES.child_relief.years.find((y) => y.income_year === 2027),
};
const ONE = { children: 1, disability: false };
const answer = (year, family, pay = { basis: "net", amount: null, months: 12 }) =>
  reliefAnswer({ year, rules: RULES, payroll: PAYROLL, family, pay });

test("the new year does not move a relief for income already earned", () => {
  if (!YEAR[2026]) return;
  const first = (today) => reliefYears(RULES, today)[0].income_year;
  assert.equal(first(""), 2026);
  assert.equal(first("2026-12-31"), 2026);
  assert.equal(first("2027-01-01"), 2026);
  assert.equal(first("2027-04-30"), 2026);
  assert.equal(first("2027-05-01"), 2027);
  // Past everything published the last year stands, never an empty page.
  assert.equal(first("2031-01-01"), 2027);
});

test("a year's answer is its own act's, whichever pay set is in force", () => {
  if (!YEAR[2026]) return;
  const pay = { basis: "gross", amount: 2000, months: 12 };
  assert.equal(answer(YEAR[2026], ONE, pay).back, 306.78);
  assert.equal(answer(YEAR[2027], ONE, pay).back, 500);
  const { next, ...envelope } = PAYROLL;
  if (!next) return;
  // Past the ceiling, which moved in January: the tax is that year's own.
  const most = answer(YEAR[2027], { children: 3, disability: true }, { ...pay, amount: 2500 });
  assert.equal(most.limited, true);
  assert.ok(Math.abs(most.back - 12 * bgNetSalary(2500, payrollParams(next)).tax) < 0.005);
  // In May the payload has been refreshed onto 2027 and 2026's set is gone.
  const later = reliefAnswer({
    year: YEAR[2026],
    rules: RULES,
    payroll: { ...envelope, ...next },
    family: { children: 3, disability: false },
    pay: { basis: "gross", amount: 700, months: 12 },
  });
  assert.equal(
    later.back,
    answer(YEAR[2026], { children: 3, disability: false }, { ...pay, amount: 700 }).back
  );
});

test("the net and the gross of one pay give one answer", () => {
  if (!YEAR[2027]) return;
  const params = payrollParams(PAYROLL.next ?? PAYROLL);
  const three = { children: 3, disability: false };
  const { net, tax } = bgNetSalary(1000, params);
  const gross = answer(YEAR[2027], three, { basis: "gross", amount: 1000, months: 12 });
  const typedNet = answer(YEAR[2027], three, { basis: "net", amount: net, months: 12 });
  assert.equal(gross.limited, true);
  assert.equal(gross.back, typedNet.back);
  assert.equal(gross.back, Math.round(1200 * tax) / 100);
  // Half a year of the same pay is half the tax.
  const half = answer(YEAR[2027], three, { basis: "gross", amount: 1000, months: 6 });
  assert.ok(Math.abs(2 * half.back - gross.back) < 0.011);
  // A month's share stops at a month's tax.
  assert.equal(gross.month, Math.round(100 * tax) / 100);
  assert.equal(answer(YEAR[2027], ONE).month, 41.67);
});

test("nothing typed is the most the act gives, and no pay at all is nothing", () => {
  const untold = answer(YEAR[2026] ?? YEAR[2027], ONE);
  assert.deepEqual([untold.told, untold.limited, untold.back], [false, false, untold.most]);
  const none = answer(YEAR[2026] ?? YEAR[2027], ONE, { basis: "net", amount: 0, months: 12 });
  assert.deepEqual([none.told, none.back, none.left], [true, 0, none.most]);
});

test("the pay named for the whole sum is the first that brings it", () => {
  for (const year of RULES.child_relief.years) {
    for (const family of [ONE, { children: 3, disability: false }]) {
      const { fullFrom } = answer(year, family);
      const on = (amount) => answer(year, family, { basis: "net", amount, months: 12 });
      assert.equal(on(fullFrom).limited, false, `${year.income_year}: ${fullFrom}`);
      assert.equal(on(fullFrom - 1).limited, true, `${year.income_year}: ${fullFrom - 1}`);
    }
  }
});

test("a road is open on the act's first and last day, and on neither side", () => {
  if (!YEAR[2026]) return;
  const at = (day) => {
    const { employer, filing } = reliefRoads(YEAR[2026], day);
    return [employer.state, filing.state];
  };
  assert.deepEqual(at(""), [null, null]);
  assert.deepEqual(at("2026-11-29"), ["ahead", "ahead"]);
  assert.deepEqual(at("2026-11-30"), ["open", "ahead"]);
  assert.deepEqual(at("2026-12-31"), ["open", "ahead"]);
  assert.deepEqual(at("2027-01-01"), ["closed", "ahead"]);
  assert.deepEqual(at("2027-01-10"), ["closed", "open"]);
  assert.deepEqual(at("2027-05-01"), ["closed", "closed"]);
});

test("the table's rows are the sums the answers come from", () => {
  for (const year of RULES.child_relief.years) {
    const rows = reliefTable(year, RULES.child_relief.income_tax_rate);
    assert.equal(rows.length, 4);
    for (const [i, row] of rows.slice(0, 3).entries()) {
      assert.equal(row.back, answer(year, { children: i + 1, disability: false }).back);
    }
    const both = answer(year, { children: 1, disability: true }).back;
    assert.ok(Math.abs(both - rows[0].back - rows[3].back) < 0.011);
  }
});

test("money paid for the child brings a tenth back, up to the act's sum", () => {
  const { years, income_tax_rate: rate } = RULES.child_relief;
  const year = years.find((y) => y.spending);
  if (!year) return;
  const on = (children, disability = false) =>
    spendingAnswer({ rules: RULES, family: { children, disability } });
  assert.deepEqual(
    [1, 2, 3].map((n) => on(n).most),
    [200, 400, 600]
  );
  // The act knows no higher sum for a child with a disability.
  assert.equal(on(1, true).most, 200);
  assert.ok(Math.abs(on(1).bill.back / on(1).bill.spent - rate) < 1e-9);
  // Both reliefs come off one base: under this pay the year's tax is not enough.
  for (const [children, disability] of [
    [1, false],
    [3, true],
  ]) {
    const { both, bothFrom, most } = on(children, disability);
    assert.equal(both, answer(year, { children, disability }).most + most);
    const tax = (net) => (12 * net * rate) / (1 - rate);
    assert.ok(tax(bothFrom) >= both - 0.005, `${bothFrom} does not bring ${both}`);
    assert.ok(tax(bothFrom - 1) < both, `${bothFrom - 1} already brings ${both}`);
  }
});

test("lessons paid before the act are never offered, and the day stands while asked", () => {
  if (!YEAR[2026]) return;
  const from = (today) => spendingAnswer({ rules: RULES, today, family: ONE })?.from;
  assert.equal(from(""), "2027-01-01");
  assert.equal(from("2026-12-22"), "2027-01-01");
  // In March the page answers for 2026, whose lessons bring nothing back.
  assert.equal(from("2027-03-10"), "2027-01-01");
  assert.equal(from("2027-05-01"), null);
  const before = { child_relief: { ...RULES.child_relief, years: [YEAR[2026]] } };
  assert.equal(spendingAnswer({ rules: before, family: ONE }), null);
});
