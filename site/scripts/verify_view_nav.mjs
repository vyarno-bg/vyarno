#!/usr/bin/env node
/**
 * Which live figure a tool's tile carries, and when it carries none.
 *
 * Fixtures rather than the published payloads: each case states the one field
 * its figure is read from, so a figure read off a neighbouring field (the
 * APRC for the rate, the outstanding book for a new loan) or kept past its
 * payload's date is a different string here rather than a plausible one.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  DEAL_EXAMPLE_PRICE,
  NET_EXAMPLE_GROSS,
  quotable,
  toolFigures,
} from "../src/lib/view/nav.js";
import { dealLawInForce } from "../src/lib/view/deal.js";
import { TRANSFER_TAX } from "../src/lib/deal-law.js";
import { buyerCosts } from "../src/lib/mirror.js";
import { decimalText, euro, percentSigned, periodLong } from "../src/lib/format.js";
import { marketFirstScreen } from "../src/lib/view/market.js";
import { PAYLOADS } from "../src/lib/payloads.js";

const NBSP = "\u00a0";

const HEADLINE = {
  as_of: "2026-12-20",
  headline_rate_pct: 6.0,
  ref_period: "2026-11",
  is_flash: false,
};

// Two divisions, so the since-the-euro window is read across every row the
// way the calculator reads it, and food is not the first group.
const CATEGORIES = {
  as_of: "2026-12-20",
  categories: [
    {
      cp_code: "CP01",
      index_by_year: { 2024: 174.45, 2025: 182.45 },
      latest_index: { time: "2026-11", value: 186.07 },
      groups: [
        {
          cp_code: "CP012",
          index_by_year: { 2024: 160, 2025: 170 },
          latest_index: { time: "2026-11", value: 190 },
        },
        {
          cp_code: "CP011",
          index_by_year: { 2024: 174.45, 2025: 183.76 },
          latest_index: { time: "2026-11", value: 187.51 },
        },
      ],
    },
    {
      cp_code: "CP02",
      index_by_year: { 2024: 150, 2025: 160 },
      latest_index: { time: "2026-11", value: 170 },
      groups: [],
    },
  ],
};

const PAYROLL = {
  as_of: "2026-12-20",
  gazette_issue: 68,
  gazette_date: "2026-07-28",
  effective_year: 2026,
  effective_from: "2026-08-01",
  employee_contrib_rates: {
    pension: 0.0658,
    pension2: 0.022,
    sickness_maternity: 0.014,
    unemployment: 0.004,
    health: 0.032,
    total: 0.1378,
  },
  income_tax_rate: 0.1,
  max_insurable_income_eur: 2300,
  min_wage_gross_eur: 620.2,
};

const NSI = {
  as_of: "2026-12-20",
  national_price_index_yoy: {
    ref_period: "2026-Q2",
    value_pct: { total: 15.5, new: 12.3, existing: 17.6 },
  },
};

const CITY_PRICE = {
  as_of: "2026-12-20",
  cities: [
    {
      code: "varna",
      bg_name: "Варна",
      en_name: "Varna",
      eur_per_m2_median: 2100,
      snapshot_date: "3.12.2026",
    },
    {
      code: "sofiya",
      bg_name: "София",
      en_name: "Sofia",
      eur_per_m2_median: 2505,
      snapshot_date: "3.12.2026",
    },
  ],
};

// Three rates, each a different number, so reading the wrong one is visible.
const MORTGAGE = {
  as_of: "2026-12-20",
  new_business: {
    value_pct: 2.43,
    ref_period: "2026-10",
    aprc: { value_pct: 2.71, ref_period: "2026-10" },
  },
  outstanding_stock: { value_pct: 3.05, ref_period: "2026-10" },
};

// Bulgaria's price level beside a rate of its own, so a tile reading the
// wrong block quotes 6,0% rather than 63,2%.
const EU_COMPARE = {
  as_of: "2026-12-20",
  price_level: { ref_period: "2025", values: { BG: 63.2, DK: 141.6 }, eu: 100 },
  inflation: { ref_period: "2026-11", values: { BG: 6.0, DK: 2.1 }, eu: 3.7 },
};

const ALL = {
  hicpHeadline: HEADLINE,
  hicpCategories: CATEGORIES,
  payroll: PAYROLL,
  nsiHousing: NSI,
  cityPrice: CITY_PRICE,
  mortgage: MORTGAGE,
  euCompare: EU_COMPARE,
};
const TODAY = "2026-12-21";

test("each tool's figure is the plainest reading of its own field", () => {
  const f = toolFigures(ALL, TODAY);
  assert.equal(f.calc.value.bg, "6,0%");
  assert.equal(f.calc.value.en, "6.0%");
  // (187.51 / 183.76 - 1), food alone: the division's and the other group's
  // indices would give 2.0 and 11.8.
  assert.equal(f.prices.value.bg, "+2,0%");
  assert.equal(f.prices.value.en, "+2.0%");
  assert.equal(f.market.value.bg, "+15,5%");
  assert.equal(f.cities.value.bg, `2505${NBSP}€`);
  assert.equal(f.cities.value.en, "€2,505");
  assert.equal(f.cities.what.bg, "София, на м²");
  assert.equal(f.cities.what.en, "Sofia, per m²");
  assert.equal(f.credit.value.bg, "2,43%", "the tile quotes the AAR, not the APRC or the book");
  assert.equal(f.credit.value.en, "2.43%");
  assert.equal(f.europe.value.bg, "63,2%", "the tile quotes the price level, EU = 100");
  assert.equal(f.europe.value.en, "63.2%");
});

test("every figure names its publisher and the period it describes", () => {
  const f = toolFigures(ALL, TODAY);
  assert.equal(f.calc.source.bg, "Евростат, ноември 2026 г.");
  assert.equal(f.calc.source.en, "Eurostat, November 2026");
  assert.equal(f.prices.source.bg, "Евростат, ноември 2026 г.");
  assert.equal(f.market.source.bg, "НСИ, II трим. 2026 г.");
  assert.equal(f.market.source.en, "NSI, Q2 2026");
  assert.equal(f.credit.source.en, "ECB, October 2026");
  assert.equal(f.europe.source.bg, "Евростат, 2025 г.");
  assert.equal(f.europe.source.en, "Eurostat, 2025");
  assert.equal(f.cities.source.bg, "имот.bg, 3.12.2026 г.");
  assert.equal(f.salary.source.bg, "ДВ бр. 68 от 28.07.2026 г.");
  assert.equal(
    toolFigures({ hicpHeadline: { ...HEADLINE, is_flash: true } }, TODAY).calc.source.bg,
    "Евростат, ноември 2026 г. (експресна оценка)"
  );
});

test("the market tile is the figure /market/ opens on, not Eurostat's copy of it", () => {
  // Eurostat disseminate НСИ's index, so `house_market.json` carries the same
  // statistic. Here it reads otherwise, and the tile a reader taps has to
  // quote the sentence it opens on.
  const houseMarket = {
    as_of: "2026-12-20",
    price_index: { rate_ref_period: "2026-Q1", annual_rate_pct: { "2026-Q1": { total: 18.1 } } },
  };
  const payloads = { ...ALL, houseMarket };
  const tile = toolFigures(payloads, TODAY).market;
  const first = marketFirstScreen(payloads).prices;
  for (const lang of ["bg", "en"]) {
    assert.equal(tile.value[lang], percentSigned(first.value, 1, lang), lang);
    assert.ok(tile.source[lang].endsWith(periodLong(first.period, lang)), tile.source[lang]);
  }
});

test("the salary tile converts a round gross under the table in force that day", () => {
  const f = toolFigures(ALL, TODAY);
  // 1500 less 13.78% contributions, less 10% tax on the rest.
  assert.equal(NET_EXAMPLE_GROSS, 1500);
  assert.equal(f.salary.value.bg, `1163,97${NBSP}€`);
  assert.equal(f.salary.value.en, "€1,163.97");
  assert.equal(f.salary.what.en, "net from €1,500 gross");

  const next = {
    ...PAYROLL,
    next: {
      ...PAYROLL,
      effective_year: 2027,
      effective_from: "2027-01-01",
      gazette_issue: 101,
      income_tax_rate: 0.2,
    },
  };
  assert.equal(toolFigures({ payroll: next }, "2026-12-31").salary.value.en, "€1,163.97");
  const after = toolFigures({ payroll: next }, "2027-01-02").salary;
  assert.equal(after.value.en, "€1,034.64", "the 2027 set did not replace the 2026 one on its day");
  assert.match(after.source.en, /no\. 101/);
});

test("the deal tile is the receipt at a round price, by the law in force that day", () => {
  // Built here from the tables, not through `buyerPanel`: a figure fed a
  // hand-copied tariff, a rate other than the box's, the notary's draft, a
  // broker or the чл. 47а relief nobody claimed is a different sum, and a
  // literal stops matching the day `deal-law.js` changes. 2027-01-04 has the
  // relief in force, which the page leaves unticked.
  for (const day of ["", TODAY, "2027-01-04"]) {
    const law = dealLawInForce(day);
    const priceCents = DEAL_EXAMPLE_PRICE * 100;
    const { costsCents } = buyerCosts({
      priceCents,
      baseCents: priceCents,
      transferBp: Math.round(law.transfer.maxPct * 100),
      reliefPct: 0,
      notary: law.notary,
      registry: law.registry,
      vatPct: law.vatPct,
      notaryDrafts: false,
      commissionBp: 0,
      loanCents: 0,
    });
    const deal = toolFigures(null, day).deal;
    for (const lang of ["bg", "en"]) {
      assert.equal(deal.value[lang], euro(costsCents / 100, lang, 2), `${day || "build"}, ${lang}`);
      assert.ok(deal.assumes[lang].includes(`${decimalText(law.transfer.maxPct, lang)}%`), lang);
    }
  }
  // The line says the rate is Sofia's, and so does the page's own hint.
  assert.equal(TRANSFER_TAX.maxPct, TRANSFER_TAX.sofia.pct);
  assert.equal(toolFigures(null, TODAY).deal.what.en, "in costs at €150,000");
});

test("a missing payload gives no figure, and takes no other tile with it", () => {
  for (const key of Object.keys(ALL)) {
    const f = toolFigures({ ...ALL, [key]: null }, TODAY);
    const lost = Object.entries(f)
      .filter(([, fig]) => !fig)
      .map(([id]) => id);
    assert.equal(lost.length, 1, `without ${key}, ${lost.join(", ")} lost their figures`);
  }
  // The deal reads the law, not a payload.
  const kept = Object.entries(toolFigures(null, TODAY)).filter(([, fig]) => fig);
  assert.deepEqual(
    kept.map(([id]) => id),
    ["deal"]
  );
});

test("an overdue payload gives no figure, and one merely due still does", () => {
  for (const [key, payload] of Object.entries(ALL)) {
    const row = PAYLOADS.find((entry) => entry.key === key);
    const day = (offset) =>
      new Date(Date.parse("2026-12-20") + offset * 86400000).toISOString().slice(0, 10);
    // Past its cadence and short of half again: the panel says "due", and the
    // figure is still the newest anybody has published.
    const due = day(Math.floor(row.cadenceDays * 1.25));
    const overdue = day(Math.ceil(row.cadenceDays * 1.5) + 1);
    if (key !== "payroll") {
      assert.equal(
        quotable({ [key]: payload }, key, due),
        payload,
        `${key} refused while only due`
      );
    }
    assert.equal(quotable({ [key]: payload }, key, overdue), null, `${key} quoted while overdue`);
  }
  // A statute lapses on the calendar, however recently it was fetched.
  assert.equal(toolFigures({ payroll: PAYROLL }, "2027-01-01").salary, null);
});

test("with no reader's day, only a payload with no date is refused", () => {
  const old = Object.fromEntries(
    Object.entries(ALL).map(([k, p]) => [k, { ...p, as_of: "2020-01-01" }])
  );
  assert.equal(Object.values(toolFigures(old, "")).filter(Boolean).length, 8);
  const undated = Object.fromEntries(
    Object.entries(ALL).map(([k, p]) => [k, { ...p, as_of: undefined }])
  );
  const kept = Object.entries(toolFigures(undated, "")).filter(([, fig]) => fig);
  assert.deepEqual(
    kept.map(([id]) => id),
    ["deal"]
  );
});
