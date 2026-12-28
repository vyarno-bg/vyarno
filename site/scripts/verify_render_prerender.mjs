/**
 * The prerendered pages — the built HTML as a crawler reads it.
 *
 * `scripts/prerender.mjs` renders every indexable entry on the server at build
 * time, so each page carries its prose — and, on the two that read payloads,
 * the country's figures — before the bundle runs. The assertions here hold the
 * rule from both sides — what has to be there, and what may never be — and they
 * need the build rather than a browser. That the pages still work once the
 * bundle replaces them is a browser test and lives in the suites beside this
 * one.
 *
 * **The rule is that a payload may decide a prerendered figure, and neither
 * the reader nor the clock may.** The wider version — refuse every figure a
 * payload decides, because a number frozen at build time is a second source of
 * truth for one P3 and P4 govern — is the one that suggests itself, and the
 * build's own order is what makes it wrong: `package.json`'s `build` runs
 * `vite build`, then `prerender.mjs`, then `copy-data.mjs`, which copies the
 * same `data/published/*.json` the prerender just read into
 * `dist/data/published/` for the bundle to fetch. One build, one set of files,
 * both ends. What these tests still refuse is what no payload decides: the
 * calculator's output belongs to the reader (P7 — the EUR 900 is a
 * placeholder, not a survey figure), and the freshness verdict belongs to
 * their clock.
 *
 * **The served copy is in one language, and the assertions below read the one
 * each entry declares.** Every string is authored as a `.l-bg` / `.l-en` pair
 * and `tokens.css` hides one of them, which is a CSS rule and so reaches a
 * browser and Googlebot and no agent that strips tags. A `COPY` entry that lost
 * a language is caught by `verify_copy.mjs` §"every COPY entry ships both
 * languages, non-empty", over the whole collection rather than over the
 * handful a page happens to print; a language rendering BLANK is caught in a
 * browser, where both halves are in the DOM — `verify_render_country.mjs`
 * walks every `.l-bg` and `.l-en` on `/how/` for empty text, and
 * `verify_render_results.mjs` does the same over the results card. Neither of
 * those reads `dist/`, so what the crawler's copy carries is decided here and
 * nowhere else.
 *
 * `COPY` is imported rather than quoted, so this checks the rule (the page
 * carries its own copy) instead of pinning sentences that can be rewritten for
 * a good reason tomorrow. The FIGURES are read back out of the payloads in
 * `dist/`, for the same reason: the assertion is that the served HTML agrees
 * with the JSON shipped beside it, not that it says 4.1%.
 *
 * **What a string in this file proves is that it was SERVED, never that it is
 * on screen.** The upstream attribution is the case that matters — it is a
 * licence condition — and a `display: none` on the rule that carries it leaves
 * every `includes(attribution(lang))` below green while nobody reads it.
 * `verify_render_shell.mjs` §"the upstream attribution is on screen, in the
 * language the page serves" is the other half, in a browser.
 *
 * This is the one render suite that opens NO browser — it reads `dist/` off
 * disk, which is why it imports `render-dist.mjs` rather than the harness.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
// The page dates a figure with this, so an assertion about what a crawler
// reads has to write the month the same way rather than approximating it.
import { periodLong } from "../src/lib/format.js";
// The two documentary pages assemble their prose from these rather than from a
// payload, so the assertions below read the same constants the page renders —
// the rule being checked is that the page carries its own copy, not that it
// still says any particular sentence.
import { DOCS } from "../src/lib/legal.js";
import { SUPPORT_COPY } from "../src/lib/support.js";
import { PAYLOADS, payloadsFor } from "../src/lib/payloads.js";
import { cityRow, SOFIA_CITY_CODE } from "../src/lib/view/region.js";
import { inflationYear } from "../src/lib/view/country.js";
import { marketCityPrices } from "../src/lib/view/market.js";
import { creditGlance } from "../src/lib/view/credit.js";
import { priceList } from "../src/lib/view/prices.js";
// The date a crawler reads off the JSON-LD is the same value the sitemap's
// <lastmod> carries, so the assertion computes it the same way rather than
// restating the rule.
import { LEGAL_LASTMOD, dataLastmod } from "./gen-sitemap.mjs";
import { CITY_LOADS, PRERENDERED, payloadStamps, readPayloads } from "./prerender.mjs";
import { cityPagePaths } from "./city-pages.mjs";
import { cityHead, cityPage } from "../src/lib/view/city.js";
import { euro } from "../src/lib/format.js";
import { published } from "./published-payload.mjs";
import { dateLong } from "../src/lib/format.js";
import { payrollNotice, payrollShown } from "../src/lib/view/payroll.js";
import { ALSO, DIRECTORY, TOOLS } from "../src/lib/nav.js";
import { langHref } from "../src/lib/stores.js";
import { COPY, DIST, attribution, needsBuild, servedText, shipped, t } from "./render-dist.mjs";

/**
 * The smallest `#app` this build could plausibly have written a page into.
 *
 * A round number, and it is a floor rather than a measurement: the smallest
 * page here is `/support/` and it runs to tens of kilobytes, so anything near
 * this is a mount point plus a stray attribute. What it catches is the
 * prerender writing SOMETHING and writing nothing useful, which the substring
 * assertions below cannot distinguish from a page that lost one string.
 */
const MIN_PRERENDERED = 500;

/**
 * Every page the build serves, as `join()` segments — read off `PRERENDERED`
 * rather than listed here.
 *
 * A hand-kept copy covers the pages somebody remembered to add to it, and a new
 * content route is both the moment the head tags are most likely to be written
 * wrong and the moment a second list is most likely to be forgotten. Deriving it
 * means a route is covered by the same commit that starts serving it.
 */
const CITY_PAGES = cityPagePaths(published("city_price"));
const SERVED_PAGES = [
  ...PRERENDERED.flatMap((entry) => entry.pages),
  // One page per payload city in each tree, written from a template rather
  // than an entry of their own (`city-pages.mjs`), so derived the same way.
  ...CITY_PAGES.map(({ page }) => page),
];

/**
 * The served pages a crawler is meant to hold, which is every one but the 404.
 *
 * `404.html` is prerendered for the READER — with no JavaScript it is the only
 * page that can give somebody who mistyped an address a way back — and it
 * carries a bare `noindex` with no canonical and no `hreflang` set, because it
 * is served for whatever path did not match and has no counterpart in the
 * other tree. Filtered out of the derived list rather than named in each test,
 * so a route added to `PRERENDERED` is still covered without anybody
 * remembering. `verify_static_assets.mjs` draws the same line for the same
 * reason.
 */
const INDEXABLE_PAGES = SERVED_PAGES.filter((page) => page.at(-1) !== "404.html");

