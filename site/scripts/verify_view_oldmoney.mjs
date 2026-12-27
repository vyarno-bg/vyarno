#!/usr/bin/env node
/**
 * What a sum from an earlier year is worth today: which years are offered, the
 * answer both ways, what stands beside it, and what may be sent.
 *
 * Fixtures for the rules, each holding the one property a case is about; the
 * committed payloads for the reconciliation with the savings card, the seams of
 * the pay series and the picture, because what has to hold is the files this
 * repository ships.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  ROUND_SUM,
  metresLine,
  oldMoney,
  oldMoneyCities,
  oldMoneyMessage,
  oldMoneyPath,
  oldMoneyShare,
  oldMoneyYears,
  openingYear,
  payThenAndNow,
  payYears,
  rememberedFor,
  yearLink,
  yearOf,
} from "../src/lib/view/oldmoney.js";
import { savingsSince2020 } from "../src/lib/view/results.js";
import { near } from "./near.mjs";
import { published } from "./published-payload.mjs";

const HEADLINE = {
  index_by_year: { 2004: 40, 2005: 50, 2006: 80, 2025: 125, 2026: 110 },
  latest_index: { time: "2026-11", value: 100 },
  everyday: [
    {
      cp_code: "CP0111",
      index_by_year: { 2005: 25, 2006: 50 },
      latest_index: { time: "2026-11", value: 100 },
      api_url_index: "https://ec.europa.eu/bread",
    },
    {
      cp_code: "CP0722",
      index_by_year: { 2006: 80 },
      latest_index: { time: "2026-11", value: 120 },
      api_url_index: "https://ec.europa.eu/fuel",
    },
  ],
};

const SECTORS = {
  ref_period: "2026-Q3",
  is_preliminary: true,
  preliminary_years: ["2025", "2026"],
  source_url: "https://www.nsi.bg/en.xlsx",
  source_url_bg: "https://www.nsi.bg/bg.xlsx",
  sectors: [
    { en_name: "Education", series_by_period: { "2025-Q3": 999, "2026-Q3": 999 }, value_eur: 999 },
    {
      en_name: "Total",
      value_eur: 1500,
      series_by_period: { "2025-Q3": 1300, "2025-Q4": 1400, "2026-Q3": 1500 },
    },
  ],
};

const COMPARE = {
  pay_history: {
    spans: [
      {
        source_url: "https://ec.europa.eu/a",
        api_url: "https://ec.europa.eu/a?",
        by_year: { 2005: 2400 },
      },
      {
        source_url: "https://ec.europa.eu/b",
        api_url: "https://ec.europa.eu/b?",
        by_year: { 2006: 3600, 2025: 1 },
      },
    ],
  },
};

const city = (code, bg, en, historical, more = {}) => ({
  code,
  bg_name: bg,
  en_name: en,
  eur_per_m2_median: 2500,
  snapshot_date: "3.12.2026",
  source_url: `https://www.imot.bg/${code}`,
  trend_publishable: true,
  historical,
  ...more,
});

const CITIES = {
  cities: [
    city("vratsa", "Враца", "Vratsa", [{ year: 2005, eur_per_m2_median: 200 }]),
    city("sofiya", "София", "Sofia", [
      { year: 2005, eur_per_m2_median: 500 },
      { year: 2006, eur_per_m2_median: 700 },
    ]),
    city("burgas", "Бургас", "Burgas", [{ year: 2005, eur_per_m2_median: 400 }]),
    city("smolyan", "Смолян", "Smolyan", [{ year: 2005, eur_per_m2_median: 300 }], {
      trend_publishable: false,
    }),
  ],
};

const PAYLOADS = {
  hicpHeadline: HEADLINE,
  euCompare: COMPARE,
  sectorSalary: SECTORS,
  cityPrice: CITIES,
};

test("a year is offered once its December is behind the newest month", () => {
  assert.deepEqual(oldMoneyYears(HEADLINE), [2004, 2005, 2006, 2025]);
  assert.deepEqual(
    oldMoneyYears({ ...HEADLINE, latest_index: { time: "2027-01", value: 100 } }),
    [2004, 2005, 2006, 2025, 2026]
  );
  assert.deepEqual(oldMoneyYears(null), []);
  assert.deepEqual(oldMoneyYears({ index_by_year: { 2005: 50 } }), []);
});

test("the page opens twenty years back, and on the first year when that is not held", () => {
  assert.equal(openingYear([2004, 2005, 2006, 2025]), 2005);
  assert.equal(openingYear([2024, 2025]), 2024);
  assert.equal(openingYear([]), null);
});

test("the answer runs both ways", () => {
  const a = oldMoney(HEADLINE, 300, 2005);
  assert.ok(near(a.now, 600, 1e-9), a.now);
  assert.ok(near(a.then, 150, 1e-9), a.then);
  assert.ok(near(a.pct, 100, 1e-9), a.pct);
  assert.equal(a.month, "2026-11");
});

test("no sum, no year or no payload is no answer", () => {
  for (const sum of [null, 0, -5, NaN]) assert.equal(oldMoney(HEADLINE, sum, 2005), null);
  assert.equal(oldMoney(HEADLINE, 300, 2010), null, "a year the index does not hold");
  assert.equal(oldMoney(HEADLINE, 300, 2026), null, "the year the newest month is in");
  assert.equal(oldMoney(null, 300, 2005), null);
});

test("2020 here is the savings card's own figure", () => {
  const headline = published("hicp_headline");
  if (!headline) return;
  const card = savingsSince2020(10000, headline, []);
  const here = oldMoney(headline, 10000, 2020);
  assert.equal(card.basis, "all_items");
  assert.equal(here.then, card.valueToday);
  assert.equal(here.pct, card.cumulativePct);
});

test("pay is one publisher's cell a year, at the newest quarter where НСИ have it", () => {
  const recent = payThenAndNow(COMPARE, SECTORS, 2025);
  assert.deepEqual(
    [recent.then.eur, recent.then.period, recent.then.preliminary],
    [1300, "2025-Q3", true],
    "НСИ's own cell, though Eurostat's file also names the year"
  );
  const closed = { ...SECTORS, preliminary_years: ["2026"] };
  assert.equal(payThenAndNow(COMPARE, closed, 2025).then.preliminary, false);
  assert.deepEqual(
    [recent.now.eur, recent.now.period, recent.now.preliminary],
    [1500, "2026-Q3", true]
  );
  assert.equal(recent.then.sourceUrlBg, "https://www.nsi.bg/bg.xlsx");

  const old = payThenAndNow(COMPARE, SECTORS, 2005);
  assert.deepEqual([old.then.eur, old.then.period], [200, "2005"], "an annual figure over twelve");
  assert.equal(old.then.sourceUrl, "https://ec.europa.eu/a?", "the table, not the cells read");
  assert.equal(payThenAndNow(COMPARE, SECTORS, 2004), null, "a year nobody published");
  assert.equal(payThenAndNow(COMPARE, null, 2005), null, "no pay now, nothing to stand beside");
});

test("no year is set beside a figure of its own, whichever publisher is behind", () => {
  // The index enters a year in February, имот.bg when its pages are next read
  // and НСИ in May. Every month for two years, over every quarter and every
  // page day each of the other two could then be at.
  const months = Array.from({ length: 25 }, (_, i) => [
    2026 + Math.floor((11 + i) / 12),
    (11 + i) % 12,
  ]);
  const day = ([y, m]) => `15.${m + 1}.${y}`;
  const quarters = (y, q) =>
    Object.fromEntries(
      Array.from({ length: 4 * (y - 2020) + q + 1 }, (_, i) => [
        `${2020 + Math.floor(i / 4)}-Q${(i % 4) + 1}`,
        1000 + i,
      ])
    );
  const upTo = (y) => Array.from({ length: y - 1999 }, (_, i) => 2000 + i);
  const beside = { pay: 0, home: 0 };
  for (const at of months) {
    const time = `${at[0]}-${String(at[1] + 1).padStart(2, "0")}`;
    const index = {
      index_by_year: Object.fromEntries(upTo(at[0]).map((y) => [y, y - 1900])),
      latest_index: { time, value: 200 },
    };
    const headline = { ...index, everyday: [{ cp_code: "CP0111", ...index }] };
    for (const other of months.filter(([y, m]) => 12 * y + m <= 12 * at[0] + at[1])) {
      const quarter = quarters(other[0], Math.floor(other[1] / 3));
      const [newest] = Object.keys(quarter).slice(-1);
      const total = { en_name: "Total", value_eur: quarter[newest], series_by_period: quarter };
      const payloads = {
        hicpHeadline: headline,
        euCompare: COMPARE,
        sectorSalary: { ref_period: newest, sectors: [total] },
        cityPrice: {
          cities: [
            city(
              "sofiya",
              "София",
              "Sofia",
              upTo(other[0]).map((year) => ({ year, eur_per_m2_median: 2500 })),
              { snapshot_date: day(other) }
            ),
          ],
        },
      };
      for (const year of oldMoneyYears(headline)) {
        const said = `${year}, prices to ${time}, pay to ${newest}, homes on ${day(other)}`;
        const { pay, home, everyday } = rememberedFor(payloads, year, "");
        assert.ok(!pay || pay.then.period.slice(0, 4) < pay.now.period.slice(0, 4), said);
        assert.ok(!home || year < other[0], said);
        for (const { month } of everyday) assert.ok(month > `${year}-12`, said);
        beside.pay += Boolean(pay);
        beside.home += Boolean(home);
      }
    }
  }
  assert.ok(beside.pay && beside.home, "nothing was compared, so nothing was checked");

  // February 2027: the year just closed joins the list, and only prices know it.
  const index_by_year = { ...HEADLINE.index_by_year, 2026: 101 };
  const latest_index = { time: "2027-01", value: 102 };
  const rows = [{ cp_code: "CP0111", index_by_year: { 2026: 99 }, latest_index }];
  const february = { ...HEADLINE, index_by_year, latest_index, everyday: rows };
  const sofia = city("sofiya", "София", "Sofia", [{ year: 2026, eur_per_m2_median: 2500 }]);
  const payloads = { ...PAYLOADS, hicpHeadline: february, cityPrice: { cities: [sofia] } };
  const { pay, home, metres, everyday } = rememberedFor(payloads, 2026, "");
  assert.deepEqual([pay, home, metres, everyday.length], [null, null, null, 1]);
});

test("the method names the years each pay series answers for", () => {
  // The sentence says who published which years, and the row cites its own.
  const compare = published("eu_compare");
  const sectors = published("sector_salary");
  if (!compare || !sectors) return;
  const said = payYears(compare, sectors);
  const [first, second] = compare.pay_history.spans;
  for (const year of oldMoneyYears(published("hicp_headline"))) {
    const cited = payThenAndNow(compare, sectors, year)?.then.sourceUrl;
    const span = year <= said.full ? first : year >= said.from && year <= said.to ? second : null;
    if (cited)
      assert.equal(cited, year >= said.nsi ? sectors.source_url : span?.api_url, `${year}`);
  }
  assert.equal(payYears(null, sectors), null);
});

test("the pay series does not jump where its publisher changes", () => {
  const compare = published("eu_compare");
  const sectors = published("sector_salary");
  if (!compare || !sectors) return;
  const at = (year) => payThenAndNow(compare, sectors, year)?.then.eur;
  for (const year of [2008, 2020]) {
    const step = at(year) / at(year - 1) - 1;
    assert.ok(step > 0 && step < 0.3, `${year}: ${(100 * step).toFixed(1)}%`);
  }
});

test("cities are the ones priced that year, София first, then by name", () => {
  const codes = (year, lang) => oldMoneyCities(CITIES, year, lang).map((c) => c.code);
  assert.deepEqual(codes(2005, "bg"), ["sofiya", "burgas", "vratsa"]);
  assert.deepEqual(codes(2006, "bg"), ["sofiya"]);
  assert.deepEqual(codes(1999, "bg"), []);
});

test("what nobody published for the year is left out, never borrowed", () => {
  const at2005 = rememberedFor(PAYLOADS, 2005, "burgas");
  assert.equal(at2005.home.code, "burgas");
  assert.deepEqual(
    at2005.everyday.map((r) => [r.key, r.now]),
    [["bread", 4]],
    "no fuel index for 2005, so no fuel row"
  );
  assert.ok(near(at2005.metres.then, 200 / 400, 1e-12), at2005.metres.then);
  assert.ok(near(at2005.metres.now, 1500 / 2500, 1e-12), at2005.metres.now);

  const at2006 = rememberedFor(PAYLOADS, 2006, "burgas");
  assert.equal(at2006.home.code, "sofiya", "Бургас has no 2006, and София does");
  assert.equal(at2006.everyday.length, 2);

  const at2004 = rememberedFor(PAYLOADS, 2004, "burgas");
  assert.deepEqual(
    [at2004.pay, at2004.home, at2004.everyday, at2004.metres],
    [null, null, [], null]
  );
});

test("the picture is the answer for every year, and nothing else", () => {
  for (const { year, value } of oldMoneyPath(HEADLINE)) {
    assert.equal(value, oldMoney(HEADLINE, ROUND_SUM, year).now, String(year));
  }
});

test("what is sent is the round sum's, whatever the reader typed", () => {
  // The guarantee is in the signature: there is no argument to pass a sum in.
  assert.equal(oldMoneyShare.length, 2);
  const share = oldMoneyShare(HEADLINE, 2005);
  assert.deepEqual(Object.keys(share).sort(), ["month", "now", "path", "pct", "sum", "year"]);
  assert.equal(share.sum, ROUND_SUM);
  assert.equal(oldMoneyShare(HEADLINE, 2010), null);
});

test("the message carries both ends of the pay line, or not the line", () => {
  const share = oldMoneyShare(HEADLINE, 2005);
  const remembered = rememberedFor(PAYLOADS, 2005, "burgas");
  const said = oldMoneyMessage({ share, remembered, lang: "bg" });
  assert.match(said, /2005\u00a0г\./);
  assert.match(said, /200\u00a0€/);
  assert.match(said, /0,50\u00a0кв\.\u00a0м жилище в Бургас/);
  assert.match(said, /0,60\u00a0кв\.\u00a0м/);
  assert.ok(said.endsWith("https://vyarno.bg/inflacia/#2005"), said);
  assert.doesNotMatch(said, /[{}]/);

  const bare = { ...remembered, metres: null };
  assert.equal(metresLine({ remembered: bare, year: 2005, lang: "bg" }), "");
  const short = oldMoneyMessage({ share, remembered: bare, lang: "en" });
  assert.doesNotMatch(short, /sq\u00a0m/);
  assert.ok(short.endsWith("https://vyarno.bg/en/inflacia/#2005"), short);
});

test("a link opens on the year it names, and on no year we do not hold", () => {
  const years = oldMoneyYears(HEADLINE);
  const fragment = new URL(yearLink(2005, "bg")).hash;
  assert.equal(yearOf(fragment, years), 2005);
  for (const other of ["", "#", "#1999", "#2010", "#pay", "#20055", undefined]) {
    assert.equal(yearOf(other, years), null, String(other));
  }
});
