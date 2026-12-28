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
import { READY, openRows, searchPrices, shutdown, skip, withApp } from "./render-harness.mjs";
import { furthestRow, payrollToday, published } from "./published-payload.mjs";
import { COPY, PRESETS } from "../src/lib/content.js";
import { integer, number, parseDecimal, percentSigned, periodLong } from "../src/lib/format.js";
import {
  bgNetSalary,
  homeYears,
  payrollParams,
  personalInflation,
  pocketPerMonth,
  pocketReal,
  rentBurden,
} from "../src/lib/mirror.js";
import { payloadsFor } from "../src/lib/payloads.js";
import { EURO_BASE_YEAR, anchorYears } from "../src/lib/view/basket.js";
import { sofiaDay } from "../src/lib/view/freshness.js";
import { lendingLimitsOn } from "../src/lib/view/home.js";
import { averageRate } from "../src/lib/view/results.js";
import { householdRaise, standStillPay } from "../src/lib/view/payroll.js";
import { basketBudget, leftoverIfHeldAsCash } from "../src/lib/view/spend.js";
import { direction } from "../src/lib/words.js";

/** One of the question cards under the calculator, by what it asks. */
const card = (page, name) => page.locator(`.m-more .q-${name}`);
/** What a reader sees of a card, on one line. */
const said = async (locator) => (await locator.innerText()).replace(/\s+/g, " ").trim();
/** What a token paints, as the browser writes a colour. */
const paint = (token) => {
  const probe = document.body.appendChild(document.createElement("i"));
  probe.style.color = `var(${token})`;
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
};
/** The payment the home card leads with. */
const PAYMENT = /(\d[\d\s]*) € на месец, \d+% от/;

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
      /тво[яей]|при теб/i,
      `the headline claims the country's basket as the reader's: "${before}"`
    );
    assert.match(before, /средно за България/, `the headline names no basket at all: "${before}"`);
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
    // label says «при теб» and the note goes, because what it caveats has
    // stopped being true.
    await openRows(page);
    await page.locator("#sliders .cat > input[type=range]").nth(6).fill("40");
    await page.waitForTimeout(400);
    assert.match(
      (await label.innerText()).replace(/\s+/g, " ").trim(),
      /при теб/i,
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

/** The basket's file as it reads in the release for `month`. */
const releasedFor = async (page, month) => {
  const file = published("hicp_categories");
  for (const row of file.categories.flatMap((c) => [c, ...c.groups])) {
    row.ref_period = month;
    row.latest_index.time = month;
  }
  await page.unroute("**/hicp_categories.json*");
  await page.route("**/hicp_categories.json", (r) => r.fulfill({ json: file }));
};

test("a figure measured since the euro names both of its months", { skip }, async () => {
  // «от еврото насам» is an event, and the figure under it covers however many
  // months Eurostat has published since: eleven is not a year, and a reader
  // who takes it for one compares it with the 12-month rate in the strip. So
  // the line under the window carries both ends, in the language of the page,
  // read against the payload the page fetched. Thirteen months of it, since in
  // the release at twelve the window is on offer under the other name.
  const months = { from: `${EURO_BASE_YEAR}-12`, to: `${EURO_BASE_YEAR + 2}-01` };

  for (const [path, lang] of [
    ["/", "bg"],
    ["/en/", "en"],
  ]) {
    // The page's text is read with its spaces made plain, so the month's is too.
    const month = (period) => periodLong(period, lang).replace(/\s+/g, " ");
    await withApp(
      async (page, errors) => {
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
        await page.locator(".hand .send").click();
        const sent = await said(page.locator(".hand .panel .words"));
        assert.ok(
          sent.includes(month(months.from)) && sent.includes(month(months.to)),
          `${path}: what is sent does not carry the window's months: "${sent}"`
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
        assert.equal(await said(page.locator(".m-gap-note")), COPY.anchorEuroHint[lang]);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      {},
      (page) => releasedFor(page, months.to)
    );
  }
});

test(
  "a remembered window since the euro outlives the release it is a year in",
  { skip },
  async () => {
    // One release lists the two windows as one, and a select whose own value has
    // left its list is drawn blank over a figure nobody can name.
    const euro = String(EURO_BASE_YEAR);
    const select = (page) => page.locator("#inAnchor");
    const listed = (page) =>
      select(page).evaluate((el) => [...el.options].slice(0, 2).map((o) => o.value));
    await withApp(
      async (page, errors) => {
        assert.deepEqual(await listed(page), ["y1", euro]);
        await select(page).selectOption(euro);
        await page.locator("#inSalary").fill("1500");
        await page.locator(".remember input").check();
        await page.waitForTimeout(300);

        await releasedFor(page, `${EURO_BASE_YEAR + 1}-12`);
        await page.reload();
        await page.waitForFunction(READY["/"]);
        assert.equal(await select(page).inputValue(), euro);
        assert.ok(!(await listed(page)).includes("y1"), "the same months are listed twice");
        await select(page).selectOption({ index: 1 });
        assert.equal((await listed(page))[0], "y1");
        assert.ok(!(await listed(page)).includes(euro), "the same months are listed twice");
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/",
      {},
      (page) => releasedFor(page, `${EURO_BASE_YEAR + 2}-01`)
    );
  }
);

test("the average basket's rate is one figure, whichever page is asked", { skip }, async () => {
  // The strip, this card and `/inflacia/` are read minutes apart and all three
  // are asked what the country's prices did. Eurostat has published the answer,
  // so the card prints theirs over every window it offers, beside the address
  // that returns it.
  const headline = published("hicp_headline");
  const { categories } = published("hicp_categories");
  await withApp(async (page, errors) => {
    const windows = await page
      .locator("#inAnchor option")
      .evaluateAll((os) => os.map((o) => o.value));
    assert.ok(windows.length > 3, `the select offers only ${windows.join(", ")}`);
    for (const value of windows) {
      await page.locator("#inAnchor").selectOption(value);
      const anchor = value === "y1" ? value : Number(value);
      const { pct, url } = averageRate({ headline, categories, anchor });
      assert.equal(await said(page.locator(".r-big")), percentSigned(pct, 1, "bg"), value);
      const link = page.locator(".vbars a.vlink");
      assert.equal(await link.count(), url ? 1 : 0, `${value}: no way to check the figure`);
      if (url) assert.equal(await link.getAttribute("href"), url);
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("a rent is a row of the sum it is part of", { skip }, async () => {
  // The headline charges the rise on the rent as on everything else. Without a
  // row of its own the column stops short by whatever the rent brought, with
  // every other figure in it right.
  await withApp(async (page, errors) => {
    assert.equal(await page.locator(".rankrent").count(), 0, "a rent nobody typed has a row");
    const euros = async (sel) =>
      (await page.locator(sel).allInnerTexts()).map((s) =>
        Number(s.replace(/[^\d−]/g, "").replace("−", "-"))
      );
    for (const rent of ["", "400"]) {
      await page.locator("#inRent").fill(rent);
      await page.waitForTimeout(300);
      const rows = await euros(".rank .rv");
      // The answer says its direction in words and prints no sign; a cost that
      // rounds to nothing has the words and no figure.
      const [size = 0] = await euros(".r-eur");
      const words = await said(page.locator(".r-said"));
      const top = words.includes(COPY.costDown.bg) ? -size : size;
      const sum = rows.reduce((a, b) => a + b, 0);
      // Each row is printed to the euro, so the column can miss by half of one a row.
      assert.ok(Math.abs(sum - top) <= rows.length / 2, `rent «${rent}»: ${rows} is not ${top}`);
    }
    await page.locator(".rankrent button").click();
    assert.equal(await page.evaluate(() => document.activeElement.id), "inRent");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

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

      // A weight moved onto one row, so the basket parts company with the
      // average one — and the comparison arrives as the result of doing
      // something rather than as the state the reader landed in.
      // Scoped to the basket's own rows. An unscoped `input[type="range"]` counts
      // every rail on the page, so the index means "the seventh division" only
      // for as long as nothing else on the card is a slider — and the
      // spend-share control above the list is one.
      await page.locator("#sliders .cat > input[type=range]").nth(furthestRow()).fill("40");
      await page.waitForTimeout(400);

      const moved = (await bars.allInnerTexts()).map((s) => s.trim());
      assert.equal(moved.length, 2, `the comparison lost a bar: ${moved.join(" | ")}`);
      for (const shown of moved) {
        assert.match(shown, /\d+[.,]\d%/, `a bar states no rate to one decimal: "${shown}"`);
      }
      assert.notEqual(moved[0], onLoad[0], "the reader's bar ignored a weight that moved");
      assert.notEqual(
        moved[0],
        moved[1],
        "the two bars state the same rate after the basket moved"
      );

      const words = await said(verdict);
      assert.match(words, /над|под/, `the verdict states no direction: "${words}"`);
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
  // named with its amount over the figure it produced and with its publisher
  // under it, and both go the moment there is a pay of the reader's.
  await withApp(async (page, errors) => {
    assert.equal(await page.locator("#inSalary").inputValue(), "", "the pay box opens filled in");
    const gross = published("sector_salary").sectors.find((s) => s.en_name === "Total").value_eur;
    const example = page.locator(".src.example");
    const whose = await said(page.locator(".eg"));
    const from = await said(example);
    assert.match(whose, /средната заплата/, `whose pay is it? ${whose}`);
    const net = bgNetSalary(gross, payrollParams(payrollToday())).net;
    assert.ok(whose.includes(`${integer(net, "bg")} €`), `the example hides its pay: ${whose}`);
    assert.match(from, /НСИ/, `the example names no publisher: ${from}`);
    assert.ok(
      from.includes(`${integer(gross, "bg")} €`),
      `the figure НСИ print is not here: ${from}`
    );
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

test("Enter in a box a card sent the reader to puts them back on the card", { skip }, async () => {
  // The box is screens above the card that asked for it, so without this the
  // reader types, sees nothing change and scrolls back looking for the answer.
  await withApp(
    async (page, errors) => {
      const top = () => card(page, "place").evaluate((el) => el.getBoundingClientRect().top);
      await card(page, "place").locator("[data-jump]").first().click();
      await page.keyboard.type("1200");
      assert.ok((await top()) > 844, "the card is on the box's own screen, so nothing is proved");
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => {
        const at = document.querySelector(".m-more .q-place").getBoundingClientRect().top;
        return at >= 0 && at < 200;
      });
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/",
    { viewport: { width: 390, height: 844 } }
  );
});

test("every box says aloud what it changed", { skip }, async () => {
  // Without a live region a screen reader's user types a rent and hears their
  // own digits: the answer is in a card they have not reached.
  await withApp(async (page, errors) => {
    const spoken = () => page.locator('[aria-live="polite"]:visible').allInnerTexts();
    const heard = async (what, act) => {
      const before = await spoken();
      await act();
      await page.waitForTimeout(300);
      assert.notDeepEqual(await spoken(), before, `${what}: nothing announced`);
    };
    for (const [box, typed] of [
      ["#inSalary", "1500"],
      ["#inRaise", "4"],
      ["#inCash", "3000"],
      ["#inRent", "500"],
    ])
      await heard(box, () => page.locator(box).fill(typed));
    await page.locator(".homeTog input").check();
    await heard("#region-select", () => page.selectOption("#region-select", "sofiya"));
    await heard("#inM2", () => page.locator("#inM2").fill("90"));
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("a digit in a box is read out by the answer beside it and by no other", { skip }, async () => {
  // Every row on the page moves with the pay. Read out together, the rent, the
  // home and the raise of somebody who has typed none of them stand between a
  // screen reader's user and the one answer they asked for.
  await withApp(async (page, errors) => {
    // Each text that arrives while its region is live, by the card it is in.
    await page.evaluate(() => {
      window.__said = [];
      new MutationObserver((records) => {
        const live = records.map(({ target }) =>
          (target.nodeType === 1 ? target : target.parentElement)?.closest("[aria-live]")
        );
        for (const region of new Set(live)) {
          if (region?.getAttribute("aria-live") !== "polite" || !region.innerText.trim()) continue;
          window.__said.push(region.closest("[data-card]")?.dataset.card ?? "answer");
        }
      }).observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    const heard = async (box, digit) => {
      await page.locator(box).click();
      await page.evaluate(() => (window.__said = []));
      await page.keyboard.type(digit);
      await page.waitForTimeout(300);
      return page.evaluate(() => [...new Set(window.__said)]);
    };
    assert.deepEqual(await heard("#inSalary", "1850"), ["answer"]);
    assert.deepEqual(await heard("#inRent", "600"), ["rent"]);
    assert.deepEqual(await heard("#inCash", "4000"), ["cash"]);
    assert.deepEqual(await heard("#inSalary", "5"), ["answer"], "after the others were filled in");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("a pension is given no gross pay and no place among the paid", { skip }, async () => {
  // No contributions are taken from a pension, so a gross is a figure nobody
  // has; and the ladder is of people in work, who are not whom it is measured
  // against.
  await withApp(async (page, errors) => {
    await page.locator("#inSalary").fill("450");
    await page.getByRole("button", { name: /^бруто$/i }).click();
    await page.waitForTimeout(300);
    assert.match(
      await said(page.locator(".m-pay")),
      /бруто \d|\d € бруто/,
      "no gross to take away"
    );
    await page.locator('[data-preset="pensioner"]').click();
    await page.waitForTimeout(300);
    assert.equal(await page.locator(".m-pay .pair").count(), 0, "a pension is given a gross");
    const place = card(page, "place");
    assert.equal(await place.locator(".rr-v, .pctbar").count(), 0, `ranked: ${await said(place)}`);
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("«моя цена» is empty until the reader types one", { skip }, async () => {
  // A box filled in from the city's price is a price of theirs they never gave:
  // it stood through a change of city and of size under «твоята цена», and the
  // home in Видин was sold at София's €/m².
  const { cities } = published("city_price");
  const pm2 = (code) => cities.find((c) => c.code === code).eur_per_m2_median;
  await withApp(async (page, errors) => {
    await page.locator("#inSalary").fill("1850");
    await page.selectOption("#region-select", "sofiya");
    await page.locator(".homeTog input").check();
    await page.locator('input[name="priceMode"][value="manual"]').check();
    await page.locator("#inM2").fill("100");
    for (const code of ["sofiya", "vidin"]) {
      await page.selectOption("#region-select", code);
      await page.waitForTimeout(300);
      assert.equal(await page.locator("#inManualPrice").inputValue(), "", code);
      const home = await said(card(page, "home").locator(".r-row").first());
      const price = integer(pm2(code) * 100, "bg").replace(/\s/g, " ");
      assert.ok(home.includes(`≈ ${price} €`), `${code} is not priced at ${price}: ${home}`);
      assert.match(home, /по обявите/, `${code}: ${home}`);
      assert.doesNotMatch(home, /твоята цена/, `${code}: ${home}`);
    }
    await page.locator("#inManualPrice").fill("90000");
    await page.waitForTimeout(300);
    assert.match(await said(card(page, "home")), /90 000 € \(900 € на кв\. м, твоята цена\)/);
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the home card leads with the payment and its side of the line", { skip }, async () => {
  // «6,5 г.» led it, with the payment and the verdict in lines of text under it:
  // the biggest figure in a card is the answer to the question over it.
  await withApp(async (page, errors) => {
    const row = card(page, "home").locator(".r-row");
    await page.locator(".homeTog input").check();
    for (const [pay, side, tone] of [
      ["1000", /€ над нашата граница от 30%/, "--erode"],
      ["4000", /€ под нашата граница от 30%/, "--real"],
    ]) {
      await page.locator("#inSalary").fill(pay);
      await page.waitForTimeout(300);
      const seen = await row.evaluate((el) => {
        const size = (x) => parseFloat(getComputedStyle(x).fontSize);
        const shown = [...el.querySelectorAll("b")].filter((b) => b.offsetParent);
        const lead = shown.toSorted((a, b) => size(b) - size(a));
        return {
          first: el.innerText.replace(/\s+/g, " ").trim(),
          biggest: lead[0].innerText.replace(/\s+/g, " "),
          alone: size(lead[0]) > size(lead[1]),
          fill: getComputedStyle(el.querySelector(".gauge .fill")).backgroundColor,
        };
      });
      const paid = PAYMENT.exec(seen.first);
      assert.equal(paid?.index, 0, `the row opens on something else: ${seen.first}`);
      assert.equal(seen.biggest, `${paid[1]} €`);
      assert.ok(seen.alone, "another figure in the row is as big");
      assert.match(seen.first, side, `on ${pay} €`);
      assert.equal(seen.fill, await page.evaluate(paint, tone), `on ${pay} €`);
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/?city=varna");
});

test("a loan at one typed rate has one payment on two pages", { skip }, async () => {
  // The price whose loan is €100,000 at the down payment in force that day.
  const { minDownPaymentPct } = lendingLimitsOn(published("mortgage"), sofiaDay(Date.now()));
  const PRICE = 100000 / (1 - minDownPaymentPct / 100);
  let here;
  await withApp(async (page) => {
    await page.locator("#inSalary").fill("1500");
    await page.locator(".homeTog input").check();
    await page.locator('input[name="priceMode"][value="manual"]').check();
    await page.locator("#inManualPrice").fill(PRICE.toFixed(2).replace(".", ","));
    await page.locator("#inRate").fill("3,5");
    await page.locator("#inTerm").fill("30");
    await page.waitForTimeout(400);
    here = PAYMENT.exec(await said(card(page, "home")))?.[1];
  });
  await withApp(async (page) => {
    await page.locator("#crAmount").fill("100000");
    await page.locator("#crRate").fill("3,5");
    await page.locator("#crYears").fill("30");
    await page.waitForTimeout(400);
    const main = await said(page.locator("main"));
    assert.ok(here, "the calculator priced no payment");
    assert.match(
      main,
      new RegExp(`(?<!\\d)${here}(,\\d\\d)? €`),
      `/ says ${here} € and /credit/ does not`
    );
  }, "/credit/");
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

test("a strip a month ahead of the groups has a route to why", { skip }, async () => {
  // For two weeks a month Eurostat's all-items rate is out and its groups are
  // not, and the strip's figure and the average basket's, on screen together,
  // are of two months. The explainer says so inside a closed disclosure at the
  // foot of the page, so the reader needs a way there, and a route rather than
  // a third rate beside the two.
  const path = "**/data/published/hicp_headline.json";
  const head = published("hicp_headline");
  const [year, month] = head.ref_period.split("-").map(Number);
  const next = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
  const ahead = {
    ...head,
    headline_rate_pct: head.headline_rate_pct + 0.9,
    ref_period: next,
    is_flash: true,
  };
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
      const heading = await page.locator("#official-figure").boundingBox();
      assert.ok(heading, "the paragraph the route promises is not on the page");
      assert.ok((await said(band)).includes(periodLong(next, "bg").replace(/\s+/g, " ")));
      assert.ok(
        heading.y >= 0 && heading.y <= 1000,
        `the route opened the band but left the answer at y=${Math.round(heading.y)}`
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/",
    { viewport: { width: 1100, height: 1000 } },
    (page) => page.route(path, (route) => route.fulfill({ json: ahead }))
  );
  // Over two equal figures the offer is a false sentence.
  const level = {
    ...head,
    ref_period: published("hicp_categories").ref_period,
    is_flash: false,
  };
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
  // «66 от 100 взимат повече» is a claim about the READER, and until there is a
  // pay of theirs it is a claim about whoever earns the example wage. The euro
  // answers can stand on an example that says it is one; a rank cannot, so the
  // card says the country's middle and asks.
  await withApp(async (page, errors) => {
    const place = card(page, "place");
    const idle = await said(place);
    assert.doesNotMatch(idle, /\d от 100/i, `an example was ranked: ${idle}`);
    assert.equal(await place.locator(".pctbar").count(), 0, "the ladder drew an example's marker");
    assert.match(idle, /Половината взимат под/i, `the card says nothing yet: ${idle}`);

    await page.locator("#inSalary").fill("2400");
    await page.waitForTimeout(400);
    const answered = await said(place);
    assert.match(answered, /\d+ от 100/i, `silent after a salary was typed: ${answered}`);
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
      assert.doesNotMatch(main, /[—–]\s*г\./, "a sentence is dated by the year nobody loaded");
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

test("a file that did not load leaves no figure worked without it", { skip }, async () => {
  // Every file in turn, on a card with every box answered. What stands in for
  // a missing figure is a sentence saying so: never a payment at 0%, a rank on
  // nobody's average, or a source line with a dash where its period goes. And
  // never another figure: a sum here that the whole page does not show was
  // worked out from a copy that no refresh ever reaches.
  const amounts = (text) => text.match(/\d[\d ]*(?:,\d+)? €/g) ?? [];
  let whole = null;
  const without = (file, fn) =>
    withApp(
      async (page, errors) => {
        await page.locator("#inSalary").fill("1850");
        await page
          .selectOption("#region-select", { value: "sofiya" }, { timeout: 500 })
          .catch(() => {
            // No list of области without either of the files it is built from.
          });
        await page.locator(".homeTog input[type=checkbox]").check();
        await page.waitForTimeout(400);
        const main = await said(page.locator("body"));
        assert.doesNotMatch(main, /NaN|undefined|null|Infinity|∞|\{\w+\}/, `no ${file}.json`);
        const hole = /.{0,60}(?:\s—[,.;)]|(?:за|от|към|НСИ,) —).{0,40}/.exec(main);
        assert.equal(hole, null, `no ${file}.json: «${hole?.[0]}»`);
        whole ??= new Set(amounts(main));
        // The headline rate is rebuilt from the divisions and says that it is.
        if (file !== "hicp_headline") {
          const made = amounts(main).filter((sum) => !whole.has(sum));
          assert.deepEqual(made, [], `no ${file}.json`);
        }
        await fn?.(page, main);
        const unexpected = errors.filter((e) => !/\.json|404/.test(e));
        assert.deepEqual(unexpected, [], unexpected.join(" | "));
      },
      "/",
      {},
      (page) =>
        page.route(`**/data/published/${file}.json`, (r) =>
          r.fulfill({ status: 404, body: "not found" })
        )
    );
  const ranksNobody = async (page) => {
    const place = await said(card(page, "place").locator(".r-row").first());
    assert.match(place, /не се зареди/i);
    assert.doesNotMatch(place, /\d/, `a rank with half of what it is worked from: ${place}`);
  };
  const say = {
    payroll: async (page) => {
      assert.equal(
        await page.locator(".m-pay .segbtn").count(),
        0,
        "a gross with no law to read it"
      );
      // A gross kept from a visit that had the law: the card says what is
      // missing, and a rent is no share of a pay that came to nothing.
      await page.locator("#inRent").fill("500");
      await page.locator(".remember input").check();
      await page.waitForTimeout(300);
      await page.evaluate(() => {
        const kept = JSON.parse(localStorage.getItem("vyarno_inputs"));
        localStorage.setItem("vyarno_inputs", JSON.stringify({ ...kept, payBasis: "gross" }));
      });
      await page.reload();
      await page.waitForFunction(READY["/"]);
      assert.match(await said(page.locator(".m-results")), /осигуровките не се заредиха/);
      assert.doesNotMatch(await said(card(page, "rent")), /%/);
    },
    // That is a fact about this visit, not about twenty-eight области.
    city_price: async (page) => {
      const options = await page.locator("#region-select option").allInnerTexts();
      assert.deepEqual(
        options.filter((option) => /без цени/.test(option)),
        []
      );
    },
    salary_dist: ranksNobody,
    sector_salary: ranksNobody,
    mortgage: async (page) => {
      assert.equal(await page.locator("#inRate").inputValue(), "", "a rate nobody published");
      const home = await said(card(page, "home").locator(".r-row").first());
      assert.match(home, /лихвата, която ти предлагат/);
      assert.doesNotMatch(home, /на месец,|граница/i, `a payment at no rate: ${home}`);
      // The reader's own rate is all the sum was waiting for.
      await page.locator("#inRate").fill("3,1");
      await page.waitForTimeout(300);
      const asked = card(page, "home");
      assert.match(await said(asked), PAYMENT);
      await asked.locator("details summary").click();
      assert.match(await said(asked), /Вноската е за 25 г\. при лихва 3,10%/);
    },
  };
  await without("nothing");
  assert.ok(whole.size > 10, `the whole page shows ${whole.size} sums`);
  for (const { file } of payloadsFor("home")) {
    // Without the divisions there is no calculator at all: the page's failure
    // state, which `verify_render_shell.mjs` holds.
    if (file !== "hicp_categories") await without(file, say[file]);
  }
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
      const quoted = PAYMENT.exec(await said(home));
      assert.ok(quoted, "the scenario never priced a payment");
      const pm = Number(quoted[1].replace(/\D/g, ""));
      const UNDER = /[\d\s]+ € под нашата граница/;
      for (const pct of [29.6, 30.4]) {
        await page.locator("#inSalary").fill(String(Math.round((100 * pm) / pct)));
        await page.waitForTimeout(300);
        const text = await said(home);
        assert.match(text, /, 30% от парите на ръка/, `mortgage at ${pct}%: ${text}`);
        assert.match(text, /(Точно|Почти) на нашата граница/, `mortgage at ${pct}%: ${text}`);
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
  // stays green when the next acquires a friendly default. What a raise has to
  // come to is a figure while prices rise, and there is none to name otherwise.
  const { pct } = averageRate({
    headline: published("hicp_headline"),
    categories: published("hicp_categories").categories,
    anchor: "y1",
  });
  const rose = direction(pct) === "up";
  await withApp(async (page, errors) => {
    const boxes = { rent: "#inRent", cash: "#inCash", raise: "#inRaise" };
    for (const [name, input] of Object.entries(boxes)) {
      assert.equal(await page.locator(input).inputValue(), "", `${input} does not start empty`);
      const q = card(page, name);
      assert.equal(await q.locator(".rr-v").count(), 0, `«${name}» states a result about nobody`);
      const text = await said(q.locator(".r-row"));
      const none = name === "raise" && !rose;
      assert.match(text, none ? /\p{L}{3}/u : /\d/, `«${name}» opens on nothing: ${text}`);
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

test("a raise is said in euros, and in per cent on request", { skip }, async () => {
  // «Вдигнаха ми с 40 €» is what a person was told, and the per cent is of the
  // 710 € they had before it. With no pay there is nothing to take it of, so
  // the card asks for one rather than measuring it on the example wage.
  await withApp(async (page, errors) => {
    const raise = card(page, "raise");
    await page.locator("#inRaise").fill("40");
    await page.waitForTimeout(300);
    assert.equal(await raise.locator(".rr-v").count(), 0, "40 € of nobody's pay");
    assert.match(await said(raise.locator(".r-row")), new RegExp(COPY.raiseNoSalary.bg));

    await page.locator("#inSalary").fill("750");
    await page.waitForTimeout(300);
    const row = () => said(raise.locator(".r-row"));
    assert.match(await row(), /заплатата ти: \+5,6% · /);
    const pocket = await raise.locator(".rr-v").innerText();

    // The other side of the payslip is the same raise, on both boxes.
    await page.getByRole("button", { name: /^бруто$/i }).click();
    await page.waitForTimeout(300);
    const flipped = parseDecimal(await page.locator("#inRaise").inputValue());
    assert.ok(flipped > 45, `40 in hand is still ${flipped} on the contract`);
    assert.equal(await raise.locator(".rr-v").innerText(), pocket, "the flip moved the verdict");
    await page.getByRole("button", { name: /^на ръка$/i }).click();
    assert.equal(await page.locator("#inRaise").inputValue(), "40", "the raise crept");

    // Who typed 40 meant 40: the unit is what changes, and not the digits.
    await page.getByRole("button", { name: COPY.raiseInPct.bg }).click();
    await page.waitForTimeout(300);
    assert.equal(await page.locator("#inRaise").inputValue(), "40");
    assert.match(await row(), /заплатата ти: \+40,0% · /);
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("a card that sent the reader to the pay box is one press from it", { skip }, async () => {
  // Enter goes back, and an iPhone's number keys have no Enter; a second pay is
  // a second box, and leaving the first let go of the way.
  await withApp(async (page, errors) => {
    const pay = page.locator(".m-pay");
    const back = pay.getByRole("button", { name: COPY.wayBackK.bg });
    assert.equal(await back.count(), 0, "a way back from nowhere");
    await page.locator("#inRent").fill("300");
    await card(page, "rent").locator('a[data-jump="inSalary"]').click();
    await page.locator("#inSalary").fill("1300");
    await pay.locator(".earner-add").click();
    await page.locator("#inEarner1").fill("1000");
    assert.equal(await said(back), `${COPY.wayBackK.bg} ${COPY.qRent.bg}`);
    await back.click();
    await page.waitForTimeout(200);
    const top = await card(page, "rent").evaluate((el) => el.getBoundingClientRect().top);
    assert.ok(top >= 0 && top < 200, `the card is ${Math.round(top)}px down the window`);
    assert.equal(await back.count(), 0, "the way back outstayed its use");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the home card is answered where it is, on the city it was opened for", { skip }, async () => {
  // A city's page and the menu land on it with no pay typed, three thousand
  // pixels under the pay card.
  const { cities } = published("city_price");
  const pm2 = cities.find((c) => c.code === "plovdiv").eur_per_m2_median;
  await withApp(async (page, errors) => {
    const home = card(page, "home");
    assert.equal(await page.locator("#homeCity").inputValue(), "plovdiv");
    const metres = async () => {
      const text = await said(home.locator(".r-row"));
      const [, price] = /жилище до ([\d ]+) €/.exec(text) ?? [];
      const [, m2] = /за Пловдив това са ([\d ]+) кв\. м/.exec(text) ?? [];
      assert.ok(price && m2, text);
      const eur = Number(price.replaceAll(" ", ""));
      assert.ok(Math.abs(eur / pm2 - Number(m2)) <= 1, `${m2} кв. м for ${eur} € at ${pm2}`);
      return Number(m2);
    };
    const example = await metres();
    assert.match(await said(home), new RegExp(`${COPY.payIsExample.bg} 30%`));

    // A digit at a time: the box stays under the second one.
    await page.locator("#homeSalary").click();
    await page.keyboard.type("1300");
    await home.locator(".earner-add").click();
    await page.locator("#homeEarner1").fill("1000");
    await page.waitForTimeout(300);
    assert.ok((await metres()) > example, "a couple's pay reaches no further than the example");
    assert.doesNotMatch(await said(home), new RegExp(COPY.payIsExample.bg));
    // One household on the page, typed in either place.
    assert.equal(await page.locator("#inSalary").inputValue(), "1300");
    assert.equal(await page.locator("#inEarner1").inputValue(), "1000");
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/?city=plovdiv#q-home-h");
  // Typed at the top, it is not asked for again.
  await withApp(async (page) => {
    await page.locator("#inSalary").fill("1300");
    assert.equal(await page.locator("#homeSalary").count(), 0);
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
      for (const el of document.querySelectorAll(".src, .vlink")) {
        for (let n = el.parentElement; n; n = n.parentElement) {
          if (n.matches(".explain-band, details.how")) break;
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
    assert.match(shown, /\d+ от 100/i, "the ladder states no rank to qualify");
    assert.match(
      shown,
      /Сметката е приблизителна/,
      `the rank is on screen and its caveat is not: ${shown}`
    );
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
  // the rent IS the take-home, so a row passes on either. This reader differs
  // on every axis, and each figure is held to its own pure function run on
  // the published payloads, so no expectation here is a number written down.
  const GROSS = 3000;
  const RAISE = 4;
  const RENT = 600;
  const SPEND_SHARE = 80;
  const PRICE = 150000;

  const payroll = payrollToday();
  const categories = published("hicp_categories").categories;
  const pay = { basis: "gross", amounts: [GROSS] };
  const net = bgNetSalary(GROSS, payrollParams(payroll)).net;
  const raise = householdRaise({ pay, raises: [RAISE], payroll }).pct;
  // The month's own headline with a rate to it: a month of still prices costs
  // the unplaced money nothing, and its row then has no euro to get wrong.
  const headline = { ...published("hicp_headline"), headline_rate_pct: 6.5 };
  const averageAt = (anchor) => averageRate({ headline, categories, anchor }).pct;
  // The scenario is only worth running while it tells the candidates apart at
  // the precision the page prints, and which window and which basket do that
  // moves with the rates. So both are the first on offer that do.
  const pct = (x) => percentSigned(x, 1, "bg");
  const ANCHOR = anchorYears(categories).findLast(
    (y) => pct(averageAt(y)) !== pct(averageAt("y1"))
  );
  assert.ok(ANCHOR, "every window prints what the twelve months do");
  const off = averageAt(ANCHOR);
  const [preset, weights] =
    Object.entries(PRESETS).find(
      ([key, w]) =>
        key !== "official" &&
        pct(pocketReal(raise, personalInflation(w, categories, null, ANCHOR))) !==
          pct(pocketReal(raise, off))
    ) ?? [];
  assert.ok(preset, "every basket we offer prints what the average one does");
  const pi = personalInflation(weights, categories, null, ANCHOR);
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
    headline,
  });
  assert.ok(pocketEur < 0 && ask.grossGap >= 1, "this reader is no longer behind their prices");
  assert.ok(budget.hasLeftover && Math.round(cash.eaten) > 0, "nothing is left unplaced");

  const figure = (page, name) => said(card(page, name).locator(".rr-v"));
  // Every euro amount a Bulgarian sentence states, as numbers: «4 016 €» is
  // 4016, and a search for «16 €» inside it would be a pass on a substring.
  const euros = (text) =>
    [...text.matchAll(/(\d[\d\s]*)\s€/g)].map(([, digits]) => Number(digits.replace(/\s/g, "")));
  const whole = (x) => Number(integer(Math.abs(x), "en").replace(/\D/g, ""));

  const read = async (page, errors) => {
    await page.locator(".seg.basis button").nth(1).click();
    await page.locator("#inSalary").fill(String(GROSS));
    await page.getByRole("button", { name: COPY.raiseInPct.bg }).click();
    await page.locator("#inRaise").fill(String(RAISE));
    await page.locator("#inRent").fill(String(RENT));
    await page.locator(`[data-preset="${preset}"]`).click();
    await page.locator("#inAnchor").selectOption(String(ANCHOR));
    await page.getByLabel(COPY.spendShareAria.bg).fill(String(SPEND_SHARE));
    await page.waitForTimeout(400);

    const official = page
      .locator(".gm")
      .filter({ has: page.locator(".lab", { hasText: COPY.averageBasket.bg }) });
    assert.equal(
      (await official.locator(".num").innerText()).trim(),
      percentSigned(off, 1, "bg"),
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

    // A home, at a price the reader typed: its payment has a share of its own,
    // and neither that nor what is left is what a home or a rent is measured
    // against.
    await page.locator(".homeTog input").check();
    await page.locator('input[name="priceMode"][value="manual"]').check();
    await page.locator("#inManualPrice").fill(String(PRICE));
    await page.waitForTimeout(400);
    const home = await said(card(page, "home").locator(".r-row"));
    assert.ok(
      home.includes(`за ${number(homeYears(PRICE, net), 1, "bg")} години`),
      `the home is not priced in years of the household's take-home: ${home}`
    );
    assert.equal(
      await figure(page, "rent"),
      burden,
      "the rent row moved when a mortgage was added beside it"
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  };
  await withApp(read, "/", {}, (page) =>
    page.route("**/data/published/hicp_headline.json", (r) => r.fulfill({ json: headline }))
  );
});

test.after(shutdown);