test(
  "the built page carries its prose without running any JavaScript",
  { skip: needsBuild },
  async () => {
    const html = await readFile(join(DIST, "index.html"), "utf8");
    for (const [what, text] of [
      ["the headline", COPY.h1.bg],
      ["the privacy line", COPY.privacy.bg],
      ["the explainer's lead", COPY.explainLead.bg],
      ["the upstream attribution", attribution("bg")],
    ]) {
      assert.ok(
        html.includes(text),
        `${what} is not in the served HTML. Bingbot's second pass is slow and ` +
          "unreliable, so a page whose every word is inside the bundle has no " +
          "subject for it to index at all — see docs/seo.md."
      );
    }
  }
);

test(
  "the built page carries the national figures, and each one is dated",
  { skip: needsBuild },
  async () => {
    // The point of the amendment, asserted against the payloads shipped in the
    // SAME dist/ — so this goes red if the prerender ever stops reading them,
    // and stays green through every refresh.
    const html = await servedText("index.html");
    const [headline, categories, unemployment] = await Promise.all(
      ["hicp_headline", "hicp_categories", "unemployment"].map(shipped)
    );

    // The rate as the page prints it: Bulgarian decimal comma, one place. The
    // prerender renders in the default language, which is BG.
    const bgDecimal = (x) => x.toFixed(1).replace(".", ",");
    // …and the period as the page prints it, from the site's own formatter
    // rather than as the payload keys it. The strip writes «юли 2026 г.» beside
    // a bar reading «числата са към юни 2026 г.», so what a crawler is served
    // is the read form — and restating the rule here instead of importing it
    // would keep passing over a strip that had stopped using it.
    const said = (value) => periodLong(value, "bg");
    const fastest = categories.categories.reduce((a, b) =>
      b.annual_rate_pct > a.annual_rate_pct ? b : a
    );
    for (const [what, text] of [
      ["the headline inflation rate", `${bgDecimal(headline.headline_rate_pct)}%`],
      ["the month the headline describes", said(headline.ref_period)],
      ["the unemployment rate", `${bgDecimal(unemployment.value)}%`],
      ["the month unemployment describes", said(unemployment.ref_period)],
      ["the fastest-rising division's name", `„${fastest.bg_name}“`],
    ]) {
      assert.ok(
        html.includes(text),
        `${what} is not in the served HTML, though dist/data/published/ carries ` +
          "it. The strip is the page's answer to a crawler and to an agent " +
          "citing it — see docs/seo.md §'The rule'."
      );
    }

    // Every card is dated and every card links out. A figure without its
    // reference period on screen is the one thing that could make a page that
    // outlived its data silently wrong rather than visibly behind (P3, P4).
    assert.ok(
      html.includes("eurostat/api/dissemination"),
      "the prerendered strip carries no Eurostat verify link, so a reader of " +
        "the HTML has a figure with nothing to check it against (P3)"
    );
  }
);

test(
  "a reader without scripts is told why, where the calculator would be",
  { skip: needsBuild },
  async () => {
    // The entry's own `<noscript>` comes after the footer, under two screens of
    // the country's figures, so the page read as a calculator with its form
    // removed and no word about it. The sentence has to be inside the mount
    // point, before the strip, and in the language the entry serves.
    for (const [file, lang] of [
      ["index.html", "bg"],
      [join("en", "index.html"), "en"],
    ]) {
      const html = await readFile(join(DIST, file), "utf8");
      const mounted = html.slice(html.indexOf('<div id="app">'));
      const notice = mounted.indexOf(COPY.noScript[lang]);
      assert.ok(notice > 0, `${file} does not say in place why there is no calculator`);
      assert.ok(
        mounted.lastIndexOf("<noscript>", notice) > mounted.lastIndexOf("</noscript>", notice),
        `${file} shows the no-scripts sentence to readers whose scripts are running`
      );
      assert.ok(
        notice < mounted.indexOf('class="strip'),
        `${file} puts the sentence after the country strip`
      );
    }
  }
);

test("the built page bakes in nothing the reader decides", { skip: needsBuild }, async () => {
  const html = await readFile(join(DIST, "index.html"), "utf8");
  assert.ok(
    !html.includes(COPY.loadingK.bg),
    "the loading placeholder is in the served HTML. It is what the calculator " +
      "region renders before the payloads arrive, and a crawler would index it " +
      "as the page's content."
  );
  // The calculator region itself. Until a pay is typed its figures are worked
  // out on an example wage, and the sentence that says so is the part a search
  // result cuts off. Serving one is publishing an answer to a question nobody
  // asked.
  for (const [what, marker] of [
    ["the pay field", 'class="m-pay'],
    ["the inputs card", 'class="m-inputs'],
    ["the results card", 'class="m-results'],
    ["the basket sliders", 'id="sliders"'],
  ]) {
    assert.ok(
      !html.includes(marker),
      `${what} is in the served HTML. Everything in that region is a function ` +
        "of what the reader typed, and at build time nobody has."
    );
  }
  // The freshness verdict, which is a function of the clock rather than of a
  // payload. A page stamped "fresh" the day it was built goes on saying so for
  // as long as it is served, and the reader's own tab is the only place that
  // question can be answered.
  assert.ok(
    !html.includes('class="datapanel'),
    "the per-payload freshness panel is in the served HTML. Its rows are " +
      "computed against the build's clock, not the reader's — see the seeded " +
      "constructor in calculator.svelte.js."
  );
});

test(
  "the prerendered formula block names the method the page actually used",
  { skip: needsBuild },
  async () => {
    // The half of the old rule that was genuinely about a false statement
    // rather than about staleness — and the reason it is now served rather
    // than withheld. With no payloads the block says the rise since 2020 is
    // the 13 groups summed at their official weights; the page in front of the
    // reader deflates by Eurostat's all-items index, which the build now has.
    const html = await readFile(join(DIST, "index.html"), "utf8");
    const headline = await shipped("hicp_headline");
    assert.ok(
      html.includes(COPY.explainMath.bg) && html.includes('class="fx"'),
      "the explainer's formula block is missing from the served HTML. " +
        "Publishing the method is the §9.2 obligation ExplainerBand names, and " +
        "with the payloads in hand every branch of it is true."
    );
    assert.ok(
      Object.keys(headline.index_by_year ?? {}).length > 0,
      "hicp_headline.json carries no index, so the assertion below is about " +
        "a branch the page could not have taken"
    );
    assert.ok(
      html.includes("prc_hicp_minr, TOTAL"),
      "the served formula block does not name the all-items index. That is " +
        "the fallback branch — the 13 groups summed — and it describes a " +
        "method the page did not use."
    );
  }
);

