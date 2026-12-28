#!/usr/bin/env node
/**
 * `/honorar/` in a browser: one amount, three contracts, and beside each what
 * it insures the person for.
 *
 * The arithmetic is `verify_taxback.mjs`'s and the pair of laws it runs on
 * `verify_view_contracts.mjs`'s. What only a page shows is that the example is
 * called one, that each card says what its own contract states, that a case the
 * acts leave open prints a sentence and no figure, and that the mark of a law
 * ahead goes on the day it names.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { COPY, needsBuild, servedText, shipped, t } from "./render-dist.mjs";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { sofiaDay } from "../src/lib/view/freshness.js";
import {
  CONTRACT_TERMS,
  contractAnswers,
  contractReceipt,
  contractRules,
  EXAMPLE_AMOUNT,
  keptGross,
} from "../src/lib/view/contracts.js";
import { amountText, dateLong, euro, euroSpan, moneyExact, number } from "../src/lib/format.js";

const rules = needsBuild ? null : await shipped("payroll_tax_rules");
const payroll = needsBuild ? null : await shipped("payroll");
const ROUTE = { bg: "/honorar/", en: "/en/honorar/" };
const KEYS = ["salary", "civil", "self"];
const flat = (text) => String(text).replace(/\s+/g, " ").trim();
const say = (copy, lang, args = {}) => flat(t(copy, lang, args));
const law = (day = sofiaDay(Date.now())) => contractRules({ rules, payroll, today: day });

const card = (page, key) => page.locator(`[data-contract=${key}]`);
const cards = (page) =>
  Promise.all(KEYS.map((key) => card(page, key).locator("[data-answer]").allTextContents())).then(
    (all) => all.map(([figure]) => (figure === undefined ? null : flat(figure)))
  );
const stands = (page, key) => card(page, key).locator(".stands").textContent().then(flat);
const lead = (page) => page.locator(".head .lead > :not(.sr)").textContent().then(flat);
/** What a screen reader is told when an amount is typed: each name, then its answer. */
const spoken = (page) => page.locator("[aria-live] [data-spoken]").textContent().then(flat);

const spanOf = (one, field, lang) => euroSpan(one.low[field], one.high[field], lang);
const costOf = ({ cost }, lang) => euroSpan(cost.low, cost.high, lang);

/** The three figures for an amount, as the page prints them. */
function expected(amount, lang, day, basis = "gross") {
  const { salary, civil, self } = contractAnswers(amount, law(day), basis);
  const keep = (one) => (one.from || one.owed ? null : flat(spanOf(one, "onHand", lang)));
  return [salary, civil, self].map(keep);
}
/** The box asks the gross of a contract until this is pressed. */
const askCost = (page) => page.locator(".box .seg button").nth(1).click();

const onDay = (day, fn) =>
  withApp(fn, ROUTE.bg, {}, (page) => page.clock.setFixedTime(new Date(`${day}T10:00:00Z`)));

for (const lang of ["bg", "en"]) {
  test(`${ROUTE[lang]} opens on a labelled example and answers a sum`, { skip }, async () => {
    await withApp(async (page, errors) => {
      assert.equal(await page.title(), say(COPY.ctrTitle, lang, { year: law().year }));
      assert.equal(await page.inputValue("#ctrCost"), "", "an amount nobody typed is in the box");
      const costs = (n) => costOf(contractAnswers(n, law(), "gross"), lang);
      assert.equal(
        await lead(page),
        `${say(COPY.ctrExampleGross, lang, { gross: euro(EXAMPLE_AMOUNT, lang), cost: costs(EXAMPLE_AMOUNT) })} ${COPY.ctrEgYours[lang]}`
      );
      assert.deepEqual(await cards(page), expected(EXAMPLE_AMOUNT, lang));

      await page.fill("#ctrCost", "2400");
      assert.equal(await lead(page), say(COPY.ctrYoursGross, lang, { cost: costs(2400) }));
      assert.deepEqual(await cards(page), expected(2400, lang));
      const names = [COPY.ctrSalaryK, COPY.ctrCivilK, COPY.ctrSelfK].map((k) => k[lang]);
      assert.equal(
        await spoken(page),
        expected(2400, lang)
          .map((sum, i) => `${names[i]}: ${sum} ${COPY.salBasisNet[lang]}.`)
          .join(" ")
      );

      // The receipt under the fold ends on the figure of its own card.
      await page.locator(".folds summary").first().click();
      const last = await page.locator(".receipt tbody tr:last-child td").allTextContents();
      const { cost, salary, civil, self } = contractAnswers(2400, law(), "gross");
      assert.deepEqual(
        last.map(flat),
        [salary.high, civil.low, self.low].map((one) =>
          number(contractReceipt(cost.low, one).keep, 2, lang)
        )
      );

      // The same digits as the whole cost are a smaller salary, and a known fee.
      await askCost(page);
      assert.equal(await lead(page), say(COPY.ctrYours, lang, { cost: euro(2400, lang) }));
      assert.deepEqual(await cards(page), expected(2400, lang, undefined, "cost"));
      assert.deepEqual(errors, []);
    }, ROUTE[lang]);
  });
}

