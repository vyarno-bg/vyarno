#!/usr/bin/env node
/**
 * Verification for the static files a commercial site is expected to serve:
 * `robots.txt`, `llms.txt`, `.well-known/security.txt`, the generated
 * `sitemap.xml`, and the 404 page.
 *
 * These are the files nobody looks at again after the day they are written,
 * which is exactly why they need a test. Two failures in particular are
 * invisible: a `robots.txt` whose `Disallow` stops matching the path it was
 * written for (a directory rename), and a `security.txt` past its mandatory
 * `Expires`, which RFC 9116 §2.5.5 says consumers must treat as stale — the
 * file keeps serving 200 and quietly stops counting.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { ORIGIN, citySitemapPages, dataLastmod, newestAsOf, sitemapXml } from "./gen-sitemap.mjs";
import { CITY_TEMPLATES, cityPagePaths, fillCityHead } from "./city-pages.mjs";
import { CARDS, cardFile, titleOf } from "./make-cards.mjs";
import { cityHead, cityPage } from "../src/lib/view/city.js";
import { fillDate, fillYear, YEAR_SLOT, YEARED } from "./gen-jsonld.mjs";
import { DEPLOY_GRACE_MINUTES, deployVerdict, edgeSwitch, foreignMarkup } from "./live-site.mjs";
import { SLOT, figuresBlock, fillFigures } from "./gen-llms.mjs";
import { HSTS_MIN_AGE, hstsProblems } from "./hsts.mjs";
import { published } from "./published-payload.mjs";
import { PAYLOADS, payloadsFor } from "../src/lib/payloads.js";
import { DEAL_LAW_READ } from "../src/lib/deal-law.js";
import { COPY } from "../src/lib/content.js";
import { integer, number } from "../src/lib/format.js";
import { payrollShown } from "../src/lib/view/payroll.js";
import { minimumWageNet } from "../src/lib/view/salary.js";
import { langHref } from "../src/lib/stores.js";
import { FEED } from "../src/lib/view/calendar.js";
import { feedUrl } from "../src/lib/view/feed.js";
import {
  CITY_LOADS,
  LANGS,
  MOUNT_POINT,
  PRERENDERED,
  dropOtherLanguages,
  entryLang,
  injectPrerender,
  payloadStamps,
  preloadPayloads,
  withoutComments,
} from "./prerender.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const site = (...p) => join(HERE, "..", ...p);
const read = (...p) => readFileSync(site(...p), "utf-8");

const ROBOTS = read("public", "robots.txt");
const SECURITY = read("public", ".well-known", "security.txt");
const LLMS = read("public", "llms.txt");

/**
 * A module with its comments blanked, so an assertion lands on what runs.
 *
 * `lib/swap.js` explains `mount()` in its own doc comment, above the line that
 * empties the page for it — which is how a file that lost the call would still
 * satisfy a regex looking for it. A comment describing a rule
 * must never be what satisfies the test for the rule (`verify_wiring.mjs`
 * §`live`).
 */
const code = (src) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((line) => (line.trimStart().startsWith("//") ? "" : line))
    .join("\n");

/** Non-comment, non-blank lines — what a crawler or a parser actually reads. */
const directives = (src) =>
  src
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));

/**
 * The `User-agent` groups, each with the rules that belong to it.
 *
 * A group opens with one or more consecutive `User-agent` lines and runs to the
 * next one. `Sitemap` belongs to the file rather than to any group (RFC 9309
 * §2.2.3), so it is dropped instead of read as the last group's rule.
 */
const groups = (src) => {
  const out = [];
  for (const line of directives(src)) {
    const at = line.indexOf(":");
    if (at < 0) continue;
    const field = line.slice(0, at).trim().toLowerCase();
    if (field === "user-agent") {
      const open = out.at(-1);
      if (open && open.rules.length === 0) open.agents.push(line.slice(at + 1).trim());
      else out.push({ agents: [line.slice(at + 1).trim()], rules: [] });
    } else if (field !== "sitemap" && out.length) {
      out.at(-1).rules.push(line);
    }
  }
  return out;
};

// ---------------------------------------------------------------------------
// robots.txt
// ---------------------------------------------------------------------------

test("robots.txt keeps crawlers out of the published data and lets them at the pages", () => {
  const lines = directives(ROBOTS);
  const star = lines.indexOf("User-agent: *");
  assert.ok(star >= 0, "robots.txt has no `User-agent: *` group at all");

  // The group runs until the next User-agent line.
  const next = lines.findIndex((l, i) => i > star && l.startsWith("User-agent:"));
  const group = lines.slice(star, next === -1 ? undefined : next);

  assert.ok(
    group.includes("Disallow: /data/published/"),
    "robots.txt no longer disallows /data/published/. Those files are the " +
      "product; indexing raw JSON helps no reader and invites bulk copying. " +
      "If the data path is renamed, this line moves with it in the same commit."
  );
  assert.ok(
    group.includes("Allow: /"),
    "robots.txt no longer allows the pages. A BG-language product that search " +
      "engines cannot read is invisible to the people it is for."
  );
  assert.ok(
    !group.includes("Disallow: /"),
    "the catch-all group now disallows the whole site — that de-indexes the " +
      "product, including the legal page ЗЕТ чл. 4 requires to be findable."
  );
});

test("no group in robots.txt declines the whole site", () => {
  // A rule over every group rather than a list of names, so it still holds for
  // a group somebody adds next year. This file is the whole policy (note 4),
  // and a decline typed back into it fails silently: the site stops being read
  // by whatever the name belongs to, and nothing here measures that.
  const found = groups(ROBOTS);
  assert.ok(found.length > 0, "robots.txt carries no User-agent group at all");
  for (const { agents, rules } of found) {
    assert.ok(
      !rules.includes("Disallow: /"),
      `the ${agents.join(", ")} group declines the whole site. Every crawler is ` +
        "welcome on every page here, note 3 of the file argues why, and a " +
        "decline reintroduced by hand reverses that with nothing else to show " +
        "for it: robots.txt binds the operators who honour it and nobody else."
    );
  }
});

test("every group in robots.txt is kept out of the published data", () => {
  // RFC 9309 2.2.1 has a crawler obey the single most specific group matching
  // its token WITHOUT merging the catch-all into it. So a group written as
  // `User-agent: X` + `Allow: /` hands that agent the raw payloads while the
  // catch-all above goes on reading as though it covered everyone.
  for (const { agents, rules } of groups(ROBOTS)) {
    assert.ok(
      rules.includes("Disallow: /data/published/"),
      `the ${agents.join(", ")} group does not carry Disallow: /data/published/. ` +
        "A named group replaces the catch-all rather than adding to it (RFC " +
        "9309 2.2.1), so that agent is invited into the raw payloads. Indexing " +
        "them helps no reader and the repository is the machine route, which " +
        "llms.txt and the terms of use both say."
    );
  }
});

test("robots.txt points at the sitemap we actually generate", () => {
  assert.ok(
    directives(ROBOTS).includes(`Sitemap: ${ORIGIN}/sitemap.xml`),
    `robots.txt's Sitemap line does not match ${ORIGIN}/sitemap.xml, which is ` +
      "where gen-sitemap.mjs writes it."
  );
});

// ---------------------------------------------------------------------------
// llms.txt
// ---------------------------------------------------------------------------

test("llms.txt names every page the sitemap does, and the route to the data", () => {
  // Read out of the generator rather than retyped, the way the sitemap test
  // above does: a page added to the site and left out of this file is the one
  // an agent never learns exists, and nothing else would report it.
  const listed = [...read("scripts", "gen-sitemap.mjs").matchAll(/\{\s*loc:\s*"([^"]+)"/g)].map(
    (m) => m[1]
  );
  assert.ok(listed.length >= 4, "gen-sitemap.mjs lists no pages to check llms.txt against");
  for (const loc of listed) {
    assert.ok(
      LLMS.includes(`${ORIGIN}${loc}`),
      `llms.txt does not name ${ORIGIN}${loc}. The file is a map of the site ` +
        "for a consumer that will not crawl it, so a page missing from it is a " +
        "page that consumer has no route to."
    );
  }
  assert.ok(
    LLMS.includes("github.com/vyarno-bg/vyarno"),
    "llms.txt does not point a machine at the repository. robots.txt " +
      "disallows /data/published/ for every group and the terms of use name " +
      "the repository as the route, so without it the answer to 'where is the " +
      "data' is nowhere."
  );
  assert.ok(
    !LLMS.includes("/data/published/"),
    "llms.txt points at /data/published/, which every crawler group is " +
      "disallowed from. A map that sends an agent somewhere robots.txt refuses " +
      "it is a contradiction it reports back."
  );
});

test("llms.txt types no figure: the build writes every one, dated and sourced", () => {
  // The file said 99.6% while the page beside it said 99.8%, and "about 21%"
  // with no month: a typed figure is stale from the next refresh. The template
  // carries a slot, and `gen-llms.mjs` fills it from the payloads at build.
  assert.ok(LLMS.includes(SLOT), `public/llms.txt has no ${SLOT} for the build to fill`);
  const typed = LLMS.match(/[0-9][0-9.,]*\s?%|€\s?[0-9]|[0-9]\s?€/g) ?? [];
  assert.deepEqual(typed, [], "public/llms.txt types a figure; leave it to gen-llms.mjs");
  // Nor the figures that carry no sign: how many cities a publisher covers and
  // how many times one count is another both move with the data.
  const counted = LLMS.replace(/\s+/g, " ").match(
    /\b(\d+|two|three|four|five|six|twice|half)\b[^.]{0,20}\b(cities|as high|as many)\b/gi
  );
  assert.equal(counted, null, "public/llms.txt types a count of cities or a ratio");

  const payloads = Object.fromEntries(PAYLOADS.map(({ key, file }) => [key, published(file)]));
  const lines = figuresBlock(payloads)
    .split("\n")
    .filter((l) => l.startsWith("- "));
  assert.ok(
    lines.length >= 10,
    `gen-llms.mjs wrote ${lines.length} figures from the shipped payloads`
  );
  for (const line of lines) {
    assert.match(line, /Source: https:\/\/\S+/, `no source link: ${line}`);
    assert.match(line, /\b20\d\d\b/, `no period: ${line}`);
  }
  // A figure whose payload names no source is left out, not printed bare (P3).
  const bare = { ...payloads, hicpHeadline: { ...payloads.hicpHeadline, source_url: null } };
  assert.ok(
    !figuresBlock(bare).includes("Inflation"),
    "an inflation figure with no source link reached llms.txt"
  );
  // The net is ours over the payroll set's own minimum wage. Read through
  // `payrollParams` instead, a missing one is its fallback, or a net of €0.
  const { next: _next, ...inForce } = payloads.payroll;
  const noMin = { ...payloads, payroll: { ...inForce, min_wage_gross_eur: undefined } };
  assert.ok(
    !figuresBlock(noMin).includes("minimum wage"),
    "a net of the minimum wage reached llms.txt with no minimum wage in the payload"
  );
  // The payroll figures are the ones the pages open on, each saying its day.
  const law = payrollShown(payloads.payroll, "");
  const net = minimumWageNet({ payroll: payloads.payroll }).net;
  for (const [label, value] of [
    ["Minimum monthly gross wage", number(law.min_wage_gross_eur, 2, "en")],
    ["Net monthly pay on the minimum wage", number(net, 2, "en")],
    ["Insurance ceiling", integer(law.max_insurable_income_eur, "en")],
  ]) {
    const line = lines.find((l) => l.startsWith(`- ${label}`));
    assert.ok(line?.includes(`€${value}, ${law.effective_year}`), `${label}: ${line}`);
    assert.ok(line.includes(`in force from ${law.effective_from}`), `no day: ${line}`);
  }
  assert.throws(() => fillFigures("no slot here", "- x"), /no __LATEST_FIGURES__/);
});

