/**
 * Payroll, and the household with more than one income.
 *
 * Two incomes are two contracts, each with its own ceiling and its own
 * ladder position — modelling them as one salary is a wrong number that every
 * arithmetic suite would still call right, because the arithmetic is right and
 * the input is not. These drive the interface that produces that input, and
 * hold the rule that adding an income changes nothing until it is answered.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { payrollToday, published } from "./published-payload.mjs";
import { dateLong, parseDecimal } from "../src/lib/format.js";
import { COPY, t } from "./render-dist.mjs";
import {
  bgPayrollBreakdown,
  bgPayslipFromNet,
  buildLadder,
  payrollParams,
} from "../src/lib/mirror.js";
import { nationalQuarter } from "../src/lib/view/country.js";
import { earnerRanks } from "../src/lib/view/payroll.js";

test("the placeholder's payslip and comparator wait for a salary", { skip }, async () => {
  // The gross, the deductions and the Sofia comparison are facts about
  // whoever earns the €900 placeholder until the reader replaces it — the same
  // reasoning that keeps the ladder row silent. Withholding them also keeps
  // the first paint short enough that the headline figure stays on the first
  // screen of a phone with the pay field above it.
  await withApp(async (page, errors) => {
    const pay = page.locator(".m-pay");
    const idle = await pay.innerText();
    // Matched on the payslip's own sentences, not on the word «бруто» alone:
    // the net/gross toggle is a CONTROL labelled with it, and it is drawn
    // whether or not anybody has typed. What must wait is the figures.
    assert.doesNotMatch(
      idle,
      /по договор|на ръка|осигуровки и|под средната|над средната/i,
      `the pay card describes a placeholder's payslip: ${idle.replace(/\s+/g, " ")}`
    );
    assert.equal(
      await pay.locator("details.payslip").count(),
      0,
      "a payslip was itemised for whoever earns the placeholder"
    );

    // The hint under the field describes the €900, so it belongs to the same
    // state as the figures above: present while the placeholder is what is in
    // the box, gone the moment it is not. Left standing it tells a reader that
    // the pay they just typed «е просто начална стойност».
    assert.match(
      idle,
      /просто начална стойност/i,
      `the placeholder is in the box with nothing saying so: ${idle.replace(/\s+/g, " ")}`
    );

    await page.locator("#inSalary").fill("2400");
    await page.waitForTimeout(400);
    const answered = await pay.innerText();
    assert.match(
      answered,
      /по договор/i,
      "the payslip summary never appeared after a salary was typed"
    );
    assert.doesNotMatch(
      answered,
      /просто начална стойност/i,
      `the reader's own pay is still called a starting value: ${answered.replace(/\s+/g, " ")}`
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("typing into the untouched pay field replaces the placeholder", { skip }, async () => {
  // The €900 is real text in the box, so a reader who taps it and types their
  // pay got «1850900» — or «9001850», by where the tap put the caret — and
  // every figure on the page was then priced off that. A click and keystrokes
  // rather than `fill()`, which replaces the value and cannot see this.
  await withApp(async (page, errors) => {
    const field = page.locator("#inSalary");
    await field.click();
    await page.keyboard.type("1850");
    assert.equal(await field.inputValue(), "1850", "the placeholder was typed into, not over");

    // Once the figure is the reader's own, entering the box must leave it
    // alone: a field that selects itself on every focus turns fixing one digit
    // into retyping the number.
    await page.locator("#inRent").click();
    await field.click();
    await page.keyboard.type("5");
    const edited = await field.inputValue();
    assert.equal(edited.length, 5, `a second visit to the field replaced «1850» with «${edited}»`);
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("neither pay comparison is painted as a verdict", { skip }, async () => {
  // `--real` and `--erode` mean the reader's figure beat or lost to the
  // country's, and they are right where a quantity HAS a good end — a rent
  // burden, a basket rising faster than the average one. A distance from a
  // mean does not have one. Both Sofia's mean and the country's sit above
  // their medians, so «41% над средната» painted green tells a reader they are
  // doing well by a measure that is not the middle, which is what the card's
  // own flattery caveat denies and what `mirror.js#meanRungPosition` exists to
  // correct. P6: we describe, we do not advise.
  //
  // Both directions, because the failure that matters is half a fix — a
  // neutral «над» beside a red «под» still reads the gap as a verdict, and it
  // is the reading a reader below the average is likeliest to take personally.
  await withApp(async (page, errors) => {
    // The wage comparison is one of the two lines this counts, and it does not
    // exist until a reader says which област they are in — there is no default
    // (P7). Picking is part of the scenario, not setup around it.
    await page.selectOption("#region-select", "sofiya");

    const verdicts = await page.evaluate(() => {
      const resolve = (token) => {
        const probe = document.createElement("div");
        probe.style.color = `var(${token})`;
        document.body.append(probe);
        const value = getComputedStyle(probe).color;
        probe.remove();
        return value;
      };
      return ["--real", "--real-ink", "--erode", "--erode-ink"].map(resolve);
    });

    // €2,100 is above the Sofia average and below section J's, so one pass
    // already covers both directions; €900 puts both below, which is where the
    // red used to land hardest.
    const seen = new Set();
    for (const pay of ["2100", "900"]) {
      await page.locator("#inSalary").fill(pay);
      await page.waitForTimeout(300);
      await page.locator("#sector-pick").selectOption("Information and communication");
      await page.waitForTimeout(300);

      const lines = await page
        .locator(".m-pay .gap")
        .evaluateAll((els) =>
          els.map((el) => ({ text: el.innerText, color: getComputedStyle(el).color }))
        );
      assert.equal(lines.length, 2, `€${pay} rendered ${lines.length} comparison lines, not 2`);
      for (const line of lines) {
        assert.ok(
          !verdicts.includes(line.color),
          `«${line.text.slice(0, 48)}» is painted ${line.color}, which is a verdict ` +
            "colour — a distance from an average has no good end"
        );
        // The sign is still on the page. Dropping the colour is only honest
        // while the direction is a word, and a line that lost both says
        // nothing.
        // Whitespace, never `\b`: a JS word boundary is defined on
        // [A-Za-z0-9_], so it never fires beside Cyrillic and `\bнад\b`
        // matches nothing at all — an assertion that passes whatever the page
        // says.
        const word = line.text.match(/(?:^|\s)(над|под)(?:\s|$)/);
        assert.ok(word, `«${line.text.slice(0, 48)}» states no direction at €${pay}`);
        seen.add(word[1]);
      }
    }
    assert.deepEqual(
      [...seen].sort(),
      ["над", "под"],
      "only one direction was exercised, so a half-neutralised pair would pass"
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the card's own answer outranks the sentences around it", { skip }, async () => {
  // «2150 € нето · 2706 € бруто» is what this card was asked for — a gross
  // recovered through the reader's own insurance ceiling — and it sat at
  // `--muted` 13px under four hints in the same grey, so a reader scanning for
  // their number met five interchangeable lines and could not tell which one
  // the card produced rather than asked for. Same lever `.gap` pulls, and the
  // same restraint after it: prominence, never a hue.
  await withApp(async (page, errors) => {
    await page.locator("#inSalary").fill("2150");
    await page.waitForTimeout(400);

    const seen = await page.evaluate(() => {
      const px = (el) => parseFloat(getComputedStyle(el).fontSize);
      const probe = (token) => {
        const el = document.createElement("div");
        el.style.color = `var(${token})`;
        document.body.append(el);
        const value = getComputedStyle(el).color;
        el.remove();
        return value;
      };
      const pair = document.querySelector(".m-pay .pair");
      const hints = [...document.querySelectorAll(".m-pay .field > .hint")];
      return {
        pairSize: px(pair),
        pairColor: getComputedStyle(pair).color,
        pairWeight: Number(getComputedStyle(pair).fontWeight),
        hintSize: Math.max(...hints.map(px)),
        ink: probe("--ink"),
        verdicts: ["--real", "--real-ink", "--erode", "--erode-ink"].map(probe),
      };
    });

    assert.ok(
      seen.pairSize > seen.hintSize,
      `the net/gross pair is set at ${seen.pairSize}px, the hints around it at ${seen.hintSize}px`
    );
    assert.equal(seen.pairColor, seen.ink, "the answer is painted at a hint's colour");
    assert.ok(seen.pairWeight >= 600, `the answer carries weight ${seen.pairWeight}`);
    assert.ok(
      !seen.verdicts.includes(seen.pairColor),
      `the answer is painted ${seen.pairColor}, which is a verdict colour — a gross is not one`
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("adding an income changes nothing until it is answered", { skip }, async () => {
  // A second field seeded with the €900 placeholder would add €900 to the rent
  // burden, the mortgage cap and the basket the moment it appeared — a figure
  // the reader never typed, moving every number on the page in the flattering
  // direction. So the row arrives empty and contributes nothing.
  await withApp(async (page, errors) => {
    await page.locator("#inSalary").fill("2400");
    await page.waitForTimeout(400);
    // The gross out of the summary line, whichever of the two wordings is on
    // screen. The SENTENCE is expected to change — with two incomes it has to
    // say which one it is about — and the FIGURE is expected not to.
    const grossNow = async () =>
      /бруто\)[^\d]*([\d\s\u00a0\u202f]+)/.exec(await page.locator(".m-pay").innerText())?.[1];

    const before = await page.locator(".r-big").innerText();
    const grossBefore = await grossNow();
    assert.ok(grossBefore, "no gross was rendered for a typed salary");

    await page.getByRole("button", { name: /добави още един доход/i }).click();
    await page.waitForTimeout(400);

    assert.equal(await page.locator("#inEarner1").count(), 1, "no second field appeared");
    assert.equal(
      await page.locator(".r-big").innerText(),
      before,
      "an empty second income moved the reader's inflation figure"
    );
    assert.equal(
      await grossNow(),
      grossBefore,
      "an empty second income moved the household's gross"
    );
    assert.equal(
      await page.locator(".m-pay details.payslip").count(),
      1,
      "an empty second income drew a payslip for a person nobody described"
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("two incomes are taxed as two contracts, not as one salary", { skip }, async () => {
  // THE DEFECT THIS FEATURE EXISTS TO FIX, checked on the rendered page rather
  // than on a function. Two people taking home €2,000 each are both under the
  // insurance ceiling, so their contracts come to ≈€5,078 gross. Adding the
  // nets first and inverting once applies one ceiling to two people and prints
  // ≈€4,761 — €317 a month adrift, inside every plausible band, and wrong in a
  // way no other test on this page can see.
  await withApp(async (page, errors) => {
    await page.locator("#inSalary").fill("2000");
    await page.getByRole("button", { name: /добави още един доход/i }).click();
    await page.locator("#inEarner1").fill("2000");
    await page.waitForTimeout(400);

    const pay = await page.locator(".m-pay").innerText();
    const gross = Number(
      (/по договорите \(бруто\) заедно ≈ ([\d\s ]+)/.exec(pay)?.[1] ?? "0").replace(/\D/g, "")
    );
    assert.ok(
      gross >= 5000,
      `the household's gross rendered as ${gross}, which is the single-salary ` +
        "inversion rather than the sum of two contracts"
    );
    // One payslip per person, because a payslip is a document one person gets.
    assert.equal(await page.locator(".m-pay details.payslip").count(), 2, "not one payslip each");
    assert.match(pay, /общо в домакинството/i, "the household total is not stated");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the ladder ranks each earner, and marks each of them", { skip }, async () => {
  // The rungs are individual full-time earnings. Ranking a household total on
  // them reports two people on €900 each as out-earning far more of the
  // country than either of them does — a position nobody in that household
  // holds.
  //
  // **Asserted as the identity rather than against a threshold.** A bound like
  // "under the 50th" is calibrated to whatever the ladder's anchor happens to
  // be, so it goes red on a re-anchor that broke nothing and green on a
  // household total whenever the anchor moves far enough. The two ranks below
  // are composed from the shipped payloads through the same functions the page
  // runs, and the assertion is that the page shows the first and not the
  // second.
  const ladder = buildLadder(
    published("salary_dist"),
    nationalQuarter(published("sector_salary")).value,
    payrollParams(payrollToday())
  );
  const [one] = earnerRanks({ nets: [900, 900], ladder });
  const [together] = earnerRanks({ nets: [1800], ladder });
  assert.ok(one && together, "the shipped payloads no longer compose into a ladder");
  assert.notEqual(one.ahead, together.ahead, "the two readings coincide — the test proves nothing");

  await withApp(async (page, errors) => {
    await page.locator("#inSalary").fill("900");
    await page.getByRole("button", { name: /добави още един доход/i }).click();
    await page.locator("#inEarner1").fill("900");
    await page.waitForTimeout(400);

    const row = page.locator(".r-row").filter({ hasText: "къде си по заплата" });
    assert.equal(await row.locator(".pctbar .me").count(), 2, "not one marker per earner");
    // The per-income lines are the working behind the corner's range and sit
    // one tap in. Opened here rather than asserted through the closed
    // disclosure, because what this test is about is that each income is
    // ranked on its own rung — not where on the card that is said.
    await row.locator("details.rr-more summary").first().click();
    await page.waitForTimeout(200);
    const text = await row.innerText();
    assert.match(text, /доход 1/i, "the first income has no line of its own");
    assert.match(text, /доход 2/i, "the second income has no line of its own");
    // Two equal earners sit at the same rung, so the corner states one figure
    // rather than a range — and it is each of theirs, not their sum's.
    const alone = /доход 1[^\n]*изпреварва[^\d]*(\d+)%/i.exec(text)?.[1];
    assert.ok(alone, `no rank was rendered for the first income: ${text.replace(/\s+/g, " ")}`);
    assert.equal(
      Number(alone),
      one.ahead,
      `€900 was ranked at the ${alone}th percentile, where one earner on €900 sits at ` +
        `${one.ahead} and their €1,800 household total at ${together.ahead}`
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the minimum wage reads as a bound, whichever box it is typed into", { skip }, async () => {
  // A pay on the floored rung ties with everyone paid the same. Read as a
  // position, the minimum wage typed as a gross ranks 1 and its own payslip's
  // net, a cent above the unrounded rung, ranks 10: one pay, two answers. Both
  // boxes have to give one, and it is a bound.
  const params = payrollParams(payrollToday());
  const ladder = buildLadder(
    published("salary_dist"),
    nationalQuarter(published("sector_salary")).value,
    params
  );
  const slip = bgPayrollBreakdown(params.minWageGross, params).net;
  const [r] = earnerRanks({ nets: [slip], ladder });
  assert.ok(r?.bottom, "the shipped ladder no longer puts the minimum wage on its lowest rung");

  for (const [basis, amount] of [
    ["нето", slip],
    ["бруто", params.minWageGross],
  ]) {
    await withApp(async (page, errors) => {
      await page.getByRole("button", { name: new RegExp(`^${basis}$`, "i") }).click();
      await page.locator("#inSalary").fill(String(amount).replace(".", ","));
      await page.waitForTimeout(400);
      const row = await page
        .locator(".r-row")
        .filter({ hasText: "къде си по заплата" })
        .innerText();
      const answer = await page.locator(".ans").innerText();
      for (const text of [row, answer]) {
        assert.match(text, new RegExp(`в долните ${r.ahead}%`), `${basis}: ${text}`);
        assert.doesNotMatch(text, /(изпреварваш|си пред) \d/, `${basis} claims a lead: ${text}`);
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    });
  }
});

test("switching to gross moves the field and nothing else", { skip }, async () => {
  // The toggle is a display choice, the same contract the basket's %/€ toggle
  // keeps: the number in the box changes and no result does. Re-reading the
  // typed 900 as a gross instead would rewrite every figure on the page while
  // the reader believes they changed a label.
  await withApp(async (page, errors) => {
    await page.locator("#inSalary").fill("2400");
    await page.waitForTimeout(400);
    const inflation = await page.locator(".r-big").innerText();
    const pairBefore = await page.locator(".m-pay .pair").innerText();

    await page.getByRole("button", { name: /^бруто$/i }).click();
    await page.waitForTimeout(400);

    // `parseDecimal` and not `Number`: the box holds the reader's own notation
    // now, so a Bulgarian gross comes back as «3 093,45» and `Number` reads
    // that as NaN — which would fail this test for the one thing it is not
    // about.
    const typed = parseDecimal(await page.locator("#inSalary").inputValue());
    assert.ok(
      typed > 2400 * 1.2,
      `the field still reads ${typed} — the toggle relabelled the number instead of converting it`
    );
    assert.equal(
      await page.locator(".r-big").innerText(),
      inflation,
      "flipping the basis moved the reader's inflation figure"
    );
    assert.equal(
      await page.locator(".m-pay .pair").innerText(),
      pairBefore,
      "flipping the basis moved the net/gross pair it is supposed to leave alone"
    );

    // Back again restores exactly what was typed, rather than a rounded
    // conversion of a rounded conversion.
    await page.getByRole("button", { name: /^нето$/i }).click();
    await page.waitForTimeout(400);
    assert.equal(
      await page.locator("#inSalary").inputValue(),
      "2400",
      "the salary crept on a round trip"
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the pocket row names its raise for the pocket it reaches", { skip }, async () => {
  // The row's raise is the take-home one in either mode. Above the insurable
  // ceiling a contract's +5% is more than +5% in hand, because contributions
  // stop and the pay does not, so a label promising the payslip's figure
  // printed one the reader never typed. The take-home figure is the
  // arithmetic's; what is held is that it is named for the pocket and that
  // the contract's +5,0% stands beside it, which above the ceiling it always does.
  await withApp(async (page, errors) => {
    await page.getByRole("button", { name: /^бруто$/i }).click();
    await page.locator("#inSalary").fill("4000");
    await page.locator("#inRaise").fill("5");
    await page.waitForTimeout(400);
    const row = async () =>
      (await page.locator(".r-row", { hasText: /В джоба/i }).innerText()).replace(/\s+/g, " ");
    assert.match(await row(), /Нето: \+5,[1-9]% \(бруто \+5,0%\)/i, await row());

    // Net mode: what was typed is what reaches the pocket, and nothing is beside it.
    await page.getByRole("button", { name: /^нето$/i }).click();
    await page.waitForTimeout(400);
    assert.match(await row(), /Нето: \+5,0% · /i, await row());
    assert.doesNotMatch(await row(), /бруто/i, "net mode named a contract figure");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test(
  "each income is asked for its own raise, and the row waits for all of them",
  { skip },
  async () => {
    // A household's rise is not one number people share, and a blank read as 0%
    // is an invented figure that drags the combined answer down. So the pocket
    // row names the income still missing rather than answering around it.
    await withApp(async (page, errors) => {
      await page.locator("#inSalary").fill("1000");
      await page.getByRole("button", { name: /добави още един доход/i }).click();
      await page.locator("#inEarner1").fill("1000");
      await page.waitForTimeout(400);

      assert.equal(
        await page.locator("#inRaise1").count(),
        1,
        "the second income got no raise field"
      );

      await page.locator("#inRaise").fill("20");
      await page.waitForTimeout(400);
      const row = page.locator(".r-row").filter({ hasText: "джоб" }).first();
      const waiting = await row.innerText();
      assert.match(
        waiting,
        /доход 2/i,
        `the row did not name the income it is waiting for: ${waiting.replace(/\s+/g, " ")}`
      );

      await page.locator("#inRaise1").fill("0");
      await page.waitForTimeout(400);
      const answered = await row.innerText();
      // €1,000 each, one at +20% and one at nothing: the household went from
      // €1,833 to €2,000, a rise of 9.1% — NOT the 10% a plain average gives.
      assert.match(
        answered,
        /9[.,]1%/,
        `the combined raise was not weighted by the earlier pay: ${answered.replace(/\s+/g, " ")}`
      );
      assert.match(
        answered,
        /доход 1: \+20/i,
        "the parts the combined figure was built from are not shown"
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    });
  }
);

// One page per side of a 1 January, with the clock and the payload both set
// before the bundle runs: the note is decided from the reader's date, which
// the build does not have, so no prerendered check and no arithmetic suite
// ever sees it drawn. The row is staged on the shipped payload so this holds
// whichever year that carries.
const stagedYearEnd = (sofiaWallClockUtc) => {
  const shipped = published("payroll");
  const year = shipped.effective_year;
  const body = {
    ...shipped,
    next: undefined,
    scheduled_changes: [
      {
        field: "min_wage_gross",
        value_eur: 777,
        effective_from: `${year + 1}-01-01`,
        gazette_issue: 100,
        gazette_date: `${year}-11-03`,
        source_url: "https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=1",
      },
    ],
  };
  return {
    year,
    now: shipped.min_wage_gross_eur,
    before: async (page) => {
      await page.clock.setFixedTime(new Date(sofiaWallClockUtc(year)));
      await page.route("**/data/published/payroll.json", (route) =>
        route.fulfill({ contentType: "application/json", body: JSON.stringify(body) })
      );
    },
  };
};

