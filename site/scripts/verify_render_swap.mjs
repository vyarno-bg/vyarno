#!/usr/bin/env node
/**
 * What a reader does to a page before its script arrives is still done after.
 *
 * Every page is served whole and drawn again once its script and its figures
 * are here, which on a slow phone is a second or two later (`lib/swap.js`). The
 * figures are held back for as long as the reader is busy, so nothing depends
 * on how fast the machine is.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { shutdown, skip, withApp } from "./render-harness.mjs";

test.after(shutdown);

const PHONE = { viewport: { width: 390, height: 780 } };

/** Run `before` on `route` as served, let the figures in, then run `after`. */
async function acrossTheSwap(route, before, after) {
  let free;
  const held = new Promise((done) => (free = done));
  await withApp(
    async (page, errors) => {
      assert.equal(await page.locator("#app[data-live]").count(), 0, `${route} was not held`);
      const seen = await before(page);
      free();
      await page.waitForFunction(() => "live" in document.getElementById("app").dataset);
      await after(page, seen);
      assert.deepEqual(errors, [], `${route}: ${errors.join(" | ")}`);
    },
    // The «?» is an address the harness has no predicate for, so it hands the
    // page over as served instead of waiting for what is held here.
    `${route}?`,
    PHONE,
    (page) =>
      page.route(/\/data\/published\/|\/api\//, async (request) => {
        await held;
        await request.continue();
      })
  );
}

/** The page's own disclosures, and none of the bars'. */
const NOTES = ":is(main, .explain-band) details";

/** The open disclosures, the one the focus is on, and where on screen it is. */
const folds = (notes) => {
  const words = (fold) => fold.querySelector("summary").innerText.trim();
  const open = [...document.querySelectorAll(notes)].filter((fold) => fold.open);
  return {
    open: open.map(words),
    focus: document.activeElement.closest("summary")?.innerText.trim() ?? null,
    top: Math.round(document.activeElement.getBoundingClientRect().top),
  };
};

for (const route of [
  "/",
  "/how/",
  "/salary/",
  "/za-decata/",
  "/credit/",
  "/market/",
  "/market/sofiya/",
  "/en/kvadrati/",
]) {
  test(`a note opened on ${route} before its figures came is still open`, { skip }, async () => {
    await acrossTheSwap(
      route,
      async (page) => {
        // The last one a phone can press, so that a match by position over the
        // parts the served page leaves out would open another.
        const summaries = page.locator(`${NOTES}:not(details details) > summary:visible`);
        await summaries.last().click();
        await summaries.last().focus();
        const seen = await page.evaluate(folds, NOTES);
        assert.equal(seen.open.length, 1);
        return seen;
      },
      async (page, seen) => {
        const now = await page.evaluate(folds, NOTES);
        assert.deepEqual([now.open, now.focus], [seen.open, seen.focus]);
        assert.ok(
          Math.abs(now.top - seen.top) <= 24,
          `the line being read moved from ${seen.top}px to ${now.top}px`
        );
      }
    );
  });
}

test("the line being read stays put, unless it is the page's first screen", { skip }, async () => {
  // A calculator is taller than what stands in for it. A reader past it keeps
  // their line; one still at the start is not thrown over what they came for.
  const heading = () => {
    const heads = [...document.querySelectorAll("main :is(h2, h3), .explain-band summary")];
    const seen = heads.filter((el) => el.getClientRects().length);
    const above = seen.filter((el) => el.getBoundingClientRect().top <= innerHeight / 3);
    const last = above.at(-1);
    return [last.innerText.trim(), Math.round(last.getBoundingClientRect().top)];
  };
  for (const route of ["/salary/", "/credit/", "/sdelka/"]) {
    await acrossTheSwap(
      route,
      (page) => page.evaluate(() => scrollTo(0, 90)),
      async (page) => assert.equal(await page.evaluate(() => Math.round(scrollY)), 90, route)
    );
    await acrossTheSwap(
      route,
      async (page) => {
        await page.evaluate(() => scrollTo(0, 1600));
        return page.evaluate(heading);
      },
      async (page, [words, top]) => {
        const [now, at] = await page.evaluate(heading);
        assert.equal(now, words, route);
        assert.ok(Math.abs(at - top) <= 2, `${route}: «${words}» went from ${top}px to ${at}px`);
      }
    );
  }
});

