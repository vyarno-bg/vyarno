#!/usr/bin/env node
/**
 * The map as a reader meets it: whole with no script, under a thumb, under a
 * pointer and under the keyboard.
 *
 * `verify_map.mjs` holds the geometry and `verify_view_map.mjs` whose figure is
 * whose. What is left is what only a browser can answer: that a finger on a
 * figure lands on the област it is printed on, that no figure hides another,
 * and that naming an област does not move the map from under the pointer.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { priceMap, wageMap } from "../src/lib/view/map.js";
import { euro, integer } from "../src/lib/format.js";
import { buildPricedTowns } from "./priced-towns.mjs";
import { published } from "./published-payload.mjs";

const PAYLOADS = {
  cityPrice: published("city_price"),
  regionSalary: published("region_salary"),
  payroll: published("payroll"),
};
const PRICES = priceMap(PAYLOADS);
const WAGES = wageMap(PAYLOADS.regionSalary, await buildPricedTowns());

test.after(shutdown);

const PHONE = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };

/** Every figure on the map: whose it is, its box, and what lies under it. */
const figures = () =>
  [...document.querySelectorAll(".country .figure")]
    .filter((el) => el.checkVisibility())
    .map((el) => {
      const r = el.getBoundingClientRect();
      const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
      // The middle and eight places a careless tap lands, seven pixels out.
      const taps = [[0, 0]];
      for (let a = 0; a < 8; a += 1) {
        taps.push([7 * Math.cos((a * Math.PI) / 4), 7 * Math.sin((a * Math.PI) / 4)]);
      }
      return {
        text: el.textContent.replace(/\s+/g, " ").trim(),
        blank: el.classList.contains("none"),
        box: { left: r.left, right: r.right, top: r.top, bottom: r.bottom },
        lands: taps.map(
          ([dx, dy]) =>
            document.elementFromPoint(x + dx, y + dy)?.closest(".country [data-code]")?.dataset.code
        ),
      };
    });

test(
  "with no script the map is a drawing of real links, each naming its figure",
  { skip },
  async () => {
    for (const [path, lang] of [
      ["/market/", "bg"],
      ["/en/market/", "en"],
    ]) {
      await withApp(
        async (page) => {
          const links = await page.locator(".country svg a").evaluateAll((all) =>
            all.map((a) => ({
              code: a.dataset.code,
              href: a.getAttribute("href"),
              says: a.getAttribute("aria-label"),
              drawn: a.getBoundingClientRect().width > 10,
            }))
          );
          assert.equal(links.length, PRICES.count, `${path} draws ${links.length} links`);
          for (const row of PRICES.rows.filter((r) => r.value !== null)) {
            const link = links.find((l) => l.code === row.code);
            assert.equal(link?.href, `${lang === "en" ? "/en" : ""}${row.href}`);
            assert.ok(link.drawn, `${row.code} has no size`);
            const name = lang === "en" ? row.enName : row.bgName;
            assert.ok(link.says.startsWith(`${name}: `), link.says);
            assert.ok(link.says.includes(integer(row.value, lang)), link.says);
            if (row.change) assert.match(link.says, new RegExp(` ${row.change.since}(\\sг\\.)?$`));
          }
          // The област with no figure says why under the map, once.
          const shape = page.locator(".country svg g[data-code]");
          assert.equal(await shape.getAttribute("aria-hidden"), "true");
          const blank = await page.locator(".country .key .blank").innerText();
          assert.match(blank, lang === "en" ? /^Sofia region: has no/ : /^Софийска област: няма/);
        },
        path,
        { javaScriptEnabled: false }
      );
    }
  }
);

test(
  "/salary/ paints all 28 области, and a press opens the pay in the town it is on",
  { skip },
  async () => {
    await withApp(
      async (page) => {
        const says = await page
          .locator(".country svg [data-code]")
          .evaluateAll((all) => all.map((el) => [el.dataset.code, el.getAttribute("aria-label")]));
        assert.equal(says.length, 28);
        for (const row of WAGES.rows) {
          const mine = says.find(([code]) => code === row.code)?.[1] ?? "";
          assert.ok(mine.includes(euro(row.value, "bg")), `${row.code}: ${mine}`);
        }
        await page.locator('.country a[data-code="ruse"]').click();
        await page.waitForURL("**/market/ruse/#pay");
        const pay = page.locator("#pay");
        await pay.waitFor();
        assert.match(
          await pay.innerText(),
          /средна заплата на ръка струва жилище от \d+\sкв\.\sм в Русе/
        );
      },
      "/salary/",
      { viewport: { width: 1440, height: 900 } }
    );
  }
);

test(
  "on a phone every figure is on its own област, and a thumb near it lands there",
  { skip },
  async () => {
    await withApp(
      async (page) => {
        const shown = await page.evaluate(figures);
        assert.equal(shown.filter((f) => !f.blank).length, PRICES.count);
        for (const row of PRICES.rows.filter((r) => r.value !== null)) {
          const text = integer(row.value, "bg");
          const mine = shown.filter((f) => f.text.endsWith(text) && f.lands[0] === row.code);
          assert.equal(mine.length, 1, `${row.code}'s ${text} is not printed on it`);
          assert.deepEqual([...new Set(mine[0].lands)], [row.code], `taps near ${text} miss`);
        }
      },
      "/market/",
      PHONE
    );
  }
);

