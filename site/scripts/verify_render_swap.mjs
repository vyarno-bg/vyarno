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
import { payloadsFor } from "../src/lib/payloads.js";
import { PRERENDERED } from "./prerender.mjs";
import { shutdown, skip, withApp } from "./render-harness.mjs";

test.after(shutdown);

const PHONE = { viewport: { width: 390, height: 780 } };

/**
 * Run `before` on `route` as served, let the figures in, then run `after`.
 * `kept` is what the device holds from an earlier visit, by key.
 */
async function acrossTheSwap(route, before, after, kept = {}) {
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
    route.replace(/(?=#)|$/, "?"),
    PHONE,
    async (page) => {
      await page.addInitScript((kept) => Object.assign(localStorage, kept), kept);
      await page.route(/\/data\/published\/|\/api\//, async (request) => {
        await held;
        await request.continue();
      });
    }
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

test("a box takes a figure before the script is here, and it is worked out", { skip }, async () => {
  // Two seconds of a phone's first visit, in which the page asks and a reader
  // can answer. The last digit is typed after the swap, with no second tap.
  for (const [route, box, digits] of [
    ["/", "#inSalary", "1500"],
    ["/en/credit/", "#crAmount", "95000"],
    ["/salary/", "#salPay", "2100"],
    ["/obezshteteniya/", "#benPay", "1700"],
    ["/en/inflacia/", "#omSum", "300"],
    ["/naem-ili-pokupka/", "#rbRent", "500"],
    ["/kvadrati/", "#sqrSum", "80000"],
    ["/honorar/", "#ctrCost", "1700"],
    ["/en/sdelka/", "#dealPrice", "145000"],
  ]) {
    const place = (page) =>
      page.locator(box).evaluate((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return [x, y + scrollY, width, height].map(Math.round);
      });
    await acrossTheSwap(
      route,
      async (page) => {
        assert.ok(await page.locator(box).getAttribute("id"), `${route} serves no box`);
        await page.locator(box).click();
        await page.keyboard.type(digits.slice(0, -1));
        return place(page);
      },
      async (page, served) => {
        await page.keyboard.type(digits.at(-1));
        assert.equal(await page.locator(box).inputValue(), digits, route);
        assert.deepEqual(await place(page), served, `${route}: the box moved under the reader`);
        const said = await page.locator("main :is(.answer, .said, .lead)").first().innerText();
        // Three more figures are needed there, and the answer asks for them.
        if (route === "/naem-ili-pokupka/") assert.match(said, /напиши и/);
        else assert.doesNotMatch(said, /Пример|Example/, `${route} answers for the example`);
      }
    );
  }
});

test("a figure typed before the script keeps the half it was typed under", { skip }, async () => {
  // The page is served on «бруто» and the pay this device keeps is «на ръка»:
  // 2100 before tax read as take-home is a right number under a wrong name.
  const pay = { v: 1, only: "pay", earnersDirty: true, payBasis: "net" };
  const record = JSON.stringify({ ...pay, earners: [{ amount: 1500, raiseText: "" }] });
  const half = (page) => page.locator('.ask .seg [aria-pressed="true"]').innerText();
  for (const [digits, side] of [
    ["", "на ръка"],
    ["2100", "бруто"],
  ]) {
    await acrossTheSwap(
      "/salary/",
      async (page) => {
        assert.equal(await half(page), "бруто");
        if (digits) await page.locator("#salPay").fill(digits);
      },
      async (page) => {
        assert.equal(await page.locator("#salPay").inputValue(), digits || "1500");
        assert.equal(await half(page), side);
      },
      { vyarno_inputs: record }
    );
  }
});

test(
  "the loan box is not offered to whoever came to ask what they can borrow",
  { skip },
  async () => {
    await acrossTheSwap(
      "/credit/#capacity",
      async (page) => assert.equal(await page.locator("#crAmount").isVisible(), false),
      async (page) => assert.equal(await page.locator("#crNet").isVisible(), true)
    );
  }
);

test("a price typed by whoever came to sell stays with them as a seller", { skip }, async () => {
  // The served switch can only stand on «Купувам», and it is pressed again with
  // what was typed under it. The section the link names is pressed after that.
  await acrossTheSwap(
    "/sdelka/#sell",
    async (page) => page.locator("#dealPrice").fill("145000"),
    async (page) => {
      assert.equal(await page.locator("#dealPrice").inputValue(), "145000");
      assert.equal(await page.locator("#sell").getAttribute("aria-pressed"), "true");
    }
  );
});

test("with no script no page offers a box to type in", { skip }, async () => {
  for (const { loads, pages } of PRERENDERED) {
    if (!loads) continue;
    const route = `/${pages[0].slice(0, -1).join("/")}/`.replace("//", "/");
    await withApp(
      async (page) => {
        const typed = page.locator("main input:is(:not([type]), [inputmode]):visible");
        assert.equal(await typed.count(), 0, `${route} offers a box that nothing reads`);
      },
      route,
      { javaScriptEnabled: false }
    );
  }
});

test("a stalled file holds back what is drawn from it, not the page", { skip }, async () => {
  // Each page once, without the first of its files it can be drawn without. It
  // ends as the page does that had them all.
  const read = (page) => page.locator("body").innerText();
  const pages = PRERENDERED.map(({ loads, pages }) => [loads, pages[0]]);
  for (const [loads, file] of [...pages, ["city", ["market", "sofiya", "index.html"]]]) {
    const late = loads && payloadsFor(loads).find((row) => !row.essential?.includes(loads));
    if (!late) continue;
    const route = `/${file.slice(0, -1).join("/")}/`.replace("//", "/");
    let whole;
    await withApp(async (page) => (whole = await read(page)), route, PHONE);
    let free;
    const held = new Promise((done) => (free = done));
    await withApp(
      async (page, errors) => {
        const live = () => "live" in document.getElementById("app").dataset;
        await page.waitForFunction(live, null, { timeout: 12_000 });
        // `/vsichko/` alone has no line for it: a row there loses its figure.
        const gone = /Част от данните.* не се заредиха/;
        if (loads === "directory") assert.notEqual(await read(page), whole);
        else assert.match(await read(page), gone, `${route} does not say what is missing`);
        free();
        const same = (text) => document.body.innerText === text;
        await page.waitForFunction(same, whole, { timeout: 5000 }).catch(() => {});
        assert.equal(await read(page), whole, `${route} once ${late.file}.json is here`);
        assert.deepEqual(errors, [], `${route}: ${errors.join(" | ")}`);
      },
      `${route}?`,
      PHONE,
      (page) =>
        page.route(`**/data/published/${late.file}.json*`, async (request) => {
          await held;
          await request.continue();
        })
    );
  }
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

test("a table opened before its page is live has its rows when it is", { skip }, async () => {
  // They are filled once the browser is idle, which here it never is. Safari has
  // no anchor of its own to hold a line that a table grows above, so neither
  // does this browser: the line under the table is where the swap puts it.
  const under = (page) =>
    page.evaluate(() => {
      const open = document.querySelector("main .numbers[open]");
      const next = document.activeElement.getBoundingClientRect();
      return [open.querySelectorAll("tbody tr").length, Math.round(next.top)];
    });
  await acrossTheSwap(
    "/market/",
    async (page) => {
      await page.evaluate(() => {
        window.requestIdleCallback = () => 0;
        document.documentElement.style.overflowAnchor = "none";
      });
      const method = page.locator("main #prices details.method");
      await method.locator("> summary").click();
      await method.locator(".numbers > summary").first().click();
      await method.evaluate((fold) => {
        const next = fold.closest("section").nextElementSibling.querySelector("summary, a[href]");
        next.scrollIntoView({ block: "center" });
        next.focus({ preventScroll: true });
      });
      const seen = await under(page);
      assert.ok(seen[0] > 40, `the table opened has ${seen[0]} rows`);
      return seen;
    },
    async (page, [rows, top]) => {
      await page.evaluate(() => new Promise((done) => setTimeout(done, 300)));
      const now = await under(page);
      assert.equal(now[0], rows);
      assert.ok(Math.abs(now[1] - top) <= 24, `the line read moved from ${top}px to ${now[1]}px`);
    }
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
