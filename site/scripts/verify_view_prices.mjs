#!/usr/bin/env node
/**
 * The price list on `/ceni/`, every item Bulgaria's HICP basket weights.
 *
 * Four wrong pages live here, and each of them reads as plausible. A series
 * that starts in 2024 shown with a change "since 2020" is a hole filled with a
 * number. A parent and its only child printed as two rows with the same
 * figures read as two facts. A ranking led by an item a tenth of a permille of
 * the basket makes the noisiest number the headline. And a search that misses
 * «hlyab» is a page that has no bread on it for most of the people typing.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  EVERYDAY,
  EVERYDAY_ITEMS,
  LIST_FIRST,
  listCut,
  longList,
  ofHundred,
  EVERYDAY_WORDS,
  MOVER_MIN_WEIGHT_PCT,
  SECTIONS,
  WINDOWS,
  barLength,
  barScale,
  basketSplits,
  crossesSeasons,
  dottedCode,
  eurostatCode,
  groupQuery,
  headlineMovers,
  inGroup,
  moneyAfter,
  priceGroups,
  priceList,
  priceOf,
  priceRows,
  priceSheet,
  priceStory,
  priceWindows,
  queryTerms,
  rowMatches,
  rowParts,
  rowUrl,
  servedParts,
  skeleton,
  sortedRows,
  startGroup,
  startSort,
  yearOfChange,
} from "../src/lib/view/prices.js";
import { PRICE_GROUP_NAMES } from "../src/lib/content.js";
import { PRICE_NAMES } from "../src/lib/price-names.js";
import { EURO_BASE_YEAR, euroWindow } from "../src/lib/view/basket.js";
import { rateFor } from "../src/lib/mirror.js";
import { signed } from "../src/lib/format.js";
import { published } from "./published-payload.mjs";
import { near } from "./near.mjs";

const ITEMS = published("hicp_items");

/**
 * What each code weighed in the item cube as Eurostat served it on the day it
 * was recorded, in per cent. Our names, search words and everyday items are
 * held to this and not to the published basket: codes leave that in January,
 * and a list naming one is still right, where a code nobody weighed is a typo.
 */
const RECORDED = (() => {
  const cube = JSON.parse(
    readFileSync(
      new URL("../../pipeline/tests/fixtures/eurostat_hicp_items_iw_bg.json", import.meta.url),
      "utf8"
    )
  );
  // One country and one year, so a code's place in its dimension is its value's.
  const at = Object.entries(cube.dimension.coicop18.category.index);
  assert.equal(
    at.length,
    cube.size.reduce((a, b) => a * b, 1),
    "the recording has two readings"
  );
  return new Map(at.map(([code, i]) => [code, cube.value[i] / 10]).filter(([, w]) => w > 0));
})();

/** Codes of ours that are neither in the recording nor in the basket. */
const unknownCodes = (codes) => {
  const known = new Set([...RECORDED.keys(), ...(ITEMS?.items ?? []).map((it) => it.cp_code)]);
  return codes.filter((code) => !known.has(code));
};

/** A synthetic payload: one division, a folded pair, a late starter. */
function payload(items) {
  const row = (code, extra = {}) => ({
    cp_code: code,
    bg_name: `bg ${code}`,
    en_name: `en ${code}`,
    eurostat_label: `en ${code}`,
    weight_pct: 1,
    annual_rate_pct: 2,
    index_by_year: { 2020: 100, 2025: 120 },
    latest_index: { time: "2026-11", value: 126 },
    api_url: `https://x/?coicop18=${code}&unit=RCH_A`,
    api_url_index: `https://x/?coicop18=${code}&unit=I15`,
    ...extra,
  });
  return {
    ref_period: "2026-11",
    index_base_year: 2015,
    total: row("CP00", { weight_pct: 100 }),
    aggregates: [],
    items: items.map(([code, parent, extra]) => ({
      ...row(code, extra),
      parent_cp_code: parent,
      level: code.length - 3,
    })),
  };
}

// ---------------------------------------------------------------------------
// Windows
// ---------------------------------------------------------------------------

test("since the euro is the calculator's window, read at the same two months", () => {
  // The list and the calculator print «от еврото насам» over the same months,
  // or a reader comparing a division here with the basket there is comparing
  // two windows under one name.
  if (!ITEMS) return;
  const cats = published("hicp_categories")?.categories;
  const windows = priceWindows(ITEMS);
  const euro = { from: `${EURO_BASE_YEAR}-12`, to: ITEMS.ref_period };
  if (windows.y1.from === euro.from) assert.equal(windows.euro, null);
  else assert.deepEqual(windows.euro, euro);
  if (cats) assert.deepEqual(euroWindow(cats), euro);
  assert.ok(windows.long.year < EURO_BASE_YEAR, `long window starts at ${windows.long.year}`);
});

test("a year to the day after the euro came, two windows are one and it is listed once", () => {
  const at = (ref_period) => {
    const [first, ...rest] = [ITEMS.total, ...ITEMS.items].map((row) => ({
      ...row,
      latest_index: { ...row.latest_index, time: ref_period },
    }));
    return priceWindows({ ...ITEMS, ref_period, total: first, items: rest, aggregates: [] });
  };
  if (!ITEMS) return;
  assert.deepEqual([at("2026-12").euro, at("2026-12").y1.from], [null, "2025-12"]);
  assert.deepEqual(at("2026-11").euro, { from: "2025-12", to: "2026-11" });
  assert.deepEqual(at("2027-01").euro, { from: "2025-12", to: "2027-01" });
});

test("each change is the row's own index, or Eurostat's own rate, and nothing else", () => {
  if (!ITEMS) return;
  const rows = priceRows(ITEMS);
  const { euro, long } = priceWindows(ITEMS);
  const byCode = new Map(ITEMS.items.map((it) => [it.cp_code, it]));
  for (const row of rows) {
    const it = byCode.get(row.code);
    if (euro) assert.ok(near(row.change.euro, rateFor(it, EURO_BASE_YEAR)), `${row.code} euro`);
    assert.equal(row.change.y1, it.annual_rate_pct ?? null, `${row.code} twelve months`);
    if (it.index_by_year[String(long.year)]) {
      assert.ok(near(row.change.long, rateFor(it, long.year)), `${row.code} since ${long.year}`);
    }
  }
});