test("sums under rules that have not started say so, until the day", { skip }, async () => {
  const { next: _next, ...now } = published("payroll");
  const year = now.effective_year;
  const next = {
    ...now,
    effective_year: year + 1,
    effective_from: `${year + 1}-01-01`,
    max_insurable_income_eur: now.max_insurable_income_eur + 100,
  };
  const body = JSON.stringify({ ...now, scheduled_changes: [], next });
  const gross = Math.round(bgPayslipFromNet(2400, payrollParams(next)).gross);
  assert.notEqual(gross, Math.round(bgPayslipFromNet(2400, payrollParams(now)).gross));

  // Late on 31 December in Sofia, then half past midnight.
  for (const [clock, ahead] of [
    [`${year}-12-31T21:30:00Z`, true],
    [`${year}-12-31T22:30:00Z`, false],
  ]) {
    await withApp(
      async (page, errors) => {
        await page.locator("#inSalary").fill("2400");
        await page.waitForTimeout(400);
        const pay = (await page.locator(".m-pay").innerText()).replace(/\s/g, "");
        assert.ok(pay.includes(`${gross}`), `${clock}: 2400 net is not a ${gross} contract`);
        const full = page.locator(".m-pay .payroll-note.ahead");
        const short = page.locator(".payroll-note.ahead:not(.full)");
        if (ahead) {
          const from = dateLong(next.effective_from, "bg");
          const said = (s) => s.replace(/\s+/g, " ").trim();
          assert.equal(said(await full.innerText()), said(t(COPY.payrollAhead, "bg", { from })));
          assert.ok((await short.count()) >= 1, "no result row says which rules it is under");
          assert.ok(said(await short.first().innerText()).includes(said(from)));
        } else {
          assert.equal(await page.locator(".payroll-note").count(), 0);
        }
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/",
      {},
      async (page) => {
        await page.clock.setFixedTime(new Date(clock));
        await page.route("**/data/published/payroll.json", (route) =>
          route.fulfill({ contentType: "application/json", body })
        );
      }
    );
  }
});

test(
  "from midnight in Sofia on 1 January the sums say which year they are on",
  { skip },
  async () => {
    // 22:30 UTC on 31 December is half past midnight in Sofia: a page that took
    // its day from UTC, or from the build, still shows December here.
    const staged = stagedYearEnd((y) => `${y}-12-31T22:30:00Z`);
    await withApp(
      async (page, errors) => {
        await page.locator("#inSalary").fill("2400");
        await page.waitForTimeout(400);
        const said = (await page.locator(".m-pay .payroll-note").innerText()).replace(/\s+/g, " ");
        assert.match(said, new RegExp(`ставките и границите за ${staged.year} г\\.`));
        assert.match(said, new RegExp(`за ${staged.year + 1} г\\. още не са въведени`));
        // The one figure that WAS promulgated is in force, and said to be.
        assert.match(said, new RegExp(`Минималната заплата вече е тази за ${staged.year + 1}`));
        // Under the result rows too, at the length a row can carry.
        const short = page.locator(".payroll-note.lag:not(.full)");
        assert.ok((await short.count()) >= 1, "no result row says which year it is on");
        assert.match(
          await short.first().innerText(),
          new RegExp(`ставките за ${staged.year} г\\.`)
        );
        // The stale strip is up over it, and the row says which day it lapsed
        // on. `textContent`, because the table sits in a closed disclosure.
        assert.ok(await page.locator(".stale-banner").first().isVisible());
        const table = (await page.locator(".datapanel").textContent()).replace(/\s+/g, " ");
        assert.match(table, new RegExp(`важеше до 31\\.12\\.${staged.year}`));
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/",
      {},
      staged.before
    );
  }
);

test.after(shutdown);
