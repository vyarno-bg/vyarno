#!/usr/bin/env node
/**
 * The way between pages, in a browser: the phone's tab bar, the housing row,
 * the wide screen's «Жилище» menu and the calculator's tiles.
 *
 * `verify_render_prerender.mjs` holds that `nav.js` reaches every page the
 * build writes. This holds that what a reader is handed to get there works:
 * the right entry is current on every kind of page in both languages, the tab
 * bar never sits over what it leads to, and the one disclosure opens and
 * closes the way a disclosure has to.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { shipped } from "./render-dist.mjs";
import { BAR, DIRECTORY, HOUSING, TOOLS } from "../src/lib/nav.js";
import { payloadsFor } from "../src/lib/payloads.js";
import { langHref } from "../src/lib/stores.js";
import { sofiaDay } from "../src/lib/view/freshness.js";
import { DEAL_EXAMPLE_PRICE, toolFigures } from "../src/lib/view/nav.js";
import { COPY } from "../src/lib/content.js";

test.after(shutdown);

const PHONE = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };
const WIDE = { viewport: { width: 1280, height: 800 } };

/** Every kind of page: the tab it sits under, and its entry in the housing row. */
const PAGES = [
  ["/", "calc", null],
  ["/ceni/", "prices", null],
  ["/salary/", "salary", null],
  ["/market/", "housing", "market"],
  ["/market/varna/", "housing", "cities"],
  ["/sdelka/", "housing", "deal"],
  ["/credit/", "housing", "credit"],
  ["/how/", "all", null],
  ["/evropa/", "all", null],
  ["/legal/", "all", null],
  ["/support/", "all", null],
  ["/vsichko/", "all", null],
];

const TABS = BAR.filter((item) => item.on !== "wide");
const WORDS = BAR.filter((item) => item.on !== "phone");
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
              assert.equal(row, null, `${url} draws the housing row and is not a housing page`);
            } else {
              assert.deepEqual(
                row.links.map((l) => l.href),
                HOUSING.map((tool) => langHref(tool.href, lang)),
                `${url}: the housing row is not the four housing pages`
              );
              assert.deepEqual(
                row.links.filter((l) => l.current).map((l) => l.href),
                [hrefOf(HOUSING, part, lang)],
                `${url}: the wrong housing page is current`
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
});