test("a series that starts late has no change before it starts, and says when it starts", () => {
  const p = payload([
    ["CP01", "CP00"],
    ["CP011", "CP01", { index_by_year: { 2024: 90, 2025: 95 }, weight_pct: 0.5 }],
    ["CP012", "CP01", { index_by_year: { 2025: 100 }, annual_rate_pct: null, weight_pct: 0.5 }],
  ]);
  const rows = priceRows(p);
  const late = rows.find((r) => r.code === "CP011");
  assert.equal(late.change.long, null);
  assert.equal(late.firstDecember, "2024-12");
  const young = rows.find((r) => r.code === "CP012");
  assert.equal(young.change.y1, null);
  assert.equal(young.url.y1, null, "a row with no rate links to no rate extract");
  assert.ok(near(young.change.euro, 26));

  if (!ITEMS) return;
  const live = priceRows(ITEMS).filter((r) => r.change.long === null);
  for (const r of live)
    assert.ok(r.firstDecember > "2020-12", `${r.code} starts ${r.firstDecember}`);
});

// ---------------------------------------------------------------------------
// One bucket, one row
// ---------------------------------------------------------------------------

test("a parent whose only child publishes the same readings is one row with both codes", () => {
  const p = payload([
    ["CP01", "CP00"],
    ["CP012", "CP01"],
    ["CP0122", "CP012"],
    ["CP01220", "CP0122"],
  ]);
  const rows = priceRows(p);
  assert.deepEqual(
    rows.map((r) => r.code),
    ["CP01220"],
    "four codes with one reading each are one row"
  );
  assert.deepEqual(rows[0].ids, ["cp01", "cp012", "cp0122", "cp01220"]);

  const apart = payload([
    ["CP09", "CP00"],
    ["CP095", "CP09", { latest_index: { time: "2026-11", value: 122.26 } }],
  ]);
  assert.deepEqual(
    priceRows(apart).map((r) => r.code),
    ["CP09", "CP095"],
    "a child whose history differs is a second series"
  );
});

test("every published code lands on exactly one row", () => {
  if (!ITEMS) return;
  const rows = priceRows(ITEMS);
  const codes = rows.flatMap((r) => r.codes).sort();
  assert.deepEqual(codes, ITEMS.items.map((it) => it.cp_code).sort());
  // And a row that carries several speaks for each: no reading of a folded
  // code may differ from the one on screen.
  const byCode = new Map(ITEMS.items.map((it) => [it.cp_code, it]));
  const readings = (it) => ({
    weight: it.weight_pct,
    rate: it.annual_rate_pct ?? null,
    latest: it.latest_index,
    decembers: it.index_by_year,
  });
  for (const r of rows) {
    for (const code of r.codes) {
      assert.deepEqual(readings(byCode.get(code)), readings(byCode.get(r.code)), `${code}`);
    }
  }
});

test("a name the list holds twice says which group each sits in, and no two rows read alike", () => {
  // The regulation names 03.2 and 03.2.1 both «Обувки»; the page shows no
  // code, so without the group the two rows are one name with two figures.
  const p = payload([
    ["CP03", "CP00", { bg_name: "Облекло и обувки" }],
    ["CP032", "CP03", { bg_name: "Обувки", latest_index: { time: "2026-11", value: 125 } }],
    ["CP0321", "CP032", { bg_name: "Обувки" }],
  ]);
  const rows = new Map(priceRows(p).map((r) => [r.code, r]));
  assert.equal(rows.get("CP032").within.bg, "Облекло и обувки");
  assert.equal(rows.get("CP0321").within.bg, "Обувки");
  assert.equal(rows.get("CP03").within.bg, null, "a name said once carries no group");
  assert.equal(rows.get("CP0321").within.en, null, "the English names differ");

  if (!ITEMS) return;
  // By the names on screen too: shortening two of them can make them one.
  for (const names of [{}, PRICE_NAMES]) {
    for (const l of ["bg", "en"]) {
      const reads = priceRows(ITEMS, names).map((r) => `${r.name[l]} | ${r.within[l]}`);
      const twice = reads.filter((x, i) => reads.indexOf(x) !== i);
      assert.deepEqual(twice, [], `${l}: two rows read the same`);
    }
  }
});

test("a name of ours stands on a code Eurostat weigh, in both languages, beside the official one", () => {
  assert.deepEqual(unknownCodes(Object.keys(PRICE_NAMES)), [], "a name for no row");
  // What a reader can see is what they can search for.
  const bill = payload([
    ["CP04411", "CP00", { bg_name: "Водоснабдяване чрез мрежови системи" }],
    ["CP04420", "CP00", { bg_name: "Събиране на битови отпадъци" }],
  ]);
  const water = priceRows(bill, PRICE_NAMES).filter((r) =>
    rowMatches(r, queryTerms("водопровода"))
  );
  assert.deepEqual(
    water.map((r) => r.code),
    ["CP04411"]
  );
  if (!ITEMS) return;
  const published = new Map(
    [ITEMS.total, ...ITEMS.aggregates, ...ITEMS.items].map((it) => [it.cp_code, it])
  );
  for (const [code, name] of Object.entries(PRICE_NAMES)) {
    const it = published.get(code);
    assert.ok(name.bg?.trim() && name.en?.trim(), `${code} is named in one language`);
    if (!it) continue;
    assert.ok(
      name.bg !== it.bg_name || name.en !== it.en_name,
      `${code} is the official name, copied here to go stale`
    );
  }
  const { rows, splits } = priceList({ hicpItems: ITEMS }, PRICE_NAMES);
  const drawn = [...rows, ...splits.pairs.flatMap((p) => [p.left, p.right])];
  for (const r of drawn) {
    const it = published.get(r.code);
    assert.deepEqual(r.official, { bg: it.bg_name, en: it.en_name }, r.code);
    assert.deepEqual(r.name, PRICE_NAMES[r.code] ?? r.official, r.code);
    // Says the published Bulgarian is a translation, whatever we call the row.
    assert.equal(r.ours, Boolean(it.names_ours), r.code);
  }
});

