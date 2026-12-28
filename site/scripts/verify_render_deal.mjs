#!/usr/bin/env node
/**
 * `/sdelka/` in a browser.
 *
 * `verify_deal_costs.mjs` holds the arithmetic and `verify_view_deal.mjs` the
 * law in force on a day; what neither can see is the page between the boxes
 * and the receipt. A box bound to the wrong argument, a line the template
 * drops or a sum drawn from the wrong field computes correctly in node and
 * shows a reader a number the law does not give. So each case here types what
 * a reader types and holds the page to the view module fed the same inputs.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { published } from "./published-payload.mjs";
import {
  DEAL_EXAMPLE_BOUGHT,
  DEAL_EXAMPLE_PRICE,
  buyerPanel,
  dealExample,
  sellerExample,
  sellerPanel,
} from "../src/lib/view/deal.js";
import { sofiaDay } from "../src/lib/view/freshness.js";
import { COPY, HOME, t } from "../src/lib/content.js";
import { dateShort, euro } from "../src/lib/format.js";

/** A rendered amount back to cents, in either language («1 234,50 €», "€1,234.50"). */
const cents = (text) => {
  const bare = String(text)
    .replace(/[^\d.,−-]/g, "")
    .replace("−", "-");
  const cut = Math.max(bare.lastIndexOf(","), bare.lastIndexOf("."));
  const whole =
    cut === -1 ? bare : `${bare.slice(0, cut).replace(/[.,]/g, "")}.${bare.slice(cut + 1)}`;
  return Math.round(Number(whole) * 100);
};

const BUYER = { price: "150000", net: "2500", commission: { bg: "2,5", en: "2.5" } };

async function typeBuyer(page, lang) {
  await page.fill("#dealPrice", BUYER.price);
  await page.locator("#dealLoan").check();
  await page.fill("#dealNet", BUYER.net);
  await page.locator("#dealBroker").check();
  await page.fill("#dealCommission", BUYER.commission[lang]);
}

async function typeSeller(page, { year = "2024", acquisition = "120000" } = {}) {
  await page.click(".side .segbtn >> nth=1");
  await page.fill("#dealPrice", "200000");
  await page.selectOption("#dealAcq-d", "1");
  await page.selectOption("#dealAcq-m", "6");
  await page.selectOption("#dealAcq-y", year);
  await page.fill("#dealAcqPrice", acquisition);
  await page.locator("#dealBroker").check();
  await page.fill("#dealCommission", "2");
}

/** The receipt as drawn: every row's label, whether it cites a law, and its amount. */
const receipt = (page) =>
  page.locator(".tally tbody tr").evaluateAll((rows) =>
    rows.map((tr) => ({
      label: (tr.querySelector("th .ln") ?? tr.querySelector("th")).innerText.trim(),
      plain: tr.querySelector("th .for")?.innerText.trim() ?? null,
      cited: tr.querySelector(".basis summary")?.innerText.trim() ?? null,
      amount: tr.querySelector("td")?.textContent.trim() ?? "",
    }))
  );

