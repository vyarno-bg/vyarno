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
import { euro, integer, number, percentSigned } from "../src/lib/format.js";
import { payloadsFor } from "../src/lib/payloads.js";
import { cityPage } from "../src/lib/view/city.js";
import { sofiaDay } from "../src/lib/view/freshness.js";

const PRICES = published("city_price");
const years = (code) => PRICES.cities.find((c) => c.code === code).historical.length;
const LIVE = () => document.querySelector("#app[data-live] main.city h1") !== null;

test("a city page mounts, and its chart, sums and tables draw", { skip }, async () => {
  await withApp(async (page, errors) => {
    await page.waitForFunction(LIVE);
    const drawn = await page.evaluate(() => ({
      bars: document.querySelectorAll("#history svg.pane rect.plot-bar").length,
      ranked: document.querySelectorAll("#now svg.pane rect.plot-bar").length,
      label: document.querySelector("#history svg.pane")?.getAttribute("aria-label") ?? "",
      sums: [...document.querySelectorAll("#home .sum .v")].map((el) => el.textContent.trim()),
      tables: [...document.querySelectorAll("main.city table")].map(
        (el) => el.querySelectorAll("tbody tr").length
      ),
      captions: document.querySelectorAll("main.city table caption").length,
    }));
    assert.equal(drawn.bars, years("varna"), "the history chart lost a year");
    assert.equal(drawn.ranked, PRICES.cities.length, "the ranking lost a city");
    assert.match(drawn.label, /\d/, "the chart's text alternative names no figure");
    assert.equal(drawn.sums.length, 4, `the home has ${drawn.sums.length} sums`);
    for (const sum of drawn.sums) assert.match(sum, /\d/, `a sum reads «${sum}»`);
    assert.ok(drawn.tables.length >= 3 && drawn.tables.every((n) => n > 0), "a table is empty");
    assert.equal(drawn.captions, drawn.tables.length, "a table has no caption");
    assert.deepEqual(errors, []);
  }, "/market/varna/");
});

test("the size moves every sum of the home, and no address", { skip }, async () => {
  // One figure left on the size the page opened at is the failure: it sits
  // among sums for another home and reads as one of them.
  const payloads = Object.fromEntries(
    payloadsFor("city").map(({ key, file }) => [key, published(file)])
  );
  await withApp(async (page, errors) => {
    await page.waitForFunction(LIVE);
    const read = () =>
      page.evaluate(() => ({
        size: document.querySelector("#home-size").value,
        sums: [...document.querySelectorAll("#home .sum .v")].map((el) => el.textContent.trim()),
        said: document.querySelector("#compare .said").textContent,
      }));
    const usual = await read();
    assert.equal(usual.size, "70", "the page does not open on the home every page prices");
    // The keyboard's way, which the thumb's and the pointer's both end in.
    await page.locator("#home-m2").focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
    const moved = await read();
    const city = cityPage(payloads, "varna", sofiaDay(Date.now()), 90);
    assert.equal(moved.size, "90", "four steps right of 70 is not 90");
    assert.deepEqual(moved.sums, [
      euro(city.price.homePrice, "bg"),
      euro(city.loan.downPayment, "bg"),
      euro(city.loan.payment, "bg"),
      number(city.pay.years, 1, "bg"),
    ]);
    const sofia = cityPage(payloads, "sofiya", "", 90);
    assert.ok(
      moved.said.includes(euro(sofia.price.homePrice, "bg")),
      `the comparison still prices another home: «${moved.said.trim()}»`
    );
    // A listing's own size, which no step of the slider stops at.
    await page.locator("#home-size").fill("83");
    const listing = cityPage(payloads, "varna", sofiaDay(Date.now()), 83);
    assert.equal((await read()).sums[0], euro(listing.price.homePrice, "bg"));
    await page.locator("#home-size").fill("8");
    await page.locator("#home-size").blur();
    assert.match(await page.locator("#home-size-note").innerText(), /от 10 до 500/);
    assert.equal((await read()).sums[0], euro(listing.price.homePrice, "bg"), "8 кв. м was priced");
    // The two pages that take it from here, with nothing of the reader's on them.
    const ways = await page
      .locator("#home .sums a")
      .evaluateAll((all) => all.map((a) => a.getAttribute("href")));
    assert.deepEqual(ways, ["/sdelka/", "/credit/"]);
    assert.equal(new URL(page.url()).search + new URL(page.url()).hash, "", "the size is shared");
    assert.deepEqual(errors, []);
  }, "/market/varna/");
});

