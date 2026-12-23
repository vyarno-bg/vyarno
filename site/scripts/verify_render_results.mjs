/**
 * The answer card, and the cards under it that each ask one more question.
 *
 * This is where the reader's own number is placed against the country's, so
 * these are mostly about what may be said and when: a rank that waits for a
 * salary, a caveat that never travels without the figure it qualifies, a
 * disclosure that opens onto both languages, and a live region scoped to the
 * answer rather than to fifty numbers.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DIST } from "./render-dist.mjs";
import { openRows, searchPrices, shutdown, skip, withApp } from "./render-harness.mjs";
import { payrollToday, published } from "./published-payload.mjs";
import { COPY, PRESETS, t } from "../src/lib/content.js";
import { integer, number, percentSigned, periodLong } from "../src/lib/format.js";
import {
  bgGrossFromNet,
  bgNetSalary,
  homeYears,
  officialInflation,
  payrollParams,
  personalInflationDetailed,
  pocketPerMonth,
  pocketReal,
  rentBurden,
} from "../src/lib/mirror.js";
import { allItemsIndexQuery, EURO_BASE_YEAR, euroWindow } from "../src/lib/view/basket.js";
import { householdRaise, standStillPay } from "../src/lib/view/payroll.js";
import { basketBudget, leftoverIfHeldAsCash } from "../src/lib/view/spend.js";

/** One of the question cards under the calculator, by what it asks. */
const card = (page, name) => page.locator(`.m-more .q-${name}`);
/** What a reader sees of a card, on one line. */
const said = async (locator) => (await locator.innerText()).replace(/\s+/g, " ").trim();

