#!/usr/bin/env node
/**
 * `/za-decata/` in a browser: the year and the sum `view/taxback.js` picks are
 * the ones a parent reads, and the way to the money that is open on their day
 * is the one the page leads with.
 *
 * The sums are `verify_taxback.mjs`'s and the year `verify_view_taxback.mjs`'s.
 * The days here are read off the payload, so the suite holds in any month.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { COPY, needsBuild, servedText, shipped, t } from "./render-dist.mjs";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { sofiaDay } from "../src/lib/view/freshness.js";
import { reliefAnswer, reliefYears, spendingAnswer } from "../src/lib/view/taxback.js";
import { dateLong, euro, yearText } from "../src/lib/format.js";

const rules = needsBuild ? null : await shipped("payroll_tax_rules");
const payroll = needsBuild ? null : await shipped("payroll");
const ROUTE = { bg: "/za-decata/", en: "/en/za-decata/" };
const flat = (text) => String(text).replace(/\s+/g, " ").trim();
const say = (copy, lang, args = {}) => flat(t(copy, lang, args));
const sum = (x, lang) => flat(euro(x, lang, Number.isInteger(x) ? 0 : 2));
const today = () => sofiaDay(Date.now());

const answer = (page) => page.locator("[data-answer]").textContent().then(flat);
const result = (page) => page.locator(".result").textContent().then(flat);
const kid = (page, n) =>
  page
    .locator(".kid")
    .nth(n - 1)
    .click();
const disabled = (page) => page.locator("fieldset .segbtn").nth(1).click();
const open = (page) => page.locator(".ask .say summary").click();

/** What `view/taxback.js` works out for the year the page answers first. */
const expected = (family, pay = null, day = today()) =>
  reliefAnswer({ year: reliefYears(rules, day)[0], rules, payroll, family, pay });

/** `fn` on the page as it stands at noon in Sofia on `day`. */
const onDay = (day, fn, context = {}) =>
  withApp(fn, ROUTE.bg, context, (page) => page.clock.setFixedTime(new Date(`${day}T10:00:00Z`)));

for (const lang of ["bg", "en"]) {
  test(`${ROUTE[lang]} answers in two taps and nothing typed`, { skip }, async () => {
    await withApp(async (page, errors) => {
      assert.equal(await page.title(), say(COPY.tbkTitle, lang));
      const family = { children: 1, disability: false };
      assert.equal(await answer(page), sum(expected(family).most, lang));
      await kid(page, 3);
      assert.equal(await answer(page), sum(expected({ ...family, children: 3 }).most, lang));
      await disabled(page);
      const whole = expected({ children: 3, disability: true });
      assert.equal(await answer(page), sum(whole.most, lang));
      // «до», and from which pay the sum is whole: most who claim it earn less.
      const says = await result(page);
      assert.ok(says.includes(say(COPY.tbkUpTo, lang, { year: yearText(whole.year) })), says);
      assert.ok(says.includes(flat(euro(whole.fullFrom, lang))), says);
      assert.deepEqual(errors, []);
    }, ROUTE[lang]);
  });
}

test("a pay whose tax is under the relief gets the smaller sum and why", { skip }, async () => {
  await withApp(async (page) => {
    await kid(page, 3);
    await open(page);
    await page.fill("#tbkPay", "600");
    const family = { children: 3, disability: false };
    const less = expected(family, { basis: "net", amount: 600, months: 12 });
    assert.ok(less.limited && less.back > 0, "600 € no longer shows the case this test is for");
    assert.equal(await answer(page), flat(euro(less.back, "bg")));
    assert.ok(
      (await result(page)).includes(say(COPY.tbkLimited, "bg", { left: euro(less.left, "bg") }))
    );

    await page.selectOption("#tbkMonths", "6");
    const half = expected(family, { basis: "net", amount: 600, months: 6 });
    assert.equal(await answer(page), flat(euro(half.back, "bg")));

    await page.locator('[role="group"] .segbtn').nth(1).click();
    const gross = expected(family, { basis: "gross", amount: 600, months: 6 });
    assert.equal(await answer(page), flat(euro(gross.back, "bg")));

    await page.fill("#tbkPay", "сто");
    assert.equal(flat(await page.innerText("#tbkPay-note")), say(COPY.fieldNotNumber, "bg"));
    assert.equal(await answer(page), sum(less.most, "bg"), "an unread pay moved the sum");
  }, ROUTE.bg);
});

test(
  "the way that is open on the day comes first, and a closed one says so",
  { skip },
  async () => {
    const [year] = rules.child_relief.years;
    const states = (page) =>
      page.locator(".road").evaluateAll((all) =>
        all
          .map((el) => [el.getBoundingClientRect(), el.dataset.state, el.className])
          .sort((a, b) => a[0].top - b[0].top || a[0].left - b[0].left)
          .map(([, state, name]) => [name.includes("filing") ? "filing" : "employer", state])
      );
    const closed = say(COPY.tbkClosed, "bg", { until: dateLong(year.employer_until, "bg") });

    await onDay(year.employer_until, async (page) => {
      assert.deepEqual(await states(page), [
        ["employer", "open"],
        ["filing", "ahead"],
      ]);
    });
    await onDay(year.return_until, async (page) => {
      assert.deepEqual(await states(page), [
        ["filing", "open"],
        ["employer", "closed"],
      ]);
      assert.ok(flat(await page.locator(".road.employer").textContent()).includes(closed));
      // The year before's sum, four months into the next one.
      assert.equal(
        await answer(page),
        sum(expected({ children: 1, disability: false }, null, year.return_until).most, "bg")
      );
    });
  }
);

