#!/usr/bin/env node
/**
 * The way between pages, in a browser: the phone's tab bar, the row of one
 * tab's pages, the wide screen's menus and the calculator's tiles.
 *
 * `verify_render_prerender.mjs` holds that `nav.js` reaches every page the
 * build writes. This holds that what a reader is handed to get there works:
 * the right entry is current on every kind of page in both languages, the tab
 * bar never sits over what it leads to, every page is on the wide bar or in
 * one of its menus, and each menu opens and closes the way a disclosure has to.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { shipped } from "./render-dist.mjs";
import { BAR, DIRECTORY, TOOLS, toolsIn } from "../src/lib/nav.js";
import { payloadsFor } from "../src/lib/payloads.js";
import { langHref } from "../src/lib/stores.js";
import { sofiaDay } from "../src/lib/view/freshness.js";
import { DEAL_EXAMPLE_PRICE, toolFigures } from "../src/lib/view/nav.js";
import { COPY } from "../src/lib/content.js";

test.after(shutdown);

const PHONE = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };
const WIDE = { viewport: { width: 1280, height: 800 } };

/**
 * Every kind of page: the tab it sits under, its entry in that tab's row, and
 * the wide bar's word for it, which differs from the tab where a group has a
 * word on the wide bar and no tab on a phone.
 */
const PAGES = [
  ["/", "calc", null, "calc"],
  ["/ceni/", "prices", "prices", "prices"],
  ["/inflacia/", "prices", "oldmoney", "prices"],
  ["/salary/", "salary", "salary", "salary"],
  ["/obezshteteniya/", "salary", "benefits", "salary"],
  ["/market/", "housing", "market", "housing"],
  ["/market/varna/", "housing", "cities", "housing"],
  ["/naem-ili-pokupka/", "housing", "rentbuy", "housing"],
  ["/kvadrati/", "housing", "squares", "housing"],
  ["/sdelka/", "housing", "deal", "housing"],
  ["/credit/", "housing", "credit", "housing"],
  ["/how/", "all", null, "numbers"],
  ["/evropa/", "all", null, "numbers"],
  ["/za-decata/", "salary", "taxback", "salary"],
  ["/honorar/", "salary", "contracts", "salary"],
  ["/kalendar/", "all", null, "numbers"],
  ["/legal/", "all", null, null],
  ["/support/", "all", null, null],
  ["/posetiteli/", "all", null, null],
  ["/vsichko/", "all", null, null],
];

/**
 * The least two labels in a row of them are drawn apart: over twice a word
 * space, so «Заплата» and «Жилище» never read as one phrase.
 */
const APART = 8;

/**
 * Where labels on one line are drawn too close, or a link runs over another.
 * By line, because at 200% text the housing row takes a second one.
 */
function crowded([links, word, apart]) {
  const drawn = [...document.querySelectorAll(links)]
    .filter((a) => a.getClientRects().length && !a.closest("[hidden]"))
    .map((a) => {
      const range = document.createRange();
      range.selectNodeContents(a.querySelector(word));
      return {
        text: a.innerText.trim(),
        link: a.getBoundingClientRect(),
        word: range.getBoundingClientRect(),
      };
    })
    .sort((a, b) => a.link.left - b.link.left);
  const level = (a, b) => a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  return drawn.flatMap((was, i) =>
    drawn
      .slice(i + 1)
      .filter((now) => level(was.link, now.link))
      .flatMap((now) => {
        const gap = Math.round(now.word.left - was.word.right);
        return [
          ...(gap < apart ? [`«${was.text}» and «${now.text}» are ${gap}px apart`] : []),
          ...(now.link.left < was.link.right - 0.5
            ? [`«${was.text}» runs over «${now.text}»`]
            : []),
        ];
      })
  );
}
const ROWS = [
  ["header.site nav.routes a.route", ".word"],
  ["nav.sub a.part", "span:last-child"],
];

const TABS = BAR.filter((item) => item.on !== "wide");
const WORDS = BAR.filter((item) => item.on !== "phone");
const MENUS = BAR.filter((item) => item.menu);
// The group's last page, so the entry its panel marks is not the one the
// served link goes to.
const insideOf = (menu) => toolsIn(menu.id).findLast((tool) => !tool.href.includes("#")).href;
const hrefOf = (list, id, lang) => langHref(list.find((item) => item.id === id).href, lang);

/** What the reader is shown of a nav: its drawn links, in order. */
function drawn(selector) {
  const nav = document.querySelector(selector);
  if (!nav) return null;
  const box = nav.getBoundingClientRect();
  const links = [...nav.querySelectorAll("a, button")]
    .filter((el) => el.getClientRects().length && !el.closest("[hidden]"))
    .map((el) => {
      const r = el.getBoundingClientRect();
      return {
        href: el.getAttribute("href"),
        text: el.innerText.replace(/\s+/g, " ").trim(),
        current: el.getAttribute("aria-current"),
        left: r.left,
        right: r.right,
        top: r.top,
        width: r.width,
        height: r.height,
      };
    });
  return { top: box.top, bottom: box.bottom, position: getComputedStyle(nav).position, links };
}