test("llms.txt lists every published payload, and counts them right", () => {
  // The page list above is read out of `gen-sitemap.mjs` for the reason this
  // one is read out of `PAYLOADS`: a hand-kept list goes stale by omission, and
  // this one did. `sector_salary` shipped and the file kept saying "Eight JSON
  // payloads" over eight stems, so the consumer this file is written for — one
  // that reads a map instead of crawling — was told the ninth does not exist.
  //
  // Nothing else could have caught it. `verify_docs_map.mjs` scans the counts
  // written into `.md` files and `public/` is not markdown; the render suites
  // load pages and this file is not one. The check has to be here or nowhere.
  for (const { file } of PAYLOADS) {
    assert.ok(
      new RegExp(`^\\s*[-*]\\s+${file}\\b`, "m").test(LLMS),
      `llms.txt does not list ${file}. Every payload the page depends on is ` +
        "named here, because robots.txt disallows /data/published/ and this " +
        "file is the only place an agent learns what the data covers."
    );
  }

  // The total is spelled out a paragraph above the list, so the two can
  // disagree — and a number nobody reads back only ever goes stale.
  // Spelled out as a word, so the vocabulary has to reach as far as the
  // manifest does. A count the regex cannot read fails as "no longer states how
  // many", which points at the sentence rather than at this list — so the list
  // runs well past the current total instead of being extended one payload at
  // a time.
  const said =
    /\b(five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|\d+)\s+JSON payloads\b/i.exec(
      LLMS
    );
  assert.ok(said, "llms.txt no longer states how many payloads there are, above the list");
  const WORDS = {
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
  };
  const n = WORDS[said[1].toLowerCase()] ?? Number(said[1]);
  assert.equal(
    n,
    PAYLOADS.length,
    `llms.txt says ${said[1]} JSON payloads and the manifest holds ${PAYLOADS.length}`
  );
});

test("llms.txt carries the attribution and claims nothing about the data", () => {
  // `verify_legal.mjs` scans src/ for these overclaims and cannot see a file in
  // public/, so the same check lives here rather than on review. THE FIGURES
  // ARE NOT OURS TO LICENSE — they belong to five publishers under five sets of
  // terms, and НСИ's forbid redistributing производни и сборни произведения
  // outright (NOTICE §2, docs/legal.md). This is the file written for the
  // consumer least able to check the claim.
  for (const overclaim of ["отворени данни", "open data", "данните са свободни"]) {
    assert.ok(
      !LLMS.toLowerCase().includes(overclaim.toLowerCase()),
      `llms.txt claims the DATA is open ("${overclaim}"). Describe the code as ` +
        "open, never the figures."
    );
  }
  assert.ok(
    LLMS.includes("Данни от Евростат / ЕЦБ / НСИ / БНБ / имот.bg"),
    "llms.txt drops the upstream attribution. It is a licence condition of " +
      "several of those publishers rather than decoration, and it is not " +
      "translated — see docs/legal.md."
  );
  assert.ok(
    /Apache-2\.0/.test(LLMS),
    "llms.txt does not name the licence the code is under, so a reader has " +
      "the disclaimer about the figures with nothing to contrast it against"
  );
});

// ---------------------------------------------------------------------------
// security.txt — RFC 9116
// ---------------------------------------------------------------------------

test("security.txt has the two fields RFC 9116 makes mandatory", () => {
  assert.match(
    SECURITY,
    /^Contact: mailto:contact@vyarno\.bg$/m,
    "security.txt has no Contact field, or it points somewhere that is not ours"
  );
  assert.match(
    SECURITY,
    /^Expires: \d{4}-\d{2}-\d{2}T/m,
    "security.txt has no Expires field — RFC 9116 §2.5.5 requires it. Whether that " +
      "day is close is verify_tree_dates.mjs's to ask"
  );
  assert.match(
    SECURITY,
    /^Policy: https:\/\/vyarno\.bg\/legal\/#security$/m,
    "security.txt's Policy no longer points at the disclosure policy on /legal/"
  );
  assert.match(
    SECURITY,
    /^Canonical: https:\/\/vyarno\.bg\/\.well-known\/security\.txt$/m,
    "security.txt has no Canonical field"
  );
});

// ---------------------------------------------------------------------------
// sitemap
// ---------------------------------------------------------------------------

test("the sitemap's lastmod is the newest published as_of, not today", () => {
  assert.equal(newestAsOf([{ as_of: "2026-01-31" }, { as_of: "2026-06-30" }]), "2026-06-30");
  // A datetime `as_of` is truncated, not rejected — <lastmod> takes a date.
  assert.equal(newestAsOf([{ as_of: "2026-06-30T12:00:00Z" }]), "2026-06-30");
  // Junk is ignored rather than sorted as a string, which would win over a
  // real date and put a nonsense lastmod in front of every crawler.
  assert.equal(newestAsOf([{ as_of: "soon" }, { as_of: "2026-02-01" }]), "2026-02-01");
  assert.equal(newestAsOf([{}, { as_of: null }]), null);
  assert.equal(newestAsOf([]), null);
});

test("a page's lastmod is its own payloads' newest as_of, not the site's", () => {
  // `/credit/` reads two payloads and was dated by a HICP refresh it does not
  // show. Each route's rows from the manifest, the newest of those and no other.
  const byKey = Object.fromEntries(PAYLOADS.map(({ key }) => [key, { as_of: "2026-01-01" }]));
  const onlyHome = PAYLOADS.find((p) => p.pages.includes("home") && !p.pages.includes("credit"));
  const onCredit = PAYLOADS.find((p) => p.pages.includes("credit"));
  byKey[onlyHome.key] = { as_of: "2026-12-17" };
  byKey[onCredit.key] = { as_of: "2026-12-03" };
  assert.equal(dataLastmod("home", byKey), "2026-12-17");
  assert.equal(
    dataLastmod("credit", byKey),
    "2026-12-03",
    `/credit/ took ${onlyHome.file}'s date, a payload it never fetches`
  );
});

test("the deal page is dated by the day its acts were read, when that is later", () => {
  // `/sdelka/` takes one payload, for the loan, and prices every fee and tax
  // by the acts in deal-law.js, so a reading of those dates it as much as a
  // rate refresh does. `/naem-ili-pokupka/` prices the purchase by the same
  // acts, and no other page takes that day.
  const old = Object.fromEntries(PAYLOADS.map(({ key }) => [key, { as_of: "2000-01-01" }]));
  assert.equal(dataLastmod("deal", old), DEAL_LAW_READ, "the page is dated by a payload alone");
  assert.equal(dataLastmod("rentbuy", old), DEAL_LAW_READ, "/naem-ili-pokupka/ prices by them too");
  assert.equal(dataLastmod("credit", old), "2000-01-01", "/credit/ took the law's reading day");
  const fresh = { ...old };
  for (const { key } of payloadsFor("deal")) fresh[key] = { as_of: "2999-01-01" };
  assert.equal(dataLastmod("deal", fresh), "2999-01-01", "a later rate no longer dates the page");
});

test("the sitemap omits lastmod rather than inventing one", () => {
  const xml = sitemapXml([{ loc: "/", lastmod: null }]);
  assert.ok(
    !xml.includes("<lastmod>"),
    "with no readable as_of the sitemap still emits a <lastmod> — a date we " +
      "made up, told to every crawler as fact."
  );
  assert.ok(xml.includes(`<loc>${ORIGIN}/</loc>`));
});

test("the sitemap lists the pages that exist and nothing that is disallowed", () => {
  const xml = sitemapXml([
    { loc: "/", lastmod: "2026-06-30" },
    { loc: "/how/", lastmod: "2026-06-30" },
    { loc: "/legal/", lastmod: "2026-07-26" },
    { loc: "/support/" },
  ]);
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'));
  assert.ok(xml.includes(`<loc>${ORIGIN}/legal/</loc>`));
  assert.ok(
    xml.includes(`<loc>${ORIGIN}/support/</loc>`),
    "the sitemap omits /support/. It is a real page and the one whose whole " +
      "purpose is to be findable by someone looking for it."
  );
  assert.ok(
    !xml.includes("/data/published/") && !xml.includes("404"),
    "the sitemap lists a path robots.txt disallows or a noindex error page — " +
      "crawlers report that back as an error against the site."
  );
});

