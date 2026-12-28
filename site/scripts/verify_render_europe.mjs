#!/usr/bin/env node
/**
 * `/evropa/` in a browser: Bulgaria among the 27.
 *
 * Which cell feeds which figure, and the place it earns, is `view/europe.js`
 * (`verify_view_europe.mjs`). These hold what only the page can get wrong: it
 * prints the payload's figures and places, a phone shows the sentence and its
 * picture before the tab bar, the country a reader picks reaches every bar, a
 * desk draws the rankings a phone folds, each names all its members and reads
 * by pointer and key, each file is the table beside it, and the minimum wage's
 * unit moves the column, the readout, the figure and the file together.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { COPY, needsBuild, servedText, shipped } from "./render-dist.mjs";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { chartsRead, filesOffered } from "./render-figures.mjs";
import { published } from "./published-payload.mjs";
import {
  EU_FIGURES,
  EU_FIRST_ASKED,
  euFigureText,
  euPeriodText,
  euRanking,
  euSideBySide,
  euStandingText,
  europeFirstScreen,
  minimumWageSince,
} from "../src/lib/view/europe.js";
import { dateLong, euro, number, percentSigned } from "../src/lib/format.js";
import { sofiaDay } from "../src/lib/view/freshness.js";

test.after(shutdown);

const EU = published("eu_compare");
const noData = skip || (!EU && "no eu_compare.json");
const PHONE = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };
const routeOf = (lang) => (lang === "en" ? "/en/evropa/" : "/evropa/");

const geoName = (code, lang) => COPY[`geo${code}`][lang];

/** What a bar in the comparison ends on: the prices are money out of 100 €. */
const barText = (f, row, lang) =>
  f.key === "price_level" ? euro(row.value, lang) : euFigureText(f.key, row.value, lang);
