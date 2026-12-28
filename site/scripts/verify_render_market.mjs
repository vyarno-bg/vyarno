/**
 * `/market/` in a real browser — the page, and the promise it makes.
 *
 * The other render suites prove the calculator draws. This one proves the
 * property page keeps the three commitments that make it worth publishing, and
 * every one of them is invisible to a source-reading test:
 *
 * 1. **Every figure carries its provenance.** A `.stat` rendering a number with
 *    no source line under it is a figure a reader has to take on trust, and the
 *    whole argument of the page is that they should not have to.
 * 2. **Both languages are in the served HTML.** The prerender strips the half
 *    the entry does not declare, so a caption assembled from the language store
 *    would reach a crawler in one language — and this page is built to be
 *    quoted.
 * 3. **There is no input on it, ever.** The rule `/how/` follows, for the same
 *    reason: every derived value takes payloads rather than scalars, and a
 *    control appearing here is the first sign that stopped being true.
 *
 * The figures themselves are checked against the published payloads rather than
 * against literals. A test that hardcodes 16,227 dwellings passes for one
 * quarter and then reports the market as broken.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { withApp, shutdown, skip } from "./render-harness.mjs";
import { chartsRead, filesOffered, linesNamed } from "./render-figures.mjs";
import {
  marketPriceIndexSeries,
  marketRentSeries,
  marketSupply,
  newestHousing,
} from "../src/lib/view/market.js";
import { dateShort, percentSigned, periodMonths } from "../src/lib/format.js";
import { PAYLOADS, imotDay } from "../src/lib/payloads.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = join(HERE, "..", "..", "data", "published");
const payload = (stem) => {
  try {
    return JSON.parse(readFileSync(join(DATA, `${stem}.json`), "utf8"));
  } catch {
    return null;
  }
};

/** The market as the page draws it, НСИ's newest quarter on the end of it. */
const drawnMarket = () => newestHousing(payload("house_market"), payload("nsi_housing"));

test.after(shutdown);

/**
 * Open the page's folded sections. What waits behind a heading is still the
 * page's, so every rule below is over it too; a closed one measures as nothing
 * and would pass without a word.
 */
const openFolds = (page, which = "main.market details.fold") =>
  page.locator(which).evaluateAll((folds) => {
    for (const fold of folds) fold.open = true;
  });

/**
 * A `before` hook that serves one payload with an `as_of` far in the past.
 *
 * The freshness verdict is the one thing on these pages that no fixture and no
 * committed file can produce: it is computed against the reader's own clock, so
 * a suite running on green data can only ever see the state where nothing is
 * late. Ageing the file on its way to the tab is what puts the other state on
 * screen — and that state is the whole point of the line under test.
 *
 * The rest of the payload is served verbatim, so every figure on the page is
 * still the published one and the page under measurement is the real page.
 */
const servedStale = (stem) => async (page) => {
  const aged = { ...payload(stem), as_of: "2019-01-01" };
  await page.route(`**/data/published/${stem}.json`, (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify(aged) })
  );
};

/** The other way a figure goes wrong: the payload never arrives at all. */
const servedMissing = (stem) => async (page) => {
  await page.route(`**/data/published/${stem}.json`, (route) =>
    route.fulfill({ status: 404, body: "not found" })
  );
};

