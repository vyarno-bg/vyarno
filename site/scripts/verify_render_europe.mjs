#!/usr/bin/env node
/**
 * `/evropa/` in a browser: Bulgaria among the 27.
 *
 * Which cell feeds which figure, and the place it earns, is `view/europe.js`
 * (`verify_view_europe.mjs`). These hold what only the page can get wrong: it
 * prints the payload's figures and places, a phone shows the sentence and the
 * first tiles before the tab bar, every ranking names all its members and reads
 * by pointer and key, each file is the table beside it, and the one control
 * moves the column, the readout, the sentence and the file together.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { COPY, needsBuild, servedText, shipped, t } from "./render-dist.mjs";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { chartsRead, filesOffered } from "./render-figures.mjs";
import { published } from "./published-payload.mjs";
import {
  EU_FIGURES,
  euFigureText,
  euPeriodText,
  euRanking,
  europeFirstScreen,
  minimumWageAgainstLaw,
} from "../src/lib/view/europe.js";
import { euro, number, ordinalDay } from "../src/lib/format.js";

test.after(shutdown);

const EU = published("eu_compare");
const noData = skip || (!EU && "no eu_compare.json");
const PHONE = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };
const routeOf = (lang) => (lang === "en" ? "/en/evropa/" : "/evropa/");

const placeText = (r, lang) =>
  t(COPY.euPlace, lang, { rank: ordinalDay(r.bg.rank, lang), of: r.of });
/**
 * What first place is, per figure. A place with no direction is the misreading
 * this page invites: «2-ро място» on inflation reads as a medal, «27-мо» on
 * prices as a loss, and both are the dearest-first order.
 */
const BY = {
  price_level: COPY.euByPriceLevel,
  net_earnings: COPY.euByNetEarnings,
  minimum_wage: COPY.euByMinimumWage,
  inflation: COPY.euByInflation,
  unemployment: COPY.euByUnemployment,
  gdp_per_head: COPY.euByGdp,
};
const placeByText = (r, lang) =>
  t(COPY.euPlaceBy, lang, { place: placeText(r, lang), by: BY[r.key][lang] });
const geoName = (code, lang) => COPY[`geo${code}`][lang];

/** One space for any run of them, no-break ones included, as `words` leaves it. */
const flat = (text) => text.replace(/\s+/g, " ");
/**
 * Served markup as the words a reader gets: comments, tags and runs of space
 * gone. Comments are taken out until none is left, because one pass can leave
 * the two halves of another standing side by side, and with nothing in their
 * place, because Svelte's markers sit inside a figure («63,2<!---->%»).
 */
const words = (html) => {
  let text = html;
  for (let before = ""; before !== text;) {
    before = text;
    text = text.replace(/<!--[\s\S]*?-->/g, "");
  }
  return flat(text.replace(/<[^>]+>/g, " "));
};

