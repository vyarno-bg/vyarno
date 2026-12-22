<script>
  /**
   * Вярно.bg — the calculator SPA's composition root.
   *
   * This file owns the page's shape and nothing else: header, banner, the two
   * cards, the country strip, the explainer, the footer, plus the two states
   * that replace the calculator entirely (loading, and load-failed).
   *
   * The state everything reads lives in `$lib/calculator.svelte.js`, and its
   * header explains why it is not in this file any more. Math lives in
   * `$lib/mirror` (pure), the wiring between a formula and its inputs in
   * `$lib/view`, BG/EN copy in `$lib/content`, and the fetch in `$lib/data`.
   */
  import { onMount } from "svelte";
  import {
    lang,
    region,
    rememberInputs,
    readInputs,
    takeCarriedInputs,
    offerToLanguageSwitch,
    writeInputs,
    forgetInputs,
  } from "./lib/stores.js";
  import { Calculator } from "./lib/calculator.svelte.js";
  import { regionOptions } from "./lib/view/region.js";
  // The footer is shared with /legal/ and /404.html so the upstream
  // attribution and the legal links cannot be present on one page and missing
  // from another. See lib/SiteFooter.svelte.
  import SiteFooter from "./lib/SiteFooter.svelte";
  // The masthead is shared with the same five, for a different reason — a
  // control bar that behaves differently per page is one a reader learns twice.
  // See lib/SiteHeader.svelte.
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataBanner from "./components/DataBanner.svelte";
  import NationalStrip from "./components/NationalStrip.svelte";
  import ExplainerBand from "./components/ExplainerBand.svelte";
  import PayField from "./components/PayField.svelte";
  import InputsCard from "./components/InputsCard.svelte";
  import ResultsCard from "./components/ResultsCard.svelte";
  import MoreAnswers from "./components/MoreAnswers.svelte";
  import MethodDrawer from "./components/MethodDrawer.svelte";
  import ShareCard from "./components/ShareCard.svelte";
  import CalcWait from "./components/CalcWait.svelte";
  import ToolTiles from "./lib/ToolTiles.svelte";
  import { DIRECTORY, TOOLS } from "./lib/nav.js";
  import { toolFigures } from "./lib/view/nav.js";
  import { COPY, t } from "./lib/content.js";
  import { CONTACT } from "./lib/legal-nav.js";
  import { dateShort } from "./lib/format.js";

  /**
   * `scripts/prerender.mjs` sets both, rendering this component at build time
   * so the page carries its prose AND the country's figures before the bundle
   * runs. `main.js` passes `payloads` alone, fetched before it mounts, so the
   * client's first frame carries the figures too (`main.js` says why).
   *
   * At build time `payloads` is the `loadAll()` result read off disk — the same files
   * `copy-data.mjs` puts in `dist/data/published/` for the bundle to fetch, so
   * the HTML a crawler reads and the JSON the reader's tab fetches come out of
   * one build from one set of files.
   *
   * `prerender` turns off the one region that is not the payloads' to decide:
   * the calculator. Its output follows what the reader typed, and until they
   * type it is an example on НСИ's average wage: served, it would be an answer
   * to a question nobody asked, in front of whoever reads the HTML.
   * `docs/seo.md` §"The rule" is the whole reasoning.
   */
  const { prerender = false, payloads = null, servedLang = null } = $props();

  /**
   * The language the build is writing this render into, or `null` in a browser.
   *
   * A word is a `.l-bg` / `.l-en` pair and the prerender strips the half the
   * entry does not declare. A NUMBER is not a pair: `format.js` writes «22,323%»
   * for a Bulgarian reader and "22.323%" for an English one, off the `lang`
   * store — and that store has no `<html data-lang>` to read in a Node build.
   * Without this the English entry ships Bulgarian decimals to the one consumer
   * that executes nothing, where a comma reads as a thousands separator.
   *
   * Setting a module-global store from component setup is safe exactly here:
   * the server render is synchronous and single-threaded, and the client never
   * passes the prop — there `initialLang()` reads the document instead.
   */
  if (servedLang) lang.set(servedLang);

  // svelte-ignore state_referenced_locally
  // Reading the initial value is the whole intent: `payloads` is set once, at
  // build time or before the mount, and the Calculator holds what it was given.
  const calc = new Calculator(payloads);

  // The tiles: every tool but this one, and the directory last, as the way to
  // everything a tile does not name. The calendar has no figure of its own to
  // put on a tile; «Числата», the directory, the footer and every line that
  // dates the figures reach it (`lib/WhenNext.svelte`).
  const tools = [
    ...TOOLS.filter((tool) => tool.id !== "calc" && tool.id !== "calendar"),
    DIRECTORY,
  ];

  // The freshness verdict still runs here, against the reader's own clock.
  onMount(() => calc.load(payloads));

  /**
   * What a previous visit left on this device, read once, before any effect
   * runs — so the write-through below cannot overwrite it with the defaults it
   * is looking at while the payloads are still in flight.
   *
   * `null` covers every reason there is nothing to put back: a reader who never
   * asked, a private-mode browser, and a blob written by a shape this build
   * cannot read (`stores.js#readInputs` deletes that one rather than leaving
   * the reader's figures on a device where nothing will ever pick them up).
   *
   * What the other language's page handed across comes first: it is what the
   * reader was looking at a moment ago, and with remember on there is none.
   */
  let saved = takeCarriedInputs() ?? readInputs();
  $effect(() => offerToLanguageSwitch(() => calc.snapshot()));

  // Not folded into `load()`: the term clamp has to re-run when the *reader*
  // types a term past the BNB maturity cap, not only when a payload arrives.
  // See Calculator#syncWithData.
  $effect(() => {
    calc.syncWithData();
    // AFTER the seeding, and only once there are divisions to measure against:
    // `restore` judges a saved basket by the payload published today, and it is
    // the seeding it has to land on top of. A snapshot this build cannot fit —
    // a division added, a group added, more incomes than the card holds — is
    // refused whole and the device is cleared, because what is on it then is
    // the reader's figures under a shape nothing here will ever read again.
    //
    // **`categories.length`, not `dataReady`.** A fetch that failed leaves the
    // page in its failure state with `dataReady` true and no divisions at all,
    // and measuring a saved basket against nothing refuses every snapshot —
    // which would erase the reader's own figures to report OUR network problem.
    // Held instead, so the retry that fixes the fetch also restores them.
    if (saved && calc.categories.length > 0) {
      if (!calc.restore(saved)) forgetInputs();
      saved = null;
    }
  });

  /**
   * Write-through, and the one place anything the reader typed reaches
   * localStorage. The only other place it goes is the tab's sessionStorage,
   * for the length of a language switch (`stores.js#carryAcrossLanguage`).
   *
   * The snapshot is taken unconditionally so this effect depends on every field
   * in it; the write is what the switch gates. With the switch off — which is
   * where every visitor starts — this runs, reads state, and writes nothing, so
   * a first visit leaves the device exactly as it found it (ЗЕТ чл. 4а, ал. 4,
   * т. 2, and `stores.js`'s header carries the argument).
   *
   * **A pending restore holds the write off, and that is not an optimisation.**
   * Until `saved` has been applied, this object is the app's defaults (no pay,
   * the official basket) and writing them over the reader's own
   * figures loses those figures to the very state they were kept for: a fetch
   * that failed renders no calculator, so nothing can restore them and nobody
   * can retype them.
   */
  $effect(() => {
    const inputs = calc.snapshot();
    if ($rememberInputs && !saved) writeInputs(inputs);
  });

  // WHICH date is on the €/m² figure. `snapshot_date` is имот.bg's own newest
  // published snapshot, read off that city's own date list — when the SOURCE
  // published the figure. `as_of` is when OUR pipeline fetched it. They are
  // different facts, so printing whichever is available with no qualifier lets
  // our fetch date read as the source's. That is not hypothetical: a page that
  // serves no parseable list leaves the field null, which is the case for the
  // payload published today. Say which one is on screen.
  //
  // It is derived here rather than in the calculator because it picks WORDS,
  // and the calculator is deliberately language-agnostic. Two subtrees need
  // it, which is why it is not derived inside either of them.
  const cityPriceDated = $derived(
    calc.cityPricePageDate
      ? t(COPY.srcDatedByPage, $lang, { d: dateShort(calc.cityPricePageDate, $lang) })
      : calc.cityPriceAsOf
        ? t(COPY.srcDatedByFetch, $lang, { d: calc.cityPriceAsOf })
        : ""
  );

  // The picker's options. Derived here rather than in the calculator for the
  // same reason `cityPriceDated` is: it picks WORDS — НСИ's name for each
  // област in the reader's language, sorted with that language's collator —
  // and the calculator is deliberately language-agnostic.
  const regionChoices = $derived(regionOptions(calc.data.regionSalary, calc.data.cityPrice, $lang));

  // The reader's choice is the store's, and the calculator reads it from here.
  // The store is what persists and what the picker binds to; the calculator is
  // what every figure hangs off. Keeping the copy one-directional means there
  // is exactly one writer and no path by which the two can hold different
  // области while a card is being drawn.
  $effect(() => {
    calc.regionCode = $region;
  });