test("an amount the acts settle by something else gets words and no figure", { skip }, async () => {
  await withApp(async (page) => {
    // Under both floors on either side of the switch, and above what a
    // self-employed person owes. Each line is named on the side that was typed.
    await page.fill("#ctrCost", "600");
    const typed = contractAnswers(600, law(), "gross");
    assert.deepEqual((await cards(page)).slice(0, 2), [null, null]);
    assert.deepEqual(
      [await stands(page, "salary"), await stands(page, "civil")],
      [
        say(COPY.ctrSalaryFromGross, "bg", { from: moneyExact(typed.salary.from, "bg") }),
        say(COPY.ctrCivilFromGross, "bg", { from: euro(typed.civil.from, "bg") }),
      ]
    );

    await askCost(page);
    const { salary, civil } = contractAnswers(700, law());
    await page.fill("#ctrCost", "700");
    assert.deepEqual((await cards(page)).slice(0, 2), [null, null]);
    // No contract to state a sum or to insure anybody by.
    assert.equal(await page.locator("[data-contract] dl").count(), 1);
    assert.equal(
      await stands(page, "salary"),
      say(COPY.ctrSalaryFrom, "bg", { from: euro(salary.from, "bg") })
    );
    assert.equal(
      await stands(page, "civil"),
      say(COPY.ctrCivilFrom, "bg", { from: euro(civil.from, "bg") })
    );

    await page.fill("#ctrCost", "150");
    const { self } = contractAnswers(150, law());
    assert.deepEqual(await cards(page), [null, null, null]);
    assert.equal(
      await stands(page, "self"),
      say(COPY.ctrSelfOwed, "bg", { owed: euro(self.owed, "bg") })
    );
    assert.equal(await page.locator(".receipt").count(), 0, "a receipt with no column");

    await page.fill("#ctrCost", "хиляда");
    assert.equal(flat(await page.innerText("#ctrCost-note")), say(COPY.fieldNotNumber, "bg"));
    assert.deepEqual(
      await cards(page),
      expected(EXAMPLE_AMOUNT, "bg", undefined, "cost"),
      "and no example either"
    );
  }, ROUTE.bg);
});

