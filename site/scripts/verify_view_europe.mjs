#!/usr/bin/env node
/**
 * Bulgaria among the 27: the order, the members left out, the EU's mark, and
 * the figures that must be the ones the rest of the site shows.
 *
 * Fixtures for the ranking, each holding the one property a case is about;
 * the committed payloads for the reconciliation, because what has to agree is
 * the files this repository ships.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  EU_AGGREGATE,
  EU_FIGURES,
  EU_FIRST_ASKED,
  euFigureText,
  euHundred,
  euHundredWidth,
  euOthers,
  euPeriodText,
  euPlace,
  euRanking,
  euSaid,
  euSideBySide,
  euStanding,
  euStandingText,
  europeFirstScreen,
  europeView,
  halfYearDay,
  minimumWageSince,
  rankedWithAverages,
} from "../src/lib/view/europe.js";
import { payrollInForce } from "../src/lib/view/payroll.js";
import { COPY } from "../src/lib/content.js";
import { published } from "./published-payload.mjs";
const NBSP = "\u00a0";

// Five members and the EU: two printed alike at one decimal, one with no
// figure, so a rank, a tie and a missing member are each one row here.
const BLOCK = {
  ref_period: "2026-11",
  frequency: "monthly",
  dataset: "prc_hicp_minr",
  source_url: "https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table",
  api_url:
    "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?time=2026-11",
  eu: 3.7,
  eu_status: null,
  values: { BG: 6.0, LT: 6.04, RO: 6.7, DE: 2.3, FR: 0.9 },
  status: { DE: "p" },
  missing: ["MT"],
};

const PAYLOAD = {
  inflation: BLOCK,
  minimum_wage: {
    ref_period: "2026-S2",
    frequency: "half-yearly",
    eu: null,
    values: { BG: 620, RO: 825, LU: 2771 },
    values_pps: { BG: 993, RO: 1393, LU: 2002 },
    status: {},
    status_pps: { BG: "e", RO: "e", LU: "e" },
    missing: [],
    not_applicable: { AT: "no national minimum wage", SE: "no national minimum wage" },
  },
  price_level: { ref_period: "2025", eu: 100, values: { BG: 63.2, DK: 141.8 }, missing: [] },
  net_earnings: {
    ref_period: "2024",
    eu: 29953.62,
    values: { BG: 14449.94, RO: 13877.39 },
    missing: [],
  },
};

test("members are ranked highest first, on the figure as printed", () => {
  const r = euRanking(PAYLOAD, "inflation");
  assert.deepEqual(
    r.rows.map((row) => [row.geo, row.rank]),
    [
      ["RO", 1],
      ["LT", 2],
      ["BG", 2],
      ["DE", 4],
      ["FR", 5],
    ],
    "6,04 and 6,0 both print as «6,0», so they share second and the next is fourth"
  );
  assert.equal(r.bg.rank, 2);
  assert.deepEqual(r.ties, ["LT"]);
  assert.equal(r.rows[r.bgIndex].geo, "BG");
  assert.equal(r.rows.find((row) => row.geo === "DE").flag, "p");
});

test("a member with no figure is named and not counted in «of»", () => {
  const r = euRanking(PAYLOAD, "inflation");
  assert.equal(r.of, 5);
  assert.deepEqual(r.missing, ["MT"]);
  assert.ok(!r.rows.some((row) => row.geo === "MT"));
});

test("the EU is Eurostat's own figure, placed among the members and never ranked", () => {
  const r = euRanking(PAYLOAD, "inflation");
  assert.deepEqual(r.eu, { geo: EU_AGGREGATE, value: 3.7, flag: null });
  assert.ok(!r.rows.some((row) => row.geo === EU_AGGREGATE), "the EU took a member's place");
  const at = r.table.findIndex((row) => row.geo === EU_AGGREGATE);
  assert.deepEqual(
    r.table.slice(at - 1, at + 2).map((row) => row.geo),
    ["BG", EU_AGGREGATE, "DE"]
  );
  assert.equal(r.table[at].rank, null);
  assert.deepEqual(r.scale, { min: 0, max: 6.7 });
});

test("the members without a minimum wage are excused, neither missing nor ranked", () => {
  const r = euRanking(PAYLOAD, "minimum_wage");
  assert.deepEqual(r.excused, ["AT", "SE"]);
  assert.deepEqual(r.missing, []);
  assert.equal(r.of, 3);
  assert.equal(r.eu, null, "Eurostat calculate no EU minimum wage");
  assert.deepEqual(
    r.rows.map((row) => row.geo),
    ["LU", "RO", "BG"]
  );
});

test("in purchasing power the minimum wage is the PPS column, with its own flags", () => {
  const r = euRanking(PAYLOAD, "minimum_wage", "pps");
  assert.equal(r.unit, "pps");
  assert.deepEqual(
    r.rows.map((row) => [row.geo, row.value, row.flag]),
    [
      ["LU", 2002, "e"],
      ["RO", 1393, "e"],
      ["BG", 993, "e"],
    ]
  );
  // A block with no second column answers in its own unit rather than none.
  assert.equal(euRanking(PAYLOAD, "inflation", "pps").unit, "eur");
});

test("the source opens a page to read, and the query where the page shows another figure", () => {
  const urls = { source_url: "https://example.invalid/view", api_url: "https://example.invalid/q" };
  const page = (key, unit) =>
    euRanking({ [key]: { ...PAYLOAD.minimum_wage, ...urls } }, key, unit).pageUrl;
  assert.equal(page("price_level"), urls.source_url);
  assert.equal(page("inflation"), urls.api_url);
  assert.equal(page("minimum_wage"), urls.source_url);
  assert.equal(page("minimum_wage", "pps"), urls.api_url, "Eurostat's page opens on euros");
  assert.equal(euRanking(PAYLOAD, "price_level").pageUrl, null);
});

test("a block without Bulgaria gives no ranking, and the first screen no tile", () => {
  const without = { ...PAYLOAD, price_level: { ...PAYLOAD.price_level, values: { DK: 141.8 } } };
  assert.equal(euRanking(without, "price_level"), null);
  assert.equal(euRanking(PAYLOAD, "gdp_per_head"), null);
  assert.equal(euRanking(null, "inflation"), null);
  const first = europeFirstScreen(without);
  assert.ok(!first.tiles.some((tile) => tile.key === "price_level"));
  assert.equal(first.prices, null);
});

/** A ranking of `below` + `level` + `above` members round Bulgaria's figure. */
const MEMBERS = Object.keys(COPY)
  .filter((k) => /^geo[A-Z]{2}$/.test(k) && !["geoBG", "geoEU", "geoEA"].includes(k))
  .map((k) => k.slice(3));
