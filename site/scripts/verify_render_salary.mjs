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
import {
  bgLabourCost,
  bgNetSalary,
  bgPayrollBreakdown,
  bgPayslipFromNet,
  payrollParams,
  wageGap,
} from "../src/lib/mirror.js";
import { payrollInForce } from "../src/lib/view/payroll.js";
import { sofiaDay } from "../src/lib/view/freshness.js";
import { regionDisplayName } from "../src/lib/view/region.js";
import { euro, integer, spaced } from "../src/lib/format.js";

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
const round2 = (x) => Math.round(x * 100) / 100;
const flat = (s) => String(s).replace(/\s+/g, " ").trim();

const payroll = skip ? null : await shipped("payroll");
const regionSalary = skip ? null : await shipped("region_salary");
const sectorSalary = skip ? null : await shipped("sector_salary");
/** The law the reader's tab applies, worked out the way the page does. */
const inForce = () => payrollParams(payrollInForce(payroll, sofiaDay(Date.now())));

/** Every row of a table: its header without the side note, and its cells. */
const readTable = (page, selector) =>
  page.locator(selector).evaluate((table) =>
    [...table.querySelectorAll("tbody tr")].map((tr) => {
      const th = tr.querySelector("th").cloneNode(true);
      th.querySelectorAll(".aside").forEach((a) => a.remove());
      return {
        head: th.textContent.replace(/\s+/g, " ").trim(),
        cells: [...tr.querySelectorAll("td")].map((td) =>
          td.textContent.replace(/\s+/g, " ").trim()
        ),
      };
    })
  );

const LINE_COPY = {
  pension: "payslipPension",
  pension2: "payslipPension2",
  sicknessMaternity: "payslipSickness",
  unemployment: "payslipUnemp",
  health: "payslipHealth",
};