test(
  "the served page prints the payload's figures and places, and names who is missing",
  { skip: needsBuild || (!EU && "no eu_compare.json") },
  async () => {
    const eu = await shipped("eu_compare");
    const first = europeFirstScreen(eu);
    for (const lang of ["bg", "en"]) {
      const html = await servedText(...(lang === "en" ? ["en"] : []), "evropa", "index.html");
      const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
      const lead = words(/<p class="lead[^"]*">([\s\S]*?)<\/p>/.exec(main)?.[1] ?? "");
      for (const said of [
        euFigureText("price_level", first.prices.value, lang),
        `${number(first.pay.value, 1, lang)}%`,
        euPeriodText(first.prices.period, lang),
      ]) {
        assert.ok(lead.includes(flat(said)), `${routeOf(lang)} opens on «${lead}», no ${said}`);
      }

      const tiles = [
        ...main.matchAll(/<a class="tile[^"]*" href="#([^"]+)"[^>]*>([\s\S]*?)<\/a>/g),
      ];
      assert.deepEqual(
        tiles.map((m) => m[1]),
        EU_FIGURES.map((spec) => spec.anchor),
        `${routeOf(lang)}: the tiles are not one per figure, in order`
      );
      for (const [i, spec] of EU_FIGURES.entries()) {
        const r = euRanking(eu, spec.key);
        const tile = words(tiles[i][2]);
        for (const said of [euFigureText(spec.key, r.bg.value, lang), placeByText(r, lang)]) {
          assert.ok(
            tile.includes(flat(said)),
            `${routeOf(lang)}: the ${spec.key} tile lacks ${said}`
          );
        }
        const at = main.indexOf(`<section id="${spec.anchor}"`);
        assert.ok(at > 0, `${routeOf(lang)} draws no #${spec.anchor}`);
        const section = main.slice(at, main.indexOf("</section>", at));
        const text = words(section);
        assert.ok(
          text.includes(flat(placeText(r, lang))),
          `#${spec.anchor} does not say its place`
        );
        assert.ok(
          text.includes(flat(BY[spec.key][lang])),
          `#${spec.anchor} says its place without saying what first place is`
        );
        // The place is «of N» over the members with a figure, and the ones
        // without are named rather than counted.
        for (const code of [...r.missing, ...r.ties]) {
          assert.ok(
            text.includes(flat(geoName(code, lang))),
            `#${spec.anchor} never names ${code}`
          );
        }
        assert.equal(
          (section.match(/<rect class="plot-bar\b/g) ?? []).length,
          r.of,
          `#${spec.anchor} draws a bar per member with a figure`
        );
      }
    }
  }
);

test(
  "/how/ links each of its sections with a ranking here to it, and /market/#eu to the page",
  { skip: needsBuild },
  async () => {
    // The footer and the directory link every page; these are the routes in
    // from a figure, so they are read inside the section that carries one.
    const anchors = new Set(EU_FIGURES.map((spec) => spec.anchor));
    for (const lang of ["bg", "en"]) {
      const to = lang === "en" ? "/en/evropa/" : "/evropa/";
      const linked = (html) =>
        [...html.matchAll(/href="([^"]*)"/g)]
          .map((m) => m[1])
          .filter((href) => href.startsWith(to))
          .map((href) => href.slice(to.length));
      const how = await servedText(...(lang === "en" ? ["en"] : []), "how", "index.html");
      const sections = [...how.matchAll(/<section id="([a-z-]+)"[\s\S]*?<\/section>/g)];
      const from = sections.flatMap(([html, id]) => linked(html).map((hash) => [id, hash]));
      assert.deepEqual(
        from,
        [
          ["inflation", "#inflation"],
          ["pay", "#pay"],
          ["work", "#unemployment"],
        ],
        `${lang}: /how/ links the wrong rankings`
      );
      for (const [, hash] of from) assert.ok(anchors.has(hash.slice(1)), `${hash} is no ranking`);

      const market = await servedText(...(lang === "en" ? ["en"] : []), "market", "index.html");
      const eu = /<section id="eu"[\s\S]*?<\/section>/.exec(market)?.[0] ?? "";
      assert.deepEqual(linked(eu), [""], `${lang}: /market/#eu does not link the page`);
    }
  }
);

test(
  "on a phone the heading, the sentence and the first two tiles are above the tab bar",
  { skip: noData },
  async () => {
    for (const lang of ["bg", "en"]) {
      await withApp(
        async (page, errors) => {
          const at = await page.evaluate(() => {
            const bottom = (el) => el.getBoundingClientRect().bottom;
            return {
              bar: document.querySelector("header.site nav.routes").getBoundingClientRect().top,
              ends: [
                ["the heading", bottom(document.querySelector("main.europe h1"))],
                ["the sentence", bottom(document.querySelector("main.europe .lead"))],
                ...[...document.querySelectorAll("main.europe .tiles .tile")]
                  .slice(0, 2)
                  .map((el, i) => [`tile ${i + 1}`, bottom(el)]),
              ],
            };
          });
          assert.equal(at.ends.length, 4);
          for (const [what, y] of at.ends) {
            assert.ok(
              y <= at.bar,
              `${routeOf(lang)}: ${what} ends at ${Math.round(y)}px, under the tab bar at ` +
                `${Math.round(at.bar)}px`
            );
          }
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        routeOf(lang),
        PHONE
      );
    }
  }
);

test(
  "every ranking names each member in the reader's language, whole, a row each",
  { skip: noData },
  async () => {
    // Twenty-seven rows on a 360px phone: a name cut short or two rows drawn
    // into each other is a ranking nobody can read, whatever the table says.
    for (const lang of ["bg", "en"]) {
      await withApp(
        async (page, errors) => {
          for (const spec of EU_FIGURES) {
            const r = euRanking(EU, spec.key);
            const rows = await page.locator(`#${spec.anchor} ol.names li`).evaluateAll((lis) =>
              lis.map((li) => {
                const name = [...li.querySelectorAll(":scope > span:not(.rk)")].find(
                  (s) => s.getClientRects().length
                );
                const box = li.getBoundingClientRect();
                return {
                  text: name?.textContent.trim(),
                  cut: name ? name.scrollWidth > name.clientWidth + 1 : true,
                  top: box.top,
                  height: box.height,
                  right: box.right,
                };
              })
            );
            assert.deepEqual(
              rows.map((row) => row.text),
              r.rows.map((row) => geoName(row.geo, lang)),
              `#${spec.anchor}: the names are not the ranking's, in ${lang}`
            );
            for (const [i, row] of rows.entries()) {
              assert.ok(!row.cut && row.right <= 360, `#${spec.anchor}: «${row.text}» is cut`);
              assert.ok(row.height >= 20, `#${spec.anchor}: «${row.text}» is ${row.height}px tall`);
              if (i) assert.ok(row.top >= rows[i - 1].top + rows[i - 1].height - 0.5);
            }
            const bars = await page
              .locator(`#${spec.anchor} rect.plot-bar`)
              .evaluateAll((rects) => rects.map((rect) => rect.getBoundingClientRect().height));
            assert.equal(bars.length, r.of, `#${spec.anchor}: a bar per member`);
            assert.ok(
              Math.min(...bars) >= 10,
              `#${spec.anchor}: a bar ${Math.min(...bars)}px tall`
            );
          }
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        routeOf(lang),
        PHONE
      );
    }
  }
);

test(
  "every ranking reads by pointer and key, and focus opens on Bulgaria",
  { skip: noData },
  async () => {
    for (const width of [360, 1280]) {
      await withApp(
        async (page, errors) => {
          await chartsRead(page, { main: "main.europe", width, charts: EU_FIGURES.length });
          // A ranking is read down its rows, and the row a reader came for is
          // Bulgaria's, wherever it falls.
          const r = euRanking(EU, "inflation");
          const plot = page.locator("#inflation .plot");
          const box = plot.locator("p.readout");
          await plot.locator("svg.pane").focus();
          const said = async () => (await box.innerText()).split(" · ")[0];
          assert.equal(await said(), geoName("BG", "bg"), "focus does not open on Bulgaria");
          await page.keyboard.press("ArrowDown");
          assert.equal(await said(), geoName(r.rows[r.bgIndex + 1].geo, "bg"), "down a row");
          await page.keyboard.press("ArrowUp");
          await page.keyboard.press("ArrowUp");
          assert.equal(
            await said(),
            geoName(r.rows[Math.max(0, r.bgIndex - 1)].geo, "bg"),
            "up a row"
          );
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        "/evropa/",
        { viewport: { width, height: 900 } }
      );
    }
  }
);

test("each ranking's file is Eurostat's table beside it", { skip: noData }, async () => {
  for (const lang of ["bg", "en"]) {
    await withApp(async (page, errors) => {
      const anchors = await filesOffered(page, {
        main: "main.europe",
        route: "/evropa/",
        lang,
      });
      assert.deepEqual(
        anchors,
        EU_FIGURES.map((spec) => spec.anchor)
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    }, routeOf(lang));
  }
});

test(
  "the minimum wage's unit moves its column, readout, sentence and file together",
  { skip: noData },
  async () => {
    const pps = euRanking(EU, "minimum_wage", "pps");
    assert.ok(pps, "the payload carries no minimum wage in purchasing power");
    const against = minimumWageAgainstLaw(EU, published("payroll"));
    for (const lang of ["bg", "en"]) {
      await withApp(async (page, errors) => {
        const section = page.locator("#min-wage");
        const law = against ? euro(against.law, lang, 2) : null;
        // `textContent`: a head drawn in capitals is innerText in capitals.
        const head = () => section.locator("table thead").textContent();
        await section.locator("details.numbers").evaluate((d) => (d.open = true));
        assert.ok((await head()).includes(COPY.euColEurMonth[lang]));
        if (law) {
          const said = await section.locator(".reading").innerText();
          assert.ok(said.includes(law), `the euro sentence does not set the law's ${law} by it`);
        }

        const pressed = section.locator(".seg button").nth(1);
        await pressed.click();
        assert.equal(await pressed.getAttribute("aria-pressed"), "true");
        assert.ok((await head()).includes(COPY.euColPpsMonth[lang]), "the column stayed euro");
        const reading = await section.locator(".reading").innerText();
        const bg = euFigureText("minimum_wage", pps.bg.value, lang, "pps");
        assert.ok(reading.includes(bg), `the sentence does not say ${bg}`);
        if (law) assert.ok(!reading.includes(law), "the sentence sets the law's euro by PPS");
        assert.equal(
          await section.locator("ol.vals li").count(),
          pps.of,
          "the bars are not the PPS ranking"
        );

        await section.locator("svg.pane").focus();
        const read = await section.locator("p.readout").innerText();
        assert.ok(read.includes(bg), `the readout says «${read}» in PPS`);

        await page.evaluate(() => {
          const click = HTMLAnchorElement.prototype.click;
          window.files = [];
          HTMLAnchorElement.prototype.click = function () {
            if (this.download) window.files.push(this.download);
            return click.call(this);
          };
        });
        await section.locator(".takeaway button").first().click();
        assert.deepEqual(await page.evaluate(() => window.files), ["vyarno-eu-min-wage-pps.csv"]);
        assert.deepEqual(errors, [], errors.join(" | "));
      }, routeOf(lang));
    }
  }
);

test(
  "at 320px and 200% text, every table open, nothing scrolls sideways",
  { skip: noData },
  async () => {
    for (const lang of ["bg", "en"]) {
      await withApp(
        async (page, errors) => {
          await page.addStyleTag({ content: "html { font-size: 200% }" });
          await page.evaluate(() => {
            for (const d of document.querySelectorAll("main details")) d.open = true;
          });
          await page.waitForTimeout(300);
          const out = await page.evaluate(() => ({
            wide: document.documentElement.scrollWidth,
            past: [...document.querySelectorAll("main.europe *")]
              .filter((el) => !el.closest(".scroll, svg"))
              .filter((el) => el.getBoundingClientRect().right > 321)
              .map((el) => `${el.tagName.toLowerCase()}.${el.className}`)
              .slice(0, 3),
          }));
          assert.equal(out.wide, 320, `${routeOf(lang)} is ${out.wide}px wide at 320px`);
          assert.deepEqual(out.past, [], `${routeOf(lang)}: these pass the edge`);
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        routeOf(lang),
        { ...PHONE, viewport: { width: 320, height: 740 } }
      );
    }
  }
);
