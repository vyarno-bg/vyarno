#!/usr/bin/env node
/**
 * `/ceni/` in a browser: the price list.
 *
 * What only a browser can see here is the list answering the reader. The view
 * decides which rows match a query and in which order they stand
 * (`verify_view_prices.mjs`); these check that the page draws that decision,
 * that the count a screen reader hears follows it, and that a link naming a
 * row puts the reader on that row once the live page has replaced the served
 * one.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { fields } from "./render-figures.mjs";
import { searchPrices, shutdown, skip, withApp } from "./render-harness.mjs";
import { servedText } from "./render-dist.mjs";
import { published } from "./published-payload.mjs";
import {
  EVERYDAY,
  LIST_FIRST,
  WINDOWS as ORDER,
  crossesSeasons,
  eurostatCode,
  headlineMovers,
  inGroup,
  longList,
  moneyAfter,
  ofHundred,
  priceList,
  priceRows,
  rowParts,
  priceStory,
  queryTerms,
  rowMatches,
  sortedRows,
} from "../src/lib/view/prices.js";
import { COPY, t } from "../src/lib/content.js";
import { PRICE_NAMES } from "../src/lib/price-names.js";
import { euro, percentSigned } from "../src/lib/format.js";
import { REUSE } from "../src/lib/reuse.js";

const ITEMS = published("hicp_items");
const ROWS = ITEMS ? priceRows(ITEMS, PRICE_NAMES) : [];
const { windows: WINDOWS, splits: SPLITS } = priceList({ hicpItems: ITEMS }, PRICE_NAMES);
/** The windows offered this month, in their order: a year from the euro two are one. */
const KINDS = ORDER.filter((w) => WINDOWS[w]);
/** The rows the page opens on, as its ids. */
const DAILY = ROWS.filter((r) => inGroup(r, EVERYDAY)).map((r) => r.code.toLowerCase());
/** One of them, for a test that needs a row and not a price of its own. */
const ITEM = DAILY.at(-3);
/** A row in neither that list nor the divisions a test opens the page on. */
const FAR = ROWS.find((r) => r.division === "CP05" && r.section === "movers")?.code.toLowerCase();
const noData = skip || (!ITEMS && "no hicp_items.json");

/** The ids of the item rows a reader can see, in the order they stand. */
const visibleRows = (page) =>
  page
    .locator("table.plist tbody:not(.ref) tr[id]:not(.story)")
    .evaluateAll((trs) => trs.filter((tr) => tr.getClientRects().length).map((tr) => tr.id));

/** A division's rows in Eurostat's order, as the page's ids. */
const inDivision = (code) =>
  ROWS.filter((r) => r.division === code).map((r) => r.code.toLowerCase());

/** The rows the view says a query matches, as the page's ids. */
const expected = (query) =>
  new Set(ROWS.filter((r) => rowMatches(r, queryTerms(query))).map((r) => r.code.toLowerCase()));

/** The last of the list, which only the whole of it holds. */
const LAST = ROWS.at(-1)?.name.bg;
/** A division long enough for the order box, with no bread in it. */
const WIDE = [...new Set(ROWS.map((r) => r.division))]
  .filter((d) => longList(ROWS, d) && !inDivision(d).some((id) => expected("хляб").has(id)))
  .at(-1);
const WIDE_NAME = PRICE_NAMES[WIDE]?.bg;

/** The live page, after its bootstrap replaced the served one. */
const live = async (page) => {
  await page.waitForFunction(() => "live" in document.getElementById("app").dataset);
  await page.waitForTimeout(150);
};

test(
  "the page opens on what a household buys, each change in money and called a change",
  { skip: noData },
  async () => {
    // Led by whatever moved most, the page showed gas and plane tickets to
    // somebody looking for bread.
    for (const [route, l, note] of [
      ["/ceni/", "bg", "а не цената в магазина"],
      ["/en/ceni/", "en", "not the price in the shop"],
    ]) {
      await withApp(async (page, errors) => {
        await live(page);
        assert.deepEqual(await visibleRows(page), DAILY);
        assert.equal(
          await page.locator("table.plist tbody:not(.ref) tr.part").count(),
          0,
          "one list under a heading for one part of it"
        );
        for (const w of KINDS) {
          await page.locator("main.prices .seg button").nth(KINDS.indexOf(w)).click();
          const lede = await page.locator("main.prices .lede").innerText();
          assert.ok(lede.includes(euro(moneyAfter(SPLITS.total, w), l, 2)), `${w}: ${lede}`);
          assert.ok(lede.includes(note), `${w}: nothing says it is not a shelf price`);
          for (const id of [DAILY[0], ITEM]) {
            const row = ROWS.find((r) => r.ids.includes(id));
            const said = await page.locator(`tr#${id} .meta`).innerText();
            assert.ok(said.includes(euro(100, l)), `${id} names no hundred: ${said}`);
            assert.ok(said.includes(euro(moneyAfter(row, w), l, 2)), `${id}, ${w}: ${said}`);
          }
        }
        assert.deepEqual(errors, [], errors.join(" | "));
      }, route);
    }
  }
);

test(
  "a share of the spending is money out of 100 €, wherever it is said",
  { skip: noData },
  async () => {
    // A percentage under a name, beside a change in percent, reads as another
    // change, and «67,93%» of anything is not how a neighbour says two thirds.
    for (const [route, l, of] of [
      ["/ceni/?g=all", "bg", "от всеки 100"],
      ["/en/ceni/?g=all", "en", "of every €100"],
    ]) {
      await withApp(async (page, errors) => {
        await live(page);
        await page.locator("main.prices select").selectOption("weight");
        const [row] = sortedRows(ROWS, "weight", KINDS[0]);
        const at = `tr#${row.code.toLowerCase()}`;
        const wanted = `${ofHundred(row.weight, l)} ${of}`;
        const said = (sel) => page.locator(sel).innerText();
        assert.ok((await said(`${at} .meta`)).includes(wanted), await said(`${at} .meta`));
        await page.locator(`${at} button.opens`).click();
        assert.ok((await said("tr.story")).includes(wanted), await said("tr.story"));
        const halves = await page.locator("main.prices table.split .meta").allInnerTexts();
        assert.deepEqual(
          halves.map((x) => x.split(" ")[0]),
          SPLITS.pairs
            .flatMap((p) => [p.left, p.right])
            .map((h) => `${ofHundred(h.weight, l)} ${of}`.split(" ")[0])
        );
        for (const half of halves) assert.ok(half.includes(of) && !half.includes("%"), half);
        assert.deepEqual(errors, [], errors.join(" | "));
      }, route);
    }
  }
);

