#!/usr/bin/env node
/**
 * The way between answers, in a browser: the phone's tab bar, the row of one
 * tab's answers, the wide screen's menus, and the calculator's list.
 *
 * `verify_render_prerender.mjs` holds that `nav.js` reaches every page the
 * build writes. This holds that what a reader is handed to get there works:
 * the right entry is current on every kind of page in both languages, the tab
 * bar never sits over what it leads to, a link to an answer inside a page lands
 * on it and never moves a reader who has gone elsewhere, every answer is in one
 * of the wide bar's menus, and each opens and closes the way a disclosure has to.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { shipped } from "./render-dist.mjs";
import { DIRECTORY, OTHERS, TABS, toolAt, TOOLS, toolsIn } from "../src/lib/nav.js";
import { payloadsFor } from "../src/lib/payloads.js";
import { langHref } from "../src/lib/stores.js";
import { sofiaDay } from "../src/lib/view/freshness.js";
import { DEAL_EXAMPLE_PRICE, toolFigures } from "../src/lib/view/nav.js";
import { COPY } from "../src/lib/content.js";

test.after(shutdown);

const PHONE = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };
const WIDE = { viewport: { width: 1280, height: 800 } };

/** Every kind of page: the tab it is under, and its entry in that tab's row. */
const PAGES = [
  ["/", "prices", "calc"],
  ["/ceni/", "prices", "prices"],
  ["/how/", "prices", "how"],
  ["/inflacia/", "prices", "oldmoney"],
  ["/evropa/", "prices", "europe"],
  ["/kalendar/", "prices", "calendar"],
  ["/salary/", "salary", "salary"],
  ["/honorar/", "salary", "contracts"],
  ["/obezshteteniya/", "family", "benefits"],
  ["/za-decata/", "family", "taxback"],
  ["/market/", "homes", "market"],
  ["/market/varna/", "homes", "market"],
  ["/kvadrati/", "homes", "squares"],
  ["/sdelka/", "homes", "deal"],
  ["/credit/", "loans", "credit"],
  ["/naem-ili-pokupka/", "loans", "rentbuy"],
  ["/legal/", null, null],
  ["/support/", null, null],
  ["/posetiteli/", null, null],
  ["/vsichko/", null, null],
];

/**
 * The least two labels in a row of them are drawn apart: over twice a word
 * space, so «Заплата» and «Болнични и деца» never read as one phrase.
 */
const APART = 8;
/** And in the row on a 360px phone, where two of five labels are phrases. */
const ROW_APART = 10;

/**
 * Where labels on one line are drawn too close, or a link runs over another.
 * By line, because at 200% text the row takes a second one.
 */
