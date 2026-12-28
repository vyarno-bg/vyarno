#!/usr/bin/env node
/**
 * `/za-decata/` in a browser: the year and the sum `view/taxback.js` picks are
 * the ones a parent reads, a year with less in it is named beside them for as
 * long as it can be claimed, and no road is called open on a day it is not.
 *
 * The sums are `verify_taxback.mjs`'s and the year `verify_view_taxback.mjs`'s.
 * The days here are read off the payload, so the suite holds in any month.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { COPY, needsBuild, servedText, shipped, t } from "./render-dist.mjs";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { sofiaDay } from "../src/lib/view/freshness.js";
import { reliefAnswer, reliefShown, spendingAnswer } from "../src/lib/view/taxback.js";
import { SHOWN_AHEAD_DAYS } from "../src/lib/view/payroll.js";
import { dateLong, euro, provisionText, rateText, yearText } from "../src/lib/format.js";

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
const open = (page) => page.locator(".ask summary").click();

/** What `view/taxback.js` works out for the year the page answers first. */
const expected = (family, pay = null, day = today()) =>
  reliefAnswer({ year: reliefShown(rules, day).year, rules, payroll, family, pay });

const dayBefore = (day, n) => new Date(Date.parse(day) - n * 86400000).toISOString().slice(0, 10);

/** `fn` on the page as it stands at noon in Sofia on `day`. */
const onDay = (day, fn, context = {}) =>
  withApp(fn, ROUTE.bg, context, (page) => page.clock.setFixedTime(new Date(`${day}T10:00:00Z`)));

