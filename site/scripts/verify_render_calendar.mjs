#!/usr/bin/env node
/**
 * `/kalendar/` in a browser.
 *
 * What only a built page can show: that the figure a row leads with is on
 * the page the row links to, which is the promise its link makes; that the
 * late mark comes from the reader's clock and never from the build's; that a
 * first screen says when the newest figure is for and whose it is; that a
 * phone at 200% text reads the lists without scrolling sideways; that the
 * feed the build wrote is Atom by a browser's own XML parser; and that the
 * lines elsewhere that date the figures link here.
 *
 * The rows are `release-rows.mjs`'s, read off the same committed data the
 * build read, so a figure chosen through the wrong `view/` function is a
 * string this suite cannot find on the page it opens.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { shutdown, skip, withApp } from "./render-harness.mjs";
import { DIST, servedText } from "./render-dist.mjs";
import { buildReleaseRows } from "./release-rows.mjs";
import {
  FEED,
  beside,
  board,
  comingUp,
  dayWords,
  releaseIsLate,
} from "../src/lib/view/calendar.js";
import { atomFeed } from "../src/lib/view/feed.js";
import { langHref } from "../src/lib/stores.js";

test.after(shutdown);

const ROWS = await buildReleaseRows();
const AHEAD = comingUp(ROWS);

/** Spaces as a reader sees them: `format.js` groups digits with a no-break one. */
const plain = (text) => text.replace(/[\u00a0\u202f]/g, " ");

/** Served markup as its words, comments taken out until none is left (verify_render_europe.mjs). */
const words = (html) => {
  let text = html;
  for (let before = ""; before !== text;) {
    before = text;
    text = text.replace(/<!--[\s\S]*?-->/g, "");
  }
  return text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
};

