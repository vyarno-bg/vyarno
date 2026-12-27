#!/usr/bin/env node
/**
 * `/naem-ili-pokupka/` in a browser.
 *
 * `verify_rent_or_buy.mjs` holds the arithmetic of the two paths and
 * `verify_view_rentbuy.mjs` which figure goes into which. What neither can see
 * is the page between the boxes and the answer: a box bound to the wrong
 * argument, or a sum drawn from the other path, computes correctly in node and
 * tells a household the opposite of what its numbers say. So each case types
 * what a reader types and holds the page to the view fed the same inputs.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { published } from "./published-payload.mjs";
import {
  rentBuyBasis,
  rentBuyExample,
  rentBuyPanel,
  rentBuyPast,
} from "../src/lib/view/rentbuy.js";
import { loanRate } from "../src/lib/view/loan.js";
import { newestHousing } from "../src/lib/view/market.js";
import { sofiaDay } from "../src/lib/view/freshness.js";
import { COPY, HOME, t } from "../src/lib/content.js";
import { euro, percentSigned } from "../src/lib/format.js";

const PATH = { bg: "/naem-ili-pokupka/", en: "/en/naem-ili-pokupka/" };
const today = sofiaDay(Date.now());
const basis = rentBuyBasis(published("mortgage"), published("credit"), today);

/** The household the page is told about, as the view takes it. */
const asked = (over = {}) => ({
  rent: 650,
  price: 150000,
  own: 30000,
  rate: loanRate(null, basis.rate.value),
  termYears: HOME.termDefaultYears,
  years: 10,
  pricePct: 0,
  rentPct: 0,
  upkeep: null,
  savePct: null,
  commissionPct: null,
  limits: basis.limits,
  day: today,
  ...over,
});

async function type(page, { rent = "650", price = "150000", own = "30000" } = {}) {
  await page.fill("#rbRent", rent);
  await page.fill("#rbPrice", price);
  await page.fill("#rbOwn", own);
}

const clean = (text) => text.replace(/\s+/g, " ").trim();
const cells = (page) =>
  page
    .locator(".two-paths tbody tr")
    .evaluateAll((rows) =>
      rows.map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent.trim()))
    );

/** The table the view says the page should be showing. */
const wanted = (panel, lang) => [
  [euro(panel.renting.has, lang), euro(panel.buying.has, lang)],
  ["–", euro(panel.buying.home, lang)],
  ["–", euro(-panel.buying.owed, lang)],
  [euro(panel.renting.has, lang), euro(panel.buying.keeps, lang)],
  [euro(panel.renting.paid, lang), euro(panel.buying.paid, lang)],
];