test("on a wide screen the bar marks each page, as a filled shape", { skip }, async () => {
  // One row of words and «Жилище» as the button over its four, so the current
  // entry on a housing page is the button. The filled shape is the mark a
  // reader finds from across a desk, and it is checked as a background that
  // is not the bar's own.
  for (const [path, tab, part] of PAGES) {
    for (const lang of ["bg", "en"]) {
      const url = langHref(path, lang);
      // A page under «Всичко» on a phone is current on the wide bar only if it
      // has a word of its own there.
      const want = tab === "all" ? (WORDS.find((item) => item.href === path)?.id ?? null) : tab;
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
          assert.equal(Boolean(row), Boolean(part), `${url}: the housing row is wrong`);
          if (part) {
            const hit = row.links.filter((l) => l.current).map((l) => l.href);
            assert.deepEqual(hit, [hrefOf(HOUSING, part, lang)], `${url}: wrong housing entry`);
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
          [...document.querySelectorAll("header.site :is(.brand, nav.routes a, .controls > *)")]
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
          for (const [i, tab] of tabs.entries()) {
            assert.ok(tab.size >= 11, `${url}: «${tab.text}» is ${tab.size}px`);
            assert.ok(!tab.clipped, `${url}: «${tab.text}» is cut off`);
            assert.ok(tab.left >= 0 && tab.right <= 320, `${url}: «${tab.text}» leaves the screen`);
            if (i) assert.ok(tab.left >= tabs[i - 1].right, `${url}: «${tab.text}» overlaps`);
          }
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
  "at 200% text a phone still gets the whole masthead and no sideways scroll",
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
          await page.waitForTimeout(150);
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
            return {
              vw,
              width: document.documentElement.scrollWidth,
              out,
              barShown: bar.bottom <= innerHeight + 1 && bar.top < innerHeight,
            };
          });
          const at = `${url} at ${width}px and 200% text`;
          assert.equal(seen.width, seen.vw, `${at} scrolls sideways`);
          assert.deepEqual(seen.out, [], `${at}: these leave the screen`);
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

  // A field being typed into: the bar leaves rather than riding the keyboard.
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
        await page.locator(field).blur();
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

test("«Жилище» on a wide screen opens and closes like a disclosure", { skip }, async () => {
  const today = sofiaDay(Date.now());
  const payloads = {};
  for (const { key, file } of payloadsFor("menu")) payloads[key] = await shipped(file);
  const figures = toolFigures(payloads, today);

  await withApp(
    async (page, errors) => {
      const button = page.locator("header.site .disclosure button");
      const panel = page.locator("#housing-panel");
      const expanded = () => button.getAttribute("aria-expanded");
      const focusOnButton = () =>
        page.evaluate(() => document.activeElement?.matches("header.site .disclosure button"));

      assert.equal(await expanded(), "false");
      assert.equal(await button.getAttribute("aria-controls"), "housing-panel");
      assert.equal(await panel.isVisible(), false, "the panel is open before anyone asked");
      assert.equal(await button.getAttribute("aria-current"), "true", "/credit/ is in Жилище");

      await button.hover();
      await page.waitForTimeout(250);
      assert.equal(await expanded(), "false", "a passing pointer opened the menu");

      await button.focus();
      await page.keyboard.press("Enter");
      assert.equal(await expanded(), "true", "Enter did not open it");
      assert.ok(await panel.isVisible());
      assert.deepEqual(
        await panel.locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href"))),
        HOUSING.map((tool) => langHref(tool.href, "bg"))
      );
      assert.equal(
        await panel.locator('a[aria-current="page"]').getAttribute("href"),
        "/credit/",
        "the page a reader is on is not marked in the menu"
      );
      for (const tool of HOUSING) {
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
      for (let i = 0; i <= HOUSING.length; i++) await page.keyboard.press("Tab");
      assert.equal(await expanded(), "false", "focus left the menu and it stayed open");

      await button.click();
      assert.equal(await expanded(), "true");
      await page.mouse.click(640, 600);
      assert.equal(await expanded(), "false", "a click elsewhere left it open");

      await button.click();
      await button.click();
      assert.equal(await expanded(), "false", "a second click on the button left it open");
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/credit/",
    WIDE
  );
});

test(
  "without JavaScript «Жилище» is the link to the hub, drawn where the button is",
  { skip },
  async () => {
    for (const lang of ["bg", "en"]) {
      const url = langHref("/credit/", lang);
      let served;
      await withApp(
        async (page) => {
          assert.equal(await page.locator("header.site button[aria-expanded]").count(), 0);
          const link = page.locator(
            `header.site nav.routes a[href="${langHref("/market/", lang)}"]`
          );
          assert.ok(
            await link.isVisible(),
            `${url}: with no JavaScript there is no way to housing`
          );
          assert.equal(await link.getAttribute("aria-current"), "true");
          served = await link.boundingBox();
        },
        url,
        { ...WIDE, javaScriptEnabled: false }
      );
      await withApp(
        async (page, errors) => {
          const live = await page.locator("header.site .disclosure button").boundingBox();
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

test(
  "the calculator's tiles quote each tool's figure, and drop one that failed",
  { skip },
  async () => {
    const today = sofiaDay(Date.now());
    const payloads = {};
    for (const { key, file } of payloadsFor("home")) payloads[key] = await shipped(file);
    const figures = toolFigures(payloads, today);
    const tiles = [...TOOLS.filter((tool) => tool.id !== "calc"), DIRECTORY];

    const read = (page) =>
      page.evaluate(() =>
        [...document.querySelectorAll("section.more a.tile")]
          .filter((a) => a.getClientRects().length)
          .map((a) => [a.getAttribute("href"), a.querySelector(".fig b")?.innerText ?? null])
      );

    await withApp(
      async (page, errors) => {
        assert.deepEqual(
          await read(page),
          tiles.map((tool) => [langHref(tool.href, "en"), figures[tool.id]?.value.en ?? null])
        );
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/en/",
      PHONE
    );

    // nsi_housing.json is the market tile's alone, so refusing it costs that one.
    const refused = payloadsFor("home").find((row) => row.key === "nsiHousing").file;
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
      "/",
      PHONE,
      (page) => page.route(`**/${refused}.json`, (route) => route.fulfill({ status: 404 }))
    );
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