test(
  "the second page carries the country's figures, without JavaScript",
  { skip: needsBuild },
  async () => {
    // `/how/` exists to answer the informational queries the calculator cannot
    // rank for, which it can only do if the answers are in the HTML. Read back
    // against the shipped payloads rather than pinned to today's numbers.
    const html = await servedText("how", "index.html");
    const [headline, categories, payroll, price, mortgage] = await Promise.all(
      ["hicp_headline", "hicp_categories", "payroll", "city_price", "mortgage"].map(shipped)
    );

    for (const [what, text] of [
      ["the page's own title", t(COPY.howTitle, "bg", { year: inflationYear(headline) })],
      ["the upstream attribution", attribution("bg")],
      ["the wedge table's heading", COPY.howColEffective.bg],
      ["the ladder's modelled marker", COPY.howModelled.bg],
      ["the Eurostat derivation disclosure", COPY.oursNote.bg],
      ["the lead heading", "Инфлация, заплати и данъци в България"],
    ]) {
      assert.ok(html.includes(text), `${what} is not in the served HTML of /how/`);
    }

    // The figures, each read out of the payload the same build shipped, and
    // the law's from the set a build shows: with the day it starts beside it
    // while that is ahead, for a reader whose page never runs a script.
    const law = payrollShown(payroll, "");
    const { ahead } = payrollNotice(payroll, "");
    if (ahead) {
      const said = t(COPY.lawFrom, "bg", { from: dateLong(ahead.from, "bg") });
      assert.ok(html.includes(said), `/how/ serves next year's figures without «${said}»`);
    }
    const bgInt = (x) => Math.round(x).toLocaleString("bg-BG", { maximumFractionDigits: 0 });
    const bgRate = (c) => Math.abs(c.annual_rate_pct).toFixed(1).replace(".", ",");
    for (const [what, text] of [
      // A rate and not a weight: the page prints the weight as whole euros out
      // of 100, and a bare «22» is somewhere in any page of this length.
      ["a division's rate over the year", `${bgRate(categories.categories[0])}%`],
      ["the insurance ceiling", bgInt(law.max_insurable_income_eur)],
      ["the Sofia €/m² median", bgInt(cityRow(price, SOFIA_CITY_CODE).eur_per_m2_median)],
      ["the new-business mortgage rate", `${mortgage.new_business.value_pct}`.replace(".", ",")],
      ["the month the mortgage rate describes", "2026"],
    ]) {
      assert.ok(
        html.includes(text),
        `${what} is not in the served HTML of /how/, though the payload beside ` +
          "it carries the figure"
      );
    }
  }
);

test(
  "the second page blames the right thing for the gap a reader can see",
  { skip: needsBuild },
  async () => {
    // §инфлацията prints Eurostat's all-items headline beside Σ(w·r) over the 13
    // divisions and then explains why they differ. The January re-weighting and
    // the December chain link account for all of it — but only when the two
    // describe the SAME month. Eurostat's flash publishes the all-items rate
    // about two weeks ahead of any division, and on a payload pair split that
    // way the two figures are several times further apart, almost all of it the
    // fortnight. A paragraph that names the re-weighting either way is true and
    // is not the reason for what is on screen, in the one place a reader who
    // spotted the gap went to look.
    //
    // Asserted against the payloads shipped in the SAME dist/, so it follows
    // whichever state Eurostat's calendar is in on the day rather than pinning
    // today's. Both branches are checked here because both ship: only one of
    // them is reachable per build, and the unreachable one is the sentence that
    // would be wrong.
    const html = await servedText("how", "index.html");
    const [headline, categories] = await Promise.all(
      ["hicp_headline", "hicp_categories"].map(shipped)
    );
    const headlineMonth = String(headline.ref_period ?? "");
    const basketMonth = String(categories.categories?.[0]?.ref_period ?? "");
    assert.ok(headlineMonth && basketMonth, "a payload carries no reference period to compare");

    if (headlineMonth === basketMonth) {
      assert.ok(
        html.includes(COPY.explainSameMonth.bg),
        "the two figures describe one month and the page does not say so — the " +
          "reassurance that they are comparable is the whole of why the " +
          "re-weighting is then the entire explanation"
      );
      return;
    }

    // The prerender renders in BG, and `periodLong` is what the page dates a
    // figure with — so these are the exact strings a crawler reads.
    for (const month of [headlineMonth, basketMonth]) {
      assert.ok(
        html.includes(periodLong(month, "bg")),
        `the served /how/ never names ${periodLong(month, "bg")}. The headline ` +
          `is at ${headlineMonth} and the divisions at ${basketMonth}, so most ` +
          "of the gap the page prints is the month rather than the method, and " +
          "the prose has to say which month each figure is"
      );
    }
    assert.ok(
      !html.includes(COPY.explainSameMonth.bg),
      "the page tells the reader both figures are for the same latest month " +
        `while shipping ${headlineMonth} beside ${basketMonth}`
    );
  }
);

test(
  "the documentary pages are served with a heading over their own prose",
  { skip: needsBuild },
  async () => {
    // What a crawler is served is the whole of what it indexes, and prose
    // assembled from in-repo constants is no more present in the HTML than a
    // figure read from a payload: left out of `PRERENDERED`, these two pages
    // ship a mount point and a `<noscript>`, and the heading a search engine
    // reports as missing is sitting in the bundle. `/legal/` is the page ЗЕТ
    // чл. 4 wants findable and `/support/` is the address the funding answer
    // has, so neither can be a page whose subject only a JavaScript-executing
    // crawler can see.
    //
    // Exactly one `<h1>`, counted INSIDE the mount point rather than over the
    // document: `/legal/` publishes four sibling documents, none of which is
    // the page, and four `<h1>`s is the same defect wearing the opposite
    // symptom. A count taken over the whole file would also pass on a heading
    // somebody put in the entry HTML, where `replaceChildren()` deletes it the
    // moment the bundle runs.
    for (const [page, texts] of [
      [["legal", "index.html"], DOCS.map((doc) => doc.title.bg)],
      [
        ["support", "index.html"],
        [SUPPORT_COPY.head.bg, SUPPORT_COPY.body.bg],
      ],
    ]) {
      const where = page.join("/");
      const html = await servedText(...page);
      const mounted = html.slice(html.indexOf('<div id="app">'));
      const headings = (mounted.match(/<h1[\s>]/g) ?? []).length;
      assert.equal(
        headings,
        1,
        `${where} serves ${headings} <h1> elements inside #app, and a page needs ` +
          "exactly one — see docs/seo.md §'The prerendered pages'"
      );
      for (const text of texts) {
        assert.ok(
          mounted.includes(text),
          `${where} does not carry "${text.slice(0, 40)}…" in the served HTML, ` +
            "though the module it renders from does — so the page's own subject " +
            "is sitting in the bundle where only a JavaScript-executing crawler " +
            "can reach it."
        );
      }
    }
  }
);