</script>

<svelte:head>
  <!-- Only the title. Svelte replaces `document.title`, so this switches with
       the language toggle and there is exactly one of it. A `<meta
       name="description">` here does NOT replace index.html's — Svelte appends
       it, leaving the page with two description tags, of which a crawler reads
       the first. The description belongs in index.html. -->
  <title>{t(COPY.title, $lang)}</title>
</svelte:head>

<SiteHeader page="/" tagline={COPY.brandSmall} />

<DataBanner
  dataReady={calc.dataReady}
  asOfDisplay={calc.asOfDisplay}
  headline={calc.headline}
  headlineRefPeriod={calc.headlineRefPeriod}
  headlineIsFlash={calc.headlineIsFlash}
  headlineOverdue={calc.headlineOverdue}
  notice={calc.dataNotice}
  dataOldestAsOf={calc.dataOldestAsOf}
  dataRows={calc.dataRows}
  bind:panelOpen={calc.panelOpen}
/>

<main id="main">
  <section class="calc wrap">
    <h1>
      <span class="l-bg">{COPY.h1.bg}</span>
      <span class="l-en">{COPY.h1.en}</span>
    </h1>
    <p class="lede">
      <span class="l-bg">{COPY.lede.bg}</span>
      <span class="l-en">{COPY.lede.en}</span>
    </p>

    {#if prerender || !calc.dataReady}
      <!-- Every branch below is a statement about the reader, and the build has
           none (the `prerender` prop above), so it serves the calculator's
           place instead: `CalcWait.svelte`. Only a mounted page still fetching
           says so. Served, «зареждане» is what a crawler indexes and what a
           reader without scripts is told for ever. -->
      <CalcWait waiting={!prerender} />
    {:else if calc.categories.length === 0}
      <!-- Failure state. Not a debug line: it says what happened, that
           nothing the user typed was lost or transmitted, and offers the
           retry. `calc.reload` re-runs the same fetch rather than reloading
           the page, so a typed salary survives the attempt. -->
      <div class="load-fail" role="alert">
        <h2>
          <span class="l-bg">{COPY.errHead.bg}</span>
          <span class="l-en">{COPY.errHead.en}</span>
        </h2>
        <p>
          <span class="l-bg">{COPY.errBody.bg}</span>
          <span class="l-en">{COPY.errBody.en}</span>
        </p>
        <button class="retry" onclick={calc.reload} disabled={calc.reloading}>
          <span class="l-bg">{COPY.errRetry.bg}</span>
          <span class="l-en">{COPY.errRetry.en}</span>
        </button>
        <p class="mono small">
          <span class="l-bg">{t(COPY.errContact, "bg", { email: CONTACT.general })}</span>
          <span class="l-en">{t(COPY.errContact, "en", { email: CONTACT.general })}</span>
        </p>
      </div>
    {:else}
      <!-- Ask, answer, refine: the phone's order, and `card.css` puts the pay
           field and the basket in one column on a wide screen with the answer
           staying in view beside them. -->
      <div class="m-grid">
        <div class="m-col">
          <PayField {calc} />
          <InputsCard {calc} />
        </div>
        <ResultsCard {calc} />
      </div>
      <MoreAnswers {calc} {regionChoices} {cityPriceDated} />
      <!-- Inside this branch, above everything the build serves: what is drawn
           under the strip has to be there from the first paint, or it moves
           whoever is already reading. -->
      <MethodDrawer
        bind:open={calc.drawerOpen}
        anchor={calc.anchor}
        categories={calc.categories}
        openDivisions={calc.openDivisions}
        splitFor={calc.splitFor}
        divisionSharePct={calc.divisionSharePct}
        rateForDivision={calc.rateForDivision}
        downPayPct={calc.downPayPct}
        cashEroded={calc.cashEroded}
        estatCatUrl={calc.estatCatUrl}
      />
      <ShareCard share={calc.share} />
    {/if}

    <!-- Every other tool, under the calculator's answer: a reader who has just
         seen what their own life costs is the one most likely to ask what
         their pay takes home or what a home costs. Outside the branch above
         so that the build serves it to a crawler. -->
    <section class="more" aria-labelledby="more-h">
      <div class="more-head">
        <h2 id="more-h">
          <span class="l-bg">{COPY.navTilesK.bg}</span>
          <span class="l-en">{COPY.navTilesK.en}</span>
        </h2>
        <span class="rule"></span>
      </div>
      <ToolTiles {tools} figures={toolFigures(calc.data, calc.today)} />
    </section>

    <!-- The national strip is OUTSIDE the calculator's branch, and that is the whole
         of what the build serves a crawler. Every prop it takes is decided by
         a published payload with no reader input anywhere in the chain, so it
         renders the same at build time as it does in the reader's tab — and
         each card carries its own source, its reference period and a verify
         link, which is what makes a stale one visibly stale (P3, P4).

         Gated on the payloads and not on `prerender`, so the strip appears
         under exactly one condition rather than under two that can disagree —
         and moving it inside that branch would tie a country reference to
         whether the reader's own region is being rendered. -->
    {#if calc.dataReady && calc.categories.length > 0}
      <NationalStrip
        categories={calc.categories}
        data={calc.data}
        headline={calc.headline}
        headlineIsFlash={calc.headlineIsFlash}
        ladder={calc.ladder}
        regionNet={calc.regionNet}
        nationalNet={calc.nationalNet}
        regionNameBg={calc.regionNameBg}
        regionNameEn={calc.regionNameEn}
        cityNameBg={calc.cityNameBg}
        cityNameEn={calc.cityNameEn}
        regionChosen={calc.regionChosen}
        cityCoverage={calc.cityCoverageNow}
        regionMeanGross={calc.regionMeanGrossEur}
        salaryShapeUrl={calc.salaryShapeUrl}
        salaryShapeYear={calc.salaryShapeYear}
        salaryAnchorPeriod={calc.salaryAnchorPeriod}
        cityEurPerM2={calc.cityEurPerM2}
        regionMeanGrossUrl={calc.regionMeanGrossUrl}
        regionWagePeriod={calc.regionWagePeriod}
        regionWageIsPreliminary={calc.regionWageIsPreliminary}
        cityNDistricts={calc.cityNDistricts}
        cityPriceIsLive={calc.cityPriceIsLive}
        {cityPriceDated}
        cityHistorical={calc.cityHistorical}
        citySinceBaselinePct={calc.citySinceBaselinePct}
        cityBaselineYear={calc.cityBaselineYear}
        cityBaselineMedian={calc.cityBaselineMedian}
        cityTrendPublishable={calc.cityTrendPublishable}
        estatCatUrl={calc.estatCatUrl}
      />
    {/if}
  </section>
</main>

<ExplainerBand
  anchor={calc.anchor}
  downPayPct={calc.downPayPct}
  cashEroded={calc.cashEroded}
  headlineMonth={calc.headlineRefPeriod}
  basketMonth={calc.basketRefPeriod}
/>

<SiteFooter page="calc" />

<style>
  /* On a wide screen the header is sticky, so an unadorned #main jump parks
     the first heading underneath it. `--masthead-h` is what is stuck, and this
     is the offset that makes the skip link land the reader on visible content. */
  #main {
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  /* Clear of the strip above it, and of the band's rule below. */
  .calc > :global(details.how) {
    margin: 30px 0 22px;
  }
  /* In the national strip's register, which is the section under it. */
  .more {
    margin-top: 40px;
  }
  .more-head {
    display: flex;
    align-items: baseline;
    gap: 12px;
    margin-bottom: 14px;
  }
  .more-head h2 {
    margin: 0;
    font-weight: 700;
    font-size: var(--fs-body);
    letter-spacing: 0.02em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .more-head .rule {
    flex: 1;
    height: 1px;
    background: var(--line);
  }
  /* The data-failed state. Sized and styled like a card rather than a one-line
     error, because it is the whole page for as long as it is up — and set on
     the page's own left edge rather than centred in the window, which put the
     one thing a reader had left 400px right of the heading above it. */
  .load-fail {
    max-width: 46ch;
    margin: 44px 0;
    padding: 20px 22px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-left: 2px solid var(--erode);
    border-radius: 0 var(--radius) var(--radius) 0;
  }
  .load-fail h2 {
    font-family: var(--serif);
    font-size: var(--fs-h2);
    line-height: 1.2;
    margin: 0;
  }
  .load-fail p {
    font-size: var(--fs-lead);
    line-height: 1.6;
    color: var(--ink-2);
    margin: 10px 0 0;
  }
  .load-fail p.small {
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .load-fail .retry {
    margin-top: 14px;
    padding: 9px 16px;
    font-family: var(--sans);
    font-size: var(--fs-lead);
    font-weight: 600;
    color: var(--surface);
    background: var(--real);
    border: 0;
    border-radius: var(--radius);
    cursor: pointer;
  }
  .load-fail .retry:hover:not(:disabled) {
    background: var(--real-ink);
  }
  .load-fail .retry:disabled {
    opacity: 0.55;
    cursor: default;
  }

  /* Calculator */
  .calc {
    padding-top: 26px;
  }
  .calc h1 {
    font-family: var(--serif);
    /* The weight every other page's title is set in: at 600 this one heading
       cost a second 79 kB serif file. */
    font-weight: 700;
    font-size: var(--fs-title);
    letter-spacing: -0.015em;
    line-height: 1.1;
    margin: 0 0 8px;
  }
  /* The measure: one sentence across the whole frame is a line a reader loses
     their place in. */
  .lede {
    max-width: var(--measure);
    margin: 0 0 16px;
    font-size: var(--fs-lead);
    line-height: 1.45;
    color: var(--ink-2);
  }
  /* Two short sentences here, and the measure broke the second in half. */
  @media (min-width: 1024px) {
    .lede {
      max-width: none;
    }
  }
  /* A 360x740 phone has to reach the salary field AND the first answer under
     it without a scroll, so the gap above the title is the one to give up. */
  @media (max-width: 820px) {
    .calc {
      padding-top: 16px;
    }
    .lede {
      font-size: var(--fs-body);
      margin-bottom: 12px;
    }
  }
</style>
