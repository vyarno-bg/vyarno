#!/usr/bin/env node
/**
 * The RENT OR BUY block of `mirror.js`: two paths for one household, where
 * they meet, and what would leave them level.
 *
 * Its own suite for the reason `verify_deal_costs.mjs` is one. The answer is a
 * year a reader may act on, and it is a difference of two large sums, so a
 * month's payment counted twice moves it by years and leaves every sum beside
 * it plausible.
 *
 * **Two kinds of evidence.** Small cases worked by hand, whose expected values
 * are literals; and the same gap reached by a second route, the closed form in
 * `gapByFormula`, over a grid of loans, rents and assumptions. The formula is
 * written here from the definitions and shares no line with the module.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  amortisationByYear,
  annuityPayment,
  deepestFall,
  levelAt,
  pathsCross,
  rentOrBuy,
  yearlyPacePct,
} from "../src/lib/mirror.js";
import { near } from "./near.mjs";

const same = (got, want, eps, what) =>
  assert.ok(near(got, want, eps), `${what}: ${got}, expected ${want}`);

/** €120 000 with €24 000 of the reader's own, over 20 years at no interest. */
const FLAT = {
  rent: 300,
  rentPct: 0,
  price: 120000,
  pricePct: 0,
  loan: 96000,
  costs: 4800,
  ratePct: 0,
  basis: "nominal",
  termYears: 20,
  upkeep: 0,
  savePct: 0,
  years: 10,
};

// ---------------------------------------------------------------------------
// By hand
// ---------------------------------------------------------------------------

test("at 0% interest every figure of both paths is a sum done on paper", () => {
  // 96 000 over 240 months is 400 a month, so the renter at 300 keeps 100.
  //   renting: 24 000 + 4 800 not spent, + 120 × 100 = 40 800; paid 36 000
  //   buying:  120 000 − (96 000 − 120 × 400) = 72 000; paid 48 000 of the loan
  const { payment, cash, months } = rentOrBuy(FLAT);
  const end = months.at(-1);
  assert.equal(payment, 400);
  assert.equal(cash, 28800);
  assert.equal(months.length, 121);
  same(end.rentPaid, 36000, 1e-6, "rent paid");
  same(end.renterHas, 40800, 1e-6, "what the renter has");
  same(end.loanPaid, 48000, 1e-6, "loan payments");
  same(end.owed, 48000, 1e-6, "still owed");
  same(end.interest, 0, 1e-6, "interest");
  same(end.buyerHas, 72000, 1e-6, "what the buyer has");
  same(end.gap, 31200, 1e-6, "the gap");
});

test("at 0% interest and flat prices the paths meet when the rent has paid for the deal", () => {
  // Nothing but the 4 800 of costs is lost by buying, and nothing but the rent
  // by renting: 4 800 ÷ 300 = month 16, which is in the second year. At 400
  // it is month 12 exactly, and a year that ends level has met.
  const meet = (rent) => pathsCross(rentOrBuy({ ...FLAT, rent }).months);
  assert.equal(meet(300).length, 1);
  assert.equal(meet(300)[0].year, 2);
  same(meet(300)[0].month, 16, 1e-6, "the month they meet");
  same(meet(300)[0].has, 28800 + 16 * 100, 1e-6, "what both have then");
  assert.equal(meet(300)[0].buyerAhead, true);
  assert.equal(meet(400)[0].year, 1, "a year that ends level is read as not met");
  // Level on paper after 36 months of 350, and −7e-12 in floating point.
  const { months } = rentOrBuy({ ...FLAT, loan: 71518, termYears: 25, rent: 350, costs: 12600 });
  assert.equal(pathsCross(months)[0].year, 3, "a level year is lost to floating point");
});

test("one year of a one-year loan at 1% a month", () => {
  // The annuity of the textbooks: 10 000 at 1% over 12 months is 888,49 a
  // month and 661,85 of interest. The rent is 1 200 for the year, the costs
  // 500, and the home is the buyer's own at the end of it.
  const { payment, months } = rentOrBuy({
    ...FLAT,
    price: 10000,
    loan: 10000,
    costs: 500,
    rent: 100,
    ratePct: 12,
    termYears: 1,
    years: 1,
  });
  const end = months.at(-1);
  same(payment, 888.49, 0.005, "the payment");
  same(end.interest, 661.85, 0.005, "the interest");
  assert.equal(end.owed, 0);
  same(end.gap, 1200 - 661.85 - 500, 0.01, "the gap");
  assert.equal(pathsCross(months)[0].year, 1);
});

test("a price paid from the reader's own money has no loan and no interest", () => {
  // The renter keeps 120 000 + 4 800 at 2% a year; the buyer keeps the rent.
  const { payment, cash, months } = rentOrBuy({ ...FLAT, loan: 0, termYears: null, savePct: 2 });
  assert.equal(payment, 0);
  assert.equal(cash, 124800);
  const end = months.at(-1);
  assert.equal(end.owed, 0);
  assert.equal(end.interest, 0);
  same(end.renterHas, 124800 * 1.02 ** 10, 1e-6, "ten years at 2%");
  assert.ok(end.buyerKeeps > 36000, "the rent the buyer does not pay is kept, and earns");
});