// ---------------------------------------------------------------------------
// The ranked list
// ---------------------------------------------------------------------------

test("only the finest items above the weight line lead a ranking", () => {
  if (!ITEMS) return;
  const rows = priceRows(ITEMS);
  const parents = new Set(rows.map((r) => r.parent));
  for (const r of rows) {
    if (r.section === "movers")
      assert.ok(r.weight >= MOVER_MIN_WEIGHT_PCT, `${r.code} ${r.weight}`);
    if (r.section === "small") assert.ok(r.weight < MOVER_MIN_WEIGHT_PCT, `${r.code} ${r.weight}`);
    if (r.section === "groups") assert.ok(parents.has(r.code), `${r.code} sums nothing`);
  }
});

test("a parent its children only partly cover ranks beside them", () => {
  // Vegetable oils are mostly not olive oil, and the rest is published nowhere
  // else: as a group the row would be left out of the ranking.
  const rows = priceRows(
    payload([
      ["CP0115", "CP00", { weight_pct: 0.551 }],
      ["CP01151", "CP0115", { weight_pct: 0.351 }],
      ["CP011513", "CP01151", { weight_pct: 0.11 }],
      ["CP01152", "CP0115", { weight_pct: 0.2 }],
    ])
  );
  assert.deepEqual(Object.fromEntries(rows.map((r) => [r.code, r.section])), {
    CP0115: "groups",
    CP01151: "movers",
    CP011513: "movers",
    CP01152: "movers",
  });
});

test("a ranking keeps the three parts apart and puts a missing figure last", () => {
  if (!ITEMS) return;
  const rows = priceRows(ITEMS);
  for (const kind of ["euro", "y1", "long"]) {
    for (const sort of ["rise", "fall", "weight"]) {
      const out = sortedRows(rows, sort, kind);
      assert.equal(out.length, rows.length);
      const parts = out.map((r) => SECTIONS.indexOf(r.section));
      assert.deepEqual(
        parts,
        [...parts].sort((a, b) => a - b),
        `${sort}/${kind} mixes the parts`
      );
      for (const section of SECTIONS) {
        const own = out.filter((r) => r.section === section);
        const value = (r) => (sort === "weight" ? r.weight : r.change[kind]);
        const known = own.filter((r) => Number.isFinite(value(r)));
        assert.deepEqual(own.slice(0, known.length), known, `${sort}/${kind}: a gap ranks first`);
        for (let i = 1; i < known.length; i++) {
          const [a, b] = [value(known[i - 1]), value(known[i])];
          assert.ok(sort === "fall" ? a <= b : a >= b, `${sort}/${kind}: ${known[i].code}`);
        }
      }
    }
  }
  assert.deepEqual(
    sortedRows(rows, "tree", "euro").map((r) => r.code),
    rows.map((r) => r.code)
  );
});

test("the headline names the biggest rise and fall among the movers, or nothing", () => {
  if (!ITEMS) return;
  const rows = priceRows(ITEMS);
  const movers = rows.filter((r) => r.section === "movers" && Number.isFinite(r.change.y1));
  const ends = headlineMovers(rows, "y1");
  const moved = movers.map((r) => r.change.y1);
  // A month everything rose in has no faller to name.
  for (const [end, most, kept] of [
    ["riser", Math.max(...moved), (v) => v > 0],
    ["faller", Math.min(...moved), (v) => v < 0],
  ]) {
    assert.equal(ends[end]?.change.y1 ?? null, kept(most) ? most : null, end);
    if (ends[end]) assert.equal(ends[end].section, "movers", end);
  }

  const one = (value) =>
    priceRows(payload([["CP01", "CP00", { latest_index: { time: "2026-11", value } }]]));
  assert.equal(headlineMovers(one(126), "euro").faller, null, "a rise is not a fall");
  assert.equal(headlineMovers(one(114), "euro").riser, null, "a fall is not a rise");
  assert.equal(headlineMovers(one(114), "euro").faller.code, "CP01");
});

test("a window says the season is in it exactly where its two months differ", () => {
  assert.equal(crossesSeasons({ from: "2025-12", to: "2026-11" }), true);
  assert.equal(crossesSeasons({ from: "2025-12", to: "2026-12" }), false);
  assert.equal(crossesSeasons({ from: "2025-11", to: "2026-11" }), false);
  assert.equal(crossesSeasons(null), false);
});

test("a long change that came in one year names it, and one that built up does not", () => {
  const year = (index_by_year, value) => {
    const { rows, windows } = priceList({
      hicpItems: payload([
        ["CP01", "CP00", { index_by_year, latest_index: { time: "2026-11", value } }],
      ]),
    });
    return yearOfChange(rows[0], windows);
  };
  assert.equal(
    year({ 2020: 100, 2021: 100, 2022: 101, 2023: 101, 2024: 101, 2025: 17 }, 17),
    "2025"
  );
  assert.equal(
    year({ 2020: 100, 2021: 100, 2022: 130, 2023: 130, 2024: 131, 2025: 131 }, 131),
    "2022"
  );
  assert.equal(
    year({ 2020: 100, 2021: 100, 2022: 100, 2023: 100, 2024: 100, 2025: 100 }, 140),
    "2026"
  );
  assert.equal(
    year({ 2020: 100, 2021: 110, 2022: 120, 2023: 130, 2024: 140, 2025: 150 }, 160),
    null
  );
  // Up and back is not standing still, and a change of a few per cent is no story.
  assert.equal(
    year({ 2020: 100, 2021: 150, 2022: 120, 2023: 100, 2024: 100, 2025: 100 }, 101),
    null
  );
  assert.equal(
    year({ 2020: 100, 2021: 100, 2022: 104, 2023: 104, 2024: 104, 2025: 104 }, 104),
    null
  );
});