test("every figure is on the page its link opens, in both languages", { skip }, async () => {
  const byPage = new Map();
  // The feed quotes a row's figure and the board its cards'.
  const cards = board(ROWS).map(({ id, href, value }) => ({ key: id, href, figure: { value } }));
  for (const row of [...ROWS.filter((r) => r.figure), ...cards]) {
    for (const lang of ["bg", "en"]) {
      const path = langHref(row.href.split("#")[0], lang);
      byPage.set(path, [...(byPage.get(path) ?? []), [row, lang]]);
    }
  }
  for (const [path, rows] of byPage) {
    await withApp(async (page, errors) => {
      const text = plain(
        await page.evaluate(() => {
          for (const fold of document.querySelectorAll("details")) fold.open = true;
          return document.body.innerText;
        })
      );
      for (const [row, lang] of rows) {
        const value = plain(row.figure.value[lang]);
        assert.ok(
          text.includes(value),
          `/kalendar/ leads ${row.key} with «${value}» and ${path} does not show it. ` +
            "The row's link promises the same figure on the page it opens; choose it " +
            "through that page's own view/ function (view/releases.js#LEADS)."
        );
        // By the name that page gives it, or the reader looks for another row.
        // A heading or a row's label opens on a capital and a feed's title not.
        const of = row.figure.of?.[lang];
        const named = !of || text.toLowerCase().includes(plain(of).toLowerCase());
        assert.ok(named, `${path} does not name «${of}»`);
        // And in the part of the page the link names, where a sentence can say
        // the sign as «по-малко».
        const [, id] = row.href.split("#");
        if (!id) continue;
        const at = plain(await page.locator(`[id="${id}"]`).innerText());
        const digits = value.replace(/^[−-]/, "");
        assert.ok(at.includes(digits), `${row.key}: «${digits}» is not under #${id}`);
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    }, path);
  }
});

test("the served page dates every row and leaves the clock to the reader", { skip }, async () => {
  for (const lang of ["bg", "en"]) {
    const html = plain(
      await servedText(...(lang === "bg" ? [] : ["en"]), "kalendar", "index.html")
    );
    const lines = [...html.matchAll(/<a class="lead[^>]*>([\s\S]*?)<\/a>/g)].map(([, a]) =>
      words(a)
    );
    const cards = html.split('<li class="card').slice(1);
    for (const { since, id, value, when, draws, told, points } of board(ROWS)) {
      const card = cards.find((c) => c.includes(`data-figure="${id}"`)) ?? "";
      const lines = told ? [`>${told[lang]}<`] : [];
      // A picture's name is for whoever cannot see it; the rows of a ranking are text.
      if (points) lines.push(`aria-label="${draws[lang]}, `);
      for (const said of [`>${dayWords(since, lang)}<`, value[lang], `>${when[lang]}<`, ...lines])
        assert.ok(card.includes(plain(said)), `${lang}: the card «${id}» does not say «${said}»`);
    }
    for (const row of beside(ROWS)) {
      assert.ok(html.includes(row.name[lang]), `${lang}: ${row.key} is not on the served page`);
      if (row.since) assert.ok(html.includes(dayWords(row.since, lang, true)), row.key);
      if (!row.figure) continue;
      const value = plain(row.figure.value[lang]);
      const line = lines.find((p) => p.includes(value));
      assert.ok(line, `${lang}: ${row.key}`);
      // /evropa/'s price level is a year behind the row's month, and read
      // without its year it would pass for that month's.
      if (row.figure.period)
        assert.ok(line.includes(plain(row.figure.period[lang])), `${lang}: ${row.key} «${line}»`);
    }
    // A verdict frozen into the build goes on saying it for as long as the
    // file is served, which is the failure this page is built to avoid.
    assert.doesNotMatch(html, /class="(flag|soon)[\s"]/, `the ${lang} build froze a mark in`);
  }
});

test("the built feed parses as Atom, and is the one the page links", { skip }, async () => {
  for (const lang of ["bg", "en"]) {
    const path = langHref(FEED, lang);
    const xml = await readFile(join(DIST, ...path.split("/")), "utf8");
    assert.equal(xml, atomFeed(ROWS, lang), `dist${path} is not the feed of the rows built`);
    await withApp(
      async (page, errors) => {
        const out = await page.evaluate((text) => {
          const doc = new DOMParser().parseFromString(text, "application/xml");
          const root = doc.documentElement;
          const kids = (el, name) => [...el.children].filter((c) => c.localName === name);
          return {
            broken: doc.getElementsByTagName("parsererror").length,
            ns: root.namespaceURI,
            root: root.localName,
            feedHas: ["id", "title", "updated", "author"].filter((n) => kids(root, n).length === 1),
            entries: kids(root, "entry").map((entry) => ({
              id: kids(entry, "id")[0]?.textContent,
              has: ["id", "title", "updated", "link"].filter((n) => kids(entry, n).length === 1),
            })),
            stamps: [...doc.getElementsByTagName("updated")].map((u) => u.textContent),
            hrefs: [...doc.getElementsByTagName("link")].map((l) => l.getAttribute("href")),
            linked: [...document.querySelectorAll('a[type="application/atom+xml"]')]
              .filter((a) => a.getClientRects().length)
              .map((a) => a.getAttribute("href")),
          };
        }, xml);
        assert.equal(out.broken, 0, `dist${path} is not well-formed XML`);
        assert.equal(`${out.ns} ${out.root}`, "http://www.w3.org/2005/Atom feed", path);
        assert.deepEqual(out.feedHas, ["id", "title", "updated", "author"], path);
        assert.equal(out.entries.length, ROWS.filter((r) => r.since).length, path);
        for (const entry of out.entries) {
          assert.deepEqual(entry.has, ["id", "title", "updated", "link"], `${path}: ${entry.id}`);
        }
        assert.equal(new Set(out.entries.map((e) => e.id)).size, out.entries.length, path);
        for (const stamp of out.stamps) {
          assert.match(stamp, /^\d{4}-\d{2}-\d{2}T00:00:00Z$/, `${path}: ${stamp} is not RFC 3339`);
        }
        for (const href of out.hrefs) assert.match(href, /^https:\/\/vyarno\.bg\//, path);
        assert.deepEqual(out.linked, [path], `/kalendar/ in ${lang} links another feed`);
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      langHref("/kalendar/", lang)
    );
  }
});

test("a line that dates the figures is one tap from /kalendar/", { skip }, async () => {
  // Where a page says the day its figures were fetched, the period they are
  // for, or that one is late, the next question is when the next one comes,
  // and the link answers it there. The late bands are drawn only on a clock
  // past a figure's line, so they are read on one a decade ahead, which no
  // payload is fresh on.
  const LINES = [
    ["/", ".datapanel .note"],
    ["/market/", "table.m2 caption"],
    ["/market/varna/", "#now .more .src"],
    ["/credit/", "table.glance caption"],
    ["/evropa/", "#with > .note"],
    ["/how/", "#inflation .src:has(.when-next)"],
  ];
  const LATE = [
    ["/", ".stale-banner"],
    ["/how/", ".late"],
    ["/market/", ".late"],
    ["/credit/", ".late"],
    ["/salary/", ".late"],
    ["/ceni/", ".late"],
    ["/evropa/", ".late"],
  ];
  const decade = (page) =>
    page.clock.setFixedTime(new Date(Date.parse(`${ROWS[0].asOf}T10:00:00Z`) + 3650 * 86400000));
  for (const [lines, before] of [
    [LINES, null],
    [LATE, decade],
  ]) {
    for (const [route, where] of lines) {
      for (const lang of ["bg", "en"]) {
        const path = langHref(route, lang);
        await withApp(
          async (page, errors) => {
            const href = langHref("/kalendar/", lang);
            await page.locator(where).first().waitFor({ state: "attached" });
            await page.evaluate(() => {
              for (const fold of document.querySelectorAll("details")) fold.open = true;
            });
            const shown = await page
              .locator(where)
              .evaluateAll(
                (all, href) =>
                  all.map(
                    (line) =>
                      [...line.querySelectorAll(`a[href^="${href}"]`)].filter(
                        (a) => a.getClientRects().length
                      ).length
                  ),
                href
              );
            assert.ok(shown.length, `${path}: no «${where}» on the page`);
            assert.ok(
              shown.every((n) => n === 1),
              `${path}: «${where}» names a date and does not link ${href} once (${shown})`
            );
            assert.deepEqual(errors, [], errors.join(" | "));
          },
          path,
          {},
          before
        );
      }
    }
  }
});

/** The entries the live page marks late, by key, on a clock fixed at `day`. */
async function markedLate(day) {
  let late;
  await withApp(
    async (page, errors) => {
      late = await page
        .locator("ol.ahead > li.late")
        .evaluateAll((items) => items.map((li) => li.dataset.key));
      assert.deepEqual(errors, [], errors.join(" | "));
    },
    "/kalendar/",
    {},
    (page) => page.clock.setFixedTime(new Date(`${day}T10:00:00Z`))
  );
  return late;
}

test(
  "an entry is marked late by the reader's clock, and only past its line",
  { skip },
  async () => {
    const first = AHEAD.map((entry) => entry.lateAfter)
      .filter(Boolean)
      .sort()[0];
    assert.ok(first, "no entry on /kalendar/ has a line to be late past");
    assert.deepEqual(
      await markedLate(first),
      [],
      `an entry is marked late on ${first}, its last day`
    );
    const after = new Date(Date.parse(`${first}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
    assert.deepEqual(
      await markedLate(after),
      AHEAD.filter((entry) => releaseIsLate(entry, after)).map((entry) => entry.key),
      `on ${after} the page marks a different set of entries late than the view decides`
    );
  }
);

test("«ново» takes no room from a card, whether it is shown or not", { skip }, async () => {
  // Kept as an empty place, it stood on a line of its own at 360px between the
  // date and the title of every figure a month old.
  const heights = [];
  for (const now of [board(ROWS)[0].since, "2100-01-01"]) {
    await withApp(
      async (page, errors) => {
        const cards = await page.evaluate(() =>
          [...document.querySelectorAll(".board .card")].map((card) => ({
            tall: card.getBoundingClientRect().height,
            gap:
              card.querySelector("h2").getBoundingClientRect().top -
              card.querySelector(".came time").closest("p").getBoundingClientRect().bottom,
            news: Boolean(card.querySelector(".new")?.checkVisibility()),
          }))
        );
        assert.equal(cards[0].news, now !== "2100-01-01", `the first card on ${now}`);
        for (const { gap } of cards) assert.ok(gap < 8, `${gap}px between a date and its title`);
        heights.push(cards.map(({ tall }) => tall));
        assert.deepEqual(errors, [], errors.join(" | "));
      },
      "/kalendar/",
      { viewport: { width: 360, height: 740 } },
      (page) => page.clock.setFixedTime(new Date(`${now}T10:00:00Z`))
    );
  }
  assert.deepEqual(heights[0], heights[1], "the mark moves the cards under it");
});

test(
  "a first screen says the newest figure, when it is for and whose, and no row is left open",
  { skip },
  async () => {
    const [newest] = board(ROWS);
    // A short laptop's window under its browser's bars, a tablet, and a phone.
    for (const [width, height] of [
      [1366, 640],
      [768, 900],
      [390, 664],
    ]) {
      await withApp(
        async (page, errors) => {
          const out = await page.evaluate(() => {
            const board = document.querySelector(".board");
            const { left, right } = board.getBoundingClientRect();
            const rows = new Map();
            for (const card of board.children) {
              const box = card.getBoundingClientRect();
              const row = Math.round(box.top);
              rows.set(row, [...(rows.get(row) ?? []), box]);
            }
            const lead = [".came", ".figure"].map((of) => board.querySelector(`.lead ${of}`));
            return {
              said: lead.map((el) => el.innerText).join(" "),
              foot: Math.max(...lead.map((el) => el.getBoundingClientRect().bottom)),
              open: [...rows.values()]
                .filter((row) => row[0].left > left + 1 || row.at(-1).right < right - 1)
                .map((row) => row.length),
            };
          });
          const said = plain(out.said).replace(/\s+/g, " ");
          for (const part of [newest.value, newest.when, newest.from.who]) {
            assert.ok(said.includes(plain(part.bg)), `${width}px: «${said}» has no «${part.bg}»`);
          }
          assert.ok(out.foot <= height, `${width}px: the figure ends ${out.foot}px down`);
          assert.deepEqual(out.open, [], `${width}px: a row of cards stops short of the edge`);
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        "/kalendar/",
        { viewport: { width, height } }
      );
    }
  }
);

test(
  "a 320px phone at 200% text reads both lists without scrolling sideways",
  { skip },
  async () => {
    for (const path of ["/kalendar/", "/en/kalendar/"]) {
      await withApp(
        async (page, errors) => {
          await page.addStyleTag({ content: "html { font-size: 200% }" });
          await page.waitForTimeout(200);
          const out = await page.evaluate(() => {
            const width = document.documentElement.clientWidth;
            const wide = [...document.querySelectorAll("main *")]
              .filter((el) => el.getClientRects().length)
              .filter((el) => el.getBoundingClientRect().right > width + 0.5)
              .map((el) => `${el.tagName.toLowerCase()}.${el.className}`);
            return { scroll: document.documentElement.scrollWidth, width, wide };
          });
          assert.ok(
            out.scroll <= out.width,
            `${path} scrolls sideways: ${out.scroll} > ${out.width}`
          );
          assert.deepEqual(out.wide, [], `${path}: these run past the screen's edge`);
          assert.deepEqual(errors, [], errors.join(" | "));
        },
        path,
        { viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true }
      );
    }
  }
);
