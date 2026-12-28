#!/usr/bin/env node
/**
 * `/obezshteteniya/` in a browser: the sums `view/benefits.js` works out reach
 * the page, under the law and for the questions the reader answered.
 *
 * Which law and which months a sum takes is `verify_view_benefits.mjs`'s, and
 * the arithmetic `verify_benefits.mjs`'s. What only a browser shows is that the
 * page opens on an example and says so, that a law shown before its first day
 * says from which day, and that a phone shows the sum with what it turns on.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { COPY, needsBuild, servedText, shipped, t } from "./render-dist.mjs";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { bgPayrollBreakdown, payrollParams } from "../src/lib/mirror.js";
import { sofiaDay } from "../src/lib/view/freshness.js";
import { payrollShown } from "../src/lib/view/payroll.js";
import {
  CASES,
  EXAMPLE_DAYS,
  EXAMPLE_PAY,
  SICK_DAYS_MAX,
  benefitsInForce,
  caseDay,
  maternityPanel,
  sickPanel,
  unemploymentPanel,
} from "../src/lib/view/benefits.js";
import { dateLong, euro, rateText, yearText } from "../src/lib/format.js";

const benefits = skip ? null : await shipped("payroll_benefits");
const payroll = skip ? null : await shipped("payroll");
const today = () => sofiaDay(Date.now());
/** One line of text; the figures' own no-break spaces become plain ones. */
const flat = (text) => String(text).replace(/\s+/g, " ").trim();
const say = (copy, lang, args = {}) => flat(t(copy, lang, args));
const ROUTE = { bg: "/obezshteteniya/", en: "/en/obezshteteniya/" };

/** The answer's big figures, as printed. */
const figures = (page) =>
  page
    .locator(".answer .figure strong")
    .allTextContents()
    .then((all) => all.map(flat));
/** What the total of a sick note is made of. */
const parts = (page) =>
  page
    .locator(".answer .parts b")
    .allTextContents()
    .then((all) => all.map(flat));
const answer = (page) => page.locator(".answer").textContent().then(flat);
const pick = (page, kind) => page.locator(".cases button").nth(CASES.indexOf(kind)).click();

/** What each case prints for `pay`, off the shipped payloads. */
function expected(pay, lang, over = {}) {
  const args = { benefits, payroll, today: today(), pay, ...over };
  const about = (x) => flat(`${say(COPY.benAbout, lang)} ${euro(x, lang)}`);
  const cents = (x) => flat(euro(x, lang, 2));
  const sum = (x) => flat(euro(x, lang, Number.isInteger(x) ? 0 : 2));
  const sick = sickPanel({ ...args, daysOff: over.daysOff ?? 5 });
  const mother = maternityPanel(args);
  const out = unemploymentPanel({ ...args, ownWill: false, repeat: false, band: null });
  const months = { min: out.monthsMin, max: out.monthsMax };
  return {
    sick: [cents(sick.total)],
    parts: [cents(sick.employerPay), cents(sick.noiPay)],
    maternity: [about(mother.benefit), sum(mother.childCare)],
    unemployment: [about(out.benefit), say(COPY.benOutRange, lang, months)],
  };
}

for (const lang of ["bg", "en"]) {
  test(
    `${ROUTE[lang]} opens on a labelled example and answers what is typed`,
    { skip },
    async () => {
      await withApp(async (page, errors) => {
        const { effective_year: year } = benefitsInForce(
          benefits,
          caseDay({ benefits, today: today() }).day
        );
        assert.equal(await page.title(), say(COPY.benTitle, lang, { year: yearText(year) }));
        assert.equal(await page.inputValue("#benPay"), "", "a pay nobody typed is in the field");
        const [pay] = EXAMPLE_PAY.amounts;
        const label = say(COPY.benExample, lang, { pay: euro(pay, lang) });
        assert.ok((await answer(page)).includes(label), "the example is not called one");
        assert.deepEqual(await figures(page), expected(EXAMPLE_PAY, lang).sick);

        const typed = { basis: "net", amounts: [1450] };
        await page.fill("#benPay", "1450");
        assert.ok(!(await answer(page)).includes(label), "the reader's pay is called an example");
        for (const kind of CASES) {
          await pick(page, kind);
          assert.deepEqual(await figures(page), expected(typed, lang)[kind], kind);
        }

        // The other basis is the same contract, so the answer stays where it is.
        await page.locator(".ask .over button").nth(1).click();
        assert.deepEqual(await figures(page), expected(typed, lang).unemployment);

        await pick(page, "sick");
        await page.fill("#benDays", "20");
        const long = expected(typed, lang, { daysOff: 20 });
        assert.deepEqual(await figures(page), long.sick);
        assert.deepEqual(await parts(page), long.parts, "the total and its parts differ");
        assert.equal(await page.locator(".days i").count(), 20);
        assert.deepEqual(errors, []);
      }, ROUTE[lang]);
    }
  );
}