for (const lang of ["bg", "en"]) {
  test(`the page opens on a named example over empty boxes (${lang})`, { skip }, async () => {
    await withApp(async (page, errors) => {
      for (const id of ["rbRent", "rbPrice", "rbOwn", "rbUpkeep", "rbSave", "rbBroker"]) {
        assert.equal(await page.inputValue(`#${id}`), "", `#${id} opens with a figure in it`);
      }
      const example = rentBuyExample(housing(), basis);
      const panel = rentBuyPanel(asked(example));
      const said = clean(await page.locator(".eg").innerText());
      assert.match(said, lang === "bg" ? /^Пример/ : /^Example/);
      assert.ok(said.includes(clean(euro(example.price, lang))), said);
      // The rent decides the answer and is ours, so it is said before the answer.
      assert.ok(said.includes(clean(euro(example.rent, lang))), said);
      assert.deepEqual(await cells(page), wanted(panel, lang));

      // A reader who has typed two of the three sees the example's answer in
      // the biggest type on the page: what is missing is said above it, and
      // before the word that it is an example.
      await page.fill("#rbRent", "500");
      await page.fill("#rbPrice", "100000");
      await page.waitForTimeout(200);
      const [need, eg] = await Promise.all(
        [".need", ".eg"].map((sel) => page.locator(sel).boundingBox())
      );
      assert.ok(need && need.y + need.height <= eg.y, `${lang}: what is missing is not said first`);
      assert.deepEqual(await page.locator(".need a").allInnerTexts(), [t(COPY.rbNeedOwn, lang)]);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, PATH[lang]);
  });

  test(
    `three typed boxes replace the example with the reader's own (${lang})`,
    { skip },
    async () => {
      await withApp(async (page, errors) => {
        await type(page);
        assert.equal(await page.locator(".eg").count(), 0, "the example is still named");
        const panel = rentBuyPanel(asked());
        assert.deepEqual(await cells(page), wanted(panel, lang));
        const head = page.locator(".verdict .head");
        assert.match(await head.innerText(), new RegExp(`\\b${panel.crossings[0].year}\\b`));

        // A step is the same household at another price path, and it moves the
        // answer, the table and the slider together.
        await page.click(".step >> nth=0");
        const falls = rentBuyPanel(asked({ pricePct: panel.steps[0].pct }));
        assert.match(await head.innerText(), new RegExp(`\\b${falls.crossings[0].year}\\b`));
        assert.deepEqual(await cells(page), wanted(falls, lang));
        assert.equal(await page.inputValue("#rbPrices"), String(panel.steps[0].pct));
        assert.equal(await page.locator(".step[aria-pressed=true]").count(), 1);

        // The lines under the tool add up to the difference between the two.
        const sum = rentBuyPanel(asked({ pricePct: panel.steps[0].pct }));
        assert.deepEqual(
          (await page.locator("#why tbody tr td").allTextContents()).map(clean),
          sum.lines.map((l) => clean((l.eur > 0 ? "+" : "") + euro(l.eur, lang)))
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      }, PATH[lang]);
    }
  );
}

test(
  "the boxes under the first four reach the path each of them belongs to",
  { skip },
  async () => {
    await withApp(async (page) => {
      await type(page);
      await page.fill("#rbYears", "7");
      await page.fill("#rbTerm", "20");
      await page.fill("#rbRate", "3,1");
      await page.fill("#rbUpkeep", "900");
      await page.fill("#rbBroker", "2");
      // The official average, one tap, and it is the figure that goes in.
      await page.locator(".finer .put").click();
      assert.equal(await page.inputValue("#rbSave"), String(basis.deposit.value).replace(".", ","));
      // A drag of the second slider is the rents' and not the prices'.
      await page.locator("#rbRents").fill("4");
      const panel = rentBuyPanel(
        asked({
          years: 7,
          termYears: 20,
          rate: loanRate(3.1, basis.rate.value),
          upkeep: 900,
          commissionPct: 2,
          savePct: basis.deposit.value,
          rentPct: 4,
        })
      );
      assert.deepEqual(await cells(page), wanted(panel, "bg"));
      const lacks = await page.locator(".lacks").innerText();
      assert.doesNotMatch(lacks, /ремонтите/, "typed upkeep is still said to be left out");
      // What no box here takes is said beside the answer whatever is filled in.
      assert.match(lacks, /продадеш/);
      // Back to the average, and the box says so.
      await page.locator(".loan > .put").click();
      assert.equal(await page.inputValue("#rbRate"), String(basis.rate.value).replace(".", ","));
    }, PATH.bg);
  }
);

test("what really happened is offered beside each slider and puts it there", { skip }, async () => {
  await withApp(async (page) => {
    const past = rentBuyPast(housing(), published("hicp_categories"));
    const chips = page.locator(".assume").first().locator(".chip b");
    const rows = [...past.prices, past.fall];
    assert.deepEqual(
      (await chips.allTextContents()).map(clean),
      rows.map((row) => clean(percentSigned(Math.round(row.pct), 0, "bg")))
    );
    await chips.nth(1).click();
    assert.equal(await page.inputValue("#rbPrices"), String(Math.round(rows[1].pct)));
    assert.ok((await page.locator(".assume a").first().getAttribute("href")) === "#past");
    // The way back is under the slider's own zero.
    await page.locator(".assume").first().locator(".ends button").click();
    assert.equal(await page.inputValue("#rbPrices"), "0");
  }, PATH.bg);
});

test("without the price index no table is drawn and no link leads to it", { skip }, async () => {
  await withApp(
    async (page) => {
      assert.equal(await page.locator("#past").count(), 0, "a table with a heading and no rows");
      // The example is a published home, so the answer waits for the boxes.
      await type(page);
      const links = page.locator(".assume a");
      assert.ok((await links.count()) > 0, "the rents have their own file, and went with it");
      for (const href of await links.evaluateAll((all) => all.map((a) => a.getAttribute("href"))))
        assert.match(href, /^https:/, "a link to a place that is not on the page");
    },
    PATH.bg,
    {},
    (page) => page.route("**/data/published/house_market.json", (r) => r.fulfill({ status: 404 }))
  );
});

test("the chart reads by keyboard, and says what the year table says", { skip }, async () => {
  await withApp(async (page) => {
    await type(page);
    await page.locator(".years > summary").click();
    const rows = (await page.locator(".years tbody tr").allInnerTexts()).map(clean);
    assert.equal(rows.length, 11);
    await page.locator(".chart svg.pane").focus();
    await page.keyboard.press("End");
    await page.keyboard.press("ArrowLeft");
    const read = clean(await page.locator(".chart .readout").innerText());
    const nine = rentBuyPanel(asked()).months[9 * 12];
    for (const value of [nine.renterHas, nine.buyerHas]) {
      const figure = clean(euro(value, "bg"));
      assert.ok(read.includes(figure), `«${read}» does not carry ${figure}`);
      assert.ok(rows[9].includes(figure), `«${rows[9]}» does not carry ${figure}`);
    }
  }, PATH.bg);
});

test("nothing a reader types leaves the tab", { skip }, async () => {
  const sent = [];
  await withApp(
    async (page) => {
      const before = page.url();
      sent.length = 0;
      await type(page, { rent: "65107", price: "150007", own: "30009" });
      await page.click(".step >> nth=2");
      assert.equal(page.url(), before);
      const kept = await page.evaluate(() =>
        JSON.stringify([{ ...localStorage }, { ...sessionStorage }])
      );
      const links = await page.locator("a").evaluateAll((all) => all.map((a) => a.href).join(" "));
      for (const figure of ["65107", "150007", "30009"]) {
        assert.ok(!kept.includes(figure), "a typed figure is in the browser's storage");
        assert.ok(!links.includes(figure), "a typed figure is in a link");
        assert.ok(
          !sent.some((url) => url.includes(figure)),
          "a typed figure went out in a request"
        );
      }
    },
    PATH.bg,
    {},
    (page) => page.on("request", (r) => sent.push(`${r.url()} ${r.postData() ?? ""}`))
  );
});

for (const [width, height] of [
  [390, 844],
  [1440, 900],
  [1920, 1080],
]) {
  test(`the answer is on the first screen at ${width}`, { skip }, async () => {
    for (const lang of ["bg", "en"]) {
      await withApp(
        async (page) => {
          const box = await page.locator(".verdict .head").boundingBox();
          // The phone's tab bar covers the foot of the window.
          const covered = width < 960 ? 62 : 0;
          assert.ok(
            box.y + box.height <= height - covered,
            `${lang}: the answer ends at ${Math.round(box.y + box.height)}px of ${height}px`
          );
        },
        PATH[lang],
        { viewport: { width, height } }
      );
    }
  });
}

test("a filled page scrolls sideways on no phone and no narrow desk", { skip }, async () => {
  for (const [width, lang] of [
    [320, "bg"],
    [390, "en"],
    [768, "bg"],
    [1024, "en"],
  ]) {
    await withApp(
      async (page) => {
        await type(page, { rent: "12345", price: "1250000", own: "900000" });
        await page.click(".step >> nth=0");
        const over = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth
        );
        assert.equal(over, 0, `${lang} at ${width}px is ${over}px too wide`);
        // The table and the picture beside it, never one over the other.
        const table = await page.locator(".two-paths").boundingBox();
        const chart = await page.locator("figure.chart").boundingBox();
        assert.ok(
          chart.x >= table.x + table.width - 1 || chart.y >= table.y + table.height - 1,
          `${lang} at ${width}px draws the chart over the table`
        );
      },
      PATH[lang],
      { viewport: { width, height: 900 } }
    );
  }
});

/** The market the page reads its example and its past from, НСИ's newest quarter in it. */
const housing = () => newestHousing(published("house_market"), published("nsi_housing"));

test.after(shutdown);