test(
  "a served page's head carries one title, one description, one canonical",
  { skip: needsBuild },
  async () => {
    // What a crawler that runs nothing reads. The prerender deliberately drops
    // the component's `<svelte:head>` (`prerender.mjs`), so the head a crawler
    // gets is the entry file's alone — which makes this the check on the entry
    // files themselves, where a second description arrives by somebody adding
    // one next to an og:description they were already editing. The runtime half
    // of the same rule is a browser test further down, because `<svelte:head>`
    // reaches the head only once the bundle runs.
    for (const page of INDEXABLE_PAGES) {
      const html = await readFile(join(DIST, ...page), "utf8");
      const where = page.join("/");
      // Counted over the HEAD, not the document. `<title>` is also SVG's
      // accessible name, and `/market/` serves 330 of them inside its charts —
      // counted whole-document, the page a crawler reads perfectly well fails
      // for drawing pictures. The head is where the rule lives and where a
      // second description actually arrives, next to an og:description somebody
      // was already editing.
      const head = html.slice(0, html.indexOf("</head>"));
      assert.ok(head.length > 0, `${where} serves no <head> to check`);
      for (const [what, pattern] of [
        ["<title>", /<title[\s>]/g],
        ['<meta name="description">', /<meta[^>]+name="description"/g],
        ['<link rel="canonical">', /<link[^>]+rel="canonical"/g],
      ]) {
        assert.equal(
          (head.match(pattern) ?? []).length,
          1,
          `${where} does not carry exactly one ${what}, and a crawler reads the first`
        );
      }
    }
  }
);

test("the second page has no input on it at all", { skip: needsBuild }, async () => {
  // The whole basis for prerendering `/how/` in full is that nothing on it is
  // the reader's. An input would end that quietly: the page would still render,
  // the tests above would still pass, and the served HTML would start carrying
  // a default somebody chose (P7) or a figure derived from one (P2).
  const html = await readFile(join(DIST, "how", "index.html"), "utf8");
  const body = html.slice(html.indexOf('<div id="app">'));
  for (const tag of ["<input", "<textarea", "<select", "contenteditable"]) {
    assert.ok(
      !body.includes(tag),
      `/how/ renders a ${tag} — the page is a reference with no reader in it, ` +
        "and every figure on it is prerendered on exactly that basis"
    );
  }
});

test("no served page carries a comment", { skip: needsBuild }, async () => {
  const pages = (await readdir(DIST, { recursive: true })).filter((f) => f.endsWith(".html"));
  assert.ok(pages.length >= SERVED_PAGES.length, `only ${pages.length} pages were read`);
  for (const page of pages) {
    const at = (await readFile(join(DIST, page), "utf8")).split("<!--")[1];
    assert.equal(at, undefined, `${page} serves <!--${at?.slice(0, 60)}`);
  }
});

test("every served page is whole, down to its footer", { skip: needsBuild }, async () => {
  // A step that cuts text out of a page can cut too much, and what goes is the
  // end: the last sections, the links and the attribution. A page is well over
  // `MIN_PRERENDERED` either way, and its head is untouched.
  for (const page of SERVED_PAGES) {
    const html = await readFile(join(DIST, ...page), "utf8");
    for (const tag of ["<main", "</main>", "<footer", "</footer>", "</body>"]) {
      assert.equal(html.split(tag).length - 1, 1, `${page.join("/")} does not serve one ${tag}`);
    }
  }
});

test("the served pages carry one language, not two", { skip: needsBuild }, async () => {
  // The class, counted over the raw file, on every entry. A crawler that
  // strips tags reads a `.l-bg` / `.l-en` pair as one run of text — «С колко
  // ти поскъпна животът? How much more is life costing you?» is the `<h1>` of
  // `/` and every heading under it doubles the same way. An agent that quotes a
  // page executes nothing and applies no stylesheet, so it is precisely the
  // consumer that reads it that way.
  //
  // Counted on the class rather than on `<span class="l-en">`, which is the
  // check that would pass while `/` served an English link:
  // `ExplainerBand.svelte` writes the route to `/how/` as
  // `<a class="how-more l-en">`, one element in the tree out of several
  // hundred. The class is what `tokens.css` keys on, so this holds whatever
  // container a future pair is written in.
  //
  // **Both directions, and the English half is the one that can fail
  // quietly.** `dropOtherLanguages` takes the language off `<html data-lang>`
  // rather than a constant, so an `/en/` entry that lost the attribute — or a
  // `PRERENDERED` row pointing two addresses at the same language — serves the
  // Bulgarian body under an English canonical, with every Bulgarian assertion
  // above still green.
  // `SERVED_PAGES` is derived, so a route is checked by the commit that starts
  // serving it rather than by the one that remembers this list.
  const entries = SERVED_PAGES.map((page) =>
    page[0] === "en" ? [page, "en", "l-bg"] : [page, "bg", "l-en"]
  );
  assert.ok(entries.length >= 10, `only ${entries.length} prerendered pages to check`);

  for (const [page, served, dropped] of entries) {
    const html = await readFile(join(DIST, ...page), "utf8");
    const mounted = html.slice(html.indexOf('<div id="app">'));
    const left = (mounted.match(new RegExp(dropped, "g")) ?? []).length;
    assert.equal(
      left,
      0,
      `${page.join("/")} serves ${left} elements of the language it does not ` +
        `declare. The entry declares data-lang="${served}" and nothing in the ` +
        "served page can change it — the language control is a link to the " +
        "counterpart URL, and the bundle empties #app before it mounts. So " +
        "this copy is the crawler's and its second language reaches no reader " +
        "in either state."
    );
    // And the language it DOES declare is still there. An over-eager strip
    // that took both halves leaves a page whose every assertion about what is
    // absent passes.
    assert.ok(
      new RegExp(`l-${served}`).test(mounted),
      `${page.join("/")} carries no .l-${served} element at all — the strip took ` +
        "the language the entry declares as well as the one it does not"
    );
  }
});

