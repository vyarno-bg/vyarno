/**
 * What the site becomes on paper.
 *
 * Print is the one medium nothing else in this repository looks at, and its
 * failure mode is the worst available: silently wrong, on a format a reader
 * takes into a meeting. Every assertion here is made under
 * `emulateMedia({media: "print"})` against the built page, so it measures what
 * a printer receives rather than what `print.css` declares.
 *
 * The rule the file exists for is `P9`: verifiability scales down and never
 * away. Paper CAN carry a link, so on paper every source address is printed —
 * and a printed Вярно page that cannot be checked has lost the argument it
 * exists to make.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { COPY } from "../src/lib/content.js";
import { openRows, searchPrices, shutdown, skip, withApp } from "./render-harness.mjs";

/** Put the page into print media and let the styles settle. */
async function printing(page) {
  await page.emulateMedia({ media: "print" });
  // 250 ms, not 120: `tokens.css` declares `transition: background 0.2s,
  // color 0.2s` on `body`, and an assertion that runs inside that 200 ms
  // window reads a colour value interpolated between the two states — a
  // value the test would then pin into a sentinel with a number that varies
  // by runner. The only suite that exposed this was the dark-theme one,
  // but every other suite that calls `printing()` runs the same transition
  // path on a fresh page-load, so the wait lives here rather than at the
  // call site.
  await page.waitForTimeout(250);
  // And for `print.js`, which picks the links that print their address when the
  // medium changes. The browser reports that change just before a frame, which on
  // a busy machine is later than any wait written here.
  await page.evaluate(
    () => new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)))
  );
}

/** `/sdelka/` with a price and a loan, so the receipt and its rate line are drawn. */
async function priceDeal(page) {
  await page.locator("#dealPrice").fill("150000");
  await page
    .locator("main.deal label.homeTog", { hasText: /ипотечен|mortgage/ })
    .locator("input")
    .check();
  await page.waitForTimeout(300);
}

/** `/credit/` with a loan, a pay and a price, so every part of the answer is drawn. */
async function priceLoan(page) {
  await page.locator("#crAmount").fill("100000");
  await page.locator("#crNet").fill("1200");
  await page.locator("#crPrice").fill("110000");
  await page.waitForTimeout(300);
}

