#!/usr/bin/env node
/**
 * `/obezshteteniya/` in a browser: the sums `view/benefits.js` works out reach
 * the page, under the law and for the questions the reader answered.
 *
 * Which law and which months a sum takes is `verify_view_benefits.mjs`'s, and
 * the arithmetic `verify_benefits.mjs`'s. What only a browser shows is that the
 * page opens on an example and says so, that the two weeks between a printed
 * law and its first day are marked and can be answered either way, and that a
 * phone has the answer on the screen it opens on.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { COPY, needsBuild, servedText, shipped, t } from "./render-dist.mjs";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { sofiaDay } from "../src/lib/view/freshness.js";
import {
  CASES,
  EXAMPLE_PAY,
  caseDay,
  maternityPanel,
  sickPanel,
  unemploymentPanel,
} from "../src/lib/view/benefits.js";
import { dateLong, euro, periodLong, yearText } from "../src/lib/format.js";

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
  const sick = sickPanel({ ...args, daysOff: over.daysOff ?? 5 });
  const mother = maternityPanel(args);
  const out = unemploymentPanel({ ...args, ownWill: false, repeat: false, band: null });
  const months = { min: out.monthsMin, max: out.monthsMax };
  return {
    sick: [cents(sick.total)],
    parts: [cents(sick.employerPay), cents(sick.noiPay)],
    maternity: [about(mother.benefit), cents(mother.later.childCare)],
    unemployment: [about(out.benefit), say(COPY.benOutRange, lang, months)],
  };
}

for (const lang of ["bg", "en"]) {
  test(
    `${ROUTE[lang]} opens on a labelled example and answers what is typed`,
    { skip },
    async () => {
      await withApp(async (page, errors) => {
        assert.equal(await page.title(), say(COPY.benTitle, lang));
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
    const min = payroll.min_wage_gross_eur;
    // Whichever minimum is in force on the suite's day, the sentence names it.
    assert.match(await answer(page), /поне \d+,\d{2} € бруто/, `no minimum such as ${min}`);
    await page.fill("#benPay", "1000");
    await page.fill("#benDays", "0");
    assert.match(await page.innerText("#benDays-note"), /\S/);
    assert.equal(await page.locator(".answer .figure").count(), 0);
  }, ROUTE.bg);
});

test("a sum that assumes a layoff says so, and what leaving would pay", { skip }, async () => {
  // The reason is asked a screen under the sum on a phone, and somebody who
  // resigned was reading a sum three times theirs with nothing beside it.
  for (const lang of ["bg", "en"]) {
    await withApp(
      async (page) => {
        await pick(page, "unemployment");
        const assumed = await answer(page);
        await page.locator('.answer [data-jump="benEnd"]').click();
        assert.equal(await page.evaluate(() => document.activeElement?.id), "benEnd");
        await page.locator('input[name="benEnd"][value="mine"]').check();
        const [sum, months] = await figures(page);
        const said = say(COPY.benOutIfLeft, lang, {
          sum: sum.replace(`${say(COPY.benAbout, lang)} `, ""),
          n: /\d+/.exec(months)[0],
        });
        assert.ok(assumed.includes(said), `${lang}: «${said}» is not in «${assumed}»`);
        assert.ok(!(await answer(page)).includes(said), "said after the reason was picked");
      },
      ROUTE[lang],
      { viewport: { width: 360, height: 740 } }
    );
  }
});

test("a question that no longer moves the sum is not asked", { skip }, async () => {
  await withApp(async (page) => {
    await pick(page, "unemployment");
    await page.fill("#benPay", "1450");
    const asked = () =>
      page.evaluate(() => [
        document.querySelector(".more input[type=checkbox]") !== null,
        document.querySelector("#benYears") !== null,
      ]);
    assert.deepEqual(await asked(), [true, true]);
    await page.selectOption("#benYears", "4");
    const { duration, reduced_months } = benefits.unemployment;
    const months = (n) => say(COPY.benOutMonths, "bg", { n });
    assert.equal((await figures(page))[1], months(duration.at(-1).months));

    await page.locator(".more input[type=checkbox]").check();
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

test(
  "a printed law is marked with its day, and the one before it is a tap away",
  { skip },
  async () => {
    const law = twoLaws();
    const { effective_from: from } = law.next;
    const eve = law.effective_to;
    const mark = say(COPY.benAhead, "bg", { from: dateLong(from, "bg") });
    const max = (set) => flat(euro(set.unemployment.day_max_eur, "bg", 2));
    assert.ok(caseDay({ benefits: law, today: eve }).ahead, "the two laws are not both shown");

    await onDay(eve, law, async (page) => {
      await pick(page, "unemployment");
      await page.fill("#benPay", "3500");
      let said = await answer(page);
      assert.ok(said.includes(mark) && said.includes(max(law.next)), said);
      const when = page.locator(".when button");
      assert.deepEqual((await when.allTextContents()).map(flat), [
        flat(periodLong(eve.slice(0, 7), "bg")),
        flat(periodLong(from.slice(0, 7), "bg")),
      ]);

      await when.nth(0).click();
      said = await answer(page);
      assert.ok(!said.includes(mark) && said.includes(max(law)), said);

      // A leave that begins under the old law still reaches the new amount.
      await pick(page, "maternity");
      said = await answer(page);
      for (const set of [law, law.next]) {
        assert.ok(said.includes(flat(euro(set.maternity.child_care_month_eur, "bg", 2))), said);
      }
    });

    await onDay(from, law, async (page) => {
      await pick(page, "unemployment");
      await page.fill("#benPay", "3500");
      const said = await answer(page);
      assert.ok(!said.includes(mark), "the mark outlived the day it names");
      assert.ok(said.includes(max(law.next)), said);
      assert.equal(await page.locator(".when").count(), 0, "still asks which of two laws");
    });
  }
);

test("amounts whose year is over are called that year's", { skip }, async () => {
  const { next: _, ...alone } = benefits;
  const year = alone.effective_year;
  await onDay(`${year + 1}-01-02`, alone, async (page) => {
    const lag = say(COPY.benLag, "bg", { year: yearText(year), now: yearText(year + 1) });
    assert.ok((await answer(page)).includes(lag));
  });
});

test(
  "the answer is on the screen the page opens on, before the finer questions",
  { skip },
  async () => {
    for (const [width, height, lang] of [
      [360, 740, "bg"],
      [360, 740, "en"],
      [390, 844, "bg"],
      [390, 844, "en"],
      [1440, 900, "bg"],
      [1440, 900, "en"],
    ]) {
      await withApp(
        async (page) => {
          for (const kind of CASES) {
            await pick(page, kind);
            const box = await page.evaluate(async () => {
              // The tab bar leaves while a box is typed in and slides back after:
              // caught on its way, it covers less than it does a moment later.
              await document.fonts.ready;
              await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));
              const at = (sel) => document.querySelector(sel).getBoundingClientRect();
              const bar = [...document.querySelectorAll("nav")]
                .map((nav) => nav.getBoundingClientRect())
                .find((r) => r.top > innerHeight / 2 && r.height > 0);
              return {
                ask: at(".ask").bottom,
                answer: at(".answer").top,
                figures: at(".answer .figures").bottom,
                more: at(".more").top,
                fold: bar?.top ?? innerHeight,
                wide: document.documentElement.scrollWidth - innerWidth,
              };
            });
            const where = `${lang}, ${kind} at ${width}`;
            assert.ok(box.figures <= box.fold, `${where}: the answer is under the fold`);
            assert.equal(box.wide <= 0, true, `${where}: the page scrolls sideways`);
            if (width < 800) {
              assert.ok(box.ask <= box.answer && box.answer < box.more, `${where}: out of order`);
              // The question the sum turns on is a screen under it, so the
              // answer is the way there.
              if (kind !== "maternity") {
                const to = kind === "sick" ? "benDays" : "benYears";
                await page.locator(`.answer [data-jump=${to}]`).click();
                await page.waitForTimeout(100);
                assert.equal(await page.evaluate(() => document.activeElement?.id), to, where);
                await page.evaluate(() => scrollTo(0, 0));
              }
            } else {
              // One card to look at, so nothing may open between its halves.
              assert.ok(
                Math.abs(box.ask - box.more) < 1,
                `${where}: a gap in the questions ${JSON.stringify(box)}`
              );
            }
          }
        },
        ROUTE[lang],
        { viewport: { width, height } }
      );
    }
  }
);

for (const lang of ["bg", "en"]) {
  test(
    `${ROUTE[lang]} is served with its example, its rules and no field`,
    { skip: needsBuild },
    async () => {
      const html = await servedText(
        ...(lang === "en" ? ["en"] : []),
        "obezshteteniya",
        "index.html"
      );
      const text = flat(html.replace(/<[^>]*>/g, " "));
      const law = await shipped("payroll_benefits");
      // The build stands on the payload's own day, so it is marked by that day.
      const { ahead, shown } = caseDay({ benefits: law, today: "" });
      const set = law.next && shown >= law.next.effective_from ? law.next : law;
      if (ahead) {
        assert.ok(text.includes(say(COPY.benAhead, lang, { from: dateLong(ahead.from, lang) })));
      }
      for (const amount of [
        set.unemployment.day_min_eur,
        set.unemployment.day_max_eur,
        set.maternity.child_care_month_eur,
      ]) {
        assert.ok(
          text.includes(flat(euro(amount, lang, 2))),
          `${amount} is not in the served page`
        );
      }
      for (const { source_url } of Object.values(law.sources).flat()) {
        if (source_url) assert.ok(html.includes(source_url), `no link to ${source_url}`);
      }
      assert.doesNotMatch(html, /id="benPay"/, "a field nobody can use was served");
      assert.doesNotMatch(html, /__[A-Z_]+__/, "a build slot reached the served page");
    }
  );
}

test.after(shutdown);
