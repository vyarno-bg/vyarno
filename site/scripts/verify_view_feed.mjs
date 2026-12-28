#!/usr/bin/env node
/**
 * What a feed reader is told: `view/feed.js#atomFeed` over the rows the
 * calendar is built from.
 *
 * A feed client decides what is news by the ids and the dates, so those are
 * what this holds: dated by the payloads and never by the clock that ran the
 * build, one id per release that a refetch of the same release keeps, and every
 * address one a client can open from outside the site. Well-formedness is left
 * to `verify_render_calendar.mjs`, which has a browser's XML parser to ask.
 *
 * One of the `verify_view_*.mjs` suites; `docs/testing-strategy.md` §"Where a
 * test belongs" says which of them a new case goes in.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { COPY } from "../src/lib/content.js";
import { atomFeed, feedUrl } from "../src/lib/view/feed.js";
import { SHARE_ORIGIN } from "../src/lib/view/sheet.js";
import { buildReleaseRows } from "./release-rows.mjs";

const ROWS = await buildReleaseRows();
const LANGS = ["bg", "en"];

/** Every `<tag>…</tag>` in `xml`, as its text. */
const all = (xml, tag) =>
  [...xml.matchAll(new RegExp(`<${tag}>([^<]*)</${tag}>`, "g"))].map((m) => m[1]);
const entries = (xml) => xml.split("<entry>").slice(1);

const row = (over = {}) => ({
  key: "k",
  file: "hicp_headline",
  name: { bg: "Инфлация", en: "Inflation" },
  href: "/",
  period: "2026-11",
  periodIsDay: false,
  since: "2026-12-20",
  figure: { value: { bg: "6,0%", en: "6.0%" }, what: { bg: "за година", en: "over a year" } },
  ...over,
});

test("every date in the feed is a payload's, so a later build writes the same file", () => {
  const realNow = Date.now;
  const before = LANGS.map((lang) => atomFeed(ROWS, lang));
  try {
    Date.now = () => Date.parse("2031-06-01T12:00:00Z");
    LANGS.forEach((lang, i) =>
      assert.equal(atomFeed(ROWS, lang), before[i], `the ${lang} feed moved with the clock`)
    );
  } finally {
    Date.now = realNow;
  }
  const dated = ROWS.filter((r) => r.since);
  for (const [i, lang] of LANGS.entries()) {
    const [feedUpdated, ...entryUpdated] = all(before[i], "updated");
    assert.equal(
      feedUpdated,
      `${dated
        .map((r) => r.since)
        .sort()
        .at(-1)}T00:00:00Z`,
      lang
    );
    assert.deepEqual(
      entryUpdated.map((stamp) => stamp.slice(0, 10)).sort(),
      dated.map((r) => r.since).sort(),
      `${lang}: an entry is dated by something other than the day its figures were new here`
    );
  }
});

test("one entry per dated payload, each under an id that only a new period changes", () => {
  for (const lang of LANGS) {
    const xml = atomFeed(ROWS, lang);
    const ids = entries(xml).map((entry) => all(entry, "id")[0]);
    assert.equal(ids.length, ROWS.filter((r) => r.since).length, lang);
    assert.equal(new Set(ids).size, ids.length, `${lang}: two entries share an id`);
  }
  const id = (r) => all(entries(atomFeed([r], "bg"))[0], "id")[0];
  const first = id(row());
  assert.equal(
    id(row({ since: "2026-12-28", figure: null, mark: COPY.srcFlash })),
    first,
    "refetching the same month changed its id, so a feed client shows it as a second release"
  );
  assert.notEqual(id(row({ period: "2026-12" })), first, "a new month kept the old one's id");
  assert.notEqual(id(row({ file: "mortgage" })), first, "two payloads' Novembers share an id");
});