for (const lang of ["bg", "en"]) {
  test(
    `a typed price is a receipt that adds up to what the view computes (${lang})`,
    { skip },
    async () => {
      await withApp(
        async (page, errors) => {
          await typeBuyer(page, lang);
          const want = buyerPanel({
            price: Number(BUYER.price),
            taxValuation: null,
            transferPct: 3,
            reliefClaimed: false,
            notaryDrafts: false,
            commissionPct: 2.5,
            withLoan: true,
            netSalary: Number(BUYER.net),
            termYears: HOME.termDefaultYears,
            mortgage: published("mortgage"),
            day: sofiaDay(Date.now()),
          });
          const rows = await receipt(page);
          const lines = rows.filter((row) => row.cited !== null);
          assert.deepEqual(
            lines.map((row) => cents(row.amount)),
            want.lines.map((line) => line.cents),
            "the receipt's lines are not the lines the view priced, in its order"
          );
          for (const row of lines) {
            assert.ok(row.cited, `«${row.label}» is drawn with no legal basis under it`);
            // In words first: an article number tells a first-time buyer nothing.
            assert.ok(row.plain, `«${row.label}» does not say what it is for`);
            assert.doesNotMatch(row.plain, /чл\.|art\./, "a line's own words cite an article");
          }
          // The three sums under the lines, each against the rows above it.
          const sums = rows.filter((row) => row.cited === null).map((row) => cents(row.amount));
          const [price, costs, total, loan, cash] = sums;
          assert.equal(price, want.priceCents);
          assert.equal(
            costs,
            lines.reduce((sum, row) => sum + cents(row.amount), 0),
            "the costs row is not the sum of the lines above it"
          );
          assert.equal(total, price + costs, "price and costs do not add to the total row");
          assert.equal(loan, -want.loanCents);
          assert.equal(cash, total + loan, "the reader's own money is not the total less the loan");
          // The figure is what the deal adds to the price, and the sum under it
          // the reader's own money, each a row of the receipt beside them.
          const shown = await page.locator(".answer .figure strong").textContent();
          assert.equal(cents(shown), costs, "the figure is not the receipt's costs row");
          const own = await page.locator(".answer .also b").textContent();
          assert.equal(cents(own), cash, "the reader's own money is not the receipt's last row");
          // The payment, through the annuity at the AAR the view chose.
          const sentence = await page.locator(".loan .pay").textContent();
          // The first figure in the sentence, in either language.
          const payment = /\d[\d\s.,]*/.exec(sentence)[0];
          assert.equal(cents(payment.trim()) / 100, Math.round(want.mortgage.payment), sentence);

          // One tap opens a line's basis: its sentence and a link to the act.
          await page.locator(".tally .basis summary").first().click();
          const opened = await page
            .locator(".tally .basis")
            .first()
            .evaluate((d) => ({
              open: d.open,
              cite: d.querySelector(".cite")?.innerText.trim() ?? "",
              why: d.querySelector(".why")?.innerText.trim() ?? "",
              links: [...d.querySelectorAll("a")].map((a) => a.getAttribute("href")),
            }));
          assert.equal(opened.open, true, "tapping a citation does not open it");
          assert.ok(opened.why.length > 20, "an opened basis says nothing about the line");
          const cite = COPY.dealCiteNotary[lang];
          assert.equal(opened.cite, cite, "the tap does not open on the article");
          assert.ok(
            opened.links.length && opened.links.every((href) => href.startsWith("https://")),
            `an opened basis links to ${opened.links.join(", ") || "nothing"}`
          );
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        lang === "en" ? "/en/sdelka/" : "/sdelka/"
      );
    }
  );
}

test(
  "a seller is told the tax, the day it would be nothing, and nothing once the years are in",
  { skip },
  async () => {
    await withApp(async (page, errors) => {
      await typeSeller(page);
      const args = {
        price: 200000,
        how: "bought",
        acquisitionPrice: 120000,
        home: true,
        acquired: "2024-06-01",
        sold: sofiaDay(Date.now()),
        homesUsed: 0,
        anyUsed: 0,
        commissionPct: 2,
      };
      const taxed = sellerPanel(args);
      assert.ok(taxed.tax.taxCents > 0, "the case meant to owe tax owes none, so it tests nothing");
      const rows = await receipt(page);
      const tax = rows.find((row) => row.label === COPY.dealLnIncomeTax.bg);
      assert.ok(tax, "a taxed sale draws no income-tax line");
      assert.equal(cents(tax.amount), -taxed.tax.taxCents);
      const kept = await page.locator(".answer .figure strong").textContent();
      assert.equal(cents(kept), taxed.keptCents);
      const said = (await page.locator(".answer .said").textContent()).replace(/\s+/g, " ");
      assert.ok(
        said.includes(dateShort(taxed.taxFreeFrom, "bg")),
        `the sentence does not name ${taxed.taxFreeFrom}, the first day the same sale is free: «${said}»`
      );

      // Bought in 2020: a home held over three years. The line stays, at
      // zero, so the receipt still says which article settled the tax.
      await page.selectOption("#dealAcq-y", "2020");
      const exempt = sellerPanel({ ...args, acquired: "2020-06-01" });
      assert.equal(exempt.exemption, "a");
      const after = (await receipt(page)).find((row) => row.label === COPY.dealLnIncomeTax.bg);
      assert.equal(after && cents(after.amount), 0, "an exempt sale is still taxed on the receipt");
      assert.equal(
        cents(await page.locator(".answer .figure strong").textContent()),
        exempt.keptCents
      );
      assert.equal(
        (await page.locator(".answer .said").textContent()).replace(/\s+/g, " ").trim(),
        t(COPY.dealSaleExemptA, "bg", { n: 3 })
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/sdelka/");
  }
);

test(
  "whoever sells an inherited home is told there is no tax and asked for nothing else",
  { skip },
  async () => {
    await withApp(async (page, errors) => {
      await page.click("#sell");
      await page.fill("#dealPrice", "200000");
      await page.check('input[name="dealHow"][value="inherited"]');
      assert.equal(await page.locator("#dealAcq-y, #dealAcqPrice, #dealHomesUsed").count(), 0);
      assert.equal(cents(await page.locator(".answer .figure strong").textContent()), 20000000);
      assert.match(await page.locator(".answer .said").innerText(), /^Данък няма/);
      // A gift is another rule, and the page says it does not work it out.
      await page.check('input[name="dealHow"][value="other"]');
      assert.equal(await page.locator(".answer .figure").count(), 0);
      assert.match(await page.locator(".answer .said").innerText(), /не смята/);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/sdelka/");
  }
);

test("each side opens on a labelled example that gives way to a price", { skip }, async () => {
  // P7 keeps the box empty, so what stands beside it is said to be an example
  // and names the prices it is worked at; the first digit is the reader's.
  await withApp(async (page, errors) => {
    const today = sofiaDay(Date.now());
    const eg = page.locator(".answer .eg");
    const figure = page.locator(".answer .figure strong");
    assert.equal(await page.inputValue("#dealPrice"), "");
    const named = async () => (await eg.innerText()).replace(/\s+/g, " ");
    assert.match(await named(), /^Пример: цена 150 000 €\. Напиши/);
    assert.equal(cents(await figure.textContent()), dealExample(today).costsCents);
    // It moves with the boxes that are filled: a loan is a bigger deal to pay for.
    await page.locator("#dealLoan").check();
    assert.ok(cents(await figure.textContent()) > dealExample(today).costsCents);

    await page.click(".side .segbtn >> nth=1");
    assert.match(
      await named(),
      /^Пример: имот, купен за 100 000 € и продаден за 150 000 €\. Напиши/
    );
    const sold = sellerPanel(
      sellerExample({
        price: DEAL_EXAMPLE_PRICE,
        how: "bought",
        acquisitionPrice: null,
        home: true,
        acquired: "",
        sold: today,
        homesUsed: 0,
        anyUsed: 0,
        commissionPct: null,
      })
    );
    // By hand: 10% of the 90% the law taxes of a 50 000 € gain is 4 500 €.
    assert.equal(sold.tax.taxCents, 450000);
    assert.equal(sold.tax.gainCents, (DEAL_EXAMPLE_PRICE - DEAL_EXAMPLE_BOUGHT) * 100);
    assert.equal(cents(await figure.textContent()), sold.keptCents);

    // A price alone is not a sale the law can place, so the figure is what is
    // kept once the years are in, and says so, over the tax until then.
    await page.fill("#dealPrice", "200000");
    assert.equal(await eg.count(), 0, "the example is still labelled over the reader's price");
    assert.equal(cents(await figure.textContent()), 200000 * 100);
    const kept = async () => (await page.locator(".answer .figure .k").innerText()).trim();
    assert.match(await kept(), /повече от 3 години$/);
    assert.match(await page.locator(".answer .said").innerText(), /90\s€ на всеки 1000\s€/);
    await page.locator(".ask .homeTog.toggle input").uncheck();
    assert.match(await kept(), /повече от 5 години$/);

    // A zero is asked about under its box, and the example stays beside it.
    await page.fill("#dealPrice", "0");
    assert.equal(await page.locator("#dealPrice-note").count(), 1, "a price of 0 asks nothing");
    assert.match(await named(), /^Пример: /);
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/sdelka/");
});

test(
  "own money and a broker are asked for beside the price, and the answer says both",
  { skip },
  async () => {
    await withApp(async (page, errors) => {
      const flat = (text) => text.replace(/\s+/g, " ").trim();
      const args = {
        price: 150000,
        taxValuation: null,
        transferPct: 3,
        reliefClaimed: false,
        notaryDrafts: false,
        commissionPct: null,
        withLoan: true,
        netSalary: null,
        termYears: HOME.termDefaultYears,
        mortgage: published("mortgage"),
        day: sofiaDay(Date.now()),
      };
      await page.fill("#dealPrice", "150000");
      const top = () => page.locator(".answer .figure .k").innerText().then(flat);
      assert.match(await top(), new RegExp(COPY.dealNoBroker.bg));
      // Ticked beside the price, and a commission nobody typed is in no sum.
      await page.locator(".ask #dealBroker").check();
      assert.match(await top(), new RegExp(COPY.dealNoBroker.bg));
      await page.fill("#dealCommission", "3");
      assert.match(await top(), new RegExp(COPY.dealPlusBroker.bg));
      await page.locator("#dealBroker").uncheck();
      assert.match(await top(), new RegExp(COPY.dealNoBroker.bg));
      const priced = buyerPanel({ ...args, withLoan: false });
      assert.equal(
        cents(await page.locator(".answer .figure strong").textContent()),
        priced.costsCents,
        "the commission stayed after its broker"
      );

      await page.locator("#dealLoan").check();
      const said = () => page.locator(".answer .said").innerText().then(flat);
      const own = () => page.locator(".answer .also b").textContent().then(cents);
      assert.match(await said(), /най-големия кредит/);
      await page.fill("#dealOwn", "60000");
      const typed = buyerPanel({ ...args, ownMoney: 60000 });
      assert.match(await said(), /^Кредитът е 90 000 €, или 60% от цената\.$/);
      assert.equal(await own(), typed.cashCents);

      // Less than a bank may take is worked as the least it may, said by the box.
      await page.fill("#dealOwn", "1000");
      const { ownShort } = buyerPanel({ ...args, ownMoney: 1000 });
      assert.equal(
        flat(await page.locator("#dealOwn-note").innerText()),
        flat(t(COPY.dealOwnShort, "bg", { m: euro(ownShort, "bg") }))
      );
      assert.equal(await own(), buyerPanel(args).cashCents);

      await page.fill("#dealOwn", "150000");
      assert.equal(await said(), COPY.dealOwnCovers.bg);
      assert.equal(await page.locator(".answer .loan").count(), 0, "a payment on no loan");
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/sdelka/");
  }
);

test("a commission stays when the side is switched, and is said to be off", { skip }, async () => {
  // Until the dates are in there is no receipt, so the words under the figure
  // are the only place a seller learns whether the broker is paid out of it.
  for (const [path, lang] of [
    ["/sdelka/", "bg"],
    ["/en/sdelka/", "en"],
  ]) {
    await withApp(async (page, errors) => {
      const flat = (text) => text.replace(/\s+/g, " ").trim();
      const top = () => page.locator(".answer .figure .k").innerText().then(flat);
      const figure = () => page.locator(".answer .figure strong").textContent().then(cents);
      await page.fill("#dealPrice", "150000");
      await page.locator("#dealBroker").check();
      await page.fill("#dealCommission", "3");
      await page.click("#sell");
      assert.equal(await page.inputValue("#dealCommission"), "3", "the box went, the tick stayed");
      assert.equal(await figure(), 145500 * 100);
      const off = flat(t(COPY.dealSellFreeBroker, lang, { m: euro(4500, lang) }));
      assert.ok((await top()).includes(off), `${await top()} does not say what is off it`);
      await page.fill("#dealCommission", "");
      assert.equal(await figure(), 150000 * 100);
      const none = flat(COPY.dealSellNoBroker[lang]);
      assert.ok((await top()).includes(none), `${await top()} does not say what is left out`);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, path);
  }
});

test("a seller's last box is typed into beside the answer on a desk", { skip }, async () => {
  await withApp(
    async (page) => {
      await typeSeller(page);
      for (const box of ["#dealAcqPrice", "#dealAnyUsed"]) {
        await page.locator(box).evaluate((el) => el.scrollIntoView({ block: "end" }));
        const figure = await page.locator(".answer .figure").boundingBox();
        const bars = await page.locator("nav.sub").boundingBox();
        assert.ok(
          figure.y >= bars.y + bars.height && figure.y + figure.height <= 720,
          `the answer is at ${Math.round(figure.y)} with ${box} at the foot of the window`
        );
      }
    },
    "/sdelka/",
    { viewport: { width: 1280, height: 720 } }
  );
});

test(
  "an amount the page cannot read is named under its box, and nothing is priced from it",
  { skip },
  async () => {
    // A price in leva would be priced as euro, 1.96 times over, if the parser
    // took the digits and dropped the unit; the box says so instead.
    await withApp(async (page, errors) => {
      await page.fill("#dealPrice", "150000 лв.");
      await assert.doesNotReject(
        page.locator("#dealPrice-note").waitFor({ state: "visible", timeout: 2000 })
      );
      assert.equal(
        (await page.locator("#dealPrice-note").innerText()).trim(),
        COPY.fieldNotNumber.bg
      );
      assert.equal(await page.locator("#dealPrice").getAttribute("aria-invalid"), "true");
      assert.equal(await page.locator(".answer .figure").count(), 0, "an unread price was priced");

      await page.fill("#dealPrice", "150000");
      await page.locator("#dealBroker").check();
      await page.fill("#dealCommission", "две");
      assert.equal(
        (await page.locator("#dealCommission-note").innerText()).trim(),
        COPY.commissionUnread.bg
      );
      // A rate as the page prints it, sign and all, is a rate.
      await page.fill("#dealCommission", "2,5%");
      assert.equal(
        await page.locator("#dealCommission").getAttribute("aria-invalid"),
        null,
        "«2,5%» copied off the page is refused as a percentage"
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/sdelka/");
  }
);

test(
  "without a published rate the page keeps the loan and prints no payment",
  { skip },
  async () => {
    for (const [path, lang] of [
      ["/sdelka/", "bg"],
      ["/en/sdelka/", "en"],
    ]) {
      await withApp(
        async (page) => {
          await typeBuyer(page, lang);
          const said = await page.locator(".answer .loan p").allTextContents();
          assert.equal(said[0].trim(), COPY.dealRateOffline[lang]);
          assert.doesNotMatch(said.join(" "), /€|NaN|—/, "a payment at a rate nobody published");
          const loan = (await receipt(page)).find((row) => row.label === COPY.dealRowLoan[lang]);
          assert.ok(
            cents(loan.amount) !== 0,
            "the loan is the price's and БНБ's, and went with it"
          );
        },
        path,
        {},
        (page) => page.route("**/data/published/mortgage.json", (r) => r.fulfill({ status: 404 }))
      );
    }
  }
);

test("a filled page scrolls sideways on no phone, on either side", { skip }, async () => {
  for (const path of ["/sdelka/", "/en/sdelka/"]) {
    await withApp(
      async (page, errors) => {
        const lang = path.startsWith("/en/") ? "en" : "bg";
        const wide = () =>
          page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth
          );
        await typeBuyer(page, lang);
        for (const d of await page.locator("details").all())
          await d.evaluate((el) => (el.open = true));
        assert.equal(await wide(), 0, `${path} scrolls sideways with a buyer's receipt open`);
        await typeSeller(page);
        assert.equal(await wide(), 0, `${path} scrolls sideways with a seller's receipt open`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      { viewport: { width: 360, height: 740 } }
    );
  }
});

test("the longest month of the year is whole on the narrowest phone", { skip }, async () => {
  for (const path of ["/sdelka/", "/en/sdelka/"]) {
    await withApp(
      async (page) => {
        const [drawn, whole] = await page.locator("#dealDay-m").evaluate((el) => {
          const now = el.offsetWidth;
          el.style.cssText = "flex: none; width: max-content";
          return [now, el.offsetWidth];
        });
        assert.ok(drawn >= whole, `${path}: the month has ${drawn}px of the ${whole}px it needs`);
      },
      path,
      { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true }
    );
  }
});

test("the longest receipt prints on one sheet, and the working after it", { skip }, async () => {
  // A4 inside Chrome's default 10 mm margins. The case is the longest the page
  // draws: a loan, an agent, the notary's draft and the 2027 relief, so fifteen
  // rows and eight acts.
  const SHEET = {
    format: "A4",
    margin: { top: "10mm", right: "10mm", bottom: "10mm", left: "10mm" },
  };
  const sheets = (pdf) => (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  await withApp(
    async (page, errors) => {
      await typeBuyer(page, "bg");
      await page.selectOption("#dealDay-y", String(Number(sofiaDay(Date.now()).slice(0, 4)) + 1));
      await page.locator(".more .homeTog input").nth(1).check();
      const relief = page.locator(".more .homeTog input").nth(2);
      if (await relief.count()) await relief.check();
      await page.emulateMedia({ media: "print" });
      await page.waitForTimeout(250);

      const printed = await page.evaluate(() => ({
        rows: document.querySelectorAll(".tally tbody tr").length,
        breaks: getComputedStyle(document.querySelector(".method")).breakBefore,
        method: document.querySelector("#how-computed > :not(summary)").checkVisibility({
          contentVisibilityAuto: true,
        }),
        urls: [...document.querySelectorAll(".cited li")].map((li) => ({
          href: li.querySelector("a").href,
          shown: li.querySelector(".url").innerText.trim(),
        })),
      }));
      assert.ok(
        printed.rows >= 14,
        `the longest case drew ${printed.rows} rows, so it is not the longest`
      );
      assert.equal(printed.breaks, "page", "the method does not start a sheet of its own");
      assert.equal(printed.method, true, "the method does not print, so the working is off paper");
      for (const { href, shown } of printed.urls) {
        assert.equal(shown, decodeURI(href), `a cited text prints «${shown}» for ${href}`);
        assert.ok(!shown.includes("%"), `«${shown}» is an address nobody can type off a sheet`);
      }

      assert.ok(sheets(await page.pdf(SHEET)) > 1, "the method and the footer printed nowhere");
      await page.addStyleTag({ content: ".method, footer.site { display: none !important; }" });
      assert.equal(sheets(await page.pdf(SHEET)), 1, "the receipt runs onto a second sheet");
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/sdelka/",
    { viewport: { width: 718, height: 1047 } }
  );
});

test.after(shutdown);
