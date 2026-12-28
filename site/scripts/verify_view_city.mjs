#!/usr/bin/env node
/**
 * Which published field feeds which figure on a city's page, `/market/<code>/`.
 *
 * A page is generated for every city `city_price.json` carries, so a wrong
 * wiring here is wrong 27 times, under 27 headlines, and no reader of one page
 * can see that another disagrees with it. Two properties carry the weight: a
 * figure the page shares with `/market/` is THE SAME figure (the rank, the years
 * of pay), and a field the payload lacks costs its row and never prints a zero.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { CITY_CODE, cityCodeFromPath } from "../src/lib/city-path.js";
import {
  HOME_SIZES,
  TYPED_SIZES,
  cityCards,
  cityCompare,
  cityGap,
  cityHistory,
  cityHref,
  cityIn,
  cityLoan,
  cityNsi,
  cityQuarters,
  cityPage,
  cityPay,
  cityPeople,
  cityPriceNow,
  cityRoster,
  cityStanding,
  cityTable,
  compareDefault,
  homeSize,
} from "../src/lib/view/city.js";
import {
  marketCities,
  marketCityAffordability,
  marketCityPrices,
  marketRegionPopulation,
} from "../src/lib/view/market.js";
import { regionDisplayName, regionRow } from "../src/lib/view/region.js";
import { HOME } from "../src/lib/content.js";
import { bgIn, percentSigned } from "../src/lib/format.js";
import { published } from "./published-payload.mjs";
import { near } from "./near.mjs";

const PAYLOADS = {
  cityPrice: published("city_price"),
  regionSalary: published("region_salary"),
  payroll: published("payroll"),
  nsiHousing: published("nsi_housing"),
  mortgage: published("mortgage"),
  houseMarketStructure: published("house_market_structure"),
};
const CODES = (PAYLOADS.cityPrice?.cities ?? []).map((c) => c.code);

/** Every number reachable from `value`, with the path it sits at. */
function numbersIn(value, path = "page", out = []) {
  if (typeof value === "number") out.push([path, value]);
  else if (Array.isArray(value)) value.forEach((v, i) => numbersIn(v, `${path}[${i}]`, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) numbersIn(v, `${path}.${k}`, out);
  }
  return out;
}

test("a page's address names its city, and nothing else becomes one", () => {
  assert.equal(cityCodeFromPath("/market/varna/"), "varna");
  assert.equal(cityCodeFromPath("/en/market/veliko-tarnovo/"), "veliko-tarnovo");
  assert.equal(cityCodeFromPath("/market/varna/index.html"), "varna");
  // The hub, a traversal, a capital, a missing slash, a second segment.
  for (const path of [
    "/market/",
    "/market/../",
    "/market/Varna/",
    "/market/varna",
    "/market/a/b/",
  ]) {
    assert.equal(cityCodeFromPath(path), "", path);
  }
  assert.equal(cityHref("varna"), "/market/varna/");
  for (const code of CODES) assert.ok(CITY_CODE.test(code), `${code} cannot be a path`);
});

test("every payload city is said «в» or «във» by the rule, in both languages", () => {
  // Concatenating a bare «в» is the failure: «в Варна» is ungrammatical on the
  // headline of the second-largest city's page.
  const cities = PAYLOADS.cityPrice?.cities ?? [];
  assert.ok(cities.length > 0, "city_price.json carries no cities");
  for (const c of cities) {
    const phrase = cityIn({ bgName: c.bg_name, enName: c.en_name });
    assert.equal(phrase.bg, `${bgIn(c.bg_name)} ${c.bg_name}`, c.code);
    assert.equal(phrase.en, `in ${c.en_name}`, c.code);
    assert.ok(c.bg_name.trim() && c.en_name.trim(), `${c.code} has no name to put in a sentence`);
  }
  const say = (bgName) => cityIn({ bgName, enName: "" }).bg;
  assert.equal(say("Варна"), "във Варна");
  assert.equal(say("Велико Търново"), "във Велико Търново");
  assert.equal(say("Видин"), "във Видин");
  assert.equal(say("Враца"), "във Враца");
  assert.equal(say("София"), "в София");
  assert.equal(say("Пловдив"), "в Пловдив");
});