test("a pay the page cannot use is refused in words", { skip }, async () => {
  await withApp(async (page) => {
    await page.fill("#benPay", "сто");
    assert.equal(flat(await page.innerText("#benPay-note")), say(COPY.fieldNotNumber, "bg"));
    await page.fill("#benPay", "300");
    assert.equal(await page.locator(".answer .figure").count(), 0, "part-time pay got a sum");
    // The minimum and the net under it are the ones `/salary/` prints that day.
    const law = payrollShown(payroll, today());
    const min = law.min_wage_gross_eur;
    const [gross, net] = [min, bgPayrollBreakdown(min, payrollParams(law)).net].map((x) =>
      euro(x, "bg", Number.isInteger(x) ? 0 : 2)
    );
    assert.ok((await answer(page)).includes(say(COPY.benLow, "bg", { gross, net })));
  }, ROUTE.bg);
});

test("a number of days the page cannot use leaves the example's in the sum", { skip }, async () => {
  // An answer card with nothing in it is a white strip under the boxes.
  for (const lang of ["bg", "en"]) {
    await withApp(async (page) => {
      await page.fill("#benPay", "1000");
      const five = await figures(page);
      await page.fill("#benDays", "20");
      assert.notDeepEqual(await figures(page), five);
      for (const days of ["0", "999", "", "2.5"]) {
        await page.fill("#benDays", days);
        assert.equal(
          flat(await page.innerText("#benDays-note")),
          say(COPY.benDaysNote, lang, { n: SICK_DAYS_MAX, d: EXAMPLE_DAYS })
        );
        assert.deepEqual(await figures(page), five, `«${days}» days`);
      }
    }, ROUTE[lang]);
  }
});

test("a sum that assumes a layoff says so, and what leaving would pay", { skip }, async () => {
  // Somebody who gave notice was reading a sum three times theirs with nothing
  // beside it.
  for (const lang of ["bg", "en"]) {
    await withApp(async (page) => {
      await pick(page, "unemployment");
      const assumed = await answer(page);
      await page.locator('input[name="benEnd"][value="mine"]').check();
      const [sum, months] = await figures(page);
      const said = say(COPY.benOutIfLeft, lang, {
        sum: sum.replace(`${say(COPY.benAbout, lang)} `, ""),
        n: /\d+/.exec(months)[0],
      });
      assert.ok(assumed.includes(said), `${lang}: «${said}» is not in «${assumed}»`);
      assert.ok(!(await answer(page)).includes(said), "said after the reason was picked");
    }, ROUTE[lang]);
  }
});

test("a question that no longer moves the sum is not asked", { skip }, async () => {
  await withApp(async (page) => {
    await pick(page, "unemployment");
    await page.fill("#benPay", "1450");
    const asked = () =>
      page.evaluate(() => [
        document.querySelector(".ask input[type=checkbox]") !== null,
        document.querySelector("#benYears") !== null,
      ]);
    assert.deepEqual(await asked(), [true, true]);
    await page.selectOption("#benYears", "4");
    const { duration, reduced_months } = benefits.unemployment;
    const months = (n) => say(COPY.benOutMonths, "bg", { n });
    assert.equal((await figures(page))[1], months(duration.at(-1).months));

    await page.locator(".ask input[type=checkbox]").check();
    assert.deepEqual(await asked(), [true, false]);
    assert.equal((await figures(page))[1], months(reduced_months));
    const granted = await figures(page);

    await page.locator('input[name="benEnd"][value="mine"]').check();
    assert.deepEqual(await asked(), [false, false]);
    assert.deepEqual(await figures(page), granted, "either reason alone pays the least");
  }, ROUTE.bg);
});