test("no rent to pay, no rise in prices: the paths never meet", () => {
  // Somebody living with their parents. The gap starts at the costs and the
  // interest only widens it.
  const { months } = rentOrBuy({ ...FLAT, rent: 0, ratePct: 3, years: 30 });
  assert.deepEqual(pathsCross(months), []);
  assert.ok(months.every((m) => m.gap < 0));
});

test("the paths can meet twice, and both years are told", () => {
  // A rent that falls and savings that earn: the buyer is ahead for a while
  // and the renter again after it.
  const { months } = rentOrBuy({
    ...FLAT,
    rent: 500,
    rentPct: -5,
    ratePct: 3,
    upkeep: 1200,
    savePct: 2,
    years: 30,
  });
  const crossings = pathsCross(months);
  assert.deepEqual(
    crossings.map((c) => [c.year, c.buyerAhead]),
    [
      [6, true],
      [9, false],
    ]
  );
});

test("the rent moves once a year, from the second year", () => {
  const { months } = rentOrBuy({ ...FLAT, rent: 100, rentPct: 10, years: 2 });
  same(months[12].rentPaid, 1200, 1e-6, "the first year");
  same(months[24].rentPaid, 1200 + 1320, 1e-6, "with the second");
});

// ---------------------------------------------------------------------------
// By a second route, over a grid
// ---------------------------------------------------------------------------

/**
 * The gap after `years` whole years, as one expression:
 *
 *   home − owed − cash·S^n + Σ over years of FV(rent − payment − upkeep)
 *
 * where S is a year of savings and FV carries twelve equal sums, each set
 * aside at a month's end, to year n.
 */
function gapByFormula(a, years) {
  const m = a.basis === "nominal" ? a.ratePct / 1200 : (1 + a.ratePct / 100) ** (1 / 12) - 1;
  const n = a.termYears * 12;
  const pay = a.loan === 0 ? 0 : m === 0 ? a.loan / n : (a.loan * m) / (1 - (1 + m) ** -n);
  const paid = Math.min(years * 12, n);
  const owed =
    paid === n
      ? 0
      : m === 0
        ? a.loan - pay * paid
        : a.loan * (1 + m) ** paid - (pay * ((1 + m) ** paid - 1)) / m;
  const s = 1 + a.savePct / 100;
  const i = s ** (1 / 12) - 1;
  const twelve = i === 0 ? 12 : (s - 1) / i;
  let gap = a.price * (1 + a.pricePct / 100) ** years - owed;
  gap -= (a.price - a.loan + a.costs) * s ** years;
  for (let y = 1; y <= years; y++) {
    const rent = a.rent * (1 + a.rentPct / 100) ** (y - 1);
    const loan = y <= a.termYears ? pay : 0;
    gap += (rent - loan - a.upkeep / 12) * twelve * s ** (years - y);
  }
  return gap;
}

/** Every loan a reader is likely to type and the corners around them. */
function* grid() {
  for (const [price, loan] of [
    [84139, 71518],
    [150000, 90000],
    [120000, 0],
  ])
    for (const rent of [0, 317, 650])
      for (const pricePct of [-4, 0, 3])
        for (const rentPct of [-3, 0, 5])
          for (const [ratePct, basis] of [
            [2.43, "effective"],
            [3.5, "nominal"],
            [0, "nominal"],
          ])
            for (const [termYears, upkeep, savePct] of [
              [25, 0, 0],
              [10, 900, 1.45],
            ])
              yield {
                price,
                loan,
                costs: price * 0.04,
                rent,
                pricePct,
                rentPct,
                ratePct,
                basis,
                termYears,
                upkeep,
                savePct,
                years: 30,
              };
}

test("stepping month by month and the closed form give one gap, and one year", () => {
  let cases = 0;
  let met = 0;
  for (const a of grid()) {
    const { months } = rentOrBuy(a);
    for (const y of [1, 7, 10, 25, 30])
      same(months[y * 12].gap, gapByFormula(a, y), 0.01, `${JSON.stringify(a)} at ${y}`);
    // The first whole year the formula puts the buyer ahead.
    let year = null;
    for (let y = 1; y <= 30 && year === null; y++) if (gapByFormula(a, y) >= 0) year = y;
    const found = pathsCross(months)[0];
    assert.equal(found?.year ?? null, year, `the year, for ${JSON.stringify(a)}`);
    if (found) {
      met++;
      assert.ok(found.month > (found.year - 1) * 12 && found.month <= found.year * 12);
    }
    cases++;
  }
  assert.ok(cases > 400 && met > 100 && met < cases, `${met} of ${cases} meet`);
});