test("the rank is /market/#m2's row order", () => {
  const roster = cityRoster(PAYLOADS.cityPrice);
  const table = marketCityPrices(PAYLOADS.cityPrice).rows;
  assert.deepEqual(
    roster.rows.map((r) => r.code),
    table.map((r) => r.code),
    "a city page would name a different rank from the table that links to it"
  );
  roster.rows.forEach((r, i) => assert.equal(r.rank, i + 1));
});

test("each city stands among every other, dearer and cheaper counted apart", () => {
  for (const code of CODES) {
    const s = cityStanding(PAYLOADS.cityPrice, code);
    assert.ok(s, code);
    assert.equal(s.count, CODES.length);
    assert.equal(s.dearest.rank, 1);
    assert.equal(s.cheapest.rank, s.count);
    assert.equal(s.rows[s.rank - 1].code, code);
    assert.equal(s.nearest.length, 4);
    // Nobody left out is closer than anybody named.
    const apart = (row) => Math.abs(row.eurPerM2 - s.eurPerM2);
    const named = new Set([code, ...s.nearest.map((n) => n.code)]);
    assert.equal(named.size, 5, `${code} is among its own nearest`);
    const farthest = Math.max(...s.nearest.map(apart));
    for (const row of s.rows.filter((r) => !named.has(r.code))) {
      assert.ok(apart(row) >= farthest, `${code}: ${row.code} is nearer than a city it names`);
    }
    const prices = PAYLOADS.cityPrice.cities.map((c) => c.eur_per_m2_median);
    assert.equal(s.above, prices.filter((p) => p > s.eurPerM2).length, `${code}: dearer`);
    assert.equal(s.below, prices.filter((p) => p < s.eurPerM2).length, `${code}: cheaper`);
  }
  assert.equal(cityStanding(PAYLOADS.cityPrice, "atlantis"), null);

  // Two cities at one price: each is dearer than the third and than no other.
  const tie = {
    cities: [
      { code: "aa", eur_per_m2_median: 1000 },
      { code: "bb", eur_per_m2_median: 1000 },
      { code: "cc", eur_per_m2_median: 900 },
    ],
  };
  for (const code of ["aa", "bb"]) {
    const { above, below } = cityStanding(tie, code);
    assert.deepEqual([above, below], [0, 1], `${code} counts its equal as dearer or cheaper`);
  }
});

test("a price resting on few districts says so, and the rest do not", () => {
  // Under twenty is where the median and the mean of the same districts part
  // ways about which way a year went. A city either side of the line, because
  // which side имот.bg's are on is a count of theirs.
  const resting = (n) => ({
    cities: [{ code: "x", eur_per_m2_median: 1000, n_districts: n }],
  });
  assert.equal(cityPriceNow(resting(19), "x").few, true);
  assert.equal(cityPriceNow(resting(20), "x").few, false);
  const few = CODES.filter((code) => cityPriceNow(PAYLOADS.cityPrice, code).few);
  const thin = PAYLOADS.cityPrice.cities.filter((c) => c.n_districts < 20).map((c) => c.code);
  assert.deepEqual(few, thin);
  const bare = { cities: [{ code: "x", eur_per_m2_median: 1000 }] };
  assert.equal(cityPriceNow(bare, "x").few, false, "a count nobody has is not a small one");
});

/** A city with a trend to print: enough years, and enough districts under it. */
const CITY_X = {
  code: "x",
  trend_publishable: true,
  baseline_year: 2010,
  since_baseline_median_pct: 50,
  n_districts: 20,
};
const YEAR = (year, eur) => ({ year, eur_per_m2_median: eur });