test("every figure on the market page carries a source under it", { skip }, async () => {
  // Cards and tables both, because most of this page's figures moved into
  // tables and a rule that only walks `.stat` would have gone on passing over a
  // page whose tables cite nothing. What has to be true is the same either way:
  // a digit with no publisher, no period and no link under it is a figure a
  // reader has to take on trust, and the whole argument of the page is that
  // they should not have to.
  await withApp(
    async (page, errors) => {
      const stats = page.locator("main.market .stat");
      const tables = page.locator("main.market table.fig-table");
      const cards = await stats.count();
      const tabled = await tables.count();
      assert.ok(
        tabled >= 5,
        `the market page draws ${tabled} figure tables — it should carry six sections'`
      );
      assert.ok(cards >= 3, `the market page draws ${cards} figure cards`);

      for (let i = 0; i < cards; i += 1) {
        const stat = stats.nth(i);
        const value = (await stat.locator(".sv").innerText()).trim();
        assert.match(
          value,
          /\d/,
          `card ${i} renders "${value}" with no digit in it — a blank payload ` +
            "field reaches the page as an empty stat rather than as an error"
        );
        const source = stat.locator(".src a");
        assert.ok(
          (await source.count()) >= 1,
          `the figure "${value}" has no source link. Every digit on this page ` +
            "carries its publisher, its period and a link, or it should not be here."
        );
        const href = await source.first().getAttribute("href");
        assert.match(href ?? "", /^https?:\/\//, `the source link for "${value}" is not a URL`);
        const caption = (await source.first().innerText()).trim();
        assert.ok(
          caption.includes("·"),
          `the source line for "${value}" is "${caption}" — it should name the ` +
            "publisher and the period the figure describes"
        );
      }

      // Every table cites too, and the citation is the element after its scroll
      // box rather than something inside it: a caption inside a horizontally
      // scrolling region is one a phone reader has to scroll sideways to reach.
      const uncited = await tables.evaluateAll((els) =>
        els
          .map((el, i) => {
            // A table that cites on every ROW needs no line beside it: rows
            // read on different dates or from different files could not share
            // one caption, so the provenance sits on the row it belongs to.
            const rows = [...el.querySelectorAll("tbody tr")];
            if (rows.length && rows.every((r) => r.querySelector(".src a[href^='http']"))) {
              return null;
            }

            // A numbers table too: it opens in the section's disclosure, away
            // from the line under the chart it belongs to.
            const near = (el.closest(".scroll") ?? el).nextElementSibling;
            // **The neighbour has to BE a source line, not merely hold a
            // link.** A paragraph linking Eurostat's methodology reads as a
            // citation to a walk that asks for an outbound `<a>` alone, while
            // the table beside it cites nobody.
            const cites = near?.matches(".src") && near.querySelector("a[href^='http']") !== null;
            return cites ? null : `table ${i} beside "${near?.className ?? "nothing"}"`;
          })
          .filter(Boolean)
      );
      assert.deepEqual(
        uncited,
        [],
        `these figure tables carry no source line beside them: ${uncited.join("; ")}. ` +
          "A table of published figures cites its publisher exactly as a card does."
      );

      // Every table cell holds a figure or a visible em dash. An empty cell is
      // a payload field that stopped arriving, and it reads as a value of
      // nothing rather than as data that is missing.
      //
      // `textContent` rather than `innerText`: the numbers tables sit inside a
      // closed `<details>`, so every cell in them renders as empty text while
      // holding a figure. What is checked here is content, not visibility.
      const blanks = await tables.locator("tbody td").evaluateAll(
        (tds) =>
          tds.filter(
            // A note cell is not a cell holding a figure: Eurostat flag a few
            // quarters out of eighty-five, and a marker on every row would mark
            // nothing.
            (td) => !td.classList.contains("flag") && !/[\d\u2014]/.test(td.textContent)
          ).length
      );
      assert.equal(blanks, 0, `${blanks} table cells render neither a digit nor an em dash`);
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    {}
  );
});

test(
  "the one link under a figure opens the figure, and the table is in the fold",
  { skip },
  async () => {
    // Eurostat's databrowser opens a dataset with every unit it carries at once,
    // so a reader following «16 227 · Евростат» lands on a table reading −19.8
    // for the same country and quarter — the quarter-on-quarter rate, and one
    // click from the page's own argument to a figure that appears to contradict
    // it. The line under a figure has one link, and it is the query that returns
    // this number and nothing else. НСИ's is the workbook itself, which holds the
    // cell and nothing beside it.
    await withApp(
      async (page, errors) => {
        const { eurostat, wholes } = await page.locator("main.market").evaluate((main) => ({
          eurostat: [...main.querySelectorAll('.src a[href*="ec.europa.eu"]')].map((a) => a.href),
          // …and whoever wants the whole table is one press away from it.
          wholes: [...main.querySelectorAll("section, details.fold")]
            .filter((s) => s.querySelector('.src a[href*="ec.europa.eu"]'))
            .filter((s) => s.querySelector("details.method details.numbers"))
            .map((s) => [s.id, s.querySelectorAll('details.method a[href*="databrowser"]').length]),
        }));
        assert.ok(eurostat.length >= 20, `only ${eurostat.length} links to check`);
        assert.deepEqual(
          eurostat.filter((href) => !/\/api\/.*\/data\//.test(href)),
          [],
          "these lines link a page that shows every unit in the dataset at once, so the link can " +
            "land a reader on a different number for the same quarter"
        );
        assert.ok(wholes.length >= 8, `only ${wholes.length} sections checked for their table`);
        assert.deepEqual(
          wholes.filter(([, n]) => n === 0),
          [],
          "these sections open no table of the publisher's a reader can browse"
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/market/",
      {}
    );
  }
);

test("a figure has one line under it, and a section one thing to open", { skip }, async () => {
  // Source, date, file and citation in one line, and everything else in one
  // disclosure. Each addition under a figure is reasonable alone, and five of
  // them stacked are an interface a reader has to be taught.
  await withApp(
    async (page, errors) => {
      const seen = await page.locator("main.market").evaluate((main) => ({
        charts: [...main.querySelectorAll("figure.chart")].map((fig) => {
          const [first, second] = [
            fig.nextElementSibling,
            fig.nextElementSibling?.nextElementSibling,
          ];
          return {
            at: fig.closest("section, details.fold").id,
            line: Boolean(first?.matches("p.src")),
            stacked: Boolean(second?.matches(".src, .cap, .ours")),
          };
        }),
        sections: [...main.querySelectorAll("section[id], details.fold")].map((section) => ({
          id: section.id,
          folds: [...section.querySelectorAll("details:not(.fold)")].filter(
            (d) => d.parentElement.closest("section, details") === section
          ).length,
        })),
      }));
      assert.ok(seen.charts.length >= 5 && seen.sections.length >= 10);
      assert.deepEqual(
        seen.charts.filter((c) => !c.line || c.stacked),
        []
      );
      assert.deepEqual(
        seen.sections.filter((s) => s.folds > 1),
        []
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    {}
  );
});

test(
  "every chart's scale contains zero, and none of them crops its own data",
  { skip },
  async () => {
    // A y-axis cropped to a property series' own range turns any of them into a
    // cliff, and it is exactly the bias this page refuses. Measured rather than
    // read off the source: the scale lives in the component as arithmetic, and a
    // floor introduced there draws a chart that looks entirely reasonable.
    //
    // The invariant is what a zero-containing axis actually means — **the drawn
    // distance from the baseline is proportional to the value.** Subtract any
    // floor and the smallest reading shrinks faster than the largest, so the two
    // ratios part. It is checked against the published series rather than against
    // a literal, so a refresh cannot fail it.
    const market = drawnMarket();
    const structure = payload("house_market_structure");
    if (!market || !structure) return; // no refresh in this checkout

    const col = (rows, f) => Object.values(rows).map((r) => (f ? r[f] : r));
    const ratioOf = (values, reference = null) => {
      const bounds = reference === null ? values : [...values, reference];
      const min = Math.min(0, ...bounds);
      const max = Math.max(0, ...bounds);
      // The shortest and the tallest mark, as a fraction of the drawn plot.
      const drawn = values.map((v) => Math.abs(v - Math.max(min, Math.min(max, 0))) / (max - min));
      return Math.min(...drawn) / Math.max(...drawn);
    };

    const mortgage = payload("mortgage");
    const supply = marketSupply(market, payload("nsi_housing"));
    const { rents, homes } = marketRentSeries(
      payload("hicp_categories"),
      marketPriceIndexSeries(market)
    );
    const printed = (line) => ratioOf(line.points.map((p) => p.value));

    // **In the order the page draws them**, which is the order a reader asks in.
    const expected = [
      ["house price index", ratioOf(col(market.price_index.series_by_period, "total"), 100)],
      // Bulgaria's line; the EU's is a `.second` on the same scale.
      ["price to income", ratioOf(Object.values(structure.price_to_income.series_by_geo.BG))],
      ["dwellings sold", ratioOf(col(market.deals.series_by_period, "total"))],
      // The two deal lines share one scale, and the chart's marks are the hit
      // boxes over the NEW line — that is the series whose extremes are drawn.
      ["average deal", ratioOf(col(market.avg_deal_eur.series_by_period, "new"))],
      // A line that moves by half a point in seven years: cropped, it is the
      // cliff this test is named for.
      ["loan rate", ratioOf(Object.values(mortgage.new_business.series_by_period))],
      // The price of a home, and the rents it is read against on the same scale.
      ["homes beside rents", printed(homes), printed(rents)],
      ["dwellings permitted", ratioOf(supply.permits.drawn.points.map((p) => p.value))],
      // A new home's price and the building work, over the window both share, which
      // the view cuts: the payload's cost series starts years before.
      ["new homes beside building work", ...supply.costAgainstPrice.lines.map(printed).reverse()],
      // Bulgaria's line, in money, as the section opens: the neighbour and
      // the EU are drawn on the same scale as `.second` lines.
      ["Bulgaria against the EU", ratioOf(Object.values(market.price_index_eu.series_by_geo.BG))],
      ["housing cost overburden", ratioOf(col(structure.housing_cost_overburden.series_by_period))],
      // The country's line of everybody, which the section draws until a
      // reader presses a name; the two age groups share its scale.
      ["people in Bulgaria", ratioOf(Object.values(structure.population.national.TOTAL))],
    ];

    await withApp(
      async (page, errors) => {
        const figures = page.locator("main.market figure.chart");
        const charts = page.locator("main.market figure.chart svg.pane");
        const n = await charts.count();
        assert.equal(
          n,
          expected.length,
          `the market page draws ${n} charts and this test knows ${expected.length}. ` +
            "Every plot on the page is measured here or the rule guards the ones it remembers."
        );

        for (let i = 0; i < n; i += 1) {
          const [what, ratio, against] = expected[i];
          const svg = charts.nth(i);

          const label = (await svg.getAttribute("aria-label")) ?? "";
          assert.ok(
            label.length > 40 && /\d/.test(label),
            `the ${what} chart has no text alternative naming its figures: "${label}"`
          );
          assert.equal(
            await svg.getAttribute("role"),
            "img",
            `${what} is not announced as an image`
          );

          // The axis labels are HTML beside the box rather than text inside it,
          // so they are read off the figure and not off the SVG. What is
          // asserted is unchanged: a scale that does not print its own zero is
          // one a reader cannot tell a truncated axis from.
          const ticks = (await figures.nth(i).locator(".plot-tick").allTextContents()).map((t) =>
            t.trim()
          );
          assert.ok(ticks.includes("0"), `the ${what} chart draws no zero: ${ticks.join(", ")}`);

          // How far each mark sits from the zero line, in drawn units.
          const drawn = await svg.evaluate((el) => {
            const zero = el.querySelector("line.plot-axis").getBBox().y;
            const bars = [...el.querySelectorAll("rect.plot-bar")];
            if (bars.length) {
              const d = bars.map((b) => b.getBBox().height);
              return { solid: Math.min(...d) / Math.max(...d) };
            }
            // The solid line and the dashed one by their class: the dashed path
            // comes first in the DOM so the solid stroke is on top.
            const ends = (path) => {
              if (!path) return null;
              const box = path.getBBox();
              const d = [Math.abs(zero - box.y), Math.abs(zero - (box.y + box.height))];
              return Math.min(...d) / Math.max(...d);
            };
            return {
              solid: ends(el.querySelector("path.plot-line:not(.second)")),
              dashed: ends(el.querySelector("path.plot-line.second")),
            };
          });
          for (const [drawnRatio, published] of [
            [drawn.solid, ratio],
            ...(against === undefined ? [] : [[drawn.dashed, against]]),
          ])
            assert.ok(
              Math.abs(drawnRatio - published) < 0.03,
              `the ${what} chart draws its smallest reading at ${(drawnRatio * 100).toFixed(1)}% of ` +
                `its largest, where the published figures are ${(published * 100).toFixed(1)}% apart. ` +
                "The scale does not contain zero, and a truncated y-axis on a property chart is the " +
                "one distortion this page cannot afford."
            );
        }
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/market/",
      {}
    );
  }
);

/**
 * Where the first screen ends, measured in the tab: the sentence and the map of
 * every city, whole, each by its bottom edge.
 *
 * Self-contained, because `page.evaluate` ships it to the browser as source.
 */
const firstScreen = () => {
  const main = document.querySelector("main.market");
  const tiles = [...main.querySelectorAll(".tiles .stat")];
  const order = (el) => (el ? [...main.querySelectorAll("*")].indexOf(el) : Infinity);
  // A hidden part ends nowhere: its box is all zeros, which would pass for the
  // top of the screen.
  const bottom = (el) => (el?.checkVisibility() ? el.getBoundingClientRect().bottom : Infinity);
  const top = tiles.length ? tiles[0].getBoundingClientRect().top : Infinity;
  const row = tiles.filter((t) => Math.abs(t.getBoundingClientRect().top - top) < 1);
  return {
    screen: window.innerHeight,
    width: document.documentElement.scrollWidth,
    values: tiles.map((t) => t.querySelector(".sv")?.textContent.trim() ?? ""),
    row: row.length,
    lead: bottom(main.querySelector(".front > .figure")),
    map: bottom(main.querySelector(".country svg")),
    cities: main.querySelectorAll(".country svg a[href]").length,
    // What the phone's own tab bar leaves of the screen.
    clear: Math.min(
      window.innerHeight,
      ...[...document.querySelectorAll("nav")]
        .filter((el) => getComputedStyle(el).position === "fixed" && el.checkVisibility())
        .map((el) => el.getBoundingClientRect().top)
    ),
    tilesAt: order(main.querySelector(".tiles")),
    chartAt: order(main.querySelector("figure.chart")),
    tableAt: order(main.querySelector("table.fig-table")),
  };
};

/** The first screen's promise, asserted the same way under every condition. */
const assertFirstScreen = (probe, where) => {
  for (const [part, edge] of [
    ["the sentence", probe.lead],
    ["the map", probe.map],
  ]) {
    assert.ok(
      edge <= probe.clear,
      `${where}: ${part} ends ${Math.round(edge)}px down, and the screen is clear to ` +
        `${Math.round(probe.clear)}px at 360px. The sentence and the whole country, a price and a ` +
        "link on every city, are the first screen; what pushed them down costs more than it gives."
    );
  }
  assert.ok(probe.cities > 20, `${where}: the map opens ${probe.cities} cities`);
};

test(
  "the sentence and every city's price, on a map, fit the first screen of a phone",
  { skip },
  async () => {
    // A reader arrives asking how prices moved, what a home costs in euro and in
    // years of pay, what a loan costs and where Bulgaria stands. The sentence and
    // four tiles answer, above every chart, and before the tiles on a phone the
    // sentence and the map are on the screen together: a price on every city,
    // each one the way to its page. A paragraph added above the map is the edit
    // that undoes this, and it reads as an improvement while making it. Coarse
    // pointer, because the map reaches further round София under one.
    for (const path of ["/market/", "/en/market/"]) {
      await withApp(
        async (page, errors) => {
          const probe = await page.evaluate(firstScreen);
          assert.equal(
            probe.values.length,
            4,
            `${path} draws ${probe.values.length} tiles. Each answers one question a reader ` +
              "arrives with, and a page that answers three has quietly picked one to drop."
          );
          for (const value of probe.values) {
            assert.match(value, /\d/, `${path}: a tile renders "${value}" with no digit in it`);
          }
          assert.ok(
            probe.tilesAt < probe.chartAt && probe.tilesAt < probe.tableAt,
            `${path}: a chart or a table comes before the tiles. The summary is above the ` +
              "working, or a reader has to read the working to reach the summary."
          );
          assert.ok(probe.row >= 2, `${path}: the first row holds ${probe.row} tile at 360px`);
          assertFirstScreen(probe, path);
          assert.equal(probe.width, 360, `${path} scrolls sideways at 360px`);
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        path,
        { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true }
      );
    }
  }
);

test("a desk's first screen has the figures and the cities to pick from", { skip }, async () => {
  // Wide, the map stands beside the tiles with a name on every city, so a
  // reader's own is one press from the first screen without scrolling.
  for (const path of ["/market/", "/en/market/"]) {
    await withApp(
      async (page, errors) => {
        const at = await page.locator("main.market").evaluate((main) => {
          const links = [...main.querySelectorAll(".country svg a[href]")];
          return {
            tiles: Math.max(
              ...[...main.querySelectorAll(".tiles .stat")].map(
                (t) => t.getBoundingClientRect().bottom
              )
            ),
            cities: Math.max(...links.map((a) => a.getBoundingClientRect().bottom)),
            links: links.length,
            names: [...main.querySelectorAll(".country .who")].filter((el) => el.checkVisibility())
              .length,
          };
        });
        assert.ok(
          at.links > 20 && at.names === 28,
          `${path}: ${at.links} links, ${at.names} names`
        );
        for (const part of ["tiles", "cities"]) {
          assert.ok(at[part] <= 900, `${path}: ${part} ends ${Math.round(at[part])}px down of 900`);
        }
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      { viewport: { width: 1440, height: 900 } }
    );
  }
});

test(
  "a long table folds on a phone, opens on a press and is whole everywhere else",
  { skip },
  async () => {
    // Every row is in the page, and which of them a reader sees is CSS. So the
    // failures are silent: a button that opens nothing, a desk reading eight
    // cities of twenty-seven, a printed table with rows missing, or a page served
    // without scripts whose button nothing answers.
    const table = (page) =>
      page.locator("main.market .abreast").evaluateAll((boxes) =>
        boxes.map((box) => {
          const rows = [...box.querySelectorAll("tbody tr")];
          const shown = rows.filter((row) => row.checkVisibility());
          return {
            name: box.className.match(/t-(\S+)/)[1],
            rows: rows.length,
            shown: shown.length,
            columns: new Set(shown.map((row) => Math.round(row.getBoundingClientRect().left))).size,
            button: box.querySelector("button.rest").checkVisibility(),
            marked: rows.filter((r) => r.matches(".mark")).every((r) => shown.includes(r)),
          };
        })
      );
    const whole = (t) => t.shown === t.rows;

    await withApp(
      async (page, errors) => {
        await openFolds(page);
        const folded = await table(page);
        assert.ok(folded.length >= 5, `${folded.length} long tables`);
        for (const t of folded) {
          assert.ok(t.button && t.shown >= 5 && t.shown <= 10, `${t.name} shows ${t.shown}`);
          assert.ok(t.marked, `${t.name} folds the row its section is about`);
        }
        for (const button of await page.locator("main.market button.rest").all()) {
          assert.equal(await button.getAttribute("aria-expanded"), "false");
          await button.click();
          assert.equal(await button.getAttribute("aria-expanded"), "true");
        }
        assert.deepEqual(
          (await table(page)).filter((t) => !whole(t)),
          []
        );
        await page.emulateMedia({ media: "print" });
        assert.deepEqual(
          (await table(page)).filter((t) => t.button),
          [],
          "the button prints"
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/market/",
      { viewport: { width: 360, height: 800 } }
    );

    // A link to a city's own row lands on it, folded or not.
    await withApp(
      async (page) => {
        const row = page.locator("#m2-vidin");
        assert.ok(await row.isVisible(), "/market/#m2-vidin lands on a row that is folded away");
      },
      "/market/#m2-vidin",
      { viewport: { width: 360, height: 800 } }
    );

    for (const [what, context] of [
      ["a desk", { viewport: { width: 1440, height: 900 } }],
      [
        "a phone with no scripts",
        { viewport: { width: 360, height: 800 }, javaScriptEnabled: false },
      ],
    ]) {
      await withApp(
        async (page) => {
          await openFolds(page);
          for (const t of await table(page)) {
            assert.ok(whole(t) && !t.button, `${what}: ${t.name} shows ${t.shown} of ${t.rows}`);
            assert.equal(t.columns, what === "a desk" ? 2 : 1, `${what}: ${t.name}`);
          }
        },
        "/market/",
        context
      );
    }
  }
);

test(
  "the section links, a city page's list and every switch or sort take a thumb",
  { skip },
  async () => {
    // The same walk as the calculator's (`verify_render_layout.mjs`), over the
    // section links the hub and every city page share, with the list of cities
    // open so its rows are measured too, and over every other button a table
    // has: a chip's hit area lying under the next row of chips is as small as
    // the chip.
    for (const path of ["/market/", "/en/market/", "/market/varna/"]) {
      await withApp(
        async (page, errors) => {
          await openFolds(page, "main details");
          const { found, measured } = await page.evaluate(async () => {
            const nav = document.querySelector("nav.move");
            const cities = nav.querySelector("details");
            if (cities) cities.open = true;
            for (const rest of document.querySelectorAll("main button.rest")) rest.click();
            await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
            const box = (el) => {
              const r = el.getBoundingClientRect();
              const after = getComputedStyle(el, "::after");
              if (after.content === "none" || after.position !== "absolute") return r;
              const own = getComputedStyle(el);
              const left = r.left + parseFloat(own.borderLeftWidth) + parseFloat(after.left);
              const top = r.top + parseFloat(own.borderTopWidth) + parseFloat(after.top);
              return new DOMRect(left, top, parseFloat(after.width), parseFloat(after.height));
            };
            const found = [];
            const controls = [
              ...nav.querySelectorAll("summary, a"),
              ...document.querySelectorAll(
                "main .switches button, main th button.sort, main button.pick, main button.rest, " +
                  "main .fold > summary, main summary.disclose"
              ),
            ];
            for (const el of controls) {
              el.scrollIntoView({ block: "center" });
              const b = box(el);
              const name = `${el.tagName.toLowerCase()} «${el.textContent.trim().slice(0, 24)}»`;
              if (b.width < 43.5 || b.height < 43.5) {
                found.push(`${name} is ${Math.round(b.width)}x${Math.round(b.height)}`);
                continue;
              }
              const cx = b.left + b.width / 2;
              const cy = b.top + b.height / 2;
              for (const [dx, dy] of [
                [0, -21],
                [0, 21],
                [-21, 0],
                [21, 0],
              ]) {
                const hit = document.elementFromPoint(cx + dx, cy + dy);
                if (hit === el || el.contains(hit)) continue;
                found.push(
                  `${name} loses the tap ${dx || dy}px off its centre to <${hit?.tagName}>`
                );
                break;
              }
            }
            return { found, measured: controls.length };
          });
          assert.ok(measured > 30, `${path}: the nav drew ${measured} controls`);
          assert.deepEqual(found, [], `${path}: ${found.length} control(s) under a thumb's width`);
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        path,
        { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true }
      );
    }
  }
);

test(
  "a link to anything kept folded opens it, from outside or from the row",
  { skip },
  async () => {
    // `/kalendar/` sends a reader to `#tenure`, and the row at the top names
    // `#living` and `#people`. Landed on closed, each is one line and none of what
    // the link promised. Pressed again it stays open, because the address may
    // already be the one the link names.
    const shown = (page, id) =>
      page.locator(`main.market #${id}`).evaluate((el) => {
        const inside = [...el.querySelectorAll("p, table")];
        return inside.some((part) => part.checkVisibility());
      });
    await withApp(async (page, errors) => {
      const folds = page.locator("main.market details.fold");
      assert.deepEqual(await folds.evaluateAll((els) => els.map((el) => [el.id, el.open])), [
        ["pti", false],
        ["cost", false],
        ["borrowed", false],
        ["living", false],
        ["people", false],
      ]);
      for (const id of ["living", "people"]) {
        const link = page.locator(`main nav.move a[href="#${id}"]`);
        await link.click();
        assert.ok(await shown(page, id), `the row's link lands on #${id} closed`);
        await page.locator(`main.market #${id} > summary`).click();
        assert.equal(await shown(page, id), false, `#${id} does not close again`);
        await link.click();
        assert.ok(await shown(page, id), `#${id} stays closed to its link pressed twice`);
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/market/");
    const folded = ["pti", "cost", "borrowed", "living", "stock", "tenure", "ratio", "people"];
    for (const id of folded) {
      await withApp(async (page, errors) => {
        assert.ok(await shown(page, id), `/market/#${id} lands on a closed fold`);
        assert.deepEqual(errors, [], errors.join(" | "));
      }, `/market/#${id}`);
    }
  }
);

test(
  "what stands side by side on a desk ends together, and no half is empty",
  { skip },
  async () => {
    // A closed fold beside an open chart left 450px of nothing, and a chart in the
    // words' 20rem ran on past the tables it was beside.
    await withApp(
      async (page, errors) => {
        const seen = await page.evaluate(() => {
          const foot = (el) => el.getBoundingClientRect().bottom;
          return {
            pairs: [...document.querySelectorAll("main.market .pair")]
              .map((pair) => [...pair.children].map((el) => el.getBoundingClientRect().height))
              .filter((heights) => Math.max(...heights) > 200),
            charts: [...document.querySelectorAll("main.market .desk > .more .chart")]
              .filter((chart) => chart.checkVisibility())
              .map((chart) => ({
                id: chart.closest("[id]").id,
                width: chart.getBoundingClientRect().width,
                past: foot(chart) - foot(chart.closest(".desk").querySelector(":scope > .show")),
              })),
          };
        });
        assert.ok(seen.pairs.length >= 3, `only ${seen.pairs.length} pairs measured`);
        for (const heights of seen.pairs) {
          assert.equal(heights.length, 2);
          const short = Math.min(...heights) / Math.max(...heights);
          assert.ok(
            short > 0.75,
            `one side is ${heights.map(Math.round).join("px, the other ")}px`
          );
        }
        for (const { id, width, past } of seen.charts) {
          assert.ok(
            past < 100 || width > 700,
            `#${id}: a ${width}px chart ${past}px past its table`
          );
        }
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/market/",
      { viewport: { width: 1440, height: 900 } }
    );
  }
);

test(
  "a figure only some of the points have keeps no row of its own on a phone",
  { skip },
  async () => {
    // The year still running has its months and no whole year, and the empty place
    // of the second stood between «33 690» and the words under it.
    await withApp(
      async (page, errors) => {
        const rows = await page.evaluate(() =>
          [...document.querySelectorAll("main.market .figure .vals")]
            .filter((el) => el.checkVisibility())
            .map((el) =>
              [...el.children].map((val) => ({
                top: val.getBoundingClientRect().top,
                text: val.querySelector("b").textContent.trim(),
              }))
            )
        );
        assert.ok(rows.length >= 5, `only ${rows.length} readings measured`);
        for (const row of rows) {
          for (const slot of row.filter(({ text }) => !text)) {
            assert.ok(
              row.some(({ top, text }) => text && Math.abs(top - slot.top) < 1),
              `an empty row under ${row[0].text}`
            );
          }
        }
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/market/",
      { viewport: { width: 320, height: 800 } }
    );
  }
);

test(
  "the EU switches show each published span, and the sentence reads its row",
  { skip },
  async () => {
    // The table and the sentence over it are one reading of six rankings. Each
    // click is checked against the payload's own cells, worked out here rather
    // than asked of the view: a switch that moved the pressed state and left the
    // figures where they were would pass a test that agreed with the wiring.
    const market = payload("house_market");
    if (!market) return; // no refresh in this checkout
    const change = (block, years) => {
      const s = block.series_by_geo.BG;
      const to = Object.keys(s).sort().pop();
      if (years === null) return (s[to] / 100 - 1) * 100;
      const [y, q] = to.split("-Q");
      return (s[to] / s[`${y - years}-Q${q}`] - 1) * 100;
    };
    const cases = [
      [[], market.price_index_eu.annual_rate_pct.BG],
      [["real", "five"], change(market.price_index_real_eu, 5)],
      [["nominal", "base"], change(market.price_index_eu, null)],
    ];
    const at = { year: 0, five: 1, base: 2, nominal: 3, real: 4 };

    await withApp(
      async (page, errors) => {
        const section = page.locator("#eu");
        const buttons = section.locator(".switches button");
        for (const [clicks, value] of cases) {
          for (const which of clicks) await buttons.nth(at[which]).click();
          const expected = percentSigned(value, 1, "bg");
          const where = clicks.join(" + ") || "as it opens";
          assert.equal(
            await section.locator('.switches button[aria-pressed="true"]').count(),
            2,
            `${where}: one side and one span are pressed, never more or fewer`
          );
          const bg = section.locator("tbody tr.mark", { hasText: "България" });
          const figure = (await bg.locator("td").last().innerText()).trim();
          assert.equal(figure, expected, `${where}: Bulgaria's row reads ${figure}`);
          const sentence = await section.locator("p").first().innerText();
          assert.ok(
            sentence.includes(expected),
            `${where}: the sentence does not quote the row it names (${expected}): «${sentence}»`
          );
          const marked = (await section.locator("tbody tr.mark th").allInnerTexts()).map((x) =>
            x.trim()
          );
          assert.deepEqual(marked.sort(), ["България", "Румъния"], `${where}: marked ${marked}`);
        }
        // The averages sit in the table and never take a place.
        const places = await section.locator("tbody tr.avg td:first-child").allInnerTexts();
        assert.ok(places.length >= 1, "the EU average is not in the table");
        assert.ok(
          places.every((x) => x.trim() === "—"),
          `an average was ranked: ${places}`
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/market/",
      {}
    );
  }
);

test("the note under the EU table names every member the count leaves out", { skip }, async () => {
  // It named the members Eurostat publish no index for, and nobody else: a
  // member one quarter late took «от 26» to 25 and the note still named Greece
  // alone. Germany is made late here, by its newest quarter and its rate.
  const market = payload("house_market");
  if (!market) return; // no refresh in this checkout
  const late = { code: "DE", bg: "Германия", en: "Germany" };
  const block = market.price_index_eu;
  const newest = Object.keys(block.series_by_geo.BG).sort().pop();
  const series = { ...block.series_by_geo };
  series[late.code] = Object.fromEntries(
    Object.entries(series[late.code]).filter(([quarter]) => quarter !== newest)
  );
  const rates = { ...block.annual_rate_pct };
  delete rates[late.code];
  const served = {
    ...market,
    price_index_eu: { ...block, series_by_geo: series, annual_rate_pct: rates },
  };
  const ranked =
    Object.keys(series).filter((geo) => !["EU27_2020", "EA21"].includes(geo)).length - 1;

  await withApp(
    async (page, errors) => {
      const section = page.locator("#eu");
      const sentence = await section.locator("p").first().innerText();
      assert.ok(
        sentence.includes(`от ${ranked} държави`),
        `the count is not ${ranked}: «${sentence}»`
      );
      const note = section.locator("details.method p.cap").first();
      for (const lang of ["bg", "en"]) {
        const text = await note.locator(`.l-${lang}`).textContent();
        assert.ok(text.includes(late[lang]), `${lang}: the late member is not named: «${text}»`);
        if (block.not_published.EL) {
          const greece = { bg: "Гърция", en: "Greece" }[lang];
          assert.ok(text.includes(greece), `${lang}: Greece is no longer named: «${text}»`);
        }
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    {},
    async (page) => {
      await page.route("**/data/published/house_market.json", (route) =>
        route.fulfill({ contentType: "application/json", body: JSON.stringify(served) })
      );
    }
  );
});

test(
  "a payload that stopped refreshing says so on the page, and names itself",
  { skip },
  async () => {
    // `/market/` and `/how/` are the two pages built to be quoted and cited, and
    // neither could tell a reader their figures were late. A payload whose
    // workflow stops firing shows an old period caption and nothing else: the
    // caption is correct — it is what the figure describes — and the page goes on
    // looking exactly as it does on the day of a refresh.
    //
    // It NAMES the payload rather than counting it, which is the difference from
    // the calculator's own banner. There the count sits above a disclosure
    // listing every payload with its own date; here there is no panel, and «едно
    // от числата е закъсняло» with no way to find out which is a warning a reader
    // can do nothing with.
    if (!payload("house_market")) return; // no refresh in this checkout

    await withApp(
      async (page, errors) => {
        const note = page.locator(".late");
        assert.equal(await note.count(), 1, "an overdue payload raises no warning on /market/");
        const text = (await note.innerText()).trim();
        // The manifest's own name for it, so a row renamed there renames this.
        assert.ok(
          text.includes(PAYLOADS.find(({ key }) => key === "houseMarket").name.bg),
          `the warning does not name the late payload: "${text}"`
        );
        assert.match(text, /\d+/, `the warning does not say how late it is: "${text}"`);

        // …and the first screen still holds with it up. This is what makes the
        // placement honest: a warning above the page pushes everything under it
        // down, and the figures a reader came for are what would go off the
        // bottom, so it sits under the tiles.
        assertFirstScreen(await page.evaluate(firstScreen), "with the overdue warning up");
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/market/",
      { viewport: { width: 360, height: 740 } },
      servedStale("house_market")
    );

    // Nothing at all while every payload is inside its own cadence, which is the
    // ordinary state and the one the rest of this file runs in. A warning that is
    // always up is one nobody reads on the day it means something.
    await withApp(
      async (page, errors) => {
        assert.equal(
          await page.locator(".late").count(),
          0,
          "the overdue warning is up on /market/ with every committed payload inside its own " +
            "cadence. Either a payload has genuinely gone stale — refresh it — or the verdict " +
            "is being computed against something other than `as_of` and the manifest."
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/market/",
      {}
    );
  }
);

test("a payload that never arrived says so too, and names itself", { skip }, async () => {
  // The other half of the same warning, and the half nothing rendered.
  // `dataAge` has returned `overdue` and `missing` side by side all along;
  // every surface passed `.overdue` and none passed `.missing`, so a 404 raised
  // nothing anywhere. On this page it took whole sections' tables off under
  // headings that still promised them — «Първо най-простото: с колко са се
  // променили цените…» over nothing at all — and the page otherwise looked
  // exactly as it does on the day of a refresh.
  //
  // `house_market_structure` rather than `house_market`, because this suite's
  // readiness predicate is `#prices table.fig-table` and that table is one of
  // the ones `house_market` draws: 404 it and the wait times out before any
  // assertion runs, reporting a page that never mounted instead of a warning
  // that never appeared.
  if (!payload("house_market_structure")) return; // no refresh in this checkout

  await withApp(
    async (page, errors) => {
      const note = page.locator(".late");
      assert.equal(await note.count(), 1, "a payload that failed to load raises no warning");
      const text = (await note.innerText()).trim();
      // The manifest's own name, so a row renamed there renames this.
      assert.ok(
        text.includes("Жилищата и хората в тях"),
        `the warning does not name the payload that failed: "${text}"`
      );
      // And it says the figures are ABSENT rather than old. The two read the
      // same to anybody who only sees a warning triangle, and the late
      // sentence — «показаното е последното официално публикувано» — is false
      // here, because nothing is shown.
      assert.match(
        text,
        /не се зареди/,
        `the warning does not say the payload failed to load: "${text}"`
      );
      assert.doesNotMatch(
        text,
        /закъсня/,
        `a payload that never arrived is being reported as merely overdue: "${text}"`
      );

      // The same phone constraint the overdue band keeps, re-asserted because
      // this sentence is the longer of the two: it names the payloads AND says
      // nothing was substituted for them.
      assertFirstScreen(await page.evaluate(firstScreen), "with the missing-data warning up");

      // The deliberate 404 is one the browser reports, so the empty-list
      // assertion the other tests make would fail on the scenario itself.
      // Everything else is still held.
      const unexpected = errors.filter((e) => !/house_market_structure\.json|404/.test(e));
      assert.deepEqual(unexpected, [], unexpected.join(" | "));
    },
    "/market/",
    { viewport: { width: 360, height: 740 } },
    servedMissing("house_market_structure")
  );
});

test("the charts are legible on the phone, not only on the desk", { skip }, async () => {
  // The failure this exists to refuse, measured on the built page: an SVG sized
  // `width: 100%` against a fixed `viewBox` scales its whole coordinate system,
  // and text is part of it. With the axis labels inside the box the six plots
  // rendered their 11px type at 6.2px at a 360px viewport, and the plot itself
  // came to 83px tall once the label padding was taken out of the same box.
  //
  // 360px is the primary target rather than the fallback, so the assertion is
  // made there. It is on the RENDERED size — the number a reader's eye gets —
  // which is why the labels live in HTML beside the plot: a declaration of
  // 11px inside the box is 11px in the source and 6px on the device.
  //
  // The floor is the page's own smallest type. It cannot be met by moving the
  // labels back inside and declaring 20px, because the box would then scale
  // that to 20px only at the one width it was drawn for, and this walk runs at
  // the narrowest.
  await withApp(
    async (page, errors) => {
      await openFolds(page);
      const probe = await page.evaluate(() => {
        const out = [];
        for (const figure of document.querySelectorAll("main.market figure.chart")) {
          const pane = figure.querySelector("svg.pane");
          const box = pane.getBoundingClientRect();
          const sizes = [...figure.querySelectorAll(".plot-tick")].map((el) => {
            const declared = parseFloat(getComputedStyle(el).fontSize);
            // What the label is drawn at. Inside the box that is the declared
            // size times the box's own scale; in HTML the two are the same
            // number, and the point of the measurement is that they are.
            const scale = el.closest("svg") ? box.width / pane.viewBox.baseVal.width : 1;
            return Number((declared * scale).toFixed(2));
          });
          // Where the labels actually land, as a fraction of the plot. A tick
          // that names a level and does not sit at it is worse than no tick,
          // and it is not a thing a reader reports — it looks like a rendering
          // glitch. The grid positions each one with a percentage `top`, which
          // a relatively positioned grid item resolves against its GRID AREA:
          // a row sized to its own content makes every tick land within one
          // line-height of the top of the plot, on all six charts at once,
          // while every text assertion about them stays green.
          const spread = [...figure.querySelectorAll(".yaxis .plot-tick")].map(
            (el) =>
              (el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2 - box.top) /
              box.height
          );
          out.push({
            height: Math.round(box.height),
            labels: sizes.length,
            smallest: sizes.length ? Math.min(...sizes) : 0,
            highest: Math.min(...spread),
            lowest: Math.max(...spread),
            // A label that starts left of the page is one nobody reads either.
            offPage: [...figure.querySelectorAll(".plot-tick")].some(
              (el) => el.getBoundingClientRect().left < 0
            ),
          });
        }
        return { charts: out, scrollWidth: document.documentElement.scrollWidth };
      });

      assert.ok(probe.charts.length >= 5, `only ${probe.charts.length} charts found to measure`);
      for (const [i, chart] of probe.charts.entries()) {
        assert.ok(chart.labels >= 2, `chart ${i} draws ${chart.labels} axis labels at 360px`);
        assert.ok(
          chart.smallest >= 11,
          `chart ${i} renders its smallest axis label at ${chart.smallest}px on a 360px ` +
            "viewport. --fs-micro is 11px and it is the floor for the whole site; a chart " +
            "that scales its own type below it is unreadable on the device most readers " +
            "arrive on."
        );
        assert.ok(
          chart.height >= 110,
          `chart ${i} draws a plot ${chart.height}px tall at 360px — the marks have less ` +
            "vertical room than a line of body copy"
        );
        assert.equal(chart.offPage, false, `chart ${i} hangs an axis label off the left edge`);
        // Every chart on this page has zero inside its scale and prints it, so
        // the bottom label is at the foot of the plot. How high the top one
        // sits is data — an axis rounded out to its step puts the topmost tick
        // above the series' own peak — so what is asserted here is that the
        // labels SPAN the box rather than where each one lands.
        assert.ok(
          chart.lowest > 0.9,
          `chart ${i} puts its lowest axis label at ${(chart.lowest * 100).toFixed(0)}% of the ` +
            "plot's height. Zero is inside every scale on this page and belongs at the foot of it."
        );
        assert.ok(
          chart.lowest - chart.highest > 0.4,
          `chart ${i} bunches its axis labels into ${((chart.lowest - chart.highest) * 100).toFixed(0)}% ` +
            "of the plot's height. They are supposed to span it — a tick naming a level and not " +
            "sitting at that level names nothing, and it reads as a rendering glitch rather than " +
            "as a wrong axis."
        );
      }
      assert.equal(
        probe.scrollWidth,
        360,
        `the page scrolls sideways at 360px (${probe.scrollWidth}px wide). A chart, a table ` +
          "or a card is wider than the viewport and is not inside a scroll box of its own."
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    { viewport: { width: 360, height: 800 } }
  );
});

test("the marked columns are the quarters the year-on-year figure compares", { skip }, async () => {
  // The sawtooth on the count chart is the loudest thing on the page and it is
  // the calendar. The solid columns are what say so, the rest standing back — and
  // the wrong ones solid is worse than none, because it makes a claim: THESE are
  // the comparable ones.
  //
  // The failure it guards is drawing every fourth column by position. That is
  // the same quarter each year only while nothing is missing, and it is exactly
  // the mistake `quarterYearAgo` refuses to make with the numbers — a chart
  // marked one way and a percentage computed the other would disagree with
  // nothing to say which was right.
  const market = drawnMarket();
  if (!market) return; // no refresh in this checkout

  const periods = Object.keys(market.deals.series_by_period).sort();
  const quarter = periods[periods.length - 1].slice(-2);
  const want = periods.filter((p) => p.endsWith(quarter));
  /** As the mark says them, and with the no-break spaces of a page. */
  const named = (quarters) => quarters.map((p) => periodMonths(p, "bg"));

  await withApp(
    async (page, errors) => {
      const marked = await page.evaluate(() =>
        [...document.querySelectorAll("main.market #volume figure.chart rect.plot-bar")]
          .filter((r) => getComputedStyle(r).opacity === "1")
          .map((r) => r.querySelector("title").textContent.split(":")[0])
      );
      assert.deepEqual(
        marked,
        named(want),
        "the solid columns are not the quarters that share the newest reading's place in the " +
          "year. A mark on a chart is a claim about which columns are comparable."
      );
      assert.ok(
        marked.length > 1 && marked.length < periods.length,
        `${marked.length} of ${periods.length} columns are marked — a mark on all of them or on ` +
          "one of them names nothing."
      );

      // …and the key names them. A difference nobody can look up is decoration.
      const keys = await page
        .locator("main.market #volume figure.chart figcaption .key.part")
        .allInnerTexts();
      assert.equal(keys.length, 1, `the count chart draws ${keys.length} keys`);
      assert.ok(keys[0].trim().length > 8, `the key reads "${keys[0]}"`);
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    {}
  );

  // **The committed payload cannot tell the two rules apart, and a test that
  // cannot go red is not a guard.** Its quarters run unbroken, so every fourth
  // column by POSITION is also the same quarter by LABEL — the mutation this
  // test exists to catch passes against the shipped data. So one quarter is
  // dropped on the way to the tab: positional marking then walks onto the
  // quarters either side of the gap, and label marking does not move at all.
  // The same device `servedStale` uses for the freshness verdict, and the same
  // reason — the state under test is one no committed file can produce.
  const gapped = periods.find((p, i) => i > 4 && !p.endsWith(quarter));
  await withApp(
    async (page, errors) => {
      const marked = await page.evaluate(() =>
        [...document.querySelectorAll("main.market #volume figure.chart rect.plot-bar")]
          .filter((r) => getComputedStyle(r).opacity === "1")
          .map((r) => r.querySelector("title").textContent.split(":")[0])
      );
      assert.deepEqual(
        marked,
        named(want.filter((p) => p !== gapped)),
        `with ${gapped} missing from the series, the solid columns are no longer the quarters that ` +
          "share the newest reading's place in the year — so it is counting columns rather than " +
          "reading their periods, which is the mistake the year-on-year arithmetic refuses to make."
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    {},
    async (page) => {
      const series = { ...market.deals.series_by_period };
      delete series[gapped];
      const served = { ...market, deals: { ...market.deals, series_by_period: series } };
      await page.route("**/data/published/house_market.json", (route) =>
        route.fulfill({ contentType: "application/json", body: JSON.stringify(served) })
      );
    }
  );
});

test("no period reaches a reader in the notation the pipeline keys it by", { skip }, async () => {
  // A series states its own window as the keys the payload uses — `2006-Q1`,
  // `2025-Q4` — and `periodLong` is what turns one into «Q1 2006». Four of the
  // six charts put the raw key into their text alternative while the two beside
  // them read the formatted one, so the same plot was described one way to a
  // screen reader and the other way to an eye, on the page whose smallest
  // promise is that a figure and its period are legible together.
  //
  // Every surface is walked, because they fail separately: a caption is
  // rendered by the template and a text alternative is assembled inside a `t()`
  // slot, and the one nobody looks at is the one that goes stale.
  //
  // The marks' own `<title>`s are read too. They come up under a resting pointer
  // over the line that says the same point, and «2026-Q3» beside «юли–септември
  // 2026 г.» is one quarter under two names.
  await withApp(
    async (page, errors) => {
      await openFolds(page);
      const ISO = /\d{4}-(?:Q[1-4]|\d{2})\b/;
      const found = await page.evaluate(() => {
        const main = document.querySelector("main.market");
        const out = [];
        for (const el of main.querySelectorAll("[aria-label]")) {
          out.push(["aria-label", el.getAttribute("aria-label")]);
        }
        for (const el of main.querySelectorAll("svg title")) out.push(["mark", el.textContent]);
        out.push(["visible text", main.innerText]);
        return out;
      });

      const offenders = [];
      for (const [where, text] of found) {
        const hit = ISO.exec(text ?? "");
        if (hit) offenders.push(`${where}: ${hit[0]} — ${text.trim().slice(0, 100)}`);
      }
      assert.deepEqual(
        offenders,
        [],
        `these reach a reader as a payload key rather than as a period:\n  ` +
          `${offenders.join("\n  ")}\n\nformat.js#periodLong is what every other period on ` +
          "this page goes through, and it returns the same string for an annual series — so a " +
          "period that skips it is invisible until the series stops being annual."
      );

      // The line to cite a table by, which leaves the page as a sentence: a
      // year in it takes its «г.», where a source line prints the year alone.
      const cited = await page.evaluate(async () => {
        const all = [...document.querySelectorAll("main.market .takeaway")];
        for (const one of all) one.querySelectorAll("button")[1].click();
        await new Promise((r) => setTimeout(r, 100));
        return all.map((one) => one.querySelector(".cited").textContent);
      });
      assert.ok(cited.length > 5, `only ${cited.length} tables can be cited`);
      for (const line of cited) assert.match(line, /\d{4}\sг\. Евростат/, line);
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    {}
  );
});

test("every chart publishes its own numbers, and every mark names itself", { skip }, async () => {
  // A plot shows a shape and hides every value in it. Twenty-one years of an
  // index is exactly the case where a reader wants ONE quarter and the chart
  // cannot give it to them — and a `<title>` answers that for a pointer only,
  // which leaves out touch, the keyboard and every screen reader.
  //
  // So each chart is also published as a real table, in its section's
  // disclosure. That is the WCAG text alternative, the way to read an exact
  // figure off eighty-five quarters, and what makes the page quotable.
  await withApp(
    async (page, errors) => {
      const charts = page.locator("main.market figure.chart svg");
      const n = await charts.count();
      assert.ok(n >= 5, `${n} charts`);
      for (let i = 0; i < n; i += 1) {
        const marks = charts.nth(i).locator("rect.plot-bar, rect.plot-hit");
        const titled = await marks.locator("title").count();
        const total = await marks.count();
        assert.ok(total > 4, `chart ${i} draws ${total} inspectable marks`);
        assert.equal(
          titled,
          total,
          `chart ${i} has ${titled} named marks against ${total} drawn — a bar a reader ` +
            "cannot put a period and a value to is a shape rather than a figure"
        );
      }

      const own = await page.locator("main.market figure.chart").evaluateAll((figs) =>
        figs.map((fig) => {
          const section = fig.closest("section, details.fold");
          const marks = fig.querySelectorAll("svg :is(rect.plot-bar, rect.plot-hit)").length;
          const table = [...section.querySelectorAll("details.numbers")].find(
            (d) => d.querySelectorAll("tbody tr").length === marks
          );
          // `textContent`, because the summary is inside a closed disclosure.
          return { at: section.id, marks, says: table?.querySelector("summary").textContent ?? "" };
        })
      );
      for (const { at, marks, says } of own) {
        assert.ok(
          says.includes(String(marks)),
          `#${at} draws ${marks} points, and no table in it is headed with that many: «${says}». ` +
            "A `<title>` is unreachable by touch, by keyboard and by a screen reader."
        );
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    {}
  );
});

test("a chart of several lines names each beside its own stroke", { skip }, async () => {
  await withApp(async (page, errors) => {
    const charts = await linesNamed(page, "main.market");
    assert.ok(charts.length >= 6, `${charts.length} charts of several lines`);
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/market/");
});

test("the ring in a key is the ring on its own line", { skip }, async () => {
  await withApp(async (page, errors) => {
    // A key one hue away from the point it explains explains another line. With two
    // rings on a chart it is the main line's, which is painted last.
    const rings = await page.locator("main.market figure.chart").evaluateAll((figures) =>
      figures.flatMap((figure) => {
        const key = figure.querySelector(".key.carried.dot");
        const point = [...figure.querySelectorAll(".plot-last.carried")].at(-1);
        if (!key && !point) return [];
        return [
          {
            at: figure.closest("[id]").id,
            key: key && getComputedStyle(key, "::before").borderTopColor,
            point: point && getComputedStyle(point).stroke,
          },
        ];
      })
    );
    assert.ok(rings.length, "no chart carries a point past its publisher");
    for (const { at, key, point } of rings) assert.equal(key, point, `#${at}`);
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/market/");
});

test(
  "every chart answers a pointer and the arrow keys with the point under them",
  { skip },
  async () => {
    for (const width of [1280, 360]) {
      await withApp(
        async (page, errors) => {
          await openFolds(page);
          await chartsRead(page, { main: "main.market", width, charts: 5 });
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        "/market/",
        { viewport: { width, height: 900 } }
      );
    }
  }
);

test("the page shows the published figures, not a fallback", { skip }, async () => {
  // Read out of the payloads rather than written down here: a literal passes
  // for one quarter and then reports a refreshed market as a regression.
  const market = drawnMarket();
  const structure = payload("house_market_structure");
  if (!market || !structure) return; // no refresh in this checkout

  const period = market.ref_period;
  const deals = market.deals.series_by_period[period].total;
  const owners = structure.tenure.owner_pct;

  await withApp(
    async (page, errors) => {
      await openFolds(page);
      const body = await page.locator("main.market").innerText();
      // Digits only: the page groups thousands in the reader's own language,
      // and asserting on the separator would be asserting on the formatter.
      const digits = body.replace(/[\s .,]/g, "");
      assert.ok(
        digits.includes(String(Math.round(deals))),
        `the published deal count ${deals} at ${period} is not on the page`
      );
      assert.ok(
        digits.includes(String(owners).replace(".", "")),
        `the published owner-occupier share ${owners}% is not on the page`
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    {}
  );
});

test("every figure of ours says so, and links what reproduces it", { skip }, async () => {
  // Eurostat permit derivation on condition it is stated clearly to the end
  // user. That is the licence half. The other half is the point of the page: a
  // reader who thinks a number is invented can open the query behind it and get
  // the same digits back, and a disclosure with no link discharges the first
  // obligation while failing the second. The note is folded away, so the line
  // under the figure says it too: a reader who opens nothing has been told.
  await withApp(
    async (page, errors) => {
      await openFolds(page);
      const notes = await page.locator("main.market p.ours").evaluateAll((els) =>
        els.map((el) => ({
          at: el.closest("section, details.fold").id,
          text: el.textContent.replace(/\s+/g, " ").trim(),
          queries: el.querySelectorAll('a[href*="ec.europa.eu"]').length,
          // The words beside the figure, with nothing in the section opened.
          beside: [...el.closest("section, details.fold").querySelectorAll(".src .mine")]
            .filter((mine) => mine.checkVisibility() && !mine.closest("details:not(.fold)"))
            .map((mine) => mine.innerText.trim()),
        }))
      );
      assert.ok(notes.length >= 6, `only ${notes.length} derived figures disclose themselves`);
      for (const { at, text, queries, beside } of notes) {
        assert.match(text, /наша сметка/i, `#${at}: the note does not say the figure is ours`);
        assert.match(text, /Евростат не отговаря/, `#${at}: no word on who is not answerable`);
        assert.ok(
          queries >= 1,
          `#${at}: links nothing a reader could re-run: ${text.slice(0, 80)}`
        );
        assert.ok(
          beside.some((words) => /наша сметка/i.test(words)),
          `#${at}: only the closed disclosure says a figure of the section is ours`
        );
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    {}
  );
});

test("the two city tables are dated, and draw a fall as a real minus", { skip }, async () => {
  // Two things a reader takes off these tables without being told, and both are
  // claims the markup has to actually make.
  //
  // The period: имот.bg's day, the wage quarter and НСИ's two city files are
  // four releases, and any of them can fall behind. The caption and the line
  // under the table date the columns, and a cell of another quarter carries its
  // own. One of НСИ's cities is served a quarter late and falling here: the
  // committed files agree, and there are quarters in which no city fell.
  //
  // The sign: a hand-rolled `x > 0 ? "+" : ""` renders a fall with
  // `toLocaleString`'s hyphen — narrower than the U+2212 the rest of the site
  // draws, and read as a dash rather than as a minus in a column of percentages.
  const nsi = payload("nsi_housing");
  const cityPrice = payload("city_price");
  const pay = payload("region_salary");
  if (!nsi || !cityPrice || !pay) return; // no refresh in this checkout
  const block = nsi.city_deals_yoy;
  const [behind, ...others] = block.cities;
  const served = {
    ...nsi,
    city_deals_yoy: {
      ...block,
      cities: [{ ...behind, ref_period: "2019-Q1", value_pct: -4.2 }, ...others],
    },
  };

  await withApp(
    async (page, errors) => {
      const m2 = page.locator("main.market #m2");
      const table = m2.locator("table.fig-table.m2");
      const caption = (await table.locator("caption").innerText()).replace(/\s/g, " ");
      const read = dateShort(imotDay(cityPrice), "bg").replace(/\s/g, " ");
      assert.ok(caption.includes(read), `the prices are not dated ${read}: ${caption}`);
      const line = await m2.locator(".show > .src").innerText();
      assert.ok(
        line.includes(periodMonths(pay.ref_period, "bg").replace(/ г\.$/, "")),
        `the wage quarter is not under the table: ${line}`
      );
      const cells = await table.locator("tbody td").allInnerTexts();
      assert.equal(cells.length, cityPrice.cities.length * 3, "a city or a column is missing");

      const six = page.locator("main.market #prices table.fig-table.year");
      const dated = await page
        .locator("main.market #prices .scroll:has(table.year) + .src")
        .innerText();
      assert.ok(
        dated.includes(
          periodMonths(nsi.national_price_index_yoy.ref_period, "bg").replace(/ г\.$/, "")
        ),
        `НСИ's quarter is not under their table: ${dated}`
      );
      const late = six.locator("tbody tr").nth(3);
      assert.match(
        (await late.locator("td").last().innerText()).trim(),
        /януари–март 2019/,
        "a cell of an older quarter reads as the table's own"
      );
      // The three rows over the cities are НСИ's too, sales and prices of one
      // quarter, so the one city served late is the only cell with a date.
      assert.equal(
        await six.locator("small.q").count(),
        1,
        "a cell of the table's quarter is dated, or one of another is not"
      );

      const changes = [...cells, ...(await six.locator("tbody td").allInnerTexts())];
      const ascii = changes.filter((c) => /(^|\s)-\d/.test(c));
      assert.deepEqual(
        ascii,
        [],
        `these cells draw a fall with U+002D: ${ascii.join(", ")}. format.js#percentSigned ` +
          "uses U+2212, which is what every other figure on the site is drawn with."
      );
      // …and a sign is actually being drawn, so the rule above is not passing
      // on tables of unsigned numbers.
      assert.ok(
        changes.some((c) => c.includes("\u22124,2%")),
        "the city that fell carries no minus"
      );

      // Both histories reach the page: НСИ publish a sales series per city as
      // well as a price series, over a shorter window. The two are told apart by
      // the counts in their own summaries, which come from the series' lengths.
      const lengths = ["city_price_index_yoy", "city_deals_yoy"].map(
        (b) => Object.keys(nsi[b]?.cities?.[0]?.series_by_period ?? {}).length
      );
      assert.ok(lengths[0] > 2 && lengths[1] > 2, `city series lengths: ${lengths.join(", ")}`);
      const summaries = await page
        .locator("main.market #prices details.numbers summary")
        .allTextContents();
      for (const [i, n] of lengths.entries()) {
        assert.ok(
          summaries.some((text) => new RegExp(`\\b${n}\\b`).test(text)),
          `no disclosure publishes the ${n}-quarter city series ` +
            `(${["prices", "sales counts"][i]}): the page shows only its newest cell`
        );
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    {},
    async (page) => {
      await page.route("**/data/published/nsi_housing.json", (route) =>
        route.fulfill({ contentType: "application/json", body: JSON.stringify(served) })
      );
    }
  );
});

test("the city table sorts by the head a reader presses, and says which", { skip }, async () => {
  // Read off the cells a reader sees, not off the view: a head whose button
  // re-sorts nothing, a sort that floats a city with no figure to the top, and
  // a `th` that never says which way the rows run are three tables
  // that look sorted to whoever wrote them.
  const figure = (text) => {
    const t = text.split("\n")[0].trim();
    if (t === "\u2014") return null;
    return Number(
      t
        .replace(/[^\d,.\u2212-]/g, "")
        .replace(/\s/g, "")
        .replace(",", ".")
        .replace("\u2212", "-")
    );
  };
  await withApp(
    async (page, errors) => {
      const table = page.locator("main.market #m2 table.fig-table.m2");
      const heads = table.locator("thead th");
      const column = async (i) =>
        (await table.locator(`tbody tr > :nth-child(${i + 1})`).allInnerTexts()).map(figure);
      const sortedOn = async () =>
        heads.evaluateAll((ths) => ths.map((th) => th.getAttribute("aria-sort") ?? ""));
      const press = async (i) => {
        await heads.nth(i).locator("button.sort").click();
        await page.waitForTimeout(50);
      };
      const ordered = (values, dir) => {
        const shown = values.filter((v) => v !== null);
        const lastShown = values.findLastIndex((v) => v !== null);
        const firstGap = values.indexOf(null);
        assert.ok(firstGap === -1 || firstGap > lastShown, `a dash sorts among figures: ${values}`);
        for (let i = 1; i < shown.length; i += 1) {
          const step = shown[i] - shown[i - 1];
          assert.ok(dir === "desc" ? step <= 1e-9 : step >= -1e-9, `${dir}, not: ${shown}`);
        }
        return shown.length;
      };

      // Served dearest first, which is the rank every city page names.
      let state = await sortedOn();
      assert.equal(state.filter(Boolean).length, 1, `${state} columns claim the sort`);
      assert.equal(state[1], "descending", "the price column does not say the table is its");
      ordered(await column(1), "desc");

      // Years of pay, both ways; the cities without a figure stay at the foot.
      await press(3);
      state = await sortedOn();
      assert.deepEqual([state[1], state[3]], ["", "descending"], `after one press: ${state}`);
      const years = ordered(await column(3), "desc");
      assert.ok(years > 20, `${years} cities sorted by years of pay`);
      await press(3);
      assert.equal((await sortedOn())[3], "ascending", "a second press does not turn it round");
      ordered(await column(3), "asc");

      // The year's change: a city with none stays at the foot either way.
      await press(2);
      ordered(await column(2), "desc");
      await press(2);
      ordered(await column(2), "asc");

      // A name sorts A to Я on its first press, in the reader's alphabet.
      await press(0);
      assert.equal((await sortedOn())[0], "ascending");
      const names = (await table.locator("tbody th").allInnerTexts()).map((n) => n.trim());
      assert.deepEqual(
        names,
        [...names].sort((a, b) => a.localeCompare(b, "bg"))
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    {}
  );
});

test(
  "the tenure table shows every share the survey publishes, and they add up",
  { skip },
  async () => {
    // The table showed four of the six shares EU-SILC publish, and the two it
    // left out are the ones that make the rest legible: 84.4% own with no loan at
    // all — which is the fact two paragraphs elsewhere on the page lean on, and a
    // reader had to subtract to find it — and 11.7% pay a reduced rent or none,
    // which is by far the larger half of renting here, so a table showing only
    // the market-price half described the smaller case.
    //
    // Read off the payload rather than listed here, so a share Eurostat add later
    // fails this instead of quietly not being drawn. The sum is the other half:
    // owners and renters are on one base and add to the published total, which is
    // the check a reader can make with their eyes and the reason it is a table.
    const structure = payload("house_market_structure");
    if (!structure) return; // no refresh in this checkout
    const tenure = structure.tenure;
    const shares = Object.entries(tenure).filter(
      ([key, value]) => key.endsWith("_pct") && key !== "total_pct" && Number.isFinite(value)
    );
    assert.ok(shares.length >= 6, `the tenure block publishes ${shares.length} shares`);
    assert.ok(
      Math.abs(tenure.owner_pct + tenure.rent_pct - tenure.total_pct) < 0.15,
      `owners (${tenure.owner_pct}) and renters (${tenure.rent_pct}) do not add to the published ` +
        `total (${tenure.total_pct}). The table says they are shares of one and the same base.`
    );

    await withApp(
      async (page, errors) => {
        await openFolds(page);
        // Located by its own class rather than by position: the numbers tables
        // under the charts are `table.fig-table` too, so an index counts past
        // several of them and lands somewhere else the day a chart is added.
        const rows = await page.locator("main.market table.fig-table.tenure").innerText();
        const digits = rows.replace(/[\s .,]/g, "");
        const missing = shares
          .filter(([, value]) => !digits.includes(String(value).replace(".", "")))
          .map(([key, value]) => `${key} = ${value}%`);
        assert.deepEqual(
          missing,
          [],
          `the tenure table does not draw these published shares: ${missing.join(", ")}. ` +
            "Every one of them is a share of the same base, and the ones left out are the ones " +
            "that make the column add up to the total the prose claims it adds up to."
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/market/",
      {}
    );
  }
);

test("a table of periods opens on its newest", { skip }, async () => {
  // The box shows ten rows and says nothing of the seventy under them, so a
  // table that starts in 2005 answers «какво излезе» with twenty-year-old rows.
  for (const path of ["/market/", "/how/", "/market/sofiya/"])
    await withApp(
      async (page) => {
        const years = await page.locator("main table").evaluateAll((tables) =>
          tables
            .map((table) => [...table.querySelectorAll("tbody th[scope=row]")])
            .map((heads) =>
              heads.map((th) => Number(/\b(?:19|20)\d\d\b/.exec(th.textContent)?.[0]))
            )
            .filter((column) => column.length > 2 && column.every(Number.isFinite))
        );
        assert.ok(years.length, `${path} has no table of periods`);
        for (const column of years)
          assert.deepEqual(
            column,
            [...column].sort((a, b) => b - a),
            `${path}: a table runs ${column[0]} to ${column.at(-1)}`
          );
      },
      path,
      {}
    );
});

test("pressing an област's name draws its people, and says which", { skip }, async () => {
  // The chart in §people is one place at a time and the table's names are the
  // only way to change which. A press that redraws nothing, or redraws while
  // the label and the pressed state stay put, leaves a reader reading the
  // country's line under another place's name.
  const structure = payload("house_market_structure");
  if (!structure?.population) return; // no refresh in this checkout
  const counts = structure.population.series_by_region.vidin.TOTAL;
  const newest = Object.keys(counts).sort().at(-1);

  await withApp(
    async (page, errors) => {
      await openFolds(page);
      const section = page.locator("main.market #people");
      const vidin = section.locator("button.pick", { hasText: "Видин" });
      const country = section.locator("button.pick", { hasText: "България" });
      assert.equal(
        await country.getAttribute("aria-pressed"),
        "true",
        "the country is not drawn first"
      );

      await vidin.click();
      await page.waitForTimeout(100);
      assert.equal(
        await vidin.getAttribute("aria-pressed"),
        "true",
        "the pressed name does not say so"
      );
      assert.equal(
        await country.getAttribute("aria-pressed"),
        "false",
        "two places claim the chart"
      );
      assert.match(
        await section.locator(".panel").innerText(),
        /Видин/u,
        "the label still names another place"
      );
      // The newest year's head count, read off the numbers under the chart.
      const cell = await section
        .locator("details.numbers tbody tr")
        .first()
        .locator("td")
        .first()
        .textContent();
      assert.equal(
        cell.replace(/\D/g, ""),
        String(counts[newest]),
        `the chart's numbers are not Видин's: ${cell} for ${newest}`
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    {}
  );
});

test(
  "every file offered is Eurostat's, says so at its head, and is the table it sits by",
  { skip },
  async () => {
    for (const lang of ["bg", "en"]) {
      const path = lang === "en" ? "/en/market/" : "/market/";
      await withApp(
        async (page, errors) => {
          await openFolds(page);
          await filesOffered(page, { main: "main.market", route: "/market/", lang });
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        path,
        {}
      );
    }
  }
);

test(
  "the section row sticks under a wide masthead only where both fit a fifth of the window",
  { skip },
  async () => {
    // Two stuck rows over a fifth of the window cover what they are there to
    // reach, which is the masthead's own rule, and a phone keeps the row in
    // the page. Where it does stick, a jump to a section has to land below it
    // as well as below the masthead.
    const cases = [
      ["/market/", { width: 1440, height: 1200 }, "#deal", true],
      ["/market/varna/", { width: 1440, height: 900 }, "#pay", true],
      ["/market/", { width: 360, height: 740 }, "#deal", false],
      // Two rows of chips here would fit the fifth, and an open city list
      // would then be stuck over a phone's page.
      ["/en/market/varna/", { width: 360, height: 740 }, "#pay", false],
    ];
    for (const [path, viewport, target, sticks] of cases) {
      await withApp(
        async (page, errors) => {
          // The row is measured once the bundle runs, and says so on the root.
          await page.waitForFunction(
            () => document.documentElement.style.getPropertyValue("--move-h") !== ""
          );
          const at = await page.evaluate(async (target) => {
            const frames = async (n) => {
              for (let i = 0; i < n; i++) await new Promise((done) => requestAnimationFrame(done));
            };
            scrollTo(0, 3000);
            await frames(4);
            const above = parseFloat(
              getComputedStyle(document.documentElement).getPropertyValue("--masthead-h")
            );
            const row = document.querySelector("main nav.move").getBoundingClientRect();
            document.querySelector(target).scrollIntoView();
            await frames(4);
            return {
              above,
              top: row.top,
              height: row.height,
              lands: document.querySelector(target).getBoundingClientRect().top,
              under: document.querySelector("main nav.move").getBoundingClientRect().bottom,
              room: innerHeight / 5,
            };
          }, target);
          const where = `${path} at ${viewport.width}x${viewport.height}`;
          if (sticks) {
            assert.ok(
              Math.abs(at.top - at.above) < 1,
              `${where}: the row is at ${at.top}, not under the masthead at ${at.above}`
            );
            assert.ok(
              at.above + at.height <= at.room,
              `${where}: the two stuck rows take more than a fifth`
            );
            assert.ok(
              at.lands >= at.under,
              `${where}: ${target} lands at ${at.lands}, under the row ending at ${at.under}`
            );
          } else {
            assert.ok(
              at.top < 0,
              `${where}: the row stays on screen at ${at.top} when it does not fit`
            );
            assert.ok(at.lands >= at.above, `${where}: ${target} lands under the masthead`);
          }
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        path,
        { viewport, ...(viewport.width < 500 ? { hasTouch: true, isMobile: true } : {}) }
      );
    }
  }
);

test("the market page has no input of any kind", { skip }, async () => {
  // The same rule `/how/` follows. Every derived value on this page takes
  // payloads rather than scalars precisely so a reader's own figure has no
  // signature to be threaded into — a control appearing here is the first
  // visible sign that stopped being true.
  await withApp(
    async (page, errors) => {
      for (const selector of ["input", "textarea", "select", '[contenteditable="true"]']) {
        assert.equal(
          await page.locator(`main.market ${selector}`).count(),
          0,
          `the market page grew a <${selector}>. It is a page of national ` +
            "figures and it takes nothing from the reader."
        );
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    {}
  );
});

test("both languages reach the served HTML, in both trees", { skip }, async () => {
  // The page is built to be quoted, so what a crawler is served has to carry
  // the words. `.l-bg` / `.l-en` pairs both ship and CSS hides one; a caption
  // picked by the language store would reach a crawler in one language only.
  for (const [path, shown, hidden] of [
    ["/market/", ".l-bg", ".l-en"],
    ["/en/market/", ".l-en", ".l-bg"],
  ]) {
    await withApp(
      async (page, errors) => {
        assert.ok(
          await page.locator(`main.market ${shown}`).first().isVisible(),
          `${path} does not draw its own language`
        );
        assert.equal(
          await page.locator(`main.market ${hidden}:visible`).count(),
          0,
          `${path} draws the other language as well as its own`
        );
        // …and the hidden half is nonetheless present in the document, which is
        // the half a crawler reads.
        assert.ok(
          (await page.locator(`main.market ${hidden}`).count()) > 0,
          `${path} ships no ${hidden} at all — the other language is missing ` +
            "from the served HTML rather than merely hidden"
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      {}
    );
  }
});

test("the English page names every publisher in its own alphabet", { skip }, async () => {
  // «НСИ» and "NSI" both reached the English page, once inside a single
  // sentence: "The price changes are NSI's — … Every value is a cell НСИ
  // published." One body, two names, and a reader with no Cyrillic cannot tell
  // that they are the same institution — on the page whose argument is that
  // every figure can be traced to whoever published it.
  //
  // The COPY layer transliterates already (NSI, BNB, ECB, Eurostat) and
  // `verify_copy.mjs` §"every COPY string is written in its own alphabet" holds
  // it there. What that rule cannot see is the long bilingual prose inlined in
  // the component, which is most of the words on this page (site/AGENTS.md
  // §Copy says why it is inlined). This is the same rule over the rendered
  // result, which is where the two halves finally meet.
  //
  // **Asserted over what a reader is SERVED, not over the source.** The `/en/`
  // tree is the prerendered English half with the Bulgarian stripped, so any
  // Cyrillic left in it is Cyrillic on an English page — no flattening, no
  // guessing which span a template literal will land in.
  await withApp(
    async (page, errors) => {
      await openFolds(page);
      const cyrillic = await page.evaluate(() => {
        const text = document.querySelector("main.market").innerText;
        // Reported with enough either side to find the sentence it is in. A
        // bare list of letters names the alphabet and not the place.
        return [...text.matchAll(/[\p{Script=Cyrillic}]+/gu)].map((m) =>
          text.slice(Math.max(0, m.index - 45), m.index + m[0].length + 25).replace(/\s+/g, " ")
        );
      });
      assert.deepEqual(
        cyrillic,
        [],
        `the English market page carries Cyrillic:\n  ${cyrillic.join("\n  ")}\n\n` +
          "Publishers are named the way COPY names them — NSI, BNB, ECB, Eurostat, imot.bg. " +
          "The footer's «Данни от Евростат / ЕЦБ / НСИ / БНБ / имот.bg» is a licence " +
          "condition and lives outside main (docs/legal.md)."
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/en/market/",
    {}
  );
});

test("the market page is reachable from the calculator, and links back", { skip }, async () => {
  // Several entry points, and the one that converts is the home row's: a
  // reader just told how many years of pay a home costs is the reader already
  // asking what the market is doing. The masthead serves everyone: on a wide
  // screen through «Имоти», which opens on it.
  await withApp(
    async (page, errors) => {
      assert.ok(
        (await page.locator('main a[href="/market/"]').count()) >= 1,
        "the calculator's own page offers no route to /market/, only the chrome around it"
      );
      await page.locator('header.site button[aria-controls="homes-panel"]').click();
      await page.locator('#homes-panel a[href="/market/"]').click();
      await page.waitForURL(/\/market\/?$/);
      assert.ok(await page.locator("main.market").count(), "the masthead's entry did not land");
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/",
    {}
  );

  await withApp(
    async (page, errors) => {
      assert.ok(
        (await page.locator('main.market a[href="/how/"]').count()) >= 1,
        "the market page offers no route to /how/"
      );
      assert.ok(
        (await page.locator('main.market a:is([href="/"], [href^="/#"])').count()) >= 1,
        "the market page offers no route back to the calculator"
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    {}
  );
});

// ---------------------------------------------------------------------------
// The treatment every table on this page and on `/how/` is drawn with
// ---------------------------------------------------------------------------
//
// `fig-table.css` is one stylesheet mounted by two entries, and the three
// assertions below are about it rather than about `/market/`. They live here
// because this is the page that draws fifty-one of these tables, so a rule that
// stopped working has fifty-one places to show — and because a `main.national`
// selector and a `main.market` one measure the same rule twice. The first of
// them walks every page with a scroll box, because a hidden column is reached
// or lost the same way whichever stylesheet drew the box.

test(
  "a table or a menu wider than its box says so, and scrolls under the reader's own keys",
  { skip },
  async () => {
    // `overflow-x: hidden` clips exactly the columns `auto` would and leaves them
    // unreachable. Everything else about the box survives it: it still takes
    // focus, `role="region"` still announces it, `scrollWidth` still exceeds
    // `clientWidth`, and assigning `scrollLeft` from a script still moves it — so
    // proving the box scrolls BY setting `scrollLeft` proves nothing a reader
    // gets. An arrow key is the whole difference: under `hidden` the container is
    // not user-scrollable, and the last columns are gone for anybody without a
    // mouse.
    //
    // Every box on the pages that draw one, found by what it does rather than
    // by a class: the calculator's data panel hid 301px of table with no tab
    // stop, no name and nothing drawn to say so. At 360px, where these tables
    // overflow at all, and the calculator again at 600px: its panel stacks on
    // a phone and is a scroll box only from there to about 700px.
    //
    // And again as a browser with no scroll timeline, which is Firefox: the
    // script that stands in for it has to reach every box the stylesheet does.
    // The market page and the payslip's at 320px, the reflow width, where their
    // narrowest tables overflow.
    const noTimeline = (page) =>
      page.addInitScript(() => {
        const supports = CSS.supports.bind(CSS);
        CSS.supports = (...test) => !/animation-timeline/.test(test.join(" ")) && supports(...test);
        // And the stylesheet's own question: every block that needs one goes.
        addEventListener("DOMContentLoaded", () => {
          for (const sheet of document.styleSheets) {
            for (let i = sheet.cssRules.length - 1; i >= 0; i -= 1) {
              const rule = sheet.cssRules[i];
              if (
                rule instanceof CSSSupportsRule &&
                /animation-timeline/.test(rule.conditionText)
              ) {
                sheet.deleteRule(i);
              }
            }
          }
        });
      });
    // `/sdelka/`'s notary tariff and a city's tables fit a phone, and overflow
    // it at 200% text.
    const bigText = (page) =>
      page.addInitScript(() =>
        addEventListener("DOMContentLoaded", () => {
          document.documentElement.style.fontSize = "200%";
        })
      );
    const bigTextNoTimeline = async (page) => {
      await noTimeline(page);
      await bigText(page);
    };
    const SAID = new Map([
      [noTimeline, " with no scroll timeline"],
      [bigText, " at 200% text"],
      [bigTextNoTimeline, " at 200% text with no scroll timeline"],
    ]);
    // `/ceni/`'s tables have no scroll box and fit a phone even at 200% text,
    // because a long word in a row breaks before the figure moves out of sight
    // (the 200% card test in `verify_render_layout.mjs` holds it). Its menu of
    // divisions is the box there: a row of chips hidden past the edge is a
    // column hidden past it, reached or lost the same way.
    for (const [route, width, before] of [
      ["/ceni/", 360],
      ["/ceni/", 360, noTimeline],
      ["/", 360],
      ["/", 600],
      ["/how/", 360],
      ["/market/", 360],
      ["/credit/", 320],
      ["/market/varna/", 360, bigText],
      ["/salary/", 320],
      ["/sdelka/", 360, bigText],
      ["/", 600, noTimeline],
      ["/how/", 360, noTimeline],
      ["/market/", 320, noTimeline],
      ["/credit/", 320, noTimeline],
      ["/market/varna/", 360, bigTextNoTimeline],
      ["/salary/", 320, noTimeline],
      ["/sdelka/", 360, bigTextNoTimeline],
    ]) {
      await withApp(
        async (page, errors) => {
          if (route === "/salary/") await page.locator("#salPay").fill("1850");
          // Every disclosure, because most of these tables sit inside one.
          await page.evaluate(() => {
            for (const fold of document.querySelectorAll("details")) fold.open = true;
          });
          await page.waitForTimeout(400);

          // A scroll timeline is sampled once a frame, so each reading waits for
          // the frame after the scroll that it is a reading of.
          const boxes = await page.evaluate(async () => {
            const frame = () => new Promise((done) => requestAnimationFrame(() => done()));
            const found = [...document.querySelectorAll("body *")]
              .filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowX))
              .filter((el) => el.querySelector("table, ul") && el.clientWidth > 0);
            const lengths = () =>
              found.map((el) => {
                const style = getComputedStyle(el);
                return {
                  before: parseFloat(style.getPropertyValue("--more-before")) || 0,
                  after: parseFloat(style.getPropertyValue("--more-after")) || 0,
                };
              });
            const settle = async (left) => {
              for (const el of found) el.scrollLeft = left(el);
              await frame();
              await frame();
              return lengths();
            };
            const opened = lengths();
            const atEnd = await settle((el) => el.scrollWidth);
            const atStart = await settle(() => 0);
            return found.map((el, index) => {
              el.dataset.scrollBox = String(index);
              return {
                index,
                over: el.scrollWidth - el.clientWidth,
                opened: opened[index],
                atStart: atStart[index],
                atEnd: atEnd[index],
                name: el.getAttribute("aria-label") ?? "",
                role: el.getAttribute("role") ?? "",
                tabindex: el.getAttribute("tabindex"),
                masked: /gradient/.test(getComputedStyle(el).maskImage),
              };
            });
          });
          const wide = boxes.filter((box) => box.over > 4);
          assert.ok(
            wide.length > 0,
            `nothing on ${route} is wider than its box at ${width}px, so nothing here was tested`
          );

          // The fade is drawn only where there is hidden width, on the side it is
          // on. A fade on a table that fits promises columns that do not exist.
          for (const box of boxes.filter((b) => b.over <= 0)) {
            assert.deepEqual(
              [box.atStart.before, box.atStart.after],
              [0, 0],
              `${route}: the box around "${box.name}" fits and is still faded at an edge`
            );
          }
          for (const box of wide) {
            const where =
              `${route} at ${width}px${SAID.get(before) ?? ""}: ` +
              `the box around "${box.name || "(unnamed)"}" hides ${box.over}px`;
            assert.ok(
              box.masked &&
                box.opened.after > 0 &&
                box.atStart.after > 0 &&
                box.atStart.before === 0,
              `${where} to the right and draws nothing at that edge to say so`
            );
            assert.ok(
              box.atEnd.before > 0 && box.atEnd.after === 0,
              `${where} and, scrolled to its end, still fades the edge the reader has reached`
            );
            assert.ok(
              box.tabindex === "0" && box.role === "region" && box.name.trim(),
              `${where} and is not a named tab stop, so no key reaches those columns`
            );

            const target = page.locator(`[data-scroll-box="${box.index}"]`);
            await target.focus();
            await page.keyboard.press("ArrowRight");
            await page.waitForTimeout(200);
            const moved = await target.evaluate((el) => el.scrollLeft);
            assert.ok(
              moved > 0,
              `${where} and did not move under an arrow key, so those columns are ` +
                "unreachable by keyboard"
            );
          }
          // On paper the table is whole, and the lengths the script set from
          // the screen would fade its last column.
          await page.emulateMedia({ media: "print" });
          const inked = await page.evaluate(() =>
            [...document.querySelectorAll("[data-scroll-box]")].filter((el) => {
              const style = getComputedStyle(el);
              const fade = ["--more-before", "--more-after"].map((length) =>
                parseFloat(style.getPropertyValue(length))
              );
              return /gradient/.test(style.maskImage) && fade.some((length) => length > 0);
            })
          );
          assert.equal(inked.length, 0, `${route}: a table prints faded at its edge`);
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        route,
        { viewport: { width, height: 780 } },
        before
      );
    }
  }
);

test("no figure in a table touches the text of the row or column beside it", { skip }, async () => {
  // Cell padding is the only thing holding the columns of a ledger apart, and
  // losing it breaks the page in the way that leaves every other assertion
  // green: the figures are all still there, still right, still cited, and every
  // right-aligned number is drawn against the first letter of the next
  // column's label.
  //
  // Measured over the INK rather than over the boxes. A cell's border box is
  // the same width whatever its padding, so the gap that matters is between
  // where one cell's text stops and the next one's starts — a range over the
  // cell's contents is what gives that, and it reads whatever the row is made
  // of. The bound is well under the 10px `fig-table.css` sets and well over the
  // 1px rule left when the padding goes.
  await withApp(
    async (page, errors) => {
      await openFolds(page);
      const seen = await page.evaluate(() => {
        const ink = (cell) => {
          const range = document.createRange();
          range.selectNodeContents(cell);
          const r = range.getBoundingClientRect();
          return r.width > 0 && r.height > 0 ? r : null;
        };
        let columns = null;
        let rows = null;
        let pairs = 0;
        for (const table of document.querySelectorAll("main.market table.fig-table")) {
          const grid = [...table.querySelectorAll("tr")].map((tr) => [...tr.children].map(ink));
          for (const row of grid) {
            for (let i = 0; i + 1 < row.length; i += 1) {
              if (!row[i] || !row[i + 1]) continue;
              pairs += 1;
              const gap = row[i + 1].left - row[i].right;
              if (columns === null || gap < columns) columns = gap;
            }
          }
          for (let i = 0; i + 1 < grid.length; i += 1) {
            for (let c = 0; c < Math.min(grid[i].length, grid[i + 1].length); c += 1) {
              if (!grid[i][c] || !grid[i + 1][c]) continue;
              // The first row of a long table's second column is beside the
              // last row of its first, not under it.
              if (grid[i + 1][c].left > grid[i][c].right) continue;
              pairs += 1;
              const gap = grid[i + 1][c].top - grid[i][c].bottom;
              if (rows === null || gap < rows) rows = gap;
            }
          }
        }
        return { columns, rows, pairs };
      });
      assert.ok(seen.pairs > 200, `only ${seen.pairs} pairs of cells could be measured`);
      assert.ok(
        seen.columns >= 4,
        `the tightest pair of columns on the page leaves ${seen.columns}px between one ` +
          "cell's text and the next one's, so a figure is drawn against its neighbour"
      );
      assert.ok(
        seen.rows >= 6,
        `the tightest pair of rows leaves ${seen.rows}px between them, so the table ` +
          "reads as a block of digits rather than as lines"
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    {}
  );
});

test("the marked row is tinted, not merely carrying the class", { skip }, async () => {
  // `tr.mark` is a claim: it says WHICH row of the published table the figure
  // quoted above it came from. Drawn with no tint the claim is not made at all —
  // the row is still in the DOM, still classed, still the right row, and a
  // reader looking for the cell that backs the sentence has a table of
  // identical lines.
  await withApp(
    async (page, errors) => {
      const tints = await page.evaluate(() => {
        const bg = (el) => getComputedStyle(el).backgroundColor;
        const clear = "rgba(0, 0, 0, 0)";
        return {
          marked: [...document.querySelectorAll("main.market tr.mark")].map(bg),
          plain: [
            ...new Set([...document.querySelectorAll("main.market tbody tr:not(.mark)")].map(bg)),
          ],
          clear,
        };
      });
      assert.ok(tints.marked.length >= 3, `${tints.marked.length} rows are marked on the page`);
      for (const paint of tints.marked) {
        assert.notEqual(
          paint,
          tints.clear,
          "a marked row is drawn with no background at all, so nothing on screen " +
            "says which published row the figure above it was read off"
        );
        assert.ok(
          !tints.plain.includes(paint),
          `a marked row is painted ${paint}, which is what the rows around it are ` +
            "painted — the mark then distinguishes nothing"
        );
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    {}
  );
});