test(
  "each contract says what it states and insures, and only a salary insures all",
  { skip },
  async () => {
    await withApp(async (page) => {
      const answers = contractAnswers(EXAMPLE_AMOUNT, law(), "gross");
      const { civil: fee, selfWithSickness } = answers;
      const says = async (key) =>
        Object.fromEntries(
          await card(page, key)
            .locator("dl > div")
            .evaluateAll((all) =>
              all.map((div) =>
                [...div.children].map((el) => el.textContent.replace(/\s+/g, " ").trim())
              )
            )
        );
      const [sick, jobless, leave] = [COPY.ctrSickK, COPY.ctrJoblessK, COPY.ctrLeaveK].map(
        (c) => c.bg
      );
      const [yes, no] = [COPY.ctrInsured.bg, COPY.ctrNotInsured.bg];
      // A fee that costs the company the same is written as a larger sum.
      const states = (sum) => say(COPY.ctrPensionOn, "bg", { base: sum });
      const salary = await says("salary");
      assert.equal(salary[COPY.ctrStatesK.bg], states(euro(EXAMPLE_AMOUNT, "bg")));
      assert.deepEqual(
        [salary[sick], salary[jobless], salary[leave]],
        [yes, yes, say(COPY.ctrLeaveYes, "bg", { n: CONTRACT_TERMS.leaveDays.days })]
      );
      const civil = await says("civil");
      assert.equal(civil[COPY.ctrStatesK.bg], states(spanOf(fee, "gross", "bg")));
      assert.deepEqual([civil[sick], civil[jobless], civil[leave]], [no, no, COPY.ctrLeaveNo.bg]);
      const own = await says("self");
      assert.equal(own[COPY.ctrFeeK.bg], states(costOf(answers, "bg")));
      assert.equal(
        own[sick],
        say(COPY.ctrSickChoice, "bg", { net: spanOf(selfWithSickness, "onHand", "bg") })
      );
      assert.deepEqual([own[jobless], own[leave]], [no, COPY.ctrLeaveNo.bg]);
    }, ROUTE.bg);
  }
);

test("rules that are not in force yet carry their day until it comes", { skip }, async () => {
  if (!rules.next) return;
  const first = rules.next.effective_from;
  const eve = new Date(Date.parse(first) - 86400000).toISOString().slice(0, 10);
  const mark = say(COPY.lawFrom, "bg", { from: dateLong(first, "bg") });
  const head = (page) => page.locator(".head").textContent().then(flat);
  await onDay(eve, async (page) => {
    assert.ok((await head(page)).includes(mark));
    assert.deepEqual(await cards(page), expected(EXAMPLE_AMOUNT, "bg", eve));
  });
  await onDay(first, async (page) => {
    assert.ok(!(await head(page)).includes(mark), "the mark outlived the day it names");
    assert.deepEqual(await cards(page), expected(EXAMPLE_AMOUNT, "bg", first));
  });
});

test("the other language opens on the amount typed in this one", { skip }, async () => {
  await withApp(async (page) => {
    await askCost(page);
    await page.fill("#ctrCost", "1800");
    await page.locator('header.site a[hreflang="en"]').click();
    await page.waitForFunction(
      () =>
        document.querySelector("#app[data-live] main.contracts") &&
        document.documentElement.lang === "en"
    );
    assert.equal(await page.inputValue("#ctrCost"), "1800");
    assert.deepEqual(await cards(page), expected(1800, "en", undefined, "cost"));
  }, ROUTE.bg);
});

test(
  "a pay kept on this device is in the box, as the gross it is asked for",
  { skip },
  async () => {
    const day = sofiaDay(Date.now());
    const opens = (record, look) =>
      withApp(look, ROUTE.bg, {}, (page) =>
        page.addInitScript((kept) => {
          if (!localStorage.getItem("vyarno_inputs")) {
            localStorage.setItem("vyarno_inputs", JSON.stringify(kept));
          }
        }, record)
      );
    const net = {
      v: 1,
      only: "pay",
      payBasis: "net",
      earnersDirty: true,
      earners: [
        { amount: 1200, raiseText: "" },
        { amount: 900, raiseText: "" },
      ],
    };
    await opens(net, async (page) => {
      const own = keptGross({ basis: "net", amounts: [1200, 900] }, payroll, day);
      assert.equal(await page.inputValue("#ctrCost"), amountText(own, "bg"));
      assert.deepEqual(await cards(page), expected(own, "bg"));
      assert.ok(flat(await page.innerText(".box")).includes(say(COPY.keptOne, "bg")));

      // Tried out here and written nowhere.
      await page.fill("#ctrCost", "3000");
      assert.ok(!flat(await page.innerText(".box")).includes(say(COPY.keptOne, "bg")));
      const still = await page.evaluate(() => JSON.parse(localStorage.getItem("vyarno_inputs")));
      assert.deepEqual([still.payBasis, still.earners.map((e) => e.amount)], ["net", [1200, 900]]);
    });
    // Deleted on another page of the site, it leaves this one too.
    await opens(net, async (page) => {
      assert.notEqual(await page.inputValue("#ctrCost"), "");
      await page.evaluate(() => {
        localStorage.removeItem("vyarno_inputs");
        dispatchEvent(new StorageEvent("storage", { key: "vyarno_inputs" }));
      });
      await page.waitForTimeout(100);
      assert.equal(await page.inputValue("#ctrCost"), "");
      assert.match(await page.innerText(".lead"), /Пример/, "a deleted pay is still answered");
    });
  }
);

