#!/usr/bin/env node
/**
 * The cards of `/kalendar/`: which figure each payload brings, the run of
 * readings it ends or the ranking it leads, and what it is set beside.
 *
 * Asserted over the committed payloads, since a card is a join on a payload's
 * own fields and only the real files can say one went missing. Whether the
 * page a card opens shows the same figure is `verify_render_calendar.mjs`.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { toolAt } from "../src/lib/nav.js";
import { PAYLOADS } from "../src/lib/payloads.js";
import { FIGURES, figuresOf } from "../src/lib/view/board.js";
import { forPeriod } from "../src/lib/view/calendar.js";
import { COPY } from "../src/lib/content.js";
import { marketHeadlinePrice } from "../src/lib/view/market.js";
import { toolFigures } from "../src/lib/view/nav.js";
import { published } from "./published-payload.mjs";

const SHIPPED = Object.fromEntries(PAYLOADS.map(({ key, file }) => [key, published(file)]));
const CARDS = Object.keys(FIGURES).flatMap((key) =>
  figuresOf(key, SHIPPED).map((card) => [key, card])
);
const card = (id, payloads = SHIPPED) =>
  Object.keys(FIGURES)
    .flatMap((key) => figuresOf(key, payloads))
    .find((c) => c.id === id);
const LANGS = ["bg", "en"];

/** Every number a payload carries, wherever in it. */
const cells = (node) =>
  typeof node === "number"
    ? [node]
    : node && typeof node === "object"
      ? Object.values(node).flatMap(cells)
      : [];

