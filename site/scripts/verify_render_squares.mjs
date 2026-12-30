#!/usr/bin/env node
/**
 * `/kvadrati/` as a reader meets it: a sum in, square metres out, and the sum
 * staying where it was typed.
 *
 * The figures are recomputed here from the published payload by the one
 * division the page claims to do, so the page and this file agree only if both
 * read the same price for the same city.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { READY, shutdown, skip, withApp } from "./render-harness.mjs";
import { published } from "./published-payload.mjs";

const PRICE = new Map(
  published("city_price").cities.map((city) => [city.code, city.eur_per_m2_median])
);
const squares = (sum) =>
  [...PRICE].map(([code, price]) => [code, String(Math.floor(sum / price))]).sort();
const inSofia = (sum) => Math.floor(sum / PRICE.get("sofiya"));

test.after(shutdown);

const URL = "/kvadrati/";
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

/** What the map prints, what each of its links says, and the list under it. */
const read = () => ({
  figures: [...document.querySelectorAll(".country .figure:not(.none) .mono")].map((el) =>
    el.textContent.trim()
  ),
  links: [...document.querySelectorAll(".country svg a")]
    .map((a) => [a.dataset.code, /: (\S+)/.exec(a.getAttribute("aria-label"))[1]])
    .sort(),
  list: [...document.querySelectorAll("#cities ol a")].map((a) => [
    a.getAttribute("href").split("/").at(-2),
    /^\d+/.exec(a.querySelector(".m2").textContent)[0],
  ]),
  said: document.querySelector(".said").innerText.replace(/\s+/g, " "),
});

test("a budget worked out on / buys as many metres there as here", { skip }, async () => {
  // Rounded to the nearest there and down here, the same sum was a square metre
  // more on the page that worked it out.
  const read = (page) =>
    page.locator(".q-home .r-row").evaluate((row) => {
      const said = row.innerText.replace(/\s+/g, " ");
      const [, price] = /жилище до ([\d ]+) €/.exec(said);
      return [Number(price.replaceAll(" ", "")), Number(/(\d+) кв\. м/.exec(said)[1])];
    });
  await withApp(async (page) => {
    // Walked up in steps that buy a tenth of a square metre, until three sums
    // round apart: a fixed list of pays can all land in the lower half of a
    // metre at one rate, and then proves nothing at the next.
    let apart = 0;
    for (let pay = 1300; apart < 3 && pay < 2300; pay += 3) {
      await page.fill("#inSalary", String(pay));
      const [price, metres] = await read(page);
      const exact = price / PRICE.get("varna");
      assert.equal(metres, Math.floor(exact), `${price} € on a pay of ${pay}`);
      if (Math.round(exact) !== metres) apart += 1;
    }
    assert.equal(apart, 3, "no sum rounds apart the two ways, so nothing is tested");
  }, "/?city=varna");
});

test("the map, its links and the list all answer the sum in the box", { skip }, async () => {
  await withApp(async (page, errors) => {
    const box = page.locator("#sqrSum");
    assert.equal(await box.inputValue(), "", "the box opens on a figure nobody typed");
    const opened = await page.evaluate(read);
    assert.ok(
      opened.said.startsWith(`Пример за 100 000 €: от ${inSofia(100_000)} кв. м в София до`)
    );
    assert.deepEqual(opened.links, squares(100_000));

    await box.fill("85 000");
    const typed = await page.evaluate(read);
    assert.ok(
      typed.said.startsWith(`За 85 000 €: от ${inSofia(85_000)} кв. м в София`),
      typed.said
    );
    assert.deepEqual(typed.links, squares(85_000));
    assert.deepEqual([...typed.list].sort(), squares(85_000));
    assert.deepEqual(
      [...typed.figures].sort(),
      squares(85_000)
        .map(([, m2]) => m2)
        .sort()
    );
    const order = typed.list.map(([, m2]) => Number(m2));
    assert.deepEqual(
      order,
      [...order].sort((a, b) => b - a),
      "the list is out of order"
    );

    // One tap, and the box says which sum the page is now for.
    const quick = page.locator(".quick button", { hasText: "150 000" });
    await quick.click();
    assert.equal(await quick.getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator('.quick [aria-pressed="true"]').count(), 1);
    assert.deepEqual((await page.evaluate(read)).links, squares(150_000));
    assert.deepEqual(errors, [], errors.join(" | "));
  }, URL);
});

test("the box, the answer and the whole country fit a phone's first screen", { skip }, async () => {
  for (const path of [URL, `/en${URL}`]) {
    await withApp(
      async (page) => {
        const at = await page.evaluate(() => {
          const bottom = (sel) => document.querySelector(sel).getBoundingClientRect().bottom;
          return {
            map: bottom(".country svg"),
            said: bottom(".said"),
            box: bottom("#sqrSum"),
            bar: document.querySelector("nav.routes").getBoundingClientRect().top,
          };
        });
        assert.ok(at.box < at.said && at.said < at.map, `${path} is out of order`);
        assert.ok(at.map <= at.bar, `${path}: the map ends at ${at.map}, the tab bar is ${at.bar}`);
      },
      path,
      PHONE
    );
  }
});