const placed = (key, { above = 0, level = 0, below = 0, ...block }) => {
  const codes = [...MEMBERS];
  const values = { BG: 50 };
  for (const [n, value] of [
    [above, 90],
    [level, 50],
    [below, 10],
  ]) {
    for (let i = 0; i < n; i += 1) values[codes.shift()] = value + (value === 50 ? 0 : i);
  }
  return euRanking({ [key]: { ref_period: "2025", values, missing: [], ...block } }, key);
};

test("a place is said from the end it is nearer to, and out of how many", () => {
  const said = (key, at) => euStandingText(placed(key, at), "bg");
  assert.equal(said("price_level", { above: 26 }), "Най-ниските цени в ЕС");
  assert.equal(said("inflation", { below: 26 }), "Най-високата инфлация в ЕС");
  assert.equal(
    said("net_earnings", { above: 25, below: 1 }),
    "Втората най-ниска заплата на ръка в ЕС"
  );
  assert.equal(said("price_level", { above: 1, below: 25 }), "Вторите най-високи цени в ЕС");
  assert.equal(
    said("gdp_per_head", { above: 24, below: 2 }),
    "Третият най-нисък БВП на човек в ЕС"
  );
  assert.equal(
    said("unemployment", { above: 12, below: 14 }),
    "Тринайсетата най-висока безработица в ЕС"
  );
  assert.equal(
    euStandingText(placed("net_earnings", { above: 25, below: 1 }), "en"),
    "The second-lowest take-home pay in the EU"
  );
  assert.equal(
    euStandingText(placed("price_level", { above: 26 }), "en"),
    "The lowest prices in the EU"
  );
});