test("the results card announces the headline, not fifty numbers", { skip }, async () => {
  // The whole `.m-card` was a polite live region, so a screen-reader user
  // dragging a slider had the big number, both bars, the verdict, eight ranked
  // rows, five result rows and the formula table re-announced on every tick.
  await withApp(async (page, errors) => {
    const cardIsLive = await page.locator('.m-card[aria-live="polite"]').count();
    assert.equal(
      cardIsLive,
      0,
      "the entire results card is a live region again — every slider tick " +
        "re-announces every number in it"
    );
    assert.ok(
      await page.locator('[aria-live="polite"][aria-atomic="true"]').count(),
      "the headline block lost its live region — the number the reader is " +
        "changing is no longer announced at all"
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the answer is drawn in a box that holds the type it is set in", { skip }, async () => {
  // `.r-eur` is the largest thing on the page, and every other assertion about
  // it reads its TEXT or its position, both of which survive the figure being
  // drawn into a line box with no height: a `line-height: 0` renders it as a
  // band of overlapping glyphs on the line above, and the suite goes green.
  //
  // Asserted against the figure's own computed `font-size` rather than a pixel
  // count, because the size is a `clamp()` on the viewport and the bound has to
  // mean the same thing at 360px as at 1280.
  await withApp(async (page, errors) => {
    const big = await page.locator(".r-eur").evaluate((el) => {
      const s = getComputedStyle(el);
      const { height, width } = el.getBoundingClientRect();
      return { fontSize: parseFloat(s.fontSize), height, width };
    });
    assert.ok(big.fontSize >= 40, `the answer is set at ${big.fontSize}px`);
    assert.ok(
      big.height >= big.fontSize,
      `the answer is ${big.height}px tall in ${big.fontSize}px type, so its glyphs are ` +
        "drawn outside the box that is supposed to carry them"
    );
    assert.ok(big.width > 0, "the answer occupies no width");

    // And nothing on the page is louder than it, in either half of the answer.
    const louder = await page.evaluate(() => {
      const size = parseFloat(getComputedStyle(document.querySelector(".r-eur")).fontSize);
      return [...document.querySelectorAll("main *")]
        .filter((el) => el.childElementCount === 0 && el.getClientRects().length)
        .filter((el) => parseFloat(getComputedStyle(el).fontSize) > size)
        .map((el) => el.textContent.trim().slice(0, 40));
    });
    assert.deepEqual(louder, [], `set larger than the answer: ${louder.join(" | ")}`);
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the rate says whose basket it is until the reader says otherwise", { skip }, async () => {
  // Every visitor arrives on Eurostat's weights, so the rate is the country's
  // until they move something. Three things have to hold at once for that to be
  // honest, and each fails differently: the label must not call it theirs, a
  // note must say whose it is, and the note must carry the route, because on a
  // phone the basket is a screen further down.
  await withApp(async (page, errors) => {
    const label = page.locator(".r-lbl");
    const note = page.locator(".m-card .m-preset-note");

    const before = (await label.innerText()).replace(/\s+/g, " ").trim();
    assert.doesNotMatch(
      before,
      /тво[яей]/i,
      `the headline claims the country's basket as the reader's: "${before}"`
    );
    assert.match(
      before,
      /средната кошница за България/,
      `the headline names no basket at all: "${before}"`
    );
    assert.equal(await note.count(), 1, "nothing on the card says whose basket the figure is");
    assert.match(
      (await note.innerText()).replace(/\s+/g, " ").trim(),
      /Евростат/,
      "the note does not name the basket the figure was computed from"
    );

    // The route lands the reader on the question the ready-made baskets answer,
    // not partway down them. Asserted as "on screen and
    // near the top" rather than at a pixel: the assertion is that the reader
    // arrives able to read the instruction.
    await page.setViewportSize({ width: 360, height: 780 });
    await page.waitForTimeout(200);
    await note.locator("button").click();
    await page.waitForTimeout(300);
    const box = await page.locator("#basket").boundingBox();
    assert.ok(
      box && box.y >= 0 && box.y < 200,
      `the basket heading sits at ${box ? Math.round(box.y) : "nowhere"}px after the route was taken`
    );

    // And the claim is earned the moment the reader describes anything: the
    // label takes «твоята» back and the note goes, because what it caveats has
    // stopped being true.
    await openRows(page);
    await page.locator("#sliders .cat > input[type=range]").nth(6).fill("40");
    await page.waitForTimeout(400);
    assert.match(
      (await label.innerText()).replace(/\s+/g, " ").trim(),
      /тво[яей]/i,
      "the headline still disowns a basket the reader has edited"
    );
    assert.equal(await note.count(), 0, "the note outlived the basket it was a caveat about");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the window the figure is measured over is a control beside it", { skip }, async () => {
  // The anchor decides which two dates the published index is read at, and the
  // answer, both rates and the ranked column are all different numbers under a
  // different one. A reader who never finds it never learns the
  // figure has a window — so the constraint is the DISTANCE, and the assertion
  // is that both fit one phone screen together rather than that the select sits
  // in a named element.
  await withApp(async (page, errors) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.waitForTimeout(200);

    const [select, figure] = await Promise.all([
      page.locator("#inAnchor").boundingBox(),
      page.locator(".r-eur").boundingBox(),
    ]);
    assert.ok(select && figure, "the window's control or the answer is gone");
    assert.ok(
      Math.abs(select.y - figure.y) < 780,
      `the window control is ${Math.round(Math.abs(select.y - figure.y))}px from the figure it ` +
        `governs, on a 780px screen`
    );

    // Changing it changes the answer. Without this the control could be moved
    // anywhere and left wired to nothing.
    const before = await page.locator(".r-eur").innerText();
    await page.locator("#inAnchor").selectOption("2020");
    await page.waitForTimeout(400);
    assert.notEqual(
      (await page.locator(".r-eur").innerText()).trim(),
      before.trim(),
      "the answer ignored the window it is measured over"
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("a figure measured since the euro names both of its months", { skip }, async () => {
  // «от еврото насам» is an event, and the figure under it covers however many
  // months Eurostat has published since: eleven is not a year, and a reader
  // who takes it for one compares it with the 12-month rate in the strip. So
  // the line under the window carries both ends, in the language of the page,
  // read against the payload the page fetched rather than a month typed here.
  const { categories } = JSON.parse(
    await readFile(join(DIST, "data", "published", "hicp_categories.json"), "utf8")
  );
  const months = euroWindow(categories);
  assert.ok(months, "the built payload does not offer the since-the-euro window");

  for (const [path, lang] of [
    ["/", "bg"],
    ["/en/", "en"],
  ]) {
    // The page's text is read with its spaces made plain, so the month's is too.
    const month = (period) => periodLong(period, lang).replace(/\s+/g, " ");
    await withApp(async (page, errors) => {
      await page.locator("#inAnchor").selectOption(String(EURO_BASE_YEAR));
      await page.waitForTimeout(400);

      const label = await said(page.locator(".m-window .when"));
      for (const end of [months.from, months.to]) {
        assert.ok(
          label.includes(month(end)),
          `${path}: the window reads "${label}" and never says ${month(end)}`
        );
      }
      // The sentence a reader sends on is the one place the window leaves the
      // page, with no select beside it to say how long it is.
      const sent = (await page.locator("section.share").innerText()).replace(/\s+/g, " ");
      assert.ok(
        sent.includes(month(months.from)) && sent.includes(month(months.to)),
        `${path}: the share block does not carry the window's months: "${sent.slice(0, 160)}"`
      );
      // The one-column layout repeats the window over the basket, and there
      // "since 2025" calls these months a year.
      for (const repeat of [".readout .when", ".readout .line"]) {
        const text = (await page.locator(repeat).textContent()).replace(/\s+/g, " ");
        assert.ok(
          text.toLowerCase().includes(COPY.sinceEuro[lang]) &&
            !text.includes(String(EURO_BASE_YEAR)),
          `${path}: ${repeat} words the since-the-euro window as a year: "${text.trim()}"`
        );
      }
      // And it is that window's figure: the default basket is the official
      // one, so the rate is Σ(w·r) at the December before the changeover.
      assert.equal(
        (await page.locator(".r-big").innerText()).replace(/\s+/g, ""),
        `${number(officialInflation(categories, EURO_BASE_YEAR), 1, lang)}%`,
        `${path}: the figure under the since-the-euro label is another window's`
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    }, path);
  }
});

test(
  "a since-anchor's bar names its weights, over Eurostat's own figure for the window",
  { skip },
  async () => {
    // Since 2020 the average basket is today's weights carried back five years,
    // 2 pp above Eurostat's index over the same months. The bar has to say whose
    // weights it holds and the card has to print theirs, with a link returning
    // the two index readings it divides; over the last 12 months the strip at
    // the top already is that window's figure.
    const read = async (name) =>
      JSON.parse(await readFile(join(DIST, "data", "published", `${name}.json`), "utf8"));
    const { categories } = await read("hicp_categories");
    const head = await read("hicp_headline");
    const since = (y) => 100 * (head.latest_index.value / head.index_by_year[String(y)] - 1);
    const flat = (s) => s.replace(/\s+/g, " ").trim();

    for (const [path, lang] of [
      ["/", "bg"],
      ["/en/", "en"],
    ]) {
      await withApp(async (page, errors) => {
        // The sentence as the reader sees it, figure included: the browser's
        // own reading of the markup, which is what `innerText` is compared to.
        const line = async (key, y) => {
          const html = t(key, lang, { p: number(since(y), 1, lang) });
          const text = await page.evaluate((h) => {
            const box = document.createElement("div");
            box.innerHTML = h;
            return box.textContent;
          }, html);
          return flat(`${text} ${COPY.allItemsCheck[lang]}`);
        };
        const bar = page.locator(".vbars .lab").last();
        const note = page.locator(".m-gap-note");
        assert.equal(
          await note.count(),
          0,
          `${path}: the 12-month view carries a since-anchor note`
        );

        // The basket's strip repeats the bar's figure, in full and on one line,
        // so it carries the bar's name, cut short where a cell is narrow.
        const strip = () =>
          page
            .locator(`.readout .l-${lang}`)
            .evaluateAll((els) => els.map((e) => e.textContent.replace(/\s+/g, " ")).join("|"));
        const stripNames = async (full, short) => {
          const text = await strip();
          assert.ok(
            text.includes(full[lang]) && text.includes(`${short[lang]} `),
            `${path}: the basket's strip names the bar's figure otherwise: «${text}»`
          );
        };

        await page.locator("#inAnchor").selectOption("2020");
        await page.waitForTimeout(400);
        assert.equal(flat(await bar.innerText()), COPY.averageBasketToday[lang]);
        assert.ok(
          flat(await page.locator(".r-lbl").innerText()).includes(COPY.averageBasketToday[lang]),
          `${path}: the rate is labelled with other weights than its own`
        );
        await stripNames(COPY.readoutAverageToday, COPY.readoutAverageToday);
        assert.equal(flat(await note.innerText()), await line(COPY.allItemsSinceApart, 2020));
        assert.deepEqual(
          await note.locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href"))),
          [allItemsIndexQuery(categories), allItemsIndexQuery(categories)],
          `${path}: the check link does not return the all-items index`
        );
        assert.equal(
          await page.locator(".m-gap-route").count(),
          0,
          `${path}: the 12-month route stayed`
        );

        // From the weights' own December the two are one figure, and the bar
        // keeps its name. The euro's is that of 2026's weights and of no others.
        const own = Number(head.latest_index.time.slice(0, 4)) - 1 === EURO_BASE_YEAR;
        await page.locator("#inAnchor").selectOption(String(EURO_BASE_YEAR));
        await page.waitForTimeout(400);
        const name = own ? COPY.averageBasket : COPY.averageBasketToday;
        assert.equal(flat(await bar.innerText()), name[lang]);
        const said = own ? COPY.allItemsSinceSame : COPY.allItemsSinceApart;
        assert.equal(
          flat(await note.innerText()),
          `${await line(said, EURO_BASE_YEAR)} ${COPY.anchorEuroHint[lang]}`
        );
        if (own) await stripNames(COPY.readoutAverage, COPY.readoutLineAverage);
        else await stripNames(COPY.readoutAverageToday, COPY.readoutAverageToday);

        // With a row moved the strip holds two figures, and the second is still the bar's.
        await page.locator("#inAnchor").selectOption("2020");
        await page.locator("#sliders input[type=range]").first().focus();
        for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
        await page.waitForTimeout(300);
        await stripNames(COPY.readoutAverageToday, COPY.readoutAverageToday);
        assert.deepEqual(errors, [], errors.join(" | "));
      }, path);
    }
  }
);

test(
  "the verdict names the comparison in words, over bars that keep both figures",
  { skip },
  async () => {
    // Two halves of one rule, and they pull against each other — which is why
    // they are asserted together rather than in two tests that can be satisfied
    // one at a time.
    //
    // The bars own the figures: each rate labelled, to one decimal, over the
    // period the caption above them names. Dropping one of a live PAIR to
    // shorten the card takes a published number off the default view, and
    // `barCeiling` exists so the two can be compared by length.
    //
    // The paragraph under them owns the words. It says which rate is bigger and
    // whether the gap is worth calling one — the thing two bars cannot say — and
    // it says it without a figure, because a percentage there is the pair above
    // reprinted 20px lower, and a reader who meets the same number twice looks
    // for the difference between the copies.
    //
    // **Both halves are gated on there being two baskets.** Until a slider
    // moves, the reader's weights ARE Eurostat's, so a second bar is the first
    // one relabelled — identical rate, identical width — and the paragraph
    // reports the official basket's distance from itself as a finding about the
    // reader. What the card may say then is one basket's rise; what arrives on
    // the first drag is the comparison. This test walks that transition, and
    // the count of bars is the load-bearing assertion at both ends.
    await withApp(async (page, errors) => {
      const bars = page.locator(".vbars .num");
      const verdict = page.locator("p.m-verdict");

      // Default load: the reader's weights ARE the official ones, so there is
      // one basket on the card and nothing to compare it with. One bar, and no
      // verdict — the paragraph pronounces on a gap, and the gap is zero
      // because the two sides are one number rather than because two baskets
      // came out alike.
      const onLoad = (await bars.allInnerTexts()).map((s) => s.trim());
      assert.equal(
        onLoad.length,
        1,
        `the card draws a comparison before there is one: ${onLoad.join(" | ")}`
      );
      assert.match(
        onLoad[0],
        /\d+[.,]\d%/,
        `the bar states no rate to one decimal: "${onLoad[0]}"`
      );
      assert.equal(
        await verdict.count(),
        0,
        "the card pronounces on a comparison between the official basket and itself"
      );

      // A weight moved onto transport, so the basket parts company with the
      // average one — and the comparison arrives as the result of doing
      // something rather than as the state the reader landed in.
      // Scoped to the basket's own rows. An unscoped `input[type="range"]` counts
      // every rail on the page, so the index means "the seventh division" only
      // for as long as nothing else on the card is a slider — and the
      // spend-share control above the list is one.
      await page.locator("#sliders .cat > input[type=range]").nth(6).fill("40");
      await page.waitForTimeout(400);

      const moved = (await bars.allInnerTexts()).map((s) => s.trim());
      assert.equal(moved.length, 2, `the comparison lost a bar: ${moved.join(" | ")}`);
      for (const shown of moved) {
        assert.match(shown, /\d+[.,]\d%/, `a bar states no rate to one decimal: "${shown}"`);
      }
      assert.notEqual(
        moved[0],
        onLoad[0],
        "the reader's bar ignored a weight moved onto transport"
      );
      assert.notEqual(
        moved[0],
        moved[1],
        "the two bars state the same rate after the basket moved"
      );

      const words = await said(verdict);
      assert.match(words, /повече|по-малко/, `the verdict states no direction: "${words}"`);
      assert.doesNotMatch(
        words,
        /\d/,
        `the verdict reprints a figure the bars above it already carry: "${words}"`
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    });
  }
);

test("the explainer causes no horizontal overflow on a 360px viewport", { skip }, async () => {
  // The explainer (`ExplainerBand.svelte`) opens a disclosure containing a nested
  // `.fx` block with unbreakable math tokens (`<code>`, `<sub>`, `<sup>`). Without
  // `overflow-x: auto` on `.how` and `overflow-wrap: anywhere` on `.how .fx code`,
  // these tokens force the box wider than the page and the page scrolls
  // horizontally on a phone viewport.
  //
  // Two things must hold: the page has no horizontal overflow when the explainer
  // is open, and the explainer's right edge stays within the viewport.
  await withApp(async (page, errors) => {
    await page.setViewportSize({ width: 360, height: 800 });

    // Open the explainer (the outer `.how` disclosure at the foot of the page).
    const explainer = page.locator(".explain-band > .wrap > details.how");
    assert.ok(
      await explainer.count(),
      "the explainer (details.how in .explain-band) is missing from the page"
    );
    await explainer.locator("summary").first().click();
    await page.waitForTimeout(200);

    // Open the nested math block inside it.
    const mathBlock = explainer.locator("details.fx");
    if (await mathBlock.count()) {
      await mathBlock.locator("summary").first().click();
      await page.waitForTimeout(200);
    }

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
    assert.ok(
      scrollWidth <= clientWidth,
      `the page is ${scrollWidth}px wide with a ${clientWidth}px viewport ` +
        "— the explainer caused horizontal overflow"
    );

    const explainerRight = await page.evaluate(() => {
      const el = document.querySelector(".explain-band details.how");
      if (!el) return null;
      return el.getBoundingClientRect().right;
    });
    assert.ok(
      explainerRight !== null,
      "the explainer (details.how in .explain-band) has no bounding rect — it is missing or invisible"
    );
    assert.ok(
      explainerRight <= 360,
      `the explainer's right edge is ${explainerRight}px, past the 360px viewport`
    );

    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the answer is worked out before anybody types, and says on whose pay", { skip }, async () => {
  // The box opens empty (P7), and a page that answers nothing until it is
  // filled is one a stranger leaves. So the answer runs on НСИ's average wage,
  // named with its amount and its quarter beside the figure it produced, and
  // both go the moment there is a pay of the reader's.
  await withApp(async (page, errors) => {
    assert.equal(await page.locator("#inSalary").inputValue(), "", "the pay box opens filled in");
    const gross = published("sector_salary").sectors.find((s) => s.en_name === "Total").value_eur;
    const example = page.locator(".r-pay.example");
    const before = await said(example);
    assert.match(before, /средната заплата в България/, `whose pay is it? ${before}`);
    assert.match(before, /НСИ/, `the example names no publisher: ${before}`);
    const net = bgNetSalary(gross, payrollParams(payrollToday())).net;
    assert.ok(before.includes(`${integer(net, "bg")} €`), `the example hides its pay: ${before}`);
    const euros = await said(page.locator(".r-eur"));
    assert.match(euros, /\d/, "the page opens on no answer");

    await page.locator("#inSalary").fill("2400");
    await page.waitForTimeout(300);
    assert.equal(await example.count(), 0, "the example outlived the reader's own pay");
    assert.notEqual(await said(page.locator(".r-eur")), euros, "the answer ignored the pay typed");
    assert.ok((await said(page.locator(".r-pay"))).includes("2400 €"), "the answer names no pay");

    // And a cleared box is an unanswered one again.
    await page.locator("#inSalary").fill("");
    await page.waitForTimeout(300);
    assert.equal(await said(page.locator(".r-eur")), euros, "a cleared box kept somebody's answer");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("every sentence that asks for a figure lands on the box it names", { skip }, async () => {
  // A row that says «въведи колко ти вдигнаха заплатата» is three screens from
  // that box on a phone, so every such sentence is a route (`[data-jump]`),
  // and a route has to focus rather than merely scroll: focus raises the
  // keyboard, and puts the next Tab where the reader was sent. Landing is
  // asserted where a finger is, the target's middle, so a box scrolled under
  // the masthead or the basket's strip fails as one off screen does.
  //
  // Assert the focus, never the distance: a check gated on a minimum gap turns
  // itself off the moment the page gets shorter. The home row is ticked with
  // no област, which is its own ask, and every route is walked in each state.
  // `/salary/` and `/sdelka/` ask once, beside the example each opens on, until
  // there is a figure of the reader's.
  // `/ceni/` asks only once a search has found nothing, for another word.
  const FIELD = { "/": "#inSalary", "/salary/": "#salPay", "/sdelka/": "#dealPrice" };
  for (const [path, viewport] of [
    ["/", { width: 360, height: 740 }],
    ["/", { width: 1440, height: 900 }],
    ["/salary/", { width: 360, height: 740 }],
    ["/sdelka/", { width: 360, height: 740 }],
    ["/ceni/", { width: 360, height: 740 }],
  ]) {
    await withApp(
      async (page, errors) => {
        const walk = async () => {
          const routes = page.locator("[data-jump]:visible");
          const count = await routes.count();
          const missed = [];
          for (let i = 0; i < count; i++) {
            const route = routes.nth(i);
            const to = await route.getAttribute("data-jump");
            await route.click();
            await page.waitForTimeout(350);
            const landed = await page.evaluate((id) => {
              const target = document.getElementById(id);
              const r = target.getBoundingClientRect();
              const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
              return {
                focused: document.activeElement === target,
                seen: target.contains(hit),
                hit: `${hit?.tagName}.${hit?.className}`,
              };
            }, to);
            if (!landed.focused) missed.push(`#${to} was not focused`);
            else if (!landed.seen) missed.push(`#${to} is under <${landed.hit}>`);
          }
          return { count, missed };
        };
        const calc = path === "/";
        const prices = path === "/ceni/";
        const before = await walk();
        assert.ok(
          before.count >= (calc ? 3 : prices ? 0 : 1),
          `only ${before.count} routes drawn on ${path} before any input`
        );
        if (calc) {
          await page.locator(".homeTog input").check();
          await page.locator("#inRent").fill("500");
          await page.waitForTimeout(300);
          // Each card that needs a pay asks for it, once there is a rent and a
          // home to set against one.
          const asks = await walk();
          assert.ok(asks.count >= 5, `only ${asks.count} routes drawn with a rent and a home`);
          before.missed.push(...asks.missed);
        }
        if (prices) await searchPrices(page, "zzzz");
        else await page.locator(FIELD[path]).fill("1500");
        await page.waitForTimeout(300);
        const after = await walk();
        if (calc)
          assert.ok(after.count >= 2, `only ${after.count} routes drawn with a salary typed`);
        if (prices) assert.equal(after.count, 1, "a search that found nothing asks for no word");
        const missed = [...before.missed, ...after.missed];
        assert.deepEqual(missed, [], `${path} at ${viewport.width}px: ${missed.join(" | ")}`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      { viewport }
    );
  }
});

test("a ranked row sends the reader to the slider behind it", { skip }, async () => {
  // The ranked list answers "which of the thirteen is my number made of" in the
  // reader's own points, exactly — and it is a readout 3,500px from the
  // controls. The route is what makes it navigation, so the assertion is that
  // the row a reader tapped is the row they arrive at, focused: sending them to
  // the basket generally is what the headline note already does.
  await withApp(async (page, errors) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.waitForTimeout(200);

    const row = page.locator(".rank .rankrow").first();
    const extract = new URL(await row.locator("a.vlink").getAttribute("href"));
    const cp = extract.searchParams.get("coicop18");
    await row.locator("button.rk-to").click();
    await page.waitForTimeout(300);

    assert.equal(
      await page.evaluate(() => document.activeElement?.closest(".cat")?.id),
      `cat-${cp}`,
      `the top ranked row is ${cp} and the reader landed somewhere else`
    );
    const box = await page.locator(`#cat-${cp}`).boundingBox();
    const height = page.viewportSize().height;
    assert.ok(
      box.y >= 0 && box.y + box.height <= height,
      `${cp} sits at ${Math.round(box.y)}px in a ${height}px viewport — off screen`
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("a ranked row draws no arrow, and its source link sits in a column", { skip }, async () => {
  // «Транспорт и гориво ↓ 20 € ↗» reads as fuel falling and its price
  // rising: an arrow beside a price is the price's. And long names wrap at
  // 360px, where a link drawn after the name followed it down; in its own
  // column it stays on the row's line, right of the figure.
  for (const path of ["/", "/en/"]) {
    await withApp(
      async (page, errors) => {
        await page.locator(".rank .rank-all").click();
        await page.waitForTimeout(300);
        const loose = await page.evaluate(() => {
          const lang = document.documentElement.dataset.lang;
          return [...document.querySelectorAll(".rank .rankrow")].flatMap((row) => {
            const out = row.querySelector("a.vlink").getBoundingClientRect();
            const fig = row.querySelector(".rv").getBoundingClientRect();
            const name = row.querySelector(`.rk-to .l-${lang}`).textContent.trim();
            const found = [];
            if (/[\u2190-\u21ff]/.test(row.textContent)) found.push(`${name}: an arrow by a price`);
            if (
              out.width < 43.5 ||
              !row.querySelector("a .src-mark").getBoundingClientRect().width
            ) {
              found.push(`${name}: no source link drawn`);
            }
            if (out.left < fig.right || out.top > fig.bottom || out.bottom < fig.top) {
              found.push(`${name}: the link off the figure's line`);
            }
            return found;
          });
        });
        assert.ok(
          (await page.locator(".rank .rankrow").count()) > 10,
          `${path}: the ranked list did not unfold`
        );
        assert.deepEqual(loose, [], `${path} at 360px: ${loose.join(" | ")}`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      { viewport: { width: 360, height: 740 } }
    );
  }
});

test("two official rates that print apart have a route between them", { skip }, async () => {
  // The strip's official rate and the average basket's are on screen together
  // and can differ for two compounding reasons: a flash month against the
  // divisions' month, and Σ(w·r) against the chain-linked all-items. The
  // explainer reconciles them inside a closed disclosure at the foot of the
  // page, so a reader who has decided one figure is wrong needs a way there,
  // and a route rather than a third rate beside the two.
  //
  // The pair is served four tenths apart rather than waited for: in most months
  // they round to one figure, and then there is nothing to explain.
  const path = "**/data/published/hicp_headline.json";
  const head = published("hicp_headline");
  const apart = { ...head, headline_rate_pct: head.headline_rate_pct + 0.4 };
  await withApp(
    async (page, errors) => {
      const route = page.locator(".m-gap-route button");
      assert.equal(
        await route.count(),
        1,
        "the two rates share a screen with nothing between them"
      );
      assert.ok(await page.locator(".data-strip-inner .off-fig").isVisible());
      const box = await route.boundingBox();
      assert.ok(box.y + box.height <= 1000, `the route sits at y=${Math.round(box.y)}`);
      assert.doesNotMatch(await said(route), /\d/, "the route carries a third rate");

      // Two steps, because the destination is inside a closed `<details>`: a
      // bare fragment scrolls some browsers to a collapsed block.
      const band = page.locator(".explain-band details.explain");
      assert.equal(await band.evaluate((el) => el.open), false, "the band starts open");
      await route.click();
      await page.waitForTimeout(400);
      assert.equal(await band.evaluate((el) => el.open), true, "the route left the band closed");
      const heading = await page.locator("#two-official").boundingBox();
      assert.ok(heading, "the reconciliation heading is not on the page");
      assert.ok(
        heading.y >= 0 && heading.y <= 1000,
        `the route opened the band but left the answer at y=${Math.round(heading.y)}`
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/",
    { viewport: { width: 1100, height: 1000 } },
    (page) => page.route(path, (route) => route.fulfill({ json: apart }))
  );
  // Over two equal figures the offer is a false sentence.
  const { categories } = published("hicp_categories");
  const level = { ...head, headline_rate_pct: officialInflation(categories, "y1") };
  await withApp(
    async (page) => {
      await page.locator(".r-eur").waitFor();
      assert.equal(await page.locator(".m-gap-route").count(), 0, "it explains a gap of nothing");
    },
    "/",
    {},
    (page) => page.route(path, (route) => route.fulfill({ json: level }))
  );
});

test("the ladder ranks nobody who has not typed a salary", { skip }, async () => {
  // «Пред 34 от 100 работещи» is a claim about the READER, and until there is a
  // pay of theirs it is a claim about whoever earns the example wage. The euro
  // answers can stand on an example that says it is one; a rank cannot, so the
  // card says the country's middle and asks.
  await withApp(async (page, errors) => {
    const place = card(page, "place");
    const idle = await said(place);
    assert.doesNotMatch(idle, /пред \d|сред най-ниско/i, `an example was ranked: ${idle}`);
    assert.equal(await place.locator(".pctbar").count(), 0, "the ladder drew an example's marker");
    assert.match(idle, /Половината взимат под/i, `the card says nothing yet: ${idle}`);

    await page.locator("#inSalary").fill("2400");
    await page.waitForTimeout(400);
    const answered = await said(place);
    assert.match(answered, /пред \d+ от 100/i, `silent after a salary was typed: ${answered}`);
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the ladder with no ladder says so, and asks for nothing", { skip }, async () => {
  // With `salary_dist.json` failing, the card's only other state is the prompt
  // for a salary, so a reader who had typed 1850 was asked to enter their pay
  // by a card that could not have used it.
  await withApp(
    async (page, errors) => {
      await page.locator("#inSalary").fill("1850");
      await page.waitForTimeout(400);
      const text = await said(card(page, "place"));
      assert.match(text, /не се зареди/i, `the card does not say its dataset is missing: ${text}`);
      const main = await said(page.locator("main"));
      const asks = main.match(/[^.]*напиши (своята заплата|заплатата си,)[^.]*\./gi) ?? [];
      assert.deepEqual(asks, [], `the page asks for a salary it already has: ${asks}`);
      // The 404 is the scenario; anything else the page logged is still held.
      const unexpected = errors.filter((e) => !/salary_dist\.json|404/.test(e));
      assert.deepEqual(unexpected, [], unexpected.join(" | "));
    },
    "/",
    {},
    async (page) =>
      page.route("**/data/published/salary_dist.json", (r) =>
        r.fulfill({ status: 404, body: "not found" })
      )
  );
});

test(
  "a share printed as the 30% line is stated as on it, for rent and for a home",
  { skip },
  async () => {
    // Each card prints its share to the whole percent and a side of the line
    // beside it (`view/results.js#lineVerdict`). Judged on the unrounded share,
    // rent at 30.4% of pay reads «30%» beside «над границата», and a mortgage at
    // 29.6% reads «30%» beside «под границата». The rent's «пак не стига» is
    // held to the printed figure the same way.
    await withApp(async (page, errors) => {
      await page.locator("#inSalary").fill("1000");
      const rent = card(page, "rent");
      for (const [typed, shown, side, short] of [
        ["304", "30%", /точно на нашата граница/, false],
        ["296", "30%", /точно на нашата граница/, false],
        ["310", "31%", /над нашата граница/, false],
        ["290", "29%", /под нашата граница/, false],
        ["1002", "100%", /над нашата граница/, false],
        ["1006", "101%", /над нашата граница/, true],
      ]) {
        await page.locator("#inRent").fill(typed);
        await page.waitForTimeout(300);
        const text = await said(rent);
        assert.equal(await said(rent.locator(".rr-v")), shown, `rent €${typed} of €1000: ${text}`);
        assert.match(text, side, `rent €${typed} of €1000: ${text}`);
        assert.equal(/пак не стига/.test(text), short, `rent €${typed} of €1000: ${text}`);
      }
      await page.locator("#inRent").fill("");

      await page.selectOption("#region-select", "sofiya");
      await page.locator(".homeTog input[type=checkbox]").check();
      await page.waitForTimeout(300);
      const home = card(page, "home");
      const quoted = /Вноската е (\d[\d\s]*)\s€ на месец/.exec(await said(home));
      assert.ok(quoted, "the scenario never priced a payment");
      const pm = Number(quoted[1].replace(/\D/g, ""));
      const UNDER = /Вноската е с [\d\s]+ € под нея/;
      for (const pct of [29.6, 30.4]) {
        await page.locator("#inSalary").fill(String(Math.round((100 * pm) / pct)));
        await page.waitForTimeout(300);
        const text = await said(home);
        assert.match(text, /или 30% от парите на ръка/, `mortgage at ${pct}%: ${text}`);
        assert.match(text, /Вноската е (точно )?на нея/, `mortgage at ${pct}%: ${text}`);
        assert.doesNotMatch(text, UNDER, `mortgage at ${pct}%: ${text}`);
      }
      // Well under the line the sentence is there, so the pattern above is one
      // the page can print and the refusal at the line is not vacuous.
      await page.locator("#inSalary").fill(String(Math.round((100 * pm) / 20)));
      await page.waitForTimeout(300);
      assert.match(await said(home), UNDER, "a payment at 20% of net pay");
      assert.deepEqual(errors, [], errors.join(" | "));
    });
  }
);

test("a card with an empty box says what it would say, and never whose", { skip }, async () => {
  // Rent, savings and a raise are the reader's or nobody's: «това е 40% от
  // заплатата ти» over a stand-in is a finding about a visitor who has typed
  // nothing (P7). So the boxes open EMPTY rather than on a zero, no card
  // carries a figure in a result's place, and what stands there instead is
  // general and says so. The rule is over all three, because a check naming one
  // stays green when the next acquires a friendly default.
  await withApp(async (page, errors) => {
    const boxes = { rent: "#inRent", cash: "#inCash", raise: "#inRaise" };
    for (const [name, input] of Object.entries(boxes)) {
      assert.equal(await page.locator(input).inputValue(), "", `${input} does not start empty`);
      const q = card(page, name);
      assert.equal(await q.locator(".rr-v").count(), 0, `«${name}» states a result about nobody`);
      const text = await said(q.locator(".r-row"));
      assert.match(text, /\d/, `«${name}» opens on nothing: ${text}`);
      assert.doesNotMatch(text, /(?<!\p{L})(ти|твоята|твоите)(?!\p{L})/iu, `whose? ${text}`);
    }
    await page.locator("#inSalary").fill("1500");
    await page.locator("#inRent").fill("600");
    await page.locator("#inCash").fill("1000");
    await page.locator("#inRaise").fill("4");
    await page.waitForTimeout(400);
    for (const name of Object.keys(boxes)) {
      assert.equal(await card(page, name).locator(".rr-v").count(), 1, `«${name}» stayed away`);
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("no amount in the calculator is separated from its unit", { skip }, async () => {
  // «≈ €13/ мес», because the slash closed a <span> and the unit opened the
  // next one on the following source line, and Svelte renders that newline as
  // a space. Every other rate on the page is «€/мес» closed up.
  //
  // Read off the DOM rather than out of the template: the seam is whitespace,
  // and a source assertion on whitespace is one Prettier can fail without any
  // behaviour changing — the mistake verify_wiring.mjs's header records paying
  // for once already. A rule over every card rather than over this one
  // line, because the defect is the amount/unit seam and there are a dozen of
  // them.
  await withApp(async (page, errors) => {
    await page.locator("#inSalary").fill("2100");
    await page.locator("#inRent").fill("600");
    await page.selectOption("#region-select", "sofiya");
    await page.locator(".homeTog input").check();
    await page.waitForTimeout(400);
    const text = (await page.locator(".calc .m-card").allInnerTexts()).join("\n");
    // No `\b` after the unit: JS word boundaries are defined on [A-Za-z0-9_],
    // so there is never one at the end of «мес» and the pattern matched
    // nothing at all on the Bulgarian page. Caught by breaking the template on
    // purpose and watching this stay green.
    const split = [...text.matchAll(/\S*\/[ \t\n]+(?:мес|mo|м²|г\.)/g)].map((m) => m[0]);
    assert.deepEqual(split, [], `an amount is separated from its unit: ${split.join(" | ")}`);
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("no row's figure is printed over its own label", { skip }, async () => {
  // The label gave way without limit, so a balance long enough to fill the row
  // squeezed «СПЕСТЕНОТО» to nothing and was drawn straight across it. A
  // fourteen-digit balance at 360px is the widest figure the card can be asked
  // for; the rule is over every row, whichever one grows next.
  await withApp(
    async (page, errors) => {
      await page.locator("#inSalary").fill("1850");
      await page.locator("#inCash").fill("99999999999999");
      await page.waitForTimeout(400);
      const over = await page.evaluate(() =>
        [...document.querySelectorAll(".r-row .rr-top")].flatMap((top) => {
          const label = top.querySelector(".rr-k");
          const figure = top.querySelector(".rr-v");
          if (!label || !figure) return [];
          const range = document.createRange();
          range.selectNodeContents(label);
          const ink = range.getBoundingClientRect();
          const box = figure.getBoundingClientRect();
          const row = top.getBoundingClientRect();
          const collide =
            ink.right > box.left + 1 && ink.bottom > box.top + 1 && box.bottom > ink.top + 1;
          const leaves = box.left < row.left - 1 || box.right > row.right + 1;
          return collide || leaves ? [`${label.innerText.trim()}: ${figure.innerText.trim()}`] : [];
        })
      );
      assert.deepEqual(over, [], `a figure overprints its label or leaves its row: ${over}`);
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/",
    { viewport: { width: 360, height: 780 } }
  );
});

test("the deductions are an example's until there is a pay, and say so", { skip }, async () => {
  // The card opens on НСИ's average wage cut in three, because the question
  // «колко не стига до теб» has an answer worth seeing before anybody types.
  // What it may not do is put that on the reader (P7): the example is named,
  // and the curve marks nobody.
  await withApp(async (page, errors) => {
    const wedge = card(page, "wedge");
    const idle = await said(wedge);
    assert.match(idle, /Пример със средната заплата в България/i, `whose pay is it? ${idle}`);
    assert.equal(await wedge.locator("svg.wedge").count(), 1, "the system curve is not drawn");
    assert.equal(await wedge.locator(".wedge-earners").count(), 0);
    const markers = () => wedge.locator("svg.wedge .wedge-you").count();
    const none = await markers();

    await page.locator("#inSalary").fill("2400");
    await page.waitForTimeout(400);
    const answered = await said(wedge);
    assert.doesNotMatch(answered, /Пример/, `the example outlived a pay: ${answered}`);
    const gross = Math.round(bgGrossFromNet(2400, payrollParams(payrollToday())));
    assert.ok(answered.includes(`${integer(gross, "bg")} € бруто`), `not this pay's: ${answered}`);
    // The three parts are the whole: what the bar draws adds up on screen.
    const parts = (await wedge.locator(".split-key b:visible").allInnerTexts()).map((x) =>
      Number(x.replace(/\D/g, ""))
    );
    assert.equal(parts.length, 3);
    assert.ok(
      Math.abs(parts.reduce((a, b) => a + b, 0) - gross) <= 1,
      `${parts.join(" + ")} is not ${gross}`
    );
    assert.ok((await markers()) > none, "the curve does not mark the reader once there is one");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("nothing that makes a figure checkable is folded out of view", { skip }, async () => {
  // Every card tiers what it shows: the figure, one plain sentence and its
  // caveat stay put, and the working goes one tap in. Three things may
  // never take that trip, and they are the three a density pass reaches for
  // first because they are small and grey — a source caption, a verify link,
  // and the reference period beside them.
  //
  // «Nothing may degrade the explainer, the verify links or the source
  // captions» (docs/principles.md §"Publish the method"). A caption a reader
  // has to go looking for has been downgraded as surely as one that was
  // deleted, and this is the check that says so, because the difference is
  // invisible in a diff that only adds a `<details>`.
  //
  // The explainer band and the method drawer are exempt by name: both are
  // whole sections behind one disclosure, they carry no figure of their own
  // that is not repeated on the card, and putting the published method behind
  // one summary is the §9.2 obligation met rather than dodged.
  await withApp(async (page, errors) => {
    // A salary, so every row that waits for one is drawn and can be checked.
    await page.locator("#inSalary").fill("2400");
    await page.locator("#inRent").fill("600");
    await page.waitForTimeout(400);

    const buried = await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll(".rr-note.ss, .ss, .vlink")) {
        for (let n = el.parentElement; n; n = n.parentElement) {
          if (n.classList?.contains("explain-band")) break;
          if (n.tagName === "DETAILS" && !n.open) {
            out.push(`${el.className} — «${(el.textContent || "").trim().slice(0, 60)}»`);
            break;
          }
        }
      }
      return out;
    });
    assert.deepEqual(
      buried,
      [],
      "these source captions or verify links sit inside a disclosure that is " +
        "closed by default, so a reader has to find them before they can " +
        "check anything:\n  " +
        buried.join("\n  ")
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the ladder's caveat never travels without the rank it qualifies", { skip }, async () => {
  // Prose may move down a tier; a caveat attached to a claim still on screen
  // may not. This is the instance that matters most, because the claim it
  // qualifies places the reader among their neighbours, off a national survey
  // brought to today's level.
  await withApp(async (page, errors) => {
    await page.locator("#inSalary").fill("2400");
    await page.waitForTimeout(400);

    const place = card(page, "place");
    // `innerText` skips a closed `<details>`, which is the whole point: this
    // fails if the caveat is folded even though the string is still in the DOM.
    const shown = await said(place);
    assert.match(shown, /пред \d+ от 100/i, "the ladder states no rank to qualify");
    assert.match(shown, /Приблизително/, `the rank is on screen and its caveat is not: ${shown}`);
    // The other half, and the one the picker under it makes necessary: a
    // reader who has just named their област reads the rank as local, and in
    // Благоевград that is out by tens of percentile points.
    assert.match(shown, /за цялата страна/i, `the rank does not say it is the country's: ${shown}`);

    // And the split runs the other way too. METHOD, which survey and which
    // exclusions, is what a reader can skip without misreading the figure.
    assert.doesNotMatch(
      shown,
      /изследване на Евростат за заплатите/i,
      "the method is unfolded beside the caveat, which is the paragraph nobody finishes"
    );
    await place.locator("details.rr-more summary").first().click();
    await page.waitForTimeout(250);
    assert.match(
      await said(place),
      /само хора на пълен работен ден/i,
      "nothing on the card says which wages the rank is measured on"
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the answer is read before what it is made of", { skip }, async () => {
  // The euro, the window it is measured over, the rate behind it, then the
  // groups behind the rate: each explains the one above it, so out of order the
  // page explains something the reader has not met. Asserted as an ordering,
  // never as a pixel.
  await withApp(async (page, errors) => {
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(200);
      const order = await page.evaluate(() =>
        [".r-eur", ".m-window", ".r-rate", ".rank"].map(
          (sel) => document.querySelector(sel).getBoundingClientRect().top
        )
      );
      assert.deepEqual(
        order,
        [...order].sort((a, b) => a - b),
        `at ${viewport.width}px the card reads out of order: ${order.map(Math.round).join(", ")}`
      );
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("every disclosure in the calculator opens onto both languages", { skip }, async () => {
  // A missing string renders as a blank line rather than a fallback, and
  // inside a closed `<details>` it renders as a blank line nobody has looked
  // at. Opening each one and reading both language subtrees is the only way
  // this is visible: the copy suite checks that COPY entries ship in pairs,
  // not that a template rendered both of them.
  await withApp(async (page, errors) => {
    await page.locator("#inSalary").fill("2400");
    await page.locator("#inRaise").fill("4");
    await page.waitForTimeout(400);

    const empty = await page.evaluate(() => {
      const out = [];
      for (const details of document.querySelectorAll(".m-more details.rr-more")) {
        details.open = true;
        const body = details.querySelector(".rr-more-body, ul, div");
        const text = (sel) =>
          [...(body?.querySelectorAll(sel) ?? [])].map((s) => s.textContent.trim()).join("");
        const label = (details.querySelector("summary")?.textContent || "").trim().slice(0, 40);
        if (!text(".l-bg")) out.push(`${label} — nothing in Bulgarian`);
        if (!text(".l-en")) out.push(`${label} — nothing in English`);
      }
      return out;
    });
    assert.deepEqual(empty, [], empty.join("; "));

    // And the chips are real controls, which the disclosure test above checks
    // for the first `summary.disclose` on the page — these are the ones inside
    // the question cards, which that test never reaches.
    const chips = await page.locator(".m-more summary.disclose").count();
    assert.ok(chips > 0, "the cards fold nothing, or fold it without a disclosure chip");
    assert.equal(
      await page.locator(".m-more summary.disclose .dc-caret").count(),
      chips,
      "a disclosure in a question card has no caret, so it reads as a badge"
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("every verify link is drawn the same, in both cards", { skip }, async () => {
  // `.vlink` is the link that makes a row checkable, and it is drawn in the
  // basket and in the ranked contributions — two components, so a scoped
  // `<style>` can only reach one of them. It did: the ranked list rendered
  // browser-default 14px sans with a solid underline.
  //
  // Comparing the two against each other rather than against literal values
  // is deliberate — the point is that neither can be restyled alone.
  await withApp(async (page, errors) => {
    const styles = await page.evaluate(() => {
      const read = (el) => {
        const s = getComputedStyle(el);
        return {
          fontFamily: s.fontFamily,
          fontSize: s.fontSize,
          color: s.color,
          borderBottomStyle: s.borderBottomStyle,
          textDecorationLine: s.textDecorationLine,
        };
      };
      const basket = document.querySelector("#sliders .vlink");
      const ranked = document.querySelector(".rank .vlink");
      return { basket: basket && read(basket), ranked: ranked && read(ranked) };
    });
    assert.ok(styles.basket, "no verify link in the basket");
    assert.ok(styles.ranked, "no verify link in the ranked contributions");
    assert.deepEqual(
      styles.ranked,
      styles.basket,
      "the two cards draw the same link differently — a scoped copy of `.vlink` " +
        "has come back into one component and left the other on browser defaults"
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("no group is shown by its code, in either card or on /how/", { skip }, async () => {
  // Nobody remembers «CP07», so a group is named in words wherever a reader
  // meets it, and its link to Eurostat carries the code in the address only.
  // Every group drawn, in the basket, the drawer and the country table, with
  // every name and tooltip on the page.
  for (const path of ["/", "/en/", "/how/", "/en/how/"]) {
    await withApp(async (page, errors) => {
      await page.evaluate(async () => {
        for (const fold of document.querySelectorAll("main details")) fold.open = true;
        for (const b of document.querySelectorAll('main [aria-expanded="false"]')) b.click();
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      });
      const seen = await page.evaluate(() => {
        const main = document.querySelector("main");
        const said = [...main.querySelectorAll("[title], [aria-label]")].flatMap((el) => [
          el.getAttribute("title") ?? "",
          el.getAttribute("aria-label") ?? "",
        ]);
        return {
          links: main.querySelectorAll('a[href*="coicop18=CP"]').length,
          coded: [main.innerText, ...said].flatMap((text) => text.match(/\bCP\d{2}\w*/g) ?? []),
        };
      });
      assert.ok(seen.links >= 13, `${path} links ${seen.links} groups to Eurostat`);
      assert.deepEqual([...new Set(seen.coded)], [], `${path} shows a code`);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, path);
  }
});

test("every figure a receipt row emphasises is painted like an emphasis", { skip }, async () => {
  // **A `<b>` the copy carries and a `<span class="b">` a component builds are
  // the same emphasis and were not the same style.** `result-row.css` lifted
  // the class to `--ink` at 600; the tag inherited the sentence's `--ink-2` and
  // carried nothing but the browser's default bold. Almost every figure in a
  // receipt row lives in the copy — «Заплатата ти купува с ≈ <b>€51</b> повече
  // всеки месец» has its amount in `content.js` — so the rule reached the few
  // spliced in by hand and missed the hundred that matter.
  //
  // Nothing caught it, and nothing could: the page renders, the figure is bold,
  // and the only tell is that it is the same grey as the words around it. An
  // emphasis indistinguishable in colour from its own sentence is not one.
  //
  // Asserted as "differs from the sentence it sits in" rather than "equals
  // `--ink`", because the claim is about contrast rather than about a token —
  // it stays true if the palette moves and goes red the moment either half of
  // the selector is dropped.
  await withApp(async (page, errors) => {
    await page.selectOption("#region-select", "varna");
    await page.locator("#inSalary").fill("2100");
    await page.locator("#inRent").fill("600");
    await page.locator("#inCash").fill("10000");
    await page.waitForTimeout(300);
    const raise = page.locator("#inRaise");
    if (await raise.count()) await raise.fill("8");
    await page.waitForTimeout(500);

    const marks = await page.evaluate(() =>
      [...document.querySelectorAll(".m-more .r-row .rr-t")].flatMap((line) => {
        const around = getComputedStyle(line).color;
        return [...line.querySelectorAll("b, .b")].map((el) => ({
          tag: el.tagName,
          text: el.innerText.replace(/\s+/g, " ").slice(0, 24),
          own: getComputedStyle(el).color,
          around,
        }));
      })
    );
    assert.ok(marks.length > 3, `only ${marks.length} emphasised figures found — the scan missed`);
    // Both spellings are on the page, or one of them could be styled and the
    // other absent and this would pass on the half that works.
    const tags = new Set(marks.map((m) => m.tag));
    assert.deepEqual([...tags].sort(), ["B", "SPAN"], `only ${[...tags]} reached the rows`);
    for (const m of marks) {
      assert.notEqual(
        m.own,
        m.around,
        `<${m.tag.toLowerCase()}> «${m.text}» is painted ${m.own}, the same as the ` +
          "sentence it sits in — bold alone at this size is not a figure standing out"
      );
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("each row is worked out from the figure it is about", { skip }, async () => {
  // **A row fed its neighbour's number is still a plausible row.** On first
  // paint the reader's inflation IS the official rate and what is left after
  // housing IS the take-home, so a row passes on either. This reader differs
  // on every axis, and each figure is held to its own pure function run on
  // the published payloads, so no expectation here is a number written down.
  const GROSS = 3000;
  const RAISE = 4;
  const RENT = 600;
  const ANCHOR = 2020;
  const SPEND_SHARE = 80;
  const PRICE = 150000;

  const payroll = payrollToday();
  const categories = published("hicp_categories").categories;
  const pay = { basis: "gross", amounts: [GROSS] };
  const net = bgNetSalary(GROSS, payrollParams(payroll)).net;
  const raise = householdRaise({ pay, raises: [RAISE], payroll }).pct;
  const weights = PRESETS.pensioner;
  const off = officialInflation(categories, ANCHOR);
  const pi = personalInflationDetailed(
    weights,
    categories,
    weights.map(() => null),
    ANCHOR,
    off
  );
  const pocket = pocketReal(raise, pi);
  const pocketEur = Math.round(pocketPerMonth(net, pocket));
  const ask = standStillPay({ payroll, pay, pocketPct: pocket });
  const budget = basketBudget({
    spendMode: "pct",
    amounts: weights,
    spendable: net - RENT,
    spendSharePct: SPEND_SHARE,
  });
  const cash = leftoverIfHeldAsCash({
    leftoverPerMonth: budget.leftover,
    headline: published("hicp_headline"),
  });

  // The scenario is only worth running while it tells the candidates apart at
  // the precision the page prints. If a refresh ever closes one of these gaps
  // the rows below would pass on the wrong figure, so that is a failure here.
  const pct = (x) => percentSigned(x, 1, "bg");
  assert.notEqual(pct(pocket), pct(pocketReal(raise, off)), "this basket now tracks the official");
  assert.notEqual(pct(off), pct(officialInflation(categories, "y1")), "both windows print alike");
  assert.ok(pocketEur < 0 && ask.grossGap >= 1, "this reader is no longer behind their prices");
  assert.ok(budget.hasLeftover && Math.round(cash.eaten) > 0, "nothing is left unplaced");

  const figure = (page, name) => said(card(page, name).locator(".rr-v"));
  // Every euro amount a Bulgarian sentence states, as numbers: «4 016 €» is
  // 4016, and a search for «16 €» inside it would be a pass on a substring.
  const euros = (text) =>
    [...text.matchAll(/(\d[\d\s]*)\s€/g)].map(([, digits]) => Number(digits.replace(/\s/g, "")));
  const whole = (x) => Number(integer(Math.abs(x), "en").replace(/\D/g, ""));

  await withApp(async (page, errors) => {
    await page.locator(".seg.basis button").nth(1).click();
    await page.locator("#inSalary").fill(String(GROSS));
    await page.locator("#inRaise").fill(String(RAISE));
    await page.locator("#inRent").fill(String(RENT));
    await page.locator('[data-preset="pensioner"]').click();
    await page.locator("#inAnchor").selectOption(String(ANCHOR));
    await page.getByLabel(COPY.spendShareAria.bg).fill(String(SPEND_SHARE));
    await page.waitForTimeout(400);

    // Named for its weights: the window opens before the December today's
    // weights are chained to (`view/results.js#averageBasketSince`).
    const official = page
      .locator(".gm")
      .filter({ has: page.locator(".lab", { hasText: COPY.averageBasketToday.bg }) });
    assert.equal(
      (await official.locator(".num").innerText()).trim(),
      `${number(off, 1, "bg")}%`,
      "the official bar is not the official rate over the window the reader chose"
    );

    assert.equal(
      await figure(page, "raise"),
      pct(pocket),
      "the raise card is not the household's raise measured against its own prices"
    );
    const priced = await card(page, "raise").locator(".rr-t > .l-bg").first().innerText();
    assert.ok(
      euros(priced).includes(whole(pocketEur)),
      `the raise card prices the real change at ${euros(priced).join(", ")} €, not ${whole(pocketEur)} €`
    );
    const asked = await card(page, "raise").locator("details .l-bg").allTextContents();
    for (const [what, amount] of Object.entries({
      "the gross that would stand still": ask.grossNeeded,
      "the raise that takes on the contract": ask.grossGap,
    })) {
      assert.ok(
        euros(asked.join(" ")).includes(whole(amount)),
        `${what} is ${whole(amount)} € and the row says «${asked.join(" ").replace(/\s+/g, " ")}»`
      );
    }

    const burden = `${number(rentBurden(RENT, net), 0, "bg")}%`;
    assert.equal(
      await figure(page, "rent"),
      burden,
      "the rent row is not the rent over the household's take-home"
    );

    const held = await card(page, "left").locator("details .l-bg").allTextContents();
    assert.ok(
      euros(held.join(" ")).includes(whole(cash.eaten)),
      `a year of the unplaced ${whole(budget.leftover)} € loses ${whole(cash.eaten)} € as cash ` +
        `and the row says «${held.join(" ").replace(/\s+/g, " ")}»`
    );

    // A home, at a price the reader typed: the mortgage now comes out of what
    // is left after housing and has a share of its own, and neither is what a
    // home or a rent is measured against.
    await page.locator(".homeTog input").check();
    await page.locator('input[name="priceMode"][value="manual"]').check();
    await page.locator("#inManualPrice").fill(String(PRICE));
    await page.waitForTimeout(400);
    assert.equal(
      await figure(page, "home"),
      `${number(homeYears(PRICE, net), 1, "bg")} г.`,
      "the home is not priced in years of the household's take-home"
    );
    assert.equal(
      await figure(page, "rent"),
      burden,
      "the rent row moved when a mortgage was added beside it"
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test.after(shutdown);