/** A phone folds each ranking and every page folds its table; both are read open. */
const openAll = (page) =>
  page.evaluate(() => {
    for (const d of document.querySelectorAll("main details")) d.open = true;
  });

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
      const opening = words(main.slice(0, main.indexOf('id="with"')));
      for (const said of [euro(first.prices.value, lang), euro(first.pay.value, lang)]) {
        assert.ok(lead.includes(flat(said)), `${routeOf(lang)} opens on «${lead}», no ${said}`);
      }
      // The sentence rounds, so the published figure, the division that is
      // ours and the year each is for are in the same block as it.
      for (const said of [
        euFigureText("price_level", first.prices.value, lang),
        `${number(first.pay.value, 1, lang)}%`,
        euro(first.pay.bg, lang),
        euro(first.pay.eu, lang),
        euPeriodText(first.prices.period, lang),
        euPeriodText(first.pay.period, lang),
      ]) {
        assert.ok(opening.includes(flat(said)), `${routeOf(lang)}: the opening never says ${said}`);
      }

      const tiles = [
        ...main.matchAll(
          /<a class="tile[^"]*" href="#([^"]+)"[^>]*>[\s\S]*?(?=<a class="tile|<section)/g
        ),
      ];
      assert.deepEqual(
        tiles.map((m) => m[1]),
        EU_FIGURES.map((spec) => spec.anchor),
        `${routeOf(lang)}: the comparison is not one per figure, in order`
      );
      const example = EU_FIRST_ASKED[0];
      assert.ok(
        words(main).includes(COPY.euWithExample[lang].replace("{name}", geoName(example, lang))),
        `${routeOf(lang)} draws ${example} without saying it is an example`
      );
      const besides = euSideBySide(eu, example);
      for (const [i, spec] of EU_FIGURES.entries()) {
        const r = euRanking(eu, spec.key);
        const tile = words(tiles[i][0]);
        for (const row of besides[i].rows.filter((at) => at.value !== null)) {
          const said = barText(besides[i], row, lang);
          assert.ok(tile.includes(flat(said)), `${routeOf(lang)}: ${spec.key} lacks ${said}`);
        }
        const at = main.indexOf(`<section id="${spec.anchor}"`);
        assert.ok(at > 0, `${routeOf(lang)} draws no #${spec.anchor}`);
        const section = main.slice(at, main.indexOf("</section>", at));
        const text = words(section);
        // The heading is the place in words, from its nearer end: «27-мо място
        // по най-високи цени» made a reader turn the list over to learn that
        // prices here are the lowest.
        const h2 = words(/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(section)[1]).trim();
        assert.equal(h2, flat(euStandingText(r, lang)), `#${spec.anchor} is headed otherwise`);
        // And the figure under it is Bulgaria's own row of the ranking.
        const own = r.bg.value;
        const figure = /<p class="reads figure[^>]*>[\s\S]*?<b[^>]*>([\s\S]*?)<\/b>/.exec(section);
        assert.equal(
          words(figure?.[1] ?? "").trim(),
          flat(
            spec.key === "inflation"
              ? percentSigned(own, 1, lang)
              : euFigureText(spec.key, own, lang)
          ),
          `#${spec.anchor} opens on another figure`
        );
        // The ones without a figure are named rather than counted.
        for (const code of [...r.missing, ...r.excused]) {
          assert.ok(
            text.includes(flat(geoName(code, lang))),
            `#${spec.anchor} never names ${code}`
          );
        }
        // The day Eurostat read the minimum wages on, which is not the day ours
        // came into force: «от» / "from" it would be a date no law sets.
        if (spec.key === "minimum_wage") {
          const day = euPeriodText(r.period, lang);
          assert.ok(
            text.includes(flat(lang === "bg" ? `към ${day}` : `as of ${day}`)),
            `#${spec.anchor} does not say the wage is as of ${day}`
          );
        }
        // Eurostat's code for a table is for the link and the file, not a line
        // a reader has to read past.
        assert.ok(!text.includes(eu[spec.key].dataset), `#${spec.anchor} prints a dataset code`);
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
          ["ladder", "#pay"],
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
  "on a phone the heading, the sentence and its picture are above the tab bar",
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
                ...[...document.querySelectorAll("main.europe .hundred .bar")].map((el, i) => [
                  `bar ${i + 1}`,
                  bottom(el),
                ]),
              ],
            };
          });
          assert.equal(at.ends.length, 6);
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
  "the country a reader picks is the one drawn beside Bulgaria on all six, and in every ranking",
  { skip: noData },
  async () => {
    for (const lang of ["bg", "en"]) {
      await withApp(async (page, errors) => {
        const drawn = (code) => {
          const want = euSideBySide(EU, code);
          return page
            .waitForFunction(
              (names) => {
                const rows = [...document.querySelectorAll("main.europe .tiles .bar.other .who")];
                return rows.length > 0 && rows.every((el) => names.includes(el.innerText.trim()));
              },
              [geoName(code, lang)],
              { timeout: 2000 }
            )
            .then(async () => {
              const said = await page
                .locator("main.europe .tiles .bar.other .said")
                .evaluateAll((els) => els.map((el) => el.textContent.trim()));
              assert.deepEqual(
                said.map(flat),
                want.map((f) => {
                  const row = f.rows[1];
                  if (row.value !== null) return flat(barText(f, row, lang));
                  return COPY[f.excused ? "euNoMinimum" : "euNoFigure"][lang];
                }),
                `${code}: the figures drawn are another country's`
              );
            });
        };
        const eg = page.locator("main.europe .eg");
        const marked = page.locator("main.europe .withbar");
        await drawn(EU_FIRST_ASKED[0]);
        assert.equal(await eg.count(), 1, "the example is not said to be one");
        assert.equal(await marked.count(), 0, "a country nobody picked is marked in the rankings");

        const said = page.locator("#with .ask [aria-live]");
        assert.equal((await said.textContent()).trim(), "", "the example is read out as an answer");
        await page.locator(".pick .segbtn").nth(2).click();
        await drawn(EU_FIRST_ASKED[2]);
        assert.ok(
          (await said.textContent()).includes(geoName(EU_FIRST_ASKED[2], lang)),
          "the bars were redrawn and a screen reader was told nothing"
        );
        assert.equal(await eg.count(), 0, "a country a reader picked is still called an example");
        assert.equal(await marked.count(), EU_FIGURES.length);

        // Austria has no minimum wage, and the menu reaches it.
        await page.selectOption(".pick select", "AT");
        await drawn("AT");
        assert.equal(await marked.count(), EU_FIGURES.length - 1);
        assert.equal(
          await page.locator('.pick .segbtn[aria-pressed="true"]').count(),
          0,
          "a shortcut stays pressed over a country from the menu"
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      }, routeOf(lang));
    }
  }
);