test("every payload named here brings its cards, whole in both languages", () => {
  for (const key of Object.keys(FIGURES)) {
    assert.ok(figuresOf(key, SHIPPED).length, `${key} has no card on the committed payloads`);
    assert.deepEqual(figuresOf(key, {}), [], `${key} is not there and draws a card`);
  }
  assert.equal(new Set(CARDS.map(([, c]) => c.id)).size, CARDS.length, "two cards share an id");
  for (const [key, c] of CARDS) {
    for (const lang of LANGS) {
      for (const part of ["name", "what", "when", "value"])
        assert.ok(c[part][lang]?.trim(), `${key}/${c.id} has no ${part} in ${lang}`);
      assert.match(c.value[lang], /\d/, `${c.id} ${lang}: «${c.value[lang]}»`);
      assert.match(c.from.href[lang], /^https:\/\//, `${c.id} cites no address in ${lang}`);
    }
    assert.ok(toolAt(c.href) ?? toolAt(c.href.split("#")[0]), `${c.id} opens ${c.href}`);
  }
  // A page that opens on a calculator is the wrong place to leave a reader who
  // pressed a figure: only these two open on theirs.
  const tops = CARDS.filter(([, c]) => !c.href.includes("#")).map(([, c]) => c.id);
  assert.deepEqual(tops, ["goods", "europe"]);
});

test("a chart draws the publisher's own cells and ends on the newest", () => {
  // НСИ's terms leave a figure derived from theirs to the reader's own tab,
  // and these are built into the page.
  for (const [key, c] of CARDS.filter(([, c]) => c.points)) {
    const own = new Set(cells(SHIPPED[key]));
    for (const { period, value } of c.points)
      assert.ok(own.has(value), `${c.id}: ${value} at ${period} is no cell of ${key}`);
    const periods = c.points.map((p) => p.period);
    assert.deepEqual(periods, [...periods].sort(), `${c.id} is not drawn oldest first`);
    assert.equal(c.when.bg, forPeriod(periods.at(-1), "bg"), `${c.id} is dated by another`);
    assert.ok(c.min <= 0 && c.max >= 0, `${c.id}: the axis leaves zero out`);
  }
  // Of the four with a `ref_period` over the series, the newest is that one.
  for (const [id, block] of [
    ["prices", SHIPPED.nsiHousing.national_price_index_yoy],
    ["sales", SHIPPED.nsiHousing.national_deals_yoy],
    ["permits", SHIPPED.nsiHousing.building_permits],
    ["mortgage", SHIPPED.mortgage.new_business],
  ])
    assert.equal(card(id).points.at(-1).period, block.ref_period, id);
  const { hicpHeadline } = SHIPPED;
  const next = {
    ...hicpHeadline,
    rate_by_period: { ...hicpHeadline.rate_by_period, "2099-01": 1.5 },
  };
  assert.equal(card("inflation", { hicpHeadline: next }).points.at(-1).period, "2099-01");
  assert.equal(card("inflation", { hicpHeadline: next }).value.bg, "1,5%");
});

test("a figure two places print is one figure", () => {
  const tiles = toolFigures(SHIPPED, "");
  assert.equal(card("inflation").value.bg, tiles.inflation.value.bg);
  assert.equal(card("mortgage").value.bg, tiles.credit.value.bg);
  assert.equal(card("prices").value.bg, tiles.market.value.bg);
  assert.equal(card("prices").points.at(-1).period, marketHeadlinePrice(SHIPPED.nsiHousing).period);
});

test("what НСИ may still correct says so on its card, as it does on /market/", () => {
  assert.equal(card("sales").mark, COPY.srcPrelim);
  // Final from the start, and announced on a day of their own (docs/sources/nsi.md).
  assert.equal(card("permits").mark, undefined);
  assert.equal(card("permits").since, SHIPPED.nsiHousing.building_permits.released_on);
});

test("a card's source opens on the figure, and on a page a person can read where one does", () => {
  const { ref_period } = SHIPPED.hicpHeadline;
  assert.ok(card("inflation").from.href.bg.endsWith(`&time=${ref_period}`));
  for (const id of ["mortgage", "consumer"]) {
    const { who, href } = card(id).from;
    if (who === COPY.crdWhoseEcb)
      assert.match(href.bg, /^https:\/\/data\.ecb\.europa\.eu\/data\//, id);
  }
});

test("the card of rises says how small a thing it leaves out", () => {
  assert.match(card("goods").note.bg, /поне 10 цента от всеки 100/);
  assert.match(card("goods").note.en, /at least 10 cents of every €100/);
});

test("a rate stands beside the reading before it, and a level that has seasons beside its year", () => {
  const quarters = Object.fromEntries(
    [2024, 2025, 2026].flatMap((y) => [1, 2, 3, 4].map((q) => [`${y}-Q${q}`, y * 10 + q]))
  );
  const nsiHousing = {
    ...SHIPPED.nsiHousing,
    building_permits: { ...SHIPPED.nsiHousing.building_permits, series_by_period: quarters },
  };
  assert.match(card("permits", { nsiHousing }).was.en, /^October–December 2025: /);
  const [year, month] = SHIPPED.mortgage.new_business.ref_period.split("-").map(Number);
  const before = new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7);
  assert.equal(card("mortgage").points.at(-2).period, before);
  assert.ok(card("mortgage").was.en.includes(String(card("mortgage").points.at(-2).value)));
});

test("pay a year earlier says НСИ may still correct it, for as long as they do", () => {
  const { sectorSalary } = SHIPPED;
  const at = (preliminary_years) =>
    card("pay", { sectorSalary: { ...sectorSalary, preliminary_years } }).was.bg;
  const [newest, before] = [0, 1].map((n) =>
    String(Number(sectorSalary.ref_period.slice(0, 4)) - n)
  );
  assert.ok(at([before, newest]).endsWith(COPY.srcPrelim.bg));
  assert.ok(!at([newest]).includes(COPY.srcPrelim.bg.trim()));
});

test("a ranking is five rows, the longest full, and Bulgaria is one of them", () => {
  for (const [, c] of CARDS.filter(([, c]) => c.rows)) {
    assert.equal(c.rows.length, 5, c.id);
    assert.equal(Math.max(...c.rows.map((r) => r.width)), 100, c.id);
    assert.equal(c.rows.filter((r) => r.own).length, 1, `${c.id} is about one row`);
  }
  const inflation = SHIPPED.euCompare.inflation;
  const cheapest = {
    ...SHIPPED.euCompare,
    inflation: { ...inflation, values: { ...inflation.values, BG: 0.1 } },
  };
  const rows = card("europe", { euCompare: cheapest }).rows;
  assert.equal(rows.length, 5);
  assert.deepEqual([rows.at(-1).name.en, rows.at(-1).own], ["Bulgaria", true]);
});

test("a month in which nothing rose has no card for what rose most", () => {
  const fell = (rows) => rows.map((row) => ({ ...row, annual_rate_pct: -1 }));
  const { items, aggregates } = SHIPPED.hicpItems;
  const hicpItems = { ...SHIPPED.hicpItems, items: fell(items), aggregates: fell(aggregates) };
  assert.deepEqual(figuresOf("hicpItems", { hicpItems }), []);
});