for (const [path, tab, part] of PAGES) {
  for (const lang of ["bg", "en"]) {
    const url = langHref(path, lang);
    test(
      `on a phone, ${url} is under «${tab}»${part ? ` and «${part}»` : ""}`,
      { skip },
      async () => {
        await withApp(
          async (page, errors) => {
            const bar = await page.evaluate(drawn, "header.site nav.routes");
            const vh = await page.evaluate(() => innerHeight);
            assert.equal(bar.position, "fixed", `${url}: the tab bar is not fixed`);
            assert.ok(Math.abs(bar.bottom - vh) <= 1, `${url}: the tab bar is not at the bottom`);
            // Five: the most a thumb tells apart at a glance, and what the labels
            // are sized to fit at 320px. A sixth page belongs on `/vsichko/`.
            assert.equal(bar.links.length, 5, `${url}: the tab bar has ${bar.links.length} tabs`);
            assert.deepEqual(
              bar.links.map((l) => [l.href, l.text]),
              TABS.map((item) => [langHref(item.href, lang), item.label[lang]]),
              `${url}: the tab bar is not the five tabs, each with its word`
            );
            assert.deepEqual(
              bar.links.filter((l) => l.current).map((l) => l.href),
              [hrefOf(TABS, tab, lang)],
              `${url}: the wrong tab is current`
            );
            for (const l of bar.links) {
              assert.ok(l.width >= 44 && l.height >= 44, `${url}: «${l.text}» is under 44x44`);
            }

            const row = await page.evaluate(drawn, "nav.sub");
            if (!part) {
              assert.equal(row, null, `${url} draws a row of pages and its tab has one`);
            } else {
              assert.deepEqual(
                row.links.map((l) => l.href),
                toolsIn(tab).map((tool) => langHref(tool.href, lang)),
                `${url}: the row is not the pages under «${tab}»`
              );
              assert.deepEqual(
                row.links.filter((l) => l.current).map((l) => l.href),
                [hrefOf(TOOLS, part, lang)],
                `${url}: the wrong page is current in the row`
              );
            }
            assert.deepEqual(errors, [], errors.join(" | "));
          },
          url,
          PHONE
        );
      }
    );
  }
}