test(
  "a desk draws the six rankings two abreast and a phone folds them",
  { skip: noData },
  async () => {
    // Folded in the markup and opened by the stylesheet, so a rule that stopped
    // matching would leave a desk with a heading over nothing and no way in.
    for (const [viewport, want] of [
      [
        { width: 1440, height: 900 },
        { shown: 6, columns: 2, ways: 0 },
      ],
      [
        { width: 390, height: 844 },
        { shown: 0, columns: 1, ways: 6 },
      ],
    ]) {
      await withApp(
        async (page) => {
          const seen = await page.evaluate(() => {
            const visible = (el) => el.checkVisibility({ contentVisibilityAuto: true });
            const all = [...document.querySelectorAll("main.europe details.all")];
            return {
              shown: all.filter((d) => visible(d.querySelector(".plot"))).length,
              columns: new Set(all.map((d) => Math.round(d.getBoundingClientRect().left))).size,
              ways: all.filter((d) => visible(d.querySelector("summary"))).length,
            };
          });
          assert.deepEqual(seen, want, `at ${viewport.width}px`);
        },
        "/evropa/",
        { viewport }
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
          await openAll(page);
          for (const spec of EU_FIGURES) {
            const r = euRanking(EU, spec.key);
            const rows = await page.locator(`#${spec.anchor} ol.names li`).evaluateAll((lis) =>
              lis.map((li) => {
                const name = [...li.querySelectorAll(":scope > span")].find(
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
          await openAll(page);
          await chartsRead(page, { main: "main.europe", width, charts: EU_FIGURES.length });
          // A ranking is read down its rows, and the row a reader came for is
          // Bulgaria's, wherever it falls.
          const r = euRanking(EU, "inflation");
          const plot = page.locator("#inflation .plot");
          const box = plot.locator("p.readout");
          await plot.locator("svg.pane").focus();
          const said = async () => (await box.innerText()).split(" · ")[0];
          assert.equal(await said(), geoName("BG", "bg"), "focus does not open on Bulgaria");
          // A row at a time, and at either end of the list the row stays.
          let at = r.bgIndex;
          for (const [key, step] of [
            ["ArrowDown", 1],
            ["ArrowUp", -1],
            ["ArrowUp", -1],
          ]) {
            await page.keyboard.press(key);
            at = Math.min(Math.max(at + step, 0), r.rows.length - 1);
            assert.equal(await said(), geoName(r.rows[at].geo, "bg"), key);
          }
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
      await openAll(page);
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
  "the minimum wage's unit moves its column, readout, figure and file together",
  { skip: noData },
  async () => {
    const pps = euRanking(EU, "minimum_wage", "pps");
    assert.ok(pps, "the payload carries no minimum wage in purchasing power");
    const since = minimumWageSince(EU, published("payroll"), sofiaDay(Date.now()));
    for (const lang of ["bg", "en"]) {
      await withApp(async (page, errors) => {
        const section = page.locator("#min-wage");
        const newer = since ? euro(since.wage, lang, Number.isInteger(since.wage) ? 0 : 2) : null;
        // `textContent`: a head drawn in capitals is innerText in capitals.
        const head = () => section.locator("table thead").textContent();
        await openAll(page);
        assert.ok((await head()).includes(COPY.euColEurMonth[lang]));
        if (newer) {
          const said = flat(await section.locator(".figure").innerText());
          const from = flat(dateLong(since.from, lang));
          assert.ok(said.includes(flat(newer)) && said.includes(from), `${newer} from ${from}`);
        }

        const pressed = section.locator(".seg button").nth(1);
        await pressed.click();
        assert.equal(await pressed.getAttribute("aria-pressed"), "true");
        assert.ok((await head()).includes(COPY.euColPpsMonth[lang]), "the column stayed euro");
        const reading = await section.locator(".figure").innerText();
        // One PPS buys what a euro does at the EU's average prices, so the
        // figure says it in euro and the table in Eurostat's own unit.
        const bg = euFigureText("minimum_wage", pps.bg.value, lang, "pps");
        const buys = euro(pps.bg.value, lang);
        assert.ok(flat(reading).includes(flat(buys)), `the figure is not ${buys}`);
        if (newer) assert.ok(!reading.includes(newer), "the law's euro stand beside PPS");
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
          await openAll(page);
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