test(
  "a city page counts its област's people beside the other city's, with a source",
  { skip },
  async () => {
    const block = published("house_market_structure").population;
    await withApp(async (page, errors) => {
      await page.waitForFunction(LIVE);
      const drawn = await page.evaluate(() => ({
        row: [...document.querySelectorAll("#compare table.vs tbody tr")].at(-1).textContent,
        links: [...document.querySelectorAll("#compare a")].map((a) => a.getAttribute("href")),
        caption: document.querySelector("#pay table caption")?.textContent.trim() ?? "",
      }));
      // The English capital is the case the wording is built for: "Sofia region"
      // is this site's name for Софийска област, which is neither the count shown
      // nor the pay the years of pay are worked from.
      const count = block.series_by_region.sofiya.TOTAL[block.ref_period];
      assert.ok(drawn.row.includes(integer(count, "en")), `no count of Sofia's in «${drawn.row}»`);
      assert.match(drawn.row, /whole region/);
      assert.match(drawn.caption, /region's average: Sofia$/, `whose pay is «${drawn.caption}»`);
      for (const href of [block.source_url, block.api_url])
        assert.ok(drawn.links.includes(href), `the count is not linked to ${href}`);
      assert.deepEqual(errors, []);
    }, "/en/market/sofiya/");
  }
);

/** The published prices, with Варна's page read on another day of the newest year. */
function pricesOn(day, { newYear = false } = {}) {
  return {
    ...PRICES,
    cities: PRICES.cities.map((c) => {
      if (c.code !== "varna") return c;
      const last = c.historical.at(-1);
      const year = last.year + (newYear ? 1 : 0);
      const historical = newYear ? [...c.historical, { ...last, year }] : c.historical;
      return { ...c, historical, snapshot_date: `${day}.${year}` };
    }),
  };
}
const serving = (json) => (page) =>
  page.route("**/data/published/city_price.json", (route) => route.fulfill({ json }));

test("what sellers ask and what buyers paid stand side by side, each named", { skip }, async () => {
  // Two rises of one city's prices, a dozen points apart: met five screens
  // from each other, or with one unnamed, they read as a mistake.
  const housing = published("nsi_housing");
  const own = (block) => housing[block].cities.find((c) => c.code === "varna").value_pct;
  const [paid, sold] = [own("city_price_index_yoy"), own("city_deals_yoy")];
  // The figures over НСИ's own quarters, each with what it counts beside it.
  const counted = async (page) =>
    Object.fromEntries(
      await page
        .locator("#nsi .figure")
        .evaluateAll((all) =>
          all.map((el) => [
            /продадени|платени/.exec(el.querySelector(".what").innerText)?.[0],
            el.querySelector("b").innerText.trim(),
          ])
        )
    );
  await withApp(
    async (page, errors) => {
      await page.waitForFunction(LIVE);
      const cells = await page.locator("#now .two > div").evaluateAll((els) =>
        els.map((el) => ({
          name: el.querySelector("dt").textContent.trim(),
          value: el.querySelector(".v").textContent.trim(),
          top: Math.round(el.getBoundingClientRect().top),
          hrefs: [...el.querySelectorAll("a")].map((a) => a.href),
        }))
      );
      assert.equal(cells.length, 2);
      const [ask, buy] = cells;
      assert.match(ask.name, /в обявите/);
      assert.match(buy.name, /платените/);
      const { history } = cityPage({ cityPrice: PRICES }, "varna");
      assert.equal(ask.value, percentSigned(history.move.pct, 1, "bg"));
      assert.equal(buy.value, percentSigned(paid, 1, "bg"));
      assert.equal(ask.top, buy.top, "the two are not on one line on a phone");
      assert.ok(buy.hrefs[0].startsWith("https://"), "the paid change has no source");
      assert.equal((await counted(page)).продадени, percentSigned(sold, 1, "bg"));
      assert.deepEqual(errors, []);
    },
    "/market/varna/",
    { viewport: { width: 390, height: 844 } },
    serving(pricesOn("15.10"))
  );
  // In January last year's page is a few days old, so the two are not a pair:
  // the change stands alone and НСИ's year is with the sales.
  await withApp(
    async (page, errors) => {
      await page.waitForFunction(LIVE);
      assert.equal(await page.locator("#now .two").count(), 0);
      assert.equal(await page.locator("#now .move").count(), 1);
      assert.equal((await counted(page)).платени, percentSigned(paid, 1, "bg"));
      assert.deepEqual(errors, []);
    },
    "/market/varna/",
    {},
    serving(pricesOn("7.1", { newYear: true }))
  );
  // НСИ follow six cities, and the rest keep the one change they can carry.
  await withApp(async (page, errors) => {
    await page.waitForFunction(LIVE);
    assert.equal(await page.locator("#now .two").count(), 0);
    assert.match(await page.locator("#now .move").innerText(), /€ спрямо \d{4}.*%/s);
    assert.deepEqual(errors, []);
  }, "/market/shumen/");
});

test("a city whose price rests on few districts says so beside the price", { skip }, async () => {
  // Eight districts say what is asked today and not what a year did, so the page
  // prints no change and says why. The note is on the pages that need it alone.
  const thin = PRICES.cities.reduce((few, c) => (c.n_districts < few.n_districts ? c : few));
  assert.ok(thin.n_districts <= 10, "no city rests on few districts now: stage one");
  for (const [path, want] of [
    [`/market/${thin.code}/`, new RegExp(`\\b${thin.n_districts}\\b`)],
    ["/market/varna/", null],
  ]) {
    await withApp(async (page, errors) => {
      await page.waitForFunction(LIVE);
      const notes = await page.locator("#now .say .few").allTextContents();
      assert.equal(notes.length, want ? 1 : 0, `${path} carries ${notes.length} such notes`);
      if (want) {
        assert.match(notes[0], want, `«${notes[0].trim()}» does not say how few`);
        const now = await page.locator("#now .say").innerText();
        assert.doesNotMatch(now, /[+−]\d/, `${path} prints a change on few districts: ${now}`);
      }
      assert.deepEqual(errors, []);
    }, path);
  }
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
    assert.match(
      await page.locator("#compare .said").textContent(),
      /в Пловдив/,
      "the sentence over the table is still about another city"
    );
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
      const href = await page.locator("#home .cta a").getAttribute("href");
      assert.equal(href, "/?city=burgas#q-home-h", "the link names something besides the city");
      await page.locator("#home .cta a").click();
      await page.waitForFunction(() => document.querySelector("#app[data-live] #region-select"));
      assert.equal(await page.locator("#region-select").inputValue(), "burgas");
      assert.equal(new URL(page.url()).search, "", "the city stayed in the address");
      // Pressed under one home's payment, it opens on the card that works out a
      // home. At the top of the calculator the answer is about a life's prices.
      const card = await page.locator("#q-home-h").evaluate((h) => h.getBoundingClientRect().top);
      assert.ok(card > -1 && card < 700, `the home card is ${Math.round(card)}px from the top`);
      const kept = await page.evaluate(() => localStorage.getItem("vyarno_region"));
      assert.equal(kept, null, "following the link was stored as the reader's choice");
      assert.deepEqual(errors, []);
    }, "/market/burgas/");
  }
);

test.after(shutdown);
