#!/usr/bin/env node
/**
 * `/za-decata/`: which year's relief is answered, on which day, against whose
 * pay.
 *
 * The arithmetic is `verify_taxback.mjs`'s. The wrong numbers here are a right
 * formula fed the wrong year: a parent filing in April for the year before, who
 * reads the sums above as that return's, expects money the act does not give.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  reliefActs,
  reliefAnswer,
  reliefRoads,
  reliefShown,
  reliefTable,
  spendingAnswer,
} from "../src/lib/view/taxback.js";
import { bgNetSalary, payrollParams } from "../src/lib/mirror.js";
import { SHOWN_AHEAD_DAYS } from "../src/lib/view/payroll.js";
import { published } from "./published-payload.mjs";

const RULES = published("payroll_tax_rules");
const PAYROLL = published("payroll");
const YEAR = {
  2026: RULES.child_relief.years.find((y) => y.income_year === 2026),
  2027: RULES.child_relief.years.find((y) => y.income_year === 2027),
};
/** The payroll set of one year, while the file still carries it, in force or as the next. */
const payrollOf = (year) =>
  [PAYROLL, PAYROLL.next].find((set) => set?.effective_year === year) ?? null;
const ONE = { children: 1, disability: false };
const answer = (year, family, pay = { basis: "net", amount: null, months: 12 }) =>
  reliefAnswer({ year, rules: RULES, payroll: PAYROLL, family, pay });

/** Three years a year apart, of which `RAISED` alone gives more than the one before. */
const RAISED = 2032;
const yearly = (income_year) => ({
  income_year,
  children_eur: income_year < RAISED ? [3000, 6000, 9000] : [5000, 10000, 15000],
  disability_eur: income_year < RAISED ? 6000 : 12000,
  return_until: `${income_year + 1}-04-30`,
});
const law = (as_of, years = [2031, 2032, 2033]) => ({
  as_of,
  child_relief: { years: years.map(yearly) },
});
const dayBefore = (day, n) => new Date(Date.parse(day) - n * 86400000).toISOString().slice(0, 10);

test("the page answers for the newest year that has begun or is days away", () => {
  const at = (today, rules = law("2031-06-01")) => {
    const { year, ahead } = reliefShown(rules, today);
    return [year.income_year, ahead?.from ?? null];
  };
  const eve = dayBefore("2032-01-01", SHOWN_AHEAD_DAYS);
  assert.deepEqual(at(dayBefore(eve, 1)), [2031, null]);
  assert.deepEqual(at(eve), [2032, "2032-01-01"]);
  assert.deepEqual(at("2031-12-31"), [2032, "2032-01-01"]);
  // The day itself: the sums stay and the note about them goes.
  assert.deepEqual(at("2032-01-01"), [2032, null]);
  assert.deepEqual(at("2032-04-30"), [2032, null]);
  assert.deepEqual(at("2033-01-01"), [2033, null]);
  // With no reader's day and no build's, the payload's own.
  assert.deepEqual(at("", law("2031-12-30")), [2032, "2032-01-01"]);
  // Past everything published the last year stands, and before it the first.
  assert.deepEqual(at("2040-01-01"), [2033, null]);
  assert.deepEqual(at("2030-01-01"), [2031, "2031-01-01"]);
  assert.equal(reliefShown({ child_relief: { years: [] } }, "2031-01-01"), null);
  assert.equal(reliefShown(null), null);
});

test("the year before is named until its return closes, as lower only where it is", () => {
  const at = (today) => {
    const { last } = reliefShown(law("2031-06-01"), today);
    return last && [last.year.income_year, last.lower];
  };
  assert.deepEqual(at("2031-12-31"), [2031, true]);
  assert.deepEqual(at("2032-04-30"), [2031, true]);
  assert.equal(at("2032-05-01"), null);
  // The same sums two years running: there is time, and nothing is lower.
  assert.deepEqual(at("2033-01-01"), [2032, false]);
  assert.equal(at("2033-05-01"), null);
  assert.equal(reliefShown(law("2031-06-01"), "2031-06-01").last, null);
});