test("the year's move is the difference of the two prices as they are printed", () => {
  let seen = 0;
  for (const code of CODES) {
    const { move, years, lastChange } = cityHistory(PAYLOADS.cityPrice, code);
    if (!lastChange) {
      assert.equal(move, null, `${code} has no trend to print and states a move`);
      continue;
    }
    const [before, now] = years.slice(-2);
    assert.equal(move.year, now.year - 1);
    assert.equal(move.pct, lastChange.pct);
    assert.equal(move.eur, Math.round(now.eurPerM2) - Math.round(before.eurPerM2), code);
    // Printed side by side, each with its own sign.
    assert.ok(move.eur * move.pct >= 0, `${code}: ${move.eur} € beside ${move.pct}%`);
    seen += 1;
  }
  assert.ok(seen > 0, "no city on the committed payload has a move to read");
  for (const [now, eur, pct] of [
    [1400.6, -99, "−6,7%"],
    [1500.9, 1, "0,0%"],
    [1600.4, 100, "+6,7%"],
  ]) {
    const city = { ...CITY_X, historical: [YEAR(2025, 1500.4), YEAR(2026, now)] };
    const { move } = cityHistory({ cities: [city] }, "x");
    assert.deepEqual([move.eur, percentSigned(move.pct)], [eur, pct], `1500.4 to ${now}`);
  }
});

test("a change of a few days is not set beside НСИ's twelve months", () => {
  // имот.bg open a page for the new year in January, and it differs from last
  // year's by days: +0,2% beside НСИ's +11,8% is a contradiction we made.
  const at = (snapshot_date, last = 2027) =>
    cityHistory(
      {
        cities: [
          { ...CITY_X, snapshot_date, historical: [YEAR(last - 1, 2000), YEAR(last, 2004)] },
        ],
      },
      "x"
    ).move;
  const january = at("7.1.2027");
  assert.deepEqual([january.year, january.eur, january.yearApart], [2026, 4, false]);
  assert.equal(at("30.6.2027").yearApart, false);
  assert.equal(at("1.7.2027").yearApart, true);
  assert.equal(at("3.12.2027").yearApart, true);
  // A year typed ahead of the page it was read off is days apart too.
  assert.equal(at("3.12.2026").yearApart, false);
  assert.equal(at(undefined).yearApart, false);
});

test("a typed size is a whole number of metres, and a home's", () => {
  assert.deepEqual([83, 83.4, 10, 500].map(homeSize), [83, 83, 10, 500]);
  assert.deepEqual([null, 0, 9, 501, NaN].map(homeSize), [null, null, null, null, null]);
  assert.ok(TYPED_SIZES.min <= HOME_SIZES.min && HOME_SIZES.max <= TYPED_SIZES.max);
});

test("one size of home runs through every sum on the page, and only through sums", () => {
  assert.ok(
    HOME_SIZES.min < HOME.m2Default &&
      HOME.m2Default < HOME_SIZES.max &&
      (HOME.m2Default - HOME_SIZES.min) % HOME_SIZES.step === 0,
    "the slider cannot stand at the size every other page prices"
  );
  for (const code of ["pernik", "sofiya", "smolyan"]) {
    const usual = cityPage(PAYLOADS, code);
    assert.deepEqual(usual, cityPage(PAYLOADS, code, "", HOME.m2Default));
    const big = cityPage(PAYLOADS, code, "", 2 * HOME.m2Default);
    const doubled = {
      price: [usual.price.homePrice, big.price.homePrice],
      cheapest: [usual.price.homeMin, big.price.homeMin],
      dearest: [usual.price.homeMax, big.price.homeMax],
      "loan's price": [usual.loan.price, big.loan.price],
      "down payment": [usual.loan.downPayment, big.loan.downPayment],
      payment: [usual.loan.payment, big.loan.payment],
      "share of pay": [usual.loan.afford.sharePct, big.loan.afford.sharePct],
      "years of pay": [usual.pay.years, big.pay.years],
      "years of pay at first": [usual.pay.first.years, big.pay.first.years],
    };
    for (const [what, [one, two]] of Object.entries(doubled)) {
      assert.ok(near(two, 2 * one), `${code}: twice the home is not twice the ${what}`);
    }
    // What a home is not part of stays where it is.
    assert.equal(big.price.eurPerM2, usual.price.eurPerM2);
    assert.equal(big.pay.net, usual.pay.net);
    assert.ok(near(big.loan.afford.maxM2, usual.loan.afford.maxM2), `${code}: the size that fits`);
  }
});