test("a control moved before the figures came answers for where it was put", { skip }, async () => {
  await acrossTheSwap(
    "/market/sofiya/",
    (page) => page.locator("#home-m2").fill("120"),
    async (page) => {
      assert.equal(await page.locator("#home-m2").inputValue(), "120");
      assert.equal(await page.locator("#home-size").inputValue(), "120");
      assert.equal(await page.evaluate(() => document.activeElement.id), "home-m2");
    }
  );
  await acrossTheSwap(
    "/evropa/",
    (page) => page.locator("main select").selectOption("HR"),
    async (page) => {
      assert.equal(await page.locator("main select").inputValue(), "HR");
      assert.match(await page.locator("main").innerText(), /Хърватия/);
    }
  );
  await acrossTheSwap(
    "/posetiteli/",
    (page) => page.locator("main input[type=checkbox]").check(),
    async (page) => {
      assert.equal(await page.locator("main input[type=checkbox]").isChecked(), true);
      assert.equal(await page.evaluate(() => localStorage.getItem("vyarno_nocount")), "1");
    }
  );
});

test("a control nobody touched is not answered for", { skip }, async () => {
  // Said again on its own, a control would write a choice nobody made.
  await acrossTheSwap(
    "/kvadrati/",
    () => {},
    async (page) => {
      assert.equal(await page.locator("#sqrSum").inputValue(), "");
      assert.equal(await page.evaluate(() => document.activeElement.localName), "body");
      assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), []);
    }
  );
  // Served unticked to everybody, the box of a reader who had ticked it before.
  await acrossTheSwap(
    "/posetiteli/",
    (page) => page.evaluate(() => localStorage.setItem("vyarno_nocount", "1")),
    async (page) => {
      assert.equal(await page.evaluate(() => localStorage.getItem("vyarno_nocount")), "1");
    }
  );
});

test("the swap asks nothing of what a closed fold holds", { skip }, async () => {
  // One question there is a layout of every table in it, and /market/ has most
  // of its tables in folds: a fifth of the wait for a tap to work.
  await withApp(
    async (page, errors) => {
      assert.deepEqual(await page.evaluate(() => window.__asked), []);
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/market/",
    PHONE,
    (page) =>
      page.addInitScript(() => {
        window.__asked = [];
        const spy = (of, name, kind) => {
          const real = Object.getOwnPropertyDescriptor(of, name);
          Object.defineProperty(of, name, {
            ...real,
            [kind](...args) {
              const served = !document.querySelector("#app[data-live]");
              if (served && this.closest("details:not([open]) > :not(summary)"))
                window.__asked.push(`${name} of ${this.localName}`);
              return real[kind].apply(this, args);
            },
          });
        };
        spy(Element.prototype, "scrollLeft", "get");
        spy(Element.prototype, "getClientRects", "value");
        spy(Element.prototype, "getBoundingClientRect", "value");
        // A screen down the page, where the line being read is looked for too.
        addEventListener("DOMContentLoaded", () => scrollTo(0, 2500));
      })
  );
});

test("a browser the live page cannot be drawn in keeps the served one", { skip }, async () => {
  await withApp(
    async (page, errors) => {
      await page.waitForFunction(() => window.broken);
      await page.waitForTimeout(200);
      assert.ok(errors.length > 0, "nothing broke, so nothing was kept");
      assert.equal(await page.locator("main h1").count(), 1);
      assert.match(await page.locator("main").innerText(), /Държавен вестник/);
    },
    "/salary/?",
    {},
    (page) =>
      page.addInitScript(() => {
        // A method older browsers lack, and every page formats through.
        Object.defineProperty(Intl, "NumberFormat", {
          get() {
            window.broken = true;
            throw new TypeError("Intl.NumberFormat is not a function");
          },
        });
      })
  );
});
