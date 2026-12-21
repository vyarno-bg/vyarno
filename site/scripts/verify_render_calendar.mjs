#!/usr/bin/env node
/**
 * `/kalendar/` in a browser.
 *
 * What only a built page can show: that the figure a row leads with is on
 * the page the row links to, which is the promise its link makes; that the
 * late mark comes from the reader's clock and never from the build's; that a
 * phone at 200% text reads the lists without scrolling sideways; and that the
 * feed the build wrote is Atom by a browser's own XML parser.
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
import { FEED, comingUp, releaseIsLate } from "../src/lib/view/calendar.js";
import { atomFeed } from "../src/lib/view/feed.js";
import { dateShort } from "../src/lib/format.js";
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

test("each row's figure is on the page its link opens, in both languages", { skip }, async () => {
  const byPage = new Map();
  for (const row of ROWS.filter((r) => r.figure)) {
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
      }
      assert.deepEqual(errors, [], errors.join(" | "));
    }, path);
  }
});

test("the served page dates every row and calls nothing late", { skip }, async () => {
  for (const lang of ["bg", "en"]) {
    const html = plain(
      await servedText(...(lang === "bg" ? [] : ["en"]), "kalendar", "index.html")
    );
    const figures = [...html.matchAll(/<p class="fig[^"]*">([\s\S]*?)<\/p>/g)].map(([, p]) =>
      words(p)
    );
    for (const row of ROWS) {
      assert.ok(html.includes(row.name[lang]), `${lang}: ${row.key} is not on the served page`);
      if (row.asOf) assert.ok(html.includes(dateShort(row.asOf, lang)), `${lang}: ${row.key}`);
      if (!row.figure) continue;
      const value = plain(row.figure.value[lang]);
      const line = figures.find((p) => p.includes(value));
      assert.ok(line, `${lang}: ${row.key}`);
      // /evropa/'s price level is a year behind the row's month, and read
      // without its year it would pass for that month's.
      if (row.figure.period)
        assert.ok(line.includes(row.figure.period[lang]), `${lang}: ${row.key} «${line}»`);
    }
    // A verdict frozen into the build goes on saying it for as long as the
    // file is served, which is the failure this page is built to avoid.
    assert.doesNotMatch(html, /class="flag[\s"]/, `the ${lang} build froze a late mark in`);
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
        assert.equal(out.entries.length, ROWS.filter((r) => r.asOf).length, path);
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