test("a ranking prints one part per section, and Eurostat's order prints one", () => {
  if (!ITEMS) return;
  const rows = priceRows(ITEMS);
  const ranked = sortedRows(rows, "fall", "y1");
  const parts = rowParts(ranked, "fall");
  assert.deepEqual(
    parts.map((p) => p.key),
    SECTIONS
  );
  assert.deepEqual(
    parts.flatMap((p) => p.rows),
    ranked
  );
  for (const p of parts)
    assert.ok(
      p.rows.every((r) => r.section === p.key),
      p.key
    );
  assert.deepEqual(rowParts(rows, "tree"), [{ key: "tree", rows }]);
});

test("one per cent is one length, either side of the line where nothing changed", () => {
  if (!ITEMS) return;
  const { rows, windows } = priceList({ hicpItems: ITEMS });
  for (const kind of WINDOWS.filter((w) => windows[w])) {
    const scale = barScale(rows, kind);
    const { riser, faller } = headlineMovers(rows, kind);
    // The two rows the page names are the two ends of the track, and a side
    // nothing moved to takes none of it.
    const reach = (row) => (row ? barLength(row.change[kind], scale) : 0);
    assert.ok(near(reach(faller), scale.zero, 1e-9), kind);
    assert.ok(near(reach(riser), 1 - scale.zero, 1e-9), kind);
    for (const r of rows) {
      const v = r.change[kind];
      const bar = barLength(v, scale);
      if (!Number.isFinite(v)) assert.equal(bar, null, r.code);
      else assert.ok(v < 0 ? bar <= scale.zero : bar <= 1 - scale.zero, `${kind} ${r.code} ${bar}`);
      if (r.section === "movers" && Number.isFinite(v))
        assert.ok(
          near(bar, Math.abs(v) * scale.perPct, 1e-9),
          `${kind} ${r.code} is off the scale`
        );
    }
  }
  assert.equal(barLength(5, null), null, "no movers, no bars");

  // A small item that swung further than every mover stops where the track does.
  const swing = priceRows(
    payload([
      ["CP01", "CP00", { latest_index: { time: "2026-11", value: 132 } }],
      ["CP02", "CP00", { weight_pct: 0.05, latest_index: { time: "2026-11", value: 180 } }],
    ])
  );
  const scale = barScale(swing, "euro");
  assert.equal(scale.zero, 0, "nothing fell, so nothing is held for a fall");
  assert.deepEqual(
    swing.map((r) => [r.section, Number(barLength(r.change.euro, scale).toFixed(9))]),
    [
      ["movers", 1],
      ["small", 1],
    ]
  );
});

test("a link to a group opens Eurostat's order, a link to an item the ranking", () => {
  const built = priceRows(
    payload([
      ["CP07", "CP00"],
      ["CP07221", "CP07", { weight_pct: 0.5 }],
      ["CP07222", "CP07", { weight_pct: 0.5 }],
    ])
  );
  assert.equal(startSort(built, "cp07"), "tree");
  assert.equal(startSort(built, "CP07"), "tree");
  assert.equal(startSort(built, "cp07221"), "rise");
  assert.equal(startSort(built, ""), "rise");
  assert.equal(startSort(built, "method"), "rise");
  if (!ITEMS) return;
  // A folded code answers as the row it folded into: «Кафе» at 01.2.2 is an item.
  const rows = priceRows(ITEMS);
  for (const r of rows) {
    for (const id of r.ids)
      assert.equal(startSort(rows, id), r.section === "groups" ? "tree" : "rise", id);
  }
});

// ---------------------------------------------------------------------------
// The menu of divisions
// ---------------------------------------------------------------------------

test("the menu offers every division the list has, in Eurostat's order, and nothing else", () => {
  // A division folded into its only child still has its entry: the row is
  // the child's, and the menu narrows by the division's code.
  const p = payload([
    ["CP01", "CP00"],
    ["CP011", "CP01", { weight_pct: 0.5 }],
    ["CP012", "CP01", { weight_pct: 0.5 }],
    ["CP02", "CP00"],
    ["CP021", "CP02"],
  ]);
  const rows = priceRows(p);
  assert.deepEqual(priceGroups(rows), [
    { code: "CP01", id: "cp01" },
    { code: "CP02", id: "cp02" },
  ]);
  const folded = rows.find((r) => r.code === "CP021");
  assert.ok(inGroup(folded, startGroup(rows, "cp02")), "a folded division narrows to nothing");

  if (!ITEMS) return;
  const live = priceRows(ITEMS);
  const divisions = ITEMS.items.filter((it) => it.cp_code.length === 4).map((it) => it.cp_code);
  assert.deepEqual(
    priceGroups(live).map((g) => g.code),
    divisions
  );
});

test("an address opens a division, the whole list or the everyday items, each in its order", () => {
  const rows = priceRows(
    payload([
      ["CP07", "CP00"],
      ["CP0722", "CP07", { weight_pct: 0.5 }],
      ["CP07221", "CP0722", { weight_pct: 0.3 }],
      ["CP07222", "CP0722", { weight_pct: 0.2 }],
      ["CP09", "CP00"],
      ["CP0951", "CP09"],
      ["CP09510", "CP0951"],
    ])
  );
  assert.equal(startGroup(rows, "cp07"), "CP07");
  assert.equal(startGroup(rows, "CP07"), "CP07");
  // A row below a division, a word and nothing all open where the page does.
  for (const param of ["cp0722", "cp07221", "transport", "", null, undefined]) {
    assert.equal(startGroup(rows, param), EVERYDAY, String(param));
  }
  // A link to a row may name any of them, so it opens the list that has it; a
  // link to a section of the page is not one.
  assert.equal(startGroup(rows, "", "CP07221"), null);
  assert.equal(startGroup(rows, "", "cp0951"), null, "a folded code names a row too");
  assert.equal(startGroup(rows, "", "list"), EVERYDAY);
  assert.equal(startGroup(rows, "cp07", "cp07221"), "CP07");
  assert.equal(startSort(rows, "", EVERYDAY), "tree");
  assert.equal(startSort(rows, "", "CP07"), "tree");
  assert.equal(startSort(rows, "cp07221", "CP07"), "tree");
  assert.equal(groupQuery("CP07"), "?g=cp07");
  assert.equal(groupQuery(EVERYDAY), "", "the page's own address is what it opens on");
  const live = ITEMS ? priceRows(ITEMS) : rows;
  for (const entry of [EVERYDAY, null, ...priceGroups(live).map((g) => g.code)])
    assert.equal(startGroup(live, groupQuery(entry).slice(3)), entry);
});

