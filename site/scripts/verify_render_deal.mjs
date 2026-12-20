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
import { buyerPanel, sellerPanel } from "../src/lib/view/deal.js";
import { sofiaDay } from "../src/lib/view/freshness.js";
import { COPY, HOME, t } from "../src/lib/content.js";
import { dateShort } from "../src/lib/format.js";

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
  await page.locator(".ask .homeTog input").check();
  await page.fill("#dealNet", BUYER.net);
  await page.fill("#dealBuyCommission", BUYER.commission[lang]);
}

async function typeSeller(page, { year = "2024", acquisition = "120000" } = {}) {
  await page.click(".side .segbtn >> nth=1");
  await page.fill("#dealPrice", "200000");
  await page.selectOption("#dealAcq-d", "1");
  await page.selectOption("#dealAcq-m", "6");
  await page.selectOption("#dealAcq-y", year);
  await page.fill("#dealAcqPrice", acquisition);
  await page.fill("#dealSellCommission", "2");
}

/** The receipt as drawn: every row's label, whether it cites a law, and its amount. */
const receipt = (page) =>
  page.locator(".receipt tbody tr").evaluateAll((rows) =>
    rows.map((tr) => ({
      label: (tr.querySelector("th .ln") ?? tr.querySelector("th")).innerText.trim(),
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
          const shown = await page.locator(".answer .figure strong").textContent();
          assert.equal(cents(shown), cash, "the figure over the receipt is not its last row");
          // The payment, through the annuity at the AAR the view chose.
          const sentence = await page.locator(".loan .pay").textContent();
          // The first figure in the sentence, in either language.
          const payment = /\d[\d\s.,]*/.exec(sentence)[0];
          assert.equal(cents(payment.trim()) / 100, Math.round(want.mortgage.payment), sentence);

          // One tap opens a line's basis: its sentence and a link to the act.
          await page.locator(".receipt .basis summary").first().click();
          const opened = await page
            .locator(".receipt .basis")
            .first()
            .evaluate((d) => ({
              open: d.open,
              why: d.querySelector(".why")?.innerText.trim() ?? "",
              links: [...d.querySelectorAll("a")].map((a) => a.getAttribute("href")),
            }));
          assert.equal(opened.open, true, "tapping a citation does not open it");
          assert.ok(opened.why.length > 20, "an opened basis says nothing about the line");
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
      await page.fill("#dealBuyCommission", "две");
      assert.equal(
        (await page.locator("#dealBuyCommission-note").innerText()).trim(),
        COPY.dealCommissionUnread.bg
      );
      // A rate as the page prints it, sign and all, is a rate.
      await page.fill("#dealBuyCommission", "2,5%");
      assert.equal(
        await page.locator("#dealBuyCommission").getAttribute("aria-invalid"),
        null,
        "«2,5%» copied off the page is refused as a percentage"
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/sdelka/");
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
        rows: document.querySelectorAll(".receipt tbody tr").length,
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