test(
  "a box the page cannot use says so, and the map goes back to the example",
  { skip },
  async () => {
    await withApp(async (page) => {
      const box = page.locator("#sqrSum");
      for (const [typed, says] of [
        ["много", /Тук трябва число/],
        ["6000000", /Сметката стига до 5 000 000 €/],
      ]) {
        await box.fill(typed);
        const note = (await page.locator("#sqrSum-note").innerText()).replace(/\s+/g, " ");
        assert.match(note, says);
        assert.equal(await box.getAttribute("aria-invalid"), "true");
        assert.match((await page.evaluate(read)).said, /^Пример за 100 000 €/);
      }
      await box.fill("");
      assert.equal(await page.locator("#sqrSum-note").innerText(), "", "an empty box is told off");
    }, URL);
  }
);

test("a reader's own city is outlined, counted and marked in the list", { skip }, async () => {
  await withApp(async (page) => {
    const ring = page.locator(".country .ring");
    assert.equal(await ring.count(), 0);
    await page.locator("#sqrTown").selectOption("ruse");
    assert.equal(await ring.count(), 1);
    assert.equal(
      await ring.getAttribute("d"),
      await page.locator('.country a[data-code="ruse"] .land').getAttribute("d")
    );
    const own = Number(squares(100_000).find(([code]) => code === "ruse")[1]);
    const than = (test) => squares(100_000).filter(([, m2]) => test(Number(m2))).length;
    const says = (await page.locator(".mine").innerText()).replace(/\s+/g, " ");
    assert.equal(
      says,
      `${own} кв. м в Русе. Повече е в ${than((m2) => m2 > own)} града, ` +
        `по-малко в ${than((m2) => m2 < own)}.`
    );
    assert.match(await page.locator("#cities .own a").getAttribute("href"), /\/market\/ruse\/$/);
  }, URL);
});

test("the sum reaches no address, no request and no storage", { skip }, async () => {
  await withApp(async (page) => {
    const asked = [];
    page.on("request", (r) => asked.push(`${r.url()} ${r.postData() ?? ""}`));
    await page.locator("#sqrSum").fill("87654");
    await page.waitForTimeout(400);
    assert.match((await page.evaluate(read)).said, /87 654/, "the sum was not taken");
    const kept = await page.evaluate(() =>
      JSON.stringify([{ ...localStorage }, { ...sessionStorage }])
    );
    for (const place of [page.url(), kept, ...asked]) {
      assert.doesNotMatch(place, /87.?654/, "the sum left the tab");
    }
  }, URL);
});

test("what was typed before the page was ready is still in the box after", { skip }, async () => {
  let free;
  const held = new Promise((done) => (free = done));
  await withApp(
    async (page) => {
      await page.locator("#sqrSum").pressSequentially("85000");
      assert.equal(await page.locator("#app[data-live]").count(), 0, "the page was not held");
      // The box keeps what goes in it; a button that cannot answer says so.
      assert.ok((await page.locator("main button").count()) > 0);
      assert.equal(await page.locator("main button:enabled").count(), 0, "a press would be lost");
      free();
      await page.waitForFunction(READY[URL]);
      assert.equal(await page.locator("#sqrSum").inputValue(), "85000");
      assert.match((await page.evaluate(read)).said, /^За 85 000 €/);
      // And the reader is still in it, so the next digit goes where the last did.
      assert.equal(await page.evaluate(() => document.activeElement.id), "sqrSum");
      await page.keyboard.type("0");
      assert.equal(await page.locator("#sqrSum").inputValue(), "850000");
    },
    // An address the harness has no predicate for, so it hands the page over as
    // served instead of waiting for the bundle this test is holding back.
    `${URL}index.html`,
    {},
    async (page) => {
      await page.route("**/data/published/city_price.json*", async (route) => {
        await held;
        await route.continue();
      });
    }
  );
});

test(
  "with no script the page is its example, whole, and offers no dead control",
  { skip },
  async () => {
    await withApp(
      async (page) => {
        const seen = await page.evaluate(read);
        assert.match(seen.said, /^Пример за 100 000 €/);
        assert.deepEqual(seen.links, squares(100_000));
        assert.equal(seen.list.length, PRICE.size);
        for (const control of ["#sqrSum", ".quick", "#sqrTown", ".hand"]) {
          assert.equal(await page.locator(`${control}:visible`).count(), 0, `${control} is drawn`);
        }
        assert.match(await page.locator(".nojs").innerText(), /има нужда от JavaScript/);
      },
      URL,
      { javaScriptEnabled: false }
    );
  }
);
