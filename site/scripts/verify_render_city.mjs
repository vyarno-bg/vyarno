#!/usr/bin/env node
/**
 * A city's page in a browser: the bundle mounts over the prerender, the chart
 * and the tables draw, a phone holds the page, and the one control works.
 *
 * `verify_render_prerender.mjs` reads the HTML a crawler gets; this is the page
 * a reader gets once `city-main.js` has replaced it, which is the only run in
 * which a template error inside `City.svelte` shows as a blank page.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { published } from "./published-payload.mjs";
import { euro } from "../src/lib/format.js";

const PRICES = published("city_price");
const years = (code) => PRICES.cities.find((c) => c.code === code).historical.length;
const LIVE = () => document.querySelector("#app[data-live] main.city h1") !== null;

test("a city page mounts, and its chart, tiles and tables draw", { skip }, async () => {
  await withApp(async (page, errors) => {
    await page.waitForFunction(LIVE);
    const drawn = await page.evaluate(() => ({
      bars: document.querySelectorAll("#history svg.pane rect.plot-bar").length,
      label: document.querySelector("#history svg.pane")?.getAttribute("aria-label") ?? "",
      tiles: [...document.querySelectorAll("#now .tile .tv")].map((el) => el.textContent.trim()),
      tables: [...document.querySelectorAll("main.city table")].map(
        (el) => el.querySelectorAll("tbody tr").length
      ),
      captions: document.querySelectorAll("main.city table caption").length,
    }));
    assert.equal(drawn.bars, years("varna"), "the history chart lost a year");
    assert.match(drawn.label, /\d/, "the chart's text alternative names no figure");
    assert.ok(drawn.tiles.length >= 4, `the first screen carries ${drawn.tiles.length} figures`);
    for (const tile of drawn.tiles) assert.match(tile, /\d/, `a tile reads «${tile}»`);
    assert.ok(drawn.tables.length >= 4 && drawn.tables.every((n) => n > 0), "a table is empty");
    assert.equal(drawn.captions, drawn.tables.length, "a table has no caption");
    assert.deepEqual(errors, []);
  }, "/market/varna/");
});

test("a phone holds a city page without scrolling it sideways", { skip }, async () => {
  for (const path of ["/market/veliko-tarnovo/", "/en/market/smolyan/"]) {
    await withApp(
      async (page) => {
        await page.waitForFunction(LIVE);
        // Every disclosure open, since the widest thing on the page is in one.
        await page.evaluate(() =>
          document.querySelectorAll("details").forEach((d) => (d.open = true))
        );
        const over = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth
        );
        assert.equal(over, 0, `${path} scrolls ${over}px sideways at 360`);
      },
      path,
      { viewport: { width: 360, height: 740 } }
    );
  }
});

test("picking another city redraws the comparison, and only that", { skip }, async () => {
  await withApp(async (page, errors) => {
    await page.waitForFunction(LIVE);
    const head = () => page.locator("table.vs thead th").last().textContent();
    assert.equal((await head()).trim(), "София", "the comparison does not open on the capital");
    await page.selectOption("#vs-city", "plovdiv");
    await page.waitForFunction(
      () => document.querySelector("table.vs thead th:last-child")?.textContent.trim() === "Пловдив"
    );
    const cells = await page.locator("table.vs tbody tr").first().locator("td").allTextContents();
    const plovdiv = PRICES.cities.find((c) => c.code === "plovdiv").eur_per_m2_median;
    assert.equal(cells[1].trim(), euro(plovdiv, "bg"), "the second column is not Plovdiv's €/m²");
    assert.equal(new URL(page.url()).search, "", "the choice reached the address");
    assert.deepEqual(errors, []);
  }, "/market/varna/");
});

test(
  "the calculator link opens on the city, and leaves it out of the address",
  { skip },
  async () => {
    await withApp(async (page, errors) => {
      await page.waitForFunction(LIVE);
      const href = await page.locator("#loan .cta a").getAttribute("href");
      assert.equal(href, "/?city=burgas", "the link names something besides the city");
      await page.locator("#loan .cta a").click();
      await page.waitForFunction(() => document.querySelector("#app[data-live] #region-select"));
      assert.equal(await page.locator("#region-select").inputValue(), "burgas");
      assert.equal(new URL(page.url()).search, "", "the city stayed in the address");
      const kept = await page.evaluate(() => localStorage.getItem("vyarno_region"));
      assert.equal(kept, null, "following the link was stored as the reader's choice");
      assert.deepEqual(errors, []);
    }, "/market/burgas/");
  }
);

test.after(shutdown);