test("what separates the two sums is exactly the lines the page prints", () => {
  // rent not paid + the home's change in price − interest − costs − upkeep
  // + interest on the money kept. A line missing from the page, or one counted
  // in two of them, is a difference here.
  for (const a of grid()) {
    const end = rentOrBuy(a).months.at(-1);
    const lines =
      end.rentPaid + (end.home - a.price) - end.interest - a.costs - end.upkeepPaid + end.earned;
    same(lines, end.gap, 0.01, JSON.stringify(a));
  }
});

test("both paths put the same money in", () => {
  // With no interest on it, what one paid and kept is what the other did.
  for (const a of grid()) {
    if (a.savePct) continue;
    const { cash, months } = rentOrBuy(a);
    const end = months.at(-1);
    same(
      end.rentPaid + end.renterKeeps,
      cash + end.loanPaid + end.upkeepPaid + end.buyerKeeps,
      0.01,
      JSON.stringify(a)
    );
  }
});

test("the loan inside the comparison is the loan of /credit/", () => {
  const a = { ...FLAT, loan: 71518, price: 84139, ratePct: 2.43, basis: "effective", years: 20 };
  const { payment, months } = rentOrBuy(a);
  assert.equal(payment, annuityPayment(a.loan, a.ratePct, a.termYears, a.basis));
  let interest = 0;
  for (const row of amortisationByYear(a.loan, a.ratePct, a.termYears, a.basis)) {
    interest += row.interest;
    same(months[row.year * 12].owed, row.owed, 0.01, `owed after year ${row.year}`);
    same(months[row.year * 12].interest, interest, 0.01, `interest to year ${row.year}`);
  }
});

test("dearer homes or a dearer rent never make the paths meet later", () => {
  const year = (over) =>
    pathsCross(rentOrBuy({ ...FLAT, ratePct: 3, upkeep: 1500, years: 30, ...over }).months)[0]
      ?.year ?? Infinity;
  for (const key of ["pricePct", "rent"]) {
    const values = key === "rent" ? [0, 150, 300, 450, 600, 900] : [-5, -2, 0, 1, 3, 6];
    const years = values.map((v) => year({ [key]: v }));
    assert.deepEqual(
      years,
      [...years].sort((x, y) => y - x),
      `${key}: ${values} → ${years}`
    );
    assert.ok(new Set(years).size > 2, `${key} moves nothing: ${years}`);
  }
});

// ---------------------------------------------------------------------------
// What would leave them level
// ---------------------------------------------------------------------------

test("each figure that levels the two paths does, put back in on its own", () => {
  let checked = 0;
  for (const a of grid()) {
    const at = { ...a, years: 10 };
    for (const [key, value] of Object.entries(levelAt(at))) {
      if (value === null) continue;
      same(rentOrBuy({ ...at, [key]: value }).months.at(-1).gap, 0, 0.01, `${key} ${value}`);
      checked++;
    }
  }
  assert.ok(checked > 400, `only ${checked} figures checked`);
});

test("on paper: the rent, the upkeep and the fall that level ten years", () => {
  // The gap of the first case is 300 × 120 − 4 800 = 31 200 over 120 months:
  // a rent 260 lower, or 3 120 a year of upkeep, or a home worth 88 800.
  const level = levelAt(FLAT);
  same(level.rent, 40, 1e-6, "rent");
  same(level.upkeep, 3120, 1e-6, "upkeep");
  same(level.pricePct, ((88800 / 120000) ** 0.1 - 1) * 100, 1e-9, "price");
});

test("a figure nobody could have is null, not a negative one", () => {
  // Behind by the costs with no rent and no upkeep: no upkeep is low enough.
  assert.equal(levelAt({ ...FLAT, rent: 0 }).upkeep, null);
  // Prices at +20% a year: the buyer is ahead at any rent.
  assert.equal(levelAt({ ...FLAT, pricePct: 20 }).rent, null);
});

// ---------------------------------------------------------------------------
// What prices and rents did
// ---------------------------------------------------------------------------

test("a pace compounds back to the change it came from", () => {
  same(yearlyPacePct(121, 100, 2), 10, 1e-9, "121 from 100 in two years");
  same(yearlyPacePct(50, 100, 1), -50, 1e-9, "a half lost");
  for (const [now, before, years] of [
    [undefined, 100, 5],
    [100, null, 5],
    [100, 0, 5],
    [100, 90, 0],
  ])
    assert.equal(yearlyPacePct(now, before, years), null);
});

test("the deepest fall is measured from the high before it", () => {
  const series = [
    ["a", 100],
    ["b", 150],
    ["c", 120],
    ["d", 200],
    ["e", 130],
    ["f", 140],
  ];
  assert.deepEqual(deepestFall(series), { from: "d", to: "e", high: 200, low: 130 });
  assert.equal(
    deepestFall([
      ["a", 1],
      ["b", 2],
    ]),
    null
  );
  assert.equal(deepestFall([]), null);
});