function crowded([links, word, apart]) {
  const drawn = [...document.querySelectorAll(links)]
    .filter((a) => a.getClientRects().length && !a.closest("[hidden]"))
    .map((a) => {
      const range = document.createRange();
      const said = [...a.querySelectorAll(word)].find((el) => el.getClientRects().length);
      range.selectNodeContents(said);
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
  ["nav.sub a.part", ":scope > span:not(.glyph)"],
];

/** What a tab's row holds on a phone, which leaves the wide screen's own out. */
const narrow = (tab) => toolsIn(tab).filter((tool) => !tool.wide);
/** What a phone's row says for an entry. */
const phoneWord = (tool, lang) => (tool.short ?? tool.label)[lang].replace(/\s+/g, " ");
const hrefOf = (list, id, lang) => langHref(list.find((item) => item.id === id).href, lang);
const path = (href) => href.split("#")[0];
/** The tab's last page, so the entry its panel marks is not the one the served link goes to. */
const insideOf = (tab) => toolsIn(tab.id).findLast((tool) => !tool.href.includes("#"));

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

for (const [at, tab, part] of PAGES) {
  for (const lang of ["bg", "en"]) {
    const url = langHref(at, lang);
    test(
      `on a phone, ${url} is under ${tab ? `«${tab}» and «${part}»` : "no tab"}`,
      { skip },
      async () => {
        await withApp(
          async (page, errors) => {
            const bar = await page.evaluate(drawn, "header.site nav.routes");
            const vh = await page.evaluate(() => innerHeight);
            assert.equal(bar.position, "fixed", `${url}: the tab bar is not fixed`);
            assert.ok(Math.abs(bar.bottom - vh) <= 1, `${url}: the tab bar is not at the bottom`);
            // Five: the most a thumb tells apart at a glance, and what the labels
            // are sized to fit at 320px. A sixth word is an entry under one of them.
            assert.equal(bar.links.length, 5, `${url}: the tab bar has ${bar.links.length} tabs`);
            assert.deepEqual(
              bar.links.map((l) => [l.href, l.text]),
              TABS.map((item) => [langHref(item.href, lang), item.label[lang]]),
              `${url}: the tab bar is not the five tabs, each with its word`
            );
            assert.deepEqual(
              bar.links.filter((l) => l.current).map((l) => l.href),
              tab ? [hrefOf(TABS, tab, lang)] : [],
              `${url}: the wrong tab is current`
            );
            for (const l of bar.links) {
              assert.ok(l.width >= 44 && l.height >= 44, `${url}: «${l.text}» is under 44x44`);
            }

            const row = await page.evaluate(drawn, "nav.sub");
            if (!tab) {
              assert.equal(row, null, `${url} is under no tab and draws one's row`);
            } else {
              assert.deepEqual(
                row.links.map((l) => [l.href, l.text]),
                narrow(tab).map((tool) => [langHref(tool.href, lang), phoneWord(tool, lang)]),
                `${url}: the row is not the answers under «${tab}»`
              );
              assert.deepEqual(
                row.links.filter((l) => l.current).map((l) => l.href),
                narrow(tab).some((tool) => tool.id === part) ? [hrefOf(TOOLS, part, lang)] : [],
                `${url}: the wrong entry is current in the row`
              );
              // Two lines of it are a line less of the answer.
              assert.equal(new Set(row.links.map((l) => l.top)).size, 1, `${url}: two lines`);
              assert.deepEqual(await page.evaluate(crowded, [...ROWS[1], ROW_APART]), [], url);
            }

            // The page that lists every answer, one tap from every page.
            const all = await page.evaluate(drawn, "header.site .controls");
            const [every] = all.links;
            assert.deepEqual(
              [every.href, every.text, every.current],
              [
                langHref(DIRECTORY.href, lang),
                DIRECTORY.label[lang],
                at === DIRECTORY.href ? "page" : null,
              ],
              `${url}: the top bar has no way to every answer`
            );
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
  // The filled shape is the mark a reader finds from across a desk, and it is
  // checked as a background that is not the bar's own.
  for (const [at, tab, part] of PAGES) {
    for (const lang of ["bg", "en"]) {
      const url = langHref(at, lang);
      await withApp(
        async (page, errors) => {
          const bar = await page.evaluate(drawn, "header.site nav.routes");
          assert.deepEqual(
            bar.links.map((l) => l.text),
            TABS.map((item) => item.label[lang]),
            `${url}: the bar is not its words`
          );
          const current = await page.evaluate(() =>
            [...document.querySelectorAll("header.site nav.routes [aria-current]")]
              .filter((el) => el.getClientRects().length)
              .map((el) => [el.innerText.trim(), getComputedStyle(el).backgroundColor])
          );
          const label = tab && TABS.find((item) => item.id === tab).label[lang];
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
          assert.equal(Boolean(row), Boolean(tab), `${url}: the row of answers is wrong`);
          if (tab) {
            assert.deepEqual(
              row.links.map((l) => l.href),
              toolsIn(tab).map((tool) => langHref(tool.href, lang)),
              `${url}: the row is not every answer under «${tab}»`
            );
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
  // A sixth word on the bar puts the theme and language buttons on a second
  // row under it in both languages, so the bar holds five (`nav.js#TABS`).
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
    const cases = [...PAGES, ["/404.html"]].flatMap(([at]) =>
      (at === "/404.html" ? ["bg"] : ["bg", "en"]).flatMap((lang) =>
        [360, 320].map((width) => [langHref(at, lang), width])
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

test("larger text keeps a desk's masthead and its row on one line each", { skip }, async () => {
  // The browser's own text size. On two lines the menu touched the wordmark over
  // it and the edge under it, from 20px up on a 1024px window.
  await withApp(
    async (page, errors) => {
      const browser = await page.context().newCDPSession(page);
      const paths = PAGES.map(([at]) => at).filter((at) => at !== "/");
      for (const url of ["/how/", "/market/", "/en/how/", "/en/market/", ...paths]) {
        await browser.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
        await page.goto(new URL(url, page.url()).href);
        const both = ["/how/", "/market/"].some((at) => url.endsWith(at));
        for (const standard of both ? [16, 20, 24, 32] : [32]) {
          await browser.send("Page.setFontSizes", { fontSizes: { standard } });
          for (const width of both ? [960, 1024, 1160, 1280, 1440] : [1280]) {
            await page.setViewportSize({ width, height: 900 });
            const seen = await page.evaluate(() => {
              const box = (at) => document.querySelector(at)?.getBoundingClientRect();
              const bar = box("header.site");
              const name = box("header.site .wm");
              return {
                bar: bar.height,
                row: box("nav.sub")?.height ?? 0,
                over: name.top - bar.top,
                under: bar.bottom - name.bottom,
                beside: box("header.site nav.routes li").left - name.right,
              };
            });
            const at = `${url} at ${width}px and ${standard}px text: ${JSON.stringify(seen)}`;
            assert.ok(seen.bar <= 66 && seen.row <= 60, at);
            assert.ok(Math.min(seen.over, seen.under) >= 4 && seen.beside > 0, at);
          }
        }
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/how/",
    { viewport: { width: 1280, height: 900 } }
  );
});

test("two bars never hold over a quarter of a phone's screen", { skip }, async () => {
  // On its side they held 117 of 390px. Over that the row of pages scrolls away
  // and the tab bar stays, being the one under a thumb.
  for (const [width, height, held] of [
    [390, 740, 2],
    [844, 390, 1],
    [667, 375, 1],
    [320, 568, 1],
  ]) {
    await withApp(
      async (page, errors) => {
        await page.evaluate(() => scrollTo(0, 900));
        await page.waitForTimeout(150);
        const seen = await page.evaluate(() => {
          const boxes = ["nav.sub", "header.site .routes"].map((at) =>
            document.querySelector(at).getBoundingClientRect()
          );
          return {
            tall: boxes.filter((b) => b.bottom > 0 && b.top < innerHeight).map((b) => b.height),
            clear: getComputedStyle(document.documentElement).getPropertyValue("--masthead-h"),
          };
        });
        const at = `${width}x${height}: ${JSON.stringify(seen)}`;
        assert.equal(seen.tall.length, held, at);
        assert.ok(seen.tall.reduce((a, b) => a + b) <= height / 4, at);
        assert.equal(parseFloat(seen.clear) > 0, held === 2, at);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/market/",
      { viewport: { width, height }, hasTouch: true, isMobile: true }
    );
  }
});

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
        const back = page.locator("header.site nav.routes").waitFor({ timeout: 2000 });
        await assert.doesNotReject(back, `${url}: the tab bar did not come back`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      url,
      PHONE
    );
  }
});

test("on a window it would fill a fifth of, the tab bar scrolls away", { skip }, async () => {
  // 1280 by 900 at 400% zoom is 320 by 225, and the bar held 28% of it for good.
  // A pixel past a fifth it stands as it does on a phone.
  for (const [width, height, stays] of [
    [320, 225, false],
    [600, 310, false],
    [600, 311, true],
  ]) {
    for (const path of ["/", "/en/legal/"]) {
      await withApp(
        async (page) => {
          const bar = () => page.locator("header.site nav.routes").boundingBox();
          const top = await bar();
          assert.equal(top.width, width, `${path}: the tabs do not run the window's width`);
          await page.evaluate(() => scrollTo(0, 700));
          await page.waitForTimeout(100);
          const { y } = await bar();
          assert.equal(y + 62 > 0, stays, `${path} at ${width}×${height}: the tabs are at ${y}`);
        },
        path,
        { viewport: { width, height } }
      );
    }
  }
});

/** Where `#id` stands against what is stuck over the page, and the marks. */
const landed = (page) =>
  page.evaluate(() => {
    const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    const box = el?.getBoundingClientRect();
    const bars = [...document.querySelectorAll("header.site, nav.sub")]
      .filter((bar) => /sticky|fixed/.test(getComputedStyle(bar).position))
      .map((bar) => bar.getBoundingClientRect().bottom);
    const shown = (sel) =>
      [...document.querySelectorAll(sel)]
        .filter((a) => a.getClientRects().length && !a.closest("[hidden]"))
        .map((a) => a.innerText.replace(/\s+/g, " ").trim());
    return {
      y: Math.round(scrollY),
      found: Boolean(el),
      top: box && Math.round(box.top - Math.max(0, ...bars)),
      foot: box && Math.round(innerHeight - box.bottom),
      last: Math.round(document.documentElement.scrollHeight - innerHeight - scrollY),
      on: el?.checked ?? (el?.getAttribute("aria-pressed") === "true" || null),
      tick: el?.type === "checkbox",
      marks: shown("header.site nav.routes [aria-current], nav.sub [aria-current]"),
    };
  });

for (const context of [PHONE, WIDE]) {
  const phone = context === PHONE;
  test(
    `an entry that is an answer inside a page lands on it, on a ${phone ? "phone" : "desk"}`,
    { skip },
    async () => {
      // The served page is shorter than the live one, whose answer card alone
      // grows by two screens on a phone, so a place the browser found in the
      // first is nowhere near it in the second.
      const inside = TOOLS.filter((tool) => tool.href.includes("#"));
      for (const tool of inside) {
        for (const lang of ["bg", "en"]) {
          const url = langHref(tool.href, lang);
          await withApp(
            async (page, errors) => {
              await page.waitForTimeout(500);
              const at = await landed(page);
              // A phone's row has no word for a wide entry, so its page's own is
              // the one marked.
              const marked = toolAt(path(tool.href), url.slice(url.indexOf("#")), !phone);
              const tab = TABS.find((each) => each.id === tool.tab);
              assert.deepEqual(
                at.marks,
                [tab.label[lang], phone ? phoneWord(marked, lang) : marked.label[lang]],
                `${url}: the menu marks something else`
              );
              // An id no page serves is `verify_render_prerender.mjs`'s to list.
              if (!at.found) return;
              if (at.on !== null) {
                assert.equal(at.on, true, `${url}: the switch it names is not on`);
                // A tick is named by the answer over it, at the top of its page:
                // `verify_render_salary.mjs` reads that answer.
                if (at.tick) assert.equal(at.y, 0, `${url}: the answer is not where it opens`);
                else
                  assert.ok(at.top >= -1 && at.foot >= 0, `${url}: the switch is off the screen`);
              } else {
                assert.ok(at.top >= -1, `${url} lands ${-at.top}px under the bars`);
                // Or as far down as the page goes.
                assert.ok(at.top < 90 || at.last < 2, `${url} stops ${at.top}px short`);
              }
              assert.deepEqual(errors, [], errors.join(" | "));
            },
            url,
            context
          );
        }
      }
    }
  );
}

test("a reader who has gone somewhere themselves is not taken back", { skip }, async () => {
  // Before the page is live, while it is on its way, and once it has landed and
  // something over the place changes height.
  const slow = (page) =>
    page.route("**/*.json", async (route) => {
      await new Promise((done) => setTimeout(done, 1500));
      await route.continue().catch(() => {});
    });
  const live = (page) =>
    page.waitForFunction(() => "live" in document.getElementById("app").dataset);
  const grow = (page) =>
    page.evaluate(async () => {
      const pad = document.createElement("div");
      pad.style.height = "400px";
      document.querySelector("main").prepend(pad);
      await new Promise((done) => setTimeout(done, 200));
    });
  await withApp(
    async (page, errors) => {
      const before = await landed(page);
      assert.ok(before.top < 90, `the link did not land: ${before.top}px`);
      await grow(page);
      assert.equal((await landed(page)).top, before.top, "a page still settling lost its reader");
      await page.mouse.wheel(0, 300);
      await page.waitForTimeout(200);
      const { y } = await landed(page);
      assert.ok(y !== before.y, "the wheel did not move the page");
      await grow(page);
      // The browser holds the lines in view itself, which is a scroll of the
      // page's growth and no more.
      const after = await landed(page);
      assert.ok([0, 400].includes(Math.abs(after.y - y)), `moved from ${y} to ${after.y}`);
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/credit/#glance",
    WIDE
  );
  await withApp(
    async (page, errors) => {
      await live(page);
      await page.waitForTimeout(300);
      const { y } = await landed(page);
      assert.ok(y < 200, `the reader went to the top and was put at ${y}px`);
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/credit/#glance",
    WIDE,
    async (page) => {
      await slow(page);
      // As early as a hand can be on the page: the served copy is all there is.
      await page.addInitScript(() =>
        addEventListener("DOMContentLoaded", () => {
          dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
          setTimeout(() => scrollTo(0, 0), 300);
        })
      );
    }
  );
});

test(
  "a tap on the page's own entry goes to its top and keeps what was typed",
  { skip },
  async () => {
    // A link to the address the reader is on loads the page again, and with it
    // goes everything in its boxes. From an answer inside the page the address
    // and the marks go back to the page's own, and «Назад» returns them.
    await withApp(
      async (page, errors) => {
        await page.locator("#inSalary").fill("1500");
        const tabs = page.locator("header.site nav.routes");
        await tabs.waitFor({ state: "hidden" });
        await page.locator("#inSalary").blur();
        await tabs.waitFor();
        await page.locator('nav.sub a.l-bg[href="/"]').click();
        await page.waitForTimeout(200);
        assert.equal(await page.locator("#inSalary").inputValue(), "1500", "the page loaded again");

        await page.evaluate(() => (location.hash = "#q-rent-h"));
        await page.waitForFunction(() => scrollY > 1000);
        await page.waitForTimeout(100);
        const inside = await landed(page);
        assert.deepEqual(inside.marks, [COPY.navHomes.bg, COPY.navRent.bg]);

        await page.locator("header.site .route", { hasText: COPY.navPrices.bg }).first().click();
        await page.waitForFunction(() => scrollY === 0);
        assert.equal(await page.evaluate(() => location.pathname + location.hash), "/");
        assert.deepEqual((await landed(page)).marks, [COPY.navPrices.bg, COPY.navMine.bg]);
        assert.equal(await page.locator("#inSalary").inputValue(), "1500", "the page loaded again");

        await page.goBack();
        await page.waitForFunction(() => location.hash === "#q-rent-h");
        assert.deepEqual((await landed(page)).marks, inside.marks);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/",
      PHONE
    );
  }
);

test("a page's switch and the address say the same half", { skip }, async () => {
  // The ids are on the pages' own switches, which are other files' to draw, so
  // the rule is held on a switch of this suite's own.
  const add = (page) =>
    page.evaluate(() => {
      const box = document.createElement("div");
      box.innerHTML =
        '<button aria-pressed="true">a</button><button id="half-b" aria-pressed="false">b</button>';
      box.addEventListener("click", ({ target }) => {
        for (const each of box.children) each.ariaPressed = String(each === target);
      });
      document.querySelector("main").prepend(box);
    });
  const said = (page) =>
    page.evaluate(() => [
      location.hash,
      document.getElementById("half-b").ariaPressed,
      Math.round(scrollY),
    ]);
  await withApp(
    async (page, errors) => {
      await add(page);
      await page.locator("#half-b").click();
      assert.deepEqual(await said(page), ["#half-b", "true", 0], "the address did not follow");
      await page.locator("#half-b").locator("..").locator("button").first().click();
      assert.deepEqual(await said(page), ["", "false", 0], "the address kept the other half");

      await page.evaluate(() => (location.hash = "#half-b"));
      await page.waitForFunction(() => document.getElementById("half-b").ariaPressed === "true");
      await page.goBack();
      await page.waitForFunction(() => document.getElementById("half-b").ariaPressed === "false");
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/honorar/",
    PHONE
  );
});

test("a choice inside a card leaves the reader in the section they came by", { skip }, async () => {
  // «Без работа» is under «Заплата» and stands in the card of the sick pay page
  // too: pressed there it swapped the row over the page for another section's.
  const at = (page) =>
    page.evaluate(() => {
      const marked = (sel) =>
        [...document.querySelectorAll(sel)].filter((a) => a.offsetParent).map((a) => a.innerText);
      const flat = (all) => all.map((text) => text.replace(/\s+/g, " ").trim());
      return {
        words: flat(marked("header.site .route[aria-current]")),
        row: flat(marked("nav.sub a")).length && flat(marked("nav.sub a"))[0],
        entries: flat(marked("nav.sub a[aria-current]")),
      };
    });
  const [family, salary] = [COPY.navFamily.bg, COPY.navSalary.bg];
  const [sick, jobless] = [COPY.navSick.bg, COPY.navJobless.bg];
  await withApp(
    async (page) => {
      const came = await at(page);
      assert.deepEqual([came.words, came.entries], [[family], [sick]]);
      await page.click("button#unemployment");
      assert.equal(new URL(page.url()).hash, "#unemployment");
      const pressed = await at(page);
      assert.deepEqual([pressed.words, pressed.row], [came.words, came.row]);
      assert.deepEqual(pressed.entries, [], "an answer that is not on screen is marked");
      await page.click("button#maternity");
      assert.deepEqual((await at(page)).entries, [COPY.navMaternity.bg]);
    },
    "/obezshteteniya/",
    PHONE
  );
  await withApp(
    async (page) => {
      const came = await at(page);
      assert.deepEqual([came.words, came.entries], [[salary], [jobless]]);
    },
    "/obezshteteniya/#unemployment",
    PHONE
  );
});

test(
  "the row of answers stays at the top of a phone and under the bar on a wide screen",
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
  "on paper there is no tab bar, no row of answers and no space kept for them",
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
  "every answer is in one of the wide bar's menus, and every menu leads to all of them",
  { skip },
  async () => {
    // An answer reaches a menu by its entry in TOOLS, with nothing in the header
    // to edit, so this is what fails when a tab stops being drawn or an entry
    // names none. At 960px, where a panel has the least room to stay on screen.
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
          for (const menu of TABS) {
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
            const last = page.locator(`#${menu.id}-panel a`).last();
            assert.equal(await last.getAttribute("href"), langHref(DIRECTORY.href, lang), url);
            before = button;
          }
          for (const tool of TOOLS) {
            assert.ok(
              reached.has(langHref(tool.href, lang)),
              `${url}: «${tool.label[lang]}» is in no menu`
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

for (const menu of TABS) {
  const at = insideOf(menu).href;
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
          assert.equal(
            await button.getAttribute("aria-current"),
            at === menu.href ? "page" : "true",
            `${at} is in ${menu.id}`
          );

          await button.hover();
          await page.waitForTimeout(250);
          assert.equal(await expanded(), "false", "a passing pointer opened the menu");

          await button.focus();
          await page.keyboard.press("Enter");
          assert.equal(await expanded(), "true", "Enter did not open it");
          assert.ok(await panel.isVisible());
          assert.deepEqual(
            await panel.locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href"))),
            [...tools, DIRECTORY].map((tool) => langHref(tool.href, "bg"))
          );
          assert.equal(
            await panel.locator('a[aria-current="page"]').getAttribute("href"),
            at,
            "the page a reader is on is not marked in the menu"
          );
          for (const tool of tools) {
            const fig = figures[tool.figure];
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
          for (let i = 0; i <= tools.length + 1; i++) await page.keyboard.press("Tab");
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
            assert.equal(
              await link.getAttribute("aria-current"),
              at === menu.href ? "page" : "true"
            );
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
    // A visitor who came for one of the other answers has to see that it is here
    // before they give up on this one, under the word they will look for it
    // next time. Out of `nav.js`, so an answer added there is on it, and
    // without the ones on this page, which stand over the list.
    const questions = (page) =>
      page.evaluate(() =>
        [...document.querySelectorAll(".m-others a")]
          .filter((a) => a.getClientRects().length)
          .map((a) => [a.getAttribute("href"), a.innerText.replace(/\s+/g, " ").trim()])
      );
    const places = (page) =>
      page.evaluate(() => {
        const box = (sel) => {
          const { top, bottom } = document.querySelector(sel).getBoundingClientRect();
          return { top: Math.round(top), bottom: Math.round(bottom) };
        };
        return {
          tall: Math.min(
            ...[...document.querySelectorAll(".m-others li")].map((li) => li.offsetHeight)
          ),
          answer: box(".m-results"),
          others: box(".m-others"),
          basket: box(".m-inputs"),
          heads: [...document.querySelectorAll(".m-others h3")].map((el) => el.innerText.trim()),
        };
      });
    for (const lang of ["bg", "en"]) {
      const url = langHref("/", lang);
      const want = [
        ...OTHERS.flatMap((tab) => tab.tools).map((tool) => [
          langHref(tool.href, lang),
          tool.asks[lang],
        ]),
        [langHref(DIRECTORY.href, lang), `${COPY.othersAll[lang]} →`],
      ];
      const phone = { ...PHONE, viewport: { width: 390, height: 844 } };
      for (const context of [phone, WIDE]) {
        await withApp(
          async (page, errors) => {
            assert.deepEqual(await questions(page), want);
            const { tall, answer, others, basket, heads } = await places(page);
            assert.deepEqual(
              heads,
              TABS.map((tab) => tab.label[lang]),
              `${url}: the list is not under the menu's words`
            );
            assert.ok(others.top > answer.bottom, `${url}: the questions are over the answer`);
            if (context === phone) {
              assert.ok(basket.top > answer.bottom, `${url}: the basket is over the answer`);
              assert.ok(others.top > basket.bottom, `${url}: the questions are over the basket`);
              assert.ok(tall >= 44, `${url}: a question is ${tall}px to a thumb`);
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
  const pages = [...new Set(TOOLS.map((tool) => path(tool.href)))];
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
          TOOLS.map((tool) => [langHref(tool.href, "en"), figures[tool.figure]?.value.en ?? null])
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
        assert.equal(shown["/kvadrati/"], figures.squares.value.bg, "the other tiles lost theirs");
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
    // «Стоки» quotes nothing for the two weeks its page is behind the headline.
    const behind = payloads.hicpHeadline.is_flash ? "prices" : null;
    const quoted = TOOLS.filter((tool) => tool.figure && tool.figure !== behind);
    for (const tool of quoted) {
      assert.ok(figures[tool.figure], `${tool.href} has no figure: is a payload late?`);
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
        const want = figures[tool.figure].value[lang].replace(/\s+/g, " ").replace(/^[+−]/, "");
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
  "«Нотариус и данъци»'s figure is what /sdelka/ prints for its price, with nothing else touched",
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
            .locator(".answer tbody tr")
            .filter({ has: page.locator("th", { hasText: COPY.dealRowCosts[lang] }) })
            .locator("td");
          assert.equal(
            await costs.innerText(),
            tile.value,
            `${lang}: the tile and the page disagree`
          );
          const price = await page.locator(".answer tbody tr").first().locator("td").innerText();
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
