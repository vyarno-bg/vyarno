#!/usr/bin/env node
/**
 * `/salary/` in a browser, and as the build serves it.
 *
 * The page prints a payslip for a figure the reader types, so the claim worth
 * testing is that every amount on it is the one `mirror.js` computes from the
 * payload the deploy ships, under the law in force today. The expected figures
 * here are worked out from `mirror.js` directly and never through
 * `view/salary.js`, so a view that fed the wrong parameters to a correct
 * formula is a red row rather than two agreeing copies of the same mistake.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { COPY, t, servedText, shipped } from "./render-dist.mjs";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { levelDrawn, readOffAxis } from "./render-own-level.mjs";
import {
  bgLabourCost,
  bgNetSalary,
  bgPayrollBreakdown,
  bgPayslipFromNet,
  payrollParams,
  round2,
  wageGap,
} from "../src/lib/mirror.js";
import { payrollNotice, payrollShown } from "../src/lib/view/payroll.js";
import { sofiaDay } from "../src/lib/view/freshness.js";
import { regionDisplayName } from "../src/lib/view/region.js";
import { dateLong, euro, integer, spaced } from "../src/lib/format.js";

/** A printed figure back to a number, «1 163,97 €» and "€1,163.97" alike. */
const figure = (text) => {
  const bare = String(text).replace(/[^\d.,-]/g, "");
  const cut = Math.max(bare.lastIndexOf(","), bare.lastIndexOf("."));
  if (cut === -1) return Number(bare);
  return Number(`${bare.slice(0, cut).replace(/[.,]/g, "")}.${bare.slice(cut + 1)}`);
};
/** Both ends of a printed range, or the one figure twice. */
const ends = (text) => {
  const [low, high = low] = String(text).split("–");
  return [figure(low), figure(high)];
};
/** A whole-euro figure, whose separators are all grouping in either language. */
const whole = (text) => Number(String(text).replace(/[^\d]/g, ""));
const flat = (s) => String(s).replace(/\s+/g, " ").trim();

const payroll = skip ? null : await shipped("payroll");
const regionSalary = skip ? null : await shipped("region_salary");
const sectorSalary = skip ? null : await shipped("sector_salary");
/** The set the page opens on today, and the payslip rules made of it. */
const shownLaw = () => payrollShown(payroll, sofiaDay(Date.now()));
const inForce = () => payrollParams(shownLaw());

/** Every row of a table: its header without the side note, and its cells. */
const readTable = (page, selector) =>
  page.locator(selector).evaluate((table) =>
    [...table.querySelectorAll("tbody tr")].map((tr) => {
      const th = tr.querySelector("th").cloneNode(true);
      th.querySelectorAll(".aside").forEach((a) => a.remove());
      return {
        head: th.textContent.replace(/\s+/g, " ").trim(),
        aside: [...tr.querySelectorAll("th .aside")].map((a) => a.textContent.trim()).join(" "),
        cells: [...tr.querySelectorAll("td")].map((td) =>
          td.textContent.replace(/\s+/g, " ").trim()
        ),
      };
    })
  );

const LINE_COPY = {
  pension: "salLinePension",
  pension2: "salLinePension2",
  sicknessMaternity: "salLineSickness",
  unemployment: "salLineUnemp",
  health: "salLineHealth",
};
/** The statute's own name for the same line, which stays under the plain one. */
const LINE_LAW = {
  pension: "payslipPension",
  pension2: "payslipPension2",
  sicknessMaternity: "payslipSickness",
  unemployment: "payslipUnemp",
  health: "payslipHealth",
};
const average = skip ? null : sectorSalary.sectors.find((x) => x.en_name === "Total").value_eur;
/** The figure the page answers with, over the bar. */
const answered = async (page) => figure(await page.locator("main.salary .says strong").innerText());

/** Assert one drawn row against its label and its figures, within half a printed unit. */
function row(drawn, lang, key, { rate = null, amount = null, rateUnit = 0.005 }) {
  const label = t(COPY[key], lang);
  const found = drawn.find((r) => r.head === label);
  assert.ok(found, `${lang}: no row «${label}» on the page`);
  if (rate !== null) {
    const [low, high] = ends(found.cells[0]);
    const [lo, hi] = Array.isArray(rate) ? rate : [rate, rate];
    assert.ok(
      Math.abs(low - lo) <= rateUnit && Math.abs(high - hi) <= rateUnit,
      `${lang}: «${label}» prints the rate ${found.cells[0]}, mirror.js has ${lo}–${hi}`
    );
  }
  if (amount !== null) {
    const [low, high] = ends(found.cells[1]);
    const [lo, hi] = Array.isArray(amount) ? amount : [amount, amount];
    assert.ok(
      Math.abs(low - lo) < 0.005 && Math.abs(high - hi) < 0.005,
      `${lang}: «${label}» prints ${found.cells[1]}, mirror.js has ${lo}–${hi}`
    );
  }
}