test("members level with Bulgaria are named, and a shared place counts from both ends", () => {
  // Two below and one level: third from the bottom, whoever shares it.
  const tied = placed("inflation", { above: 23, level: 1, below: 2 });
  assert.deepEqual(
    [euStanding(tied).end, euStanding(tied).nth],
    ["low", 3],
    "a tie moved the place from the bottom"
  );
  // Level at the very bottom, both are lowest and neither is second.
  const last = placed("gdp_per_head", { above: 25, level: 1 });
  const [name] = last.ties;
  assert.equal(
    euStandingText(last, "bg"),
    `Най-ниският БВП на човек в ЕС, наравно с ${COPY[`geo${name}`].bg}`
  );
  assert.equal(
    euStandingText(placed("inflation", { above: 1, level: 5, below: 20 }), "en"),
    "The second-highest inflation in the EU, level with 5 other countries"
  );
});

test("exactly in the middle is said as the middle, with how many either side", () => {
  const middle = placed("unemployment", { above: 13, below: 13 });
  assert.equal(euStanding(middle).end, "middle");
  assert.equal(
    euStandingText(middle, "bg"),
    "Безработица: точно по средата, с по 13 държави над и под България"
  );
  // One place off it is a place again.
  assert.equal(euStanding(placed("unemployment", { above: 14, below: 12 })).end, "low");
});

test("«в ЕС» is claimed only while every member has a figure", () => {
  // The member with none could be the one below, so the place says out of whom.
  const short = placed("unemployment", { above: 24, below: 1, missing: ["MT"] });
  assert.equal(
    euStandingText(short, "bg"),
    "Втората най-ниска безработица сред 26-те държави, за които има данни"
  );
  const paid = placed("minimum_wage", { above: 21, not_applicable: { AT: "no wage" } });
  assert.equal(
    euStandingText(paid, "bg"),
    "Най-ниската минимална заплата сред 22-те държави, които имат такава"
  );
  assert.equal(euStandingText(null, "bg"), "");
});

test("the comparison sets Bulgaria, one member and the EU on one scale per figure", () => {
  const [pay, minimum, prices, inflation] = euSideBySide(PAYLOAD, "RO");
  assert.deepEqual(
    pay.rows.map((row) => [row.geo, row.value]),
    [
      ["BG", 14449.94],
      ["RO", 13877.39],
      [EU_AGGREGATE, 29953.62],
    ]
  );
  assert.equal(pay.rows[2].bar, 100, "the longest of the three fills its bar");
  assert.equal(pay.rows[0].bar, (100 * 14449.94) / 29953.62);
  // Romania has no price level in the fixture: a row with no figure, no bar.
  assert.deepEqual([prices.rows[1].value, prices.rows[1].bar], [null, 0]);
  assert.equal(minimum.rows[2].value, null, "there is no EU minimum wage");
  assert.equal(minimum.excused, false);
  assert.equal(euSideBySide(PAYLOAD, "AT")[1].excused, true);
  assert.equal(inflation.rows[1].bar, 100);
  assert.deepEqual(euSideBySide(null, "RO"), []);
});

test("the opening pair is the price index as published and our share of the EU's pay", () => {
  const first = europeFirstScreen(PAYLOAD);
  assert.deepEqual(first.prices, {
    value: 63.2,
    period: "2025",
    apiUrl: null,
  });
  assert.equal(first.pay.value, (100 * 14449.94) / 29953.62);
  assert.equal(first.pay.period, "2024");
  assert.equal(first.samePeriod, false, "two years quoted as one");
  assert.equal(
    europeFirstScreen({ ...PAYLOAD, net_earnings: { ...PAYLOAD.net_earnings, ref_period: "2025" } })
      .samePeriod,
    true
  );
  assert.deepEqual(
    first.tiles.map((tile) => tile.key),
    ["net_earnings", "minimum_wage", "price_level", "inflation"],
    "the tiles keep the page's order"
  );
});

test("each figure is written in its own unit", () => {
  assert.equal(euFigureText("price_level", 63.2, "bg"), "63,2%");
  assert.equal(euFigureText("gdp_per_head", 70, "en"), "70%");
  assert.equal(euFigureText("inflation", 6, "bg"), "+6,0%");
  assert.equal(euFigureText("net_earnings", 14449.94, "bg"), `14${NBSP}450${NBSP}€`);
  assert.equal(euFigureText("minimum_wage", 620, "en"), "€620");
  assert.equal(euFigureText("minimum_wage", 993, "bg", "pps"), `993${NBSP}СПС`);
  assert.equal(euFigureText("minimum_wage", 1993, "en", "pps"), `1,993${NBSP}PPS`);
  // A falling price level is a figure with a minus a reader can see.
  assert.equal(euFigureText("inflation", -0.4, "en"), "−0.4%");
  assert.equal(euFigureText("unknown", 1, "bg"), "—");
  assert.equal(euFigureText("inflation", null, "bg"), "—");
});