test(
  "a link on a served page stays in the language the page is in",
  { skip: needsBuild },
  async () => {
    // The URL decides the language (`stores.js`), so a link written as the
    // Bulgarian path on an English page is a reader served Bulgarian for
    // following it, on every click but the masthead's. One rule over every
    // served page, because a link is added in a component and nobody opens
    // `/en/` to follow it. The language control is the one link that must
    // cross, and it says so with `hreflang`.
    for (const page of SERVED_PAGES) {
      const english = page[0] === "en";
      const html = await readFile(join(DIST, ...page), "utf8");
      const mounted = html.slice(html.indexOf('<div id="app">'));
      const crossing = [...mounted.matchAll(/<a\b[^>]*>/g)]
        .map(([tag]) => tag)
        .filter((tag) => !/\shreflang=/.test(tag))
        .map((tag) => /\shref="(\/[^"/][^"]*|\/)"/.exec(tag)?.[1])
        // A page of this site, not a file it serves: `/llms.txt` has no tree.
        .filter((href) => href && !/\.[a-z0-9]+(?:[?#]|$)/i.test(href))
        .filter((href) => /^\/en(?:\/|$)/.test(href) !== english);
      assert.deepEqual(
        crossing,
        [],
        `${page.join("/")} is served in ${english ? "English" : "Bulgarian"} and links ` +
          "into the other tree. Write the link through `langHref`."
      );
    }
  }
);

test(
  "the English tree is written, and it is written in English",
  { skip: needsBuild },
  async () => {
    // Entries of the `/en/` tree, read back one by one. The step that fills
    // them is a loop over `PRERENDERED[].pages`, and a loop that wrote only the
    // first address of each row would leave every English document shipping
    // `<div id="app"></div>` and a `<noscript>` — a page whose `<h1>` Bing
    // reports as missing. `npm run build` exits 0 either way.
    //
    // Asserted against `COPY` and the shipped payloads rather than against
    // quoted sentences, the way the Bulgarian assertions above are: the rule is
    // that the page carries its own copy in the language its entry declares,
    // not that it still says any particular thing.
    const html = await servedText("en", "index.html");
    const mounted = html.slice(html.indexOf('<div id="app">'));
    assert.ok(
      mounted.length > MIN_PRERENDERED,
      `dist/en/index.html has ${mounted.length} bytes inside #app, which is a ` +
        "mount point and not a page — the prerender step skipped it"
    );
    for (const [what, text] of [
      ["the headline", COPY.h1.en],
      ["the privacy line", COPY.privacy.en],
      ["the explainer's lead", COPY.explainLead.en],
      ["the upstream attribution", attribution("en")],
    ]) {
      assert.ok(
        mounted.includes(text),
        `${what} is not in the served HTML of /en/. The entry declares ` +
          'data-lang="en" and the strip keeps that half, so an English string ' +
          "missing here is a page served with nothing an English query can match."
      );
    }

    // The figures too, on the two pages that read payloads. The English entry
    // is the same component over the same payloads, so a number present on `/`
    // and absent here is the strip taking prose it should have kept.
    const [headline, categories] = await Promise.all(
      ["hicp_headline", "hicp_categories"].map(shipped)
    );
    const enDecimal = (x) => x.toFixed(1);
    assert.ok(
      mounted.includes(`${enDecimal(headline.headline_rate_pct)}%`),
      "the headline inflation rate is not in the served HTML of /en/"
    );
    const country = await servedText("en", "how", "index.html");
    for (const [what, text] of [
      ["the wedge table's heading", COPY.howColEffective.en],
      ["the ladder's modelled marker", COPY.howModelled.en],
      ["the Eurostat derivation disclosure", COPY.oursNote.en],
      [
        "a division's rate over the year",
        `${enDecimal(Math.abs(categories.categories[0].annual_rate_pct))}%`,
      ],
    ]) {
      assert.ok(text && country.includes(text), `${what} is not in the served HTML of /en/how/`);
    }

    // And the two documentary pages, whose prose comes from in-repo constants
    // rather than from a payload — which changes nothing about whether it is
    // SERVED.
    const legal = await servedText("en", "legal", "index.html");
    for (const doc of DOCS) {
      assert.ok(
        legal.includes(doc.title.en),
        `/en/legal/ does not carry "${doc.title.en}" — the page ЗЕТ чл. 4 wants ` +
          "findable is serving a mount point at its English address"
      );
    }
    const support = await servedText("en", "support", "index.html");
    for (const text of [SUPPORT_COPY.head.en, SUPPORT_COPY.body.en]) {
      assert.ok(support.includes(text), `/en/support/ does not carry "${text.slice(0, 40)}…"`);
    }
  }
);

test(
  "the served dateModified is the newest as_of among the payloads that page reads",
  { skip: needsBuild },
  async () => {
    // Freshness is what this product claims, and this is the field a crawler
    // reads it off — Google takes it from the node and the recency-weighted
    // answer surfaces do too; none of them reads the sitemap for it.
    //
    // Asserted against the payloads in the SAME dist/, the way the figures
    // above are, so it stays green through every refresh and goes red the day
    // the step stops running. Pinning today's date would be the second copy
    // the slot exists to avoid.
    const byKey = Object.fromEntries(
      await Promise.all(PAYLOADS.map(async ({ key, file }) => [key, await shipped(file)]))
    );

    // Parsed, not grepped: a date belongs to a node, and some pages have two.
    const dated = async (...page) => {
      const html = await readFile(join(DIST, ...page), "utf8");
      const found = [];
      for (const [, body] of html.matchAll(
        /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g
      )) {
        // The home page's WebSite node names the site and a city's path names
        // the way to it. Neither is this page, so neither carries its date.
        const node = JSON.parse(body);
        if (!["WebSite", "BreadcrumbList"].includes(node["@type"]))
          found.push(node.dateModified ?? null);
      }
      assert.equal(found.length, 1, `${page.join("/")} carries ${found.length} JSON-LD blocks`);
      return found[0];
    };

    // Per route, because the pages read different payloads: `/credit/` dated by
    // a HICP refresh claims rates moved that did not.
    for (const [route, pages] of [
      [
        "home",
        [["index.html"], ["how", "index.html"], ["en", "index.html"], ["en", "how", "index.html"]],
      ],
      [
        "market",
        [
          ["market", "index.html"],
          ["en", "market", "index.html"],
        ],
      ],
      [
        "credit",
        [
          ["credit", "index.html"],
          ["en", "credit", "index.html"],
        ],
      ],
      [
        "salary",
        [
          ["salary", "index.html"],
          ["en", "salary", "index.html"],
        ],
      ],
      [
        "benefits",
        [
          ["obezshteteniya", "index.html"],
          ["en", "obezshteteniya", "index.html"],
        ],
      ],
      ["city", CITY_PAGES.map(({ page }) => page)],
      [
        "deal",
        [
          ["sdelka", "index.html"],
          ["en", "sdelka", "index.html"],
        ],
      ],
      [
        "rentbuy",
        [
          ["naem-ili-pokupka", "index.html"],
          ["en", "naem-ili-pokupka", "index.html"],
        ],
      ],
      [
        "squares",
        [
          ["kvadrati", "index.html"],
          ["en", "kvadrati", "index.html"],
        ],
      ],
      [
        "prices",
        [
          ["ceni", "index.html"],
          ["en", "ceni", "index.html"],
        ],
      ],
      [
        "europe",
        [
          ["evropa", "index.html"],
          ["en", "evropa", "index.html"],
        ],
      ],
      [
        "oldmoney",
        [
          ["inflacia", "index.html"],
          ["en", "inflacia", "index.html"],
        ],
      ],
      [
        "taxback",
        [
          ["za-decata", "index.html"],
          ["en", "za-decata", "index.html"],
        ],
      ],
      [
        "contracts",
        [
          ["honorar", "index.html"],
          ["en", "honorar", "index.html"],
        ],
      ],
      [
        "directory",
        [
          ["vsichko", "index.html"],
          ["en", "vsichko", "index.html"],
        ],
      ],
      [
        "calendar",
        [
          ["kalendar", "index.html"],
          ["en", "kalendar", "index.html"],
        ],
      ],
    ]) {
      const newest = dataLastmod(route, byKey);
      assert.match(String(newest), /^\d{4}-\d{2}-\d{2}$/, `no ${route} payload carries an as_of`);
      for (const page of pages) {
        assert.equal(
          await dated(...page),
          newest,
          `${page.join("/")} does not state dateModified ${newest}, the newest ` +
            `as_of among the ${route} payloads shipped beside it. A page whose ` +
            "figures moved and whose stated date did not is one a recency-weighted " +
            "surface reads as older than it is, and one dated by a payload it does " +
            "not show claims a change that did not happen."
        );
      }
    }

    for (const page of [
      ["legal", "index.html"],
      ["en", "legal", "index.html"],
    ]) {
      assert.equal(
        await dated(...page),
        LEGAL_LASTMOD,
        `${page.join("/")} does not state the documents' effective date. Its ` +
          "content is the four documents and the identity table, and neither " +
          "moves when a payload refreshes — a data date here would claim the " +
          "terms changed."
      );
    }

    // /support/ is left undated on purpose: its content changes when a channel
    // opens or the copy is edited, and neither is a date this build can read.
    // /posetiteli/ prints the counter's numbers, which no build has.
    // The failure is somebody filling the gap with the clock, which would then
    // report the page as edited on every deploy.
    for (const page of [
      ["support", "index.html"],
      ["en", "support", "index.html"],
      ["posetiteli", "index.html"],
      ["en", "posetiteli", "index.html"],
    ]) {
      assert.equal(
        await dated(...page),
        null,
        `${page.join("/")} carries a dateModified, and nothing in the build knows ` +
          "when that page last changed — see gen-sitemap.mjs on why it has no " +
          "lastmod either"
      );
    }

    // A token reaching a served page states a date of "__DATA_LASTMOD__" to
    // every parser that reads the node, and `npm run dev` serves exactly that.
    for (const page of SERVED_PAGES) {
      const html = await readFile(join(DIST, ...page), "utf8");
      assert.ok(
        !/__[A-Z_]+__/.test(html),
        `${page.join("/")} ships an unfilled build token — the step that ` +
          "substitutes it did not run over this entry"
      );
    }
  }
);

test("every post-build step left the file it exists to write", { skip: needsBuild }, async () => {
  // A post-build step that does nothing exits 0, and `npm run build` reports
  // success — so the only thing that can catch one is reading `dist/`
  // afterwards. The shape it takes is a run-directly guard that stops matching:
  // `` `file://${process.argv[1]}` `` is not a URL on Windows, where Node hands
  // argv[1] a native `D:\a\...` path, so the step is skipped on one platform
  // and nowhere else. Both generators use `pathToFileURL` for that reason.
  //
  // Named files rather than a count, because the failure is one step going
  // quiet while the rest still run.
  for (const [what, file, mustContain] of [
    ["the sitemap", "sitemap.xml", "<loc>https://vyarno.bg/</loc>"],
    ["the build stamp", "version.json", '"commit"'],
    ["the published payloads", join("data", "published", "hicp_headline.json"), '"as_of"'],
    ["llms.txt's figures", "llms.txt", "Source: https://"],
  ]) {
    const body = await readFile(join(DIST, file), "utf8").catch(() => null);
    assert.ok(body !== null, `${what} is not in dist/ — the step that writes it did not run`);
    assert.ok(
      body.includes(mustContain),
      `${what} is in dist/ but does not carry ${mustContain}, so the step ran and wrote nothing useful`
    );
  }
});

test(
  "every page llms.txt sends an agent to has the section it names",
  { skip: needsBuild },
  async () => {
    // A figure line ends on the page and anchor that show it. An anchor the page
    // does not carry sends the agent to the top of a long page, and nothing else
    // compares the generator's addresses with the markup.
    const llms = await readFile(join(DIST, "llms.txt"), "utf8");
    const targets = [...llms.matchAll(/On the site: https:\/\/vyarno\.bg(\/[^\s#]*)#([\w-]+)/g)];
    assert.ok(targets.length >= 5, `llms.txt names ${targets.length} anchors`);
    for (const [, path, id] of targets) {
      const html = await readFile(
        join(DIST, ...path.split("/").filter(Boolean), "index.html"),
        "utf8"
      );
      assert.ok(
        html.includes(`id="${id}"`),
        `llms.txt points at ${path}#${id}, which that page lacks`
      );
    }
  }
);

test(
  "the price and rate tables a search lands on are in the served HTML, captioned and dated",
  { skip: needsBuild },
  async () => {
    // A crawler reads the served markup and nothing the bundle draws later. The
    // per-city €/m² and the rates are what people search for, so each table has
    // to be there whole, with a caption carrying the day we fetched it and a
    // link on every row back to the page the figure came from (P3).
    const tables = [
      ["market", "m2", marketCityPrices(await shipped("city_price")).rows.length],
      [
        "credit",
        "glance",
        creditGlance(await shipped("mortgage"), await shipped("credit")).rows.length,
      ],
    ];
    for (const lang of ["bg", "en"]) {
      for (const [page, id, rows] of tables) {
        const path = lang === "bg" ? [page, "index.html"] : ["en", page, "index.html"];
        const html = await servedText(...path);
        const at = html.indexOf(`<section id="${id}"`);
        assert.ok(at > 0, `/${path.slice(0, -1).join("/")}/ serves no #${id}`);
        const section = html.slice(at, html.indexOf("</section>", at));
        const caption = /<caption[^>]*>([\s\S]*?)<\/caption>/.exec(section)?.[1] ?? "";
        assert.match(caption, /20\d\d/, `#${id} (${lang}) has no dated caption`);
        // The first table's body only: a section can publish the history
        // behind a column in a disclosure under it.
        const body = section.slice(section.indexOf("<tbody"), section.indexOf("</tbody>"));
        const trs = body.split("<tr").slice(1);
        assert.equal(trs.length, rows, `#${id} (${lang}) serves ${trs.length} rows`);
        for (const tr of trs) {
          assert.match(tr, /href="https:\/\//, `#${id} (${lang}) has a row with no source link`);
        }
      }
    }
  }
);

test(
  "every city has its two pages, each with its own figures and its own address",
  { skip: needsBuild },
  async () => {
    const byKey = Object.fromEntries(
      await Promise.all(PAYLOADS.map(async ({ key, file }) => [key, await shipped(file)]))
    );
    const codes = byKey.cityPrice.cities.map((c) => c.code);
    assert.equal(CITY_PAGES.length, codes.length * 2, "a payload city has no page in one tree");
    for (const { code, lang, page } of CITY_PAGES) {
      const where = page.join("/");
      const city = cityPage(byKey, code, "");
      const html = await servedText(...page);
      const mounted = html.slice(html.indexOf('<div id="app">'));
      assert.ok(mounted.length > MIN_PRERENDERED, `${where} serves an empty mount point`);
      assert.equal((mounted.match(/<h1[\s>]/g) ?? []).length, 1, `${where} carries not one <h1>`);
      for (const [what, text] of [
        ["its heading", cityHead(city, lang).heading],
        ["its €/m²", euro(city.price.eurPerM2, lang)],
        ["its имот.bg page", city.price.sourceUrl],
        ["its rank", `${city.standing.rank}`],
        ["the payment on its home", euro(city.loan.payment, lang)],
        ["the upstream attribution", attribution(lang)],
      ]) {
        assert.ok(mounted.includes(text), `${where} does not carry ${what} (${text})`);
      }
      // The chart and both tables are in the HTML a crawler reads, captioned.
      assert.match(mounted, /<svg class="pane[^"]*"[^>]*role="img"[^>]*aria-label="[^"]+"/);
      assert.ok((mounted.match(/<caption/g) ?? []).length >= 3, `${where} lost a table caption`);
      const url = `https://vyarno.bg/${page.slice(0, -1).join("/")}/`;
      assert.ok(html.includes(`<link rel="canonical" href="${url}"`), `${where} canonical`);
      assert.ok(html.includes(`hreflang="${lang}" href="${url}"`), `${where} hreflang`);
    }
    // The template is a build input and never a page.
    for (const tree of [["market"], ["en", "market"]]) {
      await assert.rejects(
        readFile(join(DIST, ...tree, "_city", "index.html")),
        `${tree} kept _city`
      );
    }
  }
);

test("the cross-city table is the index of the city pages", { skip: needsBuild }, async () => {
  const rows = marketCityPrices(await shipped("city_price")).rows;
  for (const [lang, prefix] of [
    ["bg", ""],
    ["en", "/en"],
  ]) {
    const path = lang === "bg" ? ["market", "index.html"] : ["en", "market", "index.html"];
    const html = await servedText(...path);
    const at = html.indexOf('<section id="m2"');
    const section = html.slice(at, html.indexOf("</section>", at));
    for (const row of rows) {
      assert.ok(
        section.includes(`href="${prefix}/market/${row.code}/"`),
        `/market/#m2 (${lang}) does not link ${row.code} to its page`
      );
    }
  }
});

test(
  "every served chart says its newest point in words, and announces nothing",
  { skip: needsBuild },
  async () => {
    // Without a script a picture is all a chart is, and the one figure a reader
    // came for is a dot on its edge. The line over it holds the point it rests on
    // from the first byte, and the live region beside it is filled by a move only.
    // A figure over a table is the same line with no live region, and no chart's.
    let seen = 0;
    for (const page of SERVED_PAGES) {
      const html = await servedText(...page);
      const lines = [
        ...html.matchAll(
          /<p class="reads[^>]*>((?:(?!<\/p>).)*)<\/p>\s*<p class="aloud[^>]*>(.*?)<\/p>/gs
        ),
      ];
      for (const [, line, aloud] of lines) {
        seen++;
        const where = `${page.join("/")}: «${line}»`;
        assert.match(line, /<span class="when[^>]*>[^<]+<\/span>/, where);
        assert.match(line, /<b [^>]*>[^<]*\d[^<]*<\/b>/, where);
        assert.equal(aloud, "", where);
      }
      const charts = html.match(/class="plotted/g)?.length ?? 0;
      assert.equal(lines.length, charts, `${page.join("/")}: a chart with no line over it`);
    }
    assert.ok(seen > 20, `${seen} served charts say a point`);
  }
);

test("a quarter has one name on every page, its months", { skip: needsBuild }, async () => {
  // «III трим. 2026 г.» in a mark's title, «юли–септември 2026 г.» in the line over
  // it and "2026-Q3" in the table read as three periods. Out of the served file, so
  // a title nobody hovers over is read too; an address may say it Eurostat's way.
  for (const page of SERVED_PAGES) {
    const [first, ...rest] = (await servedText(...page)).split("<script");
    const html = [first, ...rest.map((part) => part.slice(part.indexOf("</script>")))]
      .join("")
      .replace(/\b(?:href|data-[a-z]+)="[^"]*"/g, "");
    const other = html.match(/\b[IV]{1,3}\s?трим\.\s?\d{4}|\bQ[1-4]\s?\d{4}|\b\d{4}-Q[1-4]/g);
    assert.equal(other, null, `${page.join("/")} says ${other?.slice(0, 3).join(", ")}`);
  }
});

test("every point a served chart marks sits inside the chart", { skip: needsBuild }, async () => {
  // A `$derived` the server re-runs on every read hands a template two builds
  // of one series, and an index looked up in the other build is -1: /market/'s
  // peak ring was served left of its chart. Read over every circle on every
  // page, so a chart added later is held without an edit.
  let seen = 0;
  for (const page of SERVED_PAGES) {
    const html = await servedText(...page);
    for (const [, box, inner] of html.matchAll(/<svg[^>]*viewBox="([^"]+)"[^>]*>(.*?)<\/svg>/gs)) {
      const [x0, y0, w, h] = box.trim().split(/\s+/).map(Number);
      for (const [circle] of inner.matchAll(/<circle\b[^>]*>/g)) {
        const cx = Number(/\bcx="([^"]+)"/.exec(circle)?.[1]);
        const cy = Number(/\bcy="([^"]+)"/.exec(circle)?.[1]);
        if (!Number.isFinite(cx) || !Number.isFinite(cy)) continue;
        seen++;
        assert.ok(
          cx >= x0 - 0.5 && cx <= x0 + w + 0.5 && cy >= y0 - 0.5 && cy <= y0 + h + 0.5,
          `${page.join("/")} marks a point at (${cx}, ${cy}), outside its ${box} chart`
        );
      }
    }
  }
  assert.ok(seen > 0, "no served chart marks a point, so this read nothing");
});

test(
  "every item is a row of the served /ceni/, at its own anchor, with its source",
  { skip: needsBuild },
  async () => {
    // The list is what a search for one price lands on, and a link from
    // anywhere else names a row by its code. So the served markup carries every
    // row, unhidden, with every code it answers to and a link to Eurostat's
    // own series; the bundle adds the search, the other orders, the button that
    // opens a row and the one that makes the list a file, each without it a
    // control that does nothing.
    const { rows } = priceList({ hicpItems: await shipped("hicp_items") });
    assert.ok(rows.length > 200, `the price list has ${rows.length} rows`);
    for (const path of [
      ["ceni", "index.html"],
      ["en", "ceni", "index.html"],
    ]) {
      const html = await servedText(...path);
      const at = html.search(/<table class="[^"]*\bplist\b/);
      assert.ok(at > 0, `${path.join("/")} serves no price list`);
      const table = html.slice(at, html.indexOf("</table>", at));
      const caption = /<caption[^>]*>([\s\S]*?)<\/caption>/.exec(table)?.[1] ?? "";
      assert.ok(
        !/<button\b/.test(table),
        `${path.join("/")} serves a button only the bundle works`
      );
      assert.ok(
        !html.includes(COPY.takeTable[path[0] === "en" ? "en" : "bg"]),
        `${path.join("/")} serves a file button only the bundle works`
      );
      assert.match(caption, /20\d\d/, `${path.join("/")}: the list's caption carries no year`);
      const served = [...table.matchAll(/<tr id="([^"]+)"([^>]*)>([\s\S]*?)<\/tr>/g)];
      assert.equal(
        served.length,
        rows.length + 1,
        `${path.join("/")} serves ${served.length} rows`
      );
      const byId = new Map(served.map(([, id, attrs, body]) => [id, { attrs, body }]));
      for (const r of rows) {
        const own = r.code.toLowerCase();
        assert.ok(byId.has(own), `${path.join("/")} has no row #${own}`);
        const { attrs, body } = byId.get(own);
        assert.ok(!/\shidden/.test(attrs), `#${own} is served hidden`);
        // A folded parent's code answers on the row that carries it.
        for (const id of r.ids.filter((x) => x !== own)) {
          assert.ok(body.includes(`id="${id}"`), `#${id} lands nowhere in ${path.join("/")}`);
        }
        assert.match(body, /href="https:\/\/ec\.europa\.eu\/eurostat\//, `#${own}: no source link`);
      }
    }
  }
);

test("no built file is named like something a blocker removes", { skip: needsBuild }, async () => {
  // Every page needs the chunk they share, so one name on a blocker's list is
  // the whole site blank for everyone who runs one (`vite.config.js`).
  const named = (await readdir(join(DIST, "assets"))).filter((file) =>
    /analytic|visit|track|count|pixel|beacon/i.test(file)
  );
  assert.deepEqual(named, []);
});

test("the build is named on every page and in no script", { skip: needsBuild }, async () => {
  // In one script it is in the name of every script that imports that one, so
  // each deploy sends a returning reader's phone for all of them again.
  let stamp;
  for (const path of SERVED_PAGES) {
    const html = await readFile(join(DIST, ...path), "utf8");
    stamp = /<html[^>]*\sdata-build="([^"]+)"/.exec(html)?.[1];
    assert.match(stamp ?? "", /^\S+ · \d{4}-\d\d-\d\d$/, `${path.join("/")} names no build`);
    const footer = /<span class="build\b[^>]*>([^<]*)</.exec(html)?.[1];
    assert.equal(footer, stamp, `${path.join("/")}: the footer names another build`);
  }
  for (const file of await readdir(join(DIST, "assets"))) {
    if (!/\.(js|css)$/.test(file)) continue;
    const text = await readFile(join(DIST, "assets", file), "utf8");
    assert.ok(!text.includes(stamp), `${file} carries the build stamp`);
  }
});

test("no page the build writes is hidden from the navigation", { skip: needsBuild }, async () => {
  // A page reached only from a sentence inside another page is a page most
  // readers never find. `nav.js` is the masthead, the tab bar, the tiles and the
  // footer, and `/vsichko/` lists the rest by name, so between them they are
  // every way in: a page the build writes that neither reaches fails here, in
  // either language.
  const built = (await readdir(DIST, { recursive: true }))
    .filter((file) => file.endsWith("index.html"))
    .map((file) => `/${file.replaceAll("\\", "/").replace(/index\.html$/, "")}`)
    .filter((path) => !path.includes("/_"));
  const pages = new Set(built);
  assert.ok(pages.has("/vsichko/") && pages.has("/en/market/varna/"), "the walk missed pages");

  const reached = new Set();
  for (const lang of ["bg", "en"]) {
    for (const { href } of [...TOOLS, DIRECTORY]) reached.add(langHref(href.split("#")[0], lang));
    const list = await servedText(...(lang === "bg" ? [] : ["en"]), "vsichko", "index.html");
    for (const [, href] of list.matchAll(/<a\b[^>]*\shref="(\/[^"#]*)/g)) reached.add(href);
  }
  const hidden = built.filter((path) => !reached.has(path));
  assert.deepEqual(
    hidden,
    [],
    `the build writes ${hidden.join(", ")}, and neither nav.js nor /vsichko/ links it`
  );

  // And from the other end: every entry is a page, or an id that page serves.
  // An id only the live page has is one the browser cannot jump to while the
  // page loads. All of them at once, since one renamed section is often three.
  const nowhere = [];
  for (const lang of ["bg", "en"]) {
    for (const { href } of [...TOOLS, ...Object.values(ALSO).flat(), DIRECTORY]) {
      const [path, fragment] = langHref(href, lang).split("#");
      const html = pages.has(path)
        ? await servedText(...path.split("/").filter(Boolean), "index.html")
        : "";
      const there = fragment ? html.includes(`id="${fragment}"`) : Boolean(html);
      if (!there) nowhere.push(langHref(href, lang));
    }
  }
  assert.deepEqual(nowhere, [], "nav.js sends a reader to what no page serves");
});

test("a page waits for its own words, and for no other page's", { skip: needsBuild }, async () => {
  // One dictionary holds the words of every page, and whole it was two thirds
  // of the script a phone waited for before a box answered
  // (`copy-per-module.mjs`). One long string off each page stands for the rest.
  const OWN = {
    "/salary/": COPY.salEmployerK.en,
    "/obezshteteniya/": COPY.benOutEmployer.en,
    "/za-decata/": COPY.tbkSpendKinds.en,
    "/market/": COPY.mktTblTenure.en,
    "/sdelka/": COPY.dealCiteNotary.en,
    "/credit/": COPY.crdTblOwed.en,
    "/naem-ili-pokupka/": COPY.rbWhyHead.en,
    "/evropa/": COPY.euTbl.en,
    "/how/": COPY.howTblWedge.en,
    // The masthead's menus read it on a tap, and the directory prints it.
    "/vsichko/": COPY.navFigPrices.en,
  };
  for (const page of Object.keys(OWN)) {
    const html = await readFile(join(DIST, ...page.split("/"), "index.html"), "utf8");
    const files = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]);
    const code = await Promise.all(files.map((file) => readFile(join(DIST, file), "utf8")));
    const waits = Object.keys(OWN).filter((other) => code.join("").includes(OWN[other]));
    assert.deepEqual(waits, [page], `${page} waits for the words of ${waits.join(" ")}`);
  }
});

test(
  "every served page preloads the payloads its bundle fetches, last in its head",
  { skip: needsBuild },
  async () => {
    // What `prerender.mjs#preloadPayloads` wrote, read back off every page the
    // build serves. A page that lost them asks for its data only once its
    // script has run, a round trip later on a phone that has none to spare.
    const rows = [
      ...PRERENDERED.flatMap(({ loads, pages }) => pages.map((page) => ({ page, loads }))),
      ...CITY_PAGES.map(({ page }) => ({ page, loads: CITY_LOADS })),
    ];
    // Stamped with the contents of the files in the SAME dist/.
    const stamps = payloadStamps(await readPayloads(join(DIST, "data", "published")));
    for (const { page, loads } of rows) {
      const html = await readFile(join(DIST, ...page), "utf8");
      const head = html.slice(0, html.indexOf("</head>"));
      const links = head.match(/<link rel="preload" as="fetch"[^>]*>/g) ?? [];
      assert.deepEqual(
        links.map((link) => /href="([^"]+)"/.exec(link)[1]),
        loads
          ? payloadsFor(loads).map((row) => `/data/published/${row.file}.json?v=${stamps[row.key]}`)
          : [],
        `${page.join("/")} preloads the wrong payloads`
      );
      if (!links.length) continue;
      // After the bundle, so its scripts and stylesheets are asked for first.
      const lastScript = head.lastIndexOf('<script type="module"');
      assert.ok(lastScript >= 0 && head.indexOf(links[0]) > lastScript, `${page.join("/")}`);
    }
  }
);
