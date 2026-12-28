/**
 * The responsive layouts, and the routes between pages.
 *
 * A phone, a portrait tablet and a wide screen get three different
 * arrangements of the same page, and the failure each guards against is a
 * figure the reader cannot reach: an input five screens below the numbers
 * priced off it, a table that overflows the viewport instead of scrolling
 * inside its own column, a header that stops fitting once the route is on it.
 *
 * Asserted as ORDERING and as containment rather than against pixel numbers,
 * which move with every copy edit.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { openRows, searchPrices, settled, shutdown, skip, withApp } from "./render-harness.mjs";
import { shipped } from "./render-dist.mjs";
import { COPY } from "../src/lib/content.js";
import { AMOUNT_MAX } from "../src/lib/format.js";
import { langHref } from "../src/lib/stores.js";

test("the country page is reachable from the masthead and from the footer", { skip }, async () => {
  // `/how/` carries every figure the site runs on, with its publisher and its
  // period — the answer to "where does this come from", which is the question a
  // first-time reader has before they trust a number. A route that answers it
  // four thousand pixels down and behind a click — the explainer's disclosure
  // at the foot of the calculator is where one would naturally go — arrives
  // after the reader has already decided whether to believe the page.
  //
  // Two routes, and the pair is the assertion: a reader who never scrolls has
  // only the header, and one who read to the end of a long page has only the
  // footer. The header's is the entry under «Цени» that says it is about
  // inflation, one press on the bar the reader starts at rather than a scroll,
  // and with JavaScript off it is in the row under that bar.
  await withApp(async (page, errors) => {
    const menu = page.locator('header.site button[aria-controls="prices-panel"]');
    assert.ok(await menu.isVisible(), "the calculator's header carries no «Цени»");
    await menu.click();
    const inHeader = page.locator('#prices-panel a[href="/how/"]');
    assert.ok((await inHeader.innerText()).trim(), "the header's route to /how/ has no label");

    const inFooter = page.locator('footer.site a[href="/how/"]');
    assert.equal(await inFooter.count(), 1, "the calculator's footer carries no route to /how/");

    // Not inside the landmark that discharges ЗЕТ чл. 4 — that nav is labelled
    // "legal" and holds what the law asks for, which a page of figures is not.
    assert.equal(
      await page.locator('footer.site nav.legal-links a[href="/how/"]').count(),
      0,
      "the route to /how/ was put inside the legal landmark"
    );

    // And it actually goes there rather than merely being drawn.
    await inHeader.click();
    await page.waitForURL(/\/how\/?$/);
    assert.ok(await page.locator("main.national").count(), "the header link did not land on /how/");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

/**
 * Every entry, in both languages, at the two widths that decide the bar.
 *
 * The bar is decided by WORDS, and the languages differ: "Vyarno" is 18px
 * wider than «Вярно» before a control is drawn, and "Everything" is wider than
 * «Всичко» beside it. A bar that fits `/` in Bulgarian is no evidence for any other
 * page, so the list is every route and the language is half of a case.
 * 320px is the narrowest phone still in use.
 */
const BAR_ROUTES = [
  "/",
  "/how/",
  "/market/",
  "/market/varna/",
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
  "/legal/",
  "/support/",
  "/vsichko/",
  "/kalendar/",
  "/posetiteli/",
  "/404.html",
  "/en/",
  "/en/how/",
  "/en/market/",
  "/en/market/varna/",
  "/en/credit/",
  "/en/salary/",
  "/en/obezshteteniya/",
  "/en/sdelka/",
  "/en/naem-ili-pokupka/",
  "/en/kvadrati/",
  "/en/ceni/",
  "/en/evropa/",
  "/en/inflacia/",
  "/en/za-decata/",
  "/en/honorar/",
  "/en/legal/",
  "/en/support/",
  "/en/vsichko/",
  "/en/kalendar/",
  "/en/posetiteli/",
];

