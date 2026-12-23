#!/usr/bin/env node
/**
 * `/credit/` in a browser.
 *
 * Two things are asserted here that nothing else can see. The published
 * figures ARRIVE and arrive captioned: a keyed `{#each}` naming a field the
 * payload does not have evaluates every key to `undefined`, Svelte rejects it
 * at runtime, and the page renders blank while every other suite stays green.
 * And the loan calculator on top of them answers: its arithmetic is
 * `verify_mirror_math.mjs`'s and its choice of rate and limits
 * `verify_view_credit.mjs`'s, and only a browser shows the two wired together.
 *
 * The one claim worth a test of its own is the fixed/floating split. It is the
 * figure the page exists for, it is a share of a total, and a reader may sign a
 * thirty-year contract having read it.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { published } from "./published-payload.mjs";
import { lendingLimitsOn } from "../src/lib/view/home.js";
import { sofiaDay } from "../src/lib/view/freshness.js";
import { AMOUNT_MAX } from "../src/lib/format.js";

/**
 * A rendered figure back to a number, in either language. `format.js#number`
 * goes through `toLocaleString`, so above 999 the marks differ AND both appear:
 * «1 234,5» against "1,234.5". Reading the LAST separator as the decimal and
 * everything before it as grouping is the only parse that takes both.
 */
const figure = (text) => {
  const bare = String(text).replace(/[^\d.,-]/g, "");
  const cut = Math.max(bare.lastIndexOf(","), bare.lastIndexOf("."));
  if (cut === -1) return Number(bare);
  return Number(`${bare.slice(0, cut).replace(/[.,]/g, "")}.${bare.slice(cut + 1)}`);
};

test(
  "the borrowing page draws its figures, each with a publisher and a period",
  { skip },
  async () => {
    await withApp(async (page, errors) => {
      const blocks = await page.locator("main.credit .stat:not(.ours)").evaluateAll((els) =>
        els.map((el) => ({
          value: (el.querySelector("strong")?.textContent ?? "").trim(),
          label: (el.querySelector(".sl")?.textContent ?? "").trim(),
          href: el.querySelector(".src")?.getAttribute("href") ?? "",
        }))
      );
      assert.ok(blocks.length >= 13, `/credit/ rendered ${blocks.length} figures`);
      for (const block of blocks) {
        assert.ok(block.label, "a figure on /credit/ carries no label saying what it is");
        assert.notEqual(block.value, "—", `«${block.label.slice(0, 40)}» rendered no value`);
        assert.match(
          block.href,
          /^https:\/\//,
          `«${block.label.slice(0, 40)}» links to "${block.href}" rather than out to its publisher`
        );
      }
      // `/legal/#sources` says БНБ's and the ЕЦБ's figures are as published
      // unless they are marked as ours, so a share or a sum of theirs says it.
      for (const id of ["fixation", "renegotiation", "owed"]) {
        const caption = await page.locator(`#${id} .stat .src`).first().textContent();
        assert.match(caption, /наша сметка/, `#${id} credits our calculation to its publisher`);
      }
      // Both publishers whose figures this page carries, reachable from it. The
      // footer's attribution is a licence condition and these make it checkable —
      // the assertion `verify_render_country.mjs` makes for its own four.
      const hrefs = await page
        .locator("main.credit a[href^='https://']")
        .evaluateAll((els) => els.map((el) => el.getAttribute("href")).join(" "));
      for (const host of ["bnb.bg", "ecb.europa.eu"]) {
        assert.ok(hrefs.includes(host), `/credit/ renders figures from ${host} and links to none`);
      }
      assert.deepEqual(errors, [], `the page logged errors: ${errors.join(" | ")}`);
    }, "/credit/");
  }
);