test("the 404 is under no tab, and still has all five", { skip }, async () => {
  await withApp(
    async (page, errors) => {
      const bar = await page.evaluate(drawn, "header.site nav.routes");
      assert.equal(bar.links.length, 5);
      assert.deepEqual(
        bar.links.filter((l) => l.current),
        [],
        "a page that does not exist is under a tab"
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/404.html",
    PHONE
  );
  // One document answers for both trees, and says it in the tree's language.
  for (const [url, heading] of [
    ["/nyama-takava/", "Тази страница я няма"],
    ["/en/no-such-page/", "This page isn't here"],
  ]) {
    await withApp(
      async (page) => assert.equal((await page.locator("h1").innerText()).trim(), heading, url),
      url,
      PHONE
    );
  }
});

test("on a wide screen the bar marks each page, as a filled shape", { skip }, async () => {
  // One row of words, and a group as the button over its pages, so the current
  // entry on a housing or a numbers page is the button. The filled shape is the
  // mark a reader finds from across a desk, and it is checked as a background
  // that is not the bar's own.
  for (const [path, , part, want] of PAGES) {
    for (const lang of ["bg", "en"]) {
      const url = langHref(path, lang);
      await withApp(
        async (page, errors) => {
          const bar = await page.evaluate(drawn, "header.site nav.routes");
          assert.deepEqual(
            bar.links.map((l) => l.text),
            WORDS.map((item) => item.label[lang]),
            `${url}: the bar is not its words`
          );
          const current = await page.evaluate(() =>
            [...document.querySelectorAll("header.site nav.routes [aria-current]")]
              .filter((el) => el.getClientRects().length)
              .map((el) => [el.innerText.trim(), getComputedStyle(el).backgroundColor])
          );
          const label = want && WORDS.find((item) => item.id === want).label[lang];
          assert.deepEqual(
            current.map(([text]) => text),
            label ? [label] : [],
            `${url}: the wrong entry is current`
          );
          for (const [text, fill] of current) {
            assert.ok(
              !/rgba\(0, 0, 0, 0\)|transparent/.test(fill),
              `${url}: «${text}» is unfilled`
            );
          }
          const row = await page.evaluate(drawn, "nav.sub");
          assert.equal(Boolean(row), Boolean(part), `${url}: the row of pages is wrong`);
          if (part) {
            const hit = row.links.filter((l) => l.current).map((l) => l.href);
            assert.deepEqual(hit, [hrefOf(TOOLS, part, lang)], `${url}: wrong entry in the row`);
          }
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        url,
        WIDE
      );
    }
  }
});

test("at 960px, the narrowest wide bar, the masthead is one row", { skip }, async () => {
  // A sixth word on the bar put the theme and language buttons on a second
  // row under it in both languages, so the bar holds what fits here
  // (`nav.js#BAR`) and the directory holds the rest.
  for (const url of ["/", "/en/"]) {
    await withApp(
      async (page, errors) => {
        const rows = await page.evaluate(() =>
          [
            ...document.querySelectorAll(
              "header.site :is(.brand, nav.routes :is(a, button), .controls > *)"
            ),
          ]
            .filter((el) => el.getClientRects().length)
            .map((el) => [el.innerText.trim(), Math.round(el.getBoundingClientRect().bottom)])
        );
        const low = Math.max(...rows.map(([, y]) => y));
        const first = Math.min(...rows.map(([, y]) => y));
        assert.ok(
          low - first < 24,
          `${url}: ${rows.filter(([, y]) => y - first >= 24).map(([w]) => `«${w}»`)} ` +
            "sit on a second row"
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      url,
      { viewport: { width: 960, height: 800 } }
    );
  }
});

test(
  "five tab labels fit a 320px phone, in both languages, at 11px or more",
  { skip },
  async () => {
    for (const url of ["/", "/en/"]) {
      await withApp(
        async (page, errors) => {
          const tabs = await page.evaluate(() =>
            [...document.querySelectorAll("header.site nav.routes .word")]
              .filter((el) => el.getClientRects().length)
              .map((el) => {
                const r = el.getBoundingClientRect();
                return {
                  text: el.innerText,
                  size: parseFloat(getComputedStyle(el).fontSize),
                  clipped: el.scrollWidth > el.clientWidth + 1,
                  left: r.left,
                  right: r.right,
                };
              })
          );
          assert.equal(tabs.length, TABS.length);
          for (const tab of tabs) {
            assert.ok(tab.size >= 11, `${url}: «${tab.text}» is ${tab.size}px`);
            assert.ok(!tab.clipped, `${url}: «${tab.text}» is cut off`);
            assert.ok(tab.left >= 0 && tab.right <= 320, `${url}: «${tab.text}» leaves the screen`);
          }
          assert.deepEqual(await page.evaluate(crowded, [...ROWS[0], APART]), [], url);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        url,
        { ...PHONE, viewport: { width: 320, height: 640 } }
      );
    }
  }
);

// At 320px as well as 360: `/sdelka/`'s «Купувам / Продавам» held at 360 and
// was 2px wider than a 320px page in Bulgarian only.
test(
  "at 200% text a phone gets the whole masthead, its labels apart, and nothing past the edge",
  { skip },
  async () => {
    const cases = [...PAGES, ["/404.html"]].flatMap(([path]) =>
      (path === "/404.html" ? ["bg"] : ["bg", "en"]).flatMap((lang) =>
        [360, 320].map((width) => [langHref(path, lang), width])
      )
    );
    for (const [url, width] of cases) {
      await withApp(
        async (page, errors) => {
          await page.addStyleTag({ content: "html { font-size: 200% }" });
          // Every disclosure, because a list that opens is laid out only then.
          await page.evaluate(() => {
            for (const fold of document.querySelectorAll("main details")) fold.open = true;
          });
          await page.waitForTimeout(300);
          const seen = await page.evaluate(() => {
            const vw = document.documentElement.clientWidth;
            const out = [...document.querySelectorAll("header.site :is(a, button), nav.sub a")]
              .filter((el) => el.getClientRects().length && !el.closest("[hidden], .skip"))
              .filter((el) => {
                const r = el.getBoundingClientRect();
                return r.left < -1 || r.right > vw + 1;
              })
              .map((el) => el.innerText.trim() || el.getAttribute("aria-label"));
            const bar = document.querySelector("header.site nav.routes").getBoundingClientRect();
            // Cut off as well as scrolled: a box that clips what overflows it
            // keeps the page at its width. Past the edge is for a scroll box
            // a reader can reach, named and focusable, as every table's is.
            const region = '[role="region"][tabindex="0"][aria-label]';
            const cut = [...document.querySelectorAll("main *")]
              .filter((el) => !el.ownerSVGElement && !el.parentElement.closest(region))
              .filter((el) => {
                const r = el.getBoundingClientRect();
                return r.width && r.height && (r.left < -1 || r.right > vw + 1);
              })
              .map((el) => `${el.tagName.toLowerCase()} «${el.textContent.trim().slice(0, 30)}»`);
            return {
              vw,
              width: document.documentElement.scrollWidth,
              out,
              cut,
              barShown: bar.bottom <= innerHeight + 1 && bar.top < innerHeight,
            };
          });
          const at = `${url} at ${width}px and 200% text`;
          assert.equal(seen.width, seen.vw, `${at} scrolls sideways`);
          assert.deepEqual(seen.out, [], `${at}: these leave the screen`);
          assert.deepEqual(seen.cut.slice(0, 3), [], `${at}: these run past the edge`);
          for (const row of ROWS) {
            assert.deepEqual(await page.evaluate(crowded, [...row, APART]), [], at);
          }
          assert.ok(seen.barShown, `${at}: the tab bar is off the screen`);
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        url,
        { ...PHONE, viewport: { width, height: 740 } }
      );
    }
  }
);

test("the tab bar is never over the page's last line, a field or a stop", { skip }, async () => {
  const tabBarTop = (page) =>
    page.evaluate(
      () => document.querySelector("header.site nav.routes").getBoundingClientRect().top
    );

  // The last line of a long page and of a short one, scrolled as far as it goes.
  for (const url of ["/legal/", "/en/support/", "/vsichko/"]) {
    await withApp(
      async (page, errors) => {
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(100);
        const last = await page.evaluate(
          () => document.querySelector("footer.site").getBoundingClientRect().bottom
        );
        assert.ok(last <= (await tabBarTop(page)) + 0.5, `${url}: the footer ends under the bar`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      url,
      PHONE
    );
  }

  // Every keyboard stop on the directory, which is all links, lands above it.
  await withApp(
    async (page, errors) => {
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press("Tab");
        const stop = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body || el.closest("nav.routes, .skip")) return null;
          const r = el.getBoundingClientRect();
          return { text: el.innerText?.trim().slice(0, 30), bottom: r.bottom, top: r.top };
        });
        if (!stop) continue;
        const top = await tabBarTop(page);
        assert.ok(stop.bottom <= top + 0.5, `«${stop.text}» was tabbed to under the tab bar`);
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/vsichko/",
    PHONE
  );

  // A field being typed into: the bar leaves rather than riding the keyboard,
  // and comes back with the finger that reads on, though not with one that moves
  // about in the box.
  for (const [url, field] of [
    ["/", "#inSalary"],
    ["/en/salary/", "#salPay"],
  ]) {
    await withApp(
      async (page, errors) => {
        await page.locator(field).focus();
        await page.waitForTimeout(300);
        const shown = await page.evaluate(
          () => getComputedStyle(document.querySelector("header.site nav.routes")).visibility
        );
        assert.equal(shown, "hidden", `${url}: the tab bar stays up while ${field} is typed into`);
        const drag = (sel) =>
          page
            .locator(sel)
            .first()
            .evaluate((el) => el.dispatchEvent(new TouchEvent("touchmove", { bubbles: true })));
        await drag(field);
        const kept = await page.evaluate(() => `#${document.activeElement.id}`);
        assert.equal(kept, field, `${url}: a finger in ${field} put the keyboard away`);
        await drag("main h1");
        await page.waitForTimeout(300);
        const back = await page.evaluate(
          () => getComputedStyle(document.querySelector("header.site nav.routes")).visibility
        );
        assert.equal(back, "visible", `${url}: the tab bar did not come back`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      url,
      PHONE
    );
  }

  // A link to a section lands it under the housing row, not behind it.
  await withApp(
    async (page, errors) => {
      await page.waitForTimeout(300);
      const at = await page.evaluate(() => ({
        target: document.getElementById("m2").getBoundingClientRect().top,
        row: document.querySelector("nav.sub").getBoundingClientRect().bottom,
      }));
      assert.ok(
        at.target >= at.row - 1,
        `#m2 lands ${Math.round(at.row - at.target)}px under the row`
      );
      assert.ok(at.target < 200, `#m2 is ${Math.round(at.target)}px down: the link did not land`);
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/#m2",
    PHONE
  );
});

test(
  "the housing row stays at the top of a phone and under the bar on a wide screen",
  { skip },
  async () => {
    for (const [context, stuckUnder] of [
      [PHONE, false],
      [WIDE, true],
    ]) {
      await withApp(
        async (page, errors) => {
          await page.evaluate(() => scrollTo(0, 1500));
          await page.waitForTimeout(200);
          const at = await page.evaluate(() => ({
            header: document.querySelector("header.site").getBoundingClientRect(),
            row: document.querySelector("nav.sub").getBoundingClientRect(),
            masthead: parseFloat(
              getComputedStyle(document.documentElement).getPropertyValue("--masthead-h")
            ),
          }));
          const want = stuckUnder ? at.header.bottom : 0;
          assert.ok(Math.abs(at.row.top - want) <= 1, `the row is at ${at.row.top}, not ${want}`);
          if (stuckUnder) assert.equal(Math.round(at.header.top), 0, "the bar left a wide screen");
          else assert.ok(at.header.bottom <= 0, "a phone's top bar stayed over the page");
          assert.ok(
            Math.abs(at.masthead - at.row.bottom) <= 1,
            `--masthead-h is ${at.masthead}px and what stays at the top ends at ${at.row.bottom}px`
          );
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        "/credit/",
        context
      );
    }
  }
);

test(
  "on paper there is no tab bar, no housing row and no space kept for them",
  { skip },
  async () => {
    await withApp(
      async (page, errors) => {
        await page.emulateMedia({ media: "print" });
        const paper = await page.evaluate(() => ({
          bar: getComputedStyle(document.querySelector("header.site nav.routes")).display,
          row: getComputedStyle(document.querySelector("nav.sub")).display,
          padding: getComputedStyle(document.body).paddingBottom,
        }));
        assert.deepEqual(paper, { bar: "none", row: "none", padding: "0px" });
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/market/varna/",
      PHONE
    );
  }
);

test(
  "every page in the manifest is a word on the wide bar or an entry in one of its menus",
  { skip },
  async () => {
    // A page reaches the bar through its group's entry in TOOLS, with nothing in
    // the header to edit, so this is what fails when a group stops being drawn
    // or a page joins none. At 960px, where a panel has the least room to stay
    // on screen. The directory is the phone's tab and the footer's last link.
    for (const lang of ["bg", "en"]) {
      const url = langHref("/legal/", lang);
      await withApp(
        async (page, errors) => {
          const shown = () =>
            page.evaluate(() => {
              const vw = document.documentElement.clientWidth;
              return [...document.querySelectorAll("header.site nav.routes a")]
                .filter((a) => a.getClientRects().length && !a.closest("[hidden]"))
                .map((a) => {
                  const r = a.getBoundingClientRect();
                  return { href: a.getAttribute("href"), on: r.left >= 0 && r.right <= vw };
                });
            });
          const reached = new Set((await shown()).map((a) => a.href));
          let before = null;
          for (const menu of MENUS) {
            const button = page.locator(`header.site button[aria-controls="${menu.id}-panel"]`);
            await button.click();
            assert.equal(await button.getAttribute("aria-expanded"), "true", `${url}: ${menu.id}`);
            if (before) {
              assert.equal(
                await before.getAttribute("aria-expanded"),
                "false",
                `${url}: opening «${menu.label[lang]}» left the other menu open`
              );
            }
            for (const a of await shown()) {
              assert.ok(a.on, `${url}: ${a.href} is off the screen`);
              reached.add(a.href);
            }
            before = button;
          }
          for (const tool of TOOLS) {
            assert.ok(
              reached.has(langHref(tool.href, lang)),
              `${url}: «${tool.label[lang]}» is neither on the wide bar nor in a menu on it`
            );
          }
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        url,
        { viewport: { width: 960, height: 800 } }
      );
    }
  }
);

for (const menu of MENUS) {
  const at = insideOf(menu);
  test(
    `«${menu.label.bg}» on a wide screen opens and closes like a disclosure`,
    { skip },
    async () => {
      const today = sofiaDay(Date.now());
      const payloads = {};
      for (const { key, file } of payloadsFor("menu")) payloads[key] = await shipped(file);
      const figures = toolFigures(payloads, today);
      const tools = toolsIn(menu.id);
      const id = `${menu.id}-panel`;

      await withApp(
        async (page, errors) => {
          const button = page.locator(`header.site .disclosure button[aria-controls="${id}"]`);
          const panel = page.locator(`#${id}`);
          const expanded = () => button.getAttribute("aria-expanded");
          const focusOnButton = () =>
            page.evaluate((id) => document.activeElement?.getAttribute("aria-controls") === id, id);

          assert.equal(await expanded(), "false");
          assert.equal(await panel.isVisible(), false, "the panel is open before anyone asked");
          assert.equal(await button.getAttribute("aria-current"), "true", `${at} is in ${menu.id}`);

          await button.hover();
          await page.waitForTimeout(250);
          assert.equal(await expanded(), "false", "a passing pointer opened the menu");

          await button.focus();
          await page.keyboard.press("Enter");
          assert.equal(await expanded(), "true", "Enter did not open it");
          assert.ok(await panel.isVisible());
          assert.deepEqual(
            await panel.locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href"))),
            tools.map((tool) => langHref(tool.href, "bg"))
          );
          assert.equal(
            await panel.locator('a[aria-current="page"]').getAttribute("href"),
            at,
            "the page a reader is on is not marked in the menu"
          );
          for (const tool of tools) {
            const fig = figures[tool.id];
            if (!fig) continue;
            const entry = panel.locator(`a[href="${tool.href}"]`);
            await entry.locator(".fig b").waitFor();
            assert.equal(await entry.locator(".fig b").innerText(), fig.value.bg, tool.id);
          }

          await page.keyboard.press("Escape");
          assert.equal(await expanded(), "false", "Escape did not close it");
          assert.ok(await focusOnButton(), "Escape left focus somewhere other than the button");

          await page.keyboard.press(" ");
          assert.equal(await expanded(), "true", "Space did not open it");
          for (let i = 0; i <= tools.length; i++) await page.keyboard.press("Tab");
          assert.equal(await expanded(), "false", "focus left the menu and it stayed open");

          await button.click();
          assert.equal(await expanded(), "true");
          // In the page's margin, clear of every panel and every link: the press
          // is let through to whatever is under it.
          await page.mouse.click(4, 400);
          assert.equal(await expanded(), "false", "a click elsewhere left it open");
          assert.equal(new URL(page.url()).pathname, at, "the click elsewhere landed on a link");

          await button.click();
          await button.click();
          assert.equal(await expanded(), "false", "a second click on the button left it open");
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        at,
        WIDE
      );
    }
  );

  test(
    `without JavaScript «${menu.label.bg}» is the link to ${menu.href}, drawn where the button is`,
    { skip },
    async () => {
      for (const lang of ["bg", "en"]) {
        const url = langHref(at, lang);
        let served;
        await withApp(
          async (page) => {
            assert.equal(await page.locator("header.site button[aria-expanded]").count(), 0);
            const link = page.locator(
              `header.site nav.routes a[href="${langHref(menu.href, lang)}"]`
            );
            assert.ok(
              await link.isVisible(),
              `${url}: with no JavaScript there is no way to ${menu.href}`
            );
            assert.equal(await link.getAttribute("aria-current"), "true");
            served = await link.boundingBox();
          },
          url,
          { ...WIDE, javaScriptEnabled: false }
        );
        await withApp(
          async (page, errors) => {
            const live = await page
              .locator(`header.site .disclosure button[aria-controls="${menu.id}-panel"]`)
              .boundingBox();
            for (const side of ["x", "y", "width", "height"]) {
              assert.ok(
                Math.abs(live[side] - served[side]) <= 1,
                `${url}: the button's ${side} is ${live[side]}, the served link's ${served[side]}`
              );
            }
            assert.deepEqual(errors, [], errors.join(" | "));
          },
          url,
          WIDE
        );
      }
    }
  );
}

test("nothing over a page's first line moves from one page to the next", { skip }, async () => {
  // A reader going along the menu keeps the pointer where it is, and the word
  // under it has to be the same one. The title stands at one height, on every
  // page that opens with its title: from the window's top on a desk, whether or
  // not the page has a row of its group over it, and on a phone, where a page
  // without the row gives its room to the page, from the last thing over it.
  for (const lang of ["bg", "en"]) {
    for (const viewport of [WIDE.viewport, { width: 360, height: 740 }]) {
      const at = { menu: {}, title: {} };
      for (const tool of TOOLS.filter((t) => !t.href.includes("#"))) {
        await withApp(
          async (page) => {
            const seen = await page.evaluate((desk) => {
              const top = (sel) => document.querySelector(sel).getBoundingClientRect();
              return {
                menu: Math.round(top("header.site nav.routes").left),
                title: Math.round(top("main h1").top - (desk ? 0 : top(":has(+ main)").bottom)),
              };
            }, viewport === WIDE.viewport);
            (at.menu[seen.menu] ??= []).push(tool.href);
            // The calculator has the day's inflation over its title.
            if (tool.id !== "calc") (at.title[seen.title] ??= []).push(tool.href);
          },
          langHref(tool.href, lang),
          { viewport }
        );
      }
      for (const [what, places] of Object.entries(at)) {
        const where = `${lang} at ${viewport.width}px, the ${what}: ${JSON.stringify(places)}`;
        assert.equal(Object.keys(places).length, 1, where);
      }
    }
  }
});

test(
  "the calculator asks every other page's question, once it has answered its own",
  {
    skip,
  },
  async () => {
    // A visitor who came for one of the other pages has to see that it is here
    // before they give up on this one, so the list is straight after the answer
    // and beside the basket on a desk. On a phone the basket is first, because
    // it is what makes that answer theirs, and the list is straight after it. Out of
    // `nav.js`, so a page added there is on it. The calendar's question is about
    // our figures, and every line that dates one links to it.
    const asked = TOOLS.filter((tool) => tool.id !== "calc" && tool.id !== "calendar");
    const questions = (page) =>
      page.evaluate(() =>
        [...document.querySelectorAll(".m-others a")]
          .filter((a) => a.getClientRects().length)
          .map((a) => [a.getAttribute("href"), a.innerText.replace(/\s+/g, " ").trim()])
      );
    const places = (page) =>
      page.evaluate(() => {
        const box = (sel) => {
          const { left, top, bottom } = document.querySelector(sel).getBoundingClientRect();
          return { left: Math.round(left), top: Math.round(top), bottom: Math.round(bottom) };
        };
        return {
          tall: Math.min(
            ...[...document.querySelectorAll(".m-others li")].map((li) => li.offsetHeight)
          ),
          answer: box(".m-results"),
          others: box(".m-others"),
          basket: box(".m-inputs"),
        };
      });
    for (const lang of ["bg", "en"]) {
      const url = langHref("/", lang);
      const want = [
        ...asked.map((tool) => [langHref(tool.href, lang), tool.asks[lang]]),
        [langHref(DIRECTORY.href, lang), `${COPY.othersAll[lang]} →`],
      ];
      const phone = { ...PHONE, viewport: { width: 390, height: 844 } };
      for (const context of [phone, WIDE]) {
        await withApp(
          async (page, errors) => {
            assert.deepEqual(await questions(page), want);
            const { tall, answer, others, basket } = await places(page);

            const after = context === phone ? basket : answer;
            const gap = others.top - after.bottom;
            assert.ok(gap > 0 && gap <= 40, `${url}: the questions are ${gap}px off what is over`);
            if (context === phone) {
              assert.ok(others.top < 2.25 * 844, `${url}: they start at y=${others.top}`);
              assert.ok(basket.top > answer.bottom, `${url}: the basket is over the answer`);
              assert.ok(tall >= 44, `${url}: a question is ${tall}px to a thumb`);
            } else {
              assert.equal(others.left, answer.left, `${url}: they are not in the answer's column`);
              // A page or two more may pass the basket's end; a second column's worth
              // may not.
              assert.ok(others.bottom < basket.bottom + 150, `${url}: they run past the basket`);
            }
            assert.deepEqual(errors, [], errors.join(" | "));
          },
          url,
          context
        );
      }
      // And on the page the build wrote, where a crawler and a reader without
      // JavaScript meet no calculator at all.
      await withApp(
        async (page) => assert.deepEqual(await questions(page), want),

        url,
        { ...WIDE, javaScriptEnabled: false }
      );
    }
  }
);

test("every tool's answer leads to the next question", { skip }, async () => {
  // A reader who has the fee on a home has the loan to ask about next, and a
  // page with no way on sends them back to a search box. The calendar is not
  // counted: it answers for our figures and not for anybody's money.
  const pages = [...new Set(TOOLS.map((tool) => tool.href.split("#")[0]))];
  for (const lang of ["bg", "en"]) {
    const others = TOOLS.filter((tool) => tool.id !== "calendar" && !tool.href.includes("#"));
    for (const href of pages) {
      const url = langHref(href, lang);
      await withApp(
        async (page, errors) => {
          const led = await page.evaluate(() =>
            [...document.querySelectorAll("main a[href]")]
              .filter((a) => a.checkVisibility())
              .map((a) => a.getAttribute("href").split("#")[0])
          );
          const on = others.filter((tool) => tool.href !== href);
          const reached = on.filter((tool) => led.includes(langHref(tool.href, lang)));
          assert.ok(
            reached.length >= 2,
            `${url} leads on to ${reached.map((tool) => tool.href).join(", ") || "no other page"}`
          );
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        url,
        PHONE
      );
    }
  }
});

test("no row of the directory's tiles stops short of the row above it", { skip }, async () => {
  await withApp(async (page, errors) => {
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const short = await page.evaluate(() =>
        [...document.querySelectorAll("main ul.tools")].flatMap((list) => {
          const box = list.getBoundingClientRect();
          const rows = new Map();
          for (const tile of list.children) {
            const t = tile.getBoundingClientRect();
            rows.set(Math.round(t.top), Math.max(rows.get(Math.round(t.top)) ?? 0, t.right));
          }
          return [...rows.values()].filter((right) => Math.abs(right - box.right) > 2);
        })
      );
      assert.deepEqual(short, [], `at ${width}px a row of tiles stops short`);
    }
    assert.equal(await page.locator("main ul.tools li").count(), TOOLS.length, "tiles are missing");
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/vsichko/");
});

test(
  "the directory's tiles quote each tool's figure, and drop one that failed",
  {
    skip,
  },
  async () => {
    const today = sofiaDay(Date.now());
    const payloads = {};
    for (const { key, file } of payloadsFor("directory")) payloads[key] = await shipped(file);
    const figures = toolFigures(payloads, today);
    const read = (page) =>
      page.evaluate(() =>
        [...document.querySelectorAll("main a.tile")]
          .filter((a) => a.getClientRects().length)
          .map((a) => [a.getAttribute("href"), a.querySelector(".fig b")?.innerText ?? null])
      );

    await withApp(
      async (page, errors) => {
        assert.deepEqual(
          await read(page),
          TOOLS.map((tool) => [langHref(tool.href, "en"), figures[tool.id]?.value.en ?? null])
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/en/vsichko/",
      PHONE
    );

    // nsi_housing.json is the market tile's alone, so refusing it costs that one.
    const refused = payloadsFor("directory").find((row) => row.key === "nsiHousing").file;
    await withApp(
      async (page, errors) => {
        const shown = Object.fromEntries(await read(page));
        assert.equal(shown["/market/"], null, "a payload that never arrived still has a figure");
        assert.equal(shown["/market/#m2"], figures.cities.value.bg, "the other tiles lost theirs");
        assert.deepEqual(
          errors.filter((e) => !e.includes(refused) && !e.includes("404")),
          [],
          errors.join(" | ")
        );
      },
      "/vsichko/",
      PHONE,
      (page) => page.route(`**/${refused}.json`, (route) => route.fulfill({ status: 404 }))
    );
  }
);

test(
  "the figure on each tile is printed by the page it opens, on a wide screen's first",
  { skip },
  async () => {
    // A tile quotes its page, so a reader who taps it for the figure finds the
    // same digits there as the page opens, with nothing typed or tapped. The
    // masthead and the footer are not the page. A phone is held to the figure
    // being printed; a wide screen to its being in the first screen as well.
    const today = sofiaDay(Date.now());
    const payloads = {};
    for (const { key, file } of payloadsFor("directory")) payloads[key] = await shipped(file);
    const figures = toolFigures(payloads, today);
    // Which pages quote a figure is the view's decision: one it gives no key
    // has none to hold, and one it keys must have its figure here.
    const quoted = TOOLS.filter((tool) => tool.id in figures);
    for (const tool of quoted) {
      assert.ok(figures[tool.id], `${tool.href} has no figure: is a payload late?`);
    }

    // The topmost box that prints the figure, below the masthead and above the
    // footer, in the viewport's coordinates. A tile that opens an anchor lands
    // past what is over it, and a figure printed there too is not the one the
    // reader is looking at.
    const find = (want) => {
      const flat = (text) => (text ?? "").replace(/\s+/g, " ");
      const outside = "header.site, nav.sub, footer.site, script, style";
      const tops = [];
      const visit = (el) => {
        const kids = [...el.children].filter(
          (kid) => !kid.matches(outside) && flat(kid.innerText).includes(want)
        );
        if (kids.length) kids.forEach(visit);
        else if (el !== document.body && el.getClientRects().length) {
          tops.push(el.getBoundingClientRect().top);
        }
      };
      visit(document.body);
      if (!tops.length) return null;
      const ahead = tops.filter((top) => top >= 0);
      return { top: ahead.length ? Math.min(...ahead) : Math.max(...tops) };
    };

    for (const tool of quoted) {
      for (const lang of ["bg", "en"]) {
        const url = langHref(tool.href, lang);
        // A change carries its sign on a tile and the word for it in a sentence:
        // «+15,5%» is «с 15,5% по-скъпо» on the page.
        const want = figures[tool.id].value[lang].replace(/\s+/g, " ").replace(/^[+−]/, "");
        for (const [context, firstScreen] of [
          [PHONE, false],
          [WIDE, true],
        ]) {
          await withApp(
            async (page, errors) => {
              const top = await page
                .waitForFunction(find, want, { timeout: 5000 })
                .then((handle) => handle.jsonValue())
                .then((found) => found.top)
                .catch(() => null);
              assert.notEqual(top, null, `${url} does not print «${want}», its tile's figure`);
              if (firstScreen) {
                const height = context.viewport.height;
                assert.ok(
                  top >= 0 && top < height,
                  `${url} prints «${want}» at y=${Math.round(top)}, off a ${height}px screen`
                );
              }
              assert.deepEqual(errors, [], errors.join(" | "));
            },
            url,
            context
          );
        }
      }
    }
  }
);

test(
  "«Сделка»'s figure is what /sdelka/ prints for its price, with nothing else touched",
  { skip },
  async () => {
    for (const lang of ["bg", "en"]) {
      let tile;
      await withApp(
        async (page, errors) => {
          const fig = page.locator(`a.tile[href="${langHref("/sdelka/", lang)}"] .fig`);
          tile = { value: await fig.locator("b").innerText(), says: await fig.innerText() };
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        langHref("/vsichko/", lang),
        PHONE
      );
      await withApp(
        async (page, errors) => {
          await page.fill("#dealPrice", String(DEAL_EXAMPLE_PRICE));
          const costs = page
            .locator(".receipt tbody tr")
            .filter({ has: page.locator("th", { hasText: COPY.dealRowCosts[lang] }) })
            .locator("td");
          assert.equal(
            await costs.innerText(),
            tile.value,
            `${lang}: the tile and the page disagree`
          );
          const price = await page.locator(".receipt tbody tr").first().locator("td").innerText();
          assert.ok(
            tile.says.includes(price.replace(/[.,]00(?=\D|$)/, "")),
            `${lang}: the tile names a price other than the one typed (${price})`
          );
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        langHref("/sdelka/", lang),
        PHONE
      );
    }
  }
);