test("the everyday items are the finest there is and a share anybody would notice", () => {
  // The page says the choice is not made by what moved. A group, or an item too
  // small to lead a ranking, would be one that cannot be read beside the rest.
  // Asked of the recorded basket, because the choice is ours and made once: a
  // weight that slips in a later January leaves the row as readable as it was.
  assert.equal(new Set(EVERYDAY_ITEMS).size, EVERYDAY_ITEMS.length);
  for (const code of EVERYDAY_ITEMS) {
    const weight = RECORDED.get(code);
    assert.ok(weight >= MOVER_MIN_WEIGHT_PCT, `${code} weighs ${weight}`);
    const below = [...RECORDED].filter(([c]) => c.length === code.length + 1 && c.startsWith(code));
    const covered = below.reduce((sum, [, w]) => sum + w, 0);
    assert.ok(covered < weight - 0.01, `${code} is the sum of ${below.map(([c]) => c)}`);
  }
});

test("the page opens on every everyday item the basket has, once, in Eurostat's order", () => {
  if (!ITEMS) return;
  const rows = priceRows(ITEMS);
  const chosen = rows.filter((r) => inGroup(r, EVERYDAY));
  const inBasket = new Set(ITEMS.items.map((it) => it.cp_code));
  assert.deepEqual(
    chosen.map((r) => EVERYDAY_ITEMS.find((code) => r.codes.includes(code))),
    EVERYDAY_ITEMS.filter((code) => inBasket.has(code)),
    "an item is on no row of its own, or out of Eurostat's order"
  );
  // The build serves them first and then the rest, no row twice and none lost.
  const [first, rest] = servedParts(rows);
  assert.deepEqual(first.rows, chosen);
  assert.deepEqual(
    [...first.rows, ...rest.rows].map((r) => r.code).sort(),
    rows.map((r) => r.code).sort()
  );
});

test("an everyday item published through its one class is on the opening list still", () => {
  // Eurostat split and rejoin classes with a new classification: the item is
  // then the parent of one row with its readings, and that row is drawn alone.
  if (!ITEMS) return;
  const code = EVERYDAY_ITEMS.at(-1);
  const item = ITEMS.items.find((it) => it.cp_code === code);
  const only = { ...item, cp_code: `${code}1`, parent_cp_code: code };
  const at = ITEMS.items.indexOf(item) + 1;
  const items = [...ITEMS.items.slice(0, at), only, ...ITEMS.items.slice(at)];
  const everyday = (list) =>
    priceRows({ ...ITEMS, items: list }).filter((r) => inGroup(r, EVERYDAY)).length;
  assert.equal(everyday(items), everyday(ITEMS.items));
});

test("a division keeps its own rows and every row stands in one division", () => {
  if (!ITEMS) return;
  const rows = priceRows(ITEMS);
  const groups = priceGroups(rows);
  const counted = groups.reduce((n, g) => n + rows.filter((r) => inGroup(r, g.code)).length, 0);
  assert.equal(counted, rows.length, "a row is in no division, or in two");
  for (const r of rows.filter((row) => inGroup(row, "CP07"))) {
    assert.ok(
      r.codes.every((code) => code.startsWith("CP07")),
      r.code
    );
  }
  assert.equal(rows.filter((r) => inGroup(r, null)).length, rows.length);
});

test("each division is called what the calculator calls it", () => {
  // Two pages naming one group two ways read as two groups. The calculator's
  // names are `hicp_categories.json`'s, and the menu's are a copy of them.
  if (!ITEMS) return;
  const divisions = priceGroups(priceRows(ITEMS)).map((g) => g.code);
  assert.deepEqual(
    Object.keys(PRICE_GROUP_NAMES),
    divisions,
    "a division with no name, or a name with no division"
  );
  const cats = published("hicp_categories")?.categories;
  if (!cats) return;
  assert.deepEqual(
    Object.fromEntries(cats.map((c) => [c.cp_code, { bg: c.bg_name, en: c.en_name }])),
    { ...PRICE_GROUP_NAMES }
  );
});

// ---------------------------------------------------------------------------
// What a change means in money
// ---------------------------------------------------------------------------

test("a change in money is what 100 € became, off the two readings it names", () => {
  const p = payload([
    [
      "CP01",
      "CP00",
      {
        index_by_year: { 2020: 80, 2021: 88, 2022: 100, 2023: 104, 2024: 110, 2025: 120 },
      },
    ],
  ]);
  const { rows, windows } = priceList({ hicpItems: p });
  const story = priceStory(rows[0], windows);
  assert.deepEqual(
    story.money.map((m) => [m.window, m.from, m.to]),
    [
      ["euro", "2025-12", "2026-11"],
      ["long", "2020-12", "2026-11"],
    ]
  );
  assert.ok(near(story.money[0].value, 105), "126 against 120");
  assert.ok(near(story.money[1].value, 157.5), "126 against 80");
  // Twelve months is Eurostat's rate, so its money is that rate on a hundred.
  assert.equal(moneyAfter(rows[0], "y1"), 102);
  assert.deepEqual(windows.y1, { from: "2025-11", to: "2026-11" });
  assert.equal(moneyAfter({ change: { long: null } }, "long"), null, "no figure is not 100 €");
  assert.deepEqual(story.inputs, [
    { at: "2020-12", value: 80 },
    { at: "2025-12", value: 120 },
    { at: "2026-11", value: 126 },
  ]);
  // Every December from the window's start, then the latest month, as 100 €
  // of the first; bars from zero, the longest the whole track.
  assert.deepEqual(
    story.history.map((h) => [h.at, Math.round(h.value * 100) / 100, h.latest]),
    [
      ["2020-12", 100, false],
      ["2021-12", 110, false],
      ["2022-12", 125, false],
      ["2023-12", 130, false],
      ["2024-12", 137.5, false],
      ["2025-12", 150, false],
      ["2026-11", 157.5, true],
    ]
  );
  assert.equal(story.history.at(-1).share, 1);
  assert.ok(near(story.history[0].share, 100 / 157.5));
  assert.equal(story.late, null);
});

