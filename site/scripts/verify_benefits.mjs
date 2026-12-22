#!/usr/bin/env node
/**
 * The benefits arithmetic in `src/lib/benefits.js`, against calculations НОИ
 * published or a court printed.
 *
 * Its own suite for the reason `verify_net_salary.mjs` is one: every figure is
 * an amount somebody is paid. **No expected value here comes from another
 * calculator.** Each is a figure out of a document `docs/sources/benefits.md`
 * links, or the act applied by hand with the working written beside it. Which
 * published figure reaches each argument is `verify_view_benefits.mjs`'s.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  averagedPay,
  averageMonth,
  dailyFromPay,
  maternityMonth,
  monthsBefore,
  roundTo,
  sickLeave,
  unemploymentDay,
} from "../src/lib/benefits.js";

const STEPS = [
  { from: "2025-04", ceiling: 2111.64, employeeRate: 0.1378, taxRate: 0.1 },
  { from: "2026-08", ceiling: 2300, employeeRate: 0.1378, taxRate: 0.1 },
];
const LIMITS = { rate: 0.6, dayMin: 9.21, dayMax: 54.78 };

test("the months averaged are the ones before, the month itself left out", () => {
  assert.deepEqual(monthsBefore("2026-02", 3), ["2025-11", "2025-12", "2026-01"]);
  assert.equal(monthsBefore("2026-12", 18)[0], "2025-06");
  assert.equal(monthsBefore("2026-12", 24).at(-1), "2026-11");
});

test("an unemployment benefit НОИ worked out themselves comes back to the cent", () => {
  // АС София-град, решение 37462/2025: 29 787,46 лв. over 499 working days is
  // 59,69 a day, and 60% of that 35,81. Unrounded, 60% of 59,6943 is 35,82.
  const day = unemploymentDay(
    { income: 29787.46, days: 499 },
    { rate: 0.6, dayMin: 18, dayMax: 107.14 }
  );
  assert.deepEqual(day, { daily: 35.81, limit: null });
});

/** What is taken from a month of late 2026. */
const TAKEN = { employeeRate: 0.1378, ceiling: 2300 };

test("the sick-leave payments НОИ transferred come back to the cent", () => {
  // АС Пловдив, дело 855/2021: a daily amount to four decimals, times the
  // working days of each period, is the sum on the transfer.
  const paid = [
    [39.852, 5, 199.26],
    [40.3696, 5, 201.85],
    [40.8735, 5, 204.37],
    [40.8735, 6, 245.24],
    [40.8735, 4, 163.49],
    [40.8735, 18, 735.72],
    [40.8735, 7, 286.11],
    [41.7884, 5, 208.94],
    [41.7884, 23, 961.13],
    [41.7884, 16, 668.61],
    [41.7884, 13, 543.25],
    [41.7884, 6, 250.73],
    [41.7884, 22, 919.34],
    [41.7884, 3, 125.37],
  ];
  for (const [daily, days, sum] of paid) {
    const leave = sickLeave({
      gross: 0,
      monthDays: 21,
      daily,
      daysOff: days,
      employerDays: 0,
      employerRate: 0.7,
      ...TAKEN,
    });
    assert.equal(leave.noiPay, sum, `${daily} × ${days}`);
  }
});

test("the Commission's example, with the cap its own next sentence states", () => {
  // Guide of July 2026: 1 000 €, 21 working days, five days off. A day is
  // 47,62 (they print 47,60) and the employer pays 33,33 (33,30) for two. НОИ
  // pay the net and not 80%: 775,98 ÷ 21 = 36,9514, times three is 110,85.
  const month = averagedPay(1000, ["2025-10"], STEPS, { "2025-10": 21 });
  const daily = dailyFromPay(month, 0.8);
  assert.equal(daily, 36.9514);
  assert.deepEqual(
    sickLeave({
      gross: 1000,
      monthDays: 21,
      daily,
      daysOff: 5,
      employerDays: 2,
      employerRate: 0.7,
      ...TAKEN,
    }),
    // 13,78% comes off the employer's 66,67 and nothing else does.
    {
      employerDays: 2,
      employerGross: 66.67,
      employerPay: 57.48,
      noiDays: 3,
      noiPay: 110.85,
      total: 168.33,
    }
  );
});