test("a change is printed only over enough years and enough districts", () => {
  // Too few years for a trend. Built, because an archive grows by a year every
  // January and имот.bg's shortest one reaches the line.
  const short = {
    ...CITY_X,
    trend_publishable: false,
    historical: [YEAR(2024, 1000), YEAR(2025, 1100), YEAR(2026, 1210)],
  };
  const h = cityHistory({ cities: [short] }, "x");
  assert.equal(h.years.length, 3, "the levels go with the trend");
  assert.ok(h.years.every((y) => y.changePct === null));
  assert.equal(h.lastChange, null);
  assert.equal(h.sinceBaselinePct, null);
  assert.equal(h.baselineYear, null);

  // A gap year is two years' change, and is not printed as one.
  const gap = { ...CITY_X, historical: [YEAR(2012, 1500), YEAR(2010, 1000), YEAR(2013, 1650)] };
  const g = cityHistory({ cities: [gap] }, "x");
  assert.deepEqual(
    g.years.map((y) => y.year),
    [2010, 2012, 2013]
  );
  assert.equal(g.years[1].changePct, null);
  assert.ok(near(g.years[2].changePct, 10));
  assert.deepEqual(g.lastChange, { year: 2013, pct: g.years[2].changePct });
  assert.equal(g.sinceBaselinePct, 50);

  // One district under the line and the levels stay, with no change beside them.
  const thin = cityHistory({ cities: [{ ...gap, n_districts: 19 }] }, "x");
  assert.equal(thin.years.length, 3);
  assert.ok(thin.years.every((y) => y.changePct === null));
  assert.equal(thin.move, null);
  assert.equal(thin.lastChange, null);
});

test("НСИ's figures are on the six pages НСИ publish, and on no other", () => {
  const six = marketCities(PAYLOADS.nsiHousing).cities;
  for (const code of CODES) {
    const n = cityNsi(PAYLOADS.nsiHousing, code);
    const row = six.find((c) => c.code === code);
    if (!row) {
      assert.equal(n, null, `${code} would print another city's НСИ figure`);
      continue;
    }
    assert.equal(n.pricePct, row.pricePct);
    assert.equal(n.dealsPct, row.dealsPct);
    assert.ok(n.priceUrl && n.dealsUrl, `${code}'s НСИ figures have no source`);

    // Drawn as they are printed, up to the figure in the sentence, and the two
    // charts over the same quarters.
    const { sales, paid } = cityQuarters(n);
    const cells = (block) =>
      PAYLOADS.nsiHousing[block].cities.find((c) => c.code === code).series_by_period;
    const own = (points, block) =>
      points.every((p) => p.value === cells(block)[p.period]) &&
      points.length === Object.keys(cells(block)).filter((q) => q >= points[0].period).length;
    assert.ok(own(sales.points, "city_deals_yoy") && own(paid.points, "city_price_index_yoy"));
    assert.equal(sales.points.at(-1).value, n.dealsPct);
    assert.equal(paid.points.at(-1).value, n.pricePct);
    assert.equal(sales.points[0].period, paid.points[0].period);
    for (const { min, max } of [sales, paid]) assert.ok(min <= 0 && max >= 0);
  }
  assert.equal(cityQuarters(null), null);
});