test("a series younger than the window, or with a December missing, draws no history", () => {
  const p = payload([
    ["CP01", "CP00"],
    ["CP011", "CP01", { index_by_year: { 2024: 90, 2025: 95 }, weight_pct: 0.5 }],
    // The default readings: 2020 and 2025, and nothing between them.
    ["CP012", "CP01", { weight_pct: 0.5 }],
  ]);
  const { rows, windows } = priceList({ hicpItems: p });
  const late = priceStory(
    rows.find((r) => r.code === "CP011"),
    windows
  );
  assert.equal(late.history, null);
  assert.equal(late.late, "2024-12");
  assert.deepEqual(
    late.money.map((m) => m.window),
    ["euro"],
    "a change since 2020 it has no reading for"
  );
  const holed = priceStory(
    rows.find((r) => r.code === "CP012"),
    windows
  );
  assert.equal(holed.history, null, "a December nobody published was drawn");
  assert.deepEqual(
    holed.money.map((m) => m.window),
    ["euro", "long"]
  );
});

test("every published row's money is its own change, and its history ends on it", () => {
  if (!ITEMS) return;
  const list = priceList({ hicpItems: ITEMS });
  const byCode = new Map(ITEMS.items.map((it) => [it.cp_code, it]));
  for (const row of [list.splits.total, ...list.rows]) {
    const story = priceStory(row, list.windows);
    const item = row.code === ITEMS.total.cp_code ? ITEMS.total : byCode.get(row.code);
    for (const m of story.money) assert.ok(near(m.value, 100 + row.change[m.window]), row.code);
    for (const input of story.inputs) {
      const published =
        input.at === item.latest_index.time
          ? item.latest_index.value
          : item.index_by_year[input.at.slice(0, 4)];
      assert.equal(input.value, published, `${row.code} names ${input.at} as a reading it is not`);
    }
    if (row.change.long === null) {
      assert.equal(story.history, null, row.code);
      assert.equal(story.late, row.firstDecember, row.code);
      continue;
    }
    assert.equal(story.history[0].value, 100, row.code);
    assert.ok(near(story.history.at(-1).value, 100 + row.change.long), row.code);
    assert.equal(story.history.filter((h) => h.latest).length, 1, row.code);
  }
});

test("every published row's readings are on the base it names", () => {
  // Eurostat label every reading "2015=100", and a series they opened later
  // reads 100 in its first month under that label. The page prints a row's
  // readings beside its base, so the base has to be the row's own.
  const [dated, plain] = priceRows(
    payload([
      ["CP0947", "CP00", { index_by_year: { 2025: 100 }, index_reference_period: "2025-12" }],
      ["CP0941", "CP00"],
    ])
  );
  assert.deepEqual([dated.readings.base, plain.readings.base], ["2025-12", "2015"]);
  if (!ITEMS) return;
  const list = priceList({ hicpItems: ITEMS });
  const byCode = new Map([ITEMS.total, ...ITEMS.items].map((it) => [it.cp_code, it]));
  for (const row of [list.splits.total, ...list.rows]) {
    const item = byCode.get(row.code);
    const named = item.index_reference_period ?? null;
    assert.equal(row.readings.base, named ?? String(ITEMS.index_base_year), row.code);
    if (!named) continue;
    const at = named.endsWith("-12") ? item.index_by_year[named.slice(0, 4)] : undefined;
    if (at !== undefined) assert.equal(at, 100, `${row.code} does not read 100 at ${named}`);
  }
});

test("the whole list draws its first rows in the order on screen, and on to a named one", () => {
  const rows = Array.from({ length: 75 }, (_, i) => ({
    code: `CP${i}`,
    ids: [`cp${i}`, ...(i === 60 ? ["cp60x"] : [])],
  }));
  // Two parts, so "first" is the order the bodies print in, not the array's.
  const parts = [
    { key: "movers", rows: rows.slice(40) },
    { key: "small", rows: rows.slice(0, 40) },
  ];
  const codes = (set) => [...set];
  const open = { narrowed: false, whole: false, mark: "" };
  const first = listCut(parts, open);
  assert.equal(first.size, LIST_FIRST);
  assert.deepEqual(
    codes(first),
    rows.slice(40, 40 + LIST_FIRST).map((r) => r.code)
  );
  // Through a folded child's id as through its own, and never short of the first rows.
  assert.deepEqual(
    codes(listCut(parts, { ...open, mark: "cp5" })),
    [...rows.slice(40), ...rows.slice(0, 6)].map((r) => r.code)
  );
  assert.equal(listCut(parts, { ...open, mark: "cp60x" }).size, LIST_FIRST);
  assert.equal(listCut(parts, { ...open, mark: "cp41" }).size, LIST_FIRST);
  assert.equal(listCut(parts, { ...open, mark: "nowhere" }).size, LIST_FIRST);
  // Whole wherever the reader narrowed it, opened it, or a link named the last row.
  assert.equal(listCut(parts, { ...open, narrowed: true }), null);
  assert.equal(listCut(parts, { ...open, whole: true }), null);
  assert.equal(listCut(parts, { ...open, mark: "cp39" }), null);
  assert.equal(listCut([{ key: "tree", rows: rows.slice(0, LIST_FIRST) }], open), null);
});

test("a list is searched and ordered where it is longer than what the whole one opens on", () => {
  const stub = (n, division) =>
    Array.from({ length: n }, (_, i) => ({ codes: [`${division}-${i}`], division }));
  const rows = [...stub(LIST_FIRST, "CP01"), ...stub(LIST_FIRST + 1, "CP02")];
  assert.equal(longList(rows, "CP01"), false);
  assert.equal(longList(rows, "CP02"), true);
  assert.equal(longList(rows, null), true);
  assert.equal(longList(rows, EVERYDAY), false);
  assert.ok(EVERYDAY_ITEMS.length <= LIST_FIRST, "the page opens on a list with a search over it");
});