test("every address in it is absolute, on the site, and in the feed's language", () => {
  for (const lang of LANGS) {
    const xml = atomFeed(ROWS, lang);
    const addresses = [
      ...[...xml.matchAll(/href="([^"]*)"/g)].map((m) => m[1]),
      ...all(xml, "uri"),
      all(xml, "id")[0],
    ];
    assert.ok(addresses.length > ROWS.length, `${lang}: the feed links next to nothing`);
    for (const address of addresses) {
      assert.ok(
        address.startsWith(`${SHARE_ORIGIN}/`),
        `${lang}: ${address} is not an absolute address on the site, and a feed ` +
          "client resolves a relative one against wherever it fetched the feed from"
      );
      assert.equal(
        new URL(address).pathname.startsWith("/en/"),
        lang === "en",
        `${lang}: ${address} sends a reader to the other language`
      );
    }
    assert.ok(
      xml.includes(`<link rel="self" type="application/atom+xml" href="${feedUrl(lang)}"/>`)
    );
  }
});

test("the feed escapes what it quotes and names nobody who reads it", () => {
  const quoted = row({ name: { bg: "Храни & <напитки>", en: 'Food & "drinks"' } });
  const said = { bg: "Храни &amp; &lt;напитки&gt;", en: "Food &amp; &quot;drinks&quot;" };
  for (const lang of LANGS) {
    const xml = atomFeed([quoted], lang);
    assert.ok(xml.includes(said[lang]), `${lang}: a name went into the XML unescaped`);
    assert.doesNotMatch(xml.replace(/&(amp|lt|gt|quot);/g, ""), /&|<напитки>/, lang);
    assert.doesNotMatch(atomFeed(ROWS, lang), /@|mailto:/, `${lang}: the feed carries an address`);
  }
});

test("a figure for another period than the entry's names it, in the title and the summary", () => {
  const year = row({
    figure: {
      value: { bg: "63,2%", en: "63.2%" },
      what: {
        bg: "цените у нас, ако в ЕС средно са 100%",
        en: "prices here, if the EU average is 100%",
      },
      period: { bg: "2025 г.", en: "2025" },
    },
  });
  const want = {
    bg: [
      "Инфлация, ноември 2026\u00a0г.: 63,2% (2025 г.)",
      "63,2% цените у нас, ако в ЕС средно са 100%, 2025 г. Във Вярно от",
    ],
    en: [
      "Inflation, November 2026: 63.2% (2025)",
      "63.2% prices here, if the EU average is 100%, 2025. On Vyarno since",
    ],
  };
  for (const lang of LANGS) {
    const xml = atomFeed([year], lang);
    assert.equal(all(xml, "title")[1], want[lang][0], lang);
    assert.ok(all(xml, "summary")[0].startsWith(want[lang][1]), all(xml, "summary")[0]);
  }
});

test("a figure for one part of a release names the part in its title", () => {
  // «Цените на стоките и услугите: +49,5%» was piped gas's rise, given to
  // every price there is.
  for (const key of ["hicpItems", "hicpCategories"]) {
    const part = ROWS.find((r) => r.key === key);
    for (const lang of LANGS) {
      const title = all(atomFeed([part], lang), "title")[1].replaceAll("&amp;", "&");
      assert.ok(part.figure.of?.[lang], `${key} does not say what its figure is for`);
      assert.ok(title.includes(`: ${part.figure.of[lang]} ${part.figure.value[lang]}`), title);
    }
  }
});

test("it carries the publishers' attribution whole, beside the code's licence", () => {
  const credit = {
    bg: "Данни от Евростат / ЕЦБ / НСИ / БНБ / имот.bg",
    en: "Data from Eurostat / ECB / NSI / BNB / imot.bg",
  };
  for (const lang of LANGS) {
    const [rights] = all(atomFeed(ROWS, lang), "rights");
    assert.ok(rights?.startsWith(credit[lang]), `${lang}: the feed lost «${credit[lang]}»`);
  }
});

test("a checkout with no dated payload is an error, never an undated feed", () => {
  assert.throws(() => atomFeed([row({ since: null })], "bg"), /date the feed/);
});