test("a page printed in the dark theme comes out on a light ground", { skip }, async () => {
  // A dark theme printed is a full-bleed black rectangle per sheet: unreadable
  // on a monochrome laser, most of a cartridge on anything else, and the reader
  // who chose it chose it for a screen. The dark block is gated with `@media
  // screen` in `tokens.css` rather than restated in `print.css`, so what this
  // measures is that the light palette is what remains in effect.
  //
  // Measured as luminance rather than as a hex value: the assertion is that
  // paper is light, and pinning the exact colour would go red on any retune of
  // a palette `verify_contrast.mjs` already governs.
  //
  // **Switch to print media BEFORE setting `data-theme="dark"`.** `body` in
  // `tokens.css` carries `transition: background 0.2s, color 0.2s`, and
  // applying dark first then print sets `--paper` from `#10140f` to `#fff`
  // mid-transition; the 120 ms wait then lands on an interpolated colour
  // (RGB ≈ 240..255 across all channels) that varies by runner and trip the
  // `> 0.9` luminance threshold. Going print-first means `data-theme="dark"`
  // changes `--paper` only under `@media screen`, which is inactive in print
  // media, so `body { background: var(--paper) }` resolves to `#fff` either
  // way and no transition runs.
  await withApp(async (page, errors) => {
    await printing(page);
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    const screen = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--paper").trim()
    );
    const paper = await page.evaluate(() => {
      const rgb = getComputedStyle(document.body)
        .backgroundColor.match(/[\d.]+/g)
        .map(Number);
      return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
    });
    assert.ok(
      paper > 0.9,
      `the dark theme prints a ground of luminance ${paper.toFixed(2)} (screen --paper is ${screen})`
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test(
  "what is drawn in a ground keeps its colour, and no reading leaves its plot",
  { skip },
  async () => {
    // A printer drops backgrounds unless told: a bar is then white on white, a key
    // names two lines by no colour, a button's pale words stand on nothing. And
    // Chromium put the rule on the point being read across the first sheet's
    // title, off a plot two sheets on.
    for (const path of ["/", "/how/", "/market/", "/market/sofiya/", "/credit/", "/kalendar/"]) {
      await withApp(async (page) => {
        await page.waitForLoadState("networkidle");
        await printing(page);
        const { painted, dropped, read } = await page.evaluate(() => {
          const clear = ["rgba(0, 0, 0, 0)", "rgb(255, 255, 255)"];
          const grounds = [...document.querySelectorAll("body *")]
            .filter((el) => el.checkVisibility())
            .flatMap((el) => [null, "::before"].map((part) => [el, getComputedStyle(el, part)]))
            .filter(([, s]) => s.backgroundImage !== "none" || !clear.includes(s.backgroundColor));
          return {
            painted: grounds.length,
            dropped: grounds
              .filter(([, s]) => s.getPropertyValue("-webkit-print-color-adjust") !== "exact")
              .map(([el]) => el.className),
            read: [...document.querySelectorAll(".plot > .reading")].filter((el) =>
              el.checkVisibility()
            ).length,
          };
        });
        assert.ok(painted, `${path} paints nothing on paper`);
        assert.deepEqual(dropped, [], `${path} loses these on paper`);
        assert.equal(read, 0, `${path} prints a mark on the point being read`);
      }, path);
    }
  }
);

test("every source address prints, once, at the first link to it", { skip }, async () => {
  // The links are the product. On screen «точно това число» is a click; on
  // paper it was underlined text pointing nowhere, so a printed page of sourced
  // official statistics carried no way to check a single figure. And printed
  // after every link, the calculator's thirteen division queries came out
  // three times each, 104 characters a time.
  //
  // Asserted through the rendered pseudo-element rather than through the
  // stylesheet, over the links the sheet carries, in the order it carries them.
  // Not `/sdelka/` and not `/kalendar/`, which link no address twice.
  // `/ceni/` does past the twelve months and with a row's story open, whose
  // link in words is the extract its row's link already printed.
  for (const [path, floor] of [
    ["/market/", 20],
    ["/", 20],
    ["/market/varna/", 5],
    ["/salary/", 3],
    ["/ceni/", 2],
    ["/evropa/", 6],
  ]) {
    await withApp(async (page, errors) => {
      // The served markup prints too, and mounting under it draws every link again.
      if (path !== "/") await page.waitForSelector("#app[data-live]", { state: "attached" });
      if (path === "/") await page.locator("#inSalary").fill("1850");
      if (path === "/salary/") await page.locator("#salPay").fill("1850");
      if (path === "/ceni/") {
        await searchPrices(page, "хляб");
        await page.locator("main.prices .seg button").nth(1).click();
        await page.locator("table.plist tbody.ref button.opens").click();
      }
      await printing(page);
      const r = await page.evaluate(() => {
        const shown = [...document.querySelectorAll('a[href^="http"]')]
          .filter((a) => a.checkVisibility())
          .map((a) => {
            const box = a.getClientRects()[0];
            const { content: said, position, width } = getComputedStyle(a, "::after");
            const readable = position === "static" && parseFloat(width) >= 120;
            return { href: a.getAttribute("href"), at: [box.top, box.left], said, readable };
          })
          .sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1]);
        const printed = shown.filter((a) => a.said.includes(a.href)).map((a) => a.href);
        const all = [...new Set(shown.map((a) => a.href))];
        const first = all.map((href) => shown.find((a) => a.href === href));
        return {
          links: shown.length,
          all: all.length,
          missing: all.filter((href) => !printed.includes(href)),
          twice: printed.filter((href, i) => printed.indexOf(href) !== i),
          // In a glyph's 44px, or laid over the link, it prints as a smear.
          smeared: shown.filter((a) => a.said.includes(a.href) && !a.readable).map((a) => a.href),
          late: first.filter((a) => !a.said.includes(a.href)).map((a) => a.href),
        };
      });
      assert.ok(r.all > floor, `only ${r.all} sources on ${path}: the page changed shape`);
      assert.ok(r.links > r.all, `no source on ${path} is linked twice, so nothing was tested`);
      assert.deepEqual(r.missing, [], `${path}: addresses never printed: ${r.missing.join(" ")}`);
      assert.deepEqual(r.twice, [], `${path}: addresses printed twice: ${r.twice.join(" ")}`);
      assert.deepEqual(r.smeared, [], `${path}: printed unreadable: ${r.smeared.join(" ")}`);
      assert.deepEqual(r.late, [], `${path}: printed after a link to it: ${r.late.join(" ")}`);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, path);
  }
});

test("nothing printed is wider than the sheet", { skip }, async () => {
  // On paper an element past the page box is LOST, not scrolled — there is no
  // scrollbar to reach it with. Two screen-correct rules cause it: a cell held
  // on one line so a period cannot be split from its publisher, and a table in
  // an `overflow-x: auto` box so a phone never scrolls the document sideways.
  // Both carry a printed URL now, which is the content that goes over the edge.
  //
  // Measured against the body's own box at a page-width viewport, which is what
  // the printer's page box corresponds to.
  for (const route of [
    "/",
    "/market/",
    "/how/",
    "/credit/",
    "/salary/",
    "/obezshteteniya/",
    "/sdelka/",
    "/naem-ili-pokupka/",
    "/kvadrati/",
    "/ceni/",
    "/evropa/",
    "/inflacia/",
    "/za-decata/",
    "/honorar/",
    "/vsichko/",
    "/kalendar/",
    "/posetiteli/",
  ]) {
    await withApp(
      async (page) => {
        if (route === "/salary/") await page.locator("#salPay").fill("1850");
        if (route === "/sdelka/") await priceDeal(page);
        if (route === "/credit/") await priceLoan(page);
        if (route === "/ceni/") await searchPrices(page, "хляб");
        await printing(page);
        const over = await page.evaluate(() => {
          const limit = document.body.getBoundingClientRect().right;
          const out = [];
          for (const el of document.querySelectorAll("body *")) {
            const box = el.getBoundingClientRect();
            if (box.width === 0 || box.height === 0) continue;
            if (box.right > limit + 2)
              out.push(
                `${el.tagName.toLowerCase()}.${
                  String(el.className)
                    .replace(/svelte-\S+/g, "")
                    .trim()
                    .split(/\s+/)[0] ?? ""
                } +${Math.round(box.right - limit)}px`
              );
          }
          return [...new Set(out)].slice(0, 5);
        });
        assert.deepEqual(over, [], `${route} prints past the page box: ${over.join(" | ")}`);
      },
      route,
      { viewport: { width: 794, height: 1123 } }
    );
  }
});

test("the working prints and the raw series does not", { skip }, async () => {
  // Every disclosure is closed on a printed page, so the derivations — the
  // method this project exists to publish — were absent from paper entirely.
  // They are forced open, with one exception the markup already names: a
  // `.numbers` disclosure holds the upstream's own series, 355 rows across
  // `/market/`, which is seven sheets of index values and is what the verify
  // link beside it fetches. The working is what paper is for; the dump is what
  // the URL is for.
  await withApp(
    async (page) => {
      await printing(page);
      // `checkVisibility`, not a bounding box: a subtree skipped by
      // `content-visibility` keeps its laid-out geometry for the geometry APIs,
      // so a rect here reports 3,154px for content the printer never receives.
      const r = await page.evaluate(() => {
        const shown = (sel) => {
          const d = [...document.querySelectorAll(sel)].find((x) => !x.open);
          if (!d) return null;
          const kid = d.querySelector(":scope > *:not(summary)");
          return kid ? kid.checkVisibility({ contentVisibilityAuto: true }) : null;
        };
        return { method: shown("details.method"), numbers: shown("details.numbers") };
      });
      assert.equal(
        r.method,
        true,
        "a closed method disclosure prints nothing, so the working is off the sheet"
      );
      assert.equal(
        r.numbers,
        false,
        "the raw series prints, which is seven sheets of index values"
      );
    },
    "/market/",
    { viewport: { width: 794, height: 1123 } }
  );
});

test("nothing on paper only acts, and an unmade choice prints no prompt", { skip }, async () => {
  // The printed calculator carried twenty-odd buttons that do nothing on a
  // sheet, «+ добави още един доход», the basket's «+» and the presets among
  // them, and its two unanswered selects printed «избери дейност» and «избери»
  // under their labels, as though the prompt were the answer. A button whose
  // words are content opts back in, and a choice made prints as itself:
  // the ranked list's group names, and `/salary/`'s published amounts. So does
  // the pressed half of a switch, or its question prints with no answer.
  // `/ceni/` as it opens, so its empty search box would print its hint.
  // `/credit/` priced, so its sums print and the boxes and buttons that made
  // them do not.
  for (const path of [
    "/",
    "/salary/",
    "/obezshteteniya/",
    "/market/varna/",
    "/sdelka/",
    "/naem-ili-pokupka/",
    "/kvadrati/",
    "/credit/",
    "/ceni/",
    "/evropa/",
    "/inflacia/",
    "/za-decata/",
    "/honorar/",
    "/vsichko/",
    "/kalendar/",
    "/posetiteli/",
  ]) {
    await withApp(
      async (page, errors) => {
        if (path === "/") await page.locator("#inSalary").fill("1850");
        if (path === "/salary/") await page.locator("#salPay").fill("1850");
        if (path === "/sdelka/") await priceDeal(page);
        if (path === "/credit/") await priceLoan(page);
        const onPaper = () =>
          page.evaluate(() => {
            const shown = (el) => el.checkVisibility();
            const text = (el) => el.textContent.replace(/\s+/g, " ").trim().slice(0, 40);
            return {
              acts: [
                ...document.querySelectorAll(
                  'button:not([data-prints], .segbtn[aria-pressed="true"])'
                ),
              ]
                .filter(shown)
                .map(text),
              unanswered: [...document.querySelectorAll(".seg:has(.segbtn[aria-pressed])")]
                .filter((seg) => seg.parentElement.checkVisibility())
                .filter(
                  (seg) =>
                    seg.querySelector('[aria-pressed="true"]') &&
                    ![...seg.querySelectorAll('[aria-pressed="true"]')].some(shown)
                )
                .map(text),
              content: [...document.querySelectorAll("button[data-prints]")].filter(shown).length,
              prompts: [...document.querySelectorAll("select, input, label")]
                .filter(shown)
                .filter((el) => {
                  const pick = el.tagName === "LABEL" ? el.control : el;
                  if (pick?.type === "search") return pick.value === "";
                  return pick?.tagName === "SELECT" && pick.value === "";
                })
                .map((el) => `${el.tagName.toLowerCase()} «${text(el)}»`),
              sector: document.querySelector("#sector-pick")?.checkVisibility(),
            };
          });
        await printing(page);
        const blank = await onPaper();
        assert.deepEqual(blank.acts, [], `${path}: buttons on paper: ${blank.acts.join(" | ")}`);
        assert.deepEqual(blank.unanswered, [], `${path}: switches printed with no answer`);
        assert.deepEqual(
          blank.prompts,
          [],
          `${path}: prompts on paper: ${blank.prompts.join(" | ")}`
        );
        if (path === "/ceni/") {
          const unnamed = await page.evaluate(() =>
            [...document.querySelectorAll("table.plist tbody tr[id]")]
              .filter((tr) => tr.checkVisibility() && !tr.querySelector(".nm")?.checkVisibility())
              .map((tr) => tr.id)
          );
          assert.deepEqual(unnamed, [], "a price list on paper that names no goods");
        }
        if (path === "/" || path === "/salary/" || path === "/ceni/") {
          assert.ok(blank.content > 0, `${path}: a button that is content is not on the sheet`);
        }
        if (path === "/credit/") {
          const sheet = await page.evaluate(() =>
            [".answer .figure", ".answer .tally", ".split-fig", ".meter", "#crAmount"].map(
              (sel) => document.querySelector(sel)?.checkVisibility() ?? false
            )
          );
          assert.deepEqual(
            sheet,
            [true, true, true, true, false],
            "the loan prints as its answer, receipt, split and share, without its boxes"
          );
        }
        if (path === "/") {
          await page.emulateMedia({ media: "screen" });
          const first = await page.locator("#sector-pick option").nth(1).getAttribute("value");
          await page.locator("#sector-pick").selectOption(first);
          await printing(page);
          assert.equal((await onPaper()).sector, true, "a sector chosen is not on the sheet");
        }
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      { viewport: { width: 794, height: 1123 } }
    );
  }
});

test("the footer prints whose data it is, and none of its lists of pages", { skip }, async () => {
  for (const [path, credit] of [
    ["/", COPY.footerNote.bg],
    ["/en/market/", COPY.footerNote.en],
    ["/kvadrati/", COPY.footerNote.bg],
    ["/legal/", COPY.footerNote.bg],
  ]) {
    await withApp(async (page) => {
      const lists = page.locator("footer.site :is(nav, .glabel, .marks):visible");
      assert.ok(await lists.count(), `${path}: no lists on the screen, so nothing was tested`);
      await printing(page);
      assert.equal(await lists.count(), 0, `${path}: links to other pages, on paper`);
      const said = (await page.locator("footer.site .credits").innerText()).replace(/\s+/g, " ");
      const [named] = credit.replace(/\s+/g, " ").split(" ·");
      assert.ok(said.startsWith(named), `${path}: the sheet credits «${said}»`);
    }, path);
  }
});

test("the masthead prints its name and not its controls", { skip }, async () => {
  // Sticky positioning prints the bar over whatever the first page break put
  // under it, and the five routes and two switches are affordances for a
  // cursor. The wordmark stays: it is what says whose figures these are.
  await withApp(async (page, errors) => {
    await printing(page);
    const r = await page.evaluate(() => {
      const vis = (sel) => {
        const el = document.querySelector(sel);
        return el ? el.getBoundingClientRect().height > 0 : null;
      };
      return {
        position: getComputedStyle(document.querySelector("header.site")).position,
        routes: vis("header.site nav.routes"),
        controls: vis("header.site .controls"),
        brand: vis("header.site .brand"),
      };
    });
    assert.notEqual(r.position, "sticky", "the masthead is still sticky on paper");
    assert.equal(r.routes, false, "the route words print, and none of them does anything");
    assert.equal(r.controls, false, "the theme and language switches print");
    assert.equal(
      r.brand,
      true,
      "the wordmark does not print, so the sheet says whose figures these are nowhere"
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  });

  // Printed from where a phone reader works, inside the basket: there the
  // basket's strip is pinned and has slid the masthead off the top, and paper
  // takes neither from the screen.
  await withApp(
    async (page, errors) => {
      await openRows(page);
      await page.locator("#sliders input[type=range]").nth(6).focus();
      await page.mouse.move(180, 500);
      await page.mouse.wheel(0, 200);
      await page.waitForTimeout(300);
      assert.equal(
        await page.evaluate(() => document.documentElement.hasAttribute("data-pinned")),
        true,
        "the basket's strip never pinned, so nothing here was tested"
      );
      await printing(page);
      const r = await page.evaluate(() => ({
        moved: getComputedStyle(document.querySelector("header.site")).transform,
        strip: document.querySelector(".readout").getClientRects().length,
      }));
      assert.equal(r.moved, "none", `the masthead prints moved by ${r.moved}, off its sheet`);
      assert.equal(r.strip, 0, "the basket's strip prints, the headline a second time");
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/",
    { viewport: { width: 390, height: 844 } }
  );
});

test(
  "a city's first sheet opens on its figure, not on the way to other cities",
  { skip },
  async () => {
    // Every fold prints open, and the list of cities is one: twenty-seven links
    // that go nowhere filled the first sheet, and the price stood on the second.
    await withApp(
      async (page, errors) => {
        await printing(page);
        const r = await page.evaluate(() => {
          const figure = document.querySelector("#now .figure b").getBoundingClientRect();
          const move = [...document.querySelectorAll("nav.move")];
          return {
            foot: figure.bottom,
            drawn: move.filter((el) => el.getClientRects().length).length,
          };
        });
        assert.equal(r.drawn, 0, "the way between the cities and the sections prints");
        assert.ok(r.foot > 0 && r.foot < 1123 / 2, `the figure ends ${r.foot}px down the paper`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/market/sofiya/",
      { viewport: { width: 794, height: 1123 } }
    );
  }
);

test("a calculator printed before its figures arrive prints no blank sheet", { skip }, async () => {
  // `CalcWait` is a window tall on screen, so the strip under it starts below
  // the first screen; on paper a window is a sheet, and the grey bars stand
  // for text that has not arrived. Printed while the payloads were on their
  // way, the first sheet was outlines. Its sentences still print. The address
  // carries a query so the page counts as ready once its mount holds anything,
  // which the build's own markup does: a held fetch lets it reach no more.
  await withApp(
    async (page, errors) => {
      await printing(page);
      const r = await page.evaluate(() => {
        const wait = document.querySelector(".wait");
        return {
          height: Math.round(wait.getBoundingClientRect().height),
          bars: [...wait.querySelectorAll(".shape, .answer")].filter(
            (el) => el.getClientRects().length
          ).length,
          said: wait.innerText.trim(),
        };
      });
      assert.ok(r.height < 1123 / 3, `the placeholder prints ${r.height}px tall`);
      assert.equal(r.bars, 0, "the grey bars standing for text that has not arrived print");
      assert.ok(r.said.length > 20, `the placeholder prints no sentence: «${r.said}»`);
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/?held",
    { viewport: { width: 794, height: 1123 } },
    (page) => page.route("**/data/published/**", () => {})
  );
});

test.after(shutdown);