/** The shipped law with another one printed after it, whichever year this is. */
function twoLaws() {
  const { next: _, ...now } = benefits;
  const from = new Date(Date.parse(now.effective_to) + 86400000).toISOString().slice(0, 10);
  const next = {
    effective_year: now.effective_year + 1,
    effective_from: from,
    effective_to: `${now.effective_year + 1}-12-31`,
    sick: now.sick,
    amounts_source: now.amounts_source,
    unemployment: { ...now.unemployment, day_max_eur: now.unemployment.day_max_eur - 7 },
    maternity: {
      ...now.maternity,
      child_care_month_eur: now.maternity.child_care_month_eur + 33,
    },
  };
  return { ...now, next };
}

/** `fn` on the page as it stands on `day`, over `law`. */
const onDay = (day, law, fn, path = ROUTE.bg) =>
  withApp(fn, path, {}, async (page) => {
    await page.clock.setFixedTime(new Date(`${day}T10:00:00Z`));
    await page.route("**/data/published/payroll_benefits.json", (route) =>
      route.fulfill({ json: law })
    );
  });

test("the page asks and answers in the terms of the act it was given", { skip }, async () => {
  const { next: _, ...now } = benefits;
  const [years, employerRate] = [now.unemployment.repeat_within_years + 2, 0.725];
  const law = {
    ...now,
    sick: { ...now.sick, employer_days: 1, employer_rate: employerRate },
    unemployment: { ...now.unemployment, repeat_within_years: years },
  };
  for (const lang of ["bg", "en"]) {
    await onDay(
      benefits.as_of,
      law,
      async (page) => {
        const first = await page.locator(".parts li").first().textContent().then(flat);
        assert.ok(first.includes(say(COPY.benSickEmployerOne, lang)), first);
        const method = await page.locator("#method").textContent().then(flat);
        assert.ok(method.includes(`${rateText(employerRate, lang)}%`), "a rate lost its decimal");
        const risen = say(COPY.benAssumeRisen, lang);
        assert.ok((await answer(page)).includes(risen));

        await pick(page, "unemployment");
        const asked = await page.locator(".ask .alone").innerText().then(flat);
        assert.equal(asked, say(COPY.benRepeat, lang, { n: years }));
        await page.locator('input[name="benEnd"][value="mine"]').check();
        const least = await answer(page);
        assert.ok(!least.includes(risen), "the least is paid whatever the pay was, and is said to");
      },
      ROUTE[lang]
    );
  }
});

test("a law shown before its day says which, once, and until midnight", { skip }, async () => {
  const law = twoLaws();
  const { effective_from: from } = law.next;
  assert.ok(caseDay({ benefits: law, today: law.effective_to }).ahead, "the eve shows one law");
  const mark = say(COPY.lawFrom, "bg", { from: dateLong(from, "bg") });
  const money = (x) => flat(euro(x, "bg", Number.isInteger(x) ? 0 : 2));

  for (const [day, marks] of [
    [law.effective_to, 1],
    [from, 0],
  ]) {
    await onDay(day, law, async (page) => {
      for (const [kind, over] of [
        ["sick", null],
        ["maternity", (set) => set.maternity.child_care_month_eur],
        ["unemployment", (set) => set.unemployment.day_max_eur],
      ]) {
        await pick(page, kind);
        await page.fill("#benPay", "3500");
        const said = await answer(page);
        assert.equal(said.split(mark).length - 1, marks, `${day}, ${kind}: ${said}`);
        if (!over) continue;
        assert.ok(said.includes(money(over(law.next))), `${day}, ${kind}: ${said}`);
        assert.ok(!said.includes(money(over(law))), `${day}, ${kind}: last year's amount`);
      }
    });
  }
});

test("amounts whose year is over are called that year's", { skip }, async () => {
  const { next: _, ...alone } = benefits;
  const year = alone.effective_year;
  await onDay(`${year + 1}-01-02`, alone, async (page) => {
    const lag = say(COPY.benLag, "bg", { year: yearText(year), now: yearText(year + 1) });
    assert.ok((await answer(page)).includes(lag));
  });
  // Later still the file has no working days to average, and the card that has
  // no sum says the same rather than standing empty.
  await onDay(`${year + 3}-01-02`, alone, async (page) => {
    const lag = say(COPY.benLag, "bg", { year: yearText(year), now: yearText(year + 3) });
    assert.equal(await page.locator(".answer .figure").count(), 0);
    assert.ok((await answer(page)).includes(lag));
  });
});