test("a share of the spending is said in euro and cents out of 100 €", () => {
  for (const [weight, bg, en] of [
    [67.929, "68\u00a0€", "€68"],
    [9.996, "10\u00a0€", "€10"],
    [2.158, "2,16\u00a0€", "€2.16"],
    [0.998, "1,00\u00a0€", "€1.00"],
    [0.111, "11 цента", "11 cents"],
    [MOVER_MIN_WEIGHT_PCT, "10 цента", "10 cents"],
    [0.012, "1 цент", "1 cent"],
    [0.004, "под 1 цент", "less than 1 cent"],
  ]) {
    assert.deepEqual([ofHundred(weight, "bg"), ofHundred(weight, "en")], [bg, en], `${weight}`);
  }
});

// ---------------------------------------------------------------------------
// The list as a file
// ---------------------------------------------------------------------------

test("a file's row carries the readings each change of ours is worked out from", () => {
  const p = payload([
    ["CP01", "CP00", { weight_pct: 2.095 }],
    [
      "CP011",
      "CP01",
      {
        index_by_year: { 2024: 100, 2025: 95 },
        index_reference_period: "2024-12",
        annual_rate_pct: null,
      },
    ],
  ]);
  const { rows, windows } = priceList({ hicpItems: p });
  const sheet = priceSheet(rows, windows, "en");
  assert.deepEqual(sheet.at, ["2020-12", "2025-12", "2026-11"]);
  assert.deepEqual(sheet.windows, ["y1", "euro", "long"]);
  assert.deepEqual(sheet.ours, ["euro", "long"], "twelve months is Eurostat's own rate");
  // Per mille as `prc_hicp_iw` publishes it; the envelope's base; 126 against
  // 120 and against 100.
  assert.deepEqual(sheet.rows[0], ["CP01", "en CP01", 20.95, "2015", 100, 120, 126, 2, 5, 26]);
  // A row on its own base says which. A December nobody published is an empty
  // cell, and so is what needs it.
  assert.deepEqual(sheet.rows[1].slice(3), ["2024-12", null, 95, 126, null, 32.6, null]);
});

test("a change in the file is rounded as the page prints it", () => {
  // At a half, the double under the digits decides: Math.round sends −0.15 to
  // −0.1 and toFixed sends 0.15 to 0.1, while the page prints −0,2 and 0,2.
  const row = (euro, long) => ({
    code: "CP01",
    name: { bg: "x", en: "x" },
    weight: 1,
    readings: { years: {}, latest: null },
    change: { euro, y1: null, long },
  });
  const windows = { euro: { from: "2025-12", to: "2026-11" }, y1: null, long: null };
  for (const x of [-0.15, 0.15, 1.15, -0.05, 0.04, -0.04]) {
    const [cell] = priceSheet([row(x, null)], windows, "bg").rows[0].slice(-1);
    assert.equal(signed(cell, 1, "en"), signed(x, 1, "en"), `${x} became ${cell}`);
  }
});

test("every published row's file cells redo its changes and are Eurostat's otherwise", () => {
  if (!ITEMS) return;
  const list = priceList({ hicpItems: ITEMS }, PRICE_NAMES);
  const rows = [list.splits.total, ...list.rows];
  const sheet = priceSheet(rows, list.windows, "bg");
  assert.equal(sheet.rows[0][0], "TOTAL", "Eurostat's datasets have no CP00");
  const col = (w) => 4 + sheet.at.length + sheet.windows.indexOf(w);
  const from = { euro: list.windows.euro?.from, long: list.windows.long?.from };
  for (const [i, cells] of sheet.rows.entries()) {
    const row = rows[i];
    assert.equal(cells[0], eurostatCode(row.code));
    assert.equal(cells[1], row.official.bg, `${row.code}: the file gives our name for it`);
    assert.equal(Math.round(cells[2] * 100), Math.round(row.weight * 1000), row.code);
    assert.equal(cells[col("y1")], row.change.y1, `${row.code}: twelve months is not Eurostat's`);
    assert.equal(cells[3], row.readings.base, `${row.code}: the file names another base`);
    const index = (m) => cells[4 + sheet.at.indexOf(m)];
    for (const w of sheet.ours) {
      const v = cells[col(w)];
      if (v === null) {
        assert.equal(row.change[w], null, `${row.code} lost its ${w} change`);
        continue;
      }
      assert.equal(signed(v, 1, "bg"), signed(row.change[w], 1, "bg"), row.code);
      const redone = 100 * (index(list.windows[w].to) / index(from[w]) - 1);
      assert.ok(Math.abs(redone - v) <= 0.05 + 1e-9, `${row.code} ${w}: ${v} is not ${redone}`);
    }
  }
});

// ---------------------------------------------------------------------------
// Links and splits
// ---------------------------------------------------------------------------

test("each row links to the extract that holds the figure on screen", () => {
  if (!ITEMS) return;
  for (const r of priceRows(ITEMS)) {
    assert.ok(rowUrl(r, "euro").includes(`coicop18=${r.code}&unit=I15`), r.code);
    assert.ok(rowUrl(r, "long").includes(`coicop18=${r.code}&unit=I15`), r.code);
    if (r.change.y1 !== null) assert.ok(rowUrl(r, "y1").includes(`coicop18=${r.code}&unit=RCH_A`));
  }
});

test("each split is two halves of the basket, at Eurostat's weights", () => {
  if (!ITEMS) return;
  const { total, pairs } = basketSplits(ITEMS);
  assert.equal(total.code, "CP00");
  assert.deepEqual(
    pairs.map((p) => [p.left.code, p.right.code]),
    [
      ["GD", "SERV"],
      ["NRG", "TOT_X_NRG"],
      ["AP", "TOT_X_AP"],
    ]
  );
  for (const { left, right } of pairs) {
    assert.ok(Math.abs(left.weight + right.weight - 100) < 0.01, `${left.code}+${right.code}`);
  }
});