for (const lang of ["bg", "en"]) {
  test(`${ROUTE[lang]} answers in two taps and nothing typed`, { skip }, async () => {
    await withApp(async (page, errors) => {
      const { income_year: year } = reliefShown(rules, today()).year;
      assert.equal(await page.title(), say(COPY.tbkTitle, lang, { year: yearText(year) }));
      const family = { children: 1, disability: false };
      assert.equal(await answer(page), sum(expected(family).most, lang));
      await kid(page, 3);
      assert.equal(await answer(page), sum(expected({ ...family, children: 3 }).most, lang));
      await disabled(page);
      const whole = expected({ children: 3, disability: true });
      assert.equal(await answer(page), sum(whole.most, lang));
      // «до», and from which pay the sum is whole: most who claim it earn less.
      const says = await result(page);
      assert.ok(
        says.includes(say(COPY.tbkMonthUpTo, lang, { month: sum(whole.month, lang) })),
        says
      );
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
    assert.equal(await answer(page), sum(less.back, "bg"));
    const says = await result(page);
    for (const said of [
      say(COPY.tbkMonthGets, "bg", { month: sum(less.month, "bg") }),
      say(COPY.tbkLimited, "bg"),
      say(COPY.tbkLeft, "bg", { left: sum(less.left, "bg") }),
    ]) {
      assert.ok(says.includes(said), `«${said}» is not in «${says}»`);
    }

    await page.selectOption("#tbkMonths", "6");
    const half = expected(family, { basis: "net", amount: 600, months: 6 });
    assert.equal(await answer(page), sum(half.back, "bg"));

    await page.locator('.own [role="group"] .segbtn').nth(1).click();
    const gross = expected(family, { basis: "gross", amount: 600, months: 6 });
    assert.equal(await answer(page), sum(gross.back, "bg"));

    await page.fill("#tbkPay", "сто");
    assert.equal(flat(await page.innerText("#tbkPay-note")), say(COPY.fieldNotNumber, "bg"));
    assert.equal(await answer(page), sum(less.most, "bg"), "an unread pay moved the sum");
  }, ROUTE.bg);
});

test("a phone shows the sum over its keyboard while the pay is typed", { skip }, async () => {
  // Two fifths of the window is keyboard, and a sum above the box or under the
  // keyboard is one nobody sees move.
  await withApp(
    async (page) => {
      await kid(page, 3);
      await open(page);
      const before = await answer(page);
      await page.tap("#tbkPay");
      await page.keyboard.type("600");
      await page.waitForTimeout(300);
      assert.notEqual(await answer(page), before);
      const { y, height } = await page.locator("[data-answer]").boundingBox();
      assert.ok(y >= 0 && y + height <= 450, `the sum is at y=${y}–${y + height}, 450px show`);
    },
    ROUTE.bg,
    { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true }
  );
});

test("no road is called open on a day it is not", { skip }, async () => {
  const { year } = reliefShown(rules, today());
  const states = (page) =>
    page.locator(".road").evaluateAll((all) =>
      all
        .map((el) => [el.getBoundingClientRect(), el.dataset.state, el.className])
        .sort((a, b) => a[0].top - b[0].top || a[0].left - b[0].left)
        .map(([, state, name]) => [name.match(/monthly|employer|filing/)[0], state])
    );
  const now = say(COPY.tbkOpen, "bg");
  await onDay(year.employer_from, async (page) => {
    assert.deepEqual(await states(page), [
      ["monthly", "open"],
      ["employer", "open"],
      ["filing", "ahead"],
    ]);
    assert.deepEqual((await page.locator(".road .now").allTextContents()).map(flat), [now, now]);
  });
});

/**
 * The year whose return is still open while the page answers for the next.
 * Nobody may expect the sums above it from the return they file in April.
 */
test(
  "the year before stands with no sum of its own until its return closes",
  { skip },
  async () => {
    const { years } = rules.child_relief;
    for (const [i, year] of years.entries()) {
      const next = years[i + 1];
      if (!next) continue;
      const first = `${next.income_year}-01-01`;
      const line = (page) => page.locator(".last").textContent().then(flat);
      await onDay(dayBefore(first, SHOWN_AHEAD_DAYS), async (page) => {
        const said = await line(page);
        assert.ok(said.includes(yearText(year.income_year)), said);
        assert.ok(said.includes(dateLong(year.employer_until, "bg").replace(/\s+/g, " ")), said);
        assert.doesNotMatch(said, /€/, "an amount of the year before");
        assert.ok(
          (await result(page)).includes(say(COPY.lawFrom, "bg", { from: dateLong(first, "bg") })),
          "the new sums carry no day"
        );
      });
      await onDay(year.return_until, async (page) => {
        const said = await line(page);
        assert.ok(said.includes(dateLong(year.return_until, "bg").replace(/\s+/g, " ")), said);
        assert.ok(!said.includes(dateLong(year.employer_until, "bg").replace(/\s+/g, " ")), said);
        const most = expected({ children: 1, disability: false }, null, year.return_until).most;
        assert.equal(await answer(page), sum(most, "bg"));
        assert.ok(
          !(await result(page)).includes(say(COPY.lawFrom, "bg", { from: dateLong(first, "bg") }))
        );
      });
      const after = new Date(Date.parse(year.return_until) + 86400000).toISOString().slice(0, 10);
      await onDay(after, async (page) => {
        assert.equal(await page.locator(".last").count(), 0, "a year nobody can claim any more");
        const main = flat(await page.locator("main").textContent());
        assert.doesNotMatch(main, new RegExp(`доходите от ${year.income_year}`));
      });
    }
  }
);

test("money paid for the child has its own sum and what to do", { skip }, async () => {
  const { year } = reliefShown(rules, today());
  if (!year.spending) return;
  await withApp(async (page) => {
    for (const children of [1, 3]) {
      await kid(page, children);
      const paid = spendingAnswer({ year, rules, family: { children, disability: false } });
      const text = await page.locator("[data-spending]").textContent().then(flat);
      for (const said of [
        say(COPY.tbkSpendK, "bg", {
          rate: rateText(paid.taxRate, "bg"),
          sum: sum(paid.most, "bg"),
        }),
        say(COPY.tbkSpendWhat, "bg", {
          year: yearText(year.income_year),
          spent: sum(paid.bill.spent, "bg"),
          back: sum(paid.bill.back, "bg"),
          off: sum(paid.relief, "bg"),
        }),
        say(COPY.tbkSpendPaper, "bg"),
        say(COPY.tbkSpendLimit, "bg", {
          both: sum(paid.both, "bg"),
          net: euro(paid.bothFrom, "bg"),
        }),
      ]) {
        assert.ok(text.includes(said), `«${said}» is not in «${text}»`);
      }
    }
  }, ROUTE.bg);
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
    assert.equal(await answer(page), sum(typed.back, "en"));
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
            answer: document.querySelector("[data-month]").getBoundingClientRect().bottom,
            fold: bar?.top ?? innerHeight,
          };
        });
        assert.ok(
          box.answer <= box.fold,
          `the month's sum is under the fold at ${width}: ${box.answer}`
        );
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
    const { rules: acts, income_tax_rate: rate } = rules.child_relief;
    // The year the build answers for is the one its payload was read in.
    const { year } = reliefShown(rules);
    const tenth = (off) => Math.round(off * rate * 100) / 100;
    for (const said of [
      ...[...year.children_eur, year.disability_eur].map((off) => sum(tenth(off), lang)),
      ...[...year.month_children_eur, year.month_disability_eur].map((off) =>
        flat(euro(tenth(off), lang, 2))
      ),
      ...(year.spending?.children_eur.slice(0, 1) ?? []).map((off) =>
        say(COPY.tbkSpendK, lang, { rate: String(100 * rate), sum: sum(tenth(off), lang) })
      ),
    ]) {
      assert.ok(text.includes(said), `«${said}» is not in the served page`);
    }
    const { spending } = year;
    const spent = spending ? [spending.source, ...Object.values(spending.rules)] : [];
    for (const act of [year.source, ...spent, ...Object.values(acts)]) {
      assert.ok(html.includes(act.source_url), `no link to ${act.source_url}`);
      const cited = provisionText(act.provision, lang).replaceAll(" г.", "\u00a0г.");
      assert.ok(text.includes(flat(cited)), `${cited} is not in the served page`);
    }
    assert.doesNotMatch(html, /id="tbkPay"/, "a field nobody can use was served");
    assert.doesNotMatch(html, /__[A-Z_]+__/, "a build slot reached the served page");
  });
}

test.after(shutdown);
