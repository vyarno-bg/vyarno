/**
 * The basket — the thirteen rows, the ready-made presets and the disclosure
 * chips that open onto the working.
 *
 * The rows are drawn from the published payload rather than a frozen list, so
 * a count assertion here is also the check that the iteration is live. The
 * chip and preset tests are about affordance: which control reads as
 * something to press, which state reads as loaded, and what a reader who
 * turned motion off is left with.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DIST } from "./render-dist.mjs";
import { openRows, shutdown, skip, withApp } from "./render-harness.mjs";
import { periodLong } from "../src/lib/format.js";
import { COPY, PRESETS } from "../src/lib/content.js";
import { officialInflation, personalInflation } from "../src/lib/mirror.js";
import { furthestRow, published } from "./published-payload.mjs";

/** The ready-made basket furthest from the average one, in whatever month this is. */
const PRESET = (() => {
  const rows = published("hicp_categories")?.categories ?? [];
  const off = (name) =>
    Math.abs(personalInflation(PRESETS[name], rows, [], "y1") - officialInflation(rows, "y1"));
  return Object.keys(PRESETS).reduce((a, b) => (off(b) > off(a) ? b : a));
})();

test("the basket's 12-month window names the divisions' month", { skip }, async () => {
  // The y1 anchor's per-division numbers ARE `categories[].annual_rate_pct`,
  // taken verbatim. Eurostat's flash publishes the all-items rate about two
  // weeks before those, so labelling the window from `hicp_headline.json`
  // dates June's rates as a July window — every figure on the page correct,
  // the sentence over them false, and no pipeline gate able to see it because
  // nothing published is wrong. Asserted in a browser against the payloads the
  // page actually fetched, because the failure is a rendered string.
  const [cats, head] = await Promise.all(
    ["hicp_categories", "hicp_headline"].map(async (n) =>
      JSON.parse(await readFile(join(DIST, "data", "published", `${n}.json`), "utf8"))
    )
  );
  const month = String(cats.categories[0].ref_period);
  await withApp(async (page, errors) => {
    const window = await page.locator(".m-window .when").innerText();
    assert.ok(
      window.trim().endsWith(periodLong(month, "bg")),
      `the 12 months read "${window}" but the divisions describe ${month}`
    );
    if (head.ref_period !== month) {
      assert.ok(
        !window.includes(periodLong(String(head.ref_period), "bg")),
        `the 12 months read "${window}": that is the headline's month, and the divisions ` +
          `under it are at ${month}`
      );
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the disclosure chip reads as a control, and not as a verdict", { skip }, async () => {
  // `--real` means the reader's number is the good one, not "clickable". The
  // affordance is carried by SHAPE — a border and a caret — and the accent is
  // reserved for :hover / :focus-visible, where it is unambiguously about the
  // interaction. A resting chip painted in a semantic verdict colour puts two
  // meanings of one colour beside each other.
  await withApp(async (page, errors) => {
    // A salary first, because the payslip breakdown is the chip a reader
    // actually meets and it waits for one — until then the only `.disclose` on
    // the page is the formula block nested inside the closed explainer, whose
    // summary measures 0px because its ancestor is not rendered. Measuring
    // that one asserts nothing about a control anybody can tap.
    await page.locator("#inSalary").fill("2400");
    await page.waitForTimeout(400);

    const chip = page.locator("summary.disclose").first();
    // Same reason as the strip test above. This one degraded twice over: the
    // early return skipped the style assertions, and the caret check below
    // compares two counts that are both zero when the chips are gone, so
    // `assert.equal(carets, chips)` passes on nothing.
    assert.ok(
      await chip.count(),
      "there are no disclosure chips (summary.disclose) on the page at all — " +
        "the control this test describes is gone, not merely restyled"
    );
    const style = await chip.evaluate((el) => {
      // The verdict tokens resolved through the page's own theme, so this
      // reads the same in dark mode and does not restate a hex the tokens own.
      const resolve = (token) => {
        const probe = document.createElement("div");
        probe.style.background = `var(${token})`;
        document.body.append(probe);
        const value = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return value;
      };
      const s = getComputedStyle(el);
      return {
        borderWidth: parseFloat(s.borderTopWidth),
        padding: parseFloat(s.paddingTop) + parseFloat(s.paddingBottom),
        height: el.getBoundingClientRect().height,
        background: s.backgroundColor,
        verdicts: ["--real", "--real-soft", "--erode", "--erode-soft"].map(resolve),
      };
    });
    assert.ok(style.borderWidth > 0, "the chip lost its border — nothing marks it as a control");
    assert.ok(style.padding > 0, "the chip lost its padding — the tap target goes back to ~14px");
    assert.ok(
      style.height >= 20,
      `the disclosure control is ${style.height}px tall, which is not a tap target`
    );
    // The half the title claims and the assertions above do not reach. `--real`
    // and `--erode` mean the reader's figure beat or lost to the country's;
    // painting a resting control in either puts two meanings of one colour
    // beside each other, and the reader has to learn which is which per element.
    // Hover and focus-visible may use the accent, where it is unambiguously
    // about the interaction — this measures the chip at rest.
    assert.ok(
      !style.verdicts.includes(style.background),
      `the resting disclosure chip is painted ${style.background}, which is a verdict ` +
        "fill — the affordance is carried by shape, and the accent is for :hover and " +
        ":focus-visible"
    );

    // Every `.disclose` summary carries the caret glyph; without it the chip
    // reads as a static badge rather than something that opens.
    const chips = await page.locator("summary.disclose").count();
    const carets = await page.locator("summary.disclose .dc-caret").count();
    assert.equal(carets, chips, `${chips - carets} disclosure chips have no caret`);
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

const rowsShown = (page) =>
  page.evaluate(
    () => [...document.querySelectorAll("#sliders .cat")].filter((r) => r.checkVisibility()).length
  );
const FOLD = "button[aria-controls='fit']";

test(
  "on a phone the ready-made baskets are the whole step, the rows behind one button",
  {
    skip,
  },
  async () => {
    // Thirteen rails in a row is where a reader who has never thought about their
    // spending gives up, and one tap on a chip has already answered them. So a
    // phone opens on the five, and the rows come when they are asked for. Beside
    // the answer the rows stay: they fill a column, and nobody scrolls past them.
    for (const lang of ["bg", "en"]) {
      await withApp(
        async (page, errors) => {
          assert.equal(await rowsShown(page), 0, `${lang}: a phone opens on the rows`);
          const chips = page.locator(".presets .chip");
          assert.equal(await chips.count(), 5);
          for (const chip of await chips.all()) assert.ok(await chip.isVisible());

          const answer = () => page.locator(".r-big").innerText();
          const before = await answer();
          await page.locator(`[data-preset="${PRESET}"]`).click();
          await page.waitForTimeout(200);
          assert.notEqual(await answer(), before, `${lang}: a ready-made basket moved no answer`);
          assert.equal(await rowsShown(page), 0, `${lang}: a chip opened the rows`);

          const button = page.locator(FOLD);
          assert.equal((await button.innerText()).split("\n")[0].trim(), COPY.basketFit[lang]);
          for (const [open, rows] of [
            ["true", 13],
            ["false", 0],
          ]) {
            await button.click();
            assert.equal(await button.getAttribute("aria-expanded"), open);
            assert.equal(await rowsShown(page), rows, `${lang}: ${rows} rows expected`);
          }
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        lang === "en" ? "/en/" : "/",
        { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
      );
    }
    await withApp(
      async (page, errors) => {
        assert.equal(await rowsShown(page), 13, "a desk hides the rows");
        assert.equal(
          await page.locator(FOLD).isVisible(),
          false,
          "a desk offers to open open rows"
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/",
      { viewport: { width: 1024, height: 768 } }
    );
  }
);

test(
  "the rows open by themselves for whoever is sent to one or has moved one",
  {
    skip,
  },
  async () => {
    const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
    // A target counts as reached when it can be read: drawn, under the strip and
    // over the tab bar.
    const lands = async (page, id, how) => {
      await page.waitForTimeout(400);
      const at = await page.evaluate((id) => {
        const el = document.getElementById(id);
        return {
          shown: el.checkVisibility(),
          top: Math.round(el.getBoundingClientRect().top),
          strip: Math.round(document.querySelector(".readout").getBoundingClientRect().bottom),
          bar: Math.round(document.querySelector("nav.routes").getBoundingClientRect().top),
        };
      }, id);
      assert.ok(
        at.shown && at.top >= at.strip - 1 && at.top < at.bar,
        `${how}: #${id} is at ${at.shown ? `y=${at.top}` : "nothing"}, ` +
          `under a strip ending at ${at.strip} and over a bar at ${at.bar}`
      );
    };

    // A link into the basket, in the address the page is opened at and one
    // followed from the page itself.
    for (const id of ["basket", "cat-CP07"]) {
      await withApp(
        async (page, errors) => {
          await lands(page, id, `opened at #${id}`);
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        `/#${id}`,
        PHONE
      );
    }
    await withApp(
      async (page, errors) => {
        await page.evaluate(() => (location.hash = "#sliders"));
        await lands(page, "sliders", "a link followed on the page");
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/",
      PHONE
    );

    // The answer card's own ways in: a row of the ranking, and «Нагласи я по себе
    // си», which from the average basket goes to the chips and from a chip to the
    // rows it filled.
    await withApp(
      async (page, errors) => {
        const route = page.locator(".m-preset-note button");
        await route.click();
        await lands(page, "basket", "from the average basket");
        assert.equal(await rowsShown(page), 0, "the way to the chips opened the rows");
        await page.locator('[data-preset="family"]').click();
        await route.click();
        await lands(page, "fit", "from a ready-made basket");
        assert.equal(await rowsShown(page), 13, "the way to the rows left them folded");
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/",
      PHONE
    );
    await withApp(
      async (page, errors) => {
        const row = page.locator(".rankrow button").first();
        await row.click();
        await page.waitForTimeout(400);
        const id = await page.evaluate(() => document.activeElement.closest(".cat")?.id ?? null);
        assert.match(id ?? "", /^cat-CP/, "a tap on a rank row reached no basket row");
        await lands(page, id, "from the ranking");
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/",
      PHONE
    );

    // A basket only the rows can show: the one a reader left on the device. A
    // ready-made one left there is a chip, and stays one.
    for (const [move, rows] of [
      [(page) => page.locator("#sliders input[type=range]").first().press("ArrowRight"), 13],
      [(page) => page.locator('[data-preset="family"]').click(), 0],
    ]) {
      await withApp(
        async (page, errors) => {
          await page.locator(".remember input").check();
          await openRows(page);
          await move(page);
          await page.waitForTimeout(300);
          await page.reload({ waitUntil: "networkidle" });
          assert.equal(await rowsShown(page), rows, "the stored basket came back wrong");
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        "/",
        PHONE
      );
    }
  }
);

test("a basket the reader described survives an edit somewhere else", { skip }, async () => {
  // The published basket seeds the sliders ONCE. Seeded on every pass of the
  // effect that clamps the mortgage term, it follows the term — so touching a
  // field on the other side of the card puts thirteen weights, the splits, the
  // preset and the %/€ mode back to the national average, with nothing on
  // screen saying why. Take the `basketSeeded` guard out of
  // `Calculator#syncWithData` and this goes red on the first assertion.
  await withApp(async (page, errors) => {
    const firstWeight = page.locator("#sliders .cat input[type=range]").first();
    await firstWeight.fill("40");
    await page.locator(".homeTog input").check();
    await page.locator("#inTerm").fill("22");
    await page.waitForTimeout(300);
    assert.equal(await firstWeight.inputValue(), "40", "editing the term re-seeded the basket");

    await page.locator("#inRate").fill("3,4");
    await page.waitForTimeout(300);
    assert.equal(await firstWeight.inputValue(), "40", "editing the rate re-seeded the basket");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("clearing the term to retype it moves nothing in the basket", { skip }, async () => {
  // The term clamp is written back into the box, and an emptied box clamped
  // to 0 put «0» under the cursor; the zero-year annuity it priced was
  // infinite, and carved out of take-home it took every € figure in the
  // basket to zero. Backspaces, because that is how a box gets emptied.
  await withApp(async (page, errors) => {
    await page.locator("#inSalary").fill("2000");
    await page.locator(".homeTog input").check();
    await page.waitForTimeout(300);
    const firstEur = () => page.locator("#sliders .cat").first().innerText();
    const before = await firstEur();
    const term = page.locator("#inTerm");
    await term.click();
    await page.keyboard.press("End");
    for (let i = 0; i < 3; i++) await page.keyboard.press("Backspace");
    await page.waitForTimeout(300);
    assert.equal(await term.inputValue(), "", "the emptied term box was refilled");
    assert.equal(await firstEur(), before, "emptying the term moved the basket's € column");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the loaded basket is marked, not crowned", { skip }, async () => {
  // A solid `--ink` fill is the strongest "this is the answer" signal the app
  // has, and the chip it sat on had only seeded thirteen sliders that outrank
  // it. The state still has to be legible — which basket is loaded is a real
  // question — so this asserts both directions: not the ink fill, and not
  // identical to an unpressed chip either.
  await withApp(async (page, errors) => {
    const style = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.background = "var(--ink)";
      document.body.append(probe);
      const ink = getComputedStyle(probe).backgroundColor;
      probe.remove();
      const on = document.querySelector('.presets .chip[aria-pressed="true"]');
      const off = document.querySelector('.presets .chip[aria-pressed="false"]');
      if (!on || !off) return null;
      const read = (el) => {
        const s = getComputedStyle(el);
        return {
          background: s.backgroundColor,
          color: s.color,
          border: parseFloat(s.borderTopWidth),
          borderColor: s.borderTopColor,
        };
      };
      return { ink, on: read(on), off: read(off) };
    });
    assert.ok(
      style,
      "the basket row reports no loaded basket, or no unloaded one to compare it to"
    );
    assert.notEqual(
      style.on.background,
      style.ink,
      "the loaded basket is filled with --ink again — a starting point painted as the verdict"
    );
    assert.ok(
      style.on.border > 0,
      "the loaded chip lost its border, so nothing marks it a control"
    );
    assert.notDeepEqual(
      [style.on.background, style.on.borderColor, style.on.color],
      [style.off.background, style.off.borderColor, style.off.color],
      "the loaded basket is drawn exactly like the ones that are not — nothing says which is on"
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test(
  "a basket row is a handle, and moving one unseats the ready-made basket",
  { skip },
  async () => {
    // The row competes with the app's own bar charts — `.rank .track` in the
    // results card is the same rail under the same name · code · rate · value
    // line — so the control has to be legible as one before it is touched: 24px
    // of hit area on a phone that has no hover, and a name a screen reader can
    // announce. Then the behaviour that settles which of the two outranks the
    // other: one arrow key on any row and no ready-made basket is loaded any
    // more, because the reader's own number has replaced it.
    await withApp(async (page, errors) => {
      const rows = await page.evaluate(() =>
        [...document.querySelectorAll("#sliders .cat > input[type=range]")].map((el) => ({
          height: el.getBoundingClientRect().height,
          name: el.getAttribute("aria-label") ?? "",
        }))
      );
      assert.ok(rows.length >= 13, `${rows.length} division sliders — the list is not being drawn`);
      for (const row of rows) {
        assert.ok(
          row.height >= 24,
          `a basket slider is ${row.height}px of hit area — under a thumb that is a chart, not a control`
        );
        assert.ok(row.name.trim(), "a basket slider has no accessible name");
      }

      const slider = page.locator("#sliders .cat > input[type=range]").first();
      const before = await slider.inputValue();
      await slider.focus();
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(200);
      assert.notEqual(
        await slider.inputValue(),
        before,
        "the slider does not move under the keyboard"
      );
      assert.equal(
        await page.locator('.presets .chip[aria-pressed="true"]').count(),
        0,
        "a ready-made basket is still marked as loaded after the reader moved a row of their own"
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    });
  }
);

test("the basket keeps its affordances for a reader who turned motion off", { skip }, async () => {
  // `tokens.css` drops every animation and transition under
  // `prefers-reduced-motion`, so anything that says "control" by moving says
  // nothing at all to that reader — and every other test in this file runs on
  // a page where motion is on, which is what makes the regression invisible.
  // What has to survive: the hit area, and the row-level focus mark a keyboard
  // reader tracks down thirteen near-identical lines.
  await withApp(
    async (page, errors) => {
      const slider = page.locator("#sliders .cat > input[type=range]").first();
      const box = await slider.boundingBox();
      assert.ok(box.height >= 24, `the slider is ${box.height}px tall with motion off`);

      await slider.focus();
      const row = await page.evaluate(() => {
        const focused = document.querySelector("#sliders .cat:focus-within");
        const plain = document.querySelector("#sliders .cat:not(:focus-within)");
        if (!focused || !plain) return null;
        const read = (el) => {
          const s = getComputedStyle(el);
          return { shadow: s.boxShadow, background: s.backgroundColor };
        };
        return { focused: read(focused), plain: read(plain) };
      });
      assert.ok(row, "focusing a slider marks no row at all");
      assert.notEqual(
        row.focused.shadow,
        "none",
        "the focused row carries no static mark — the affordance is motion, which this reader never sees"
      );
      assert.notEqual(
        row.focused.background,
        row.plain.background,
        "a focused basket row is drawn exactly like an untouched one"
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/",
    { reducedMotion: "reduce" }
  );
});

test(
  "the reader can say they do not spend everything, and the euro figures follow",
  { skip },
  async () => {
    // The assumption this control makes visible was being made silently of
    // every visitor: share mode divides a pot and cannot say how big it is, so
    // the app used the whole take-home. Only the euro mode could express
    // anything else, and `spendMode` starts at "pct".
    //
    // Driven in a browser rather than read out of the source because the chain
    // it has to survive is a chain of layers: the range input's value → a
    // handler → `$state` → `basketBudget` → `spendBase` → thirteen rendered €
    // figures and the row that names the remainder. `verify_view_spend.mjs`
    // proves the arithmetic and `verify_wiring.mjs` proves the arguments;
    // neither can see a control that renders but moves nothing.
    await withApp(async (page, errors) => {
      await page.locator("#inSalary").fill("1500");
      await page.waitForTimeout(400);

      const control = page.locator(".spendshare input[type=range]");
      assert.equal(await control.count(), 1, "there is no spend-share control in share mode");
      // The base is `spendable`, so with no rent entered it IS the net pay
      // and the label may say so plainly. The housing branch is asserted at the
      // end, after a rent has been typed.
      assert.match(await page.locator(".ss-lab").innerText(), /от парите, които взимам/);
      assert.equal(
        await control.inputValue(),
        "100",
        "the control does not start at 'I spend all of it' — any lower default shrinks " +
          "the reader's headline € figure without their having claimed anything (P7)"
      );
      assert.equal(
        await page.locator(".m-more .q-left").count(),
        0,
        "money is reported unplaced before the reader has said any of it is"
      );

      const euros = () =>
        page.evaluate(() =>
          [...document.querySelectorAll("#sliders .cat .pc small")].map((el) =>
            Number(el.textContent.replace(/[^\d]/g, ""))
          )
        );
      const before = await euros();
      assert.ok(
        before.filter((x) => x > 0).length >= 10,
        "the € column is not drawn, so nothing here would notice if it stopped following"
      );

      // 100 → 60 in five-point steps. Keyboard rather than a synthetic value,
      // because `oninput` is what carries the claim and setting `.value` in JS
      // does not fire it.
      await control.focus();
      for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowLeft");
      await page.waitForTimeout(300);
      assert.equal(await control.inputValue(), "60");

      const after = await euros();
      before.forEach((was, i) => {
        if (was < 20) return; // a row of a few euros rounds to the same integer
        assert.ok(
          after[i] < was,
          `row ${i} still reads €${after[i]} after the reader said they spend 60% of their pay`
        );
      });
      // The claim sets the size of the pot, not how it divides: π is normalised
      // by Σa and must not move (docs/math.md §"What `a_i` is a share of").
      const shares = await page.evaluate(() =>
        [...document.querySelectorAll("#sliders .cat .pc > span")].map((el) => el.textContent)
      );
      const total = Math.round(before.reduce((s, x) => s + x, 0));
      const totalAfter = Math.round(after.reduce((s, x) => s + x, 0));
      assert.ok(
        Math.abs(totalAfter / total - 0.6) < 0.02,
        `the € column totals €${totalAfter} against €${total} — a 60% claim did not reach it`
      );
      assert.ok(
        shares.some((s) => s.includes("%")),
        "the share column stopped rendering"
      );

      // …and the remainder now has a row to itself, which in share mode never
      // rendered at all before there was a way to state one.
      const leftover = page.locator(".m-more .q-left");
      assert.equal(await leftover.count(), 1, "the unplaced money is not reported anywhere");
      assert.match(await leftover.innerText(), /600/, "the unplaced card does not name the €600");

      // The rent changes what the claim is a claim ABOUT. €450 of rent puts the
      // base at €1,050, and a label still naming the net pay alone would say
      // the reader spends 60% of €1,500 over figures carved out of €1,050.
      await page.locator("#inRent").fill("450");
      await page.waitForTimeout(400);
      const labelled = await page.locator(".ss-lab").innerText();
      assert.match(
        labelled,
        /след\s*450\s*€\s*наем/,
        `the label reads "${labelled}" with €450 of rent entered — it names a base ` +
          "€450 larger than the one every figure under it is carved out of"
      );

      assert.deepEqual(errors, [], errors.join(" | "));
    });
  }
);

test("a home somebody is only pricing takes nothing out of their basket", { skip }, async () => {
  // The home card asks about a flat nobody has bought. Its payment carved out of
  // the basket moved every € figure and the headline over them, for a debt the
  // reader does not have.
  await withApp(async (page, errors) => {
    await page.locator("#inSalary").fill("2200");
    await page.locator("#inRent").fill("650");
    await page.waitForTimeout(300);
    const read = () => page.locator(".r-eur, .m-inputs p.carved, #sliders .cat").allInnerTexts();
    const before = await read();
    await page.locator(".homeTog input").check();
    await page.waitForTimeout(400);
    assert.deepEqual(await read(), before);
    assert.match(await page.locator(".m-inputs p.carved").innerText(), /след наема от\s*650\s*€/);
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the euro mode's measured remainder is the only one on screen there", { skip }, async () => {
  // Two live controls both meaning "I don't spend everything" can disagree in
  // front of the reader: the euro tally MEASURES the remainder off thirteen
  // typed amounts, the share control STATES it. The euro mode's tally is
  // authoritative there, so the control is not drawn — and flipping back must
  // return it rather than stranding the reader in the mode that has it.
  await withApp(async (page, errors) => {
    await page.locator("#inSalary").fill("1500");
    await page.waitForTimeout(300);
    assert.equal(await page.locator(".spendshare").count(), 1);

    // Scoped to the basket's own card: `.seg .segbtn` also matches the pay
    // card's net/gross toggle, and clicking that one changes the salary basis
    // while every assertion below still passes.
    const [pct, eur] = [0, 1].map((i) => page.locator(".m-inputs .seg .segbtn").nth(i));
    await eur.click();
    await page.waitForTimeout(300);
    assert.equal(
      await page.locator(".spendshare").count(),
      0,
      "the stated share is still on screen in euro mode, beside the measured one"
    );
    assert.ok(await page.locator(".budgetbar").count(), "the euro tally is not drawn");
    // Nothing was typed, so the thirteen are the whole of the pay.
    assert.match(
      (await page.locator(".tally").innerText()).replace(/\s+/g, " "),
      /^разпределени са всичките [\d ]+ € на месец$/
    );

    await pct.click();
    await page.waitForTimeout(300);
    assert.equal(await page.locator(".spendshare").count(), 1, "the control did not come back");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("a typed euro basket survives a trip through the % mode", { skip }, async () => {
  // The conversion rounds through whole percents, so the way back is not the
  // way out: €95 returned as €88 and €25 as €29 — every one of the thirteen
  // amounts moved, worst at the small end, where a reader who says «€25 за
  // спорт» is most certain of the figure. π held throughout (both modes
  // normalise by Σ), which is exactly why nothing else on the page could
  // report it.
  await withApp(async (page, errors) => {
    await page.locator("#inSalary").fill("2150");
    await page.waitForTimeout(300);
    const [pct, eur] = [0, 1].map((i) => page.locator(".m-inputs .seg .segbtn").nth(i));
    await eur.click();
    await page.waitForTimeout(300);

    const boxes = page.locator("#sliders .eurin input");
    const mine = [420, 95, 60, 310, 45, 40, 150, 35, 70, 25, 130, 30, 55];
    const n = await boxes.count();
    for (let i = 0; i < n; i += 1) await boxes.nth(i).fill(String(mine[i] ?? 0));
    await page.waitForTimeout(300);
    const typed = await boxes.evaluateAll((els) => els.map((e) => e.value));

    await pct.click();
    await page.waitForTimeout(300);
    await eur.click();
    await page.waitForTimeout(300);

    const back = await page
      .locator("#sliders .eurin input")
      .evaluateAll((els) => els.map((e) => e.value));
    assert.deepEqual(back, typed, "the reader's own euro amounts came back changed");

    // An edit in the other mode is the reader's newer answer, so it wins over
    // what they typed here — the stash is a copy of an abandoned basket, not a
    // second source of truth the flip keeps reinstating.
    await pct.click();
    await page.waitForTimeout(300);
    const rail = page.locator("#sliders input[type=range]").first();
    await rail.fill("40");
    await page.waitForTimeout(300);
    await eur.click();
    await page.waitForTimeout(300);
    const edited = await page
      .locator("#sliders .eurin input")
      .evaluateAll((els) => els.map((e) => Number(e.value)));
    assert.ok(
      edited[0] > Number(typed[0]),
      `the % edit was discarded on the way back: CP01 is €${edited[0]}, was €${typed[0]}`
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the basket fits a 360px column, chips and all", { skip }, async () => {
  // 360px is the phone the reader in the report was holding. The chip row
  // wraps to four lines there, and a chip that overhangs the column is the
  // one control nobody scrolls sideways to find.
  await withApp(async (page, errors) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await openRows(page);
    const geom = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      widest: Math.max(
        ...[...document.querySelectorAll(".presets .chip, #sliders .cat, .spendshare")].map(
          (el) => el.getBoundingClientRect().right
        )
      ),
    }));
    assert.ok(
      geom.scrollWidth <= geom.clientWidth,
      `the page is ${geom.scrollWidth}px wide in a ${geom.clientWidth}px viewport`
    );
    assert.ok(geom.widest <= 360, `the basket's widest element reaches ${geom.widest}px`);
    assert.deepEqual(errors, [], errors.join(" | "));
  });

  // At 200% text a name beside the figures had 50px and broke inside its
  // words, «лека / рств / а», in the basket and in the answer's two lists. The
  // figures take a line of their own instead,
  // and stay a column the thirteen rows are read down, against the link
  // column at the row's edge; at the size the page is set in they stay beside
  // the name, where the row is one line shorter.
  for (const lang of ["bg", "en"]) {
    await withApp(
      async (page, errors) => {
        await openRows(page);
        const below = await page.evaluate(() =>
          [...document.querySelectorAll("#sliders .cat .top")]
            .filter((row) => {
              const nm = row.querySelector(".nm").getBoundingClientRect();
              return row.querySelector(".pc").getBoundingClientRect().top >= nm.bottom;
            })
            .map((row) => row.closest(".cat").id)
        );
        assert.deepEqual(below, [], `${lang}: at 360px the figures drop under ${below[0]}`);
        await page.addStyleTag({ content: "html { font-size: 200% }" });
        await page.waitForTimeout(200);
        const { split, edges } = await page.evaluate((l) => {
          const split = [];
          const names = ["#sliders .cat .top .nm", ".vbars .lab", ".rankhead .rk-to", ".rk-name"];
          for (const name of document.querySelectorAll(names.map((n) => `${n} > .l-${l}`))) {
            const text = name.firstChild;
            // A hyphen is a place to break: «non-/alcoholic».
            for (const word of text.textContent.matchAll(/[^\s-]+-?/g)) {
              const range = document.createRange();
              range.setStart(text, word.index);
              range.setEnd(text, word.index + word[0].length);
              if (range.getClientRects().length > 1) split.push(word[0]);
            }
          }
          const right = (el) => Math.round(el.getBoundingClientRect().right);
          const rows = [...document.querySelectorAll("#sliders .cat .top")];
          const edges = rows.map((row) => {
            const arrow = row.querySelector(".vlink");
            return [
              Math.round(arrow.getBoundingClientRect().left) - right(row.querySelector(".pc")),
              right(row) - right(arrow),
            ].join("/");
          });
          return { split, edges: [...new Set(edges)] };
        }, lang);
        assert.deepEqual(split, [], `${lang}: at 200% text a name breaks inside «${split[0]}»`);
        assert.deepEqual(
          edges,
          ["0/0"],
          `${lang}: the figures end short of the link, and the link short of the row (${edges.join(", ")})`
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      lang === "en" ? "/en/" : "/",
      { viewport: { width: 360, height: 740 } }
    );
  }
});

test("a Bulgarian reader's basket table is in Bulgarian only", { skip }, async () => {
  // A Bulgarian reader's thirteen rows carry no English. The pull the other
  // way is real — `eurostat_label` is Eurostat's own wording for the code, and
  // printing it under the name is the obvious way to make the bucket
  // checkable. It costs «Housing, water, electricity, gas and other fuels»
  // under «Ток, вода, парно, наеми»: four lines of a language the reader did
  // not ask for, thirteen times over, in the column a phone has least room for.
  //
  // So the label travels on the verify link instead, which is the row that
  // goes to Eurostat and where `BasketEditor` already carries it. The claim
  // stays checkable and the table stays in one language.
  await withApp(
    async (page, errors) => {
      await page.locator("details.how:not(.explain) summary").first().click();
      await page.waitForTimeout(250);

      const rows = await page.evaluate(() =>
        [...document.querySelectorAll("details.how:not(.explain) tbody tr")].map((tr) => ({
          name: tr.querySelector("td")?.innerText.trim() ?? "",
          title: tr.querySelector("td a")?.getAttribute("title") ?? "",
        }))
      );
      assert.ok(rows.length >= 13, `the drawer drew ${rows.length} basket rows`);
      for (const row of rows) {
        // A Latin letter in the visible name is the label coming back. The
        // language toggle hides the `.l-en` span, so `innerText` is what a
        // Bulgarian reader actually sees.
        assert.ok(
          !/[A-Za-z]/.test(row.name),
          `the basket row «${row.name}» shows Latin script to a Bulgarian reader`
        );
        assert.match(
          row.title,
          /[A-Za-z]/,
          "the verify link stopped carrying Eurostat's own wording for the code, " +
            "so nothing on the row says what the bucket officially is"
        );
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/",
    { viewport: { width: 1280, height: 1200 } }
  );
});

test("every basket rail announces its value with its unit", { skip }, async () => {
  // A range input hands a screen reader its raw `value` and nothing else. The
  // unit lives in the column beside the rail, so a division at 22 per cent and
  // a group at 22 euros are announced identically — and the %/€ toggle, whose
  // entire job is to switch that unit, switches something the reader was never
  // told. `aria-valuetext` is the only place a slider can say it.
  //
  // ONE rule over the whole collection rather than an assertion per rail: a
  // check that cannot go red while this one stays green is a second thing to
  // update, not a second guard. The three shapes have to be ON the page for the
  // rule to mean anything, which is what the counts below are for — the group
  // rails need an opened division to exist at all, and a collection rule that
  // quietly ran over thirteen rows would read as having covered all of them.
  //
  // Both languages, because the announcement is a rendered string like any
  // other: an empty attribute is the missing-translation failure and Cyrillic
  // on the English page (or Latin on the Bulgarian one) is the wrong-language
  // failure, and no other suite here can see either.
  for (const [path, cyrillic] of [
    ["/", true],
    ["/en/", false],
  ]) {
    await withApp(async (page, errors) => {
      await page.locator("#sliders .cat .disc").first().click();
      await page.waitForTimeout(300);

      const rails = await page.evaluate(() => {
        const read = (selector) =>
          [...document.querySelectorAll(selector)].map((el) => ({
            name: el.getAttribute("aria-label") ?? "",
            said: el.getAttribute("aria-valuetext") ?? "",
          }));
        return {
          spend: read(".spendshare input[type=range]"),
          divisions: read("#sliders .cat > input[type=range]"),
          groups: read("#sliders .subs input[type=range]"),
        };
      });
      assert.equal(rails.spend.length, 1, `${path}: no spend-share rail to announce`);
      assert.ok(
        rails.divisions.length >= 13,
        `${path}: ${rails.divisions.length} division rails — the published list is not drawn`
      );
      assert.ok(
        rails.groups.length >= 2,
        `${path}: ${rails.groups.length} group rails — the drill-down did not open, so this ` +
          "rule ran over two of the three shapes"
      );

      for (const rail of [...rails.spend, ...rails.divisions, ...rails.groups]) {
        assert.ok(
          rail.said.trim(),
          `${path}: the rail «${rail.name}» announces its raw number and nothing else`
        );
        assert.match(
          rail.said,
          /\d/,
          `${path}: «${rail.name}» announces "${rail.said}" — a unit with no value in it`
        );
        assert.match(
          rail.said,
          /[%€]/,
          `${path}: «${rail.name}» announces "${rail.said}" — a bare number, which is what a ` +
            "reader who cannot see the column beside it already had"
        );
        assert.equal(
          /[а-яА-Я]/.test(rail.said),
          cyrillic,
          `${path}: «${rail.name}» announces "${rail.said}" in the wrong language`
        );
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    }, path);
  }
});

test(
  "every basket rail fills up to its own thumb, and moves in small steps",
  { skip },
  async () => {
    // The fill is a custom property and the thumb is the browser's, so the two
    // agree only while they are handed the same figure. A group's rail stepped in
    // halves of its division's own units: «Заведения 61%» and «Хотели 39%» drew
    // their thumbs on one spot under fills of two lengths, and a division
    // weighing 1 gave each of its groups the positions 0, a half and all of it.
    //
    // Every rail on the page with every division opened, in both modes, because
    // the euro mode puts the same rails on a scale a hundred times larger. Two
    // points of the rail is what the thumb's own width hides: a division is
    // seeded with the exact published weight and steps in whole percents, so
    // its fill may end up to 1.1 points from the thumb, under it.
    await withApp(async (page, errors) => {
      for (const mode of ["%", "€"]) {
        if (mode === "€") await page.locator(".m-inputs .seg .segbtn").nth(1).click();
        const shut = page.locator("#sliders .cat .disc:not([aria-expanded=true])");
        while (await shut.count()) await shut.first().click();
        await page.waitForTimeout(300);

        const rails = await page.evaluate(() =>
          [...document.querySelectorAll(".m-inputs input[type=range]")].map((el) => ({
            name: el.getAttribute("aria-label") ?? "",
            thumb: (100 * (el.valueAsNumber - el.min)) / (el.max - el.min),
            fill: parseFloat(el.style.getPropertyValue("--f")),
            steps: (el.max - el.min) / Number(el.step),
          }))
        );
        assert.ok(
          rails.length >= 30,
          `${mode}: ${rails.length} rails — the drill-down did not open, so the group rails ` +
            "were not measured"
        );
        for (const rail of rails) {
          assert.ok(
            Math.abs(rail.thumb - rail.fill) <= 2,
            `${mode}: «${rail.name}» draws its thumb at ${rail.thumb.toFixed(1)}% of the rail ` +
              `and its fill to ${rail.fill.toFixed(1)}%`
          );
          assert.ok(
            rail.steps >= 20,
            `${mode}: «${rail.name}» has ${Math.round(rail.steps) + 1} positions end to end`
          );
        }
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    });
  }
);

test(
  "a rail's announcement follows its value, and its unit follows the mode",
  { skip },
  async () => {
    // The two things the rule over the collection cannot see. A constant string
    // satisfies every assertion up there and tells the reader the same thing at
    // both ends of the rail — so the announcement is moved, by the keyboard,
    // which is how the reader it is written for moves it.
    //
    // And the mode: in € mode the division control is a number field, not a
    // range, so the unit moves into its NAME. That asymmetry is deliberate — an
    // `aria-valuetext` on a field replaces the value a screen reader echoes back,
    // so a reader halfway through typing 180 hears a sentence about the number
    // they are replacing.
    await withApp(async (page, errors) => {
      const rail = page.locator("#sliders .cat > input[type=range]").first();
      const said = () => rail.getAttribute("aria-valuetext");

      const before = await said();
      assert.match(before, /%/, `a division rail in share mode announces "${before}"`);

      await rail.focus();
      for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(250);
      assert.notEqual(
        await said(),
        before,
        `the rail still announces "${before}" ten steps along — the announcement is a constant`
      );

      // Scoped to the basket's own card: `.seg .segbtn` also matches the pay
      // card's net/gross toggle, which changes the salary basis and leaves every
      // assertion below passing.
      await page.locator(".m-inputs .seg .segbtn").nth(1).click();
      await page.waitForTimeout(300);
      assert.equal(
        await page.locator("#sliders .cat > input[type=range]").count(),
        0,
        "the division rails are still ranges in € mode"
      );
      const field = page.locator("#sliders .cat .eurin input").first();
      assert.match(
        await field.getAttribute("aria-label"),
        /евро на месец/,
        "the € field's name stopped carrying the unit, and its value is now a bare number"
      );
      assert.equal(
        await field.getAttribute("aria-valuetext"),
        null,
        "the € field states a valuetext, which replaces the digits the reader is typing"
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    });
  }
);

test("a reader moving a basket row sees the number it moves", { skip }, async () => {
  // On one column the sliders are screens under the answer, so a reader
  // dragging one watched nothing move and could not tell the page was
  // listening: a strip follows them. Beside the answer card it is drawn only
  // once the card's own figure has left the window. Whatever the strip
  // states has to be the card's own three figures, since a second rendering
  // that drifted would be worse than the empty screen.
  const shown = (page, sel) =>
    page.evaluate((s) => {
      const el = [...document.querySelectorAll(s)].find((e) =>
        e.checkVisibility({ visibilityProperty: true })
      );
      return el ? el.textContent.replace(/\s+/g, "") : null;
    }, sel);
  const boxes = (page) =>
    page.evaluate(() => {
      const box = (el) => {
        const r = el.getBoundingClientRect();
        return { top: Math.round(r.top), bottom: Math.round(r.bottom) };
      };
      return {
        strip: box(document.querySelector(".readout")),
        // The masthead and the row of answers under it, whichever ends lower.
        bar: [...document.querySelectorAll("header.site, nav.sub")]
          .map(box)
          .reduce((a, b) => (b.bottom > a.bottom ? b : a)),
        focus: box(document.activeElement),
        answer: box(document.querySelector(".r-eur")),
        rate: box(document.querySelector(".r-big")),
        live: Boolean(document.querySelector(".readout").closest("[aria-live]")),
        pinned: document.documentElement.hasAttribute("data-pinned"),
      };
    });
  // Backwards, because that is the direction that parks a control at the top
  // edge of the window, which is where the strip is.
  const tabBackUnder = async (page, top) => {
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Shift+Tab");
      await page.waitForTimeout(120);
      const at = await boxes(page);
      assert.equal(at.strip.top, top, "tabbing back up the basket unpinned the strip");
      assert.ok(
        at.focus.top >= at.strip.bottom,
        `a control focused at y=${at.focus.top} is under the strip (${at.strip.bottom}px)`
      );
    }
  };
  const intoBasket = async (page, x, y) => {
    await page.locator("#sliders input[type=range]").nth(6).focus();
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 320);
    await page.mouse.wheel(0, -150);
    await page.waitForTimeout(350);
  };
  // The browser's own text size, which is the root's.
  const textAt200 = (page) => page.addStyleTag({ content: "html { font-size: 200% }" });

  await withApp(
    async (page, errors) => {
      await openRows(page);
      const slider = page.locator("#sliders .cat > input[type=range]").nth(furthestRow());
      await slider.focus();
      await page.waitForTimeout(300);
      const before = await shown(page, ".readout .mine");
      assert.equal(before, await shown(page, ".r-big"), "the strip opens on a different figure");
      assert.equal(
        await shown(page, ".readout .average"),
        null,
        "two figures before any row moved"
      );

      for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(300);
      const mine = await shown(page, ".readout .mine");
      assert.notEqual(mine, before, "six steps of a row moved nothing on screen");
      assert.equal(mine, await shown(page, ".r-big"), "the strip and the card disagree");
      assert.equal(
        await shown(page, ".readout .eur"),
        await shown(page, ".r-eur"),
        "the strip's euro is not the answer's"
      );
      assert.equal(
        await shown(page, ".readout .average"),
        await shown(page, ".vbars > div:last-child .num"),
        "the strip's average is not the average bar's"
      );

      // Stuck to the top, over the rows and never over the one in hand, with
      // the masthead staying away even on the upward scroll that returns it.
      await intoBasket(page, 180, 500);
      const stuck = await boxes(page);
      assert.equal(stuck.strip.top, 0, "the strip is not pinned while the basket is on screen");
      assert.ok(stuck.bar.bottom <= 0, "the masthead came back on top of the strip");
      assert.ok(stuck.strip.bottom <= 740 / 5, `the strip is ${stuck.strip.bottom}px of 740`);
      await tabBackUnder(page, 0);
      // The card's own region announces the change; a second would read
      // every drag twice.
      assert.equal(stuck.live, false, "the strip is inside a live region");
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/",
    { viewport: { width: 360, height: 740 } }
  );

  // At 200% text the three rows are over a fifth of the window, and the same
  // figures on one line are not: the strip stays where a thumb needs it.
  for (const lang of ["bg", "en"]) {
    await withApp(
      async (page, errors) => {
        await textAt200(page);
        await openRows(page);
        const slider = page.locator("#sliders input[type=range]").first();
        await slider.focus();
        for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
        await intoBasket(page, 180, 500);
        const big = await boxes(page);
        assert.equal(big.strip.top, 0, `${lang}: the strip is not pinned at 200% text`);
        assert.ok(
          big.strip.bottom <= 740 / 5,
          `${lang}: the strip is ${big.strip.bottom}px of 740`
        );
        assert.equal(await shown(page, ".readout .mine"), null, `${lang}: the strip is in full`);
        const line = await shown(page, `.readout .line .l-${lang}`);
        assert.ok(
          line?.includes(await shown(page, ".r-big")) &&
            line.includes(await shown(page, ".vbars > div:last-child .num")),
          `${lang}: the strip's line «${line}» does not carry both of the card's rates`
        );
        // The window is what makes «62,4%» since 2015 more than a year's rise.
        assert.ok(
          line.startsWith(`${COPY.anchorY1[lang]}:`.replace(/\s+/g, "")),
          `${lang}: the strip's line «${line}» does not name the 12-month window`
        );
        await tabBackUnder(page, 0);

        // A window even the line is over a fifth of: the strip stays where the
        // basket starts and scrolls away, and stops holding the masthead off.
        await page.setViewportSize({ width: 360, height: 300 });
        await page.mouse.wheel(0, 240);
        await page.waitForTimeout(350);
        const short = await boxes(page);
        assert.ok(short.strip.bottom <= 0, `${lang}: the strip is pinned over a 300px window`);
        assert.equal(short.pinned, false, "a strip that is not pinned holds the masthead away");
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      lang === "en" ? "/en/" : "/",
      { viewport: { width: 360, height: 740 } }
    );
  }

  // Beside the answer card there is no strip while the card's euro is in the
  // window, and there is one once that has left: with the basket under the
  // masthead one of the two is there, and never both. It hangs over the rows, so its coming
  // may move none of them, and it is gone before it would hang past the card.
  for (const viewport of [
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
  ]) {
    await withApp(
      async (page, errors) => {
        const at = `${viewport.width}px`;
        await page.locator("#sliders input[type=range]").first().focus();
        for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
        const seen = new Set();
        const height = await page.evaluate(() => document.documentElement.scrollHeight);
        const [start, end] = await page.evaluate(() => {
          const { top, bottom } = document.querySelector(".pinzone").getBoundingClientRect();
          return [top + scrollY, bottom + scrollY];
        });
        for (let y = 0; y < end; y += 60) {
          await page.evaluate((y) => scrollTo(0, y), y);
          await page.waitForTimeout(60);
          const { answer, strip, bar } = await boxes(page);
          const drawn = (await shown(page, ".readout .eur")) !== null;
          const card = answer.top >= bar.bottom;
          const left = Math.ceil(end - y);
          seen.add(drawn ? "strip" : "card");
          assert.ok(!(drawn && card), `${at}: scrolled ${y}px, the answer is in two places`);
          if (start - y < bar.bottom && left > bar.bottom + 150) {
            assert.ok(drawn || answer.bottom > bar.bottom, `${at}: scrolled ${y}px, no answer`);
          }
          if (drawn) {
            assert.equal(strip.top, bar.bottom, `${at}: the strip is off the masthead`);
            assert.ok(strip.bottom <= left, `${at}: the strip hangs ${strip.bottom - left}px past`);
            assert.equal(await shown(page, ".readout .eur"), await shown(page, ".r-eur"));
          }
        }
        assert.deepEqual([...seen], ["card", "strip"], `${at}: the answer was never handed over`);
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollHeight),
          height,
          `${at}: the strip's coming moved the page`
        );
        // Tabbing back up parks a control at the top edge, under what is stuck.
        await page.locator(".spendshare input").focus();
        for (let i = 0; i < 6; i++) {
          await page.keyboard.press("Shift+Tab");
          await page.waitForTimeout(120);
          const { focus, bar, strip } = await boxes(page);
          const under = (await shown(page, ".readout")) === null ? bar.bottom : strip.bottom;
          assert.ok(focus.top >= under, `${at}: a focused control is under what is stuck`);
        }
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/",
      { viewport }
    );
  }
});

test("a rail is long enough to drag where the browser's text is enlarged", { skip }, async () => {
  // The browser's own text size, which `font-size: 200%` on the page does not
  // reach: a rule in `rem` and a breakpoint in `px` then disagree, and the
  // rails were 4px long at one step up and nothing at two.
  for (const width of [1024, 1280, 1440]) {
    for (const standard of [16, 20, 24, 32]) {
      await withApp(
        async (page) => {
          const browser = await page.context().newCDPSession(page);
          await browser.send("Page.setFontSizes", { fontSizes: { standard } });
          await page.waitForTimeout(200);
          const rails = await page.evaluate(() =>
            [...document.querySelectorAll("#sliders .cat > input[type=range]")].map((rail) =>
              Math.round(rail.getBoundingClientRect().width)
            )
          );
          assert.equal(rails.length, 13, "the rows are not drawn as rails");
          assert.ok(
            Math.min(...rails) >= 80,
            `at ${width}px and ${standard}px text a rail is ${Math.min(...rails)}px long`
          );
        },
        "/",
        { viewport: { width, height: 900 } }
      );
    }
  }
});

test.after(shutdown);