test("next year's sum stands apart, under the day its act starts", { skip }, async () => {
  const [year, next] = rules.child_relief.years;
  if (!next) return;
  const first = `${next.income_year}-01-01`;
  const mark = say(COPY.tbkNextFrom, "bg", { from: dateLong(first, "bg") });
  const main = (page) => page.locator("main").textContent().then(flat);
  await onDay(`${year.income_year}-12-31`, async (page) => {
    const text = await main(page);
    assert.ok(text.includes(mark), "next year's sum carries no day");
    const most = reliefAnswer({
      year: next,
      rules,
      payroll,
      family: { children: 1, disability: false },
      pay: null,
    }).most;
    const args = { year: yearText(next.income_year), sum: sum(most, "bg") };
    assert.ok(text.includes(say(COPY.tbkNextK, "bg", args)));
    assert.notEqual(await answer(page), sum(most, "bg"));
  });
  await onDay(first, async (page) => {
    assert.ok(!(await main(page)).includes(mark), "the mark outlived the day it names");
  });
});

test("money paid for the child has its own sum, its day and what to do", { skip }, async () => {
  const [year, next] = rules.child_relief.years;
  if (!next?.spending) return;
  const section = (page) => page.locator("[data-spending]").textContent().then(flat);
  const mark = say(COPY.tbkSpendFrom, "bg", { from: dateLong(`${next.income_year}-01-01`, "bg") });
  await onDay(year.return_until, async (page) => {
    for (const children of [1, 3]) {
      await kid(page, children);
      const paid = spendingAnswer({ rules, family: { children, disability: false } });
      const text = await section(page);
      for (const said of [
        say(COPY.tbkSpendK, "bg", { sum: sum(paid.most, "bg") }),
        say(COPY.tbkSpendWhat, "bg", {
          rate: String(100 * paid.taxRate),
          spent: sum(paid.bill.spent, "bg"),
          back: sum(paid.bill.back, "bg"),
          off: sum(paid.relief, "bg"),
        }),
        say(COPY.tbkSpendPaper, "bg"),
        say(COPY.tbkSpendLimit, "bg", {
          both: sum(paid.both, "bg"),
          net: euro(paid.bothFrom, "bg"),
        }),
        // Still there in April, when the return being filed is the year before's.
        mark,
      ]) {
        assert.ok(text.includes(said), `«${said}» is not in «${text}»`);
      }
    }
  });
  await onDay(next.employer_until, async (page) => {
    assert.ok(!(await section(page)).includes(mark), "the day outlived the year before's return");
  });
});

test("the other language opens on the same family and pay", { skip }, async () => {
  await withApp(async (page) => {
    await kid(page, 2);
    await disabled(page);
    await open(page);
    await page.fill("#tbkPay", "700");
    const typed = expected(
      { children: 2, disability: true },
      { basis: "net", amount: 700, months: 12 }
    );
    await page.locator('header.site a[hreflang="en"]').click();
    await page.waitForFunction(
      () =>
        document.querySelector("#app[data-live] main.taxback") &&
        document.documentElement.lang === "en"
    );
    assert.equal(await page.inputValue("#tbkPay"), "700");
    assert.equal(await answer(page), flat(euro(typed.back, "en")));
  }, ROUTE.bg);
});

test("the answer is on the first screen, and no width scrolls sideways", { skip }, async () => {
  for (const [width, height] of [
    [360, 740],
    [390, 844],
    [1024, 768],
    [1440, 900],
  ]) {
    await withApp(
      async (page) => {
        const box = await page.evaluate(() => {
          const bar = [...document.querySelectorAll("nav")]
            .map((nav) => nav.getBoundingClientRect())
            .find((r) => r.top > innerHeight / 2 && r.height > 0);
          return {
            answer: document.querySelector("[data-answer]").getBoundingClientRect().bottom,
            fold: bar?.top ?? innerHeight,
          };
        });
        assert.ok(box.answer <= box.fold, `the sum is under the fold at ${width}: ${box.answer}`);
        await page.evaluate(() =>
          document.querySelectorAll("main details").forEach((d) => (d.open = true))
        );
        const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(over <= 0, `${over}px too wide at ${width}`);
      },
      ROUTE.bg,
      { viewport: { width, height } }
    );
  }
});

for (const lang of ["bg", "en"]) {
  test(`${ROUTE[lang]} is served with every sum and act`, { skip: needsBuild }, async () => {
    const html = await servedText(...(lang === "en" ? ["en"] : []), "za-decata", "index.html");
    const text = flat(html.replace(/<[^>]*>/g, " "));
    const { years, rules: acts, income_tax_rate: rate } = rules.child_relief;
    for (const year of years) {
      const paid = year.spending?.children_eur.slice(0, 1) ?? [];
      for (const off of [...year.children_eur, year.disability_eur]) {
        const back = flat(euro(Math.round(off * rate * 100) / 100, lang, 2));
        assert.ok(text.includes(back), `${back} is not in the served page`);
      }
      for (const off of paid) {
        const most = say(COPY.tbkSpendK, lang, { sum: sum(off * rate, lang) });
        assert.ok(text.includes(most), `«${most}» is not in the served page`);
      }
    }
    const spent = years.flatMap(({ spending: s }) =>
      s ? [s.source, ...Object.values(s.rules)] : []
    );
    for (const act of [...years.map((y) => y.source), ...spent, ...Object.values(acts)]) {
      assert.ok(html.includes(act.source_url), `no link to ${act.source_url}`);
      assert.ok(text.includes(act.provision.replaceAll(" г.", "\u00a0г.").replace(/\s+/g, " ")));
    }
    assert.doesNotMatch(html, /id="tbkPay"/, "a field nobody can use was served");
    assert.doesNotMatch(html, /__[A-Z_]+__/, "a build slot reached the served page");
  });
}

test.after(shutdown);