test("years of pay are the cross-city figure for every city it carries", () => {
  const afford = marketCityAffordability(
    PAYLOADS.cityPrice,
    PAYLOADS.regionSalary,
    PAYLOADS.payroll
  );
  for (const row of afford.rows) {
    const pay = cityPay(PAYLOADS.cityPrice, PAYLOADS.regionSalary, PAYLOADS.payroll, row.code);
    assert.equal(pay.years, row.latest.value, `${row.code}'s page and the table disagree`);
    assert.deepEqual(
      pay.first,
      { year: afford.baseYear, years: row.base.value },
      `${row.code}'s first year is not the table's`
    );
  }
  // A city whose archive starts after the table's base year is out of the table
  // and still on its own page: the newest years need no base.
  const late = afford.omitted.map((o) => o.code).filter((code) => CODES.includes(code));
  assert.ok(late.length > 0, "every city is in the table, so nothing here is exercised");
  for (const code of late) {
    const pay = cityPay(PAYLOADS.cityPrice, PAYLOADS.regionSalary, PAYLOADS.payroll, code);
    assert.ok(pay && Number.isFinite(pay.years), `${code} lost its years of pay`);
    assert.ok(
      pay.first === null || pay.first.year > afford.baseYear,
      `${code} has the table's base year and is not in the table`
    );
  }
  assert.equal(cityPay(PAYLOADS.cityPrice, null, PAYLOADS.payroll, "varna"), null);
  // Marked by the year its own wage is in, and it names the open years it draws.
  const said = (preliminary_years) => {
    const wages = { ...PAYLOADS.regionSalary, preliminary_years };
    return cityPay(PAYLOADS.cityPrice, wages, PAYLOADS.payroll, "varna");
  };
  const newest = said([]).points.at(-1).year;
  assert.deepEqual([said([]).preliminary, said([]).openYears], [false, []]);
  const both = said([String(newest - 1), String(newest), "2099"]);
  assert.equal(both.preliminary, true);
  assert.deepEqual(both.openYears, [String(newest - 1), String(newest)]);
});

test("each row of /market/#m2 is its city page's own figures, НСИ's only where НСИ publish", () => {
  // The table is the index of the 27 pages and repeats what each one leads
  // with. Read through the same functions, a row and its page cannot disagree;
  // computed again here for the table, they could, under one city's name.
  const table = cityTable(PAYLOADS);
  assert.deepEqual(
    table.rows.map((r) => r.code),
    cityRoster(PAYLOADS.cityPrice).rows.map((r) => r.code),
    "the table's first order is not the rank every city page names"
  );
  let nsiRows = 0;
  for (const row of table.rows) {
    const page = cityPage(PAYLOADS, row.code);
    assert.equal(row.eurPerM2, page.price.eurPerM2, `${row.code}: €/m²`);
    assert.deepEqual(row.lastChange, page.history.lastChange, `${row.code}: change`);
    assert.equal(row.years, page.pay?.years ?? null, `${row.code}: years of pay`);
    assert.equal(row.payPeriod, page.pay?.refPeriod ?? null, `${row.code}: pay quarter`);
    assert.equal(row.nsiPricePct, page.nsi?.pricePct ?? null, `${row.code}: НСИ prices`);
    assert.equal(row.nsiDealsPct, page.nsi?.dealsPct ?? null, `${row.code}: НСИ sales`);
    if (row.nsiPricePct !== null) nsiRows += 1;
  }
  assert.equal(nsiRows, table.nsiCount, "a city НСИ publish lost its figure, or one gained one");
  assert.ok(nsiRows > 0 && nsiRows < table.rows.length, `${nsiRows} rows carry НСИ's figures`);
  // A table with nothing to join prints its cities and no other column.
  const bare = cityTable({ cityPrice: PAYLOADS.cityPrice });
  assert.equal(bare.rows.length, table.rows.length);
  for (const row of bare.rows) {
    assert.deepEqual([row.years, row.nsiPricePct, row.nsiDealsPct], [null, null, null]);
  }
  assert.deepEqual(cityTable(null).rows, []);

  // The column is headed with the year its changes are against, which there is
  // one of only while every city is on the same year.
  const row = (code, year) => ({
    ...CITY_X,
    code,
    eur_per_m2_median: 1000,
    historical: [YEAR(year - 1, 1000), YEAR(year, 1100)],
  });
  const heads = (...cities) => {
    const { changes, changeSince } = cityTable({ cityPrice: { cities } });
    return [changes, changeSince];
  };
  assert.deepEqual(heads(row("varna", 2027), row("ruse", 2027)), [true, 2026]);
  assert.deepEqual(heads(row("varna", 2027), row("ruse", 2026)), [true, null]);
  assert.deepEqual(heads({ ...row("varna", 2027), trend_publishable: false }), [false, null]);
});