for (const path of BAR_ROUTES) {
  for (const width of [320, 360]) {
    test(`the header fits a ${width}px phone on ${path}`, { skip }, async () => {
      await withApp(
        async (page, errors) => {
          const bar = await page.evaluate(() => {
            const vw = document.documentElement.clientWidth;
            // What a reader can see. Every link here is a `.l-bg` / `.l-en`
            // pair whose hrefs differ by language, so the DOM holds more than
            // is drawn, and what has to fit is what is drawn.
            const shown = (sel) =>
              [...document.querySelectorAll(sel)].filter((el) => el.getClientRects().length);
            const boxes = shown("header.site .brand, header.site .controls > *").map((el) =>
              el.getBoundingClientRect()
            );
            // WCAG 2.5.5, over every target the masthead draws, the tab bar
            // included. The skip link is out by name: it sits off-screen until
            // focused, so it has no box to hold.
            const targets = shown("header.site a:not(.skip), header.site button").map((el) =>
              el.getBoundingClientRect()
            );
            // One row, measured as one row: every box overlaps every other
            // vertically. Not by a shared top edge, since the wordmark and a
            // round switch are not the same height.
            const gap = (rects) =>
              Math.round(
                Math.max(...rects.map((b) => b.top)) - Math.min(...rects.map((b) => b.bottom))
              );
            return {
              vw,
              docWidth: Math.round(document.documentElement.scrollWidth),
              undersized: targets.filter((b) => b.width < 44 || b.height < 44).length,
              taglineShown: Boolean(
                document.querySelector("header.site .brand small")?.offsetHeight
              ),
              rightmost: Math.round(Math.max(...targets.map((b) => b.right))),
              rowGap: gap(boxes),
              tabGap: gap(
                shown("header.site nav.routes li").map((el) => el.getBoundingClientRect())
              ),
            };
          });
          // The document, not the bar. An overflowing control is only a problem
          // because of what it does to everything else on the page.
          assert.equal(
            bar.docWidth,
            bar.vw,
            `${path} at ${width}px scrolls ${bar.docWidth - bar.vw}px sideways`
          );
          assert.ok(
            bar.rightmost <= bar.vw + 1,
            `on ${path} at ${width}px a header control reaches ${bar.rightmost}px ` +
              `past the ${bar.vw}px viewport`
          );
          assert.equal(
            bar.undersized,
            0,
            `on ${path} at ${width}px ${bar.undersized} header target(s) are under 44x44`
          );
          // The five tabs are one row at both widths: a sixth word, or a longer
          // one, wraps the last tab onto a line the bar has no height for.
          assert.ok(bar.tabGap < 0, `on ${path} at ${width}px the tabs have wrapped`);
          // THE TOP ROW stays one row at 360px, in both languages. It wraps
          // rather than overflowing, which keeps the document from scrolling
          // sideways and hides a longer word costing the page a second row.
          // At 320px, below the width the row is designed to hold, the wrap is
          // the answer rather than a failure.
          if (width === 360) {
            assert.ok(
              bar.rowGap < 0,
              `on ${path} at 360px the top row has wrapped: ${bar.rowGap}px of ` +
                "clear air between two of its controls"
            );
            // Drawn: on a page outside the menu the tagline is the only thing at
            // the top of a phone that says which page this is.
            assert.equal(bar.taglineShown, true, `${path} hides the tagline at 360px`);
          }
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        path,
        { viewport: { width, height: 800 } }
      );
    });
  }
}

/**
 * `.wrap` owns the gutter and every page's own rule outranks it, so a padding
 * shorthand on a `main` or a footer row sets that page's text against the glass
 * while the masthead keeps its margin, and nothing in the file looks wrong. A
 * box that clips its overflow stands in for the text inside it: a table
 * scrolls in a box that keeps the gutter, and its cells are not placed here.
 */
for (const path of BAR_ROUTES) {
  test(`no line of text on ${path} meets a phone's edge`, { skip }, async () => {
    await withApp(
      async (page, errors) => {
        await openRows(page);
        const found = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          const probe = document.createElement("div");
          probe.style.width = "var(--gutter)";
          document.body.append(probe);
          const gutter = probe.getBoundingClientRect().width;
          probe.remove();
          const outside = [];
          const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          for (let node = walk.nextNode(); node; node = walk.nextNode()) {
            const el = node.parentElement;
            if (!node.textContent.trim() || !el || el.closest("svg")) continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            let boxes = [...range.getClientRects()].filter((r) => r.width && r.height);
            for (let a = el; a && a !== document.body; a = a.parentElement) {
              if (getComputedStyle(a).overflowX !== "visible") {
                boxes = boxes.length ? [a.getBoundingClientRect()] : [];
                break;
              }
            }
            // Off the screen entirely is a skip link waiting for focus.
            const bad = boxes.find(
              (r) =>
                r.right > 0 && r.left < vw && (r.left < gutter - 0.5 || r.right > vw - gutter + 0.5)
            );
            if (bad)
              outside.push(
                `«${node.textContent.trim().slice(0, 24)}» at ${Math.round(bad.left)}–${Math.round(bad.right)}px`
              );
          }
          return { gutter, outside };
        });
        assert.deepEqual(
          found.outside,
          [],
          `${path} at 360px sets ${found.outside.length} text run(s) inside the ` +
            `${found.gutter}px gutter: ${found.outside.slice(0, 5).join(", ")}`
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      { viewport: { width: 360, height: 800 } }
    );
  });
}

test("a source line's button that starts a line starts at its edge", { skip }, async () => {
  // «Свали таблицата» stood 15px in at 360px and «Сподели» 12px at 430px: the
  // space that holds it off the source went to the next line with it.
  let seen = 0;
  for (const width of [320, 360, 390, 430]) {
    await withApp(
      async (page, errors) => {
        await page.waitForSelector(".sendfig .send:not([disabled])");
        const found = await page.evaluate(() => {
          const textOf = (el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return [...range.getClientRects()].filter((r) => r.width > 4 && r.height);
          };
          return [...document.querySelectorAll("main .src:has(.act)")]
            .filter((line) => line.checkVisibility())
            .flatMap((line) => {
              const edge = line.getBoundingClientRect().left;
              const parts = [...line.querySelectorAll("a span, a, .act span")].flatMap(textOf);
              return [...line.querySelectorAll(".sendfig .act, .takeaway .act")].map((act) => {
                const [own] = [...act.querySelectorAll("span")].flatMap(textOf);
                const before = parts.some(
                  (r) => r.right <= own.left && r.bottom > own.top + 4 && r.top < own.bottom - 4
                );
                return { says: act.innerText.trim(), off: before ? null : own.left - edge };
              });
            });
        });
        for (const { says, off } of found) {
          seen += off === null ? 0 : 1;
          assert.ok(off === null || Math.abs(off) < 1, `${width}px: «${says}» is ${off}px in`);
        }
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/how/",
      { viewport: { width, height: 800 }, hasTouch: true, isMobile: true }
    );
  }
  assert.ok(seen > 3, `only ${seen} buttons start a line`);
});

test("two years under one chart never run together on a phone", { skip }, async () => {
  // «20202021»: how many labels a chart is given is chosen for its drawing, and
  // the box it is drawn in is the phone's.
  let charts = 0;
  for (const path of [
    "/how/",
    "/market/",
    "/market/varna/",
    "/credit/",
    "/salary/",
    "/kalendar/",
  ]) {
    await withApp(
      async (page, errors) => {
        const axes = await page.evaluate(() => {
          document.querySelectorAll("details").forEach((d) => (d.open = true));
          return [...document.querySelectorAll(".xyears")].map((axis) =>
            [...axis.children]
              .map((el) => ({ year: el.textContent, box: el.getBoundingClientRect() }))
              .filter(({ box }) => box.width)
              .map(({ year, box }) => ({ year, left: box.left, right: box.right }))
          );
        });
        for (const axis of axes) {
          assert.ok(axis.length >= 2, `${path}: ${axis.map((tick) => tick.year)}`);
          for (const [i, tick] of axis.slice(1).entries()) {
            const gap = tick.left - axis[i].right;
            assert.ok(gap >= 6, `${path}: ${axis[i].year} and ${tick.year} are ${gap}px apart`);
          }
        }
        charts += axes.length;
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      { viewport: { width: 320, height: 800 } }
    );
  }
  assert.ok(charts > 20, `only ${charts} charts measured`);
});

/**
 * Emptying the prerendered page before its payloads land moves everything
 * under the gap (CLS 0.89 on `/`). CLS weighs a move by the area it covers, so
 * the fold decides it; no element painted in view may also move by half a line
 * of body text, which is where a reader loses their place.
 */
for (const path of [
  "/",
  "/how/",
  "/market/",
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
  "/kalendar/",
  "/posetiteli/",
]) {
  for (const route of [path, `/en${path}`]) {
    for (const width of [360, 1280]) {
      test(`nothing on ${route} moves under the reader at ${width}px`, { skip }, async () => {
        await withApp(
          async (page, errors) => {
            const { cls, moved, what } = await page.evaluate(async () => {
              await document.fonts.ready;
              await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
              return window.__shift;
            });
            assert.ok(cls < 0.1, `${route} shifts its layout by ${cls.toFixed(3)} at ${width}px`);
            assert.ok(moved < 12, `${route} moves «${what}» ${Math.round(moved)}px at ${width}px`);
            assert.deepEqual(errors, [], errors.join(" | "));
          },
          route,
          { viewport: { width, height: 800 } },
          async (page) => {
            // Fonts refused, so the page keeps one fallback and nothing swaps.
            // How far a late swap re-wraps text depends on the OS's fallback
            // metrics, so it failed different routes on each runner; the faces
            // that can move a page at first paint are `optional` (tokens.css).
            await page.route(/\.woff2$/, (route) => route.abort("aborted"));
            await page.addInitScript(() => {
              const shift = (window.__shift = { cls: 0, moved: 0, what: "" });
              new PerformanceObserver((list) => {
                // A busy machine can paint while the HTML is still arriving, and
                // the masthead then moves for the button that had not. Our swap
                // starts after the last of it.
                const [{ domInteractive }] = performance.getEntriesByType("navigation");
                for (const e of list.getEntries()) {
                  if (e.hadRecentInput || !domInteractive || e.startTime < domInteractive) continue;
                  shift.cls += e.value;
                  // A hairline leader resizing as its label's font lands covers
                  // no area and is not a move a reader can lose their place to.
                  for (const { previousRect: a, currentRect: b, node } of e.sources) {
                    const d = Math.max(Math.abs(a.y - b.y), Math.abs(a.x - b.x));
                    if (a.height < 2 || a.width < 2 || d <= shift.moved) continue;
                    shift.moved = d;
                    shift.what = (node?.textContent ?? "").trim().slice(0, 30);
                  }
                }
              }).observe({ type: "layout-shift", buffered: true });
            });
          }
        );
      });
    }
  }
}

// Every page of published figures, and the footer is what makes each reachable
// from the pages whose header points back to the calculator instead.
//
// **A loop over all of them rather than a case for `/how/`**: a route that
// reached the masthead and not the footer leaves a case about another route
// green. The rule is "every content route, from every page, its own marked",
// and `/` is one of them, or a footer with no way back to the calculator
// passes.
const CONTENT_ROUTES = [
  "/",
  "/how/",
  "/market/",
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
  "/kalendar/",
];

test("every page carries a route to every other page of figures", { skip }, async () => {
  for (const path of [...CONTENT_ROUTES, "/legal/", "/support/", "/"]) {
    await withApp(
      async (page, errors) => {
        for (const route of CONTENT_ROUTES) {
          const link = page.locator(`footer.site a[href="${route}"]`);
          assert.equal(await link.count(), 1, `${path} offers no route to ${route}`);
          // Marked where the reader is, as the masthead marks it, and nowhere
          // else: a list that drops the current page is a different list on
          // every page.
          assert.equal(
            await link.getAttribute("aria-current"),
            route === path ? "page" : null,
            `${path}: ${route} is marked wrong in the footer`
          );
        }
        // The routes are their own landmark: that nav is labelled "legal" and
        // holds what discharges ЗЕТ чл. 4, and a page of figures is not that.
        assert.equal(
          await page.locator('footer.site nav.legal-links a[href="/market/"]').count(),
          0,
          `${path} files a page of figures under the legal landmark`
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      {}
    );
  }
});

test("the method drawer fits a phone, and its table scrolls inside it", { skip }, async () => {
  // The calculator's counterpart to the `/how/` test above, and it fails
  // differently. Below 820px `.m-grid` is a single track, so a track sized to
  // its content is sized to the widest thing any card holds — the drawer's
  // five-column table, which needs about 446px. Every card in the stack then
  // draws 446px wide inside a 360px viewport: the salary field, the figures and
  // the header all sit off-centre and the reader drags the whole document
  // sideways to read prose that fits. `minmax(0, 1fr)` in card.css is what caps
  // the track at the viewport, and nothing else on the page reveals whether it
  // is there.
  //
  // The three parts go together deliberately. Capping the track without a
  // scroll box hands the overflow to `.how`, where reaching the «провери»
  // column drags the prose out of view; a box that is not a tab stop leaves the
  // last two columns unreachable by keyboard, which is the same defect the
  // country page's box was written to fix.
  await withApp(
    async (page, errors) => {
      const drawer = page.locator("details.how:not(.explain)");
      assert.ok(await drawer.count(), "the method drawer is missing from the page");
      await drawer.locator("summary").first().click();
      await page.waitForTimeout(250);

      const seen = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const box = document.querySelector("details.how:not(.explain) .scroll");
        return {
          docScroll: document.documentElement.scrollWidth,
          docClient: vw,
          cards: [...document.querySelectorAll(".m-grid .m-card")].map((el) =>
            Math.round(el.getBoundingClientRect().right)
          ),
          box: box && {
            over: box.scrollWidth - box.clientWidth,
            right: Math.round(box.getBoundingClientRect().right),
            tabIndex: box.tabIndex,
            role: box.getAttribute("role"),
            label: (box.getAttribute("aria-label") ?? "").trim(),
          },
        };
      });

      assert.ok(
        seen.docScroll <= seen.docClient + 1,
        `the open drawer makes the page ${seen.docScroll}px wide in a ` +
          `${seen.docClient}px viewport`
      );
      assert.ok(seen.cards.length >= 3, `the phone stack rendered ${seen.cards.length} cards`);
      for (const right of seen.cards) {
        assert.ok(
          right <= seen.docClient + 1,
          `a card reaches ${right}px past the ${seen.docClient}px viewport, so the ` +
            "single grid track was sized by the drawer's table rather than by the phone"
        );
      }

      assert.ok(seen.box, "the drawer's table sits in no scroll box");
      assert.ok(
        seen.box.over > 0,
        "the drawer's table overflows nothing at 360px, so either it shrank out " +
          "of the shape this protects or the box stopped clipping and the page " +
          "is about to scroll instead"
      );
      assert.ok(
        seen.box.right <= seen.docClient + 1,
        `the drawer's scroll box reaches ${seen.box.right}px past the viewport`
      );
      assert.equal(seen.box.tabIndex, 0, "the drawer's scroll box is not a tab stop");
      assert.equal(seen.box.role, "region", "the drawer's focusable scroll box announces no role");
      assert.ok(seen.box.label, "the drawer's focusable scroll box has no accessible name");

      assert.deepEqual(errors, [], `the page logged errors: ${errors.join(" | ")}`);
    },
    "/",
    { viewport: { width: 360, height: 800 } }
  );
});

test("the largest sum a box takes fits a phone, a longer one is refused", { skip }, async () => {
  // A key held down in the pay box made the page 333px wider than the phone.
  const boxes = ["#inSalary", "#inRent", "#inCash", "#inManualPrice"];
  await withApp(
    async (page, errors) => {
      // The share and its euro keep apart at any sum.
      await openRows(page);
      await page.locator("#inSalary").fill(String(AMOUNT_MAX));
      const apart = await page.locator("#sliders .cat .pc").evaluateAll((pairs) =>
        pairs.map((pair) => {
          const [share, sum] = [...pair.children].map((el) => el.getBoundingClientRect());
          return Math.round(sum.left - share.right);
        })
      );
      assert.ok(apart.length > 10 && apart.every((px) => px >= 4), `${apart} px`);
      await page.locator(".homeTog input").check();
      await page.locator('input[name="priceMode"][value="manual"]').check();
      await page.locator(".m-inputs .seg .segbtn").nth(1).click();
      for (const [sum, note] of [
        [String(AMOUNT_MAX), ""],
        ["9".repeat(24), COPY.fieldTooBig.bg],
      ]) {
        for (const box of [...boxes, ".eurin input >> nth=0"]) await page.locator(box).fill(sum);
        await page.waitForTimeout(300);
        const wide = await page.evaluate(() => document.documentElement.scrollWidth);
        assert.ok(wide <= 360, `«${sum}» makes the page ${wide}px wide in a 360px viewport`);
        for (const box of boxes) {
          assert.equal((await page.locator(`${box}-note`).innerText()).trim(), note, box);
        }
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/",
    { viewport: { width: 360, height: 800 } }
  );
});

test("the sector picker is laid out like every other control in its card", { skip }, async () => {
  // Side by side, the select shrinks into whatever is left beside its label,
  // and at 360px that clips the placeholder mid-word on the control whose
  // options are НСИ's section names, the longest strings on the page.
  //
  // Both widths, because a layout that depends on measuring text differs by
  // platform: a `ch` floor is the font's own `0` advance, and the select falls
  // back to a different face on each. Asserting the same thing at 360 and at
  // 1280 is what makes the check independent of whose font is installed — a
  // stacked field is full width at every width.
  //
  // And on the width rather than on the text fitting: a native <select> clips
  // its option without reporting overflow, so `scrollWidth` reads as content
  // that fits and passes the broken layout.
  for (const width of [360, 1280]) {
    await withApp(
      async (page, errors) => {
        const box = await page.evaluate(() => {
          const field = document.querySelector(".sector").getBoundingClientRect();
          const sel = document.querySelector("#sector-pick").getBoundingClientRect();
          const label = document.querySelector(".sector label").getBoundingClientRect();
          return {
            field: Math.round(field.width),
            sel: Math.round(sel.width),
            stacked: sel.top >= label.bottom,
          };
        });
        assert.ok(
          box.sel >= box.field - 2,
          `at ${width}px the sector picker is ${box.sel}px inside a ${box.field}px field, ` +
            "so it is sharing the line with its label and clipping НСИ's section names"
        );
        assert.ok(box.stacked, `at ${width}px the label is not on its own line above the picker`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/",
      { viewport: { width, height: 800 } }
    );
  }
});

test("a phone is asked before it is told", { skip }, async () => {
  // The order below 820px is ask, answer, refine: the pay field, then the
  // answer, then the basket and everything else the reader can leave alone.
  // Answer-then-everything is the arrangement that suggests itself, since the
  // figures are what the page is for, and it puts the one input all of them
  // are priced off screens past the numbers computed from it.
  //
  // Asserted as an ordering rather than against pixel numbers, which move with
  // every copy edit. What must hold is the sequence, and that the field is
  // reachable without a scroll on the shortest phone we design for, and starts
  // on its first screen on its side, where the new figures stood over it.
  for (const [path, width, height] of ["/", "/en/"].flatMap((path) => [
    [path, 390, 664],
    [path, 844, 390],
  ]))
    await withApp(
      async (page, errors) => {
        const y = await page.evaluate(() => {
          const top = (sel) =>
            document.querySelector(sel)?.getBoundingClientRect().top + window.scrollY;
          return {
            pay: top(".m-pay"),
            field: top("#inSalary"),
            results: top(".m-results"),
            inputs: top(".m-inputs"),
            fresh: Math.min(
              ...[...document.querySelectorAll(".fresh")]
                .filter((el) => el.checkVisibility())
                .map((el) => el.getBoundingClientRect().top + window.scrollY)
            ),
            tabs: top("header.site .routes"),
            wide: document.documentElement.scrollWidth,
          };
        });
        assert.ok(y.fresh > y.results, `at ${width}px the new figures come first: ${y.fresh}`);
        assert.ok(y.field < y.tabs, `at ${width}px the field starts under the tabs: ${y.field}`);
        assert.equal(y.wide, width, "the page scrolls sideways");
        assert.ok(
          y.pay <= y.results && y.results < y.inputs,
          `the phone order is not ask/answer/refine: pay=${y.pay} results=${y.results} inputs=${y.inputs}`
        );
        assert.ok(
          y.pay < height,
          `the salary field is ${Math.round(y.pay)}px down, off the first screen of a ${height}px phone`
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      { viewport: { width, height }, hasTouch: true, isMobile: true }
    );
});

for (const path of ["/", "/en/"]) {
  test(`the first phone screen on ${path} asks, and starts to answer`, { skip }, async () => {
    // The order above passes with the salary field 695px down a 740px screen,
    // under a banner, a slogan, a switch and a paragraph about the switch, and
    // the first figure priced off it a screen and a half further. 360x740 is
    // the phone this page is most often opened on.
    await withApp(
      async (page, errors) => {
        const box = async (sel) => {
          const found = page.locator(sel).locator("visible=true").first();
          assert.ok(await found.count(), `${sel} is not drawn on a phone`);
          return found.boundingBox();
        };
        const field = await box("#inSalary");
        assert.ok(
          field.y + field.height <= 740,
          `the salary field ends at y=${Math.round(field.y + field.height)}, off a 740px screen`
        );
        // The card's own euro, and not a second copy of it under the field: two
        // renderings that agreed for the example and not for a typed pay would
        // be worse than none.
        const answer = await box(".r-eur");
        assert.ok(
          answer.y + 24 <= 740,
          `the first answer starts at y=${Math.round(answer.y)}, off a 740px screen`
        );
        // And once the pay is typed, which is when it is looked for: the pay
        // card has grown by the payslip pair and its rules, and the tab bar is
        // back over the screen's last lines. A page that shows nothing new for
        // a pay reads as a page that did nothing with it.
        await page.locator("#inSalary").fill("1200");
        await page.locator("#inSalary").blur();
        await settled(page);
        const told = await box(".r-eur");
        const bar = await box("header.site .routes");
        assert.ok(
          told.y + told.height <= bar.y,
          `the answer to a typed pay ends at y=${Math.round(told.y + told.height)}, ` +
            `under the tab bar at y=${Math.round(bar.y)}`
        );
        const figure = async () =>
          (await page.locator(".r-eur").innerText()).replace(/[^0-9]/g, "");
        const first = await figure();
        assert.ok(first, "the first answer says nothing");
        await page.locator("#inSalary").fill("2468");
        await page.waitForTimeout(250);
        assert.notEqual(await figure(), first, "typing a salary did not move the answer under it");
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      { viewport: { width: 360, height: 740 } }
    );
  });
}

/** A phone under a thumb, and where its on-screen keyboard starts. */
const THUMB = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };
const KEYBOARD_TOP = THUMB.viewport.height - 290;

/** Every calculator: what is typed into it, the answer to that, and how many boxes it takes. */
const TYPED = [
  ["/", { "#inSalary": "1800" }, [".r-eur", ".r-said"]],
  ["/salary/", { "#salPay": "1800" }, ["main.salary .says"]],
  ["/obezshteteniya/", { "#benPay": "1800" }, ["main.benefits .answer .figures"]],
  ["/honorar/", { "#ctrCost": "2000" }, ["main.contracts .lead", "main.contracts [data-answer]"]],
  ["/inflacia/", { "#omSum": "500" }, ["#omSaid", "main.old .figure strong"]],
  ["/kvadrati/", { "#sqrSum": "150000" }, ["main.squares .said"]],
  ["/sdelka/", { "#dealPrice": "150000" }, ["main.deal .answer .head"], "several"],
  [
    "/credit/",
    { "#crAmount": "120000", "#crYears": "20", "#crRate": "3" },
    ["main.credit .answer .figure"],
    "several",
  ],
  [
    "/naem-ili-pokupka/",
    { "#rbRent": "400", "#rbPrice": "250000", "#rbOwn": "60000" },
    ["#rbAnswerLine"],
    "several",
  ],
];

test(
  "a box the page cannot use says so on every calculator, in its edge too",
  { skip },
  async () => {
    // The edge is shared in `card.css`, and a page that sizes its own box can
    // outrank it: the message is then red under a box that looks accepted. A
    // zero in the box the answer comes from is one of these: the page went on
    // showing its example, or nothing at all, with no word why.
    for (const [route, typed] of TYPED) {
      await withApp(async (page) => {
        for (const sel of Object.keys(typed)) {
          const box = page.locator(sel);
          // A number box refuses the letters itself.
          if ((await box.getAttribute("type")) === "number") continue;
          await box.fill("abc");
          const [edge, error] = await box.evaluate((el) => {
            el.blur();
            const probe = document.body.appendChild(document.createElement("i"));
            probe.style.color = "var(--erode)";
            const colors = [getComputedStyle(el).borderTopColor, getComputedStyle(probe).color];
            probe.remove();
            return colors;
          });
          assert.equal(edge, error, `${route} ${sel} holds «abc» in the edge of a good box`);
        }
        const first = page.locator(Object.keys(typed)[0]);
        await first.fill("0");
        const note = await first.getAttribute("aria-describedby");
        assert.equal(await first.getAttribute("aria-invalid"), "true", `${route} takes a zero`);
        assert.match(await page.locator(`#${note}`).innerText(), /нула/, route);
        // And a key held down is a number, so a page that asks for one is wrong.
        await first.fill("9".repeat(24));
        const tooBig = (await page.locator(`#${note}`).innerText()).trim();
        assert.equal(tooBig, COPY.fieldTooBig.bg, route);
      }, route);
    }
  }
);

test("no calculator draws a card with nothing in it, whatever is typed", { skip }, async () => {
  for (const [route, typed] of TYPED) {
    await withApp(async (page) => {
      // Past the example, whose own line fills a card that answers nothing.
      for (const [box, value] of Object.entries(typed)) await page.fill(box, value);
      const boxes = page.locator("main input[inputmode]:visible");
      assert.ok((await boxes.count()) > 0, route);
      for (const box of await boxes.all()) {
        const was = await box.inputValue();
        for (const value of ["", "0", "999999"]) {
          await box.fill(value);
          const bare = await page
            .locator("main .m-card:visible")
            .evaluateAll((cards) => cards.filter((card) => !card.innerText.trim()).length);
          const typing = `${route}: «${value}» in #${await box.getAttribute("id")}`;
          assert.equal(bare, 0, typing);
          // Two parts under one name, and a link to either is a guess.
          const names = await page
            .locator("main :is(h2, h3):visible")
            .evaluateAll((all) => all.map((el) => el.innerText.replace(/\s+/g, " ").trim()));
          assert.deepEqual(
            names.filter((name, i) => names.indexOf(name) !== i),
            [],
            `${typing}: two headings read the same`
          );
        }
        await box.fill(was);
      }
    }, route);
  }
});

test("without JavaScript no card is drawn taller than what is in it", { skip }, async () => {
  // The served box waits in a window's height for the rest of the page, and
  // where nothing is coming that was a white card of 600px under one sentence.
  for (const [route] of TYPED) {
    for (const viewport of [THUMB.viewport, { width: 1440, height: 900 }]) {
      await withApp(
        async (page) => {
          const spare = await page.locator("main .m-card:visible").evaluateAll((cards) =>
            cards.map((card) => {
              const below = Math.max(
                ...[...card.children].map((el) => el.getBoundingClientRect().bottom)
              );
              return Math.round(card.getBoundingClientRect().bottom - below);
            })
          );
          for (const px of spare) assert.ok(px < 60, `${route} at ${viewport.width}: ${px}px`);
          const wait = page.locator(".ask-grid.wait");
          if (!(await wait.count())) return;
          const kept = await wait.evaluate(
            (el) => el.getBoundingClientRect().height - el.firstElementChild.offsetHeight
          );
          // The gap to the grid's next row is no room kept.
          assert.ok(kept < 20, `${route} at ${viewport.width}: ${kept}px kept for nothing`);
        },
        route,
        { viewport, javaScriptEnabled: false }
      );
    }
  }
});

test("the press that ends the typing lands on what it was aimed at", { skip }, async () => {
  // The row of answers and the bar of tabs leave while a box is typed into, and
  // back at once they would stand under the pointer between the press and its
  // release. A reader who turned movement off is owed the same wait.
  const still = { reducedMotion: "reduce" };
  const mouse = { viewport: { width: 600, height: 740 } };
  for (const opt of [THUMB, { ...THUMB, ...still }, mouse, { ...mouse, ...still }]) {
    await withApp(
      async (page) => {
        const [row, tabs] = [page.locator("nav.sub"), page.locator("nav.routes")];
        for (const [edge, down] of [
          ["top", 12],
          ["bottom", opt.viewport.height - 40],
        ]) {
          await page.locator("#salPay").focus();
          await tabs.waitFor({ state: "hidden" });
          const at = await page.locator("main.salary :is(button, a):visible").evaluateAll(
            (all, [box, y]) => {
              const typed = document.querySelector(box).getBoundingClientRect().bottom;
              const under = all.find((el) => {
                const { top } = el.getBoundingClientRect();
                return top > typed && top + scrollY > y;
              });
              window.scrollBy(0, under.getBoundingClientRect().top - y);
              window.landed = false;
              under.addEventListener("click", (e) => {
                e.preventDefault();
                window.landed = true;
              });
              const { left, top, width } = under.getBoundingClientRect();
              return [left + width / 2, top + 14];
            },
            ["#salPay", down]
          );
          if (opt.hasTouch) await page.touchscreen.tap(...at);
          else {
            await page.mouse.move(...at);
            await page.mouse.down();
            await page.waitForTimeout(80);
            await page.mouse.up();
          }
          assert.ok(
            await page.evaluate(() => window.landed),
            `a bar took the press at the ${edge} with ${JSON.stringify(opt)}`
          );
          await page.waitForFunction(
            (el) => getComputedStyle(el).position === "sticky",
            await row.elementHandle()
          );
          await tabs.waitFor({ state: "visible" });
        }
      },
      "/salary/",
      opt
    );
  }
});

test("two boxes abreast stand level whichever label wraps", { skip }, async () => {
  const drawn = async (path, ready) => {
    for (const viewport of [
      { width: 600, height: 800 },
      { width: 1024, height: 800 },
      { width: 1440, height: 900 },
    ]) {
      await withApp(
        async (page) => {
          await ready(page);
          const pairs = await page.locator(".f-row").evaluateAll((rows) =>
            rows.map((row) =>
              [...row.querySelectorAll("input, select")].map((el) => {
                const { top, bottom } = el.getBoundingClientRect();
                return [Math.round(top), Math.round(bottom)].join("–");
              })
            )
          );
          assert.ok(pairs.some((pair) => pair.length > 1));
          for (const pair of pairs) assert.equal(new Set(pair).size, 1, `${path}: ${pair}`);
        },
        path,
        { viewport }
      );
    }
  };
  for (const lang of ["", "/en"]) {
    await drawn(`${lang}/sdelka/`, (page) => page.locator("#dealLoan").check());
    await drawn(`${lang}/`, (page) => page.locator(".homeTog input[type=checkbox]").check());
  }
});

test("the box a calculator opens with is drawn alike on all of them", { skip }, async () => {
  // It is the one thing a stranger has to find, and going from one page to the
  // next it is found by its look. The page that weighs two homes asks three
  // figures of one weight, so none of them leads.
  const looks = {};
  for (const [route, typed] of TYPED.filter(([r]) => r !== "/naem-ili-pokupka/")) {
    await withApp(async (page) => {
      const look = await page.locator(Object.keys(typed)[0]).evaluate((el) => {
        const s = getComputedStyle(el);
        return [el.offsetHeight, s.fontSize, s.fontWeight, s.borderTopWidth, s.backgroundColor];
      });
      (looks[look.join(" ")] ??= []).push(route);
    }, route);
  }
  assert.equal(Object.keys(looks).length, 1, JSON.stringify(looks, null, 2));
});

for (const [route, typed, answer, several] of TYPED) {
  for (const path of [route, `/en${route}`]) {
    test(`a phone's keyboard does not hide the answer on ${path}`, { skip }, async () => {
      // Two fifths of the window is keyboard while a number is typed, and an
      // answer under it is a page that did nothing. Where several boxes stand
      // before the answer it cannot be over the keyboard as well, so there the
      // Enter that puts the keyboard away is what shows it.
      await withApp(
        async (page, errors) => {
          const said = () =>
            page.evaluate((sels) => sels.map((s) => document.querySelector(s).innerText), answer);
          const seen = async (floor, when) => {
            await page.waitForTimeout(300);
            for (const sel of answer) {
              const { y, height } = await page.locator(sel).first().boundingBox();
              assert.ok(
                y >= 0 && y + height <= floor,
                `${path}: ${sel} is at y=${Math.round(y)}–${Math.round(y + height)} ${when}, ` +
                  `where ${Math.round(floor)}px show`
              );
            }
          };
          const example = await said();
          for (const [box, value] of Object.entries(typed)) {
            await page.tap(box);
            await page.fill(box, "");
            await page.keyboard.type(value);
          }
          assert.notDeepEqual(await said(), example, "what was typed did not reach the answer");
          if (!several) await seen(KEYBOARD_TOP, "while it is typed for");

          await page.keyboard.press("Enter");
          await settled(page);
          assert.equal(
            await page.evaluate(() => document.activeElement.tagName),
            "BODY",
            "Enter left the keyboard up"
          );
          const bar = await page.locator("header.site nav.routes").boundingBox();
          await seen(bar.y, "after Enter");
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        path,
        THUMB
      );
    });
  }
}

/** The first answer of every calculator, before anything is typed or pressed. */
const OPENS_WITH = {
  "/": ".r-cost > :first-child",
  "/salary/": "main.salary .says strong",
  "/obezshteteniya/": "main.benefits .answer .figures strong",
  "/za-decata/": "main.taxback .answer [data-answer]",
  "/honorar/": "main.contracts .sums li",
  "/inflacia/": "main.old .answer .figure strong",
  "/kvadrati/": "main.squares .said",
  "/sdelka/": "main.deal .answer .figure strong",
  "/credit/": "main.credit .answer .figure strong",
  "/naem-ili-pokupka/": "#rbAnswerLine strong",
};

test("the first answer is whole on a phone's first screen", { skip }, async () => {
  // An iPhone with Safari's bars showing. Cut by the tab bar the page reads as
  // a form, and nothing says that there is an answer under it. On /honorar/ the
  // answer is three sums side by side, so there all three. The phone is 390 wide
  // and ten are left out, for a machine that draws the same line a little longer.
  for (const [route] of TYPED) assert.ok(OPENS_WITH[route], `${route} names no answer here`);
  const cut = [];
  for (const [route, sel] of Object.entries(OPENS_WITH)) {
    for (const path of [route, `/en${route}`]) {
      await withApp(
        async (page) => {
          const { top } = await page
            .locator("header.site .routes")
            .evaluate((el) => el.getBoundingClientRect());
          const shown = page.locator(sel).locator("visible=true");
          const ends = await shown.evaluateAll((els) =>
            els.map((el) => el.getBoundingClientRect().bottom)
          );
          const owed = route === "/honorar/" ? 3 : 1;
          assert.ok(ends.length >= owed, `${path}: ${ends.length} answers drawn, not ${owed}`);
          const last = Math.round(ends[owed - 1]);
          if (last > top) cut.push(`${path}: ends at y=${last}, the tab bar starts at ${top}`);
        },
        path,
        { viewport: { width: 380, height: 664 }, hasTouch: true, isMobile: true }
      );
    }
  }
  assert.deepEqual(cut, []);
});

test("a served calculator holds its answer where the live one has it", { skip }, async () => {
  // The served page stands for seconds on a slow phone, and its answer is what a
  // reader has their eye on when the live one takes its place. The loop over
  // every page above refuses the web faces, which wrap a label at other widths.
  // Both on the day of the build: a law that lapsed since puts a line over one.
  const { read_on: built } = await shipped("payroll");
  const moved = [];
  const top = (page, sel) =>
    page.evaluate(async (first) => {
      await document.fonts.ready;
      // A file that is late is a warning only the live page can give.
      document.querySelector(".late.inset")?.remove();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return document.querySelector(first)?.getBoundingClientRect().top ?? null;
    }, sel);
  // The other four are served as an outline of the form: a home's price is typed.
  const serving = Object.keys(OPENS_WITH).filter(
    (route) => !["/", "/sdelka/", "/credit/", "/naem-ili-pokupka/"].includes(route)
  );
  for (const route of serving) {
    for (const path of [route, `/en${route}`]) {
      for (const width of [320, 390, 1280]) {
        let served;
        await withApp(
          async (page) => {
            const live = await top(page, OPENS_WITH[route]);
            const by = Math.round(live - served);
            if (served === null || by) moved.push(`${path} at ${width}: ${served} to ${live}`);
          },
          path,
          { viewport: { width, height: 800 } },
          async (page) => {
            await page.clock.setFixedTime(new Date(`${built}T10:00:00Z`));
            let measured;
            const wait = new Promise((done) => (measured = done));
            await page.route("**/data/published/*.json", async (r) => {
              await wait;
              await r.continue();
            });
            page.once("domcontentloaded", () =>
              top(page, OPENS_WITH[route]).then((y) => measured((served = y)), measured)
            );
          }
        );
      }
    }
  }
  assert.deepEqual(moved, []);
});

/** Where the masthead is drawn in the window, once it has finished moving. */
async function mastheadBox(page) {
  await page.waitForTimeout(350);
  return page.evaluate(() => {
    const r = document.querySelector("header.site").getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), y: Math.round(scrollY) };
  });
}

test("a phone's top bar scrolls away and the tab bar stays", { skip }, async () => {
  // The top bar holds the wordmark and the two switches, nothing a reader
  // needs halfway down a page: every way to another page is the tab bar, at
  // the bottom where a thumb is. So the top bar goes with the page and does
  // not come back on the way up, and the top of the screen is the reader's,
  // where the strip of their own numbers pins.
  await withApp(
    async (page, errors) => {
      await page.mouse.move(180, 400);
      await page.mouse.wheel(0, 900);
      const gone = await mastheadBox(page);
      assert.ok(gone.bottom <= 0, `scrolled down, the top bar still covers ${gone.bottom}px`);
      await page.mouse.wheel(0, -80);
      const still = await mastheadBox(page);
      assert.ok(still.bottom <= 0, "scrolling up brought the top bar back over the text");
      const tabs = await page.evaluate(() => {
        const r = document.querySelector("header.site nav.routes").getBoundingClientRect();
        return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight };
      });
      assert.ok(
        tabs.bottom === tabs.vh && tabs.top < tabs.vh,
        `scrolled, the tab bar is at ${tabs.top}–${tabs.bottom}px of a ${tabs.vh}px screen`
      );
      // Tabbed into, the top bar is where the focus ring is.
      await page.evaluate(() => document.querySelector("header.site a.brand").focus());
      const focused = await mastheadBox(page);
      assert.ok(focused.top >= 0, "keyboard focus is inside a top bar that is off the screen");
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/",
    { viewport: { width: 360, height: 740 } }
  );
});

test(
  "the masthead stays on a wide screen, and never takes a fifth of a short one",
  { skip },
  async () => {
    // One row on a desktop is 65px and worth its place. The other end is a
    // short window, a phone on its side or a page at 200% text, where the same
    // bar is a quarter of it: there it scrolls away with the page.
    await withApp(async (page, errors) => {
      await page.mouse.move(400, 400);
      await page.mouse.wheel(0, 900);
      assert.equal((await mastheadBox(page)).top, 0, "the bar left a 1280px screen");

      await page.setViewportSize({ width: 740, height: 360 });
      await page.evaluate(() => scrollTo(0, 0));
      await page.mouse.move(400, 200);
      await page.mouse.wheel(0, 900);
      await page.mouse.wheel(0, -200);
      const short = await mastheadBox(page);
      assert.ok(short.y > 400 && short.bottom <= 0, "a bar over a fifth of the window came back");
      assert.deepEqual(errors, [], errors.join(" | "));
    });
  }
);

test("a portrait tablet gets two columns, not the phone stack", { skip }, async () => {
  // 820px is an iPad in portrait, and at 880 it was taking the phone layout —
  // salary field 2,465px down a screen with room for both columns side by
  // side. The breakpoint is the boundary, so it is checked from both sides:
  // one column below it, two above, and no width in between where the cards
  // overlap or the page scrolls sideways.
  await withApp(async (page, errors) => {
    for (const [width, columns] of [
      [390, 1],
      [820, 1],
      [821, 2],
      [1280, 2],
    ]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(250);
      const side = await page.evaluate(() => {
        const pay = document.querySelector(".m-pay").getBoundingClientRect();
        const res = document.querySelector(".m-results").getBoundingClientRect();
        // Two columns when the results card starts to the right of the pay
        // card's right edge; one when it sits below it.
        return {
          sideBySide: res.left >= pay.right - 1,
          overlap: res.left < pay.right - 1 && res.top < pay.bottom - 1,
        };
      });
      assert.equal(
        side.sideBySide ? 2 : 1,
        columns,
        `at ${width}px the layout is ${side.sideBySide ? 2 : 1} column(s), expected ${columns}`
      );
      assert.ok(!side.overlap, `the cards overlap at ${width}px`);
      const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(scrollW <= width, `the page is ${scrollW}px wide in a ${width}px viewport`);
    }
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the two input cards stack with no hole between them on a wide screen", { skip }, async () => {
  // The pay card is its own so a phone can put the results between it and the
  // basket. Given separate grid rows on a desk, with the results card spanning
  // both, the spanning card sizes the rows and a hole opens between the two.
  // So the distance between them is the one the grid leaves everywhere else.
  await withApp(async (page, errors) => {
    const seam = await page.evaluate(() => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect();
      const [pay, inputs, results] = [".m-pay", ".m-inputs", ".m-results"].map(box);
      return {
        gap: Math.round(inputs.top - pay.bottom),
        gutter: Math.round(results.left - pay.right),
        payFirst: pay.top < inputs.top,
        aligned: Math.abs(inputs.left - pay.left) < 1 && Math.abs(inputs.right - pay.right) < 1,
      };
    });
    // The order first, because a column drawn bottom-up reads as a gap several
    // hundred pixels negative.
    assert.ok(
      seam.payFirst,
      "the basket is drawn above the pay field on a wide screen. The salary is what " +
        "every figure on the page is priced off, so the column asks for it first."
    );
    assert.ok(seam.gutter > 0, `the answer does not stand beside the pay: ${seam.gutter}px`);
    assert.equal(seam.gap, seam.gutter, "the space between the two input cards is not the grid's");
    assert.ok(seam.aligned, "the two input cards do not share both edges");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("the keyboard goes down the calculator as the eye does", { skip }, async () => {
  // Drawn in one order and written in another, the page took the keyboard from
  // the foot of the basket back up a screen to the answer it had passed over.
  for (const width of [390, 1280]) {
    await withApp(
      async (page, errors) => {
        const cards = await page.evaluate(() => {
          const stops = "a[href], button, input, select, summary, [tabindex='0']";
          const seen = [...document.querySelectorAll(stops)]
            .filter((el) => el.getClientRects().length && !el.disabled)
            .map((el) => el.closest(".m-grid .m-card, .m-more .m-card"))
            .filter(Boolean);
          return [...new Set(seen)].map((card) => {
            const { top, left, right } = card.getBoundingClientRect();
            return { name: card.className, top: Math.round(top), left, right };
          });
        });
        assert.ok(cards.length > 5, `only ${cards.length} cards hold a control`);
        cards.reduce((from, to) => {
          const beside = to.left >= from.right || to.right <= from.left;
          assert.ok(
            beside || to.top >= from.top,
            `${width}px: from «${from.name}» at y=${from.top} up to «${to.name}» at y=${to.top}`
          );
          return to;
        });
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/",
      { viewport: { width, height: 800 } }
    );
  }
});

/** `/credit/` with every part of its answer drawn, the button back included. */
const fillLoan = async (page) => {
  await page.fill("#crAmount", "100000");
  await page.fill("#crRate", "3,1");
  await page.fill("#crNet", "1200");
  await page.fill("#crPrice", "110000");
};

test("nothing drawn in a card leaves the card on a phone", { skip }, async () => {
  // A payslip's note held on one line, wider than a 360px card, runs the
  // amounts past the border with their euro signs cut off. The
  // document did not scroll, so no overflow check saw it. Every element of all
  // three cards, every disclosure open, both languages: the next long line
  // will be somewhere else. What sits in a scroll box is that box's to clip;
  // a box that hides its overflow is not one, so what it cuts off counts.
  // And at 200% text, where a payslip's longest word and widest figure no
  // longer fit a card side by side and the page scrolled sideways. `/salary/`
  // draws the same payslip and its presets in sections rather than cards,
  // `/sdelka/` is measured with a buyer's receipt and then a seller's,
  // `/credit/` with a loan, a reader's own rate, a pay and a price typed, and
  // `/ceni/`'s list and split table as they open and then with a search typed,
  // `/evropa/` with every ranking's table open, `/inflacia/` with a long sum,
  // `/kalendar/` with both lists.
  for (const [route, text] of [
    ["/", 100],
    ["/en/", 100],
    ["/", 200],
    ["/en/", 200],
    ["/salary/", 200],
    ["/en/salary/", 200],
    ["/obezshteteniya/", 200],
    ["/en/obezshteteniya/", 200],
    ["/sdelka/", 200],
    ["/kvadrati/", 200],
    ["/en/sdelka/", 200],
    ["/en/kvadrati/", 200],
    ["/credit/", 200],
    ["/en/credit/", 200],
    ["/ceni/", 200],
    ["/en/ceni/", 200],
    ["/evropa/", 200],
    ["/en/evropa/", 200],
    ["/inflacia/", 200],
    ["/en/inflacia/", 200],
    ["/za-decata/", 200],
    ["/en/za-decata/", 200],
    ["/honorar/", 200],
    ["/en/honorar/", 200],
    ["/kalendar/", 200],
    ["/en/kalendar/", 200],
  ]) {
    const calc = route === "/" || route === "/en/";
    const deal = route.includes("sdelka");
    const prices = route.includes("ceni");
    const loan = route.includes("credit");
    const europe = route.includes("evropa");
    const past = route.includes("inflacia");
    const calendar = route.includes("kalendar");
    const benefits = route.includes("obezshteteniya");
    await withApp(
      async (page, errors) => {
        if (text !== 100) await page.addStyleTag({ content: `html { font-size: ${text}% }` });
        const openAll = async () => {
          await page.waitForTimeout(300);
          await openRows(page);
          await page.evaluate(() => {
            for (const fold of document.querySelectorAll("main details")) fold.open = true;
          });
          await page.waitForTimeout(400);
        };
        const measure = async (where) => {
          const out = await page.evaluate(() => {
            const escaped = [];
            for (const card of document.querySelectorAll(
              ".m-card, main.salary > section, main.prices > *, main.europe > *, main.old > *, main.cal > *, main.benefits > *, main.taxback > *, main.contracts > *, main.squares > *"
            )) {
              const edge = card.getBoundingClientRect();
              for (const el of card.querySelectorAll("*")) {
                if (el.closest("svg")) continue;
                const box = el.getBoundingClientRect();
                if (box.width === 0 || box.height === 0) continue;
                // The card itself counts: `/ceni/`'s menu is a card that scrolls.
                let clipped = false;
                for (
                  let up = el.parentElement;
                  up && up !== card.parentElement;
                  up = up.parentElement
                ) {
                  if (/auto|scroll/.test(getComputedStyle(up).overflowX)) clipped = true;
                }
                if (clipped) continue;
                if (box.right > edge.right + 1 || box.left < edge.left - 1) {
                  escaped.push(
                    `${el.tagName.toLowerCase()} «${el.textContent.trim().slice(0, 40)}» ` +
                      `ends at ${Math.round(box.right)}px, its card at ${Math.round(edge.right)}px`
                  );
                }
              }
            }
            return escaped;
          });
          assert.deepEqual(
            out,
            [],
            `${where}: ${out.length} element(s) leave their card: ${out[0]}`
          );
          const page_ = await page.evaluate(() => document.documentElement.scrollWidth);
          assert.ok(page_ <= 360, `${where}: the page is ${page_}px wide in a 360px window`);
        };
        const where = `${route} at ${text}% text`;
        if (calc) {
          await page.locator("#inSalary").fill("5850");
          await page.locator("#inRent").fill("650");
          await page.locator("#inCash").fill("12000");
          await page.locator(".homeTog input[type=checkbox]").check();
        } else if (deal) {
          await page.locator("#dealPrice").fill("150000");
          await page.locator("#dealLoan").check();
          await page.locator("#dealNet").fill("2500");
          await page.locator("#dealBroker").check();
          await page.locator("#dealCommission").fill("2");
          await page.locator("#dealCommission").blur();
        } else if (loan) {
          await fillLoan(page);
        } else if (past) {
          await page.locator("#omSum").fill("150000");
        } else if (benefits) {
          await page.locator("#benPay").fill("5850");
        } else if (route.includes("za-decata")) {
          await page.evaluate(() => (document.querySelector(".ask details").open = true));
          await page.locator("#tbkPay").fill("600");
        } else if (route.includes("honorar")) {
          await page.locator("#ctrCost").fill("5850");
        } else if (route.includes("kvadrati")) {
          await page.locator("#sqrSum").fill("150000");
        } else if (!prices && !europe && !calendar) await page.locator("#salPay").fill("5850");
        await openAll();
        await measure(deal ? `${where}, buying` : where);
        if (prices) {
          await searchPrices(page, route.startsWith("/en/") ? "bread" : "хляб");
          await openAll();
          await measure(`${where}, searched`);
        }
        if (benefits) {
          for (const nth of [1, 2]) {
            await page.locator(".cases button").nth(nth).click();
            await openAll();
            await measure(`${where}, case ${nth + 1}`);
          }
        }
        if (deal) {
          await page.locator(".side .segbtn").nth(1).click();
          await page.selectOption("#dealAcq-d", "1");
          await page.selectOption("#dealAcq-m", "6");
          await page.selectOption("#dealAcq-y", "2024");
          await page.locator("#dealAcqPrice").fill("120000");
          await page.locator("#dealCommission").fill("2");
          await openAll();
          await measure(`${where}, selling`);
        }
        if (!calc) return assert.deepEqual(errors, [], errors.join(" | "));
        // The rent bar's «30%» label goes under the bar at any text size: hung
        // from it by a fixed offset, a label at 200% is drawn over the bar.
        const under = await page.evaluate(() => {
          const bar = document.querySelector(".m-card .strain").getBoundingClientRect();
          const label = [...document.querySelectorAll(".m-card i")].find((i) =>
            /30\s?%/.test(i.textContent)
          );
          return Math.round(label.getBoundingClientRect().top - bar.bottom);
        });
        assert.ok(under >= 0, `${where}: the rent bar's 30% label is drawn ${-under}px over it`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      route,
      { viewport: { width: 360, height: 780 } }
    );
  }
});

test(
  "the unit glyph sits in the gutter the field reserves, not over the digits",
  { skip },
  async () => {
    // `.field .unit::after` writes the € or the % inside the input's own box, and
    // the input's `padding-right` is the room set aside for it. Anchored from the
    // wrong edge it lands on the first digit the reader types: the glyph is
    // `pointer-events: none`, so there is nothing to click, nothing throws, the
    // field reports the right value, and «900» is on screen as a € painted over
    // the 9.
    //
    // Read as resolved offsets because a pseudo-element has no box to measure —
    // an absolutely positioned one resolves BOTH `left` and `right` to used
    // values, so the pair answers where it actually landed whichever of the two
    // the rule set. Over every unit on the page rather than the first: the next
    // suffix added is the case this is for. At 200% text too, where the glyph
    // doubles and a gutter fixed in px does not.
    for (const [route, text, boxes = 2] of [
      ["/", 100],
      ["/", 200],
      ["/en/sdelka/", 200],
      ["/en/kvadrati/", 200, 1],
      ["/en/credit/", 200],
      ["/credit/", 200],
    ]) {
      await withApp(async (page, errors) => {
        if (text !== 100) await page.addStyleTag({ content: `html { font-size: ${text}% }` });
        if (route.includes("sdelka")) await page.locator("#dealLoan").check();
        await page.waitForTimeout(300);
        const glyphs = await page.locator(".field .unit").evaluateAll((els) =>
          els.map((unit) => {
            const after = getComputedStyle(unit, "::after");
            const input = unit.querySelector("input");
            return {
              glyph: after.content,
              right: parseFloat(after.right),
              width: parseFloat(after.width),
              gutter: parseFloat(getComputedStyle(input).paddingRight),
            };
          })
        );
        const where = `${route} at ${text}% text`;
        assert.ok(
          glyphs.length >= boxes,
          `${where}: ${glyphs.length} unit suffixes are drawn, so this checks little`
        );
        for (const g of glyphs) {
          assert.ok(g.width > 0, `${where}: the ${g.glyph} suffix renders no glyph at all`);
          assert.ok(
            g.right >= 0 && g.right + g.width <= g.gutter,
            `${where}: the ${g.glyph} suffix reaches ${(g.right + g.width).toFixed(1)}px ` +
              `in from the field's right edge, past the ${g.gutter}px of padding the ` +
              "input keeps clear for it — so it is drawn over the reader's own digits"
          );
        }
        assert.deepEqual(errors, [], errors.join(" | "));
      }, route);
    }
  }
);

test("the groups add up to the amount at the top, folded or not", { skip }, async () => {
  // Five groups are drawn and the rest are one row, so a reader with a pencil
  // reaches the headline from what is on screen: each row is rounded on its
  // own, and half a euro a row is all the column may miss it by.
  await withApp(async (page, errors) => {
    const euros = (text) => Number(text.replace("−", "-").replace(/[^\d-]/g, ""));
    const adds = async (state) => {
      const parts = (await page.locator(".rank .rankhead .rv").allInnerTexts()).map(euros);
      const total = euros(await page.locator(".r-cost .r-eur").innerText());
      assert.ok(total > 0 && parts.length > 1, `${state}: ${parts} against ${total}`);
      // The answer says a fall in words, over the sum without its sign.
      const sum = Math.abs(parts.reduce((a, b) => a + b, 0));
      assert.ok(
        Math.abs(sum - total) <= (parts.length + 1) / 2,
        `${state}: ${parts.join(" + ")} does not come to ${total}`
      );
      return parts.length;
    };
    const rest = page.locator(".rank .rankrest");
    const folded = await adds("folded");
    assert.equal(await rest.count(), 1, "the groups left out are not a row of their own");

    // …and the rest are reachable. A cap with no way past it is a table that
    // decided for the reader which of their own groups they may see.
    await page.locator(".rank .rank-all").click();
    await rest.waitFor({ state: "detached" });
    assert.ok((await adds("unfolded")) > folded, "the show-all control unfolded nothing");
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

/**
 * Runs in the page. The links that stand alone and answer a finger over less
 * than `least` px, up and down or across, which is WCAG 2.5.8. Alone is with no
 * other word in the block around it: a link in a sentence is sized by its line,
 * and that is the rule's own exception. A map's region is out for another of
 * its exceptions, since the list under the map holds the same link.
 */
function underAFinger(least) {
  const words = (node) => node.textContent.replace(/[^\p{L}\p{N}]/gu, "").length;
  const alone = (a) => {
    let block = a.parentElement;
    while (getComputedStyle(block).display === "inline") block = block.parentElement;
    const linked = [...block.querySelectorAll("a")].filter((b) => b.checkVisibility());
    const shown = [...block.childNodes].filter((n) => n.nodeType === 3 || n.checkVisibility?.());
    const all = shown.reduce(
      (sum, n) => sum + (n.innerText ?? n.textContent).replace(/[^\p{L}\p{N}]/gu, "").length,
      0
    );
    return all <= linked.reduce((sum, b) => sum + words({ textContent: b.innerText }), 0);
  };
  const reach = (el, x, y, dx, dy) => {
    let n = 0;
    while (n < 40) {
      const hit = document.elementFromPoint(x + dx * (n + 1), y + dy * (n + 1));
      if (hit !== el && !el.contains(hit)) break;
      n++;
    }
    return n;
  };
  return [...document.querySelectorAll("main a")]
    .filter((a) => a.checkVisibility() && !a.closest("svg") && a.innerText.trim() && alone(a))
    .flatMap((a) => {
      a.scrollIntoView({ block: "center" });
      // Broken over two lines it is as easy to hit as the longer of them.
      const lines = [...a.getClientRects()].map((line) => {
        const [x, y] = [line.left + line.width / 2, line.top + line.height / 2];
        const across = 1 + reach(a, x, y, -1, 0) + reach(a, x, y, 1, 0);
        const down = 1 + reach(a, x, y, 0, -1) + reach(a, x, y, 0, 1);
        return [across, down];
      });
      if (lines.some((line) => Math.min(...line) >= least)) return [];
      const at = a.parentElement.className || a.parentElement.tagName;
      return [`«${a.innerText.trim().slice(0, 30)}» in ${at} answers ${lines[0].join("x")}`];
    });
}

test("every control on every page takes a thumb", { skip }, async () => {
  // WCAG 2.5.5, over every control a page draws and not a list of them, and
  // measured where a finger lands: a hit area clipped by its parent or lying
  // under the next row is as small as the box it was meant to grow. A rail is
  // seized along its length, so only its height is held, and every disclosure
  // is opened so that what it draws is measured too. `/sdelka/` is the second
  // calculator, filled so its receipt draws a citation to tap on every line,
  // and `/credit/` the third, filled so its answer and the way back to the
  // published rate are drawn; `/naem-ili-pokupka/` is given a price and a rate,
  // for the least own money and the same way back; `/ceni/` is searched, so its
  // box draws the button that clears it. What opens over the page lies on the
  // rest of it, so its own suite measures it (`verify_render_sheet.mjs`).
  let arrowsMeasured = 0;
  for (const path of BAR_ROUTES) {
    await withApp(
      async (page, errors) => {
        if (path.endsWith("/sdelka/")) {
          await page.fill("#dealPrice", "150000");
          await page.locator("#dealLoan").check();
        } else if (path.endsWith("/credit/")) {
          await fillLoan(page);
        } else if (path.endsWith("/naem-ili-pokupka/")) {
          await page.fill("#rbPrice", "150000");
          await page.fill("#rbRate", "3");
        } else if (path.endsWith("/ceni/")) {
          await searchPrices(page, "хляб");
        } else if (await page.locator(".homeTog input").count()) {
          await page.locator(".homeTog input").check();
          await page.locator("#inSalary").fill("1500");
          await page.locator(".remember input").check();
        }
        // A field typed into sends the tab bar out of the keyboard's way.
        await page.evaluate(() => document.activeElement?.blur());
        await settled(page);
        const { found, measured, arrows } = await page.evaluate(async () => {
          for (const d of document.querySelectorAll("details")) d.open = true;
          const shut = '[aria-expanded="false"]:not([aria-haspopup="dialog"])';
          for (const b of document.querySelectorAll(shut)) b.click();
          const frame = () => new Promise((done) => requestAnimationFrame(done));
          await frame();
          await frame();
          // The top bar scrolls away on a one-column screen, so its controls
          // are measured where a finger reaches them: at the top of the page.
          const masthead = document.querySelector("header.site");
          scrollTo(0, 0);
          for (let i = 0; i < 120 && masthead.getBoundingClientRect().top !== 0; i++) await frame();
          const box = (el) => {
            const r = el.getBoundingClientRect();
            const after = getComputedStyle(el, "::after");
            if (after.content === "none" || after.position !== "absolute") return r;
            const own = getComputedStyle(el);
            const left = r.left + parseFloat(own.borderLeftWidth) + parseFloat(after.left);
            const top = r.top + parseFloat(own.borderTopWidth) + parseFloat(after.top);
            return new DOMRect(left, top, parseFloat(after.width), parseFloat(after.height));
          };
          const found = [];
          const seen = new Set();
          // A link drawn as its mark alone is a target with no word around it, in a
          // column or beside a name. A link inside running text is a word of
          // its sentence, sized by the line it sits on (WCAG 2.5.8's inline
          // exception), and so is a mark closing a paragraph: those stay out.
          const arrows = [...document.querySelectorAll("main a")].filter(
            (a) => a.querySelector(".src-mark") && !a.textContent.trim() && !a.closest("p")
          );
          const controls = [
            ...document.querySelectorAll(
              'button, summary, select, input:not([type="hidden"]), nav a'
            ),
            ...arrows,
          ];
          for (const control of controls) {
            const el = /checkbox|radio/.test(control.type) ? control.closest("label") : control;
            if (seen.has(el) || !el.getClientRects().length || el.closest("a.skip")) continue;
            seen.add(el);
            if (!masthead.contains(el)) el.scrollIntoView({ block: "center" });
            const b = box(el);
            const name = `${el.tagName.toLowerCase()}.${el.className} «${el.textContent.trim().slice(0, 24)}»`;
            const rail = el.type === "range";
            if ((!rail && b.width < 43.5) || b.height < 43.5) {
              found.push(`${name} is ${Math.round(b.width)}x${Math.round(b.height)}`);
              continue;
            }
            // An arrow's own box is its column: a glyph grown by `.tap` alone
            // spills its taps over whatever stands beside it.
            const drawn = el.getBoundingClientRect().width;
            if (arrows.includes(el) && drawn < 43.5) {
              found.push(`${name} is drawn ${Math.round(drawn)}px wide, under its own column`);
              continue;
            }
            // The middle of each edge of a 44px square on the control's centre.
            const cx = b.left + b.width / 2;
            const cy = b.top + b.height / 2;
            for (const [dx, dy] of [
              [0, -21],
              [0, 21],
              [-21, 0],
              [21, 0],
            ]) {
              const hit = document.elementFromPoint(cx + dx, cy + dy);
              if (hit === el || el.contains(hit)) continue;
              found.push(
                `${name} loses the tap ${dx || dy}px off its centre to <${hit?.tagName}.${hit?.className}>`
              );
              break;
            }
          }
          return { found, measured: seen.size, arrows: arrows.filter((a) => seen.has(a)).length };
        });
        const thin = await page.evaluate(underAFinger, 24);
        arrowsMeasured += arrows;
        assert.ok(measured > 10, `${path} drew ${measured} controls, so nothing was measured`);
        assert.deepEqual(found, [], `${path}: ${found.length} control(s) under a thumb's width`);
        assert.deepEqual(thin, [], `${path}: ${thin.length} link(s) alone and under 24px`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true }
    );
  }
  assert.ok(arrowsMeasured > 0, "no page drew a source link alone, so none was measured");
});

test("every control on the calculator answers a click on its own middle", { skip }, async () => {
  // The test above is a phone's. On a desk the basket is one line a row, and a
  // hit area taller than its row lies over the row above: every «+» then opens
  // the group under the one it is drawn beside, and nothing looks wrong.
  for (const width of [1024, 1440]) {
    await withApp(
      async (page, errors) => {
        await page.locator(".homeTog input").check();
        const { measured, lost } = await page.evaluate(() => {
          const masthead = document.querySelector("header.site");
          const drawn = [
            ...document.querySelectorAll("main :is(button, summary, select, input, a)"),
          ].filter((el) => el.checkVisibility() && !el.closest("p"));
          const lost = drawn.filter((el) => {
            el.scrollIntoView({ block: "center" });
            const b = el.getClientRects()[0];
            const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
            return !(hit === el || el.contains(hit) || masthead.contains(hit));
          });
          return {
            measured: drawn.length,
            lost: lost.map(
              (el) =>
                `${el.tagName}.${el.className} «${el.ariaLabel || el.textContent.trim().slice(0, 30)}»`
            ),
          };
        });
        assert.ok(measured > 60, `${width}px drew ${measured} controls, so little was measured`);
        assert.deepEqual(lost, [], `${width}px: ${lost.length} controls lie under another`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/",
      { viewport: { width, height: 900 } }
    );
  }
});

test("the two marked links in the footer stay together", { skip }, async () => {
  // The source and the Facebook page are one item of the footer's grid. Apart,
  // the row count decided where each went: one finished a line and the other
  // opened the next alone, a stray rather than the pair it is. In rows they
  // share a line, at a width where the line is tight; in a desk's columns one
  // stands right under the other.
  for (const [width, columns] of [
    [700, false],
    [1100, true],
  ]) {
    await withApp(
      async (page, errors) => {
        const at = await page.evaluate(() =>
          [...document.querySelectorAll("footer.site .marks a")].map((a) => {
            const { left, top, bottom } = a.getBoundingClientRect();
            return { left: Math.round(left), top: Math.round(top), bottom: Math.round(bottom) };
          })
        );
        const said = `${width}px: ${JSON.stringify(at)}`;
        assert.equal(at.length, 2, `the footer carries not two marked links: ${said}`);
        if (columns) {
          assert.equal(at[0].left, at[1].left, `the pair is not one column: ${said}`);
          assert.ok(at[1].top >= at[0].bottom && at[1].top - at[0].bottom < 12, said);
        } else {
          assert.equal(at[0].top, at[1].top, `one of the pair is alone on its row: ${said}`);
        }
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/",
      { viewport: { width, height: 800 } }
    );
  }
});

test("the footer marks the answer the reader is on, as the menu does", { skip }, async () => {
  // A page holds several answers, told apart by the address's fragment. Reading
  // the page's name alone, the footer kept «Болничен» marked under a page whose
  // menu and whose figure both said «Майчинство».
  for (const path of ["/obezshteteniya/", "/obezshteteniya/#maternity", "/sdelka/#sell"]) {
    await withApp(async (page, errors) => {
      const at = (box) =>
        page
          .locator(`${box} a[aria-current]`)
          .evaluateAll((links) =>
            links.filter((a) => a.getClientRects().length).map((a) => a.getAttribute("href"))
          );
      assert.deepEqual(await at("footer.site .pages"), [path]);
      assert.deepEqual(await at("nav.sub"), [path]);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, path);
  }
});

test(
  "the list of every page ends on its lists, and does not lead to itself",
  { skip },
  async () => {
    // «Колко души ползват Вярно» hung under the last tab with no name over it, and
    // the footer's one link to the site's pages opened the page it stood on.
    for (const [path, width] of [
      ["/vsichko/", 390],
      ["/en/vsichko/", 1440],
    ]) {
      await withApp(
        async (page, errors) => {
          const lang = path.startsWith("/en/") ? "en" : "bg";
          const links = page.locator("footer.site a:visible");
          const hrefs = await links.evaluateAll((all) => all.map((a) => a.getAttribute("href")));
          assert.ok(!hrefs.includes(path), `${path} at ${width}px leads to itself`);
          // With no counter to answer, the line that holds its number is the name.
          assert.equal(hrefs.at(-1), langHref("/posetiteli/", lang));
          assert.equal((await links.last().innerText()).trim(), COPY.visitsH1[lang]);
          assert.equal(await page.locator("main > :not(h1, section)").count(), 0, "under no name");
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        path,
        { viewport: { width, height: 800 } }
      );
    }
  }
);

test("a table folded on a desk opens whole, and moves nothing above it", { skip }, async () => {
  // The words' 20rem cuts a table of cities and scrolls it sideways, with an
  // empty page beside it. Columns side by side cut theirs first where they are
  // narrowest: two as the page takes them, at 64em, and three at the frame's end.
  const folding = ["/market/", "/market/sofiya/", "/credit/", "/how/"];
  for (const [path, width] of folding.flatMap((p) => [1024, 1280].map((w) => [p, w]))) {
    await withApp(
      async (page, errors) => {
        const folds = page.locator("main .desk details:not(.fold):has(.scroll)");
        assert.ok(await folds.count(), `${path} folds no table under a section`);
        const { cut, moved } = await page.evaluate(() => {
          for (const fold of document.querySelectorAll("main details.fold")) fold.open = true;
          const tops = () =>
            // A section that opens on a chart has no `.show` to measure (`desk.css`).
            [
              ...document.querySelectorAll(
                "main .desk > .show, main .desk > .show > figure:first-child .plot"
              ),
            ]
              .filter((el) => el.getClientRects().length)
              .map((el) =>
                Math.round(
                  el.getBoundingClientRect().top - el.closest(".desk").getBoundingClientRect().top
                )
              );
          const before = tops();
          for (const fold of document.querySelectorAll("main details")) fold.open = true;
          return {
            moved: tops().filter((top, i) => top !== before[i]).length,
            cut: [...document.querySelectorAll("main .scroll")]
              .filter((box) => box.scrollWidth > box.clientWidth + 2)
              .map(
                (box) =>
                  `${box.getAttribute("aria-label")}: ${box.clientWidth} of ${box.scrollWidth}`
              ),
          };
        });
        assert.deepEqual(cut, [], `${path} at ${width} cuts a table: ${cut.join(" | ")}`);
        assert.equal(moved, 0, `${path}: opening a fold moved the figure beside it`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      { viewport: { width, height: 800 } }
    );
  }
});

test(
  "on a desk a section's figure is under its heading, and its chart is not stretched",
  { skip },
  async () => {
    // One section with its figure over the chart and the next with it under the
    // heading is two pages' layouts on one. And a plot in a grid takes the height
    // of the words beside it: at 1040px «+15%» stood 25px off its gridline.
    for (const [path, width] of ["/how/", "/market/", "/market/sofiya/"].flatMap((p) =>
      [1040, 1440].map((w) => [p, w])
    )) {
      await withApp(
        async (page) => {
          const opening = await page.evaluate(() =>
            [...document.querySelectorAll("main .desk")]
              .filter((el) => el.querySelector(":scope > .show > figure:first-child .reads.figure"))
              .map((el) => {
                const box = (what) => el.querySelector(what)?.getBoundingClientRect();
                const [plot, pane, reads] = [".plot", ".plot .pane", ".reads"].map(box);
                const heading = box("h2");
                return {
                  left: reads.left - el.getBoundingClientRect().left,
                  over: heading ? Math.round(reads.top - heading.bottom) : null,
                  beside: plot.left > reads.left + 100 && plot.top < reads.top + 40,
                  years: Math.round(plot.height - pane.height),
                };
              })
          );
          assert.ok(opening.length, `${path} opens no section on a chart`);
          for (const { left, over, beside, years } of opening) {
            assert.ok(left < 2 && beside, `${path} at ${width}: ${left}px in, beside: ${beside}`);
            if (over !== null) assert.ok(over < 16, `${path}: ${over}px under its heading`);
            assert.ok(years < 24, `${path} at ${width}: ${years}px of plot under its own box`);
          }
        },
        path,
        { viewport: { width, height: 900 } }
      );
    }
  }
);

test(
  "every section's figure stands as far under its heading as the next one's",
  {
    skip,
  },
  async () => {
    // Over a plot it came 22px under, and with no plot 10: two rhythms down a page.
    for (const [path, width] of ["/how/", "/market/", "/salary/"].flatMap((p) =>
      [390, 1440].map((w) => [p, w])
    )) {
      await withApp(
        async (page) => {
          const gaps = await page.evaluate(() =>
            [...document.querySelectorAll("main section h2")]
              .filter((h) => !h.closest("details"))
              .flatMap((h) => {
                const figure = h.closest("section").querySelector(".reads.figure");
                if (!figure || !figure.getClientRects().length) return [];
                const [over, box] = [h, figure].map((el) => el.getBoundingClientRect());
                const px = Math.round(box.top - over.bottom);
                return px >= 0 && px < 30 ? [`${px}px`] : [];
              })
          );
          assert.ok(gaps.length > 1, `${path} at ${width} has ${gaps.length} such sections`);
          assert.equal(new Set(gaps).size, 1, `${path} at ${width}: ${gaps.join(" ")}`);
        },
        path,
        { viewport: { width, height: 900 } }
      );
    }
  }
);

test("no word is cut in two where its box ends", { skip }, async () => {
  // «57,8 млр» over «д. €»: a figure or a name wider than its column breaks
  // anywhere, and nothing overflows for another test to see. Tiles are narrowest
  // where three stand abreast, a table's names on the smallest phone. An address
  // may break anywhere.
  for (const [path, width] of BAR_ROUTES.flatMap((p) => [320, 1280].map((w) => [p, w]))) {
    await withApp(
      async (page, errors) => {
        const { read, cut } = await page.evaluate(() => {
          for (const d of document.querySelectorAll("details")) d.open = true;
          const out = (el) => {
            for (let at = el; at; at = at.parentElement) {
              if (at.matches("svg, code, script, style, .vh")) return true;
              if (getComputedStyle(at).clipPath !== "none") return true;
            }
            return !el.getClientRects().length;
          };
          const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          const range = document.createRange();
          const cut = [];
          let read = 0;
          while (texts.nextNode()) {
            const { currentNode: text } = texts;
            if (!text.data.trim() || out(text.parentElement)) continue;
            for (const { 0: run, index } of text.data.matchAll(/[^\s\u00a0]+/g)) {
              if (/[/@_#]/.test(run)) continue;
              for (const { 0: word, index: from } of run.matchAll(/[^\u2010-\u2015-]+/g)) {
                read++;
                range.setStart(text, index + from);
                range.setEnd(text, index + from + word.length);
                const lines = [...range.getClientRects()].filter((r) => r.width > 0.5);
                if (lines.length > 1 && lines.at(-1).top - lines[0].top > 4) {
                  cut.push(`${word} in «${text.data.trim().slice(0, 40)}»`);
                }
              }
            }
          }
          return { read, cut };
        });
        assert.ok(read > 100, `${path} was read as ${read} words`);
        assert.deepEqual(cut, [], `${path} at ${width} cuts ${cut.join(" | ")}`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      { viewport: { width, height: 800 } }
    );
  }
});

test("the two halves of a long table have one head", { skip }, async () => {
  // The rows run down two columns under a repeated head, and a head drawn with
  // another rule or at another height reads as a second table.
  await withApp(async (page, errors) => {
    const heads = await page.evaluate(() =>
      [...document.querySelectorAll("main .abreast thead")]
        .filter((head) => head.getClientRects().length)
        .map((head) =>
          [...head.rows].map((row) => {
            const { borderBottomWidth, alignItems } = getComputedStyle(row);
            const { bottom } = row.getBoundingClientRect();
            return `${borderBottomWidth} ${alignItems} ${Math.round(bottom)}`;
          })
        )
    );
    assert.ok(heads.length >= 2, `only ${heads.length} long tables were drawn`);
    for (const [left, right] of heads) assert.equal(right, left);
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/market/");
});

test(
  "every segmented control on the calculator shows which half is pressed",
  { skip },
  async () => {
    // A rule over ALL of them, and that is what makes it worth writing: the
    // failure it catches is a class rather than an instance. `.seg` / `.segbtn`
    // had lived in `BasketEditor`'s scoped `<style>`, so Svelte gave the rules to
    // that component's markup and to nothing else — and `PayField`, which writes
    // the same class names, rendered the browser default: two 2px-outset Arial
    // boxes, identical whichever was pressed, in a fill that ignored the theme.
    //
    // What that cost is the selected state on the control that decides whether
    // the number a reader typed is read as net or as gross, about a third apart,
    // with every figure on the page derived from it.
    //
    // **The font check is the half that generalises.** Two different backgrounds
    // could be arranged by accident; a control drawn in the UA's font is one no
    // stylesheet reached at all, which is the shape of the bug rather than this
    // instance of it.
    await withApp(async (page, errors) => {
      const groups = await page.evaluate(() =>
        [...document.querySelectorAll(".m-grid .seg")].map((seg) => ({
          label: seg.getAttribute("aria-label") ?? "?",
          buttons: [...seg.querySelectorAll(".segbtn")].map((b) => {
            const s = getComputedStyle(b);
            return {
              text: b.innerText.trim(),
              pressed: b.getAttribute("aria-pressed") === "true",
              bg: s.backgroundColor,
              font: s.fontFamily,
              height: Math.round(b.getBoundingClientRect().height),
            };
          }),
        }))
      );
      assert.ok(groups.length >= 2, `the calculator drew ${groups.length} segmented controls`);

      for (const g of groups) {
        const on = g.buttons.filter((b) => b.pressed);
        const off = g.buttons.filter((b) => !b.pressed);
        assert.ok(
          on.length === 1 && off.length >= 1,
          `"${g.label}" has ${on.length} pressed halves`
        );
        assert.notEqual(
          on[0].bg,
          off[0].bg,
          `"${g.label}" paints its pressed and unpressed halves the same (${on[0].bg}), so ` +
            "nothing on screen says which reading is in force"
        );
        for (const b of g.buttons) {
          assert.match(
            b.font,
            /Plex Sans/,
            `"${g.label}" draws "${b.text}" in ${b.font} — no stylesheet reached it, which is what ` +
              "a class name copied into a second component gets when the rules are scoped to the first"
          );
          // WCAG 2.5.8 asks 24x24 of a pointer target. These decide what every
          // figure under them means, so they are not held at the minimum.
          assert.ok(b.height >= 32, `"${g.label}" draws "${b.text}" ${b.height}px tall`);
        }
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    });
  }
);

test("every hint on the calculator is drawn as a hint", { skip }, async () => {
  // The same class as the segmented controls above: `.hint` is styled by
  // `card.css` only inside a `.field`, so one written beside a toggle instead
  // renders at body size in ink, louder than the label it qualifies. Every
  // hint, with the home block open so its own hints are on the page too.
  await withApp(async (page, errors) => {
    await page.locator(".homeTog input").check();
    const loud = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.cssText = "color: var(--muted); font-size: var(--fs-small)";
      document.body.append(probe);
      const { color, fontSize } = getComputedStyle(probe);
      probe.remove();
      return [...document.querySelectorAll(".m-grid .hint")]
        .filter((el) => el.getClientRects().length)
        .map((el) => [getComputedStyle(el), el.innerText.trim().slice(0, 30)])
        .filter(([s]) => s.color !== color || parseFloat(s.fontSize) > parseFloat(fontSize))
        .map(([s, text]) => `«${text}» at ${s.fontSize} in ${s.color}`);
    });
    assert.deepEqual(loud, [], `hints drawn louder than a hint: ${loud.join(" | ")}`);
    assert.deepEqual(errors, [], errors.join(" | "));
  });
});

test("every keyboard stop draws the site's own focus ring, in both themes", { skip }, async () => {
  // A rule over ALL of them, which is the point: a list of selectors has to be
  // kept level with the markup, and a control left off it falls to Chrome's own
  // `1px auto rgb(16, 16, 16)`, a near-black hairline in BOTH themes, so on the
  // dark ground a keyboard reader has no visible focus at all.
  //
  // Driven with the real Tab key so the browser's own order is walked, and
  // asserted on the computed outline rather than on a stylesheet: what a reader
  // receives is the effect.
  const REAL = /rgb\(28, 107, 84\)|rgb\(79, 176, 143\)/;
  for (const route of [
    "/",
    "/market/",
    "/credit/",
    "/how/",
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
    "/kalendar/",
    "/posetiteli/",
  ]) {
    for (const theme of ["light", "dark"]) {
      await withApp(
        async (page) => {
          await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
          const bare = [];
          let stops = 0;
          for (let i = 0; i < 140; i++) {
            await page.keyboard.press("Tab");
            const s = await page.evaluate(() => {
              const el = document.activeElement;
              if (!el || el === document.body || el === document.documentElement) return null;
              const cs = getComputedStyle(el);
              return {
                what: `${el.tagName.toLowerCase()}${el.getAttribute("tabindex") ? `[tabindex]` : ""}`,
                ring: cs.outlineStyle === "none" ? "none" : `${cs.outlineWidth} ${cs.outlineColor}`,
              };
            });
            if (!s) break;
            stops++;
            if (!REAL.test(s.ring)) bare.push(`${s.what} → ${s.ring}`);
          }
          assert.ok(stops > 5, `${route} offered ${stops} keyboard stops`);
          assert.deepEqual(
            [...new Set(bare)],
            [],
            `${route} ${theme}: stops with no focus ring of ours — ${[...new Set(bare)].join(" | ")}`
          );
        },
        route,
        { viewport: { width: 1280, height: 900 } }
      );
    }
  }
});

test("a chart or a map that is pressed draws no ring round itself", { skip }, async () => {
  // The browser's own sheet rings anything in an SVG on plain `:focus`: 5px of
  // near-black round the plot a reader has just tapped, until they tap elsewhere.
  // The ring belongs to the keyboard, and `:focus-visible` is what draws it.
  const ring = (page) =>
    page.evaluate(() => {
      const el = document.activeElement;
      return { in: Boolean(el?.closest("svg")), outline: getComputedStyle(el).outlineStyle };
    });
  for (const [path, mark] of [
    ["/market/", "figure.chart svg.pane"],
    ["/kvadrati/", "svg a"],
  ]) {
    for (const context of [{ viewport: { width: 1280, height: 900 } }, THUMB]) {
      await withApp(
        async (page) => {
          // The press is what is measured, not the page an област leads to.
          await page.evaluate(() => addEventListener("click", (e) => e.preventDefault(), true));
          const el = page.locator(`main ${mark}`).locator("visible=true").first();
          const said = `${path} at ${context.viewport.width}px`;
          await el.scrollIntoViewIfNeeded();
          await (context.hasTouch ? el.tap({ force: true }) : el.click({ force: true }));
          const pressed = await ring(page);
          assert.ok(pressed.in, `${said} did not take the press`);
          assert.equal(pressed.outline, "none", `${said} is ringed when pressed`);
          await page.keyboard.press("Tab");
          await page.keyboard.press("Shift+Tab");
          const reached = await ring(page);
          assert.ok(reached.in, `${said} is no stop for the keyboard`);
          assert.notEqual(reached.outline, "none", `${said} has no keyboard ring`);
        },
        path,
        context
      );
    }
  }
});

test("a finger slides along a chart, and up or down it scrolls the page", { skip }, async () => {
  // Real touch events, since the browser is what has to be told which drag is
  // whose: left to itself it takes the sideways one for a swipe, one point is
  // read, and a drag begun near the edge goes back a page.
  for (const [path, chart, says] of [
    ["/market/", "#prices .plotted", ".reads"],
    ["/kalendar/", ".lead .plotted", ".reads"],
    ["/inflacia/", ".path .plot", ".tip"],
  ]) {
    await withApp(
      async (page) => {
        const pane = page.locator(`main ${chart} svg.pane`).first();
        await pane.evaluate((el) => el.scrollIntoView({ block: "center" }));
        const box = await pane.boundingBox();
        const touch = await page.context().newCDPSession(page);
        const send = (type, touchPoints) =>
          touch.send("Input.dispatchTouchEvent", { type, touchPoints });
        const drag = async (dx, dy) => {
          const from = { x: box.x + 40, y: box.y + box.height / 2 };
          const read = [];
          await send("touchStart", [from]);
          for (let i = 1; i <= 8; i += 1) {
            await send("touchMove", [{ x: from.x + i * dx, y: from.y + i * dy }]);
            await page.waitForTimeout(20);
            read.push(await page.locator(`main ${chart} ${says}`).first().textContent());
          }
          await send("touchEnd", []);
          await page.waitForTimeout(150);
          return new Set(read).size;
        };
        const at = () => page.evaluate(() => [location.pathname, Math.round(scrollY)]);
        const before = await at();
        const points = await drag(24, 0);
        assert.ok(points >= 5, `${path}: a finger across eight steps read ${points} points`);
        assert.deepEqual(await at(), before, `${path}: the drag moved the page`);
        await drag(0, -24);
        const [, y] = await at();
        assert.ok(y > before[1] + 60, `${path}: a finger drawn up the chart scrolled ${y}px`);
      },
      path,
      THUMB
    );
  }
});

test("reading a chart moves nothing, whichever point is read", { skip }, async () => {
  // The line stands between the title and the plot, so one more row in it moves
  // the plot under the finger that is reading it. Every point of every chart,
  // since the longest is rarely the newest: «−1,9%» fits where «+14,3%» wraps.
  for (const [path, width] of [
    ["/market/", 360],
    ["/en/market/", 1280],
    ["/credit/", 320],
    ["/en/credit/", 1024],
    ["/how/", 360],
    ["/en/kalendar/", 390],
    ["/kalendar/", 1280],
    ["/market/sofiya/", 360],
    ["/naem-ili-pokupka/", 360],
    ["/salary/", 360],
  ]) {
    await withApp(
      async (page, errors) => {
        const charts = await page.locator("main .plotted").evaluateAll(async (all) => {
          for (const fold of document.querySelectorAll("details")) fold.open = true;
          const drawn = () => new Promise((go) => setTimeout(go));
          await drawn();
          const out = [];
          for (const chart of all) {
            const pane = chart.querySelector("svg.pane");
            const line = chart.querySelector(".reads");
            const press = async (key) => {
              pane.dispatchEvent(new KeyboardEvent("keydown", { key }));
              await drawn();
            };
            const said = [chart.querySelector(".aloud").textContent];
            const from = { height: line.offsetHeight, text: line.innerText };
            const points = pane.querySelectorAll(".plot-hit, .plot-bar").length;
            const moved = [];
            await press("Home");
            for (let i = 0; i < points; i += 1) {
              if (line.offsetHeight !== from.height) moved.push(line.innerText);
              if (i === 0) said.push(chart.querySelector(".aloud").textContent);
              await press("ArrowRight");
            }
            await press("Escape");
            said.push(chart.querySelector(".aloud").textContent);
            const back = line.innerText === from.text;
            out.push({ where: chart.closest("[id]")?.id, points, moved, back, said });
          }
          return out;
        });
        assert.ok(charts.length > 0, `${path} draws no chart`);
        for (const { where, points, moved, back, said } of charts) {
          const at = `${path} #${where} at ${width}px`;
          assert.ok(points > 1, `${at}: ${points} points`);
          assert.deepEqual(moved, [], `${at}: another height on these readings`);
          assert.ok(back, `${at}: Escape does not bring the reading at rest back`);
          // Heard when the reader moves it, and never of its own accord.
          assert.deepEqual([said[0], said[2]], ["", ""], `${at}: says «${said}» at rest`);
          assert.ok(said[1].length > 0, `${at}: a move is not heard`);
        }
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      { viewport: { width, height: 900 } }
    );
  }
});

test("high contrast keeps the bars, the swatches and the page's mark", { skip }, async () => {
  // The browser drops every ground there, so a part that is nothing but a ground
  // is gone: the key of a map that kept its shades, the bars of a comparison, the
  // fill that says which page this is.
  for (const [path, parts] of [
    ["/market/", ["main .step i"]],
    ["/evropa/", ["main .rail i"]],
    ["/salary/", ["main .pay-bar > *"]],
  ]) {
    await withApp(
      async (page, errors) => {
        const seen = await page.evaluate((selectors) => {
          const ground = getComputedStyle(document.body).backgroundColor;
          const blank = selectors.filter((selector) => {
            const all = [...document.querySelectorAll(selector)];
            return !all.length || all.some((el) => getComputedStyle(el).backgroundColor === ground);
          });
          const here = document.querySelector("nav.sub [aria-current]");
          return { blank, here: getComputedStyle(here).outlineStyle };
        }, parts);
        assert.deepEqual(seen.blank, [], `${path}: drawn in the colour of the page`);
        assert.equal(seen.here, "solid", `${path}: nothing marks the page in its menu`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      path,
      { forcedColors: "active" }
    );
  }
});

test.after(shutdown);