test("of two halves the one that changed more is marked, up or down, and neither at one size", () => {
  if (!ITEMS) return;
  const at = (goods, services) => {
    const rate = { GD: goods, SERV: services };
    const aggregates = ITEMS.aggregates.map((a) => ({
      ...a,
      annual_rate_pct: rate[a.cp_code] ?? a.annual_rate_pct,
    }));
    return basketSplits({ ...ITEMS, aggregates }).pairs[0].most.y1;
  };
  assert.equal(at(6, 3), "GD");
  assert.equal(at(-5, 3), "GD", "a fall of 5 is a bigger change than a rise of 3");
  assert.equal(at(-1, -2), "SERV");
  assert.equal(at(-3, 3), null);
  assert.equal(at(3.04, 2.96), null, "both print 3,0%");
});

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

const find = (rows, query) =>
  rows.filter((r) => rowMatches(r, queryTerms(query))).map((r) => r.code);

/** A few items under the names they are published with. */
const SHELF = payload(
  [
    ["CP01111", "CP00", "Зърнени храни", "Cereals"],
    ["CP011131", "CP00", "Хляб", "Bread"],
    ["CP01162", "CP00", "Цитрусови плодове, пресни", "Citrus fruits, fresh"],
    ["CP01172", "CP00", "Плодни зеленчуци, пресни или охладени", "Fruit-bearing vegetables"],
    ["CP01185", "CP00", "Шоколад, какао и какаови хранителни продукти", "Chocolate, cocoa"],
    ["CP01240", "CP00", "Какаови напитки", "Cocoa drinks"],
    ["CP04", "CP00", "Жилища, вода, електроенергия, газ и други горива", "Housing, water"],
    ["CP045", "CP04", "Електроенергия, газообразни и други горива", "Electricity, gas", 0.6],
    ["CP04510", "CP045", "Електроенергия", "Electricity", 0.4],
    ["CP07221", "CP00", "Дизелово гориво", "Diesel"],
  ].map(([code, parent, bg_name, en_name, weight_pct = 1]) => [
    code,
    parent,
    { bg_name, en_name, weight_pct },
  ])
);

test("search finds an item typed in Cyrillic, in any of the usual Latin spellings, or by code", () => {
  const rows = priceRows(SHELF);
  for (const q of ["хляб", "ХЛЯБ", "hlyab", "hljab", "hliab", "hlqb"]) {
    assert.deepEqual(find(rows, q), ["CP011131"], `«${q}»`);
  }
  for (const q of ["chushki", "4ushki", "чушки"]) assert.deepEqual(find(rows, q), ["CP01172"], q);
  for (const q of ["zarneni", "zurneni"]) assert.deepEqual(find(rows, q), ["CP01111"], q);
  for (const q of ["07.2.2.1", "cp07221", "CP07221", "07221", "нафта", "diesel"]) {
    assert.deepEqual(find(rows, q), ["CP07221"], q);
  }
  assert.deepEqual(find(rows, "Шоколад какао"), ["CP01185"], "every word must match");
  // A short word starts a word: «ток» is electricity, not the middle of oranges.
  for (const q of ["ток", "tok"]) assert.deepEqual(find(rows, q), ["CP04510"], q);
  const named = find(priceRows(SHELF, PRICE_NAMES), "ток");
  assert.deepEqual(named, ["CP04", "CP045", "CP04510"], "the names on screen that say «Ток»");
  assert.ok(find(rows, "енергия").includes("CP04510"), "a long word may sit inside one");
  assert.equal(find(rows, "").length, rows.length, "an empty query hides nothing");
});

test("every published row is found by each of its names and each of its codes", () => {
  if (!ITEMS) return;
  for (const r of priceRows(ITEMS, PRICE_NAMES)) {
    const typed = [r.name, ...r.names].flatMap((n) => [n.bg, n.en]);
    for (const q of [...typed, ...r.codes, ...r.codes.map(dottedCode)])
      assert.ok(rowMatches(r, queryTerms(q)), `«${q}» misses ${r.code}`);
  }
});

test("a code typed as digits is never matched against names", () => {
  if (!ITEMS) return;
  const rows = priceRows(ITEMS);
  // «4» and «6» stand for «ч» and «ш» in typed Bulgarian; a bare digit is a code.
  for (const r of rows.filter((x) => find(rows, "4").includes(x.code))) {
    assert.ok(
      r.codes.some((c) => c.includes("4")),
      `${r.code} matched «4» by its name`
    );
  }
  assert.equal(skeleton("щ"), skeleton("sht"));
  assert.equal(skeleton("юфка"), skeleton("yufka"));
});

test("every everyday word points at a code Eurostat weigh", () => {
  assert.deepEqual(
    unknownCodes(Object.keys(EVERYDAY_WORDS)),
    [],
    "search words pointing at no row"
  );
});

test("dottedCode writes the code the way the regulation prints it", () => {
  assert.equal(dottedCode("CP07221"), "07.2.2.1");
  assert.equal(dottedCode("CP011131"), "01.1.1.3.1");
  assert.equal(dottedCode("CP07"), "07");
  assert.equal(dottedCode("GD"), "");
});

test("an item is sent over the window its reader has it on, and the euro by its month", () => {
  if (!ITEMS) return;
  const { rows, windows } = priceList({ hicpItems: ITEMS }, PRICE_NAMES);
  for (const row of rows.filter((r) => EVERYDAY_ITEMS.includes(r.code))) {
    for (const win of WINDOWS) {
      const card = priceOf(row, windows, win);
      if (!Number.isFinite(row.change[win])) {
        assert.equal(card, null, `${row.code} has no ${win}`);
        continue;
      }
      assert.equal(card.value.bg, `${signed(row.change[win], 1, "bg")}%`, row.code);
      // «От еврото насам» on a picture alone reads as «заради еврото».
      assert.doesNotMatch(`${card.what.bg} ${card.what.en}`, /евро|euro/i);
      if (win === "euro") assert.ok(card.what.en.includes(String(EURO_BASE_YEAR)), card.what.en);
      const { history } = priceStory(row, windows);
      assert.equal(card.rows?.length, history?.length, row.code);
      if (history) assert.equal(card.of, history.at(-1).value > 100 ? "prices" : "pay", row.code);
    }
  }
  assert.equal(priceOf(rows[0], { ...windows, euro: null }, "euro"), null);
});