test("the loan is the AAR under the БНБ limits on the day, against our 30% line", () => {
  // An APRC of our own above the rate: with no fee in it the two are one number,
  // and either would pass for the other.
  const { new_business: rate } = PAYLOADS.mortgage;
  const mortgage = {
    ...PAYLOADS.mortgage,
    new_business: { ...rate, aprc: { ...rate.aprc, value_pct: rate.value_pct + 0.4 } },
  };
  const loan = cityLoan({
    cityPrice: PAYLOADS.cityPrice,
    mortgage,
    code: "varna",
    net: 1000,
    today: "",
  });
  assert.equal(
    loan.rate.value,
    mortgage.new_business.value_pct,
    "the annuity was fed another rate"
  );
  assert.equal(loan.downPaymentPct, mortgage.lending_limits.min_down_payment_pct);
  assert.equal(loan.afford.capPct, 30, "the line moved off 30% of net");
  // «103 € от всеки 100 €» is what a wage under the payment would read as.
  const on = (net) =>
    cityLoan({ cityPrice: PAYLOADS.cityPrice, mortgage, code: "varna", net, today: "" }).afford;
  assert.equal(on(loan.payment * 1.01).covers, true);
  assert.equal(on(loan.payment / 1.004).covers, true, "100 of 100 is still the whole wage");
  assert.equal(on(loan.payment / 1.03).covers, false);

  // A decision dated ahead binds from its day and not before. Both sets by
  // hand: the payload's own becomes the second one on that day.
  const ahead = {
    ...mortgage,
    lending_limits: {
      ...mortgage.lending_limits,
      effective_from: "2024-10-01",
      min_down_payment_pct: 15,
      ltv_max_pct: 85,
      dsti_max_pct: 50,
      next: {
        effective_from: "2027-02-01",
        min_down_payment_pct: 20,
        dsti_max_pct: 45,
        maturity_max_years: 30,
        prudent_dsti_pct: 30,
      },
    },
  };
  const before = cityLoan({
    cityPrice: PAYLOADS.cityPrice,
    mortgage: ahead,
    code: "varna",
    net: 1000,
    today: "2027-01-31",
  });
  const after = cityLoan({
    cityPrice: PAYLOADS.cityPrice,
    mortgage: ahead,
    code: "varna",
    net: 1000,
    today: "2027-02-01",
  });
  assert.equal(before.downPaymentPct, 15);
  assert.ok(before.ahead, "a coming change is not said before its day");
  assert.equal(before.downAhead.eur, before.price * 0.2, "the coming sum is another home's");
  assert.equal(after.downPaymentPct, 20);
  assert.equal(after.downPayment, before.downAhead.eur, "the day changes the sum announced");
  assert.equal(after.ahead, null);
  assert.equal(after.downAhead, null);
  assert.ok(after.loan < before.loan);
  // The regulator's ceiling is 45% and the line stays at 30%.
  assert.equal(after.afford.capPct, 30);

  // No pay, no share: the payment stands and nothing is measured against zero.
  const unpaid = cityLoan({
    cityPrice: PAYLOADS.cityPrice,
    mortgage,
    code: "varna",
    net: null,
    today: "",
  });
  assert.ok(Number.isFinite(unpaid.payment) && unpaid.payment > 0);
  assert.equal(unpaid.afford, null);
  assert.equal(
    cityLoan({
      cityPrice: PAYLOADS.cityPrice,
      mortgage: null,
      code: "varna",
      net: 1000,
      today: "",
    }),
    null
  );
});

