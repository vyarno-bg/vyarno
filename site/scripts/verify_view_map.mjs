#!/usr/bin/env node
/**
 * What each map paints, and whose figure it is.
 *
 * A map fills an област with a figure, so the mistake it makes is giving a
 * place a figure that is somebody else's: the capital's price on the област
 * round it, or a town's price that differs from the one its own page prints.
 * Both look right on the screen.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cityPage, cityTable } from "../src/lib/view/city.js";
import { priceMap, wageMap } from "../src/lib/view/map.js";
import { regionQuarter } from "../src/lib/view/region.js";
import { published } from "./published-payload.mjs";

const PAYLOADS = {
  cityPrice: published("city_price"),
  regionSalary: published("region_salary"),
  payroll: published("payroll"),
};

const PRICED = cityTable(PAYLOADS).rows.map((row) => row.code);

const named = (rows) => rows.filter((row) => row.bgName && row.enName).length;

test("the price map paints each town's own price, and links the page that prints it", () => {
  const map = priceMap(PAYLOADS);
  const cities = cityTable(PAYLOADS).rows;
  assert.equal(map.rows.length, 28);
  assert.equal(named(map.rows), 28, "an област on the map has no name");
  assert.equal(map.count, cities.length);
  for (const row of map.rows.filter((r) => r.value !== null)) {
    const page = cityPage(PAYLOADS, row.code, "");
    assert.equal(row.value, page.price.eurPerM2, `${row.code} differs from its own page`);
    assert.equal(row.href, `/market/${row.code}/`);
    assert.equal(row.bgName, page.price.bgName);
    // The year named beside the change is the one it is measured from.
    const { move } = page.history;
    assert.deepEqual(row.change ?? null, move && { pct: move.pct, since: move.year }, row.code);
  }
  // Every price the payload has is on the map, and no price is on it twice.
  assert.deepEqual(
    map.rows
      .filter((r) => r.value !== null)
      .map((r) => r.code)
      .sort(),
    cities.map((c) => c.code).sort()
  );
});

test("Софийска област is left blank, never painted with the capital's price", () => {
  const { rows } = priceMap(PAYLOADS);
  const around = rows.find((r) => r.code === "sofia-oblast");
  assert.deepEqual(
    { value: around.value, shade: around.shade, href: around.href, name: around.bgName },
    { value: null, shade: null, href: "", name: "Софийска област" }
  );
  // A town a refresh did not read is blank the same way, and keeps its name.
  const less = {
    ...PAYLOADS,
    cityPrice: {
      ...PAYLOADS.cityPrice,
      cities: PAYLOADS.cityPrice.cities.filter((c) => c.code !== "vidin"),
    },
  };
  const vidin = priceMap(less).rows.find((r) => r.code === "vidin");
  assert.deepEqual([vidin.value, vidin.href, vidin.bgName], [null, "", "Видин"]);
});

test("a dearer town never has the paler shade, and every shade is used", () => {
  for (const map of [priceMap(PAYLOADS), wageMap(PAYLOADS.regionSalary, PRICED)]) {
    const painted = map.rows.filter((r) => r.value !== null).sort((a, b) => a.value - b.value);
    painted.forEach((row, i) => {
      if (i) assert.ok(row.shade >= painted[i - 1].shade, `${row.code} is shaded out of order`);
    });
    assert.deepEqual(
      [...new Set(painted.map((r) => r.shade))],
      Array.from({ length: map.cuts.length + 1 }, (_, i) => i)
    );
    assert.equal(map.least, painted[0].value);
    assert.equal(map.most, painted.at(-1).value);
  }
});

test("the wage map has all twenty-eight области, each with НСИ's own figure", () => {
  const map = wageMap(PAYLOADS.regionSalary, PRICED);
  assert.equal(map.rows.length, 28);
  assert.equal(named(map.rows), 28);
  for (const row of map.rows) {
    const quarter = regionQuarter(PAYLOADS.regionSalary, row.code);
    assert.equal(row.value, quarter.value, row.code);
    assert.equal(map.refPeriod, quarter.refPeriod);
    // One link per town, onto its row; the област with no town of its own has
    // a wage and nowhere to go.
    assert.equal(row.href, row.code === "sofia-oblast" ? "" : `/market/#m2-${row.code}`);
  }
  // A town with no price has no row there, and keeps its wage.
  const less = wageMap(
    PAYLOADS.regionSalary,
    PRICED.filter((code) => code !== "vidin")
  ).rows.find((row) => row.code === "vidin");
  assert.equal(less.href, "");
  assert.ok(less.value > 0);
});

test("a payload that never arrived paints a blank country and not a wrong one", () => {
  for (const map of [priceMap({}), priceMap(null), wageMap(null, PRICED)]) {
    assert.equal(map.rows.length, 28);
    assert.ok(map.rows.every((r) => r.value === null && r.shade === null));
    assert.deepEqual([map.cuts, map.least, map.most], [[], null, null]);
  }
});
