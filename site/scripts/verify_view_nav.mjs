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

import { ALSO, currentness, nextFrom, TABS, tabAt, toolAt, TOOLS } from "../src/lib/nav.js";
import { DEAL_EXAMPLE_PRICE, quotable, toolFigures } from "../src/lib/view/nav.js";
import { dealLawInForce } from "../src/lib/view/deal.js";
import { TRANSFER_TAX } from "../src/lib/deal-law.js";
import { COPY } from "../src/lib/content.js";
import { buyerCosts } from "../src/lib/mirror.js";
import { decimalText, euro, percentSigned, periodMonths, printedM2 } from "../src/lib/format.js";
import {
  EXAMPLE_PAY,
  maternityPanel,
  sickPanel,
  unemploymentPanel,
} from "../src/lib/view/benefits.js";
import { marketFirstScreen } from "../src/lib/view/market.js";
import { squaresPage } from "../src/lib/view/squares.js";
import { PAYLOADS } from "../src/lib/payloads.js";
import { published } from "./published-payload.mjs";

const NBSP = "\u00a0";

// The all-items index beside a rate that differs from its change since the
// euro, so a prices tile reading the rate is a different string.
const HEADLINE = {
  as_of: "2026-12-20",
  headline_rate_pct: 6.0,
  ref_period: "2026-11",
  is_flash: false,
  index_by_year: { 2005: 73.2, 2024: 138.99, 2025: 143.83 },
  latest_index: { time: "2026-11", value: 152.25 },
};