for (const lang of ["bg", "en"]) {
  const route = lang === "bg" ? "/salary/" : "/en/salary/";

  test(`${route} serves its rates and both НСИ tables with no script run`, { skip }, async () => {
    const html = await servedText(...(lang === "bg" ? [] : ["en"]), "salary", "index.html");
    const served = payrollShown(payroll, "");
    const params = payrollParams(served);
    // The year comes from the payload, in the title and the heading alike.
    const year = String(served.effective_year);
    assert.match(html, new RegExp(`<title>[^<]*${year}[^<]*</title>`), "the title has no year");
    assert.doesNotMatch(html, /__[A-Z_]+__/, "a build slot reached the served page");
    assert.match(html, new RegExp(`<h1[^>]*>[\\s\\S]*?${year}[\\s\\S]*?</h1>`));
    // Rules that have not started are served with their day, said once.
    const { ahead } = payrollNotice(payroll, "");
    const said = ahead && t(COPY.lawFrom, lang, { from: dateLong(ahead.from, lang) });
    if (said) assert.equal(html.split(said).length - 1, 1, `«${said}» on ${route}`);
    // One language per document, as every prerendered entry.
    assert.doesNotMatch(html, lang === "bg" ? /class="l-en"/ : /class="l-bg"/);
    // The field needs scripts, so CSS hides it where none runs
    // (`verify_render_swap.mjs`); НСИ's average does not, so its net is served
    // as the example it is.
    assert.match(html, /id="salPay"/, "the served page has no box to type in");
    assert.ok(
      html.includes(euro(bgPayrollBreakdown(average, params).net, lang, 2)),
      `${route} does not serve the worked example`
    );
    // The minimum wage under the law's own name, gross and in hand: the button
    // with the first of them needs scripts, and a crawler runs none.
    const wage = params.minWageGross;
    const minimum = /<section id="min-wage"[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
    assert.ok(
      minimum.includes(t(COPY.salMinWageK, lang, { year })),
      `${route} has no minimum wage`
    );
    for (const amount of [
      euro(wage, lang, Number.isInteger(wage) ? 0 : 2),
      euro(bgPayrollBreakdown(wage, params).net, lang, 2),
    ]) {
      assert.ok(minimum.includes(amount), `${route} does not serve ${amount} as the minimum wage`);
    }
    for (const key of Object.keys(LINE_COPY)) {
      const pct = (100 * params.rates[key]).toLocaleString(lang === "bg" ? "bg-BG" : "en-GB", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      assert.ok(html.includes(`${pct}%`), `${route} does not serve the ${key} rate ${pct}%`);
    }
    // Real tables with captions, and every row НСИ published in them.
    const captions = html.match(/<caption[\s\S]*?<\/caption>/g) ?? [];
    assert.equal(captions.length, 2, `${route} serves ${captions.length} captioned tables`);
    for (const caption of captions) {
      assert.ok(caption.includes(regionSalary.ref_period.slice(0, 4)), `no period in ${caption}`);
    }
    for (const r of regionSalary.regions.filter((x) => x.value_eur > 0)) {
      const name = regionDisplayName(lang === "bg" ? r.bg_name : r.en_name, lang);
      assert.ok(html.includes(name), `${route} has no row for ${name}`);
    }
    for (const s of sectorSalary.sectors.filter((x) => x.value_eur > 0)) {
      const name = flat(spaced(lang === "bg" ? s.bg_name : s.en_name));
      assert.ok(flat(html).includes(name), `${route} has no row for ${name}`);
    }
  });

  test(`a gross typed on ${route} prints the payslip mirror.js computes`, { skip }, async () => {
    await withApp(async (page, errors) => {
      await page.locator("#salPay").fill("1500");
      await page.waitForSelector("main.salary .result:not(.example)");
      const params = inForce();
      const b = bgPayrollBreakdown(1500, params);

      const slip = await readTable(page, "#payslip table");
      const aside = (key) => slip.find((r) => r.head === t(COPY[key], lang)).aside;
      row(slip, lang, "salRowGross", { amount: 1500 });
      assert.equal(aside("salRowGross"), "", "1500 is under the ceiling and was called capped");
      for (const line of b.lines) {
        row(slip, lang, LINE_COPY[line.key], { rate: line.ratePct, amount: line.amount });
        assert.equal(aside(LINE_COPY[line.key]), t(COPY[LINE_LAW[line.key]], lang));
      }
      row(slip, lang, "salRowInsurance", {
        rate: 100 * params.totalEmployeeRate,
        amount: b.insurance,
      });
      row(slip, lang, "salRowTax", { rate: 100 * params.incomeTaxRate, amount: b.tax });
      assert.ok(aside("salRowTax").includes(euro(b.taxable, lang, 2)), aside("salRowTax"));
      row(slip, lang, "salRowDeduct", { rate: b.effectiveRatePct, amount: b.totalDeductions });
      row(slip, lang, "salRowNet", { amount: b.net });

      // The employer's side, at both ends of the ТЗПБ range and never between.
      const { min, max } = params.workAccident;
      const social = round2(b.insurableBase * params.totalEmployerRate);
      const accident = [round2(b.insurableBase * min), round2(b.insurableBase * max)];
      const employer = await readTable(page, "#employer table");
      row(employer, lang, "salEmployerSocial", {
        rate: 100 * params.totalEmployerRate,
        amount: social,
      });
      row(employer, lang, "salWorkAccident", { rate: [100 * min, 100 * max], amount: accident });
      row(employer, lang, "salLabourCost", {
        amount: round2(1500 + social + accident[0]),
      });
      row(employer, lang, "salNetShare", {
        rate: [
          bgLabourCost(1500, params, max).netSharePct,
          bgLabourCost(1500, params, min).netSharePct,
        ],
        rateUnit: 0.05,
        amount: b.net,
      });

      // The answer over the bar is the table's own last line.
      assert.equal(await answered(page), b.net, `${route}: the answer is not the payslip's net`);

      // Above the ceiling the contributions stop, and the row says at what.
      await page.locator("#salPay").fill("3000");
      const high = bgPayrollBreakdown(3000, params);
      assert.ok(high.insurableBase < 3000, "3000 is under the ceiling, so this tests nothing");
      const capped = await readTable(page, "#payslip table");
      row(capped, lang, "salRowInsurance", { amount: high.insurance });
      const said = capped.find((r) => r.head === t(COPY.salRowGross, lang)).aside;
      assert.ok(said.includes(euro(high.insurableBase, lang)), `the ceiling is not said: ${said}`);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, route);
  });

  test(`every average on ${route} is НСИ's gross and our net of it`, { skip }, async () => {
    await withApp(async (page, errors) => {
      await page.locator("#salPay").fill("1500");
      await page.waitForSelector("main.salary .result:not(.example)");
      await page.locator("#averages .table summary").click();
      await page.locator("#averages button.all").click();
      const params = inForce();
      const own = bgNetSalary(1500, params).net;
      const tables = [
        ["#averages table >> nth=0", regionSalary.regions, regionDisplayName],
        ["#averages table >> nth=1", sectorSalary.sectors, spaced],
      ];
      for (const [selector, published, named] of tables) {
        const drawn = await readTable(page, selector);
        const rows = published.filter((x) => x.value_eur > 0);
        assert.equal(
          drawn.length,
          rows.length,
          `${selector} drew ${drawn.length} of ${rows.length}`
        );
        for (const p of rows) {
          // An activity leads with everyday words and keeps НСИ's name under them.
          const name = flat(named(lang === "bg" ? p.bg_name : p.en_name, lang));
          const found = drawn.find((r) => flat(r.head) === name || flat(r.aside) === name);
          assert.ok(found, `${route}: no row for ${name}`);
          const net = bgNetSalary(p.value_eur, params).net;
          assert.equal(whole(found.cells[0]), p.value_eur, `${name}: not НСИ's gross`);
          assert.equal(whole(found.cells[1]), Math.round(net), `${name}: not our net of it`);
          const gap = wageGap(own, net);
          const words = t(
            COPY[
              { above: "salGapAbove", below: "salGapBelow", equal: "salGapEqual" }[gap.direction]
            ],
            lang,
            {
              n: integer(gap.magnitudePct, lang),
            }
          );
          assert.equal(
            found.cells[2],
            words,
            `${name}: the reader's column is not net against net`
          );
        }
        // The best paid first, under the country's own row where НСИ print one,
        // until a head is pressed: then its column, and again the other way round.
        const table = page.locator(selector);
        const column = async (i) =>
          (await readTable(page, selector))
            .filter((r) => r.head !== t(COPY.salRowCountry, lang))
            .map((r) => (i < 0 ? r.head : whole(r.cells[i])));
        const falling = (xs) => [...xs].sort((a, b) => b - a);
        assert.deepEqual(await column(0), falling(await column(0)), `${selector} opens unsorted`);
        await table.locator("th button").nth(1).click();
        assert.deepEqual(await column(0), falling(await column(0)).reverse());
        await table.locator("th button").nth(0).click();
        const byName = await column(-1);
        assert.deepEqual(
          byName,
          [...byName].sort((a, b) => a.localeCompare(b, lang))
        );
        const first = (await readTable(page, selector))[0].head;
        const total = published.some((x) => x.en_name === "Total");
        assert.equal(first === t(COPY.salRowCountry, lang), total, `${selector} opens on ${first}`);
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    }, route);
  });

  test(`a net typed on ${route} is paid back by the gross it prints`, { skip }, async () => {
    await withApp(async (page, errors) => {
      await page.locator("main.salary .segbtn").nth(0).click();
      await page.locator("#salPay").fill("805");
      await page.waitForSelector("main.salary .result:not(.example)");
      const params = inForce();
      const b = bgPayslipFromNet(805, params);
      const slip = await readTable(page, "#payslip table");
      row(slip, lang, "salRowGross", { amount: b.gross });
      row(slip, lang, "salRowNet", { amount: 805 });
      assert.equal(await answered(page), b.gross, `${route}: a net was not answered with a gross`);

      // The toggle converts in place: the box now holds that gross, and every
      // figure under it stays where it was.
      await page.locator("main.salary .segbtn").nth(1).click();
      const box = await page.locator("#salPay").inputValue();
      assert.equal(figure(box), b.gross, `the gross toggle wrote ${box}, not ${b.gross}`);
      row(await readTable(page, "#payslip table"), lang, "salRowNet", { amount: 805 });
      assert.deepEqual(errors, [], errors.join(" | "));
    }, route);
  });

  test(`${route} fits a 360px phone with a payslip on it`, { skip }, async () => {
    await withApp(
      async (page, errors) => {
        await page.locator("#salPay").fill("1500");
        await page.waitForSelector("main.salary .result:not(.example)");
        const width = await page.evaluate(() => document.documentElement.scrollWidth);
        assert.equal(width, 360, `${route} scrolls ${width - 360}px sideways at 360px`);
        // Nor does a table: the last column is the reader's own.
        await page.locator("#averages .table summary").click();
        const cut = await page
          .locator("main.salary .scroll")
          .evaluateAll((all) => all.map((box) => box.scrollWidth - box.clientWidth));
        assert.deepEqual(cut, [0, 0, 0, 0], `${route} hides ${cut}px of its tables at 360px`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      route,
      { viewport: { width: 360, height: 740 } }
    );
  });

  test(`${route} opens on НСИ's average as an example, over an empty box`, { skip }, async () => {
    // Nothing is in the box until the reader puts it there (P7), and the answer
    // beside it is a published figure's, labelled so nobody takes it for theirs.
    // On the phone it is most often opened on, all of it is on the first screen.
    await withApp(
      async (page, errors) => {
        const bottom = async (sel) => {
          const boxes = await page
            .locator(sel)
            .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().bottom));
          assert.ok(boxes.length, `${route}: nothing matches ${sel}`);
          return Math.max(...boxes);
        };
        const params = inForce();
        assert.equal(await page.locator("#salPay").inputValue(), "", "the box came pre-filled");
        assert.equal(await answered(page), bgPayrollBreakdown(average, params).net);
        const whose = flat(await page.locator("main.salary .example .eg").innerText());
        assert.ok(whose.startsWith(t(COPY.salExample, lang)), whose);
        const source = flat(await page.locator("main.salary .example .src").innerText());
        const year = sectorSalary.ref_period.slice(0, 4);
        assert.ok(source.includes(year), `the example has no period: ${source}`);
        assert.equal(await page.locator("main.salary .result:not(.example)").count(), 0);
        assert.equal(
          await page.locator("#averages th.you").count(),
          0,
          `${route} compared the example with the averages as if it were the reader's pay`
        );

        assert.equal(await page.locator("main.salary .preset").count(), 2);
        assert.equal(await page.locator("#averages .table").getAttribute("open"), null);
        // The first is a taller phone with the browser's own bars over the page.
        for (const [width, height] of [
          [390, 664],
          [360, 740],
        ]) {
          await page.setViewportSize({ width, height });
          const screen = await page.evaluate(
            () => document.querySelector("nav.routes").getBoundingClientRect().top
          );
          for (const sel of ["#salPay", "main.salary .preset", "main.salary .says strong"]) {
            const y = await bottom(sel);
            assert.ok(y <= screen, `${route}: ${sel} ends at y=${y} of ${width}x${height}`);
          }
        }

        // The first digit puts the example away.
        await page.locator("#salPay").fill("9");
        assert.equal(await page.locator("main.salary .example").count(), 0);
        assert.equal(await answered(page), bgPayrollBreakdown(9, params).net);

        // Each button is a gross, so a tap from the net side moves the box back.
        await page.locator("main.salary .basis .segbtn").nth(0).click();
        const now = shownLaw();
        for (const [i, gross] of [now.min_wage_gross_eur, average].entries()) {
          const preset = page.locator("main.salary .preset").nth(i);
          const cents = Number.isInteger(gross) ? 0 : 2;
          assert.equal(await preset.locator("b").innerText(), euro(gross, lang, cents));
          const net = euro(bgPayrollBreakdown(gross, params).net, lang, 2);
          assert.equal(
            await preset.locator("small").innerText(),
            t(COPY.salPresetNet, lang, { net })
          );
          await preset.click();
          assert.equal(figure(await page.locator("#salPay").inputValue()), gross);
          assert.equal(await answered(page), bgPayrollBreakdown(gross, params).net, `${gross}`);
        }
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      route,
      { viewport: { width: 360, height: 740 } }
    );
  });

  test(`${route} opens on part of the averages, and a tap has the rest`, { skip }, async () => {
    // 28 области the map already carries, and 19 activities, are a phone's five
    // screens. The served page and a sheet of paper have every row.
    await withApp(
      async (page, errors) => {
        const table = (i) => page.locator("#averages table").nth(i).locator("tbody tr:visible");
        const all = (rows) => rows.filter((x) => x.value_eur > 0).length;
        assert.equal(await table(0).count(), 0);
        await page.locator("#averages .table summary").click();
        assert.equal(await table(0).count(), all(regionSalary.regions));

        assert.ok((await table(1).count()) < all(sectorSalary.sectors));
        await page.emulateMedia({ media: "print" });
        assert.equal(await table(1).count(), all(sectorSalary.sectors), "rows left off paper");
        await page.emulateMedia({ media: "screen" });
        await page.locator("#averages button.all").click();
        assert.equal(await table(1).count(), all(sectorSalary.sectors));
        assert.equal(await page.locator("#averages button.all").count(), 0);
        // The button is gone, and the keyboard is on what it opened.
        assert.ok(
          await page
            .locator("#averages .scroll")
            .nth(1)
            .evaluate((el) => el.matches(":focus"))
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      route,
      { viewport: { width: 360, height: 740 } }
    );
  });

  test(
    `the bar on ${route} splits the cost of the job, and a year is twelve months of it`,
    { skip },
    async () => {
      await withApp(async (page, errors) => {
        await page.locator("#salPay").fill("1500");
        await page.waitForSelector("main.salary .cost");
        const params = inForce();
        const b = bgPayrollBreakdown(1500, params);
        const social = round2(b.insurableBase * params.totalEmployerRate);
        const accident = round2(b.insurableBase * params.workAccident.min);
        const want = [b.net, b.insurance, b.tax, round2(social + accident)];
        const cost = round2(1500 + social + accident);

        const read = async () =>
          (await page.locator("main.salary .cost .pay-key b").allInnerTexts()).map(figure);
        assert.equal(round2(want.reduce((a, x) => a + x, 0)), cost);
        assert.deepEqual(
          await read(),
          [...want, cost],
          `${route}: the key is not take-home, contributions, tax, the employer's, and their sum`
        );
        // The total is one figure with the dear end of ТЗПБ after it, and the
        // employer's table says it in the same two.
        const high = round2(1500 + social + round2(b.insurableBase * params.workAccident.max));
        const upTo = t(COPY.salPartUpTo, lang, { high: euro(high, lang, 2) });
        const last = await page.locator("main.salary .cost .sum").innerText();
        assert.ok(flat(last).endsWith(flat(upTo)), `${route}: «${last}»`);
        const total = (await readTable(page, "#employer table")).find(
          (r) => r.head === t(COPY.salLabourCost, lang)
        );
        assert.deepEqual([figure(total.cells[1]), flat(total.aside)], [cost, flat(upTo)]);
        // «От всеки 100 €»: the take-home share of the cost, in whole euro.
        const of100 = await page.locator("main.salary .cost figcaption").innerText();
        assert.ok(of100.includes(euro(Math.round((100 * b.net) / cost), lang)), of100);
        // The bar is drawn to the same shares, and says them to a reader who cannot see it.
        const widths = await page
          .locator("main.salary .cost .pay-bar > *")
          .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
        const drawn = widths.reduce((a, x) => a + x, 0);
        for (const [i, w] of widths.entries()) {
          assert.ok(Math.abs(w / drawn - want[i] / cost) < 0.01, `part ${i} is ${w}px of ${drawn}`);
        }
        const said = await page.locator("main.salary .cost .pay-bar").getAttribute("aria-label");
        for (const x of [...want, cost]) assert.ok(said.includes(euro(x, lang, 2)), said);

        // A year: the answer and the bar, twelve times; the table a month.
        await page.locator("main.salary .period .segbtn").nth(1).click();
        assert.equal(await answered(page), round2(12 * b.net), `${route}: not twelve months`);
        assert.deepEqual(
          await read(),
          [...want, cost].map((x) => round2(12 * x))
        );
        row(await readTable(page, "#payslip table"), lang, "salRowGross", { amount: 1500 });
        assert.deepEqual(errors, [], errors.join(" | "));
      }, route);
    }
  );
}

test(
  "a typed pay stands across the average over the years, and the example does not",
  { skip },
  async () => {
    await withApp(async (page, errors) => {
      const chart = "#over-time";
      assert.equal((await levelDrawn(page, chart)).y, null, "the example is drawn as the reader's");
      await page.getByRole("button", { name: t(COPY.salBasisNet, "bg"), exact: true }).click();
      await page.fill("#salPay", "1700");
      await page.locator("#over-time .plot-own").waitFor({ state: "attached" });
      const { gross } = bgPayslipFromNet(1700, inForce());
      const drawn = await levelDrawn(page, chart);
      const read = readOffAxis(drawn, whole);
      assert.ok(Math.abs(read - gross) < 15, `the line stands at ${read} for a gross of ${gross}`);
      assert.equal(whole(drawn.name), Math.round(gross));
      assert.ok(drawn.aria.includes(drawn.name), "the chart does not say the line in words");
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/salary/");
  }
);

test("the calculator and the salary page link to each other", { skip }, async () => {
  for (const [from, to] of [
    ["/", "/salary/"],
    ["/en/", "/en/salary/"],
    ["/salary/", "/#q-raise-h"],
    ["/en/salary/", "/en/#q-raise-h"],
  ]) {
    await withApp(async (page, errors) => {
      const where = from.includes("salary") ? "main.salary .onward" : "main .q-place";
      const count = await page.locator(`${where} a[href="${to}"]:visible`).count();
      assert.equal(count, 1, `${from} offers no route to ${to} from ${where}`);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, from);
  }
});

// `/how/#pay` explains and `/salary/` computes: one line each way, inside the
// section a reader is in when the other page is the next question.
test("/how/#pay and the payslip each link once to the other", { skip }, async () => {
  for (const [from, where, to] of [
    ["/how/", "#pay", "/salary/"],
    ["/en/how/", "#pay", "/en/salary/"],
    ["/salary/", "#payslip", "/how/#pay"],
    ["/en/salary/", "#payslip", "/en/how/#pay"],
  ]) {
    await withApp(async (page, errors) => {
      const link = `a[href="${to}"]:visible`;
      assert.equal(await page.locator(`main ${where} ${link}`).count(), 1, `${from}${where}`);
      assert.equal(await page.locator(`main ${link}`).count(), 1, `${from} links ${to} twice`);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, from);
  }
});

// Staged on the shipped payload, so it holds whichever year that carries: the
// day the year's act is printed is the only fortnight the real one has two sets.
const twoSets = (utc) => {
  const { next: _next, ...now } = payroll;
  const year = now.effective_year;
  const next = {
    ...now,
    gazette_issue: 7,
    effective_year: year + 1,
    effective_from: `${year + 1}-01-01`,
    max_insurable_income_eur: now.max_insurable_income_eur + 100,
    min_wage_gross_eur: 40 + Math.ceil(now.min_wage_gross_eur),
  };
  const body = JSON.stringify({ ...now, scheduled_changes: [], next });
  return {
    year,
    next: payrollParams(next),
    before: async (page) => {
      await page.clock.setFixedTime(new Date(`${year}-${utc}`));
      await page.route("**/data/published/payroll.json", (route) =>
        route.fulfill({ contentType: "application/json", body })
      );
    },
  };
};

test("the page is on the new rules before and after their first midnight", { skip }, async () => {
  for (const [route, lang] of [
    ["/salary/", "bg"],
    ["/en/salary/", "en"],
  ]) {
    // Half past eleven at night in Sofia on 31 December, then half past midnight.
    for (const [utc, notes] of [
      ["12-31T21:30:00Z", 1],
      ["12-31T22:30:00Z", 0],
    ]) {
      const eve = twoSets(utc);
      const over = eve.next.maxInsurable + 600;
      const text = (page, sel) => page.locator(`main.salary ${sel}`).first().innerText().then(flat);
      await withApp(
        async (page, errors) => {
          await page.locator("#salPay").fill(String(over));
          assert.equal(await answered(page), bgPayrollBreakdown(over, eve.next).net);
          assert.match(await text(page, "h1"), new RegExp(` ${eve.year + 1}(\\sг\\.)?\\?$`));
          assert.match(await page.title(), new RegExp(`${eve.year + 1}`));
          const cap = euro(eve.next.maxInsurable, lang);
          assert.ok((await text(page, "#payslip .intro")).includes(flat(cap)));
          const cents = Number.isInteger(eve.next.minWageGross) ? 0 : 2;
          const wage = flat(euro(eve.next.minWageGross, lang, cents));
          assert.equal(await text(page, ".preset b"), wage);
          assert.ok((await text(page, "#min-wage")).includes(wage));
          // The day is said once, beside the answer, and gone with it.
          const from = dateLong(`${eve.year + 1}-01-01`, lang);
          const said = flat(t(COPY.lawFrom, lang, { from }));
          const page_ = flat(await page.locator("main.salary").innerText());
          assert.equal(page_.split(said).length - 1, notes, `${route} at ${utc}`);
          assert.equal(page_.split(flat(from)).length - 1, notes, `${route} at ${utc}`);
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        route,
        {},
        eve.before
      );
    }
  }
});

test("averages that did not arrive leave no heading and no source line", { skip }, async () => {
  for (const [file, gone, stays] of [
    ["sector_salary", "#sectors", "#regions"],
    ["region_salary", "#regions", "#sectors"],
  ]) {
    await withApp(
      async (page) => {
        const averages = page.locator("#averages");
        assert.equal(await averages.locator(gone).count(), 0, `${file}: a heading over nothing`);
        assert.equal(await averages.locator(stays).count(), 1);
        assert.equal(await averages.locator(".src").count(), 1);
        assert.doesNotMatch(await page.locator("main.salary").innerText(), /—/, file);
      },
      "/salary/",
      {},
      (page) => page.route(`**/data/published/${file}.json`, (r) => r.fulfill({ status: 404 }))
    );
  }
});

test(
  "a tick for a TELK decision lowers the tax, says by how much, and is kept nowhere",
  { skip },
  async () => {
    const taxRules = await shipped("payroll_tax_rules");
    const law = shownLaw();
    const row = taxRules.disability_relief
      .filter((r) => r.from_income_year <= law.effective_year)
      .at(-1);
    const plain = bgPayrollBreakdown(1500, payrollParams(law));
    const eased = bgPayrollBreakdown(1500, { ...payrollParams(law), taxRelief: row.month_eur });
    const saved = round2(plain.tax - eased.tax);
    for (const [route, lang] of [
      ["/salary/", "bg"],
      ["/en/salary/", "en"],
    ]) {
      await withApp(async (page, errors) => {
        await page.locator("#salPay").fill("1500");
        const before = flat(await page.locator("#payslip").innerText());
        assert.equal(await answered(page), plain.net);
        assert.equal(await page.locator("#payslip [data-of='relief']").count(), 0);

        const tick = page.getByRole("checkbox", { name: t(COPY.salTelk, lang) });
        await tick.check();
        assert.equal(await answered(page), eased.net);
        const said = t(COPY.salTelkTax, lang, {
          less: euro(saved, lang, Number.isInteger(saved) ? 0 : 2),
          per: t(COPY.salPerMonth, lang),
        });
        assert.ok(flat(await page.locator("#calc .telk").innerText()).includes(flat(said)));
        const head = async () => flat(await page.locator("#calc .says").innerText());
        assert.ok((await head()).includes(` ${t(COPY.salWithTelk, lang)}`), await head());
        const more = flat(
          t(COPY.salTelkMore, lang, { sum: euro(saved, lang, Number.isInteger(saved) ? 0 : 2) })
        );
        assert.ok(
          (await head()).endsWith(more),
          `the gain is not under the answer: ${await head()}`
        );
        // The minimum wage is everybody's and says whose relief is not in it.
        const wage = page.locator("#min-wage .told");
        assert.ok(flat(await wage.innerText()).endsWith(t(COPY.salMinWageNoTelk, lang)));
        const act = page.locator("#payslip [data-of='relief'] a");
        assert.equal(await act.getAttribute("href"), row.source.source_url);
        const kept = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
        assert.doesNotMatch(kept, /telk|relief/i, "a tick about health was stored");

        await tick.uncheck();
        assert.equal(flat(await page.locator("#payslip").innerText()), before);
        assert.equal(await page.locator("#calc .gain").count(), 0, "a gain with no relief");
        assert.deepEqual(errors, [], errors.join(" | "));
      }, route);
    }
  }
);

test(
  "the menu's «ТЕЛК» opens on the pay box, with the relief in the answer",
  { skip },
  async () => {
    await withApp(
      async (page) => {
        assert.ok(await page.locator("#telk").isChecked());
        const seen = await page.evaluate(() => ({
          y: scrollY,
          box: document.querySelector("#salPay").getBoundingClientRect().top,
          says: document.querySelector("#calc .says").getBoundingClientRect().bottom,
          tick: document.querySelector("#telk").getBoundingClientRect().bottom,
        }));
        assert.equal(seen.y, 0, "landed under the box the answer is worked from");
        assert.ok(seen.box > 0 && seen.says < 740 && seen.tick < 740, JSON.stringify(seen));
        assert.match(await page.locator("#calc .says").innerText(), /с ТЕЛК/);
        assert.match(await page.locator("#calc .gain").innerText(), /повече, отколкото без ТЕЛК$/);
        // Unticked it stays where it was pressed, so it can be pressed back.
        await page.locator("#telk").uncheck();
        assert.equal(await page.locator("#calc .answer #telk").count(), 1);
      },
      "/salary/#telk",
      { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
    );
  }
);

test("each source line opens, for each figure, the act that prints it", { skip }, async () => {
  // Three acts stand under one table. Beside the wrong figure a real issue of
  // the gazette is a citation nobody can confirm.
  const law = shownLaw();
  const own = {
    ceiling: law.max_insurable_income_source,
    tax: law.income_tax_rate_source,
    accident: law.work_accident,
  };
  for (const [route, lang] of [
    ["/salary/", "bg"],
    ["/en/salary/", "en"],
  ]) {
    const say = (copy, slots) => t(copy, lang, slots).replace(/\s/g, " ");
    await withApp(async (page, errors) => {
      const read = (section) =>
        page.locator(`${section} .src .cited`).evaluateAll((all) =>
          all.map((el) => ({
            of: el.dataset.of ?? "",
            said: el.textContent.replace(/\s+/g, " ").trim(),
            links: [...el.querySelectorAll("a")].map((a) => a.getAttribute("href")),
          }))
        );
      for (const [section, figures] of [
        ["#payslip", ["social", "health", "ceiling", "tax"]],
        ["#employer", ["social", "health", "accident"]],
      ]) {
        const line = await read(section);
        assert.deepEqual(
          line.map((e) => e.of),
          figures,
          `${route}${section}`
        );
        for (const { of, said, links } of line) {
          if (own[of]) {
            const { gazette_issue: issue, gazette_date: date, source_url: url } = own[of];
            assert.deepEqual(links, [url], `${route}${section}: «${said}»`);
            const act = say(COPY.salCiteDv, { issue, year: date.slice(0, 4) });
            assert.ok(said.includes(act), `${route}${section}: «${said}» is not ${act}`);
          } else {
            assert.doesNotMatch(said, /вестник|Gazette/, `${route}${section}: «${said}»`);
          }
        }
        const [social, health] = line.map((e) => e.said);
        assert.ok(social.includes(say(COPY.salActKso6)), social);
        assert.ok(social.includes(say(COPY.salActKso157)), social);
        assert.ok(health.includes(say(COPY.salActZzo40)), health);
      }
      const [wage] = await read("#min-wage");
      assert.deepEqual(wage.links, [law.min_wage_gross_source.source_url]);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, route);
  }
});

test(
  "the four sections under the answer end together in two columns on a desk",
  { skip },
  async () => {
    // The payslip alone on the left ended 360px above the three beside it.
    await withApp(
      async (page, errors) => {
        const foot = await page.evaluate(() =>
          Object.fromEntries(
            ["payslip", "employer", "min-wage", "over-time", "averages"].map((id) => {
              const { left, top, bottom } = document.getElementById(id).getBoundingClientRect();
              return [id, { left, top, bottom }];
            })
          )
        );
        assert.equal(foot.payslip.left, foot["min-wage"].left);
        assert.equal(foot.employer.left, foot["over-time"].left);
        for (const id of ["min-wage", "over-time"]) {
          const empty = foot.averages.top - foot[id].bottom;
          assert.ok(empty < 160, `${Math.round(empty)}px of nothing under #${id}`);
        }
        assert.ok(foot["over-time"].top >= foot.employer.bottom, "the chart is over the table");
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/salary/",
      { viewport: { width: 1280, height: 900 } }
    );
  }
);

test.after(shutdown);