test("every payload city's page is whole, and holds no NaN", () => {
  for (const code of CODES) {
    const page = cityPage(PAYLOADS, code, "");
    assert.ok(page, code);
    for (const [path, n] of numbersIn(page))
      assert.ok(Number.isFinite(n), `${code}: ${path} is ${n}`);
    assert.ok(
      page.standing && page.pay && page.loan,
      `${code} lost a section on the real payloads`
    );
  }
  assert.equal(cityPage(PAYLOADS, "atlantis", ""), null);
  assert.equal(cityPage({}, "varna", ""), null);
});

test("every payload city counts the people of its own област, Sofia's being Sofia-city", () => {
  // The join is the code: a city is the row of the област it is the centre of,
  // under the same slug in all three payloads. So this walks the payload's
  // cities rather than a list of 27, and a city added without an област of its
  // own fails here instead of shipping a page with the count missing.
  const { houseMarketStructure: structure, regionSalary } = PAYLOADS;
  const hub = marketRegionPopulation(structure, regionSalary);
  assert.ok(CODES.length > 0 && hub.rows.length > 0, "nothing to walk");
  for (const code of CODES) {
    const people = cityPeople(structure, regionSalary, code);
    assert.ok(people, `${code} resolves to no област, so its page says nothing of its people`);
    const row = hub.rows.find((r) => r.code === code);
    assert.equal(people.population, row.population, `${code}: not /market/#people's count`);
    assert.equal(people.year, hub.year);
    assert.ok(people.sourceUrl && people.apiUrl, `${code}'s count has no source line`);
    const region = regionRow(regionSalary, code);
    assert.equal(people.regionBg, regionDisplayName(region.bg_name, "bg"), code);
    assert.equal(people.regionEn, regionDisplayName(region.en_name, "en"), code);
    assert.equal(cityPage(PAYLOADS, code).people.population, people.population, code);
  }
  // BG412 is the област around the capital and has no city of its own.
  assert.equal(cityPeople(structure, regionSalary, "sofiya").nuts3, "BG411");
  assert.equal(cityPeople(structure, regionSalary, "atlantis"), null);
  // Without the names a count would stand under the city's heading alone.
  assert.equal(cityPeople(structure, null, "varna"), null);
});

test("a field the payload lacks costs its row, never a blank or a zero", () => {
  const varna = PAYLOADS.cityPrice.cities.find((c) => c.code === "varna");
  const bare = {
    ...PAYLOADS.cityPrice,
    cities: [
      {
        code: varna.code,
        bg_name: varna.bg_name,
        en_name: varna.en_name,
        eur_per_m2_median: varna.eur_per_m2_median,
      },
    ],
  };
  const page = cityPage({ cityPrice: bare }, "varna", "");
  assert.equal(page.price.min, null);
  assert.equal(page.price.max, null);
  assert.equal(page.price.districts, null);
  assert.deepEqual(page.history.years, []);
  assert.equal(page.history.lastChange, null);
  assert.equal(page.pay, null);
  assert.equal(page.loan, null);
  assert.equal(page.nsi, null);
  assert.equal(page.people, null);
  for (const [path, n] of numbersIn(page)) assert.ok(Number.isFinite(n), `${path} is ${n}`);

  // A comparison against a page missing a figure drops that row from both sides.
  const full = cityPage(PAYLOADS, "sofiya", "");
  const rows = cityCompare(full, page);
  assert.deepEqual(
    rows.map((r) => r.key),
    ["eurPerM2", "homePrice"]
  );
  assert.deepEqual(cityCompare(full, null), []);
});