test("a half-year is the day its minimum wage is in force", () => {
  assert.equal(halfYearDay("2026-S1"), "2026-01-01");
  assert.equal(halfYearDay("2026-S2"), "2026-07-01");
  assert.equal(halfYearDay("2026-07"), null);
  assert.equal(euPeriodText("2026-S2", "bg"), "1 юли 2026 г.");
  assert.equal(euPeriodText("2026-S1", "en"), "1 January 2026");
  // A year is said with its «г.», which `periodLong` leaves to the caller.
  assert.equal(euPeriodText("2025", "bg"), "2025\u00a0г.");
  assert.equal(euPeriodText("2025", "en"), "2025");
  assert.equal(euPeriodText("2026-11", "bg"), "ноември 2026\u00a0г.");
});

test("the newer minimum wage is said with its day, until Eurostat's ranking has it", () => {
  // The ranking is of 1 July 2026. `/salary/` moves onto the 2027 set two weeks
  // before its day, and from then this page names the same wage.
  const payroll = {
    as_of: "2026-12-22",
    min_wage_gross_eur: 620.2,
    effective_year: 2026,
    effective_from: "2026-08-01",
    next: { effective_year: 2027, effective_from: "2027-01-01", min_wage_gross_eur: 660 },
  };
  const since = { wage: 660, from: "2027-01-01" };
  assert.equal(minimumWageSince(PAYLOAD, payroll, "2026-11-20"), null, "€620.20 is Eurostat's 620");
  assert.deepEqual(minimumWageSince(PAYLOAD, payroll, ""), since, "at build");
  assert.deepEqual(minimumWageSince(PAYLOAD, payroll, "2026-12-23"), since);
  assert.deepEqual(minimumWageSince(PAYLOAD, payroll, "2027-02-20"), since);
  // A set amended in August still carries the wage of the year's first day.
  const amended = { ...payroll.next, effective_from: "2027-08-01" };
  assert.deepEqual(minimumWageSince(PAYLOAD, amended, "2027-08-05"), since);
  // Once their half-year is the law's own there is nothing to add, and a law
  // older than their reading is no news about it.
  const wage = { ...PAYLOAD.minimum_wage, ref_period: "2027-S1" };
  const caught = { minimum_wage: { ...wage, values: { ...wage.values, BG: 660 } } };
  assert.equal(minimumWageSince(caught, payroll, "2027-03-01"), null);
  assert.equal(
    minimumWageSince({ minimum_wage: { ...wage, ref_period: "2028-S1" } }, payroll, "2028-02-01"),
    null
  );
  assert.equal(minimumWageSince(PAYLOAD, null, ""), null);
});

test("no opening bar is longer than its rail, on either side of the EU's 100", () => {
  for (const here of [
    [63.2, 34.8],
    [104, 71],
    [142, 185],
  ]) {
    const longest = Math.max(100, ...here);
    for (const v of [100, ...here]) {
      const width = euHundredWidth(v, here);
      assert.ok(width <= 100, `${v} beside ${here} is ${width}% long`);
      assert.equal(width, (100 * v) / longest);
    }
  }
});

test("the page's view reads its two payloads and the reader's one switch", () => {
  const payroll = { min_wage_gross_eur: 660, effective_year: 2027 };
  const view = europeView({ euCompare: PAYLOAD, payroll }, { minimum_wage: "pps" }, "2027-01-05");
  assert.equal(view.rankings.minimum_wage.unit, "pps");
  assert.equal(view.rankings.inflation.unit, "eur");
  assert.equal(view.rankings.gdp_per_head, null);
  assert.equal(view.minimumWage.wage, 660);
  assert.deepEqual(europeView({ euCompare: null, payroll: null }).first.tiles, []);
});

// ---------------------------------------------------------------------------
// The committed files: Bulgaria here is Bulgaria everywhere else on the site
// ---------------------------------------------------------------------------

const euCompare = published("eu_compare");