test(
  "the three figures share the first screen, side by side on a desk, and no width scrolls",
  { skip },
  async () => {
    for (const [width, height, lang] of [
      [360, 740, "bg"],
      [360, 740, "en"],
      [390, 844, "bg"],
      [390, 844, "en"],
      [1024, 768, "bg"],
      [1280, 800, "en"],
      [1440, 900, "bg"],
    ]) {
      await withApp(
        async (page) => {
          await page.fill("#ctrCost", "12500");
          await page.locator("#ctrCost").blur();
          const box = await page.evaluate(async () => {
            // The tab bar leaves while a box is typed in and slides back after.
            await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));
            const bar = [...document.querySelectorAll("nav")]
              .map((nav) => nav.getBoundingClientRect())
              .find((r) => r.top > innerHeight / 2 && r.height > 0);
            const fold = bar?.top ?? innerHeight;
            // Drawn once at any width: in the cards, or in the lines over them.
            const drawn = [...document.querySelectorAll("[data-answer]")].filter(
              (el) => el.getClientRects().length
            );
            const all = drawn.map((el) => el.getBoundingClientRect());
            return {
              says: drawn.map((el) => el.textContent.replace(/\s+/g, " ").trim()),
              below: all.filter((r) => r.bottom > fold).length,
              tops: new Set(all.map((r) => Math.round(r.top))).size,
              // The nth fact of each card, by where it starts.
              uneven: [...document.querySelectorAll("[data-contract=self] [data-row]")]
                .map((el) => el.dataset.row)
                .filter((row) => {
                  const same = [...document.querySelectorAll(`[data-row=${row}]`)];
                  return (
                    new Set(same.map((el) => Math.round(el.getBoundingClientRect().top))).size > 1
                  );
                }),
              spill: [...document.querySelectorAll("[data-contract]")].some(
                (li) => li.scrollWidth > li.clientWidth
              ),
            };
          });
          assert.deepEqual(box.says, expected(12500, lang), `at ${width} in ${lang}`);
          assert.equal(box.below, 0, `figures under the first screen at ${width} in ${lang}`);
          assert.equal(box.tops, width > 900 ? 1 : 3, `at ${width}`);
          assert.equal(box.spill, false, `a figure leaves its card at ${width}`);
          if (width > 900) assert.deepEqual(box.uneven, [], `facts out of line at ${width}`);
          await page.evaluate(() =>
            document.querySelectorAll("main details").forEach((d) => (d.open = true))
          );
          const over = await page.evaluate(() => {
            // The receipt's scroll box is for large text; at this size it fits.
            const receipt = document.querySelector(".scroll");
            return [
              document.documentElement.scrollWidth - innerWidth,
              receipt.scrollWidth - receipt.clientWidth,
            ];
          });
          assert.ok(Math.max(...over) <= 0, `${over}px too wide at ${width}`);
        },
        ROUTE[lang],
        { viewport: { width, height } }
      );
    }
  }
);

for (const lang of ["bg", "en"]) {
  test(`${ROUTE[lang]} is served with its example and its acts`, { skip: needsBuild }, async () => {
    const html = await servedText(...(lang === "en" ? ["en"] : []), "honorar", "index.html");
    const text = flat(html.replace(/<[^>]*>/g, " "));
    for (const figure of expected(EXAMPLE_AMOUNT, lang, "")) {
      assert.ok(text.includes(figure), `${figure} is not in the served page`);
    }
    for (const { source_url } of rules.sources) {
      assert.ok(html.includes(source_url), `no link to ${source_url}`);
    }
    // Hidden where no script will read it: `verify_render_swap.mjs`.
    assert.match(html, /id="ctrCost"/, "the served page has no box to type in");
    assert.doesNotMatch(html, /__[A-Z_]+__/, "a build slot reached the served page");
  });
}

test.after(shutdown);
