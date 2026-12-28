/**
 * `/inflacia/` in a browser: a sum, a year, and what may leave the page.
 *
 * Which reading answers which year is `verify_view_oldmoney.mjs`. What only a
 * browser can see is that the three ways of choosing a year move one answer,
 * that a served page already answers, and that the year goes with what is sent.
 * That the sum does not is `verify_render_sheet.mjs`'s, for every page.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { published } from "./published-payload.mjs";
import {
  ROUND_SUM,
  oldMoney,
  oldMoneyYears,
  openingYear,
  rememberedFor,
} from "../src/lib/view/oldmoney.js";
import { euro } from "../src/lib/format.js";

const HEADLINE = published("hicp_headline");
const PAYLOADS = {
  hicpHeadline: HEADLINE,
  euCompare: published("eu_compare"),
  cityPrice: published("city_price"),
  sectorSalary: published("sector_salary"),
};
const YEARS = oldMoneyYears(HEADLINE);
const OPENS = openingYear(YEARS);
const noData = skip || (!YEARS.length && "no hicp_headline.json with December readings");

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const big = (page) => page.locator(".answer .figure strong").innerText();
const answer = (sum, year, lang = "bg") => euro(oldMoney(HEADLINE, sum, year).now, lang);
test("the served page answers for the round sum, and offers no box", { skip: noData }, async () => {
  for (const [path, lang] of [
    ["/inflacia/", "bg"],
    ["/en/inflacia/", "en"],
  ]) {
    await withApp(
      async (page) => {
        assert.equal(await big(page), answer(ROUND_SUM, OPENS, lang));
        assert.equal(await page.locator("main :is(input, select, button):visible").count(), 0);
        // Every year is there to read without a script to pick one.
        assert.equal(await page.locator("#how tbody tr").count(), YEARS.length);
      },
      path,
      { javaScriptEnabled: false }
    );
  }
});

test(
  "a sum typed is answered both ways, in the money the box names",
  { skip: noData },
  async () => {
    await withApp(async (page, errors) => {
      const sum = page.getByLabel("Сума в евро");
      const aid = page.locator(".answer .eg");
      assert.equal(await sum.inputValue(), "", "the box opened with somebody's sum in it");
      assert.match(await aid.innerText(), /^Пример: 100\s€/);
      const stands = () => page.locator(".answer").evaluate((el) => el.offsetTop);
      const before = await stands();

      await sum.fill("300");
      const mine = oldMoney(HEADLINE, 300, OPENS);
      assert.equal(await big(page), euro(mine.now, "bg"));
      assert.equal(await aid.count(), 0, "the example outlived the sum typed");
      assert.equal(await stands(), before, "the answer moved under the thumb that typed");
      const said = await page.locator(".answer").innerText();
      assert.ok(said.includes(euro(mine.then, "bg")), said);
      // Reminded in leva, a reader wonders which of the two sums to type.
      assert.doesNotMatch(await page.locator(".tool").innerText(), /лв|лев/i);

      // Not a number: the box says so and the round sum's answer comes back
      // under its own label, rather than an answer to a sum nobody typed.
      await sum.fill("сто");
      assert.equal(await sum.getAttribute("aria-invalid"), "true");
      assert.match(await aid.innerText(), /^Пример: 100\s€/);
      assert.equal(await big(page), answer(ROUND_SUM, OPENS));
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/inflacia/");
  }
);

test(
  "the list, a tap on a bar and a sideways drag choose the same year",
  { skip: noData },
  async () => {
    await withApp(
      async (page, errors) => {
        const chosen = async (year, how) => {
          assert.equal(await page.locator("#omYear").inputValue(), String(year), how);
          assert.equal(await big(page), answer(ROUND_SUM, year), how);
          assert.equal(await page.locator("#beside h2").innerText(), `${year} г. и сега`, how);
          assert.equal(await page.locator("#how tr.mark th").textContent(), String(year), how);
          assert.equal(await page.locator(".pane .bar.on").count(), 1, how);
        };
        await chosen(OPENS, "as it opens");
        await page.selectOption("#omYear", String(YEARS[0]));
        await chosen(YEARS[0], "from the list");

        const pane = page.locator(".path .pane");
        await pane.scrollIntoViewIfNeeded();
        for (const i of [0, 12, YEARS.length - 1]) {
          const box = await pane.boundingBox();
          await page.touchscreen.tap(
            box.x + (box.width * (i + 0.5)) / YEARS.length,
            box.y + box.height / 3
          );
          await chosen(YEARS[i], `a tap on bar ${i}`);
        }

        const { x, y, width, height } = await pane.boundingBox();
        const at = (i) => x + (width * (i + 0.5)) / YEARS.length;
        await page.mouse.move(at(20), y + height / 2);
        await page.mouse.down();
        await page.mouse.move(at(15), y + height / 2, { steps: 4 });
        await chosen(YEARS[15], "mid-drag");
        await page.mouse.up();
        await page.mouse.move(at(3), y + height / 2);
        await chosen(YEARS[15], "a pointer passing over after the drag");
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/inflacia/",
      PHONE
    );
  }
);

test(
  "the chosen year's figure is written over the columns and inside the plot, for every year",
  { skip: noData },
  async () => {
    // On a phone it is as wide as five of them, and at either end of the run it
    // has to stop at the plot's edge: 2024's lay across 2020 and 2021.
    for (const width of [320, 390, 1024]) {
      await withApp(
        async (page, errors) => {
          for (const year of YEARS) {
            await page.selectOption("#omYear", String(year));
            const at = await page.locator(".path").evaluate((path) => {
              const tip = path.querySelector(".tip").getBoundingClientRect();
              const plot = path.querySelector(".pane").getBoundingClientRect();
              const on = [...path.querySelectorAll(".bar")].filter((bar) => {
                const { left, right, top } = bar.getBoundingClientRect();
                return left < tip.right && right > tip.left && top < tip.bottom;
              });
              return { on: on.length, out: tip.left < plot.left - 1 || tip.right > plot.right + 1 };
            });
            assert.deepEqual(at, { on: 0, out: false }, `${year} at ${width}px`);
          }
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        "/inflacia/",
        { viewport: { width, height: 844 } }
      );
    }
  }
);

test(
  "beside the year stand only the things that year has a figure for",
  { skip: noData },
  async () => {
    const held = (year, city = "") => rememberedFor(PAYLOADS, year, city, "bg");
    const drawn = (home) => [home.then, home.now].map((x) => euro(x, "bg"));
    await withApp(async (page, errors) => {
      const things = page.locator("#beside article");
      const home = things.filter({ hasText: "Квадратен метър" });
      const cities = home.locator("select");
      const figures = () => home.locator(".move b").allInnerTexts();

      for (const year of [YEARS[0], OPENS, YEARS.at(-1)]) {
        await page.selectOption("#omYear", String(year));
        const beside = held(year);
        const count = [beside.pay, beside.home, ...beside.everyday].filter(Boolean).length;
        assert.equal(await things.count(), count, `${year}: a thing with no figure, or one short`);
        assert.equal(
          (await cities.count()) ? await cities.locator("option").count() : 1,
          beside.cities.length,
          `${year}: the cities offered are not the ones with a price that year`
        );
      }
      const other = held(YEARS.at(-1)).cities.at(-1).code;
      const aloud = home.locator('[aria-live="polite"]');
      const heard = await aloud.innerText();
      await cities.selectOption(other);
      assert.notEqual(await aloud.innerText(), heard, "a city picked says nothing aloud");
      assert.deepEqual(await figures(), drawn(held(YEARS.at(-1), other).home));
      // The city is this page's question. The calculator's own is an answer the
      // reader gave there, and looking at Varna's prices here does not move it.
      assert.equal(await page.evaluate(() => localStorage.getItem("vyarno_region")), null);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/inflacia/");
  }
);

test(
  "the year on the page goes with what is sent, picture and words",
  { skip: noData },
  async () => {
    await withApp(async (page, errors) => {
      await page.locator("#omSum").fill("7341");
      await page.locator(".hand .send").click();
      const picture = page.locator(".hand .panel img");
      const words = page.locator(".hand .panel .words");
      for (const year of [OPENS, YEARS[0]]) {
        const before = await picture.getAttribute("src");
        if (year !== OPENS) {
          await page.selectOption("#omYear", String(year));
          await page.waitForFunction(
            (src) => document.querySelector(".hand .panel img").src !== src,
            before
          );
        }
        assert.match(await words.innerText(), new RegExp(`https://vyarno\\.bg/inflacia/#${year}$`));
        assert.match(await picture.getAttribute("alt"), new RegExp(`${year}`));
      }
      assert.equal(await big(page), answer(7341, YEARS[0]));
      assert.doesNotMatch(page.url(), /7341/);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/inflacia/");
  }
);

test("the link that was sent opens on its year, in either language", { skip: noData }, async () => {
  const year = YEARS[3];
  await withApp(async (page, errors) => {
    await page.waitForFunction(() => "live" in document.getElementById("app").dataset);
    assert.equal(await big(page), answer(ROUND_SUM, year));

    // The switch is a page load, and what the reader had chosen goes with them.
    await page.locator("#omSum").fill("300");
    await page.selectOption("#omYear", String(YEARS[7]));
    await page.locator('header.site a[hreflang="en"]').click();
    await page.waitForURL("**/en/inflacia/**");
    await page.waitForFunction(() => document.querySelector("#app[data-live] #omSum"));
    assert.equal(await page.locator("#omSum").inputValue(), "300");
    assert.equal(await big(page), answer(300, YEARS[7], "en"));
    assert.deepEqual(errors, [], errors.join(" | "));
  }, `/inflacia/#${year}`);
});

test.after(shutdown);