test("two years under one act name it once", () => {
  // The page lists the acts by their provision, and a key said twice stops it.
  const year = RULES.child_relief.years.at(-1);
  const years = [year, { ...year, income_year: year.income_year + 1 }];
  const rules = { child_relief: { ...RULES.child_relief, years } };
  const shown = reliefShown(rules, `${year.income_year + 1}-01-02`);
  assert.equal(shown.last.year.source.provision, shown.year.source.provision);
  const named = reliefActs(rules, shown).map((act) => act.provision);
  assert.deepEqual(named, [...new Set(named)]);
  assert.ok(named.includes(shown.year.source.provision));
  assert.equal(reliefActs(null, null).length, 0);
});

test("a year's answer is its own act's, whichever pay set is in force", () => {
  if (!YEAR[2026]) return;
  const pay = { basis: "gross", amount: 2000, months: 12 };
  assert.equal(answer(YEAR[2026], ONE, pay).back, 306.78);
  assert.equal(answer(YEAR[2027], ONE, pay).back, 500);
  const next = payrollOf(2027);
  if (!next) return;
  // Past the ceiling, which moved in January: the tax is that year's own.
  const most = answer(YEAR[2027], { children: 3, disability: true }, { ...pay, amount: 2500 });
  assert.equal(most.limited, true);
  assert.ok(Math.abs(most.back - 12 * bgNetSalary(2500, payrollParams(next)).tax) < 0.005);
  // In May the payload has been refreshed onto 2027 and 2026's set is gone.
  const later = reliefAnswer({
    year: YEAR[2026],
    rules: RULES,
    payroll: { ...PAYROLL, ...next, next: undefined },
    family: { children: 3, disability: false },
    pay: { basis: "gross", amount: 700, months: 12 },
  });
  assert.equal(
    later.back,
    answer(YEAR[2026], { children: 3, disability: false }, { ...pay, amount: 700 }).back
  );
});

test("the net and the gross of one pay give one answer", () => {
  if (!YEAR[2027] || !payrollOf(2027)) return;
  const params = payrollParams(payrollOf(2027));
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
  const year = {
    income_year: 2031,
    employer_from: "2031-11-30",
    employer_until: "2031-12-31",
    employer_pays_by: "2032-01-31",
    return_from: "2032-01-10",
    return_until: "2032-04-30",
  };
  const at = (day) => {
    const { monthly, employer, filing } = reliefRoads(year, day);
    return [monthly.state, employer.state, filing.state];
  };
  assert.deepEqual(at(""), [null, null, null]);
  assert.deepEqual(at("2030-12-31"), ["ahead", "ahead", "ahead"]);
  assert.deepEqual(at("2031-01-01"), ["open", "ahead", "ahead"]);
  assert.deepEqual(at("2031-11-30"), ["open", "open", "ahead"]);
  assert.deepEqual(at("2031-12-31"), ["open", "open", "ahead"]);
  assert.deepEqual(at("2032-01-01"), ["closed", "closed", "ahead"]);
  assert.deepEqual(at("2032-01-10"), ["closed", "closed", "open"]);
  assert.deepEqual(at("2032-05-01"), ["closed", "closed", "closed"]);
  // Whoever met the employer's deadline is paid through January.
  const paying = (day) => reliefRoads(year, day).employer.paying;
  assert.deepEqual(["", "2031-12-31", "2032-01-01", "2032-01-31", "2032-02-01"].map(paying), [
    false,
    false,
    true,
    true,
    false,
  ]);
});

test("the table's rows are the sums the answers come from", () => {
  for (const year of RULES.child_relief.years) {
    const rows = reliefTable(year, RULES.child_relief.income_tax_rate);
    assert.equal(rows.length, 4);
    assert.deepEqual(
      rows.slice(0, 3).map((row) => row.month),
      [1, 2, 3].map((children) => answer(year, { children, disability: false }).month)
    );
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
    spendingAnswer({ year, rules: RULES, family: { children, disability } });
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

test("a year whose act knows no relief for lessons offers none", () => {
  const { spending: _spending, ...before } = RULES.child_relief.years.at(-1);
  assert.equal(spendingAnswer({ year: before, rules: RULES, family: ONE }), null);
  assert.equal(spendingAnswer({ year: undefined, rules: RULES, family: ONE }), null);
});

test("a pay is not worked out without the payroll it was taxed under", () => {
  const year = RULES.child_relief.years.at(-1);
  const pay = { basis: "net", amount: 300, months: 12 };
  const without = reliefAnswer({ year, rules: RULES, payroll: null, family: ONE, pay });
  assert.deepEqual([without.told, without.back], [false, without.most]);
});