test("what the sum turns on stands over it, on one screen with it", { skip }, async () => {
  for (const [width, height, lang] of [
    [360, 740, "bg"],
    [360, 740, "en"],
    [390, 844, "bg"],
    [390, 844, "en"],
    // The same phone with the browser's own bars over the page.
    [390, 664, "bg"],
    [390, 664, "en"],
    [1440, 900, "bg"],
    [1440, 900, "en"],
  ]) {
    await withApp(
      async (page) => {
        for (const kind of height === 664 ? CASES.slice(0, 1) : CASES) {
          await pick(page, kind);
          const box = await page.evaluate(async (short) => {
            // The tab bar leaves while a box is typed in and slides back after:
            // caught on its way, it covers less than it does a moment later.
            await document.fonts.ready;
            await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));
            const at = (sel) => document.querySelector(sel).getBoundingClientRect();
            const bar = [...document.querySelectorAll("nav")]
              .map((nav) => nav.getBoundingClientRect())
              .find((r) => r.top > innerHeight / 2 && r.height > 0);
            const turns = document.querySelector(".ask :is(#benDays, #benEnd)");
            return {
              ask: at(".ask").bottom,
              turns: turns?.closest(".field").getBoundingClientRect().top ?? at("#benPay").top,
              answer: at(".answer").top,
              figures: at(short ? ".answer .figures strong" : ".answer .figures").bottom,
              fold: bar?.top ?? innerHeight,
              wide: document.documentElement.scrollWidth - innerWidth,
            };
          }, height === 664);
          const where = `${lang}, ${kind} at ${width}: ${JSON.stringify(box)}`;
          assert.ok(box.wide <= 0, `${where}: the page scrolls sideways`);
          assert.ok(
            box.figures - box.turns <= box.fold,
            `${where}: the question is off the screen`
          );
          if (width < 800) assert.ok(box.ask <= box.answer, `${where}: out of order`);
          // The three questions of a lost job are a screen of their own; the
          // others leave the sum on the screen the page opens on.
          if (kind !== "unemployment" || width > 800) {
            assert.ok(box.figures <= box.fold, `${where}: the answer is under the fold`);
          }
        }
      },
      ROUTE[lang],
      { viewport: { width, height } }
    );
  }
});

for (const lang of ["bg", "en"]) {
  test(
    `${ROUTE[lang]} is served with its example, its rules and its box`,
    { skip: needsBuild },
    async () => {
      const html = await servedText(
        ...(lang === "en" ? ["en"] : []),
        "obezshteteniya",
        "index.html"
      );
      const text = flat(html.replace(/<[^>]*>/g, " "));
      const law = await shipped("payroll_benefits");
      // The build stands on its own day (`shipped`), so it is marked by that day.
      const { day, ahead } = caseDay({ benefits: law, today: "" });
      const set = benefitsInForce(law, day);
      if (ahead) {
        assert.ok(text.includes(say(COPY.lawFrom, lang, { from: dateLong(ahead.from, lang) })));
      }
      // The addresses of the cases, which a menu links to from other pages.
      for (const id of CASES) assert.ok(html.includes(`id="${id}"`), `no #${id} to land on`);
      for (const amount of [
        set.unemployment.day_min_eur,
        set.unemployment.day_max_eur,
        set.maternity.child_care_month_eur,
      ]) {
        const said = flat(euro(amount, lang, Number.isInteger(amount) ? 0 : 2));
        assert.ok(text.includes(said), `${said} is not in the served page`);
      }
      for (const { source_url } of Object.values(law.sources).flat()) {
        if (source_url) assert.ok(html.includes(source_url), `no link to ${source_url}`);
      }
      // Hidden where no script will read it: `verify_render_swap.mjs`.
      assert.match(html, /id="benPay"/, "the served page has no box to type in");
      assert.doesNotMatch(html, /__[A-Z_]+__/, "a build slot reached the served page");
    }
  );
}

test.after(shutdown);