/** Assert one drawn row against its label and its figures, within half a printed unit. */
function row(drawn, lang, key, { rate = null, amount = null, rateUnit = 0.005 }) {
  const label = t(COPY[key], lang);
  const found = drawn.find((r) => r.head.startsWith(label));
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
    const params = payrollParams(payroll);
    // The year comes from the payload, in the title and the heading alike.
    const year = String(payroll.effective_year);
    assert.match(html, new RegExp(`<title>[^<]*${year}[^<]*</title>`), "the title has no year");
    assert.doesNotMatch(html, /__[A-Z_]+__/, "a build slot reached the served page");
    assert.match(html, new RegExp(`<h1[^>]*>[\\s\\S]*?${year}[\\s\\S]*?</h1>`));
    // One language per document, as every prerendered entry.
    assert.doesNotMatch(html, lang === "bg" ? /class="l-en"/ : /class="l-bg"/);
    // A figure for nobody is not served (P7), and neither is the field it needs.
    assert.doesNotMatch(html, /id="salPay"/, "the field was served to a reader without scripts");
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
      await page.waitForSelector("main.salary .answer");
      const params = inForce();
      const b = bgPayrollBreakdown(1500, params);

      const slip = await readTable(page, "#payslip table");
      row(slip, lang, "payslipGross", { amount: 1500 });
      row(slip, lang, "payslipBase", { amount: b.insurableBase });
      for (const line of b.lines) {
        row(slip, lang, LINE_COPY[line.key], { rate: line.ratePct, amount: line.amount });
      }
      row(slip, lang, "payslipInsurance", {
        rate: 100 * params.totalEmployeeRate,
        amount: b.insurance,
      });
      row(slip, lang, "payslipTaxable", { amount: b.taxable });
      row(slip, lang, "payslipTax", { rate: 100 * params.incomeTaxRate, amount: b.tax });
      row(slip, lang, "payslipDeduct", { rate: b.effectiveRatePct, amount: b.totalDeductions });
      row(slip, lang, "payslipNet", { amount: b.net });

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
        amount: accident.map((a) => round2(1500 + social + a)),
      });
      row(employer, lang, "salNetShare", {
        rate: [
          bgLabourCost(1500, params, max).netSharePct,
          bgLabourCost(1500, params, min).netSharePct,
        ],
        rateUnit: 0.05,
        amount: b.net,
      });

      // The three figures over the table are the table's own.
      const tiles = await page.locator("main.salary .answer .stat strong").allInnerTexts();
      assert.deepEqual(
        tiles.map(figure),
        [b.net, b.gross, b.totalDeductions],
        `${route}: the answer tiles disagree with the payslip`
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    }, route);
  });

  test(`every average on ${route} is НСИ's gross and our net of it`, { skip }, async () => {
    await withApp(async (page, errors) => {
      await page.locator("#salPay").fill("1500");
      await page.waitForSelector("main.salary .answer");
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
          const name = flat(named(lang === "bg" ? p.bg_name : p.en_name, lang));
          const found = drawn.find((r) => flat(r.head) === name);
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
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    }, route);
  });

  test(`a net typed on ${route} is paid back by the gross it prints`, { skip }, async () => {
    await withApp(async (page, errors) => {
      await page.locator("main.salary .segbtn").nth(1).click();
      await page.locator("#salPay").fill("805");
      await page.waitForSelector("main.salary .answer");
      const params = inForce();
      const b = bgPayslipFromNet(805, params);
      const slip = await readTable(page, "#payslip table");
      row(slip, lang, "payslipGross", { amount: b.gross });
      row(slip, lang, "payslipNet", { amount: 805 });

      // The toggle converts in place: the box now holds that gross, and every
      // figure under it stays where it was.
      await page.locator("main.salary .segbtn").nth(0).click();
      const box = await page.locator("#salPay").inputValue();
      assert.equal(figure(box), b.gross, `the gross toggle wrote ${box}, not ${b.gross}`);
      row(await readTable(page, "#payslip table"), lang, "payslipNet", { amount: 805 });
      assert.deepEqual(errors, [], errors.join(" | "));
    }, route);
  });

  test(`${route} fits a 360px phone with a payslip on it`, { skip }, async () => {
    await withApp(
      async (page, errors) => {
        await page.locator("#salPay").fill("1500");
        await page.waitForSelector("main.salary .answer");
        const width = await page.evaluate(() => document.documentElement.scrollWidth);
        assert.equal(width, 360, `${route} scrolls ${width - 360}px sideways at 360px`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      route,
      { viewport: { width: 360, height: 740 } }
    );
  });

  test(
    `the first phone screen on ${route} is the box, three published figures, the answer`,
    { skip },
    async () => {
      // The tool is the page: on the phone it is most often opened on, the box,
      // the three figures that fill it and the three it answers with are all on
      // the first screen, and nothing is in the box until the reader puts it there.
      await withApp(
        async (page, errors) => {
          const bottom = async (sel) => {
            const boxes = await page
              .locator(sel)
              .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().bottom));
            assert.ok(boxes.length, `${route}: nothing matches ${sel}`);
            return Math.max(...boxes);
          };
          assert.ok((await bottom("#salPay")) <= 740, `${route}: the box is off a 740px screen`);
          assert.equal(await page.locator("main.salary .preset").count(), 3);
          assert.ok((await bottom("main.salary .preset")) <= 740, `${route}: a preset is off it`);
          assert.equal(await page.locator("#salPay").inputValue(), "", "the box came pre-filled");
          const blank = await page.locator("main.salary .stats strong").allInnerTexts();
          assert.deepEqual(blank, ["", "", ""], `${route} printed a figure nobody asked for`);

          // Each is a gross, so a tap from the net side moves the box back to gross.
          await page.locator("main.salary .basis .segbtn").nth(1).click();
          const now = payrollInForce(payroll, sofiaDay(Date.now()));
          const average = sectorSalary.sectors.find((x) => x.en_name === "Total").value_eur;
          for (const [i, gross] of [
            now.min_wage_gross_eur,
            average,
            now.max_insurable_income_eur,
          ].entries()) {
            await page.locator("main.salary .preset").nth(i).click();
            assert.equal(figure(await page.locator("#salPay").inputValue()), gross);
            const b = bgPayrollBreakdown(gross, payrollParams(now));
            const tiles = await page.locator("main.salary .answer .stat strong").allInnerTexts();
            assert.deepEqual(tiles.map(figure), [b.net, b.gross, b.totalDeductions], `${gross}`);
            const answered = await bottom("main.salary .answer .stat");
            assert.ok(answered <= 740, `${route}: the answer to ${gross} ends at y=${answered}`);
          }
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        route,
        { viewport: { width: 360, height: 740 } }
      );
    }
  );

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
        const want = [b.net, b.tax, b.insurance, round2(social + accident)];
        const cost = round2(1500 + social + accident);

        const read = async () => {
          const kv = await page.locator("main.salary .cost .key .kv").allInnerTexts();
          return kv.map((text) => {
            const [amount, share] = text.split("·");
            return { amount: figure(amount), share: figure(share) };
          });
        };
        const month = await read();
        assert.deepEqual(
          month.map((k) => k.amount),
          want,
          `${route}: the key is not net, tax, the worker's and the employer's contributions`
        );
        assert.equal(round2(want.reduce((a, x) => a + x, 0)), cost);
        assert.equal(figure(await page.locator("main.salary .cost figcaption").innerText()), cost);
        for (const [i, k] of month.entries()) {
          assert.ok(Math.abs(k.share - (100 * want[i]) / cost) < 0.1, `share ${i}: ${k.share}`);
        }
        assert.equal(round2(month.reduce((a, k) => a + k.share, 0)), 100);
        // The bar is drawn to the same shares, and says them to a reader who cannot see it.
        const widths = await page
          .locator("main.salary .cost .part")
          .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
        const drawn = widths.reduce((a, x) => a + x, 0);
        for (const [i, w] of widths.entries()) {
          assert.ok(Math.abs(w / drawn - want[i] / cost) < 0.01, `part ${i} is ${w}px of ${drawn}`);
        }
        const said = await page.locator("main.salary .cost .bar").getAttribute("aria-label");
        for (const k of month) assert.ok(said.includes(euro(k.amount, lang, 2)), said);

        // A year: the three figures and the bar, twelve times; the table a month.
        await page.locator("main.salary .period .segbtn").nth(1).click();
        const tiles = await page.locator("main.salary .answer .stat strong").allInnerTexts();
        assert.deepEqual(
          tiles.map(figure),
          [b.net, b.gross, b.totalDeductions].map((x) => round2(12 * x)),
          `${route}: the year is not twelve months`
        );
        const year = await read();
        assert.deepEqual(
          year.map((k) => k.amount),
          want.map((x) => round2(12 * x))
        );
        row(await readTable(page, "#payslip table"), lang, "payslipGross", { amount: 1500 });
        assert.deepEqual(errors, [], errors.join(" | "));
      }, route);
    }
  );
}

test("the calculator's pay field and the salary page link to each other", { skip }, async () => {
  for (const [from, to] of [
    ["/", "/salary/"],
    ["/en/", "/en/salary/"],
    ["/salary/", "/"],
    ["/en/salary/", "/en/"],
  ]) {
    await withApp(async (page, errors) => {
      const where = from.includes("salary") ? "main.salary .onward" : "main .m-pay";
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

test.after(shutdown);