test("the comparison offers every other member and opens on one with every figure", () => {
  if (!euCompare) return;
  const { members, price_level: prices } = euCompare;
  assert.equal(members.length, 27);
  for (const lang of ["bg", "en"]) {
    const others = euOthers(euCompare, lang);
    assert.deepEqual(
      [...others, "BG", ...prices.missing].sort(),
      [...members].sort(),
      "a member is neither offered nor named as late"
    );
    const names = others.map((code) => COPY[`geo${code}`][lang]);
    assert.deepEqual(
      names,
      [...names].sort((a, b) => a.localeCompare(b, lang))
    );
  }
  for (const code of EU_FIRST_ASKED) assert.ok(members.includes(code), code);
  // An example with a hole in it would teach nobody what the bars are. A month
  // it is late with is Eurostat's to fill, and the bars name it as late.
  const [code] = EU_FIRST_ASKED;
  const example = euSideBySide(euCompare, code);
  assert.equal(example.length, EU_FIGURES.length);
  for (const f of example) {
    const late = euCompare[f.key].missing.includes(code);
    assert.equal(Number.isFinite(f.rows[1].value), !late, `${f.key}: no example`);
  }
});

test("every figure the page draws has Bulgaria in it, ranked among most members", () => {
  if (!euCompare) return;
  for (const { key } of EU_FIGURES) {
    const r = euRanking(euCompare, key);
    assert.ok(r, `${key}: no ranking`);
    assert.equal(r.of + r.missing.length + r.excused.length, 27, `${key}: members unaccounted`);
    // As many as the pipeline publishes a figure without (`EU_COMPARE_MISSING_MAX`).
    assert.ok(r.missing.length <= 3, `${key}: no figure for ${r.missing}`);
  }
});

/**
 * Bulgaria's inflation and unemployment here are the ones the rest of the site
 * reads, each from a file of its own. Asked only of files read on one day:
 * Eurostat correct months they have published, so between two days each file is
 * right, they differ, and the two refreshes would hold each other back.
 */
function assertOneBulgaria({ euCompare: eu, headline, unemployment }) {
  const rate = euRanking(eu, "inflation");
  if (!headline.is_flash && headline.ref_period === rate.period && headline.as_of === eu.as_of) {
    assert.equal(rate.bg.value, headline.headline_rate_pct, `inflation in ${rate.period}`);
  }
  const jobless = euRanking(eu, "unemployment");
  const own = unemployment.series_by_period?.[jobless.period];
  if (Number.isFinite(own) && unemployment.as_of === eu.as_of) {
    assert.equal(jobless.bg.value, own, `unemployment in ${jobless.period}`);
  }
}

test("Bulgaria's inflation and unemployment are the calculator's and /how/'s, read the same day", () => {
  const files = {
    euCompare,
    headline: published("hicp_headline"),
    unemployment: published("unemployment"),
  };
  if (!Object.values(files).every(Boolean)) return;
  assertOneBulgaria(files);

  const unemployment = {
    ...PAYLOAD.inflation,
    ref_period: "2026-10",
    values: { BG: 3.4, RO: 6 },
    missing: [],
  };
  const built = (own, asOf = "2026-12-17") => ({
    euCompare: { ...PAYLOAD, as_of: "2026-12-17", unemployment },
    headline: { as_of: asOf, ref_period: "2026-11", is_flash: false, headline_rate_pct: own.rate },
    unemployment: { as_of: asOf, series_by_period: { "2026-10": own.jobless } },
  });
  assertOneBulgaria(built({ rate: 6, jobless: 3.4 }));
  assert.throws(
    () => assertOneBulgaria(built({ rate: 6.1, jobless: 3.4 })),
    /inflation in 2026-11/
  );
  assert.throws(
    () => assertOneBulgaria(built({ rate: 6, jobless: 3.3 })),
    /unemployment in 2026-10/
  );
  // October corrected between the two readings: both files are right.
  assertOneBulgaria(built({ rate: 6.1, jobless: 3.3 }, "2027-01-08"));
});

test("Bulgaria's minimum wage is the law's of the same day, in whole euro", () => {
  const payroll = published("payroll");
  const block = euCompare?.minimum_wage;
  const day = halfYearDay(block?.ref_period);
  // A day before the payroll table's own year is one it does not describe.
  if (!day || !payroll || day < `${payroll.effective_year}-01-01`) return;
  const law = payrollInForce(payroll, day).min_wage_gross_eur;
  assert.equal(block.values.BG, Math.round(law), `the law says €${law} on ${day}`);
});