test("a finger is told the place and its figure, and goes on from the line", { skip }, async () => {
  const plovdiv = WAGES.rows.find((r) => r.code === "plovdiv");
  await withApp(
    async (page) => {
      const country = page.locator(".country");
      const line = country.locator(".now");
      const land = (code) => country.locator(`[data-code="${code}"] .land`);
      await land("plovdiv").scrollIntoViewIfNeeded();
      const top = () => country.locator("svg").evaluate((el) => el.getBoundingClientRect().top);
      const before = await top();
      await land("plovdiv").tap();
      const says = (await line.innerText()).replace(/\s+/g, " ");
      assert.match(says, new RegExp(`^Пловдив ${euro(plovdiv.value, "bg").replace(/\s/g, " ")} `));
      assert.match(page.url(), /\/salary\/$/, "a tap left the page it was made on");
      assert.equal(await top(), before, "the line moved the map from under the finger");
      // Софийска област has a wage and no town of its own, so no way on.
      // Tapped on its own figure, since София is in the middle of it.
      const at = await country.locator(".figure.around").boundingBox();
      await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2);
      assert.match(await line.innerText(), /^Софийска област/);
      assert.equal(await line.locator("a").count(), 0);
      await land("plovdiv").tap();
      await line.locator("a").tap();
      await page.waitForURL("**/market/plovdiv/#pay");
    },
    "/salary/",
    PHONE
  );
  // On /kvadrati/ the sum stays and the page answers for the town pressed.
  await withApp(
    async (page) => {
      await page.locator("#sqrSum").fill("110000");
      await page.locator('.country [data-code="plovdiv"] .land').tap();
      assert.equal(await page.locator("#sqrTown").inputValue(), "plovdiv");
      const town = PRICES.rows.find((r) => r.code === "plovdiv");
      const metres = `${integer(Math.round(110000 / town.value), "bg")} кв. м`;
      const flat = async (at) => (await page.locator(at).innerText()).replace(/\s+/g, " ");
      assert.ok((await flat(".mine")).startsWith(`${metres} в Пловдив.`), await flat(".mine"));
      assert.ok((await flat(".country .now")).startsWith(`Пловдив ${metres} `));
      assert.equal(await page.locator("#sqrSum").inputValue(), "110000");
      assert.match(page.url(), /\/kvadrati\/$/);
    },
    "/kvadrati/",
    PHONE
  );
});

test("no figure covers another, at any width the map is drawn at", { skip }, async () => {
  // The price and the wage are printed on different области, and a comma an
  // English figure carried was a digit too many beside София.
  const drawn = [
    ...[320, 360, 390, 768, 1024, 1100, 1440].map((width) => ["/market/", width]),
    ...[360, 1100].map((width) => ["/en/market/", width]),
    ...[360, 768, 1440].map((width) => ["/salary/", width]),
    ["/en/salary/", 360],
  ];
  for (const [path, width] of drawn) {
    await withApp(
      async (page) => {
        const all = (await page.evaluate(figures)).map((f) => ({ ...f.box, text: f.text }));
        for (const [i, a] of all.entries()) {
          for (const b of all.slice(i + 1)) {
            const apart =
              a.right <= b.left + 1 ||
              b.right <= a.left + 1 ||
              a.bottom <= b.top + 1 ||
              b.bottom <= a.top + 1;
            assert.ok(apart, `${path} at ${width}px: «${a.text}» covers «${b.text}»`);
          }
        }
        const sideways = await page.evaluate(() => document.documentElement.scrollWidth);
        assert.ok(sideways <= width, `${path} is ${sideways}px wide at ${width}px`);
      },
      path,
      { viewport: { width, height: 900 } }
    );
  }
});

test("a pointer names the област under it, and the map stays where it was", { skip }, async () => {
  for (const width of [1440, 1024]) {
    await withApp(
      async (page) => {
        const top = () =>
          page.locator(".country svg").evaluate((el) => el.getBoundingClientRect().top);
        const line = page.locator(".country .now");
        const [rest, before] = [await line.innerText(), await top()];
        for (const code of ["vidin", "sofia-oblast", "veliko-tarnovo"]) {
          const row = PRICES.rows.find((r) => r.code === code);
          await page.locator(`.country [data-code="${code}"] .land`).hover();
          assert.ok((await line.innerText()).startsWith(row.bgName), `${code} is not named`);
          assert.equal(await page.locator(".country .ring").count(), 1);
          assert.equal(await top(), before, `naming ${code} moved the map at ${width}px`);
        }
        await page.mouse.move(2, 2);
        assert.equal(await line.innerText(), rest);
      },
      "/market/",
      { viewport: { width, height: 900 } }
    );
  }
});

test("the map is one Tab stop, the arrows walk it and Enter opens the page", { skip }, async () => {
  await withApp(
    async (page) => {
      const stops = await page.locator('.country svg a:not([tabindex="-1"])').count();
      assert.equal(stops, 1, `${stops} области are Tab stops`);
      await page.locator('.country a[data-code="varna"]').focus();
      const at = () => page.evaluate(() => document.activeElement.dataset.code);
      await page.keyboard.press("ArrowDown");
      assert.equal(await at(), "burgas");
      await page.keyboard.press("ArrowLeft");
      assert.equal(await at(), "sliven");
      assert.match(await page.locator(".country .now").innerText(), /^Сливен/);
      assert.equal(await page.locator(".country .ring").count(), 1, "the focus is not drawn");
      // The stop follows, so Tab out and back returns to the same област.
      assert.equal(
        await page.locator('.country svg a:not([tabindex="-1"])').getAttribute("data-code"),
        "sliven"
      );
      await page.keyboard.press("Enter");
      await page.waitForURL("**/market/sliven/");
    },
    "/market/",
    { viewport: { width: 1440, height: 900 } }
  );
});