const PAYROLL = {
  as_of: "2026-12-20",
  gazette_issue: 68,
  gazette_date: "2026-07-28",
  effective_year: 2026,
  effective_from: "2026-08-01",
  min_wage_gross_source: { gazette_issue: 98, gazette_date: "2025-11-18" },
  employee_contrib_rates: {
    pension: 0.0658,
    pension2: 0.022,
    sickness_maternity: 0.014,
    unemployment: 0.004,
    health: 0.032,
    total: 0.1378,
  },
  employer_contrib_rates: {
    pension: 0.0822,
    pension2: 0.028,
    sickness_maternity: 0.021,
    unemployment: 0.006,
    health: 0.048,
    total: 0.1852,
  },
  work_accident: { min: 0.004, max: 0.011 },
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

// The rules as published: a sick note is averaged over eighteen months of them.
// A law with another behind it from 1 January, whichever of the two the
// published file is on when this runs.
const { next: LATER, ...LAW } = published("payroll_benefits");
const BENEFITS = {
  ...LAW,
  as_of: "2026-12-20",
  next: { ...(LATER ?? LAW), effective_from: "2027-01-01" },
};

// One child's relief beside two's, and a year whose return closes later.
const TAX_RULES = {
  as_of: "2026-12-20",
  effective_to: "2027-12-31",
  child_relief: {
    income_tax_rate: 0.1,
    years: [
      {
        income_year: 2026,
        children_eur: [3067.75, 6135.5, 9203.25],
        disability_eur: 6135.5,
        month_children_eur: [255.65, 511.29, 766.94],
        month_disability_eur: 511.29,
        return_until: "2027-04-30",
        source: { gazette_issue: 69, gazette_date: "2026-07-31" },
      },
      {
        income_year: 2027,
        children_eur: [5000, 10000, 15000],
        disability_eur: 12000,
        month_children_eur: [416.66, 833.33, 1250],
        month_disability_eur: 1000,
        return_until: "2028-04-30",
        source: { gazette_issue: 110, gazette_date: "2026-12-08" },
      },
    ],
  },
};

const SECTOR_SALARY = {
  as_of: "2026-12-20",
  ref_period: "2026-Q3",
  is_preliminary: true,
  sectors: [
    { en_name: "Construction", value_eur: 999, series_by_period: { "2026-Q3": 999 } },
    { en_name: "Total", value_eur: 1438, series_by_period: { "2025-Q3": 1303, "2026-Q3": 1438 } },
  ],
};
const ALL = {
  hicpHeadline: HEADLINE,
  payroll: PAYROLL,
  benefits: BENEFITS,
  taxRules: TAX_RULES,
  nsiHousing: NSI,
  cityPrice: CITY_PRICE,
  mortgage: MORTGAGE,
  euCompare: EU_COMPARE,
  sectorSalary: SECTOR_SALARY,
};
const TODAY = "2026-12-21";

test("an address marks one answer and the word it is under", () => {
  const marks = (page, hash, wide) => [
    tabAt(page, hash)?.id ?? null,
    toolAt(page, hash, wide)?.id ?? null,
  ];
  assert.deepEqual(marks("/", ""), ["prices", "calc"]);
  // A reader who taps under one word stays under it.
  assert.deepEqual(marks("/", "#q-rent-h"), ["homes", "rent"]);
  assert.deepEqual(marks("/salary/", "#telk"), ["family", "telk"]);
  // An anchor of the page's own is the page's own answer.
  assert.deepEqual(marks("/", "#main"), ["prices", "calc"]);
  assert.deepEqual(marks("/credit/", "#owed"), ["loans", "credit"]);
  // `/vsichko/` names it under «Заплата», where the reader came from.
  assert.deepEqual(marks("/", "#q-place-h"), ["salary", "averages"]);
  // A deposit and a card are asked about by their rates and not by a payment.
  assert.deepEqual(marks("/credit/", "#deposits"), ["loans", "rates"]);
  assert.deepEqual(marks("/credit/", "#other"), ["loans", "rates"]);
  assert.deepEqual(marks("/market/varna/", ""), ["homes", "market"]);
  // A phone's row has no word for a wide entry, so its page's own is marked.
  assert.deepEqual(marks("/salary/", "#min-wage", true), ["salary", "minwage"]);
  assert.deepEqual(marks("/salary/", "#min-wage", false), ["salary", "salary"]);
  for (const page of [null, "/legal/", "/support/", "/posetiteli/", "/vsichko/"]) {
    assert.equal(tabAt(page), null, `${page} is under a word of the menu`);
  }
  // The page a link goes to, and the section it is in, are two things to a
  // screen reader.
  const homes = TABS.find((tab) => tab.id === "homes");
  assert.equal(currentness(homes, "/market/"), "page");
  assert.equal(currentness(homes, "/sdelka/"), "true");
  assert.equal(currentness(homes, "/credit/"), null);
});

test("every entry is one address, and every page leads to two others", () => {
  const hrefs = [...TOOLS, ...Object.values(ALSO).flat()].map(({ href }) => href);
  assert.deepEqual([...new Set(hrefs)], hrefs, "an address is offered under two names");
  for (const tool of TOOLS.filter(({ href }) => !href.includes("#") && href !== "/")) {
    const next = nextFrom(tool.id);
    assert.equal(new Set(next).size, 2, `${tool.href} asks ${next.length} next questions`);
    for (const each of next) assert.notEqual(each?.href ?? tool.href, tool.href, tool.id);
  }
  // Somebody reading about pay by region is asked something else than somebody
  // typing their own, on the one page.
  assert.notDeepEqual(nextFrom("salary", "#averages"), nextFrom("salary"));
});

test("the line held for a figure is held for the entries that have one", () => {
  // `nav.js` names each entry's figure, so that a page does not download the
  // figures to draw a closed menu: a name in one and not the other leaves a gap
  // or a jump. The cities' price is on no entry, and stands beside their names.
  const named = TOOLS.flatMap((tool) => tool.figure ?? []);
  assert.deepEqual([...named, "cities"].sort(), Object.keys(toolFigures(null)).sort());
});

test("each tool's figure is the plainest reading of its own field", () => {
  const f = toolFigures(ALL, TODAY);
  assert.equal(f.inflation.value.bg, "+6,0%");
  assert.equal(f.inflation.value.en, "+6.0%");
  assert.equal(f.prices.value.bg, `106,00${NBSP}€`);
  assert.equal(f.prices.value.en, "€106.00");
  // 100 × 152.25 / 73.2, from the December twenty years before the newest.
  assert.equal(f.oldmoney.value.bg, `208${NBSP}€`);
  assert.equal(f.oldmoney.what.bg, `днес са колкото 100${NBSP}€ в края на 2005${NBSP}г.`);
  assert.equal(f.oldmoney.what.en, "today buys what €100 did at the end of 2005");
  assert.equal(f.market.value.bg, "+15,5%");
  assert.equal(f.cities.value.bg, `2505${NBSP}€`);
  assert.equal(f.cities.value.en, "€2,505");
  assert.equal(f.cities.what.bg, "за квадратен метър в София, по обявите");
  assert.equal(f.cities.what.en, "a square metre in Sofia, asking price");
  assert.equal(f.credit.value.bg, "2,43%", "the tile quotes the AAR, not the APRC or the book");
  assert.equal(f.credit.value.en, "2.43%");
  assert.equal(f.europe.value.bg, "63,2%", "the tile quotes the price level, EU = 100");
  assert.equal(f.europe.value.en, "63.2%");
});

test("the Europe tile sets pay beside prices only for one year, and says whose sum it is", () => {
  const NET = { ref_period: "2025", eu: 29953.62, values: { BG: 14449.94 } };
  const tile = (net) =>
    toolFigures({ euCompare: { ...EU_COMPARE, net_earnings: net } }, TODAY).europe;
  const both = tile(NET);
  assert.equal(both.what.bg, "са цените спрямо ЕС, а заплатите на ръка 48,2%");
  assert.equal(both.what.en, "of the EU's prices, and 48.2% of its take-home pay");
  assert.equal(both.source.bg, `Евростат, 2025${NBSP}г., делът на заплатите е наша сметка`);
  assert.equal(both.source.en, "Eurostat, 2025, the pay share is our own calculation");
  for (const net of [{ ...NET, ref_period: "2024" }, null]) {
    const alone = tile(net);
    assert.equal(alone.what, COPY.navFigEurope);
    assert.equal(alone.source.en, "Eurostat, 2025");
  }
});

test("the squares tile is a figure /kvadrati/ opens on", () => {
  const PAGE = { cityPrice: published("city_price"), regionSalary: published("region_salary") };
  const tile = toolFigures(PAGE, "").squares;
  const sofia = squaresPage(PAGE, null, "sofiya").mine.row;
  assert.equal(tile.value.bg, `${printedM2(sofia.value)}${NBSP}кв.${NBSP}м`);
  assert.equal(tile.value.en, `${printedM2(sofia.value)}${NBSP}m²`);
  assert.equal(tile.what.bg.replaceAll(NBSP, " "), "в София за 100 000 €, по цените в обявите");
  assert.equal(tile.source.bg, toolFigures(PAGE, "").cities.source.bg);
});

test("every figure names its publisher and the period it describes", () => {
  const f = toolFigures(ALL, TODAY);
  assert.equal(f.inflation.source.bg, "Евростат, ноември 2026\u00a0г.");
  assert.equal(f.inflation.source.en, "Eurostat, November 2026");
  assert.equal(f.prices.source.bg, "Евростат, ноември 2026\u00a0г.");
  assert.equal(f.market.source.bg, "НСИ, април–юни 2026\u00a0г. (предварителни данни)");
  assert.equal(f.market.source.en, "NSI, April–June 2026 (preliminary)");
  assert.equal(f.credit.source.en, "ECB, October 2026");
  assert.equal(f.europe.source.bg, "Евростат, 2025\u00a0г.");
  assert.equal(f.europe.source.en, "Eurostat, 2025");
  assert.equal(f.cities.source.bg, "имот.bg, 3.12.2026\u00a0г.");
  assert.equal(f.salary.source.bg, "ДВ бр.\u00a098 от 18.11.2025\u00a0г.");
  assert.equal(f.benefits.source.bg, "КСО, чл. 40 и 41");
  assert.equal(f.taxback.source.bg, "ДВ бр.\u00a0110 от 8.12.2026\u00a0г.");
  const flash = toolFigures({ hicpHeadline: { ...HEADLINE, is_flash: true } }, TODAY);
  assert.equal(flash.inflation.source.bg, "Евростат, ноември 2026\u00a0г. (първа оценка)");
  assert.equal(flash.prices, null, "/ceni/ has no first estimate, and its tile quotes one");
});

test("the market tile is the figure /market/ opens on, not Eurostat's copy of it", () => {
  // Eurostat disseminate НСИ's index, so `house_market.json` carries the same
  // statistic. Here it reads otherwise, and the tile a reader taps has to
  // quote the sentence it opens on.
  const houseMarket = {
    as_of: "2026-12-20",
    price_index: { rate_ref_period: "2026-Q1", annual_rate_pct: { "2026-Q1": { total: 18.1 } } },
  };
  const closed = structuredClone(houseMarket);
  Object.assign(closed.price_index, { rate_ref_period: "2026-Q2", status_by_period: {} });
  for (const [market, open] of [
    [houseMarket, true],
    // Eurostat's copy of the quarter carries no letter: НСИ have closed it.
    [closed, false],
  ]) {
    const page = { ...ALL, houseMarket: market };
    const tile = toolFigures(page, TODAY).market;
    const first = marketFirstScreen(page).prices;
    assert.equal(first.preliminary, open);
    for (const lang of ["bg", "en"]) {
      assert.equal(tile.value[lang], percentSigned(first.value, 1, lang), lang);
      const when = periodMonths(first.period, lang) + (open ? COPY.srcPrelim[lang] : "");
      assert.ok(tile.source[lang].endsWith(when), tile.source[lang]);
    }
  }
});

test("the salary tile is the minimum wage's net under the rules shown that day", () => {
  const f = toolFigures(ALL, TODAY);
  // 620.20 less 13.78% contributions, less 10% tax on the rest.
  assert.equal(f.salary.value.bg, `481,27${NBSP}€`);
  assert.equal(f.salary.value.en, "€481.27");
  assert.equal(f.salary.what.en, "take-home on a minimum wage of €620.20 gross");
  // The decree that sets it, and not the issue the year's ceiling is in.
  assert.match(f.salary.source.en, /no\. 98/);

  const next = {
    ...PAYROLL,
    next: {
      ...PAYROLL,
      effective_year: 2027,
      effective_from: "2027-01-01",
      gazette_issue: 101,
      min_wage_gross_source: { gazette_issue: 100, gazette_date: "2026-11-03" },
      income_tax_rate: 0.2,
    },
  };
  const on = (day) => toolFigures({ payroll: next }, day).salary;
  assert.equal(on("2026-12-17").value.en, "€481.27");
  const ahead = on("2026-12-31");
  assert.equal(ahead.value.en, "€427.79");
  assert.match(ahead.what.en, /from 1\sJanuary 2027/, "a wage nobody is paid yet, with no day");
  assert.match(ahead.what.bg, /от 1\sянуари 2027\sг\./);
  const after = on("2027-01-02");
  assert.equal(after.value.en, "€427.79", "the 2027 set did not replace the 2026 one on its day");
  assert.equal(after.what.en, f.salary.what.en);
  assert.match(after.source.en, /no\. 100/);
});

test("the benefits tile is the sick note its page opens on, with its day while it is ahead", () => {
  const data = { benefits: BENEFITS, payroll: { ...published("payroll"), as_of: "2026-12-20" } };
  const on = (day) => toolFigures(data, day).benefits;
  const note = (today) => sickPanel({ ...data, today, pay: EXAMPLE_PAY, daysOff: 5 });
  for (const day of ["2026-12-01", "2026-12-31", "2027-01-02"]) {
    assert.equal(on(day).value.en, euro(note(day).total, "en", 2), day);
  }
  const [now, ahead, after] = ["2026-12-01", "2026-12-31", "2027-01-02"].map((day) => on(day));
  assert.match(ahead.what.bg, /от 1\sянуари 2027\sг\./, "a law that has not started, with no day");
  assert.equal(after.what.en, now.what.en, "a day that has come is still said");
  assert.equal(now.what.en, "for 5 working days off sick on €1,000 take-home pay");

  // The page's other two cases, at the same pay and dated the same way.
  const asked = { ...data, today: "2026-12-31", pay: EXAMPLE_PAY };
  const { maternity, jobless } = toolFigures(data, "2026-12-31");
  assert.equal(maternity.value.en, `about ${euro(maternityPanel(asked).benefit, "en")}`);
  const out = unemploymentPanel({ ...asked, ownWill: false, repeat: false, band: null });
  assert.equal(jobless.value.en, `about ${euro(out.benefit, "en")}`);
  for (const tile of [maternity, jobless]) assert.match(tile.what.bg, /от 1\sянуари 2027\sг\./);
});

test("the average-pay tile is НСИ's own cell, dated and marked as they mark it", () => {
  const { value, source } = toolFigures(ALL, TODAY).averages;
  assert.equal(value.bg, `1438${NBSP}€`);
  assert.equal(source.en, "NSI, July–September 2026 (preliminary)");
});

test("the children's tile is one child's tax for the year its page answers with", () => {
  const on = (day) => toolFigures({ taxRules: TAX_RULES }, day).taxback;
  // A tenth of 3 067,75, and of 5 000 once 2027 is days away.
  assert.equal(on("2026-12-17").value.en, "€306.78");
  assert.match(on("2026-12-17").what.bg, /за доходите от 2026\sг\./);
  for (const day of ["2026-12-23", "2027-01-15", "2027-04-30", "2027-12-31"]) {
    assert.equal(on(day).value.bg, `500${NBSP}€`, day);
    assert.match(on(day).what.en, /on 2027 income/, day);
  }
  assert.equal(on("2027-05-01").source.en, "State Gazette no. 110, 8 Dec 2026");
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
  assert.equal(toolFigures(null, TODAY).deal.what.en, "on top for the buyer of a €150,000 home");
});

test("a missing payload gives no figure, and takes no other tile with it", () => {
  // The all-items index is three tiles', so losing it costs all three; every
  // other payload is one tile's.
  const quotedBy = {
    hicpHeadline: ["inflation", "prices", "oldmoney"],
    payroll: ["salary", "benefits", "maternity", "jobless"],
    benefits: ["benefits", "maternity", "jobless"],
    taxRules: ["taxback"],
    nsiHousing: ["market"],
    cityPrice: ["cities", "squares"],
    mortgage: ["credit"],
    euCompare: ["europe"],
    sectorSalary: ["averages"],
  };
  assert.deepEqual(Object.keys(quotedBy).sort(), Object.keys(ALL).sort());
  for (const key of Object.keys(ALL)) {
    const f = toolFigures({ ...ALL, [key]: null }, TODAY);
    const lost = Object.entries(f)
      .filter(([, fig]) => !fig)
      .map(([id]) => id);
    assert.deepEqual(lost, quotedBy[key], `without ${key}, ${lost.join(", ")} lost their figures`);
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
    // A law's own last day is the sooner of the two, and is held below.
    if (!row.lapsesAfter) {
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
  // The sick note's own day stays: no table of working days reaches back to 2020.
  const old = Object.fromEntries(
    Object.entries(ALL).map(([k, p]) => [k, { ...p, as_of: "2020-01-01" }])
  );
  old.benefits = BENEFITS;
  assert.equal(Object.values(toolFigures(old, "")).filter(Boolean).length, 15);
  const undated = Object.fromEntries(
    Object.entries(ALL).map(([k, p]) => [k, { ...p, as_of: undefined }])
  );
  const kept = Object.entries(toolFigures(undated, "")).filter(([, fig]) => fig);
  assert.deepEqual(
    kept.map(([id]) => id),
    ["deal"]
  );
});