test("an average sits where its own figure falls in the table, and is never ranked", () => {
  // Both averages over every member, so a table that ranked them would put
  // Bulgaria third rather than first.
  const table = rankedWithAverages({
    rows: [
      { geo: "BG", value: 180, rank: 1 },
      { geo: "RO", value: 150, rank: 2 },
      { geo: "PT", value: 120, rank: 3 },
    ],
    eu: { geo: "EU27_2020", value: 200 },
    euroArea: { geo: "EA21", value: 190 },
  });
  assert.deepEqual(
    table.rows.map((r) => [r.geo, r.rank]),
    [
      ["EU27_2020", null],
      ["EA21", null],
      ["BG", 1],
      ["RO", 2],
      ["PT", 3],
    ]
  );
  assert.equal(table.scale.min, 0, "a bar is drawn from zero");
  assert.equal(table.scale.max, 200);

  // Level with a member, an average goes under it rather than displacing it.
  const level = rankedWithAverages({
    rows: [{ geo: "BG", value: 4.7, rank: 1 }],
    eu: { geo: "EU27_2020", value: 4.7 },
  });
  assert.deepEqual(
    level.rows.map((r) => r.geo),
    ["BG", "EU27_2020"]
  );
  assert.deepEqual(rankedWithAverages(null).rows, []);
});

test("the line under a figure says what the bars beside it do not", () => {
  const plain = (text) => text?.replaceAll(NBSP, " ") ?? null;
  const told = (key, { unit = "eur", newer = null, drawn = false } = {}) =>
    plain(euSaid(euRanking(PAYLOAD, key, unit), newer, drawn).told?.bg);
  assert.equal(told("inflation"), "Средно за ЕС: +3,7%.");
  // A picture draws the EU's bar, and a figure said twice there is one too many.
  assert.equal(told("inflation", { drawn: true }), null);
  assert.equal(told("price_level"), "Най-скъпо е в Дания: 141,8%.");
  // The newer minimum wage is in euro, so it is told beside euro alone.
  const newer = { from: "2027-01-01", wage: 660 };
  assert.match(told("minimum_wage", { newer }), /1 януари 2027.*660/);
  assert.equal(told("minimum_wage", { newer, unit: "pps" }), null);
  assert.equal(told("minimum_wage"), null);
});

test("a figure is sent by its place, with Bulgaria and the EU among the ones drawn", () => {
  const card = euPlace(euRanking(PAYLOAD, "inflation"));
  // Off the page nothing else says whose place it is.
  const place = euStandingText(euRanking(PAYLOAD, "inflation"), "bg");
  assert.equal(card.name.bg.toLowerCase(), `българия: ${place.toLowerCase()}`);
  assert.equal(card.value.bg, "+6,0%");
  assert.equal(card.href, "/evropa/#inflation");
  assert.deepEqual(
    card.rows.map((r) => [r.name.en, r.own, r.average]),
    [
      ["Romania", false, false],
      ["Lithuania", false, false],
      ["Bulgaria", true, false],
      ["EU average", false, true],
      ["Germany", false, false],
      ["France", false, false],
    ]
  );
  // Eurostat calculate no EU minimum wage, so none is drawn or spoken of.
  const wage = euPlace(euRanking(PAYLOAD, "minimum_wage", "pps"));
  assert.ok(!wage.rows.some((r) => r.average));
  assert.ok(!wage.over.bg.includes("ЕС"), wage.over.bg);
});

test("the opening pair is sent as the sentence prints it, against the EU's hundred", () => {
  const first = europeFirstScreen(PAYLOAD);
  const card = euHundred(first);
  assert.equal(card.value.bg.replaceAll(NBSP, " "), "63 € и 48 €");
  assert.deepEqual(
    card.rows.map((r) => Math.round(r.width)),
    [100, 63, 48]
  );
  // Two years, and each is named: the prices are 2025's and the pay is 2024's.
  assert.match(card.when.bg, /2025.*2024/);
  assert.equal(card.ours, true, "the pay is a share we worked out");
  assert.equal(euHundred({ ...first, pay: null }), null);
});