test("the generated sitemap carries every indexable page, /how/ included", () => {
  // The generator's own list, not a sample of it: `/how/` exists to be found
  // by somebody searching for «каква е инфлацията в България», and a page
  // missing from the sitemap is a page a crawler reaches only by following a
  // link from one it already knows.
  const src = read("scripts", "gen-sitemap.mjs");
  const listed = [...src.matchAll(/\{\s*loc:\s*"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(
    listed,
    [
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
      "/legal/",
      "/support/",
      "/vsichko/",
      "/kalendar/",
      "/posetiteli/",
      "/en/",
      "/en/how/",
      "/en/market/",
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
    ],
    `gen-sitemap.mjs writes ${listed.join(", ")}. Every page that is not ` +
      "noindex belongs in it, and nothing robots.txt disallows does. Both " +
      "languages of a page are listed: they are separate documents with " +
      "separate canonicals, and a sitemap naming one half leaves the other " +
      "discoverable by link alone."
  );
});

// ---------------------------------------------------------------------------
// the pages themselves
// ---------------------------------------------------------------------------

/**
 * The pages that are a build entry, in URL order.
 *
 * One list, read by every test below that is about the collection: the entries
 * exist, `_headers` gives each one a revalidating cache rule, each carries a
 * `<noscript>` with the upstream attribution, each names both languages of
 * itself, and each declares an unfurl a chat app can draw. Separate hardcoded
 * lists would be separate chances for a page to be in some of them — and the
 * one it is missing from is the one nobody looks at, because the tests around
 * it stay green.
 *
 * **A route missing here is a route with no test at all**: nothing checks its
 * cache rule, its `hreflang` set or its `<noscript>`, and a host caching it
 * hard serves last quarter's figures for as long as it likes.
 */
const ENTRIES = [
  { file: ["index.html"], url: "/index.html" },
  { file: ["how", "index.html"], url: "/how/index.html" },
  { file: ["market", "index.html"], url: "/market/index.html" },
  { file: ["credit", "index.html"], url: "/credit/index.html" },
  { file: ["salary", "index.html"], url: "/salary/index.html" },
  { file: ["obezshteteniya", "index.html"], url: "/obezshteteniya/index.html" },
  { file: ["sdelka", "index.html"], url: "/sdelka/index.html" },
  { file: ["naem-ili-pokupka", "index.html"], url: "/naem-ili-pokupka/index.html" },
  { file: ["kvadrati", "index.html"], url: "/kvadrati/index.html" },
  { file: ["ceni", "index.html"], url: "/ceni/index.html" },
  { file: ["evropa", "index.html"], url: "/evropa/index.html" },
  { file: ["inflacia", "index.html"], url: "/inflacia/index.html" },
  { file: ["za-decata", "index.html"], url: "/za-decata/index.html" },
  { file: ["honorar", "index.html"], url: "/honorar/index.html" },
  { file: ["legal", "index.html"], url: "/legal/index.html" },
  { file: ["support", "index.html"], url: "/support/index.html" },
  { file: ["vsichko", "index.html"], url: "/vsichko/index.html" },
  { file: ["kalendar", "index.html"], url: "/kalendar/index.html" },
  { file: ["posetiteli", "index.html"], url: "/posetiteli/index.html" },
  { file: ["en", "index.html"], url: "/en/index.html" },
  { file: ["en", "how", "index.html"], url: "/en/how/index.html" },
  { file: ["en", "market", "index.html"], url: "/en/market/index.html" },
  { file: ["en", "credit", "index.html"], url: "/en/credit/index.html" },
  { file: ["en", "salary", "index.html"], url: "/en/salary/index.html" },
  { file: ["en", "obezshteteniya", "index.html"], url: "/en/obezshteteniya/index.html" },
  { file: ["en", "sdelka", "index.html"], url: "/en/sdelka/index.html" },
  { file: ["en", "naem-ili-pokupka", "index.html"], url: "/en/naem-ili-pokupka/index.html" },
  { file: ["en", "kvadrati", "index.html"], url: "/en/kvadrati/index.html" },
  { file: ["en", "ceni", "index.html"], url: "/en/ceni/index.html" },
  { file: ["en", "evropa", "index.html"], url: "/en/evropa/index.html" },
  { file: ["en", "inflacia", "index.html"], url: "/en/inflacia/index.html" },
  { file: ["en", "za-decata", "index.html"], url: "/en/za-decata/index.html" },
  { file: ["en", "honorar", "index.html"], url: "/en/honorar/index.html" },
  { file: ["en", "legal", "index.html"], url: "/en/legal/index.html" },
  { file: ["en", "support", "index.html"], url: "/en/support/index.html" },
  { file: ["en", "vsichko", "index.html"], url: "/en/vsichko/index.html" },
  { file: ["en", "kalendar", "index.html"], url: "/en/kalendar/index.html" },
  { file: ["en", "posetiteli", "index.html"], url: "/en/posetiteli/index.html" },
  { file: ["404.html"], url: "/404.html" },
];

/**
 * The entries a crawler is meant to hold, which is every one but the 404.
 *
 * `404.html` carries a bare `noindex` and no canonical, so the head rules
 * below — one canonical, a complete `hreflang` set — are about a page it is
 * not. Filtered out of the list rather than named separately, so an entry
 * added to `ENTRIES` is covered by both without anybody remembering.
 */
const INDEXABLE = ENTRIES.filter(({ url }) => url !== "/404.html");

test("every build entry exists where vite.config.js expects it", () => {
  const cfg = read("vite.config.js");
  for (const { file } of ENTRIES) {
    const name = file.join("/");
    assert.ok(existsSync(site(...file)), `${name} is missing — the build input list points at it`);
    assert.ok(
      cfg.includes(`"${name}"`) || cfg.includes(`'${name}'`),
      `vite.config.js no longer builds ${name}; it would silently stop being ` +
        "deployed while the build stays green."
    );
  }
});

test("every page asks for its title's face, after its scripts", () => {
  // Without the preload the title is in the fallback on any first view; at the
  // priority a font has of its own it goes ahead of every script (`design.md`).
  for (const file of [...ENTRIES.map(({ file }) => file), ...Object.values(CITY_TEMPLATES)]) {
    const fonts = read(...file).match(/<link\s[^>]*as="font"[^>]*>/g) ?? [];
    const [title, ...more] = fonts.filter((link) => link.includes("SourceSerif4-Bold"));
    assert.ok(title && !more.length, `${file.join("/")} does not preload its title's face once`);
    assert.match(title, /\sfetchpriority="low"/, `${file.join("/")}: ahead of the scripts`);
  }
});

test("every icon a page declares is a file the build ships", () => {
  // A `<link rel="icon">` pointing at nothing is invisible from inside: the
  // page renders, every test passes, and what a reader sees in their history,
  // their restore-tabs card and their bookmarks is the browser's default globe.
  // One loop over `ENTRIES`, so an entry added to the build is covered by the
  // reference it copies from its neighbour.
  const declared = new Set();
  for (const { file } of ENTRIES) {
    const html = read(...file);
    for (const [, href] of html.matchAll(
      /<link\s+rel="(?:icon|apple-touch-icon|manifest)"[^>]*href="([^"]+)"/g
    )) {
      declared.add(href);
      assert.ok(
        existsSync(site("public", href.replace(/^\//, ""))),
        `${file.join("/")} declares ${href} and public/ has no such file`
      );
    }
  }
  // The set itself, because the failure that started this is a page declaring
  // FEWER icons than the surfaces reading it need — every file present, every
  // link valid, and the globe still drawn.
  for (const href of ["/favicon.svg", "/favicon.ico", "/icon-180.png", "/site.webmanifest"]) {
    assert.ok(declared.has(href), `no build entry declares ${href}`);
  }
  // And the manifest names icons that exist, at the sizes it claims.
  const manifest = JSON.parse(read("public", "site.webmanifest"));
  for (const icon of manifest.icons) {
    const png = site("public", icon.src.replace(/^\//, ""));
    assert.ok(existsSync(png), `the manifest names ${icon.src} and public/ has no such file`);
    // The PNG's own IHDR, not the filename: a 512 entry pointing at a 192 file
    // is an installed icon upscaled to mush on somebody's home screen.
    const head = readFileSync(png).subarray(16, 24);
    const [w, h] = [head.readUInt32BE(0), head.readUInt32BE(4)];
    assert.equal(
      `${w}x${h}`,
      icon.sizes,
      `the manifest calls ${icon.src} ${icon.sizes} and the file is ${w}x${h}`
    );
  }
});

/**
 * Every `<meta>` on a page, keyed by `property` or `name`.
 *
 * Both keys into one map because the two vocabularies sit side by side in these
 * heads and neither namespaces the other: `og:title` arrives as a `property`
 * and `twitter:card` as a `name`, and a reader of the result wants the tag, not
 * the attribute it happened to be spelled with.
 */
function metaTags(html) {
  const out = {};
  for (const [, attrs] of html.matchAll(/<meta\s+([^>]*?)\/?>/gs)) {
    const pairs = {};
    for (const [, name, value] of attrs.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/gs))
      pairs[name] = value;
    const key = pairs.property ?? pairs.name;
    if (key) out[key] = (pairs.content ?? "").replace(/\s+/g, " ").trim();
  }
  return out;
}

test("no typed description says which way prices went, or that every city is there", () => {
  // The words under a search result and a shared link are typed once and read
  // for years. «С колко поскъпнаха» is false of whatever fell, and a city is on
  // the page only while имот.bg publish it. The titles ask what people type
  // («с колко ти поскъпна животът») and are not held to this.
  const SAYS =
    /поскъпн|поскъпв|поевтин|повече ти излиза|dearer|cheaper|went up|\brose\b|more euros|how much more|(?:всеки|всички)[^.]*областн\S+ град|every regional city/i;
  for (const { file } of ENTRIES) {
    const html = read(...file);
    const typed = Object.entries(metaTags(html)).filter(([key]) => /description$/.test(key));
    assert.ok(typed.length > 0, `${file.join("/")} has no description to read`);
    typed.push(["JSON-LD", (html.match(/"description": "[^"]*"/g) ?? []).join(" ")]);
    for (const [key, text] of typed) assert.doesNotMatch(text, SAYS, `${file.join("/")} ${key}`);
  }
  assert.doesNotMatch(JSON.parse(read("public", "site.webmanifest")).description, SAYS);
});

test("every page a stranger is sent unfurls as a card, and the card is a file", () => {
  // What this catches is invisible from inside the site: a link posted to
  // Viber, Messenger, Telegram or Slack draws a picture only where `og:image`
  // resolves, and nothing here can stand in for one — every entry's body is a
  // mount point and a <noscript>, and the mark is inline SVG, so no served page
  // carries an <img> for a scraper to fall back on. A renamed PNG, or a route
  // that never grew a card, unfurls as a one-line row while every page renders,
  // every test passes and nobody who is not being sent the link can tell.
  //
  // One loop over `ENTRIES`, so a page added to the build is covered by the
  // block it copies from its neighbour.
  const cardOf = (url) => {
    const page = url.replace(/^\/en/, "").replace(/index\.html$/, "");
    return CARDS.find((card) => card.page === page);
  };
  const withCard = [];
  for (const { file, url } of ENTRIES) {
    const meta = metaTags(read(...file));
    const image = meta["og:image"];
    const [card, language] = [cardOf(url), url.startsWith("/en/") ? "en" : "bg"];
    if (!image) {
      // /legal/, /support/, /vsichko/, /kalendar/ and /posetiteli/ deliberately have
      // none, and must not then claim a shape for a picture that is not there.
      assert.equal(card, undefined, `${url} declares no og:image, and make-cards.mjs draws one`);
      assert.equal(meta["twitter:card"], undefined, `${url} names a card shape and no image`);
      continue;
    }
    withCard.push(url);

    // This page's card, in the language its entry declares: the artwork is
    // pixels, so the Bulgarian one under an English title is Cyrillic sent to
    // somebody who cannot read it.
    assert.ok(card, `${url} unfurls as ${image}, and make-cards.mjs draws nothing for it`);
    assert.equal(image, `https://vyarno.bg/${cardFile(card, language)}`, url);
    const png = site("public", cardFile(card, language));
    assert.ok(existsSync(png), `${url} declares og:image ${image} and public/ has no such file`);
    assert.equal(
      titleOf(readFileSync(png)),
      card.title[language],
      `${image} says other words than its page. Run node scripts/make-cards.mjs.`
    );

    // The PNG's own IHDR, not the declared numbers: a platform lays out the
    // card from og:image:width/height before it has fetched the file, so a pair
    // that disagrees with the pixels is a preview drawn at the wrong aspect and
    // cropped to fit. 1200x630 is what every unfurler crops least, and it is
    // what `make-cards.mjs` draws.
    const head = readFileSync(png).subarray(16, 24);
    const size = `${head.readUInt32BE(0)}x${head.readUInt32BE(4)}`;
    assert.equal(size, "1200x630", `${image} is ${size}`);
    assert.equal(`${meta["og:image:width"]}x${meta["og:image:height"]}`, size, `${url} declares`);

    // A chat app reads it aloud, and a picture of a headline is the one kind
    // that loses everything when it is not read: so whose it is, and its words.
    assert.equal(
      meta["og:image:alt"],
      `${meta["og:site_name"]}: ${card.title[language]}`,
      `${url}'s og:image:alt does not say what its picture does`
    );

    // X reads og:image as its fallback but has no fallback for the SHAPE:
    // without `twitter:card` it renders the small square summary, which crops a
    // 1200x630 card to its middle third.
    assert.equal(meta["twitter:card"], "summary_large_image", `${url} would render as a square`);
    const twitterImage = meta["twitter:image"];
    assert.ok(
      twitterImage === undefined || twitterImage === image,
      `${url} unfurls as ${image} everywhere except X, where it is ${twitterImage}`
    );
  }
  // The set, not just each member: the failure that this half catches is a
  // route quietly LOSING its card, where every remaining assertion above still
  // passes because it only ever runs on the pages that still have one.
  assert.deepEqual(
    withCard.sort(),
    CARDS.flatMap(({ page }) => [`${page}index.html`, `/en${page}index.html`]).sort(),
    "the set of pages that unfurl as a card has changed"
  );
});

/** The `hreflang` set and the canonical of a built entry, as a crawler reads them. */
function headLinks(html) {
  const alternates = {};
  for (const [, tag, href] of html.matchAll(
    /<link\s+rel="alternate"\s+hreflang="([^"]+)"\s+href="([^"]+)"\s*\/?>/g
  )) {
    alternates[tag] = href;
  }
  const canonicals = [...html.matchAll(/<link\s+rel="canonical"\s+href="([^"]+)"\s*\/?>/g)].map(
    (m) => m[1]
  );
  return { alternates, canonicals };
}

test("every page names both languages of itself, and each one names it back", () => {
  // **`hreflang` is reciprocal or it is nothing.** Google discards a set where
  // A names B and B does not name A — both documents keep serving and the pair
  // is simply never treated as a pair, which is the failure mode a reader of
  // either page cannot see and no other check in this repository can either.
  // The English tree exists so an English query has a document to rank, and an
  // unreciprocated set is that tree ranking against its own Bulgarian
  // counterpart instead of beside it.
  //
  // Written as ONE rule over the collection rather than as an assertion per
  // page: a set written by hand per page is a chance per page to leave one
  // out, and the one it forgets is the one nobody opens. A page added to
  // `ENTRIES` is checked by this the moment it is added.
  //
  // Each set names ITSELF too. A page's own canonical among its alternates is
  // what tells a crawler which member of the group this document is; a set that
  // lists only the other language leaves the group with a member it cannot
  // place.
  const published = new Map();
  for (const { file } of INDEXABLE) {
    const name = file.join("/");
    const { alternates, canonicals } = headLinks(read(...file));
    assert.equal(
      canonicals.length,
      1,
      `${name} carries ${canonicals.length} canonical links, and a crawler reads ` +
        "the first — two of them is a page whose own address is a guess"
    );
    assert.deepEqual(
      Object.keys(alternates).sort(),
      ["bg", "en", "x-default"],
      `${name} publishes hreflang ${Object.keys(alternates).join(", ") || "(none)"}. ` +
        "Every indexable page is served in two languages and has to name both " +
        "plus the x-default, or a search engine has no group to put it in."
    );
    published.set(canonicals[0], alternates);
  }
  assert.equal(
    published.size,
    INDEXABLE.length,
    "two entries claim the same canonical URL, so one of them is telling every " +
      "crawler it is the other page"
  );

  for (const [canonical, set] of published) {
    assert.ok(
      Object.values(set).includes(canonical),
      `${canonical} does not name itself among its own alternates`
    );
    assert.equal(
      set["x-default"],
      set.bg,
      `${canonical}'s x-default is ${set["x-default"]} rather than the Bulgarian ` +
        "page. It is what a search engine serves a reader whose language it " +
        "cannot place, and this is a calculator of Bulgarian prices written " +
        "for a person living in Bulgaria (docs/README.md)."
    );
    for (const tag of ["bg", "en"]) {
      const other = published.get(set[tag]);
      assert.ok(
        other,
        `${canonical} names ${set[tag]} as its ${tag} alternate and no entry is ` +
          "canonical at that URL — the alternate points at a page that does not " +
          "claim to be one"
      );
      assert.deepEqual(
        other,
        set,
        `${canonical} and ${set[tag]} publish different hreflang sets. A set that ` +
          "is not reciprocal is discarded whole, so both pages keep serving and " +
          "neither is ever treated as the other's alternate."
      );
    }
  }
});

// ---------------------------------------------------------------------------
// the prerendered shell
//
// The step itself needs a Vite build and belongs to `verify_render_prerender.mjs`, which
// has one. What is checkable without a build is the contract between the three
// files that have to agree — `index.html` offers a mount point, the build step
// writes the shell into it, `lib/swap.js` empties it before mounting — and the
// string surgery in the middle.
// ---------------------------------------------------------------------------

/** Each `PRERENDERED` row's bootstrap, under `src/`. */
const MAINS = {
  app: "main.js",
  how: "how-main.js",
  legal: "legal-main.js",
  support: "support-main.js",
  market: "market-main.js",
  credit: "credit-main.js",
  salary: "salary-main.js",
  benefits: "benefits-main.js",
  taxback: "taxback-main.js",
  contracts: "contracts-main.js",
  deal: "deal-main.js",
  rentbuy: "rent-or-buy-main.js",
  squares: "squares-main.js",
  prices: "prices-main.js",
  europe: "europe-main.js",
  oldmoney: "old-money-main.js",
  directory: "directory-main.js",
  calendar: "calendar-main.js",
  visits: "visits-main.js",
  notfound: "notfound-main.js",
};

test("every prerendered page has a mount point, and one place that empties it", () => {
  // Both halves, for every page the build writes into. `PRERENDERED` is the
  // list, so a page added there without an entry file to write into — or
  // whose bootstrap mounts by itself — is a red test rather than a page
  // rendered twice, once frozen at build time and once live.
  for (const { name, pages } of PRERENDERED) {
    // Both addresses a component answers at. A row whose English entry lost its
    // mount point fails the build, and the Bulgarian one beside it would have
    // gone on passing this while `/en/…` shipped an empty div.
    for (const page of pages) {
      const entry = read(...page);
      assert.ok(
        entry.includes(MOUNT_POINT),
        `${page.join("/")} no longer carries ${MOUNT_POINT} verbatim, so the ` +
          "prerender step has nowhere to write the page. The marker, the " +
          "injection and the mount target move together."
      );
    }
    assert.ok(MAINS[name], `${name} is prerendered and this test does not know its entry point`);
  }
  for (const bootstrap of [...Object.values(MAINS), "city-main.js"]) {
    const src = code(read("src", bootstrap));
    assert.match(
      src,
      /\b(?:swapIn\(|showPage\("\w+", )\w+/,
      `${bootstrap} never draws its page over the served one`
    );
    assert.doesNotMatch(
      src,
      /\bloadAll\b/,
      `${bootstrap} loads its files by itself, so it draws the page whichever of them came. ` +
        "`showPage` keeps the served one where that would leave holes."
    );
    assert.doesNotMatch(
      src,
      /\bmount\b/,
      `${bootstrap} mounts by itself. \`mount()\` appends, so the reader would get every ` +
        "heading twice, and whatever they had opened or typed would be gone."
    );
  }
  assert.match(code(read("src", "lib", "swap.js")), /replaceChildren\(\)[\s\S]*mount\(/);
});

test("a page is written without its comments, and with every space that parts two words", () => {
  assert.equal(
    withoutComments(
      "<head>\n  <!-- ours,\n  on two lines -->\n  <title>т</title>\n</head><p>от <!--[-->2,1<!--]--> на сто</p>"
    ),
    "<head>\n  <title>т</title>\n</head><p>от 2,1 на сто</p>"
  );
  // A marker that starts a line and has words after it, which is what Svelte
  // leaves of an expression that came out empty. It ends at its own `-->`, or
  // everything down to the next comment on a line of its own goes with it.
  assert.equal(
    withoutComments("а\n  <!--[-->дума<!--]-->\n<b>x</b>\n  <!-- ours -->\n<i>y</i>"),
    "а\n  дума\n<b>x</b>\n<i>y</i>"
  );
});

test("injecting the shell refuses a page it cannot place it in", () => {
  const page = `<body>${MOUNT_POINT}<noscript>x</noscript></body>`;
  assert.equal(
    injectPrerender(page, "<h1>Вярно</h1>"),
    '<body><div id="app"><h1>Вярно</h1></div><noscript>x</noscript></body>',
    "the shell has to land inside #app, where lib/swap.js empties it again"
  );

  // Prose, run through `String.replace`. `$&` and `$1` are capture references
  // there, so a replacement string would have spliced the mount point back
  // into the middle of the shell.
  assert.ok(injectPrerender(page, "a $& b $1 c").includes("a $& b $1 c"));

  assert.throws(
    () => injectPrerender("<body><div id=app></div></body>", "<h1>x</h1>"),
    /no <div id="app">/,
    "a build whose mount point moved returned the page unchanged instead of " +
      "failing. A prerender that quietly did nothing looks exactly like a " +
      "build that worked."
  );
});

test("a page preloads the payloads its bootstrap loads, and no others", () => {
  // The page a bootstrap hands `showPage`, read off its code. `fetchPayloads`
  // is the calculator's own call, and its page is a constant beside it.
  const calculator = code(read("src", "lib", "calculator.svelte.js"));
  const loadsOf = (bootstrap) => {
    const src = code(read("src", bootstrap));
    const direct = /\bshowPage\("(\w+)"/.exec(src);
    if (direct) return direct[1];
    if (!/\bfetchPayloads\(\)/.test(src)) return null;
    assert.match(calculator, /fetchPayloads = \(\) => arriving\(PAGE\)/);
    return /const PAGE = "(\w+)"/.exec(calculator)[1];
  };
  // A list that differs from the bootstrap's is worse than none: the page
  // downloads the preloaded files AND the ones it then asks for.
  for (const { name, loads } of PRERENDERED) {
    assert.equal(
      loads,
      loadsOf(MAINS[name]),
      `${name} preloads the payloads of ${JSON.stringify(loads)} while ${MAINS[name]} ` +
        `loads ${JSON.stringify(loadsOf(MAINS[name]))}`
    );
  }
  assert.equal(
    CITY_LOADS,
    loadsOf("city-main.js"),
    "the city pages preload another page's payloads"
  );
});

test("the payload preloads are the fetch's own request, after everything else in the head", () => {
  const head =
    '<head><link rel="stylesheet" href="/a.css"><script type="module" src="/m.js"></script></head>';
  const page = `<html>${head}<body>${MOUNT_POINT}</body></html>`;
  assert.equal(preloadPayloads(page, null, {}), page, "a page that loads nothing preloads nothing");

  const payloads = Object.fromEntries(
    payloadsFor("credit").map(({ key, file }) => [key, published(file)])
  );
  const stamps = payloadStamps(payloads);
  const out = preloadPayloads(page, "credit", stamps);
  const links = out.match(/<link rel="preload"[^>]*>/g) ?? [];
  assert.deepEqual(
    links.map((link) => /href="([^"]+)"/.exec(link)[1]),
    payloadsFor("credit").map((row) => `/data/published/${row.file}.json?v=${stamps[row.key]}`)
  );
  // Built again tomorrow, the same file is still the one a reader has.
  assert.deepEqual(
    payloadStamps({ ...payloads, credit: { ...payloads.credit, read_on: "2031-01-01" } }),
    stamps
  );
  // A figure that moved moves its file's address, and only that file's: Safari
  // answers an address it has preloaded before from memory, without asking.
  const moved = payloadStamps({ ...payloads, credit: { ...payloads.credit, as_of: "" } });
  assert.deepEqual(
    Object.keys(stamps).filter((key) => stamps[key] !== moved[key]),
    ["credit"]
  );
  for (const link of links) {
    // `data.js` asks with this link's own mode and credentials
    // (`verify_data_contracts.mjs`). A `crossorigin` changes both, and the
    // browser downloads the file a second time when the bundle asks.
    assert.match(link, /\bas="fetch"/);
    assert.doesNotMatch(link, /\bcrossorigin\b/);
    // How `data.js` finds the link. A link with nothing beyond `rel`, `as` and
    // `href` is also repeated by Cloudflare as a header, ahead of the styles.
    assert.match(link, /\bdata-payload="\w+"/);
  }
  // Last, so the stylesheets and the bundle are asked for first.
  assert.ok(out.indexOf(links[0]) > out.indexOf('src="/m.js"'));
  assert.ok(out.indexOf(links.at(-1)) < out.indexOf("</head>"));

  assert.throws(() => preloadPayloads("<body></body>", "credit", stamps), /no <\/head>/);
});

test("the crawler's copy is served in the language its entry declares", () => {
  // The pair is `<span class="l-bg">` beside `<span class="l-en">`, hidden one
  // way or the other by a rule in `tokens.css`. CSS reaches a browser and
  // Googlebot; an agent that fetches the HTML and strips the tags reads both
  // halves run together, and an agent that quotes a page is that consumer.
  const pair =
    '<p><span class="l-bg">Твоите числа.</span> <span class="l-en">Your numbers.</span></p>';
  assert.equal(
    dropOtherLanguages(pair, "bg"),
    '<p><span class="l-bg">Твоите числа.</span> </p>',
    "the served page carries the language its entry does not declare"
  );
  // Symmetric, because the class to drop is decided by the entry rather than
  // written into the step: an entry declaring `en` keeps the English.
  assert.equal(
    dropOtherLanguages(pair, "en"),
    '<p> <span class="l-en">Your numbers.</span></p>',
    "the step drops a fixed language instead of the one the entry does not declare"
  );
  // Untouched markup stays byte-identical. A stripper that reassembled the
  // whole page would be a second thing that can corrupt it.
  const plain = '<main class="how"><h1>Числата</h1></main>';
  assert.equal(dropOtherLanguages(plain, "bg"), plain);

  assert.throws(
    () => dropOtherLanguages(pair, "de"),
    /not a language this site is written in/,
    "stripping against a language nothing is authored in would empty the page"
  );
});

test("the language strip drops the tag it matched, at the depth it matched", () => {
  // Two elements away from being wrong, and neither reports itself.
  //
  // The container is a `<span>` in every case but one: `ExplainerBand.svelte`
  // writes the route to `/how/` as `<a class="how-more l-en" href="/how/">`, so
  // a `<span`-keyed stripper serves an English link on `/` and every other
  // assertion stays green.
  assert.equal(
    dropOtherLanguages('<p><a class="how-more l-en" href="/how/">More →</a></p>', "bg"),
    "<p></p>",
    "a language class on any tag but <span> survives the strip"
  );
  // And the scan counts opens and closes of that tag rather than running to
  // the first `</span>`. A non-greedy match closes on the CHILD's tag and
  // leaves the parent's closer behind, which a parser reads as content
  // escaping the element.
  assert.equal(
    dropOtherLanguages('<p><span class="l-en">a <span>b</span> c</span>!</p>', "bg"),
    "<p>!</p>",
    "a nested element of the same tag ends the scan early, leaving stray markup"
  );
  // `<b>` and `<a>` genuinely nest inside these spans — /legal/ carries
  // `<span class="l-en"><b>Terms:</b> Permits reproduction…</span>` — so the
  // scan must not stop at the first `</` either.
  assert.equal(
    dropOtherLanguages('<span class="l-en"><b>Terms:</b> Permits…</span><i>x</i>', "bg"),
    "<i>x</i>",
    "the scan stops at the first closing tag of any kind"
  );
  // A `.l-bg` inside a `.l-en` goes with its parent, which is what the CSS
  // does: `display: none` takes the subtree.
  assert.equal(
    dropOtherLanguages('<span class="l-en">x <span class="l-bg">y</span></span>z', "bg"),
    "z",
    "the dropped subtree is rescanned, so its own children are put back"
  );
});

test("the entry decides which language it is served in", () => {
  assert.equal(
    entryLang('<!doctype html>\n<html lang="bg" data-lang="bg" data-theme="light">'),
    "bg"
  );
  assert.equal(entryLang('<html data-lang="en">'), "en");
  // The attribute is what `tokens.css` hides a language by. An entry with none
  // leaves the step guessing, and a guess serves markup the stylesheet
  // disagrees with — half a page of `display: none`.
  assert.throws(() => entryLang('<html lang="bg">'), /data-lang=null/);
  assert.throws(() => entryLang('<html data-lang="">'), /data-lang=""/);
});

test("every entry declares a language the strip can be run against", () => {
  // The step reads this attribute off each built entry. An entry that lost it
  // fails the build rather than shipping a page in both languages again, and
  // this is the same fact checked without one.
  for (const { file } of ENTRIES) {
    const name = file.join("/");
    assert.ok(
      LANGS.includes(entryLang(read(...file))),
      `${name} declares no language on <html>, and the prerender reads that ` +
        "attribute to decide which half of every string a crawler is served"
    );
  }
});

test("every indexable entry opts into a full snippet, and the 404 into none", () => {
  // Bulgaria is in the EU, where Google truncates snippets and image previews
  // for publishers who have not asked otherwise — and that limit governs how
  // much of a page can appear in a result AND in an AI Overview. This site's
  // whole purpose is that a figure reaches a person with its source attached,
  // so a longer quotation of it is the outcome wanted rather than a leak.
  //
  // One loop over `ENTRIES`, not four assertions: a page added to the build
  // and left out of the opt-in is the one nobody notices, because everything
  // around it stays green.
  for (const { file, url } of ENTRIES) {
    const html = read(...file);
    const meta = /<meta name="robots" content="([^"]*)"/.exec(html)?.[1];
    if (url === "/404.html") {
      // The one entry that stays out, and it stays out both ways: `noindex`
      // and nothing else. A max-snippet directive on an error page asks for a
      // fuller preview of a result that should not exist.
      assert.equal(
        meta,
        "noindex",
        "404.html no longer carries a bare noindex — an indexed error page is " +
          "a search result that wastes a reader's click"
      );
      continue;
    }
    assert.ok(meta, `${file.join("/")} carries no robots meta, so the EU default truncates it`);
    for (const directive of ["index", "follow", "max-snippet:-1", "max-image-preview:large"]) {
      assert.ok(
        meta.includes(directive),
        `${file.join("/")}'s robots meta is "${meta}" and does not ask for ` +
          `${directive}. Without it the EU default decides how much of this ` +
          "page a result or an AI Overview may quote."
      );
    }
    assert.ok(
      !/\bnoindex\b/.test(meta),
      `${file.join("/")} is noindex. Every page in the sitemap is meant to be ` +
        "found, and /legal/ is the one ЗЕТ чл. 4 wants findable."
    );
  }
});

test("the dateModified slot is filled from a payload, never left in the page", () => {
  // The entries are static HTML with no templating, so the date a crawler
  // reads this site's freshness off is a token the build substitutes. The
  // failure the throw catches is the step running against an entry that lost
  // its slot: `replaceAll` on a string that is not there returns the page
  // unchanged and exits 0, which is a build that shipped no dateModified while
  // reporting success.
  assert.equal(
    fillDate('{"dateModified": "__DATA_LASTMOD__"}', "__DATA_LASTMOD__", "2026-08-02"),
    '{"dateModified": "2026-08-02"}'
  );
  assert.throws(
    () => fillDate('{"name": "Вярно"}', "__DATA_LASTMOD__", "2026-08-02"),
    /no __DATA_LASTMOD__ in the built entry/,
    "an entry with no slot was rewritten unchanged, so the page ships without " +
      "the field and the build reports success"
  );
  // And a date nothing decided is refused rather than invented. `newestAsOf`
  // returns null when no payload carries a readable `as_of`, and a page
  // stating it changed on "null" is worse than one stating nothing.
  for (const bad of [null, "", "soon", "2026-08"]) {
    assert.throws(
      () => fillDate('{"dateModified": "__DATA_LASTMOD__"}', "__DATA_LASTMOD__", bad),
      /is not an ISO day/,
      `${JSON.stringify(bad)} reached the served page as this site's freshness`
    );
  }
});

test("a year in a title is a slot a payload fills", () => {
  // The title a search result shows names the law or the figures the page opens
  // on, and those move by themselves. Typed into the entry, the year outlives
  // the payload that changed it; filled from the build's clock, it names what
  // the payload does not hold yet.
  const payloads = Object.fromEntries(PAYLOADS.map(({ key, file }) => [key, published(file)]));
  for (const { page, year } of YEARED) {
    const html = read(page.join("/"));
    const title = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "";
    assert.ok(title.includes(YEAR_SLOT), `${page.join("/")} types its year: ${title}`);
    assert.match(String(year(payloads)), /^20\d{2}$/, `${page.join("/")} has no year to name`);
  }
  const yeared = YEARED.map(({ page }) => page.join("/"));
  for (const entry of ENTRIES) {
    const file = entry.file.join("/");
    const title = /<title>([^<]*)<\/title>/.exec(read(...entry.file))?.[1] ?? "";
    assert.ok(!/\b20\d{2}\b/.test(title), `${file} carries a literal year: ${title}`);
    assert.equal(title.includes(YEAR_SLOT), yeared.includes(file), `${file} and YEARED disagree`);
  }
  assert.equal(fillYear(`<title>x ${YEAR_SLOT}</title>`, YEAR_SLOT, 2026), "<title>x 2026</title>");
  assert.throws(() => fillYear("<title>x</title>", YEAR_SLOT, 2026), /no __PAGE_YEAR__/);
  for (const bad of [null, undefined, "", "26", "2026-08-01"]) {
    assert.throws(() => fillYear(YEAR_SLOT, YEAR_SLOT, bad), /is not a year/);
  }
});

test("the 404 page is noindex and routes back to the calculator", () => {
  const html = read("404.html");
  assert.match(
    html,
    /<meta name="robots" content="noindex"\s*\/?>/,
    "the 404 page is indexable — search engines will list it as a result"
  );
  const svelte = read("src", "NotFound.svelte");
  assert.match(
    svelte,
    /href="\/"/,
    "the 404 page has no link back to the calculator, which is the only thing " +
      "a person who landed there wants"
  );
  assert.match(
    svelte,
    /SiteFooter/,
    "the 404 page drops the footer, so it loses the upstream attribution and " +
      "the legal links every page carries"
  );
});

test("the legal page is canonical, describable and not noindex", () => {
  const html = read("legal", "index.html");
  assert.match(
    html,
    /<link rel="canonical" href="https:\/\/vyarno\.bg\/legal\/"\s*\/?>/,
    "the legal page has no canonical URL"
  );
  assert.ok(
    !/name="robots"[^>]*noindex/.test(html),
    "the legal page is noindex. ЗЕТ чл. 4 wants the provider's identity " +
      "permanently and directly accessible, and a page nobody can find is not " +
      "accessible."
  );
  assert.match(html, /<meta\s+name="description"/, "the legal page has no description");
});

// ---------------------------------------------------------------------------
// The deploy: `_headers` and the host that reads it
// ---------------------------------------------------------------------------
//
// Nothing guarded these until now, and they are the mechanism behind two
// user-facing claims rather than a hosting detail: the CSP's origin list is
// what makes "these are the only two addresses your browser reaches" true
// rather than intended (the privacy notice says so in as many words), and the
// two cache lifetimes are what make a refresh reach people the same day.

const HEADERS = read("public", "_headers");

/** The directives inside a `_headers` rule block, keyed by path pattern. */
function headerBlocks(src) {
  const blocks = {};
  let current = null;
  for (const raw of src.split("\n")) {
    if (!raw.trim() || raw.trim().startsWith("#")) continue;
    if (!/^\s/.test(raw)) {
      current = raw.trim();
      blocks[current] = [];
    } else if (current) {
      blocks[current].push(raw.trim());
    }
  }
  return blocks;
}

test("every page names the map of the site for an agent, and the map is there", () => {
  const link = headerBlocks(HEADERS)["/*"].find((line) => line.startsWith("Link:"));
  const [, path, rel] = /^Link: <([^>]+)>; rel="([^"]+)"/.exec(link ?? "") ?? [];
  assert.equal(rel, "describedby", "no page says where llms.txt is");
  assert.ok(existsSync(site("public", path)), `every page points an agent at ${path}, a 404`);
});

test("the CSP still forbids everything the privacy notice says it forbids", () => {
  const csp = /^\s*Content-Security-Policy:\s*(.+)$/m.exec(HEADERS)?.[1] ?? "";
  assert.ok(csp, "there is no Content-Security-Policy in _headers at all");

  // Parsed into name → value and compared EXACTLY. A substring check passes
  // for `connect-src 'self' https://api.example.com`, which is the precise
  // widening this test exists to refuse: `'self'` alone is the claim, and one
  // extra origin quietly ends it.
  const directives = Object.fromEntries(
    csp
      .split(";")
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => {
        const [name, ...value] = d.split(/\s+/);
        return [name, value.join(" ")];
      })
  );

  const required = {
    // Both lists are literals, so an origin added here and in the module that
    // wants it still has to be argued against this file.
    "connect-src": [
      "'self'",
      "the browser could call an origin the privacy notice does not name. It " +
        "names one, ours, and this directive is the only thing keeping the " +
        "list closed. Whatever answers at request time lives on our own " +
        "origin, as the visit counter does, so this line never has to grow.",
    ],
    "script-src": [
      "'self'",
      "a script from somebody else's address could load — a pixel, a tag " +
        "manager, a measurer. Widening it is a decision, not a typo, and the " +
        "notice section it would falsify has to change in the same release.",
    ],
    "frame-ancestors": [
      "'none'",
      "the calculator becomes embeddable by anyone. When the embed cards land " +
        "they get their OWN /embed/* block; this one stays restrictive.",
    ],
    "form-action": ["'none'", "there is no form, and a count is sent by `fetch`."],
    "object-src": ["'none'", "plugin content becomes loadable."],
    "default-src": ["'self'", "anything not covered above falls back to open."],
    "font-src": [
      "'self'",
      "the fonts could come from a third-party network. They are self-hosted " +
        "on purpose (docs/principles.md §Identity: no Google Fonts, no " +
        "third-party CSS) and the privacy notice says so — a font request " +
        "is a request.",
    ],
    "base-uri": ["'self'", "an injected <base> could re-point every relative URL."],
    "img-src": [
      "'self' data:",
      "images could be loaded from anywhere, which is a tracking pixel with " +
        "extra steps — and a pixel is how a measurer nobody declared would " +
        "arrive. The visit counter posts with `fetch` and needs nothing here. " +
        "`data:` is for the inline SVG.",
    ],
    "style-src": [
      "'self' 'unsafe-inline'",
      "a stylesheet could be fetched from any https origin, and a stylesheet " +
        "is a request that leaves the reader's browser while the privacy " +
        "notice says none does — `@font-face`, `url()` and `image-set()` all " +
        "fetch. `'unsafe-inline'` is here because Svelte writes style " +
        "attributes and for no other reason; it buys a third party nothing " +
        "while the origin list stays `'self'`.",
    ],
  };
  // Every directive the header declares has to be one this test knows the
  // value of. Nine of the ten were listed and `style-src` was not, so widening
  // it was a change no assertion in the repository could see — and the same
  // hole opens again the moment a tenth directive is added. Naming a directive
  // here is the decision; leaving it out is not an option the check offers.
  assert.deepEqual(
    Object.keys(directives)
      .filter((name) => !(name in required))
      .sort(),
    [],
    "the CSP declares directives this test states no expected value for, so " +
      "they can be widened without anything going red. Add each to `required` " +
      "with the sentence saying what it is holding."
  );
  for (const [name, [value, why]] of Object.entries(required)) {
    assert.equal(
      directives[name],
      value,
      `the CSP's ${name} is now ${JSON.stringify(directives[name])} instead of ` +
        `${JSON.stringify(value)} — ${why}`
    );
  }
  assert.ok(
    !/script-src[^;]*'unsafe-inline'/.test(csp),
    "the CSP now allows inline SCRIPT. `style-src` needs 'unsafe-inline' " +
      "because Svelte writes style attributes; script never does, and this is " +
      "the single most valuable line in the file."
  );
  assert.ok(!/script-src[^;]*'unsafe-eval'/.test(csp), "the CSP now allows eval in script-src.");
});

test("the two cache lifetimes that ship stale numbers if reversed", () => {
  const blocks = headerBlocks(HEADERS);
  const data = (blocks["/data/published/*"] ?? []).join(" ");
  assert.ok(
    /max-age=0\b/.test(data) && /must-revalidate/.test(data),
    "/data/published/* is no longer revalidated on every use. It is the whole " +
      "product and a refresh has to reach people the same day it lands."
  );
  assert.ok(
    !/immutable/.test(data),
    "/data/published/* is marked immutable — the numbers change, that is the point."
  );
  for (const { url } of ENTRIES) {
    const rule = (blocks[url] ?? []).join(" ");
    assert.match(
      rule,
      /max-age=0/,
      `${url} is not served with max-age=0. A hard-cached entry point keeps ` +
        "loading a bundle whose hashed assets no longer exist — a blank page " +
        "for anyone who visited before the last deploy. The served page has the " +
        "published figures in it, so a cached one outlives its data too."
    );
  }
  assert.match(
    (blocks["/assets/*"] ?? []).join(" "),
    /immutable/,
    "/assets/* is no longer immutable, so the hashed bundle is re-fetched on " +
      "every visit for no reason."
  );
});

/** Every `.txt` under `public/`, as the URL path it is served at. */
function servedTextFiles(dir = site("public"), urlPrefix = "") {
  const found = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) found.push(...servedTextFiles(full, `${urlPrefix}/${name}`));
    else if (name.endsWith(".txt")) found.push({ url: `${urlPrefix}/${name}`, full });
  }
  return found;
}

test("every .txt the site serves declares the charset its Cyrillic needs", () => {
  // A rule over the collection rather than three named files: robots.txt,
  // llms.txt and security.txt all carry Cyrillic today, and the next one added
  // will too — the publisher names and the attribution line are a licence
  // condition and are not translated.
  //
  // `text/plain` with no charset is decoded with the browser's own default,
  // which in Bulgaria is windows-1251, so «Данни от Евростат» arrives as
  // «Р”Р°РЅРЅРё РѕС‚ Р•РІСЂРѕСЃС‚Р°С‚». The bytes on disk are correct UTF-8
  // throughout, which is why nothing else here can see it: the file is right
  // and the RESPONSE is wrong. This checks the declaration;
  // `check-live-headers.mjs` checks that the origin actually sends it.
  const blocks = headerBlocks(HEADERS);
  const files = servedTextFiles();
  assert.ok(files.length > 0, "no .txt found under public/ — this test just stopped checking");
  let checked = 0;
  for (const { url, full } of files) {
    if (!/[\u0080-\uffff]/.test(readFileSync(full, "utf-8"))) continue;
    checked += 1;
    assert.match(
      (blocks[url] ?? []).join(" "),
      /Content-Type:\s*text\/plain;\s*charset=utf-8/i,
      `${url} carries non-ASCII and _headers gives it no charset. Served as ` +
        "bare text/plain a browser falls back to its own default — " +
        "windows-1251 here — and every Cyrillic line renders as mojibake."
    );
  }
  assert.ok(
    checked > 0,
    "no served .txt carries non-ASCII any more, so this test passed without " +
      "checking anything. Delete it, or find where the Cyrillic went."
  );
});

test("every page names its language's feed, and the feed is served as Atom", () => {
  // A feed client finds a feed from whatever page its reader is on, through
  // this one link; a page without it, or one naming the other language's
  // feed, offers nothing or the wrong tree and no page looks any different.
  // The city templates are not entries, so they are named beside `ENTRIES`.
  const pages = [...ENTRIES.map(({ file }) => file), ...Object.values(CITY_TEMPLATES)];
  for (const file of pages) {
    const html = read(...file);
    const lang = entryLang(html);
    const feeds = [...html.matchAll(/<link\s[^>]*type="application\/atom\+xml"[^>]*>/g)];
    const where = file.join("/");
    assert.equal(feeds.length, 1, `${where} names ${feeds.length} feeds, not one`);
    const attr = (name) => new RegExp(`${name}="([^"]*)"`).exec(feeds[0][0])?.[1];
    assert.equal(attr("rel"), "alternate", where);
    assert.equal(attr("href"), feedUrl(lang), `${where} names another feed than its language's`);
    assert.equal(attr("title"), COPY.calFeedTitle[lang], `${where} titles the feed differently`);
  }
  const blocks = headerBlocks(HEADERS);
  for (const lang of LANGS) {
    const rule = (blocks[langHref(FEED, lang)] ?? []).join(" ");
    assert.match(
      rule,
      /Content-Type:\s*application\/atom\+xml;\s*charset=utf-8/i,
      `${langHref(FEED, lang)} has no Atom type in _headers, so the host guesses one ` +
        "from `.xml` and the Cyrillic in it is decoded by whatever a client defaults to"
    );
    assert.match(rule, /max-age=3600\b/, `${langHref(FEED, lang)} is not cached for an hour`);
  }
});

test("the build writes the directory that gets published", () => {
  // `dist/` is the whole deliverable: whatever serves this site copies that
  // directory and nothing else. The failure this prevents is vite's output
  // directory drifting from the name every other script and every hosting
  // config uses, until a release publishes an empty directory with everything
  // green.
  assert.match(
    read("vite.config.js"),
    /outDir:\s*["']dist["']/,
    "vite no longer builds to dist/, which is the directory that gets published."
  );
});

test("every HTML entry carries a <noscript> with the upstream attribution", () => {
  // The calculator renders client-side, so with JavaScript off the body is
  // empty. Two things then go missing that must not: any explanation of what
  // the reader is looking at, and the footer attribution «Данни от Евростат /
  // ЕЦБ / НСИ / БНБ / имот.bg» — a licence condition of several upstreams that
  // has to appear on every page and otherwise renders only from the JS bundle.
  // The <noscript> is where both live for a reader (or crawler) without scripts.
  const ATTRIBUTION = "Данни от Евростат / ЕЦБ / НСИ / БНБ / имот.bg";
  for (const { file: parts } of ENTRIES) {
    const html = read(...parts);
    const name = parts.join("/");
    assert.match(
      html,
      /<noscript>/,
      `${name} has no <noscript> — a reader with JavaScript off gets a blank page.`
    );
    assert.ok(
      html.includes(ATTRIBUTION),
      `${name}'s <noscript> does not carry the upstream attribution, which is a ` +
        "licence condition on every page and renders only from the bundle otherwise."
    );
  }
});

test("every drawing of the mark joins the two bars with one unbroken rule", () => {
  // The mark is drawn three times: here, on the page, and in `make_icons.py`. Drawings drift, and this brand has
  // a fourth copy nobody can re-render: the Facebook profile picture, uploaded
  // once and cropped round by Facebook. The rule joining the bars is what
  // drifted before — dashed in one place, missing in another, solid in the
  // picture a stranger meets the brand through.
  //
  // The generator is not read here: its output is a committed PNG, so a mark
  // that moved shows up in the diff as pixels a reviewer can look at.
  const DRAWINGS = [
    ["public", "favicon.svg"],
    ["src", "lib", "Mark.svelte"],
  ];
  for (const parts of DRAWINGS) {
    const svg = read(...parts).match(/<svg[\s\S]*?<\/svg>/)?.[0];
    const name = parts.join("/");
    assert.ok(svg, `${name} draws no <svg> at all`);
    assert.equal(
      (svg.match(/<path/g) ?? []).length,
      1,
      `${name} does not draw exactly one rule between the mark's two bars`
    );
    assert.doesNotMatch(
      svg,
      /stroke-dasharray/,
      `${name} dashes the rule. It is solid on the Facebook profile picture, ` +
        "which is the one copy of this mark we cannot re-render."
    );
  }
});

test("a live site behind main is reported once a deploy has had its hour", () => {
  const head = "6e54416aa0f3c1d2b4e5f60718293a4b5c6d7e8f";
  const headAt = new Date("2026-12-20T09:00:00Z");
  const after = (minutes) => new Date(headAt.getTime() + minutes * 60000);
  const published = { hicp_headline: "2026-12-17", mortgage: "2026-12-03" };
  const behind = {
    commit: "9836869",
    built_at: "2026-12-10T08:52:24Z",
    data: { payloads: { hicp_headline: "2026-11-18", mortgage: "2026-12-03" } },
  };
  const ask = (live, now) => deployVerdict({ live, head, headAt, now, published });

  assert.equal(ask({ ...behind, commit: "6e54416" }, after(600)).ok, true);
  // The build is still running: the check must not report the deploy it is watching.
  assert.equal(ask(behind, after(DEPLOY_GRACE_MINUTES)).ok, true);

  const late = ask(behind, after(DEPLOY_GRACE_MINUTES + 1));
  assert.equal(late.ok, false);
  const said = late.lines.join("\n");
  assert.match(said, /9836869.*6e54416/s, "names the live commit and main's");
  assert.match(said, /hicp_headline: live 2026-11-18, main 2026-12-17/);
  assert.doesNotMatch(said, /mortgage/, "a payload that is live is not listed as behind");

  // A build that could not name its commit proves nothing about what is live.
  for (const live of [null, {}, { commit: "unknown" }]) {
    assert.equal(ask(live, after(600)).ok, false, JSON.stringify(live));
  }
});

test("what the edge adds to a page is found, and names the switch behind it", () => {
  const built =
    '<script type="application/ld+json">{"@type":"WebSite"}</script>' +
    '<script type="module" crossorigin src="/assets/main-CGnchkay.js"></script>' +
    '<a href="mailto:contact@vyarno.bg">contact</a>';
  assert.deepEqual(foreignMarkup(built), []);

  const added = {
    "Web Analytics":
      "<script defer src='https://static.cloudflareinsights.com/beacon.min.js'></script>",
    "JavaScript Detections":
      "<script>(function(){var u='/cdn-cgi/challenge-platform/scripts/jsd/main.js';})();</script>",
    "Email Address Obfuscation": '<a href="/cdn-cgi/l/email-protection#a1b2">[email]</a>',
  };
  for (const [feature, markup] of Object.entries(added)) {
    const found = foreignMarkup(built + markup);
    assert.equal(found.length, 1, `${feature}: ${found}`);
    assert.match(edgeSwitch(found[0]) ?? "", new RegExp(feature), found[0]);
  }

  // Reported all the same, and with no switch claimed for it: a script nobody
  // recognises is not evidence for a feature somebody happens to know the name of.
  const unknown = foreignMarkup(built + "<script>track()</script>");
  assert.equal(unknown.length, 1);
  assert.equal(edgeSwitch(unknown[0]), null);
});

test("the home page names the site, once, for the line above a search result", () => {
  // Google takes a result's site name from a WebSite node on the domain's home
  // page and from nowhere else. Missing, the result is labelled «vyarno.bg»;
  // on another entry, or naming another address, it is ignored. No `license`
  // on it either: `verify_legal.mjs` walks every node for that.
  const nodes = (file) =>
    [...read(...file).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .map(([, body]) => JSON.parse(body))
      .filter((node) => node["@type"] === "WebSite");
  const [site] = nodes(["index.html"]);
  assert.ok(site, "index.html carries no WebSite node");
  assert.equal(site.url, `${ORIGIN}/`);
  assert.equal(site.name, "Вярно");
  for (const file of [
    "how",
    "market",
    "credit",
    "salary",
    "obezshteteniya",
    "sdelka",
    "naem-ili-pokupka",
    "kvadrati",
    "ceni",
    "evropa",
    "inflacia",
    "za-decata",
    "honorar",
    "legal",
    "support",
    "vsichko",
    "kalendar",
    "posetiteli",
  ].flatMap((p) => [
    [p, "index.html"],
    ["en", p, "index.html"],
  ])) {
    assert.equal(nodes(file).length, 0, `${file.join("/")} carries a second WebSite node`);
  }
});

test("a page's title is one string, in the entry and in the bundle that replaces it", () => {
  // Four components set document.title from COPY once they mount, so a
  // crawler that runs the bundle reads COPY and one that does not reads the
  // entry. Edited in one place only, the page has two titles and the search
  // result shows whichever crawler came last. og:title is what a shared link
  // shows, and it is held to the same string.
  const tag = (html, re) => re.exec(html)?.[1]?.replaceAll("&amp;", "&");
  for (const [key, page] of [
    ["title", []],
    ["howTitle", ["how"]],
    ["marketTitle", ["market"]],
    ["salTitle", ["salary"]],
    ["benTitle", ["obezshteteniya"]],
    ["tbkTitle", ["za-decata"]],
    ["ctrTitle", ["honorar"]],
  ]) {
    for (const lang of ["bg", "en"]) {
      const file = [...(lang === "en" ? ["en"] : []), ...page, "index.html"];
      const html = read(...file);
      const label = file.join("/");
      // The entry carries the build's slot where COPY carries the component's.
      const want = COPY[key][lang].replace("{year}", YEAR_SLOT);
      assert.equal(tag(html, /<title>([^<]*)<\/title>/), want, `${label} vs COPY.${key}`);
      assert.equal(
        tag(html, /property="og:title"\s+content="([^"]*)"/),
        want,
        `${label}'s og:title is not its title`
      );
    }
  }
});

test("the deploy check wants a year of HSTS on this host only", () => {
  // The edge sends this header, so `check-live-headers.mjs` is the only thing
  // that reads it, and a rule that is never run against a known bad value is
  // a rule nobody knows works. The month the edge sent on 2026-12-20 is the
  // first case.
  assert.deepEqual(hstsProblems(`max-age=${HSTS_MIN_AGE}`), []);
  assert.deepEqual(hstsProblems("max-age=63072000"), []);
  assert.equal(hstsProblems("max-age=2592000").length, 1, "a month passed");
  assert.equal(hstsProblems(null).length, 1, "no header passed");
  assert.equal(hstsProblems(`max-age=${HSTS_MIN_AGE}; includeSubDomains`).length, 1);
  assert.equal(hstsProblems(`max-age=${HSTS_MIN_AGE}; preload`).length, 1);
  // Two headers, edge and origin, arrive joined into one value.
  assert.ok(hstsProblems(`max-age=${HSTS_MIN_AGE}, max-age=2592000`).length >= 1);
  // And `_headers` keeps out of it, for the reason its header comment gives.
  assert.doesNotMatch(
    read("public", "_headers").replace(/^\s*#.*$/gm, ""),
    /strict-transport-security/i,
    "_headers declares HSTS while the edge sends its own: two answers"
  );
});

// ---------------------------------------------------------------------------
// the city pages, one per row of city_price.json
// ---------------------------------------------------------------------------

/** The payloads a city page reads, as the build hands them to the head. */
const CITY_PAYLOADS = Object.fromEntries(PAYLOADS.map(({ key, file }) => [key, published(file)]));

test("every city page's head names its city, itself and its twin", () => {
  // The pages are not entries, so `ENTRIES` above never sees them: these are
  // the same rules, held over the template filled for every city the payload
  // carries, which is exactly what the build writes.
  const pages = cityPagePaths(CITY_PAYLOADS.cityPrice);
  assert.ok(pages.length >= 2, "city_price.json yields no city pages to check");
  const heads = new Map();
  for (const { code, lang, page } of pages) {
    const html = fillCityHead(read(...CITY_TEMPLATES[lang]), CITY_PAYLOADS, code, lang);
    const where = page.join("/");
    const url = `${ORIGIN}/${page.slice(0, -1).join("/")}/`;
    const head = html.slice(0, html.indexOf("</head>"));
    for (const [what, pattern] of [
      ["<title>", /<title[\s>]/g],
      ['<meta name="description">', /<meta[^>]+name="description"/g],
    ]) {
      assert.equal((head.match(pattern) ?? []).length, 1, `${where} carries not one ${what}`);
    }
    const { alternates, canonicals } = headLinks(html);
    assert.deepEqual(canonicals, [url], `${where} is not canonical at its own address`);
    assert.deepEqual(Object.keys(alternates).sort(), ["bg", "en", "x-default"], where);
    assert.equal(alternates[lang], url, `${where} does not name itself among its alternates`);
    assert.equal(alternates["x-default"], alternates.bg, `${where}'s x-default is not BG`);
    heads.set(url, alternates);

    // The entry's title and the bundle's are one string (docs/seo.md), and the
    // unfurl is that title, this address and the summary with no figure in it.
    const title = /<title>([^<]*)<\/title>/.exec(html)[1].replaceAll("&amp;", "&");
    assert.equal(title, cityHead(cityPage(CITY_PAYLOADS, code, ""), lang).title, where);
    const meta = metaTags(html);
    assert.equal(
      meta["og:title"],
      title.replace(/\s+/g, " "),
      `${where}'s og:title is not its title`
    );
    assert.equal(meta["og:url"], url, `${where} unfurls under another address`);
    assert.doesNotMatch(meta["og:description"], /\d/, `${where}'s unfurl carries a figure (P4)`);
    assert.match(meta.description, /\d{4}/, `${where}'s description names no date`);
    assert.equal(/\.en\.png$/.test(meta["og:image"]), lang === "en", `${where}'s card`);
    assert.match(meta.robots, /max-snippet:-1/, `${where} leaves the snippet to the EU default`);

    assert.ok(html.includes(MOUNT_POINT), `${where} has nowhere to put the page`);
    assert.equal(entryLang(html), lang, `${where} declares another language`);
    assert.ok(
      /<noscript>[\s\S]*Данни от Евростат \/ ЕЦБ \/ НСИ \/ БНБ \/ имот\.bg[\s\S]*<\/noscript>/.test(
        html
      ),
      `${where}'s <noscript> lost the upstream attribution`
    );
    const [ld, crumbs] = [
      ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
    ].map(([, body]) => JSON.parse(body));
    assert.equal(ld.url, url, `${where}'s JSON-LD names another page`);
    assert.equal(ld.license, undefined, `${where} states a licence over the publishers' figures`);
    assert.ok(ld.isPartOf?.license, `${where}'s application lost its licence`);
    // The path a result shows: the cross-city page, then this one, one language.
    assert.equal(crumbs?.["@type"], "BreadcrumbList", `${where} gives a result no path`);
    assert.deepEqual(
      crumbs.itemListElement.map((c) => [c.position, c.item]),
      [
        [1, url.replace(`${code}/`, "")],
        [2, url],
      ],
      where
    );
    assert.ok(title.includes(crumbs.itemListElement[1].name), `${where} names another city`);
  }
  for (const [url, set] of heads) {
    for (const tag of ["bg", "en"]) {
      assert.deepEqual(heads.get(set[tag]), set, `${url} and ${set[tag]} are not one pair`);
    }
  }
});

test("a city template that loses a slot fails the build, not the page", () => {
  const html = read(...CITY_TEMPLATES.bg);
  const first = cityPagePaths(CITY_PAYLOADS.cityPrice)[0].code;
  assert.throws(
    () => fillCityHead(html.replace("__CITY_SUMMARY__", ""), CITY_PAYLOADS, first, "bg"),
    /no __CITY_SUMMARY__/
  );
  assert.throws(
    () => fillCityHead(`${html}__CITY_NEW__`, CITY_PAYLOADS, first, "bg"),
    /__CITY_NEW__ is in the template/
  );
  assert.throws(() => fillCityHead(html, CITY_PAYLOADS, "atlantis", "bg"), /no price/);
});

test("every city page is in the sitemap, in both trees, dated by what it reads", () => {
  const pages = citySitemapPages(CITY_PAYLOADS);
  const codes = CITY_PAYLOADS.cityPrice.cities.map((c) => c.code).sort();
  assert.deepEqual(
    pages.map((p) => p.loc).sort(),
    codes.flatMap((c) => [`/market/${c}/`, `/en/market/${c}/`]).sort(),
    "the sitemap and the payload disagree about which cities have a page"
  );
  const lastmod = dataLastmod("city", CITY_PAYLOADS);
  assert.match(lastmod, /^\d{4}-\d{2}-\d{2}$/);
  for (const page of pages) assert.equal(page.lastmod, lastmod, page.loc);
});

test("a city page is revalidated like every page that carries figures", () => {
  const blocks = headerBlocks(HEADERS);
  for (const rule of [
    "/market/:city/",
    "/market/:city/index.html",
    "/en/market/:city/",
    "/en/market/:city/index.html",
  ]) {
    assert.match(
      (blocks[rule] ?? []).join(" "),
      /max-age=0\b.*must-revalidate|must-revalidate.*max-age=0\b/,
      `_headers has no revalidating rule for ${rule}, so a city's prices can be served from a cache after a refresh`
    );
  }
});

test("every other spelling of a city is one hop to a page the build makes, in both trees", () => {
  // A path is имот.bg's slug, and a reader types the Latin spelling they know:
  // `/market/sofia/` was a 404 while `/market/sofiya/` served. A rule whose
  // target is no page trades that 404 for a redirect to one, and an alias that
  // is itself a code shadows the city it names.
  const rules = read("public", "_redirects")
    .split("\n")
    .filter((line) => line.trim() && !line.startsWith("#"))
    .map((line) => line.trim().split(/\s+/));
  const built = new Map(cityPagePaths(CITY_PAYLOADS.cityPrice).map((p) => [p.code, true]));
  const forms = new Map();
  for (const [from, to, status, ...rest] of rules) {
    assert.deepEqual(rest, [], `${from}: more on the line than a source, a target and a status`);
    assert.equal(status, "301", `${from} answers ${status}, so the spelling is not moved for good`);
    const source = /^(\/en)?\/market\/([a-z][a-z-]*)\/?$/.exec(from);
    const target = /^(\/en)?\/market\/([a-z][a-z-]*)\/$/.exec(to ?? "");
    assert.ok(source && target, `${from} → ${to} is not one city address to another`);
    assert.equal(source[1], target[1], `${from} → ${to} crosses from one language to the other`);
    assert.ok(built.has(target[2]), `${from} → ${to}, and the build makes no page there`);
    assert.ok(!built.has(source[2]), `${from} is itself a city's page, and the rule hides it`);
    const seen = forms.get(source[2]) ?? new Set();
    forms.set(source[2], seen.add(`${from} ${to}`));
  }
  assert.ok(forms.has("sofia"), "/market/sofia/, the spelling found 404ing, is not redirected");
  for (const [alias, seen] of forms) {
    // With and without the slash, in both trees, to one city.
    assert.equal(seen.size, 4, `${alias} is redirected from ${seen.size} of its four addresses`);
    assert.equal(
      new Set([...seen].map((rule) => rule.split(" ")[1].replace(/^\/en/, ""))).size,
      1,
      `${alias} goes to more than one city`
    );
  }
});