test(
  "a short list has no order, and a search only where it stands beside the windows",
  { skip: noData },
  async () => {
    // Nineteen rows need neither, and on a phone the two pushed the first price
    // to the foot of the screen. A tablet has the room beside the windows, and
    // the box there is the whole list's: sugar is not among the nineteen.
    const short = [...new Set(ROWS.map((r) => r.division))].filter((d) => !longList(ROWS, d));
    assert.ok(short.length > 0, "every division is long");
    const tools = "main.prices .finder:visible, main.prices .sorter:visible";
    for (const query of ["", ...short.map((d) => `?g=${d.toLowerCase()}`)]) {
      await withApp(
        async (page, errors) => {
          await live(page);
          assert.equal(await page.locator(tools).count(), 0, `/ceni/${query}`);
          await page.setViewportSize({ width: 768, height: 768 });
          assert.equal(await page.locator(tools).count(), 1, `/ceni/${query} on a tablet`);
          const level = await page.evaluate(() => {
            const at = (q) => document.querySelector(`main.prices ${q}`).getBoundingClientRect();
            return at(".finder").top < at(".seg").bottom;
          });
          assert.ok(level, `/ceni/${query}: the box stands under the windows, not beside them`);
          assert.equal(await page.locator("main.prices .sorter").count(), 0);
          await page.locator("#prc-q").pressSequentially("захар");
          assert.deepEqual(new Set(await visibleRows(page)), expected("захар"));
          assert.equal(await page.inputValue("#prc-q"), "захар");
          assert.equal(new URL(page.url()).search, "?g=all");
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        `/ceni/${query}`,
        { viewport: { width: 390, height: 740 } }
      );
    }
    // Out of a search and into a short list: what the box held cannot stay
    // behind to hide rows with nothing on the page to clear it.
    await withApp(async (page, errors) => {
      await live(page);
      assert.equal(await page.locator(tools).count(), 2);
      await page.fill("#prc-q", LAST);
      const entry = (name) => page.locator("main.prices .groups a", { hasText: name });
      await entry("За всеки ден").click();
      assert.deepEqual(await visibleRows(page), DAILY);
      await entry("Всички").click();
      assert.equal(await page.inputValue("#prc-q"), "");
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/ceni/?g=all");
  }
);

test(
  "a name we translated is said to be ours in words, and no row carries a mark",
  { skip: noData },
  async () => {
    // Eurostat's terms ask for it (docs/legal.md). A symbol on the first row
    // of a shopping list asks a reader to look a footnote up.
    for (const [path, l] of [
      [["ceni", "index.html"], "bg"],
      [["en", "ceni", "index.html"], "en"],
    ]) {
      const html = await servedText(...path);
      assert.doesNotMatch(html, /[†‡*]/, `${path.join("/")} marks something with a symbol`);
      // With no script no row opens, so the method note names every one.
      const named = ROWS.filter((r) => r.ours).map((r) => `„${r.name.bg}“`);
      assert.ok(named.length > 0, "no name is ours");
      for (const name of named) assert.equal(html.includes(name), l === "bg", name);
    }
    await withApp(async (page, errors) => {
      await live(page);
      const story = async (row) => {
        await page.locator(`tr#${row.code.toLowerCase()} button.opens`).click();
        return page.locator("tr.story").innerText();
      };
      const daily = ROWS.filter((r) => inGroup(r, EVERYDAY));
      for (const row of daily.filter((r) => r.ours)) {
        const said = await story(row);
        assert.ok(said.includes("е наш превод"), said);
        assert.ok(said.includes(`„${row.official.en}“`), "nothing names it at Eurostat");
        // Our own translation of a name is not its official one.
        assert.ok(!said.includes("Официално име"), said);
      }
      const published = await story(daily.find((r) => !r.ours && r.name.bg !== r.official.bg));
      assert.ok(published.includes("Официално име") && !published.includes("превод"), published);
      assert.doesNotMatch(await page.locator("main.prices").innerText(), /[†‡*]/);
      const notes = await page.locator("main.prices .note").allInnerTexts();
      assert.equal(
        notes.filter((x) => /наш превод|преведохме сами/.test(x)).length,
        2,
        notes.join(" | ")
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/ceni/");
  }
);

test("search looks through every row, and says how many it found", { skip: noData }, async () => {
  await withApp(async (page, errors) => {
    const count = page.locator("main.prices .count");
    assert.equal(await count.getAttribute("aria-live"), "polite");
    assert.match(await count.innerText(), new RegExp(`${ROWS.length} реда`));
    // A code is for the anchor and the link; nobody searches by one they
    // cannot remember, so the page never shows one (decimals here are commas).
    assert.doesNotMatch(await page.locator("main.prices").innerText(), /\b\d{2}(\.\d)+\b/);
    assert.doesNotMatch(await page.locator("#prc-q").getAttribute("placeholder"), /\d/);

    // Cyrillic, the Latin a phone keyboard types it in, and a code. The last
    // is past the first rows, so finding it is finding the whole list.
    for (const query of ["хляб", "hlyab", "07.2.2", "кафе", LAST]) {
      await page.fill("#prc-q", query);
      const shown = await visibleRows(page);
      assert.deepEqual(new Set(shown), expected(query), `«${query}» shows the wrong rows`);
      assert.ok(shown.length > 0, `«${query}» finds nothing`);
      assert.equal(await count.innerText(), `${shown.length} от ${ROWS.length}`);
    }

    await page.fill("#prc-q", "zzzz");
    assert.deepEqual(await visibleRows(page), []);
    assert.match(await count.innerText(), /^Няма такава стока/);
    assert.equal(await page.locator("main.prices select").count(), 0, "no row has an order");
    const heads = await page
      .locator("table.plist tr.part")
      .evaluateAll((trs) => trs.filter((tr) => tr.getClientRects().length));
    assert.equal(heads.length, 0, "a part heading stands over no rows");

    await page.fill("#prc-q", "");
    assert.equal((await visibleRows(page)).length, LIST_FIRST);
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/ceni/?g=all");
});

test(
  "whoever looks for one thing sees where to type it, at every width",
  { skip: noData },
  async () => {
    // Bread is a word a reader has in mind, and the menu asks them which of
    // thirteen groups Eurostat keep it in. A phone has no row for the box over
    // the everyday list, so there the menu opens with the way to it.
    for (const [width, boxed] of [
      [320, false],
      [390, false],
      [640, false],
      [768, true],
      [1000, true],
      [1280, true],
    ]) {
      for (const route of ["/ceni/", "/en/ceni/"]) {
        await withApp(
          async (page, errors) => {
            await live(page);
            const at = `${route} at ${width}`;
            const box = page.locator("#prc-q");
            const way = boxed ? box : page.locator("main.prices .seek button");
            assert.equal(await box.isVisible(), boxed, `${at}: the box`);
            const { x, y, width: wide } = await way.boundingBox();
            assert.ok(x >= 0 && x + wide <= width && y < 740, `${at}: it is off the screen`);
            await way.click();
            assert.equal(await page.evaluate(() => document.activeElement?.id), "prc-q", at);
            await page.keyboard.type(route.startsWith("/en/") ? "bread" : "хляб");
            assert.ok((await visibleRows(page)).length > 0, `${at}: it finds nothing`);
            assert.deepEqual(errors, [], errors.join(" | "));
          },
          route,
          { viewport: { width, height: 740 } }
        );
      }
    }
  }
);

test(
  "the whole list opens on its first rows, and the rest is one press away by keyboard",
  { skip: noData },
  async () => {
    // 302 rows are 28 phone screens before the footer. A division and a search
    // draw whole; the file and the served page carry every row regardless.
    const order = (sort = "rise") =>
      rowParts(sortedRows(ROWS, sort, KINDS[0]), sort)
        .flatMap((part) => part.rows)
        .map((r) => r.code.toLowerCase());
    await withApp(async (page, errors) => {
      await live(page);
      assert.deepEqual(await visibleRows(page), order().slice(0, LIST_FIRST));
      const more = page.locator("main.prices .whole button");
      assert.equal(await more.innerText(), `Покажи всичките ${ROWS.length} реда`);
      // The groups the menu leads to say what they are, and only a ranking has them.
      assert.ok((await page.locator("table.plist tr.part").count()) > 1);
      await page.selectOption("main.prices select", "tree");
      assert.deepEqual(await visibleRows(page), order("tree").slice(0, LIST_FIRST));
      await more.focus();
      await page.keyboard.press("Enter");
      assert.deepEqual(await visibleRows(page), order("tree"));
      assert.equal(await more.count(), 0, "the button outlived what it opens");
      assert.equal(
        await page.evaluate(() => document.activeElement?.closest("tr")?.id),
        order("tree")[LIST_FIRST],
        "the keyboard was not handed the first row it opened"
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/ceni/?g=all");

    // From the foot of the everyday rows, by keyboard: the list it opens starts
    // at its head, and the focus is on what the menu now says is open.
    await withApp(async (page, errors) => {
      await live(page);
      const all = page.locator("main.prices .whole button");
      assert.equal(await all.innerText(), `Виж всички ${ROWS.length} стоки, услуги и групи`);
      await all.focus();
      await page.keyboard.press("Enter");
      await page.waitForTimeout(150);
      assert.deepEqual(await visibleRows(page), order().slice(0, LIST_FIRST));
      assert.equal(new URL(page.url()).search, "?g=all");
      const at = await page.evaluate(() => ({
        focus: document.activeElement?.innerText.trim(),
        list: document.getElementById("list").getBoundingClientRect().top,
      }));
      assert.equal(at.focus, "Всички");
      assert.ok(at.list >= 0 && at.list < 740, `the list starts at ${at.list}px`);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/ceni/");

    // A link to a row past the first thirty opens the list down to it. An
    // item rather than a group, which a link opens in Eurostat's order instead.
    const far = ROWS.filter((r) => r.section !== "groups")
      .map((r) => r.code.toLowerCase())
      .sort((a, b) => order().indexOf(b) - order().indexOf(a))[0];
    await withApp(async (page, errors) => {
      await live(page);
      const at = order().indexOf(far);
      assert.ok(at > LIST_FIRST, `${far} is among the first rows`);
      assert.deepEqual(await visibleRows(page), order().slice(0, at + 1));
      const top = await page.locator(`tr#${far}`).evaluate((tr) => tr.getBoundingClientRect().top);
      assert.ok(top >= 0 && top < 740, `the named row is at ${top}px`);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, `/ceni/#${far}`);

    // A division draws whole however long it is.
    const [longest] = [...new Set(ROWS.map((r) => r.division))].sort(
      (a, b) => inDivision(b).length - inDivision(a).length
    );
    assert.ok(inDivision(longest).length > LIST_FIRST, "no division outruns the first rows");
    await withApp(async (page, errors) => {
      await live(page);
      assert.deepEqual(await visibleRows(page), inDivision(longest));
      assert.equal(await page.locator("main.prices .whole button").count(), 0);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, `/ceni/?g=${longest.toLowerCase()}`);
  }
);

test(
  "the order and the window are the reader's, and the control says which",
  { skip: noData },
  async () => {
    await withApp(async (page, errors) => {
      const first = async () => (await visibleRows(page))[0];
      const lead = (sort, kind) => sortedRows(ROWS, sort, kind)[0].code.toLowerCase();
      // Twelve months first: December against November is mostly the season.
      const windows = page.locator("main.prices .seg button");
      assert.equal(await windows.first().innerText(), "12 месеца");
      assert.equal(await windows.first().getAttribute("aria-pressed"), "true");
      assert.equal(await first(), lead("rise", "y1"));

      await windows.nth(1).click();
      assert.equal(await windows.nth(1).getAttribute("aria-pressed"), "true");
      assert.equal(await first(), lead("rise", KINDS[1]));

      await page.selectOption("main.prices select", "fall");
      assert.equal(await first(), lead("fall", KINDS[1]));
      await page.selectOption("main.prices select", "tree");
      assert.equal(await first(), ROWS[0].code.toLowerCase());
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/ceni/?g=all");
  }
);

// The ids of the rows drawn with a background. Only the row a link named
// should be; where a row sits on screen does not say it is the one meant, in
// a list whose lines all look alike.
const tinted = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("main.prices table.plist tbody:not(.ref) tr")]
      .filter((tr) => getComputedStyle(tr).backgroundColor !== "rgba(0, 0, 0, 0)")
      .map((tr) => tr.id)
  );

test("a row that arrives late moves no column of the long table", { skip }, async () => {
  // On a slow line the rows come in parts and each part is drawn. With the rest
  // of them taken away the columns have to stand where they stand with all.
  for (const path of ["/ceni/", "/en/ceni/"]) {
    await withApp(
      async (page) => {
        for (const width of [768, 1024, 1280]) {
          await page.setViewportSize({ width, height: 800 });
          const [all, few] = await page.evaluate(() => {
            const heads = () =>
              [...document.querySelectorAll("#list thead th")].map((th) =>
                Math.round(th.getBoundingClientRect().left)
              );
            const table = document.getElementById("list");
            const whole = table.innerHTML;
            const at = heads();
            [...table.tBodies].slice(1).forEach((body) => body.remove());
            const before = heads();
            table.innerHTML = whole;
            return [at, before];
          });
          assert.deepEqual(few, all, `${path} at ${width}`);
        }
      },
      path,
      { javaScriptEnabled: false }
    );
  }
});

test("until its script is in, the page has no button that looks ready", { skip }, async () => {
  // A press on one is lost, and with no script at all they never come alive.
  for (const [path, why] of [
    ["/ceni/", /трябва JavaScript/],
    ["/en/ceni/", /need JavaScript/],
  ]) {
    await withApp(
      async (page) => {
        assert.ok((await page.locator("main.prices button").count()) > 0, `${path} serves none`);
        assert.equal(await page.locator("main.prices button:enabled").count(), 0, path);
        assert.match(await page.locator("main.prices .bar").innerText(), why, path);
        assert.equal(await page.locator("[data-unloaded]:visible").count(), 0, path);
      },
      path,
      { javaScriptEnabled: false }
    );
  }
});

// The served page is in the ranked order and the live one may not be, so the
// browser's own jump to the fragment is lost at the swap; each case loses it
// on purpose, and what is asserted is that the bootstrap puts the reader back.
const loseItAtTheSwap = (page) =>
  page.addInitScript(() => {
    const swap = Element.prototype.replaceChildren;
    Element.prototype.replaceChildren = function (...nodes) {
      const done = swap.apply(this, nodes);
      if (this.id === "app") scrollTo(0, 0);
      return done;
    };
  });

for (const [id, order, why] of [
  [ITEM, "rise", "an item opens the ranking"],
  ["cp07", "tree", "a group opens Eurostat's order, where what is in it follows it"],
  [
    ROWS.find((r) => r.ids.length > 1 && r.section !== "groups")?.ids[0],
    "rise",
    "a folded code lands on the row that carries it",
  ],
]) {
  test(`/ceni/#${id} lands on its row: ${why}`, { skip: noData }, async () => {
    await withApp(
      async (page, errors) => {
        await live(page);
        assert.equal(await page.locator("main.prices select").inputValue(), order);
        const top = await page.evaluate((target) => {
          const el = document.getElementById(target);
          return el ? Math.round(el.closest("tr").getBoundingClientRect().top) : null;
        }, id);
        assert.ok(top !== null && top >= 0 && top < 200, `#${id} is ${top}px from the top`);
        const row = await page.evaluate(
          (target) => document.getElementById(target).closest("tr").id,
          id
        );
        assert.deepEqual(await tinted(page), [row], `#${id} is not the one row tinted`);
        if (order === "tree") {
          const after = await page.evaluate(
            (target) => document.getElementById(target).nextElementSibling?.id ?? "",
            id
          );
          assert.ok(after.startsWith(id), `#${id} is followed by #${after}, not by what is in it`);
        }
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      `/ceni/#${id}`,
      {},
      loseItAtTheSwap
    );
  });
}

test("on a phone the row a link names lands below the masthead", { skip: noData }, async () => {
  // A row under whatever stays stuck at the top is one the reader was sent to
  // and cannot see, and `--masthead-h` is that height (`SiteHeader.svelte`).
  await withApp(
    async (page, errors) => {
      await live(page);
      const { row, header } = await page.evaluate(
        (id) => ({
          row: document.getElementById(id).getBoundingClientRect().top,
          header: parseFloat(
            getComputedStyle(document.documentElement).getPropertyValue("--masthead-h")
          ),
        }),
        ITEM
      );
      assert.ok(
        row >= header && row < header + 120,
        `#${ITEM} at ${row}px, masthead to ${header}px`
      );
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    `/ceni/#${ITEM}`,
    { viewport: { width: 360, height: 740 } },
    loseItAtTheSwap
  );
});

test("the language switch keeps the row a link named", { skip: noData }, async () => {
  // A row lands under the masthead, below the line the switch reads the
  // reader's place from, so the place it found was the row above. A wide
  // screen's: a phone's switch is at the top of the page, so no row a link
  // named is on screen when it is pressed.
  await withApp(
    async (page, errors) => {
      await live(page);
      await page
        .locator('header.site .controls a.pill[hreflang="en"]')
        .locator("visible=true")
        .click();
      await page.waitForURL((url) => url.pathname === "/en/ceni/");
      await live(page);
      assert.equal(await page.evaluate(() => location.hash), `#${ITEM}`);
      assert.deepEqual(await tinted(page), [ITEM], "the row is not the one tinted");
      const top = await page.evaluate(
        (id) => document.getElementById(id).getBoundingClientRect().top,
        ITEM
      );
      assert.ok(top >= 0 && top < 300, `#${ITEM} is ${top}px down`);
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    `/ceni/#${ITEM}`,
    { viewport: { width: 1280, height: 800 } }
  );
});

test("the search clears with a named button and gives the box back", { skip: noData }, async () => {
  // The browser's own «×» is a few pixels wide and has no name.
  await withApp(
    async (page, errors) => {
      const all = await visibleRows(page);
      const clear = page.locator(".finder button.clear");
      assert.equal(await clear.count(), 0, "an empty box offers to clear itself");
      await page.fill("#prc-q", "хляб");
      assert.equal(await clear.getAttribute("aria-label"), "Изчисти търсенето");
      const box = await clear.boundingBox();
      assert.ok(
        box.width >= 44 && box.height >= 44,
        `the clear button is ${box.width}x${box.height}`
      );
      await clear.click();
      assert.equal(await page.inputValue("#prc-q"), "");
      assert.equal(await page.evaluate(() => document.activeElement?.id), "prc-q");
      assert.deepEqual(await visibleRows(page), all);
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/ceni/?g=all",
    { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true }
  );
});

test(
  "each row's source link and each entry of the menu takes a thumb",
  { skip: noData },
  async () => {
    // The layout suite's walk measures the controls every page has; a link in a
    // table and a chip in the menu are this page's own.
    await withApp(
      async (page, errors) => {
        await searchPrices(page, "мляко");
        const short = await page.evaluate(() => {
          const found = [];
          const links = document.querySelectorAll(
            "main.prices td.lnk a, main.prices .groups :is(a, button)"
          );
          for (const el of links) {
            if (!el.getClientRects().length) continue;
            el.scrollIntoView({ block: "center" });
            const r = el.getBoundingClientRect();
            const after = getComputedStyle(el, "::after");
            const tall = after.position === "absolute" ? parseFloat(after.height) : r.height;
            const wide = after.position === "absolute" ? parseFloat(after.width) : r.width;
            const name = `${el.closest("tr")?.id ?? el.textContent.trim()}`;
            if (wide < 43.5 || tall < 43.5) found.push(`${name} is ${wide}x${tall}`);
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            for (const [dx, dy] of [
              [0, -21],
              [0, 21],
              [-21, 0],
              [21, 0],
            ]) {
              const hit = document.elementFromPoint(cx + dx, cy + dy);
              if (hit !== el && !el.contains(hit)) {
                found.push(`${name} loses the tap ${dx || dy}px off its centre`);
                break;
              }
            }
          }
          return { found, seen: links.length };
        });
        assert.ok(short.seen > 18, `only ${short.seen} links measured`);
        assert.deepEqual(short.found, [], short.found.join(" | "));
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/ceni/",
      { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true }
    );
  }
);

test(
  "on paper the list is the one on screen, each row with its address",
  { skip: noData },
  async () => {
    // 302 rows and their addresses are thirty sheets, so the sheet is what the
    // reader left on screen: the rows the search kept, in the window chosen.
    // The address goes under its row, out of the link column a thumb wide.
    await withApp(
      async (page, errors) => {
        await searchPrices(page, "хляб");
        // A story the reader opened is part of what they left on screen.
        await page
          .locator("table.plist tbody:not(.ref) tr:not([hidden]) button.opens")
          .first()
          .click();
        await page.emulateMedia({ media: "print" });
        await page.waitForTimeout(250);
        const sheet = await page.evaluate(() => {
          const right = document.body.getBoundingClientRect().right;
          return {
            rows: [...document.querySelectorAll("table.plist tbody:not(.ref) tr[id]:not(.story)")]
              .filter((tr) => tr.checkVisibility())
              .map((tr) => tr.id),
            searched: document.querySelector("#prc-q").checkVisibility(),
            story: (() => {
              const tr = document.querySelector("table.plist tr.story");
              const box = tr?.checkVisibility() && tr.getBoundingClientRect();
              return Boolean(box && box.height > 40 && box.right <= right + 2);
            })(),
            addresses: [...document.querySelectorAll("table.plist td.lnk a")]
              .filter((a) => a.checkVisibility())
              .map((a) => {
                const row = a.closest("tr").querySelector("th").getBoundingClientRect();
                const cell = a.closest("td").getBoundingClientRect();
                const after = getComputedStyle(a, "::after");
                return {
                  id: a.closest("tr").id,
                  full: after.content.includes(a.getAttribute("href")),
                  under: cell.top >= row.bottom - 1 && cell.left <= row.left + 1,
                  inside: cell.right <= right + 2,
                  // Painted out of the flow, the address takes no room and
                  // prints over the rows under it.
                  held: a.getBoundingClientRect().height >= 8,
                };
              }),
          };
        });
        assert.deepEqual(new Set(sheet.rows), expected("хляб"), "the sheet is not the search");
        assert.equal(sheet.searched, true, "the sheet does not say what it was searched for");
        assert.equal(sheet.story, true, "the open story is not on the sheet, whole");
        for (const a of sheet.addresses) {
          assert.ok(a.full, `#${a.id} prints no address`);
          assert.ok(
            a.under && a.inside && a.held,
            `#${a.id}'s address is not on a line of its own under its row`
          );
        }
        assert.ok(sheet.addresses.length > sheet.rows.length, "the total row prints no address");
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/ceni/",
      { viewport: { width: 794, height: 1123 } }
    );
  }
);

test(
  "the biggest rise and fall are named over the everyday rows, and lead to theirs",
  { skip: noData },
  async () => {
    // They answer the page's title, and the everyday list stands in shelf order,
    // so neither is near its top. Past those rows the two are in a list that is
    // not drawn yet: the link has to open it, and the tint to follow the reader.
    // A window between two months of the year names neither: its two ends are
    // plane tickets and whatever else is dear at Christmas.
    for (const w of KINDS) {
      const { riser, faller } = w === "y1" ? headlineMovers(ROWS, w) : {};
      await withApp(
        async (page, errors) => {
          await live(page);
          await page.locator("main.prices .seg button").nth(KINDS.indexOf(w)).click();
          const line = page.locator("main.prices .extremes");
          if (!riser && !faller) {
            const season = crossesSeasons(WINDOWS[w]) ? [COPY.prcSeason.bg] : [];
            assert.deepEqual(await line.allInnerTexts(), season, w);
            assert.equal(await page.locator("main.prices .note.floor").count(), 0, w);
            return;
          }
          const said = await line.innerText();
          const ends = await line.evaluate((el) => el.getBoundingClientRect().bottom);
          const table = await page
            .locator("#list")
            .evaluate((el) => el.getBoundingClientRect().top);
          assert.ok(ends <= table, `${w}: it ends at ${ends}px and the list starts at ${table}px`);
          const floor = await page.locator("main.prices .note.floor").innerText();
          assert.match(floor, /поне 10 цента от всеки 100/, `${w}: ${floor}`);
          for (const row of [riser, faller].filter(Boolean)) {
            assert.ok(said.includes(row.name.bg), `${w}: ${said}`);
            assert.ok(said.includes(percentSigned(row.change[w], 1, "bg")), `${w}: ${said}`);
          }
          const link = line.locator("a").last();
          const id = (await link.getAttribute("href")).slice(1);
          await link.click();
          await page.waitForTimeout(150);
          const top = await page.evaluate(
            (target) => document.getElementById(target)?.getBoundingClientRect().top ?? null,
            id
          );
          assert.ok(top !== null && top >= 0 && top < 400, `the row #${id} is at ${top}px`);
          assert.deepEqual(await tinted(page), [id], "the row named is not the one tinted");
          const now = new URL(page.url());
          assert.equal(now.hash, `#${id}`);
          if (!DAILY.includes(id)) assert.equal(now.search, "?g=all");
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        "/ceni/",
        { viewport: { width: 360, height: 740 } }
      );
    }
  }
);

test(
  "a row named in the address of an open page shows, past a search or a division that hid it",
  { skip: noData },
  async () => {
    // A pasted link changes the fragment without a load, so nothing rebuilds the
    // list around the row it names.
    for (const route of ["/ceni/", "/ceni/#cp04510", "/ceni/?g=cp07", "/ceni/?g=cp12"]) {
      await withApp(
        async (page, errors) => {
          await live(page);
          // A short list has no search to be hidden by, and is one itself.
          if (await page.locator("#prc-q").isVisible()) await page.fill("#prc-q", "zzzz");
          await page.evaluate((id) => (location.hash = `#${id}`), FAR);
          await page.waitForTimeout(250);
          const top = await page.evaluate(
            (id) => document.getElementById(id)?.getBoundingClientRect().top ?? null,
            FAR
          );
          assert.ok(top !== null && top >= 0 && top < 400, `${route}: the row is at ${top}px`);
          assert.deepEqual(await tinted(page), [FAR], "the row is not the one tinted");
          assert.equal(await page.inputValue("#prc-q"), "", "the search that hid the row stayed");
          assert.equal(
            await page.locator('main.prices .groups a[aria-current="page"]').innerText(),
            "Всички",
            "the menu's entry that hid the row stayed"
          );
          assert.equal(new URL(page.url()).hash, `#${FAR}`);
          assert.doesNotMatch(new URL(page.url()).search, /cp/, "the address names the division");
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        route,
        { viewport: { width: 360, height: 740 } }
      );
    }
  }
);

test("an open group in the calculator leads to its items on /ceni/", { skip: noData }, async () => {
  // The calculator stops at the thirteen divisions and their groups; the level
  // under them is this page, narrowed to the division in Eurostat's order.
  await withApp(async (page, errors) => {
    await page.locator(`#cat-${WIDE} button.disc`).click();
    const link = page.locator(`#cat-${WIDE} .toitems a[href^="/ceni/"]`);
    assert.equal(await link.getAttribute("href"), `/ceni/?g=${WIDE.toLowerCase()}`);
    // Both languages ship; the toggle has to leave only the reader's.
    assert.equal(await page.locator(`#cat-${WIDE} .toitems a:visible`).count(), 1);
    await link.click();
    await page.waitForURL(`**/ceni/?g=${WIDE.toLowerCase()}`);
    await live(page);
    assert.equal(await page.locator("main.prices select").inputValue(), "tree");
    assert.deepEqual(await visibleRows(page), inDivision(WIDE));
    assert.equal(
      await page.locator('main.prices .groups a[aria-current="page"]').innerText(),
      WIDE_NAME
    );
    assert.deepEqual(errors, [], errors.join(" | "));
  }, "/");
});

test(
  "the calculator's heaviest group leads to its items, in the reader's language",
  {
    skip: noData,
  },
  async () => {
    // Under the ranked list's «как е сметнато», for the row that adds most to
    // the reader's number.
    for (const [path, prefix] of [
      ["/", ""],
      ["/en/", "/en"],
    ]) {
      await withApp(async (page, errors) => {
        const extract = await page.locator(".rank .rankrow .vlink").first().getAttribute("href");
        const code = new URL(extract).searchParams.get("coicop18");
        await page.locator(".rank .rank-why").click();
        const link = page.locator(".rank .toitems a:visible");
        assert.equal(await link.count(), 1, `${path}: not one link to the heaviest group`);
        assert.equal(await link.getAttribute("href"), `${prefix}/ceni/?g=${code.toLowerCase()}`);
        assert.deepEqual(errors, [], errors.join(" | "));
      }, path);
    }
  }
);

test(
  "the menu narrows the list to one division, and the address keeps it",
  { skip: noData },
  async () => {
    // Bread or fuel by tapping alone. Each division is a link, so the narrowed
    // list is an address a reader can send; the tap keeps them on the page.
    await withApp(
      async (page, errors) => {
        await live(page);
        const menu = page.locator("main.prices .groups");
        assert.equal(await menu.getAttribute("role"), "region");
        assert.equal(await menu.getAttribute("aria-label"), "Групи");
        const chips = menu.locator("a");
        const divisions = new Set(ROWS.map((r) => r.division));
        assert.equal(await chips.count(), 2 + divisions.size);
        assert.equal(await chips.first().innerText(), "За всеки ден");
        assert.equal(await chips.first().getAttribute("aria-current"), "page");
        const drawn = await chips.evaluateAll((as) =>
          as.filter((a) => !a.querySelector("path")).map((a) => a.innerText)
        );
        assert.deepEqual(drawn, [], "an entry of the menu has no drawing");

        const wide = chips.filter({ hasText: WIDE_NAME });
        await wide.click();
        assert.equal(await wide.getAttribute("aria-current"), "page");
        assert.equal(await menu.locator("a[aria-current]").count(), 1);
        assert.equal(new URL(page.url()).search, `?g=${WIDE.toLowerCase()}`);
        assert.deepEqual(await visibleRows(page), inDivision(WIDE));
        assert.equal(await page.locator("main.prices select").inputValue(), "tree");
        const count = page.locator("main.prices .count");
        assert.equal(await count.innerText(), `${inDivision(WIDE).length} реда в „${WIDE_NAME}“`);
        // The caption is what paper says the sheet was narrowed to.
        assert.match(
          await page.locator("table.plist caption").innerText(),
          new RegExp(`„${WIDE_NAME}“`)
        );

        // A word the division does not hold: the way on is every division.
        await page.fill("#prc-q", "хляб");
        assert.deepEqual(await visibleRows(page), []);
        assert.match(
          await count.innerText(),
          new RegExp(`^В „${WIDE_NAME}“ няма такава стока или услуга`)
        );
        const tall = await count
          .locator("button")
          .evaluate((b) => parseFloat(getComputedStyle(b, "::after").height));
        assert.ok(tall >= 43.5, `the way on to every division is ${tall}px tall to a thumb`);

        // On paper the menu is gone and the caption says what the sheet holds.
        await page.emulateMedia({ media: "print" });
        assert.equal(await menu.evaluate((el) => el.checkVisibility()), false, "the menu prints");
        assert.match(
          await page.locator("table.plist caption").innerText(),
          new RegExp(`„${WIDE_NAME}“`)
        );
        await page.emulateMedia({ media: "screen" });

        await count.locator("button").click();
        assert.equal(await chips.nth(1).getAttribute("aria-current"), "page");
        assert.deepEqual(new Set(await visibleRows(page)), expected("хляб"));
        assert.equal(new URL(page.url()).search, "?g=all");
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/ceni/",
      { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true }
    );
  }
);

test(
  "an address naming a division opens it, and the language switch keeps it",
  { skip: noData },
  async () => {
    await withApp(
      async (page, errors) => {
        await live(page);
        assert.deepEqual(await visibleRows(page), inDivision("CP12"));
        const chosen = page.locator('main.prices .groups a[aria-current="page"]');
        assert.equal(await chosen.innerText(), "Застраховки и банки");
        // Far along the row, so the page brings it on screen.
        const box = await chosen.boundingBox();
        assert.ok(box.x >= 0 && box.x + box.width <= 360, `the chosen chip is at ${box.x}px`);
        // On the link itself, so a new tab or a middle click lands there too,
        // and it follows the division the reader picks in place.
        const toEn = page.locator('header.site .controls a.pill[hreflang="en"]');
        assert.equal(await toEn.getAttribute("href"), "/en/ceni/?g=cp12");
        await page.locator("main.prices .groups a", { hasText: "Транспорт и гориво" }).click();
        assert.equal(await toEn.getAttribute("href"), "/en/ceni/?g=cp07");
        await page.locator("main.prices .groups a").nth(1).click();
        assert.equal(await toEn.getAttribute("href"), "/en/ceni/?g=all");
        await page.locator("main.prices .groups a").first().click();
        assert.equal(await toEn.getAttribute("href"), "/en/ceni/");
        await page.locator("main.prices .groups a", { hasText: "Застраховки и банки" }).click();
        await toEn.locator("visible=true").click();
        await page.waitForURL((url) => url.pathname === "/en/ceni/");
        await live(page);
        assert.equal(new URL(page.url()).search, "?g=cp12");
        assert.equal(
          await page.locator('main.prices .groups a[aria-current="page"]').innerText(),
          "Insurance & banking"
        );
        assert.deepEqual(await visibleRows(page), inDivision("CP12"));
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/ceni/?g=cp12",
      { viewport: { width: 360, height: 740 } }
    );
  }
);

test(
  "a phone's first screen holds the answer, the menu and the first rows",
  { skip: noData },
  async () => {
    // Browsing by tap only works if what it browses is in sight: the menu over a
    // list that starts below the fold is a menu over nothing. The fold is the
    // top of the tab bar, which covers the foot of a phone's screen.
    for (const route of ["/ceni/", "/en/ceni/"]) {
      await withApp(
        async (page, errors) => {
          await live(page);
          const at = await page.evaluate(() => {
            const bottom = (el) => el && Math.round(el.getBoundingClientRect().bottom);
            const first = [...document.querySelectorAll("table.plist tbody:not(.ref) tr[id]")].find(
              (tr) => tr.getClientRects().length
            );
            const chips = [...document.querySelectorAll("main.prices .groups a")].map((a) =>
              Math.round(a.getBoundingClientRect().top)
            );
            return {
              fold: Math.round(
                document.querySelector("header.site nav.routes").getBoundingClientRect().top
              ),
              lede: bottom(document.querySelector("main.prices .lede")),
              menu: bottom(document.querySelector("main.prices .groups")),
              rows: [bottom(document.querySelector("table.plist tbody.ref tr")), bottom(first)],
              oneRow: new Set(chips).size === 1,
            };
          });
          assert.ok(at.oneRow, `${route}: the menu wraps on a phone`);
          for (const [what, y] of [
            ["the answer", at.lede],
            ["the menu", at.menu],
            ["the all-items row", at.rows[0]],
            ["the first item", at.rows[1]],
          ]) {
            assert.ok(
              y <= at.fold,
              `${route}: ${what} ends at ${y}px, under the fold at ${at.fold}px`
            );
          }
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        route,
        { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true }
      );
    }
  }
);

test(
  "on a desk the menu stands beside the list, and stays while the list goes by",
  { skip: noData },
  async () => {
    await withApp(
      async (page, errors) => {
        await live(page);
        const box = (q) =>
          page.locator(q).evaluate((el) => {
            const { left, right, top, bottom } = el.getBoundingClientRect();
            return { left, right, top, bottom };
          });
        const menu = "main.prices .groups";
        assert.ok(
          (await box(menu)).right < (await box("table.plist")).left,
          "the menu is not beside the list"
        );
        const first = (await box(`tr#${DAILY[0]}`)).bottom;
        assert.ok(first <= 900, `the first item ends at ${first}px`);

        const midway = DAILY[Math.floor(DAILY.length / 3)];
        await page.locator(`tr#${midway}`).evaluate((tr) => tr.scrollIntoView());
        await page.waitForTimeout(100);
        assert.ok((await box("table.plist")).top < 0, "the list did not scroll");
        const { top, bottom } = await box(menu);
        const header = await page.evaluate(() =>
          parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--masthead-h"))
        );
        assert.ok(top >= header && bottom <= 900, `the menu is at ${top}–${bottom}px`);

        // From the middle of one list, an entry opens the next at its head.
        await page.locator(`${menu} a`, { hasText: "Транспорт и гориво" }).click();
        await page.waitForTimeout(150);
        assert.deepEqual(await visibleRows(page), inDivision("CP07"));
        const next = (await box("table.plist")).top;
        assert.ok(next >= 0 && next < 900, `the next list opens at ${next}px`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/ceni/",
      { viewport: { width: 1440, height: 900 } }
    );
  }
);

test(
  "on a desk a rise is drawn right of one line and a fall left of it",
  { skip: noData },
  async () => {
    // Drawn behind its figure, a bar's edge cut through the digits, and a fall
    // grew the same way as a rise.
    //
    // A year in which one item rose 12%, another fell 6% and the rest stood
    // still: months come in which nothing on the list has fallen.
    const [up, down] = ROWS.filter((r) => r.section === "movers");
    const rate = (code) => (up.codes.includes(code) ? 12 : down.codes.includes(code) ? -6 : 0);
    const items = ITEMS.items.map((i) => ({ ...i, annual_rate_pct: rate(i.cp_code) }));
    await withApp(
      async (page, errors) => {
        await live(page);
        await page.locator("main.prices .whole button").click();
        const ids = [up, down].map((r) => r.code.toLowerCase());
        const drawn = await page.evaluate((rows) => {
          const of = (code) => {
            const cell = document.querySelector(`tr#${code} td[style]`);
            const text = document.createRange();
            text.selectNodeContents(cell);
            const px = (pseudo, what) => parseFloat(getComputedStyle(cell, pseudo)[what]);
            return {
              axis: px("::after", "left"),
              from: px("::before", "left"),
              to: px("::before", "left") + px("::before", "width"),
              digits: text.getBoundingClientRect().left - cell.getBoundingClientRect().left,
            };
          };
          return { rise: of(rows[0]), fall: of(rows[1]) };
        }, ids);
        const { rise, fall } = drawn;
        const said = JSON.stringify(drawn);
        assert.ok(Math.abs(rise.axis - fall.axis) <= 1, `two lines down one list: ${said}`);
        assert.ok(rise.from >= rise.axis - 1 && rise.to > rise.from + 20, said);
        assert.ok(fall.to <= fall.axis + 1 && fall.to > fall.from + 5, said);
        const [long, short] = [rise.to - rise.from, fall.to - fall.from];
        assert.ok(Math.abs(long - 2 * short) <= 2, `12% is not twice 6%: ${said}`);
        assert.ok(rise.to < rise.digits, `the bar runs into its figure: ${said}`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/ceni/?g=all",
      { viewport: { width: 1440, height: 900 } },
      (page) =>
        page.route("**/data/published/hicp_items.json", (r) =>
          r.fulfill({ json: { ...ITEMS, items } })
        )
    );
  }
);

test(
  "a row's name opens what its change means in money, one row at a time",
  { skip: noData },
  async () => {
    // The figure a reader reads is a percentage; what they live with is euros.
    // The sentences and the bars are the view's (`view/prices.js#priceStory`).
    const late = ROWS.find((r) => priceStory(r, WINDOWS).late);
    await withApp(async (page, errors) => {
      await live(page);
      await page.locator("main.prices .whole button").click();
      const item = ROWS.find((r) => r.code.toLowerCase() === ITEM);
      const row = page.locator(`tr#${ITEM}`);
      const button = row.locator("button.opens");
      assert.equal(await button.getAttribute("aria-expanded"), "false");
      await button.click();
      assert.equal(await button.getAttribute("aria-expanded"), "true");
      const id = await button.getAttribute("aria-controls");
      assert.equal(await row.evaluate((tr) => tr.nextElementSibling?.id), id);

      const story = page.locator(`#${id}`);
      const want = priceStory(item, WINDOWS);
      const said = await story.innerText();
      for (const m of want.money) {
        assert.ok(
          said.includes(euro(m.value, "bg", 2)),
          `the ${m.window} sentence misses its figure`
        );
      }
      const chart = story.locator('[role="img"]');
      const name = await chart.getAttribute("aria-label");
      for (const h of want.history) {
        assert.ok(name.includes(euro(h.value, "bg")), `the chart's name misses ${h.at}`);
      }
      assert.equal(await chart.locator(".bar").count(), want.history.length);
      const check = story.locator("a[href]");
      assert.match(await check.innerText(), /Евростат$/);
      assert.equal(await check.getAttribute("href"), item.url.index);

      // One open at a time, and the keyboard opens and closes it.
      const other = page.locator(`tr#${DAILY[0]} button.opens`);
      await other.focus();
      await page.keyboard.press("Enter");
      assert.equal(await page.locator("tr.story").count(), 1);
      assert.equal(await button.getAttribute("aria-expanded"), "false");
      await page.keyboard.press("Space");
      assert.equal(await page.locator("tr.story").count(), 0);

      // A series younger than the window says so rather than draw from a hole.
      if (late) {
        await page.locator(`tr#${late.code.toLowerCase()} button.opens`).click();
        const short = page.locator("tr.story");
        assert.equal(await short.locator('[role="img"]').count(), 0);
        assert.match(await short.innerText(), /Евростат публикува този ред от/);
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/ceni/?g=all");
  }
);

test(
  "the list leaves as a file the way the reader has it, saying whose it is and what is ours",
  { skip: noData },
  async () => {
    // Division, search and order are the reader's, so the file is the rows on
    // screen in their order, all items first. Its head is all the provenance
    // it keeps once it leaves the page (`lib/reuse.js`).
    const take = async (page) => {
      await page.evaluate(() => {
        const click = HTMLAnchorElement.prototype.click;
        window.files = [];
        HTMLAnchorElement.prototype.click = function () {
          if (this.download) window.files.push({ name: this.download, href: this.href });
          return click.call(this);
        };
      });
      await page.locator("main.prices .take button").click();
      const file = await page.evaluate(async () => {
        const a = window.files.pop();
        return a && { name: a.name, text: await (await fetch(a.href)).text() };
      });
      assert.ok(file, "pressing it handed the browser no file");
      const lines = file.text.split("\r\n");
      const gap = lines.indexOf("");
      const lang = new URL(page.url()).pathname.startsWith("/en/") ? "en" : "bg";
      const read = (line) => fields(line, lang);
      const [columns, ...rows] = lines.slice(gap + 1, -1).map(read);
      for (const row of rows) assert.equal(row.length, columns.length, row.join(","));
      return {
        name: file.name,
        head: Object.fromEntries(lines.slice(0, gap).map(read)),
        codes: rows.map((r) => r[0].toLowerCase()),
      };
    };

    await withApp(async (page, errors) => {
      await live(page);
      await page.locator("main.prices .groups a", { hasText: "Транспорт и гориво" }).click();
      await page.locator("main.prices select").selectOption("rise");
      await page.locator("main.prices .seg button", { hasText: "12 месеца" }).click();
      const file = await take(page);
      assert.equal(file.name, "vyarno-prices-cp07.csv");
      assert.deepEqual(file.codes, ["total", ...(await visibleRows(page))]);
      assert.equal(file.head["Публикува"], REUSE.eurostat.name.bg);
      assert.equal(file.head["Таблица"], ITEMS.dataset.replaceAll("+", " "));
      assert.equal(file.head["Изтеглено на"], ITEMS.as_of);
      assert.equal(file.head["Източник"], ITEMS.source_url);
      assert.equal(file.head["Условия"], REUSE.eurostat.terms);
      // Its official name, and not the menu's: a citation is looked up.
      const cp07 = ROWS.find((r) => r.code === "CP07").official.bg;
      assert.notEqual(cp07, PRICE_NAMES.CP07.bg);
      assert.ok(file.head["Цитиране"].startsWith(`Промяна на цените в България, „${cp07}“`));
      assert.ok(file.head["Цитиране"].endsWith("https://vyarno.bg/ceni/?g=cp07#list"));
      assert.equal(await page.locator("#list").evaluate((el) => el.tagName), "TABLE");
      // The two changes worked out from the index are named; Eurostat's rate is not.
      const changed = file.head["Променено"];
      const since = WINDOWS.euro
        ? COPY.prcWinEuro.bg
        : t(COPY.prcWinLong, "bg", { y: WINDOWS.long.year });
      const column = `„${t(COPY.prcCsvChange, "bg", { w: since })}“`;
      assert.ok(changed.includes(column), changed);
      assert.ok(!changed.includes("12 месеца"), changed);
      const cited = file.head["Цитиране"].split(column)[1];
      assert.match(cited ?? "", /изчислен. от Вярно/, file.head["Цитиране"]);
      // And the rows whose name is our translation, by code: no row opens in a file.
      const ours = [SPLITS.total, ...ROWS.filter((r) => r.division === "CP07")].filter(
        (r) => r.ours
      );
      assert.ok(
        changed.endsWith(`наш превод: ${ours.map((r) => eurostatCode(r.code)).join(", ")}.`),
        changed
      );
      assert.equal(file.head["Отговорност"], REUSE.eurostat.disclaimer.bg);

      // A search narrows the file as it narrows the screen.
      await page.fill("#prc-q", "нафта");
      assert.deepEqual((await take(page)).codes, ["total", ...(await visibleRows(page))]);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/ceni/");

    await withApp(async (page, errors) => {
      await live(page);
      const daily = await take(page);
      assert.equal(daily.name, "vyarno-prices-everyday.csv");
      assert.deepEqual(daily.codes, ["total", ...DAILY]);
      assert.ok(daily.head["Цитиране"].endsWith("https://vyarno.bg/ceni/#list"));
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/ceni/");

    await withApp(async (page, errors) => {
      await live(page);
      const file = await take(page);
      assert.equal(file.name, "vyarno-prices.csv");
      assert.equal(file.codes.length, 1 + ROWS.length);
      assert.equal(file.head.Publisher, "Eurostat");
      assert.ok(file.head.Attribution.endsWith("https://vyarno.bg/en/ceni/?g=all#list"));
      assert.equal(file.head.Disclaimer, REUSE.eurostat.disclaimer.en);
      assert.doesNotMatch(Object.values(file.head).join(" "), /translation/);
      assert.deepEqual(errors, [], errors.join(" | "));
    }, "/en/ceni/?g=all");
  }
);

test.after(shutdown);