test("the fixation table adds up to the whole of new lending", { skip }, async () => {
  // A share table that does not sum to 100 is one where a bucket is missing or
  // one is being drawn twice, and either way the headline share above it is
  // being read against a total the rows do not make.
  await withApp(async (page, errors) => {
    const cells = await page
      .locator("main.credit #fixation table tbody tr td:first-of-type")
      .evaluateAll((els) => els.map((el) => el.textContent));
    const shares = cells.map(figure);
    assert.equal(shares.length, 4, `the fixation table drew ${shares.length} rows, expected 4`);
    const total = shares.reduce((sum, s) => sum + s, 0);
    assert.ok(Math.abs(total - 100) < 0.5, `the four bucket shares sum to ${total}%, not 100%`);
    const headline = await page.locator("main.credit #fixation .stat strong").first().innerText();
    assert.ok(
      Math.abs(figure(headline) - shares[0]) < 0.1,
      `the headline share ${headline} is not the first row's ${shares[0]}%`
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/credit/");
});

test(
  "what borrowing costs is drawn dearest first, and what the bank pays apart from it",
  { skip },
  async () => {
    // The section's whole argument is the ordering: a card rate means little
    // until it is under one number and over another. A payload arriving in a
    // different order, or a deposit rendered among the borrowing rows, loses it.
    // Each row also says its rate as euro on a thousand, a tenth of the rate.
    await withApp(async (page, errors) => {
      // `figure` is a Node function and `evaluateAll` runs in the page, so the
      // text crosses the boundary and the parse happens on this side.
      const read = (at) =>
        page.locator(`main.credit ${at} .stat`).evaluateAll((els) =>
          els.map((el) => ({
            raw: el.querySelector("strong")?.textContent ?? "",
            euro: el.querySelector(".qty")?.textContent ?? "",
            pays: el.classList.contains("pays"),
          }))
        );
      const lending = (await read("#other")).map((r) => ({ ...r, pct: figure(r.raw) }));
      const deposits = (await read("#deposits")).map((r) => ({ ...r, pct: figure(r.raw) }));
      assert.equal(lending.length, 3, `the section drew ${lending.length} products, expected 3`);
      assert.ok(!lending.some((r) => r.pays), "a deposit is drawn among what borrowing costs");
      assert.deepEqual(
        lending.map((r) => r.pct),
        [...lending.map((r) => r.pct)].sort((a, b) => b - a),
        "the borrowing rows are not in descending order"
      );
      for (const row of lending) {
        const said = Number(/^\d+/.exec(row.euro.trim())?.[0]);
        assert.equal(said, Math.round(10 * row.pct), `${row.raw} is said to cost «${row.euro}»`);
      }
      assert.equal(deposits.length, 3, "a new deposit, the old ones and the current account");
      assert.equal(deposits.filter((r) => r.pays).length, 1, "the one a reader can still open");
      const { deposit_term: term, deposit_overnight: account } = published("credit");
      assert.deepEqual(
        deposits.map((r) => r.pct),
        [term.value_pct, term.stock_rate_pct, account.value_pct],
        "a deposit's figure is another's, or what a loan costs"
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/credit/");
  }
);

test("the English page is in English and carries the same figures", { skip }, async () => {
  await withApp(async (page, errors) => {
    const heading = await page.locator("main.credit h1").innerText();
    assert.match(heading, /Loan calculator and interest rates in Bulgaria/);
    assert.ok(
      (await page.locator("main.credit .stat").count()) >= 13,
      "the English page drew fewer figures than the Bulgarian one"
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/en/credit/");
});

test(
  "the English page writes its figures the way an English reader reads them",
  { skip },
  async () => {
    // `format.js#number` defaults to Bulgarian, so a call site that does not hand
    // it the reader's language renders «2,41%» on the English page — where a
    // comma is the thousands mark, so the rate reads as two hundred and forty
    // one. Every percentage here goes through that one function.
    await withApp(async (page, errors) => {
      const percents = await page
        .locator("main.credit strong, main.credit td.num")
        .evaluateAll((els) =>
          els.map((el) => el.textContent.trim()).filter((text) => text.endsWith("%"))
        );
      assert.ok(percents.length >= 12, `the English page drew ${percents.length} percentages`);
      for (const shown of percents) {
        assert.match(
          shown,
          /^\d{1,3}(,\d{3})*(\.\d+)?%$/,
          `«${shown}» is not an English number — its decimal mark reads as a thousands separator`
        );
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/en/credit/");
  }
);

test("every axis label on the page is the gridline it sits on", { skip }, async () => {
  // Rounding a tick label to whole percent drew the 2,5% gridline as «3%», so
  // the axis read 0 · 3 · 5 · 8 · 10 over five evenly spaced lines. Equal steps
  // is the property that catches a label rounded away from its own tick, and it
  // is asserted over EVERY chart rather than the one it was found on: the ticks
  // a `niceTicks` step lands on move with the data, so a chart truthful today
  // because its steps happen to be whole is one nobody would be told about.
  await withApp(async (page, errors) => {
    const axes = await page
      .locator("main.credit .chart .yaxis")
      .evaluateAll((els) =>
        els.map((el) =>
          [...el.querySelectorAll(".plot-tick")].map((tick) => tick.textContent.trim())
        )
      );
    assert.ok(axes.length >= 4, `/credit/ drew ${axes.length} charts with an axis`);
    for (const labels of axes) {
      assert.ok(labels.length >= 4, `a chart drew ${labels.length} axis ticks`);
      const values = labels.map(figure);
      const steps = values.slice(1).map((v, i) => v - values[i]);
      for (const step of steps) {
        assert.ok(
          Math.abs(step - steps[0]) < 1e-9,
          `the axis labels ${labels.join(" \u00b7 ")} are not evenly spaced`
        );
      }
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/credit/");
});

test("the fixation curve is drawn against the whole 0-100%", { skip }, async () => {
  // The share has never been below 84%. An axis cropped to its own range draws
  // the 2022 dip as the country giving up on floating rates, which is the one
  // reading this section may not produce — and the caption has to keep saying
  // the share is of the MONEY, since a reader takes it for a count of contracts.
  await withApp(async (page, errors) => {
    const labels = await page
      .locator("main.credit #fixation .chart .yaxis .plot-tick")
      .evaluateAll((els) => els.map((el) => el.textContent.trim()));
    assert.ok(labels.length >= 4, `the fixation curve drew ${labels.length} axis ticks`);
    const values = labels.map(figure);
    assert.equal(Math.min(...values), 0, `the fixation axis starts at ${Math.min(...values)}%`);
    assert.equal(Math.max(...values), 100, `the fixation axis ends at ${Math.max(...values)}%`);
    const caption = await page.locator("main.credit #fixation p.src").textContent();
    assert.match(caption, /дял от сумите, а не от броя/);
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/credit/");
});

test("the three prices are drawn as three lines under a legend of three", { skip }, async () => {
  // The reading is the gap between them, so a legend naming a line the plot
  // does not draw — or a line the legend does not name — is worse than no
  // chart: a reader cannot tell which of the three they are looking at.
  await withApp(async (page, errors) => {
    const chart = page.locator("main.credit #other .chart");
    assert.equal(await chart.locator(".plot-line").count(), 3, "the price chart drew three lines");
    const keys = await chart
      .locator("figcaption .key")
      .evaluateAll((els) => els.map((el) => el.textContent.trim()));
    assert.equal(keys.length, 3, `the legend names ${keys.length} lines`);
    assert.ok(
      keys.every((key) => key.length > 0),
      "a legend key rendered blank, which is what a missing translation looks like"
    );
    // Three distinct strokes, so which line is which can be read off the plot
    // rather than guessed from where it sits. The mortgage takes `.floor` and
    // never `.total`: that class fades to 55% and the home-loan line lies on
    // the zero rule, where a faded hairline is §8's opening claim rendered
    // invisible on a phone.
    assert.equal(await chart.locator(".plot-line.floor").count(), 1);
    assert.equal(await chart.locator(".plot-line.second").count(), 1);
    assert.equal(await chart.locator(".plot-line.total").count(), 0);
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/credit/");
});

test(
  "the company and home rates are drawn as two lines under a legend of two",
  { skip },
  async () => {
    // §9's whole reading is one line against the other, so a section that
    // rendered its figures and dropped its chart says nothing — and the count of
    // `.stat` blocks the suite already checks would not move enough to notice.
    await withApp(async (page, errors) => {
      const chart = page.locator("main.credit #business .chart");
      assert.equal(await chart.locator(".plot-line").count(), 2, "the spread chart drew two lines");
      // The dashed second stroke is the company's, so which line is which is read
      // off the plot rather than off the order they were drawn in. The same
      // assignment §10 gives the same two actors one section below, because a
      // reader who has learnt the pair here should not have to learn it twice.
      assert.equal(await chart.locator(".plot-line.second").count(), 1);
      const keys = await chart
        .locator("figcaption .key")
        .evaluateAll((els) => els.map((el) => el.textContent.trim()));
      assert.deepEqual(
        keys.length,
        2,
        `the legend names ${keys.length} lines over a plot that draws two`
      );
      assert.ok(
        keys.every((key) => key.length > 0),
        "a legend key rendered blank, which is what a missing translation looks like"
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/credit/");
  }
);

test("every dashed line's key is drawn in its colour, and dashed", { skip }, async () => {
  // The key is the only way to tell the dashed line from the solid ones, so a
  // key in another colour names a line the plot does not draw. Five charts on
  // the page draw one, each under a legend whose `.consumer` key names it.
  await withApp(async (page, errors) => {
    const charts = await page
      .locator("main.credit .chart:has(.plot-line.second)")
      .evaluateAll((els) =>
        els.map((chart) => {
          const line = getComputedStyle(chart.querySelector(".plot-line.second"));
          return {
            where: chart.closest("section[id]")?.id,
            stroke: line.stroke,
            dashed: line.strokeDasharray !== "none",
            keys: [...chart.querySelectorAll("figcaption .key.consumer")].map(
              (key) => getComputedStyle(key, "::before").backgroundImage
            ),
          };
        })
      );
    assert.ok(charts.length >= 5, `${charts.length} charts draw a dashed line`);
    for (const chart of charts) {
      assert.ok(chart.dashed, `${chart.where}: the second line is not dashed`);
      assert.equal(chart.keys.length, 1, `${chart.where}: ${chart.keys.length} keys name it`);
      const [key] = chart.keys;
      assert.ok(key.includes(chart.stroke), `${chart.where}: the key is not ${chart.stroke}`);
      assert.match(key, /rgba\(0, 0, 0, 0\)/, `${chart.where}: the key is a solid rule`);
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/credit/");
});

// A БНБ decision announced and not yet in force, staged on the shipped payload
// with the clock set on each side of its day. The limits are decided from the
// reader's date, which the build does not have, so no prerendered check and no
// arithmetic suite sees either state drawn.
const stagedDecision = (utc) => {
  const shipped = published("mortgage");
  const { next: _next, ...now } = shipped.lending_limits;
  const body = {
    ...shipped,
    lending_limits: {
      ...now,
      next: {
        ...now,
        effective_from: "2031-03-01",
        ltv_max_pct: now.ltv_max_pct - 7,
        min_down_payment_pct: now.min_down_payment_pct + 7,
        dsti_max_pct: now.dsti_max_pct - 6,
        source_url: "https://www.bnb.bg/staged",
      },
    },
  };
  return {
    now,
    next: body.lending_limits.next,
    before: async (page) => {
      await page.clock.setFixedTime(new Date(utc));
      await page.route("**/data/published/mortgage.json", (route) =>
        route.fulfill({ contentType: "application/json", body: JSON.stringify(body) })
      );
    },
  };
};
const limitStats = (page) =>
  page.locator("#limits .stat strong").evaluateAll((els) => els.map((el) => el.textContent.trim()));

test("an announced lending decision is said beside the limits it replaces", { skip }, async () => {
  const staged = stagedDecision("2031-02-27T10:00:00Z");
  await withApp(
    async (page, errors) => {
      const stats = await limitStats(page);
      assert.equal(figure(stats[0]), staged.now.min_down_payment_pct, "the limit moved early");
      assert.equal(figure(stats[1]), staged.now.dsti_max_pct);
      // Said with the answer, not five screens under it, and once on the page.
      const note = page.locator("main.credit .limits-note");
      assert.equal(await note.count(), 1);
      const said = (await page.locator(".answer .limits-note").innerText()).replace(/\s+/g, " ");
      assert.match(said, /от 1 март 2031 г\./);
      const { now, next } = staged;
      assert.match(
        said,
        new RegExp(
          `най-много ${next.ltv_max_pct}% от своята оценка .*\\(сега ${now.ltv_max_pct}%\\)`
        )
      );
      assert.match(
        said,
        new RegExp(`най-много ${next.dsti_max_pct}% .*\\(сега ${now.dsti_max_pct}%\\)`)
      );
      // The term does not move in this decision, so the sentence leaves it out.
      assert.doesNotMatch(said, /Срокът/);
      assert.match(said, /а не съвет/);
      assert.match(await note.locator(".l-bg a").getAttribute("href"), /bnb\.bg\/staged$/);
      // Each tile the decision moves carries the coming figure, and no other.
      const soon = await page.locator("#limits .stat .soon").allInnerTexts();
      assert.equal(soon.length, 2);
      assert.ok(soon[0].includes(`${next.min_down_payment_pct}%`), soon[0]);
      assert.ok(soon[1].includes(`${next.dsti_max_pct}%`), soon[1]);
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/credit/",
    {},
    staged.before
  );
});

test("from its own day in Sofia the announced decision is the limit", { skip }, async () => {
  // 22:30 UTC on the last of February is half past midnight on 1 March there.
  const staged = stagedDecision("2031-02-28T22:30:00Z");
  await withApp(
    async (page, errors) => {
      const stats = await limitStats(page);
      assert.equal(figure(stats[0]), staged.next.min_down_payment_pct);
      assert.equal(figure(stats[1]), staged.next.dsti_max_pct);
      assert.equal(await page.locator("main.credit .limits-note").count(), 0);
      assert.equal(await page.locator("#limits .stat .soon").count(), 0);
      const para = (await page.locator("#limits").innerText()).replace(/\s+/g, " ");
      assert.match(para, /в сила от 1\.03\.2031/);
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/credit/",
    {},
    staged.before
  );
});

// Every other page that tells a reader how much of their own money a home
// takes. A share left at today's until somebody edits a page is a couple
// saving towards the wrong sum, so each is held to both sides of the day.
const OWN_MONEY = {
  "/market/varna/": async (page) => {
    await page.waitForSelector("#app[data-live] #home");
    const sum = page.locator("#home .sum").nth(1);
    return {
      price: figure(await page.locator("#home .sum .v").first().innerText()),
      now: await sum.innerText(),
      soon: await sum.locator(".next").allInnerTexts(),
    };
  },
  "/naem-ili-pokupka/": async (page) => {
    await page.fill("#rbPrice", "100000");
    const offers = await page.locator(".offer .put").allInnerTexts();
    const said = await page.locator(".offer .soon").allInnerTexts();
    return { price: 100000, now: offers[0], soon: said.map((s) => `${s} ${offers[1]}`) };
  },
  "/": async (page) => {
    const row = page.locator(".m-more .q-home .r-row").first();
    return {
      price: figure(await row.locator(".l-bg b").nth(1).innerText()),
      now: await row.locator(".rr-note").first().innerText(),
      soon: await row.locator(".own-ahead").allInnerTexts(),
    };
  },
};

for (const [path, read] of Object.entries(OWN_MONEY)) {
  test(
    `${path} asks for the own money of the reader's day, and says the next`,
    { skip },
    async () => {
      const holds = (text, price, pct) => {
        assert.ok(text.includes(`${pct}%`), `«${text}» does not say ${pct}%`);
        const sum = Math.round((price * pct) / 100);
        const sums =
          text.match(/\d[\d\s]*(?=\s€)/g)?.map((s) => Number(s.replace(/\D/g, ""))) ?? [];
        assert.ok(
          sums.some((s) => Math.abs(s - sum) <= 1),
          `«${text}» does not say ${sum} €`
        );
      };
      const eve = stagedDecision("2031-02-28T10:00:00Z");
      await withApp(
        async (page, errors) => {
          const { price, now, soon } = await read(page);
          holds(now, price, eve.now.min_down_payment_pct);
          assert.equal(soon.length, 1, "the coming share is not said");
          assert.match(soon[0].replace(/\s+/g, " "), /от 1 март 2031 г\./i);
          holds(soon[0], price, eve.next.min_down_payment_pct);
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        path,
        {},
        eve.before
      );
      const day = stagedDecision("2031-02-28T22:30:00Z");
      await withApp(
        async (page, errors) => {
          const { price, now, soon } = await read(page);
          holds(now, price, day.next.min_down_payment_pct);
          assert.deepEqual(soon, [], "the decision is still announced on its own day");
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        path,
        {},
        day.before
      );
    }
  );
}

// ---- the loan calculator ---------------------------------------------------

/**
 * The payment on a loan, from the formula in `docs/math.md` and written out
 * here rather than imported, so a change to `mirror.js` is checked against the
 * formula and not against itself. The published rate is effective and its
 * month the twelfth root; a typed one is a contract's, and its month a twelfth.
 */
const annuity = (loan, ratePct, years, basis = "effective") => {
  const m = basis === "nominal" ? ratePct / 1200 : (1 + ratePct / 100) ** (1 / 12) - 1;
  return (loan * m) / (1 - (1 + m) ** -(years * 12));
};
const PUBLISHED_RATE = published("mortgage").new_business.value_pct;
const answer = async (page) => figure(await page.locator(".answer .figure strong").innerText());
const rateKind = async (page) => (await page.locator("#crRate-kind").textContent()).trim();
const rateRow = async (page) =>
  (await page.locator(".answer .tally tbody tr").nth(2).locator("th").innerText()).trim();

test("the loan calculator answers at the published rate, line by line", { skip }, async () => {
  await withApp(async (page, errors) => {
    assert.equal(
      figure(await page.inputValue("#crRate")),
      PUBLISHED_RATE,
      "the rate box does not start at the published rate on new home loans"
    );
    await page.fill("#crAmount", "100000");
    const expected = annuity(100000, PUBLISHED_RATE, 25);
    assert.ok(
      Math.abs((await answer(page)) - expected) < 0.006,
      `100 000 € over 25 years at ${PUBLISHED_RATE}% is ${expected.toFixed(2)} € a month, ` +
        `and the page says ${await answer(page)}`
    );
    // The receipt adds up: three hundred payments, and the interest is what
    // they come to over the loan.
    const total = figure(await page.locator(".answer .tally tr.grand td").innerText());
    const paid = Math.round(expected * 100) / 100;
    assert.ok(Math.abs(total - paid * 300) < 0.001, `the total repaid is ${total}`);
    const interest = figure(
      await page.locator(".answer .tally tbody tr").nth(4).locator("td").innerText()
    );
    assert.ok(Math.abs(interest - (total - 100000)) < 0.011, `the interest line is ${interest}`);
    // The receipt names the published rate as the average it is, and under the
    // box somebody borrowing for a car is told that loan's own average.
    assert.match(await rateRow(page), /^Средна лихва за/);
    const beside = await page.locator("#crRate-src").innerText();
    assert.equal(figure(/[\d,]+%/.exec(beside)[0]), published("credit").consumer.value_pct, beside);
    // A press under it says which of an offer's two numbers belongs in the box.
    const kind = await rateKind(page);
    assert.match(
      kind,
      /Тук напиши лихвата\. ГПР е заедно с таксите/,
      `the line under the box: «${kind}»`
    );
    assert.doesNotMatch(kind, /една дванадесета/);
    // The split under it reads year by year from the keyboard, the newest
    // year first, and every column is one year.
    const pane = page.locator(".split-fig svg.pane");
    assert.equal(await pane.locator(".plot-bar").count(), 25);
    await pane.focus();
    await page.keyboard.press("End");
    assert.match(await page.locator(".split-fig .readout").innerText(), /Година 25:/);
    await page.keyboard.press("Home");
    assert.match(await page.locator(".split-fig .readout").innerText(), /Година 1:/);
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/credit/");
});

test("the page opens on a worked example that gives way to the first digit", { skip }, async () => {
  // P7 keeps the box empty and nothing here may fill it for the reader, so
  // what stands in the answer is labelled, priced from a published figure and
  // gone the moment there is a sum of theirs to answer.
  await withApp(async (page, errors) => {
    assert.equal(await page.inputValue("#crAmount"), "");
    const eg = page.locator(".answer .eg");
    const label = await eg.innerText();
    assert.match(label, /^Пример:/);
    const loan = Number(label.replace(/\D/g, ""));
    // Read back off the page rather than off the payload: the price, the least
    // own money and the loan are three figures on one screen that must agree.
    const price = figure(await page.locator(".answer .note a[href*='/market/']").innerText());
    const limits = lendingLimitsOn(published("mortgage"), sofiaDay(Date.now()));
    assert.equal(loan, Math.round((price * (100 - limits.minDownPaymentPct)) / 100));
    assert.ok(Math.abs((await answer(page)) - annuity(loan, PUBLISHED_RATE, 25)) < 0.006);
    // A link of digits alone is announced as a number that goes nowhere, and
    // `verify_render_shell` reads the page with a loan typed, past these.
    for (const said of await page.locator(".answer a").allInnerTexts())
      assert.match(said, /\p{L}{3}/u, `a link in the example says only «${said}»`);
    // Pay alone says nothing of a loan nobody asked for, and says what does.
    await page.fill("#crNet", "1500");
    assert.equal(await page.locator(".answer .meter").count(), 0);
    assert.equal(await page.locator(".answer .empty [data-jump]").count(), 1);
    await page.locator(".answer [data-jump]").first().click();
    assert.equal(await page.evaluate(() => document.activeElement?.id), "crAmount");
    await page.keyboard.press("5");
    assert.equal(await eg.count(), 0, "the example is still labelled over the reader's own sum");
    assert.ok(Math.abs((await answer(page)) - annuity(5, PUBLISHED_RATE, 25)) < 0.006);
    // Emptied, the box is as it was found; unreadable, it is not answered.

    await page.fill("#crAmount", "");
    assert.equal(await eg.count(), 1);
    await page.fill("#crAmount", "сто хиляди");
    assert.equal(await eg.count(), 0);
    assert.equal(await page.locator(".answer .figure").count(), 0);
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/credit/");
});

test("what a rise costs is on show for one, two and three points", { skip }, async () => {
  await withApp(async (page, errors) => {
    await page.fill("#crAmount", "100000");
    const rows = await page.locator(".answer #rise li").evaluateAll((els) =>
      els.map((el) => ({
        rate: el.querySelector(".at").textContent,
        pay: el.querySelector("b").textContent,
        extra: el.querySelector(".extra")?.textContent ?? null,
      }))
    );
    assert.equal(rows.length, 4, "today's rate and three above it");
    // Every payment to the cent, as a bank charges it, and the difference
    // between the two that are printed.
    const cents = (x) => Math.round(x * 100) / 100;
    const now = cents(annuity(100000, PUBLISHED_RATE, 25));
    rows.forEach((row, plus) => {
      const pay = cents(annuity(100000, PUBLISHED_RATE + plus, 25));
      assert.ok(Math.abs(figure(row.rate) - (PUBLISHED_RATE + plus)) < 0.005, row.rate);
      assert.equal(figure(row.pay), pay, row.rate);
      if (plus === 0) return assert.equal(row.extra, null);
      const [monthly, inAll] = row.extra.split("на месец,");
      assert.equal(figure(monthly), cents(pay - now), row.extra);
      assert.ok(Math.abs(figure(inAll) - (pay - now) * 300) < 0.51, row.extra);
    });
    // P5: nothing here is a forecast, and the reader is told so where it is.
    assert.match(await page.locator(".answer #rise .note").innerText(), /а не прогноза/);
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/credit/");
});

test(
  "asked how much, pay alone answers at the 30% line and passes no verdict",
  { skip },
  async () => {
    const limits = lendingLimitsOn(published("mortgage"), sofiaDay(Date.now()));
    await withApp(async (page, errors) => {
      await page.locator(".ask .side .segbtn").nth(1).click();
      assert.equal(await page.locator(".answer .eg").count(), 1, "neither box is filled yet");
      // Pay is the first box: typed into one that asks for a payment, a month's
      // pay buys three times the loan.
      assert.equal(await page.locator(".ask input").first().getAttribute("id"), "crNet");
      await page.fill("#crNet", "1500");
      const carried = (1500 * limits.prudentDstiPct) / 100;
      const want = (100000 * carried) / annuity(100000, PUBLISHED_RATE, 25);
      assert.ok(Math.abs((await answer(page)) - want) < 0.02, `${await answer(page)}, not ${want}`);
      assert.match(
        await page.locator(".answer .figure .k").innerText(),
        new RegExp(`${limits.prudentDstiPct}% от дохода`)
      );
      // The payment came from the line, so "at the line" is no finding about it.
      assert.equal(await page.locator(".answer .said b").count(), 0);
      await page.fill("#crPayment", "600");
      assert.equal(await page.locator(".answer .said b.over").count(), 1);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/credit/");
  }
);

test("a loan too small for whole-euro gridlines still gets its answer", { skip }, async () => {
  // A year of a 15 € loan is under a euro, so several gridlines round to the
  // same «0 €». Keyed by its label, the axis threw on the repeat and took the
  // answer card with it; a reader trying the box with a small number saw none.
  await withApp(async (page, errors) => {
    for (const amount of ["1", "15", "150"]) {
      await page.fill("#crAmount", amount);
      // A payment, though one of a cent or none: 1 € over 25 years is 0,00 €.
      assert.ok(
        Number.isFinite(await answer(page)),
        `a loan of ${amount} € prints no monthly payment: ${errors.join(" | ")}`
      );
      const labels = await page.locator(".split-fig .yaxis .plot-tick").allInnerTexts();
      assert.ok(labels.length > 1, `the split chart for ${amount} € has no axis`);
      assert.equal(new Set(labels).size, labels.length, `two gridlines say the same: ${labels}`);
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/credit/");
});

test("at the edge of every box the answer is one loan, top to bottom", { skip }, async () => {
  // Typed one after another into one page: a year of a one-year loan is its
  // first and its last, and drawn as two rows of one key it threw and left the
  // loan before it standing over the new receipt.
  await withApp(async (page, errors) => {
    const cells = page.locator(".answer .tally tbody td");
    const agrees = async (years, where) => {
      const [loan, , , payment] = (await cells.allInnerTexts()).map(figure);
      const borrow = (await page.locator("#crPayment").count()) > 0;
      const head = await answer(page);
      assert.equal(head, borrow ? loan : payment, `${where}: the figure is another loan's`);
      assert.match(await page.locator(".answer .figure").innerText(), new RegExp(`${years}\\sг`));
      assert.equal(await page.locator(".split-fig .plot-bar").count(), years, where);
      const ends = await page.locator(".split-x > span").allInnerTexts();
      assert.equal(ends.length, Math.min(years, 2), `${where}: ${ends.join(" / ")}`);
      assert.match(ends.at(-1), new RegExp(`година ${years}\\n`), where);
      assert.deepEqual(errors, [], `${where}: ${errors.join(" | ")}`);
    };
    const type = async (box, value) => page.fill(`#${box}`, value);

    await type("crAmount", "10000");
    await type("crYears", "2");
    await agrees(2, "2 years");
    await type("crYears", "1");
    await agrees(1, "1 year");
    // By hand: 10 000 € at 2.43% effective over twelve months.
    assert.ok(Math.abs((await answer(page)) - annuity(10000, PUBLISHED_RATE, 1)) < 0.006);
    await type("crRate", "0");
    await agrees(1, "1 year at 0%");
    assert.equal(await answer(page), 833.33);
    await type("crAmount", "0,01");
    await agrees(1, "a cent");
    await type("crAmount", String(AMOUNT_MAX));
    await agrees(1, "the largest sum");
    await type("crYears", "31");
    await agrees(30, "past the longest term");
    await type("crYears", "");
    assert.equal(await page.locator(".answer .figure").count(), 0, "no term, and an answer");
    await type("crYears", "1");
    await type("crAmount", "");
    await agrees(1, "the example over 1 year");

    await page.locator(".ask .side .segbtn").nth(1).click();
    await agrees(1, "the example, asked how much");
    await type("crPayment", "300");
    await agrees(1, "300 € for 1 year at 0%");
    assert.equal(await answer(page), 3600);
    await type("crPayment", "");
    // A nought keeps the example, labelled as one, and the box says why.
    const noted = (box) => page.locator(`#${box}-note p`).count();
    await type("crNet", "0");
    assert.equal(await page.locator(".answer .eg").count(), 1, "pay of 0 empties the page");
    assert.equal(await noted("crNet"), 1);
    await page.locator(".ask .side .segbtn").nth(0).click();
    assert.equal(await noted("crNet"), 0, "pay is optional here");
    await type("crAmount", "0");
    assert.equal(await page.locator(".answer .eg").count(), 1, "a loan of 0 empties the page");
    assert.equal(await noted("crAmount"), 1);
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/credit/");
});

test("the two questions invert each other, at either kind of rate", { skip }, async () => {
  // «Колко ще плащам» and «Колко мога да взема» are one formula read both ways,
  // so the payment one prints, typed into the other, comes back as the loan
  // to within what rounding the payment to the cent moves it.
  const inverts = async (page, where) => {
    await page.locator(".ask .side .segbtn").nth(0).click();
    await page.fill("#crAmount", "100000");
    const payment = await page.locator(".answer .figure strong").innerText();
    await page.locator(".ask .side .segbtn").nth(1).click();
    await page.fill("#crPayment", payment.replace(/[^\d,.]/g, ""));
    const loan = await answer(page);
    assert.ok(Math.abs(loan - 100000) < 2, `${where}: ${payment} a month repays ${loan}`);
    await page.locator(".ask .side .segbtn").nth(0).click();
  };
  await withApp(async (page, errors) => {
    await inverts(page, "at the published rate");
    // A rate from the reader's offer is worked as their bank works it: by
    // hand, 2.43% a twelfth a month on 100 000 € over 25 years is 445,0996 €,
    // where the published 2.43% would be 443,76 €.
    await page.fill("#crRate", "2,43");
    assert.ok(Math.abs((await answer(page)) - 445.0996) < 0.006, `${await answer(page)}`);
    const kind = await rateKind(page);
    assert.match(kind, /една дванадесета/, `the line under the box: «${kind}»`);
    assert.match(await rateRow(page), /^Лихвата по твоя договор/);
    await inverts(page, "at the reader's own rate");
    await page.fill("#crRate", "3,1");
    assert.ok(Math.abs((await answer(page)) - annuity(100000, 3.1, 25, "nominal")) < 0.006);
    // One tap puts the published rate back, and its kind with it.
    await page.locator(".ask button.back").click();
    assert.equal(figure(await page.inputValue("#crRate")), PUBLISHED_RATE);
    assert.ok(Math.abs((await answer(page)) - annuity(100000, PUBLISHED_RATE, 25)) < 0.006);
    assert.match(await rateRow(page), /^Средна лихва за/);
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/credit/");
});

test("the share of pay is drawn against the 30% line and BNB's ceiling", { skip }, async () => {
  // Both lines from the payload, never from the stylesheet: the site's line
  // is `prudent_dsti_pct`, БНБ's is the limit in force on the reader's day.
  const limits = lendingLimitsOn(published("mortgage"), sofiaDay(Date.now()));
  const payment = annuity(100000, PUBLISHED_RATE, 25);
  await withApp(async (page, errors) => {
    await page.fill("#crAmount", "100000");
    for (const net of [2400, 1200]) {
      await page.fill("#crNet", String(net));
      const at = await page.locator(".meter").evaluate((el) => ({
        line: parseFloat(el.querySelector(".mark.line").style.left),
        ceil: parseFloat(el.querySelector(".mark.ceil").style.left),
        fill: parseFloat(el.querySelector(".fill").style.width),
        label: el.querySelector(".mark.line").textContent,
      }));
      const share = (100 * payment) / net;
      assert.ok(
        Math.abs(at.line / at.ceil - limits.prudentDstiPct / limits.dstiMaxPct) < 1e-3,
        `the two lines sit at ${at.line}% and ${at.ceil}% of the bar`
      );
      assert.ok(
        Math.abs(at.fill / at.line - share / limits.prudentDstiPct) < 2e-3,
        `a share of ${share.toFixed(1)}% is drawn at ${at.fill}% of a bar whose line is at ${at.line}%`
      );
      assert.match(at.label, new RegExp(`${limits.prudentDstiPct}%`));
      const side = share > limits.prudentDstiPct ? "over" : "under";
      assert.equal(await page.locator(`.answer .said b.${side}`).count(), 1, `${net} € is ${side}`);
    }
    // The price against the down payment БНБ asks of it.
    await page.fill("#crPrice", "110000");
    const short = (110000 * limits.minDownPaymentPct) / 100 - 10000;
    const said = await page.locator(".answer .said b.over").last().innerText();
    // Whole euros, read as digits: the sentence's «по-малко» carries a hyphen.
    const shown = Number(said.match(/\d[\d\s]*/)[0].replace(/\D/g, ""));
    assert.equal(shown, short, `the down payment is ${short} short, the page says «${said}»`);
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/credit/");
});

test.after(shutdown);