test("the employer's days owe contributions up to the month's ceiling, and no tax", () => {
  // НЕВДПОВ чл. 3, ал. 1: the pay for these days is insured income, and with
  // the pay for the days worked it may not pass the month's 2 300 €.
  const leave = (gross, daysOff = 5) =>
    sickLeave({
      gross,
      monthDays: 20,
      daily: 0,
      daysOff,
      employerDays: 2,
      employerRate: 0.7,
      ...TAKEN,
    }).employerPay;
  // Fifteen days of 3 000 € are 2 250, so 50 of the 210 are insured.
  assert.equal(leave(3000), 203.11);
  // Fifteen of 4 000 € are past the ceiling already.
  assert.equal(leave(4000), 280);
  // A whole month off leaves nothing worked beside them.
  assert.equal(leave(4000, 20), 241.42);
  assert.equal(leave(1000), 60.35);
});

test("a note shorter than the employer's days owes НОИ nothing", () => {
  const one = sickLeave({
    gross: 1000,
    monthDays: 20,
    daily: 36,
    daysOff: 1,
    employerDays: 2,
    employerRate: 0.7,
    ...TAKEN,
  });
  assert.deepEqual([one.employerDays, one.noiDays, one.noiPay], [1, 0, 0]);
  assert.deepEqual([one.employerPay, one.total], [30.18, 30.18]);
});

test("the share of gross takes over from the net only above the ceiling", () => {
  const days = { "2026-09": 20 };
  const at = (gross) => averagedPay(gross, ["2026-09"], STEPS, days);
  // 2 300 € is the ceiling, so its net is 77,598% of it: 1 784,75, under 80%.
  assert.equal(dailyFromPay(at(2300), 0.8), 89.2377);
  // At 3 000 € the net is 2 414,75, held to the ceiling; 80% of 2 300 is 1 840.
  assert.equal(at(3000).net, 2300);
  assert.equal(dailyFromPay(at(3000), 0.8), 92);
  // And 90% of it, 2 070, is under the same net too.
  assert.equal(dailyFromPay(at(3000), 0.9), 103.5);
});

test("a month is capped at its own ceiling and not at today's", () => {
  const days = { "2026-07": 23, "2026-08": 21 };
  assert.deepEqual(averagedPay(2300, ["2026-07", "2026-08"], STEPS, days).income, 2111.64 + 2300);
});

test("a month nobody has a ceiling or a day count for gives no average", () => {
  assert.equal(averagedPay(1000, ["2025-03"], STEPS, { "2025-03": 20 }), null);
  assert.equal(averagedPay(1000, ["2026-09"], STEPS, {}), null);
});

test("an average month of maternity is the usual net, and never under the minimum wage", () => {
  const months = ["2025-10", "2025-11"];
  const days = { "2025-10": 23, "2025-11": 20 };
  const month = (gross) => {
    const basis = averagedPay(gross, months, STEPS, days);
    return maternityMonth(dailyFromPay(basis, 0.9), basis, 620.2);
  };
  const thousand = month(1000);
  assert.equal(thousand.floored, false);
  assert.equal(roundTo(thousand.month, 2), 775.98);
  // 620,20 € gross is 481,26 net, and the law pays the minimum wage.
  assert.deepEqual(month(620.2), { month: 620.2, floored: true });
});

test("unemployment is held between the year's limits and says which one", () => {
  const over = (gross) => ({ income: gross * 24, days: 500 });
  assert.deepEqual(unemploymentDay(over(1000), LIMITS), { daily: 28.8, limit: null });
  assert.deepEqual(unemploymentDay(over(3000), LIMITS), { daily: 54.78, limit: "max" });
  assert.deepEqual(unemploymentDay(over(300), LIMITS), { daily: 9.21, limit: "min" });
});

test("an average month has the window's own working days", () => {
  assert.equal(averageMonth(10, { days: 498, months: 24 }), 207.5);
});

test("half a cent rounds up where the product falls a hair short of it", () => {
  assert.equal(roundTo(1.005, 2), 1.01);
  assert.equal(roundTo(2.675, 2), 2.68);
});
