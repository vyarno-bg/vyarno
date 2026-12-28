#!/usr/bin/env node
/**
 * What a sum buys, city by city, and that a reader's sum stays theirs.
 *
 * One division a city, so the arithmetic is the small half. The rest is what
 * would mislead with the division right: an example read as somebody's answer, a
 * map that recolours when nothing about the country changed, a count that calls
 * two equal figures different, and a sum that finds its way onto a picture.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { SQUARES_EXAMPLE, cityPage } from "../src/lib/view/city.js";
import { QUICK_SUMS, SQUARES_MAX, pictureRows, squaresPage } from "../src/lib/view/squares.js";
import { squaresSent, squaresSheet } from "../src/lib/sheets/squares.js";
import { dateShort, metres, printedM2 } from "../src/lib/format.js";
import { imotDay } from "../src/lib/payloads.js";
import { published } from "./published-payload.mjs";

const PAYLOADS = {
  cityPrice: published("city_price"),
  regionSalary: published("region_salary"),
};

test("the metres in every city cost the sum, at the price that city's page prints", () => {
  for (const sum of [900, 85_000, 123_456.78, SQUARES_MAX]) {
    const page = squaresPage(PAYLOADS, sum);
    assert.equal(page.count, PAYLOADS.cityPrice.cities.length);
    for (const row of page.list) {
      const price = cityPage(PAYLOADS, row.code, "").price.eurPerM2;
      assert.ok(Math.abs(row.value * price - sum) < 0.01, `${row.code} at ${sum}`);
    }
  }
});

test("the list runs from the most metres to the fewest, and names both ends", () => {
  const { list, most, least } = squaresPage(PAYLOADS, 85_000);
  for (const [i, row] of list.entries()) {
    if (i) assert.ok(row.value <= list[i - 1].value, `${row.code} is out of order`);
    assert.ok(row.width > 0 && row.width <= 1);
  }
  assert.equal(list[0].width, 1);
  assert.equal(most.code, list[0].code);
  assert.equal(least.code, list.at(-1).code);
});

test("nothing typed, and anything the page cannot use, is an example that says so", () => {
  for (const sum of [null, 0, -5, NaN, SQUARES_MAX + 1]) {
    const page = squaresPage(PAYLOADS, sum);
    assert.deepEqual([page.example, page.amount], [true, SQUARES_EXAMPLE], `for ${sum}`);
  }
  for (const sum of [...QUICK_SUMS, 1, SQUARES_MAX]) {
    const page = squaresPage(PAYLOADS, sum);
    assert.deepEqual([page.example, page.amount], [false, sum]);
  }
});

test("a different sum changes every figure and no shade", () => {
  const shades = (sum) => squaresPage(PAYLOADS, sum).rows.map((row) => [row.code, row.shade]);
  const told = shades(SQUARES_EXAMPLE);
  for (const sum of [1, 85_000, SQUARES_MAX]) assert.deepEqual(shades(sum), told, `at ${sum}`);
  // More metres is never the paler shade, and the ramp is used from end to end.
  const { list } = squaresPage(PAYLOADS, null);
  for (const [i, row] of list.entries()) if (i) assert.ok(row.shade <= list[i - 1].shade);
  assert.deepEqual([list[0].shade, list.at(-1).shade], [4, 0]);
});

test("the key under the map parts the printed figures as the shades do, at any sum", () => {
  // Read against the list by eye, so a city whose figure is on one side of a
  // number and whose shade is on the other is a key that lies.
  for (const sum of [null, 900, 10_000, 85_000, 137_000, SQUARES_MAX]) {
    const { list, cuts } = squaresPage(PAYLOADS, sum);
    assert.equal(cuts.length, 4, `for ${sum}`);
    for (const { code, value, shade } of list) {
      const m2 = printedM2(value);
      const from = cuts[shade - 1] ?? 0;
      const to = cuts[shade] ?? Infinity;
      assert.ok(m2 >= from && m2 <= to, `${code}: ${m2} in the shade from ${from} to ${to}`);
    }
    for (const cut of cuts) assert.equal(cut, Number(cut.toFixed(1)), `${cut} has two decimals`);
  }
});

test("the reader's own city is counted against the figures they can see", () => {
  for (const { code } of PAYLOADS.cityPrice.cities) {
    const { mine, list } = squaresPage(PAYLOADS, 100_000, code);
    const seen = list.map((row) => printedM2(row.value));
    const own = printedM2(mine.row.value);
    assert.equal(mine.row.code, code);
    assert.equal(mine.more, seen.filter((m2) => m2 > own).length, code);
    assert.equal(mine.less, seen.filter((m2) => m2 < own).length, code);
  }
  // The област with no town of its own, and a code nothing publishes.
  for (const code of ["", "sofia-oblast", "nowhere"])
    assert.equal(squaresPage(PAYLOADS, 100_000, code).mine, null, code);
});

test("a figure is whole from ten square metres up and keeps a decimal under it", () => {
  assert.equal(metres(39.92), "39");
  assert.equal(metres(10.4), "10");
  assert.equal(metres(9.97), "9,9");
  assert.equal(metres(3.99, "en"), "3.9");
  assert.equal(metres(0.42), "0,4");
});

test("no city is said to give more metres than the sum pays for", () => {
  for (const sum of [80_000, 100_000, 100_470, 5_000])
    for (const row of squaresPage(PAYLOADS, sum).list)
      assert.ok(printedM2(row.value) * row.eurPerM2 <= sum + 1e-6, `${row.code} at ${sum}`);
});

test("the picture is drawn for the example, and there is nowhere to pass a sum", () => {
  assert.equal(pictureRows.length, 1);
  const own = squaresPage(PAYLOADS, 85_000);
  // Called the way a slip would call it, with the reader's sum beside the data.
  const picture = pictureRows(PAYLOADS, own.amount);
  assert.equal(picture.amount, SQUARES_EXAMPLE);
  assert.deepEqual(picture.rows, squaresPage(PAYLOADS, null).rows);
});

test("the picture says what its figures are for, from where, and how to check them", () => {
  const picture = pictureRows(PAYLOADS);
  // имот.bg's own day, on the picture and under the map alike.
  const dated = imotDay(PAYLOADS.cityPrice);
  assert.match(dated, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(picture.asOf, dated);
  assert.equal(squaresPage(PAYLOADS, null).asOf, dated);
  const plain = (s) => s.replace(/\s/g, " ");
  for (const [lang, sum, way] of [
    ["bg", "100 000 €", "vyarno.bg/kvadrati/"],
    ["en", "€100,000", "vyarno.bg/en/kvadrati/"],
  ]) {
    const { sheet } = squaresSent(PAYLOADS, lang);
    assert.equal(plain(sheet.value), sum);
    assert.equal(sheet.address, way);
    const [source] = sheet.sources;
    assert.match(source, lang === "bg" ? /^имот\.bg, / : /^imot\.bg, /);
    assert.ok(plain(source).includes(plain(dateShort(dated, lang))), source);
    // Asking prices, on the picture itself: it travels without the page.
    assert.match(sheet.says, /обявените цени|asking prices/);
  }
});

test("the sheet a reader keeps names every city we have a price for, and theirs", () => {
  const own = squaresPage(PAYLOADS, 85_000, "burgas");
  const sheet = squaresSheet(own, "bg");
  assert.equal(sheet.lines.length, own.list.length);
  assert.equal(sheet.example, false);
  assert.equal(sheet.value, sheet.lines.find(([name]) => name === "Бургас")[1]);
});

test("a town a refresh did not read is blank on the map and absent from the list", () => {
  const less = {
    ...PAYLOADS,
    cityPrice: {
      ...PAYLOADS.cityPrice,
      cities: PAYLOADS.cityPrice.cities.filter((city) => city.code !== "vidin"),
    },
  };
  const page = squaresPage(less, 85_000, "vidin");
  assert.equal(page.rows.length, 28);
  assert.equal(page.rows.find((row) => row.code === "vidin").value, null);
  assert.ok(!page.list.some((row) => row.code === "vidin"));
  assert.equal(page.mine, null);
  const none = squaresPage({}, 85_000);
  assert.deepEqual([none.list.length, none.most, none.least], [0, null, null]);
});