test("two cities compare figure for figure, and across windows nowhere", () => {
  const varna = cityPage(PAYLOADS, "varna", "");
  const sofia = cityPage(PAYLOADS, "sofiya", "");
  const rows = cityCompare(varna, sofia);
  const byKey = Object.fromEntries(rows.map((r) => [r.key, r]));
  assert.equal(byKey.eurPerM2.a, varna.price.eurPerM2);
  assert.equal(byKey.eurPerM2.b, sofia.price.eurPerM2);
  assert.equal(byKey.years.a, varna.pay.years);
  assert.equal(byKey.payment.b, sofia.loan.payment);
  assert.ok(!("sinceBaseline" in byKey), "two baselines decades apart, side by side");
  // The row is headed with the year both are against, so it needs one.
  const since = (year) => ({ ...varna, history: { lastChange: { year, pct: 3 } } });
  const keys = (a, b) => cityCompare(a, b).map((r) => r.key);
  assert.ok(keys(since(2026), since(2026)).includes("lastChange"));
  assert.ok(!keys(since(2027), since(2026)).includes("lastChange"), "two windows in one row");
  for (const r of rows) assert.ok(Number.isFinite(r.a) && Number.isFinite(r.b), r.key);

  // The sentence over the table is about the second city.
  const at = (homePrice) => ({ price: { homePrice } });
  assert.deepEqual(cityGap(at(120000), at(150000)), { eur: 30000, state: "more" });
  assert.deepEqual(cityGap(at(150000), at(120000)), { eur: 30000, state: "less" });
  const gap = cityGap(varna, sofia);
  const apart = Math.round(sofia.price.homePrice) - Math.round(varna.price.homePrice);
  assert.equal(gap.eur, Math.abs(apart));
  assert.equal(gap.state, apart > 0 ? "more" : apart < 0 ? "less" : "same");
  assert.deepEqual(cityGap(at(70000.2), at(70000.4)), { eur: 0, state: "same" });
  assert.equal(cityGap(varna, null), null);

  const roster = cityRoster(PAYLOADS.cityPrice);
  assert.equal(compareDefault(roster, "varna"), "sofiya");
  // For the capital, the dearest of the others: it may not be the dearest itself.
  const ranked = (...codes) => ({ rows: codes.map((code) => ({ code })) });
  assert.equal(compareDefault(ranked("sofiya", "varna", "vidin"), "sofiya"), "varna");
  assert.equal(compareDefault(ranked("varna", "sofiya", "vidin"), "sofiya"), "varna");
  assert.equal(compareDefault({ rows: [{ code: "x" }] }, "x"), "");
});

test("a city sends НСИ's own changes only where НСИ publish them, and имот.bg's price in words", () => {
  for (const { code } of cityRoster(PAYLOADS.cityPrice).rows) {
    const page = cityPage(PAYLOADS, code, "");
    const { asked, sales, paid } = cityCards(page, code);
    assert.equal(asked.form, undefined, `${code}: a picture of имот.bg's prices`);
    assert.equal(asked.href, cityHref(code));
    for (const [card, value, series] of [
      [sales, page.nsi?.dealsPct, page.nsi?.dealsSeries],
      [paid, page.nsi?.pricePct, page.nsi?.priceSeries],
    ]) {
      assert.equal(Boolean(card), Number.isFinite(value), code);
      if (!card) continue;
      assert.equal(card.value.bg, percentSigned(value, 1, "bg"), code);
      assert.ok(card.name.en.endsWith(page.in.en), card.name.en);
      assert.equal(card.points.at(-1).value, value, `${code}: the picture ends on another`);
      const cells = new Set(series.points.map((p) => p.value));
      assert.ok(
        card.points.every((p) => cells.has(p.value)),
        `${code}: a column НСИ did not print`
      );
    }
  }
});
