<script>
  /**
   * `/how/` — Bulgaria's official figures, on a page of their own.
   *
   * **Why this is a page and not a section of the calculator.** One page ranks
   * for one cluster of queries, and `/` is answering «сметни моята инфлация».
   * Nothing on it answers «каква е инфлацията в България», «колко взима
   * данъкът» or «колко струва квадратът в София» — informational questions
   * with no calculator in them, asked by people who will never type a salary
   * into anything. `docs/seo.md` costs the entry out; `docs/how-it-works.md` is
   * the same explanation written for a contributor, and this is it written for
   * a reader, in both languages, with the figures rendered rather than typed.
   *
   * **Every number here is the country's and none is the reader's.** There is
   * no input on this page and there must never be one: every value it reads off
   * `Calculator` is a function of the published payloads alone, and each takes
   * payloads rather than scalars precisely so a reader's figure cannot be
   * threaded into one (calculator.svelte.js §"Derived: the country, with nobody
   * in it"). The tax
   * wedge is the case that matters: a PERSONAL effective rate is closed on any
   * shareable surface because it inverts to the salary (P2), and the system's
   * own curve is the version the closed list leaves open. `WedgeChart` is
   * mounted by the results card too and draws whatever it is handed, so what
   * keeps the reader off this page's picture is `systemWedgeCurve` —
   * `view/country.js#wedgeCurve` has no `pay` parameter and passes no markers.
   *
   * **`syncWithData` is deliberately not called.** It seeds the basket
   * sliders, adopts the live mortgage rate into the reader's field and clamps
   * their term — three pieces of calculator state, none of which exists here.
   * Running it would be work with no output; more to the point, an `$effect`
   * on a page that renders no inputs is where an input eventually gets added.
   */
  import { onMount } from "svelte";
  import { lang, langHref } from "./lib/stores.js";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import CityMove from "./lib/CityMove.svelte";
  import WedgeChart from "./lib/WedgeChart.svelte";
  import LabourCostChart from "./lib/LabourCostChart.svelte";
  import DataLate from "./components/DataLate.svelte";
  import PayrollNote from "./lib/PayrollNote.svelte";
  import { Calculator } from "./lib/calculator.svelte.js";
  import { COPY, HOME, t } from "./lib/content.js";
  import { scrollCue } from "./lib/scrollCue.js";
  import { QUARTERS, countryFirstScreen, unemploymentHistory } from "./lib/view/country.js";
  import { monthsSplit as monthsAreSplit } from "./lib/view/results.js";
  import {
    euro,
    number,
    integer,
    percentSigned,
    periodLong,
    quarterName,
    dateShort,
    httpUrl,
  } from "./lib/format.js";
  import {
    hitW,
    hitX,
    niceTicks,
    pathOf,
    plotX,
    plotY,
    sparkY,
    tickAt,
    yearTicks,
  } from "./lib/plot.js";

  /**
   * The published payloads: read off disk by `scripts/prerender.mjs`, so the
   * served HTML carries the figures a crawler — and an agent citing them —
   * would otherwise have to run the bundle to see, and fetched by `how-main.js`
   * before it mounts, so the live page's first frame carries them too.
   */
  const { payloads = null, servedLang = null } = $props();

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
  onMount(() => calc.load(payloads));

  const fmt = (x, d = 1) => number(x, d, $lang);
  const fmt0 = (x) => integer(x, $lang);
  const money = (x, d = 0) => euro(x, $lang, d);

  // Whether Eurostat's flash has the all-items rate a month ahead of the
  // divisions. §инфлацията prints both figures and then explains the gap
  // between them, and which explanation is TRUE depends on this — see
  // `view/results.js#monthsSplit`, which the calculator's explainer branches on too.
  const monthsSplit = $derived(
    monthsAreSplit({ headlineMonth: calc.headlineRefPeriod, basketMonth: calc.basketRefPeriod })
  );

  // Dates and periods come out as a `{bg, en}` PAIR, not as one string picked
  // by `$lang`, and that is the difference between a page a crawler can read
  // and one it half can. Both languages ship in the DOM at once here (the rule
  // in `tokens.css` hides one), so a caption assembled from `$lang` puts «юли
  // 2026 г.» inside the English span — invisible to a reader, who only ever
  // sees the other one, and served verbatim to whatever indexes the HTML.
  /**
   * The period a figure describes, carrying НСИ's own provisional marker where
   * they have one.
   *
   * НСИ star a whole year until they finalise it, and 2026 is starred. The
   * calculator says so on both of its НСИ credit lines — «… · 2026-Q1
   * (предварителни данни)» — and this page, whose entire job is provenance, was
   * showing the same cell as settled in four places: the wage card, the
   * years-of-pay card, the ladder's caption and the quarterly wage table. A
   * figure the publisher will revise, shown as final, tells the reader more
   * certainty than exists (P4).
   *
   * The marker is `COPY.srcPrelim`, the one both calculator credit lines
   * already share, rather than a second string here: two keys holding the same
   * sentence is how one of them ends up saying something the other does not.
   */
  const when = (p, preliminary = false) => ({
    bg: periodLong(p, "bg") + (preliminary ? t(COPY.srcPrelim, "bg") : ""),
    en: periodLong(p, "en") + (preliminary ? t(COPY.srcPrelim, "en") : ""),
  });
  /** True while НСИ have not finalised the quarter the wage figures come from.
      Both НСИ payloads carry the same quarter under the same marker, and the
      by-activity one is where every wage on this page comes from. */
  const wagesArePreliminary = $derived(Boolean(calc.data.sectorSalary?.is_preliminary));
  /**
   * WHICH date is on the имот.bg figures, said out loud.
   *
   * They carry two different facts. `snapshot_date` is имот.bg's own newest
   * published snapshot, read off that city's `<select name="date">` — the day
   * the SOURCE published the number — and `as_of` is the day our pipeline
   * fetched it. A page that serves no parseable snapshot list leaves the first
   * null, which is the case for the payload currently shipped, so printing
   * whichever is available with no qualifier lets our download date read as
   * имот.bg's publication date.
   *
   * Same two strings as `App.svelte`, so the two pages cannot come to
   * different words for the same distinction.
   */
  const imotDated = $derived(
    calc.refCityPriceSnapshot
      ? {
          bg: t(COPY.srcDatedByPage, "bg", { d: dateShort(calc.refCityPriceSnapshot, "bg") }),
          en: t(COPY.srcDatedByPage, "en", { d: dateShort(calc.refCityPriceSnapshot, "en") }),
        }
      : {
          bg: t(COPY.srcDatedByFetch, "bg", { d: dateShort(calc.refCityPriceAsOf, "bg") }),
          en: t(COPY.srcDatedByFetch, "en", { d: dateShort(calc.refCityPriceAsOf, "en") }),
        }
  );
  /** A period that is already language-independent — a year, an ISO effective date. */
  const asIs = (v) => ({ bg: String(v ?? ""), en: String(v ?? "") });

  // The two Eurostat extracts this page cites for figures that are not
  // per-category: the all-items headline and unemployment. Same reasoning as
  // the strip's — they point at the exact dissemination query behind the
  // number rather than the Data Browser table, which silently defaults to
  // CP01/Food for the first and to the dataset's default geo for the second.
  const ESTAT_HEADLINE_URL =
    "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=BG&coicop18=TOTAL&unit=RCH_A&lastTimePeriod=12";
  // The `sinceTimePeriod` is the connector's own — `sources/eurostat.py#UNEMPLOYMENT_SINCE_PERIOD`
  // — so the extract returns the window the chart below was drawn from. A
  // shorter one would answer a reader checking the peak with a series that does
  // not contain it.
  const ESTAT_UNEMPLOYMENT_URL =
    "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/une_rt_m?geo=BG&s_adj=SA&sex=T&age=TOTAL&unit=PC_ACT&sinceTimePeriod=2000-01";
  // The shares in the basket table's own column. Their cube is not the rates'
  // — a row's ↗ is a `prc_hicp_minr` query and returns no weight — so this is
  // the one place on the page `prc_hicp_iw` is reachable from.
  const ESTAT_WEIGHTS_URL =
    "https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_iw/default/table?lang=en";
  const ESTAT_SES_URL =
    "https://ec.europa.eu/eurostat/databrowser/view/earn_ses_monthly/default/table?lang=en";
  const DV_URL = "https://dv.parliament.bg/";
  // What dates the four payroll figures. `DV_URL` is the gazette's landing
  // page and cannot be a per-issue permalink, so under P9 the caption has to
  // carry the instrument: «бр. 68 от 28.07.2026» is what ДВ's own archive is
  // searched by, and it moves with the next ЗБДОО rather than staying true by
  // accident. The year is the fallback for a parameter set assembled from
  // several acts, where no single issue is true of it.
  const dvWhen = $derived.by(() => {
    const { gazetteIssue, gazetteDate, effectiveYear } = calc.systemWedge;
    if (!gazetteIssue) return asIs(effectiveYear);
    return {
      bg: t(COPY.howSrcDvIssue, "bg", { issue: gazetteIssue, date: dateShort(gazetteDate, "bg") }),
      en: t(COPY.howSrcDvIssue, "en", { issue: gazetteIssue, date: dateShort(gazetteDate, "en") }),
    };
  });
  // The minimum wage is the one tile a decree can move ahead of the set, and
  // then it is dated by that decree's issue and not by the set's.
  const minWageWhen = $derived.by(() => {
    const own = calc.systemWedge.minWageGazette;
    if (!own) return dvWhen;
    return {
      bg: t(COPY.howSrcDvIssue, "bg", { issue: own.issue, date: dateShort(own.date, "bg") }),
      en: t(COPY.howSrcDvIssue, "en", { issue: own.issue, date: dateShort(own.date, "en") }),
    };
  });
  // The same citation for the ТЗПБ appendix, which dates itself off a different
  // block: `work_accident` carries the gazette pair of the act it was fetched
  // from, and `systemWedge`'s is the entry's own. They agree today because one
  // ЗБДОО sets both, and they are read apart so the day they stop agreeing the
  // caption under the chart still names the act the chart was drawn from.
  const tzpbWhen = $derived.by(() => {
    const { gazetteIssue, gazetteDate } = calc.systemLabourCost;
    return {
      bg: t(COPY.howSrcDvIssue, "bg", {
        issue: integer(gazetteIssue, "bg"),
        date: dateShort(gazetteDate, "bg"),
      }),
      en: t(COPY.howSrcDvIssue, "en", {
        issue: integer(gazetteIssue, "en"),
        date: dateShort(gazetteDate, "en"),
      }),
    };
  });
  const unemployment = $derived(unemploymentHistory(calc.data.unemployment));

  /**
   * The sentence and the six tiles at the top, each read in
   * `view/country.js#countryFirstScreen`, under the payroll law in force on the
   * reader's day like every other payroll figure here.
   */
  const first = $derived(
    countryFirstScreen({
      hicpHeadline: calc.data.hicpHeadline,
      sectorSalary: calc.data.sectorSalary,
      salaryDist: calc.data.salaryDist,
      payroll: calc.payrollNow,
      unemployment: calc.data.unemployment,
    })
  );
  /**
   * Which way a change went, at the decimal it is printed at, so the sentence
   * never calls a figure that prints as 0,0 a rise or a fall.
   */
  const way = (x) => (!Number.isFinite(x) || Math.abs(x) < 0.05 ? "flat" : x > 0 ? "up" : "down");
  const abs1 = (x) => fmt(Math.abs(x));
  /** A figure in both languages at once, for a tile's `{bg, en}` slots. */
  const both = (write) => ({ bg: write("bg"), en: write("en") });
  /** «година по-рано: …» under a tile, or nothing where no cell was printed. */
  const yearAgo = (cell, write) =>
    cell ? both((l) => t(COPY.mktTileYearAgo, l, { v: write(cell.value, l) })) : null;
  /** The gazette issue that prints a payroll figure, or the year it is in force for. */
  const dvIssue = (gazette, year) =>
    gazette
      ? both((l) =>
          t(COPY.howSrcDvIssue, l, { issue: gazette.issue, date: dateShort(gazette.date, l) })
        )
      : asIs(year);

  /** The sparkline box, drawn 1:1 like `/market/`'s. */
  const SP_W = 108,
    SP_H = 26;
  const sparkOf = (series) =>
    series.points
      .map(
        (p, i) =>
          `${i ? "L" : "M"}${plotX(i, series.points.length, SP_W).toFixed(2)} ` +
          `${sparkY(p.value, series, SP_H).toFixed(2)}`
      )
      .join(" ");

  /**
   * The sections, as the row of links under the sentence: what prices did,
   * where the money goes, what the state takes, what people earn, who has no
   * work, and the two subjects whose own pages go deeper.
   */
  const SECTIONS = [
    { href: "#inflation", label: { bg: "Инфлация", en: "Inflation" } },
    { href: "#basket", label: { bg: "Кошницата", en: "The basket" } },
    { href: "#pay", label: { bg: "Данъци", en: "Tax" } },
    { href: "#ladder", label: { bg: "Заплати", en: "Pay" } },
    { href: "#work", label: { bg: "Безработица", en: "Unemployment" } },
    { href: "#loan", label: { bg: "Кредит", en: "Loans" } },
    { href: "#home", label: { bg: "Жилища", en: "Homes" } },
  ];
  // The box the one chart on this page is drawn in, in its own units, and the
  // same numbers `/credit/` uses so the two pages' plots read at one scale.
  // `chart.css` holds the furniture around it.
  const CH_W = 600,
    CH_H = 150;
  const yOf = (v, axis) => plotY(v, axis, CH_H);
  const xOf = (i, n) => plotX(i, n, CH_W);
  const hitOf = (i, n) => hitX(i, n, CH_W);
  const bandOf = (n) => hitW(n, CH_W);
  // A year rule's x. `yearTicks` answers in a percentage, so one value places
  // both the HTML label in the gutter and the rule inside the box; this is the
  // inverse, through the same width, so the two land on the same column.
  const yearX = (at) => (at / 100) * CH_W;
  const xTicks = (series) => yearTicks(series, CH_W);

  // The index of all twenty-seven city pages, and the fallback only. Each city
  // row carries its own page and `cityHome.sourceUrl` is what the cards use —
  // this is what a card links to when the payload has not loaded, which is the
  // one state in which no city has been chosen to link to.
  const IMOT_URL = "https://www.imot.bg/sredni-ceni";
</script>

<svelte:head>
  <!-- Only the title, for the reason `App.svelte` carries at length: a
       `<meta name="description">` here does NOT replace the one in
       how/index.html — Svelte appends it and a crawler reads the first of the
       two. The description belongs in the entry file. -->
  <title>{t(COPY.howTitle, $lang)}</title>
</svelte:head>

<SiteHeader page="/how/" tagline={COPY.taglineFigures} />

<!--
  One stat block, used about a dozen times below.

  `label` and `source` arrive as `{bg, en}` pairs and both languages are
  rendered into the DOM, hidden by the rule in `tokens.css`. That is not a
  detail here: the served HTML is what a crawler and a citing agent read, and a
  caption assembled from `$lang` would reach them in one language — the same
  reason every paragraph on this page is a `.l-bg` / `.l-en` pair rather than a
  `t(...)` call.

  `when` is the period the figure DESCRIBES, never the day we fetched it. P3
  and P4 both hang off it, and on a page that may be served for longer than its
  data is current it is also the mitigation: a figure that fell behind is
  visibly behind rather than silently wrong.
-->
{#snippet stat(value, label, source, href, period)}
  <div class="stat">
    <div class="sv mono">{value}</div>
    <div class="sl">
      <span class="l-bg">{label.bg}</span>
      <span class="l-en">{label.en}</span>
    </div>
    <div class="ss">
      <!-- The publisher and the period are two elements rather than one
           `COPY.howSrc` string, because they answer different questions and the
           page needs one of them answerable without reading. Eighteen figures
           come from six publishers and one of them is us; set at one weight in
           one colour, WHOSE a figure is can only be found by reading every
           caption in turn, and the reader most likely to want it — somebody
           deciding what to attribute a number to — is the one least likely to
           read eighteen captions. The publisher takes the page's ink and the
           period keeps the muted tone it had, so the six names carry down the
           column and the dates stay furniture.

           `COPY.howSrc` still assembles the same line under the tables, where
           there is one caption rather than a column of them and nothing to
           scan. The separator is spelled here because it sits BETWEEN the two
           elements: `::before` content is not in the accessible name, and a
           caption announced as «Държавен вестникбр. 68» is the cost of keeping
           the punctuation in the stylesheet. -->
      <a href={httpUrl(href)} target="_blank" rel="noopener">
        <b class="pub">
          <span class="l-bg">{source.bg}</span>
          <span class="l-en">{source.en}</span>
        </b>
        ·
        <span class="per">
          <span class="l-bg">{period.bg}</span>
          <span class="l-en">{period.en}</span>
        </span>
      </a>
    </div>
  </div>
{/snippet}

<!--
  A tile on the first screen: `stat` with how the figure moved under it and,
  where the payload carries a series, its history drawn small. The history's
  figures are in the section below, so the picture is not announced on its own.
-->
{#snippet tile(value, change, spark, label, source, href, period)}
  <div class="stat">
    <div class="sv mono">{value}</div>
    {#if change}
      <div class="sd mono">
        <span class="l-bg">{change.bg}</span>
        <span class="l-en">{change.en}</span>
      </div>
    {/if}
    {#if spark?.points?.length > 2}
      <svg class="spark" viewBox="0 0 {SP_W} {SP_H}" aria-hidden="true">
        <path class="plot-line" d={sparkOf(spark)} />
      </svg>
    {/if}
    <div class="sl">
      <span class="l-bg">{label.bg}</span>
      <span class="l-en">{label.en}</span>
    </div>
    <div class="ss">
      <!-- The publisher and the period are two elements rather than one
           `COPY.howSrc` string, because they answer different questions and the
           page needs one of them answerable without reading. Eighteen figures
           come from six publishers and one of them is us; set at one weight in
           one colour, WHOSE a figure is can only be found by reading every
           caption in turn, and the reader most likely to want it — somebody
           deciding what to attribute a number to — is the one least likely to
           read eighteen captions. The publisher takes the page's ink and the
           period keeps the muted tone it had, so the six names carry down the
           column and the dates stay furniture.

           `COPY.howSrc` still assembles the same line under the tables, where
           there is one caption rather than a column of them and nothing to
           scan. The separator is spelled here because it sits BETWEEN the two
           elements: `::before` content is not in the accessible name, and a
           caption announced as «Държавен вестникбр. 68» is the cost of keeping
           the punctuation in the stylesheet. -->
      <a href={httpUrl(href)} target="_blank" rel="noopener">
        <b class="pub">
          <span class="l-bg">{source.bg}</span>
          <span class="l-en">{source.en}</span>
        </b>
        ·
        <span class="per">
          <span class="l-bg">{period.bg}</span>
          <span class="l-en">{period.en}</span>
        </span>
      </a>
    </div>
  </div>
{/snippet}

<!-- The Eurostat disclosure obligation, attached to each of the figures it
     applies to rather than stated once at the foot: the sum over the thirteen
     divisions, the modelled ladder, and the €/m² median across имот.bg's
     districts with the change since that city's baseline year built on it are
     OURS, and Eurostat's terms permit derivation on condition that it is
     disclosed. The link carries the reader to the full wording, including the
     non-responsibility clause.

     `check` is the query that RE-RUNS the derivation, and it is optional
     because only one of the three has a single one. A licence discharged one
     paragraph above the number does nothing for the reader who thinks the
     number is invented, so where a sum can be reproduced from one extract the
     disclosure carries it — Σ over the divisions is that case, and
     `view/basket.js#basketSumQuery` says why the shares are not a second link.
     The ladder's two inputs are already linked, one each, in the caption
     directly above it; the €/m² median's is the card's own link, which is the
     district page the median was taken across. -->

{#snippet ours(check = "", note = null)}
  <!-- A list of one gets no number, `/market/`'s rule: «провери 1» announces a
       second link that is not there. -->
  {@const checks = [check].flat().filter(Boolean)}
  <p class="ours">
    <span class="l-bg">
      {#if note}{note.bg}{:else}{COPY.oursNote.bg}{/if}
      {#each checks as url, i (url)}
        <a href={httpUrl(url)} target="_blank" rel="noopener">
          провери{checks.length > 1 ? ` ${i + 1}` : ""}
        </a>&nbsp;
      {/each}
      <a href="/legal/#sources">{COPY.oursMoreK.bg} →</a>
    </span>
    <span class="l-en">
      {#if note}{note.en}{:else}{COPY.oursNote.en}{/if}
      {#each checks as url, i (url)}
        <a href={httpUrl(url)} target="_blank" rel="noopener">
          check{checks.length > 1 ? ` ${i + 1}` : ""}
        </a>&nbsp;
      {/each}
      <a href="{langHref('/legal/', 'en')}#sources">{COPY.oursMoreK.en} →</a>
    </span>
  </p>
{/snippet}

<!-- Between the header and the page, where the calculator puts the same
     warning. `calc.dataOverdue` is empty until `load()` has run in the reader's
     own tab: the verdict is a function of the clock and the build's clock is
     not the reader's, which is why the constructor deliberately does not seed
     it (calculator.svelte.js). -->
<DataLate notice={calc.dataNotice} />

<main id="main" class="wrap how">
  <h1>
    <span class="l-bg">Инфлация, заплати и данъци в България</span>
    <span class="l-en">Inflation, wages and tax in Bulgaria</span>
  </h1>

  <!-- One sentence with the two figures a reader most asks for, both from
       the tiles under it, so the sentence and a tile cannot quote two
       periods; the wage's quarter is on its tile, one line down. Its
       comparison is НСИ's own cell for a year earlier, never a change worked
       out from theirs (docs/legal.md §НСИ). -->
  {#if first.inflation}
    {@const prices = way(first.inflation.value)}
    <p class="lead">
      <span class="l-bg">
        За 12-те месеца до {periodLong(first.inflation.refPeriod, "bg")} цените в България
        {#if prices === "up"}са се вдигнали с {abs1(
            first.inflation.value
          )}%{:else if prices === "down"}са паднали с {abs1(first.inflation.value)}%{:else}са
          останали на нивото си{/if}{#if first.wage}, а средната брутна заплата е {euro(
            first.wage.value,
            "bg"
          )}{#if first.wage.yearAgo}, при {euro(first.wage.yearAgo.value, "bg")} година по-рано{/if}{/if}.
      </span>
      <span class="l-en">
        In the 12 months to {periodLong(first.inflation.refPeriod, "en")} prices in Bulgaria
        {#if prices === "up"}rose {abs1(first.inflation.value)}%{:else if prices === "down"}fell
          {abs1(first.inflation.value)}%{:else}held level{/if}{#if first.wage}, and the average
          gross wage is {euro(first.wage.value, "en")}{#if first.wage.yearAgo}, against {euro(
              first.wage.yearAgo.value,
              "en"
            )} a year earlier{/if}{/if}.
      </span>
    </p>
  {/if}

  <!-- The sections before the tiles, `/market/`'s order: at 360px six tiles
       run past the first screen, and the way to a section may not. -->
  <CityMove
    label={t(COPY.tocNavK, $lang)}
    links={SECTIONS.map((s) => ({ href: s.href, label: t(s.label, $lang) }))}
  />

  <div class="stats tiles">
    {#if first.inflation}
      {@render tile(
        `${fmt(first.inflation.value)}%`,
        null,
        null,
        COPY.howKHeadline,
        COPY.srcEurostat,
        first.inflation.apiUrl || ESTAT_HEADLINE_URL,
        first.inflation.isFlash
          ? both((l) => periodLong(first.inflation.refPeriod, l) + t(COPY.srcFlash, l))
          : when(first.inflation.refPeriod)
      )}
    {/if}
    {#if first.sinceEuro}
      {@render tile(
        percentSigned(first.sinceEuro.value, 1, $lang),
        null,
        null,
        COPY.howKSinceEuro,
        COPY.howSrcOurEstat,
        first.sinceEuro.apiUrl,
        both((l) => `${periodLong(first.sinceEuro.from, l)} – ${periodLong(first.sinceEuro.to, l)}`)
      )}
    {/if}
    {#if first.wage}
      {@render tile(
        money(first.wage.value),
        yearAgo(first.wage.yearAgo, (v, l) => euro(v, l)),
        first.wage.spark,
        COPY.howKNationalWage,
        COPY.srcNsiWages,
        first.wage.sourceUrl,
        when(first.wage.refPeriod, first.wage.isPreliminary)
      )}
    {/if}
    {#if first.medianNet}
      {@render tile(
        money(first.medianNet.value),
        null,
        null,
        COPY.howKMiddleNet,
        COPY.howSrcOurLadder,
        first.medianNet.shapeUrl || ESTAT_SES_URL,
        when(first.medianNet.refPeriod, first.medianNet.isPreliminary)
      )}
    {/if}
    {#if first.minWage}
      {@render tile(
        money(first.minWage.value, 2),
        null,
        null,
        COPY.howKMinWage,
        COPY.howSrcDv,
        first.minWage.sourceUrl || DV_URL,
        dvIssue(first.minWage.gazette, first.minWage.year)
      )}
    {/if}
    {#if first.unemployment}
      {@render tile(
        `${fmt(first.unemployment.value)}%`,
        yearAgo(first.unemployment.yearAgo, (v, l) => `${number(v, 1, l)}%`),
        first.unemployment.spark,
        COPY.howKUnemp,
        COPY.srcEurostat,
        ESTAT_UNEMPLOYMENT_URL,
        when(first.unemployment.refPeriod)
      )}
    {/if}
  </div>
  {#if first.sinceEuro || first.medianNet}
    {@render ours(
      [first.sinceEuro?.apiUrl, first.medianNet?.shapeUrl, first.medianNet?.sourceUrl],
      COPY.howOursTiles
    )}
  {/if}

  <!-- 1 ------------------------------------------------------------------ -->
  <section id="inflation">
    <h2>
      <span class="l-bg">Каква е инфлацията и защо твоята е различна</span>
      <span class="l-en">What inflation is, and why yours is different</span>
    </h2>
    <p>
      <span class="l-bg">
        Официалната инфлация е едно число за цялата страна: с колко са по-скъпи нещата днес спрямо
        преди година. Цените ги събира НСИ всеки месец и НСИ изчислява от тях българския индекс;
        единните европейски правила и проверката дали са спазени са на Евростат, който публикува
        резултата. Вярно го взима дословно и не го пресмята наново, за да не се разминава с
        публикуваното.
      </span>
      <span class="l-en">
        Official inflation is one number for the whole country: how much dearer things are today
        than a year ago. NSI collects the prices every month and builds Bulgaria's index from them;
        the one common European method, and the check that it was followed, are Eurostat's, and
        Eurostat publishes the result. Vyarno takes it verbatim and never recomputes it, so it
        cannot drift from what is published.
      </span>
    </p>

    <div class="stats">
      {#if calc.data.hicpHeadline}
        {@render stat(
          `${fmt(calc.headline)}%`,
          COPY.howKHeadline,
          COPY.srcEurostat,
          ESTAT_HEADLINE_URL,
          when(calc.headlineRefPeriod)
        )}
      {/if}
      {#if calc.categories.length > 0}
        <!-- **The publisher slot says US, and the two cards are why.** This
             figure is Σ(w·r) over the thirteen divisions, which Eurostat has
             never printed — it runs about 0.16 pp from their all-items rate in
             the ordinary case and 1.3 pp during their flash, and it is standing
             beside that rate under a caption a reader reads as a byline. Named
             «Евростат» there it is their number, in their voice, differing from
             their own published one, on the page whose whole claim is that a
             reader can tell whose figure is whose. The inputs are still theirs
             and the link still goes to their table of them. -->
        {@render stat(
          `${fmt(calc.off)}%`,
          COPY.howKBasket,
          COPY.howSrcOurSum,
          calc.data.hicpCategories.source_url,
          when(calc.basketRefPeriod)
        )}
      {/if}
    </div>

    {#if calc.categories.length > 0}
      {@render ours(calc.basketSumUrl)}
    {/if}

    <!-- The two figures sit side by side, so the paragraph under them has to
         account for the whole of what a reader can see — and how much of the gap
         the January re-weighting explains depends on whether the two describe
         the same month. During Eurostat's flash they do not, and then most of
         the difference on screen is the fortnight rather than the method: on the
         payloads as this is written the two are 1.26 pp apart where a same-month
         pair is ~0.16 pp. So the cause is named before the method that would
         otherwise be made to carry it, exactly as `ExplainerBand.svelte` does
         over the same two months. Both cards already state their own period;
         this is the prose over them catching up.

         WRITTEN FOR SOMEBODY WHO HAS NEVER MET A PRICE INDEX. The earlier
         version explained the gap in the vocabulary of the method — «сбор на
         13-те групи с тазгодишните тегла», «прозорецът от дванадесет месеца
         минава през тази смяна» — and every one of those phrases needs the
         answer before it can be read. This is the paragraph a doubting reader
         opens FIRST, on the page that exists to remove doubt, so it says which
         number is which, then what changes in January, in the words somebody
         uses about their own shopping. The two figures are unchanged and so is
         the reason for the gap; what went is the requirement to already know. -->
    <p>
      <span class="l-bg">
        Първото число горе е инфлацията за цялата страна, точно както Евростат я публикува. Второто
        е наша сметка от числата на Евростат: сборът от 13-те групи, всяка умножена по това каква
        част от парите отива за нея. {monthsSplit
          ? t(COPY.explainSplitMonth, "bg", {
              headline: periodLong(calc.headlineRefPeriod, "bg"),
              basket: periodLong(calc.basketRefPeriod, "bg"),
            })
          : COPY.explainSameMonth.bg} Остава една разлика, от смятането:
        <b>всеки януари Евростат обновява кошницата</b>, защото хората харчат малко по-различно от
        предната година. Числото за последните 12 месеца хваща и старата, и новата кошница, а нашият
        сбор ползва само днешната. Затова двете се разминават съвсем малко.
      </span>
      <span class="l-en">
        The first figure above is inflation for the whole country, exactly as Eurostat publishes it.
        The second is our arithmetic on Eurostat's figures: the sum of the 13 groups, each
        multiplied by the share of the money that goes to it. {monthsSplit
          ? t(COPY.explainSplitMonth, "en", {
              headline: periodLong(calc.headlineRefPeriod, "en"),
              basket: periodLong(calc.basketRefPeriod, "en"),
            })
          : COPY.explainSameMonth.en} One difference is left, from the arithmetic:
        <b>every January Eurostat refreshes the basket</b>, because people spend a little
        differently than the year before. The figure for the last 12 months catches both the old
        basket and the new, and our sum uses only today's. That is why the two come out slightly
        apart.
      </span>
    </p>
    <p>
      <span class="l-bg">
        Твоята инфлация е същата сметка с твоите дялове. Ако храната е една трета от парите ти, а в
        националната кошница е една пета, поскъпването на храната тежи повече при теб.
      </span>
      <span class="l-en">
        Your own inflation is that same sum with your shares in it. If food is a third of your money
        where the national basket puts a fifth, food's price rise weighs more for you.
      </span>
    </p>
  </section>

  <!-- 2 ------------------------------------------------------------------ -->
  <section id="basket">
    <h2>
      <span class="l-bg">Кошницата: 13 групи, теглата им и колко е поскъпнала всяка</span>
      <span class="l-en">The basket: 13 groups, their weights, and how far each has risen</span>
    </h2>
    <p>
      <span class="l-bg">
        Цените се групират по европейска класификация (ECOICOP), която за България дава тринадесет
        групи. Делът на всяка група е каква част от всички пари, които домакинствата в страната
        харчат, отива за нея, и Евростат го публикува веднъж годишно. По-старите български таблици
        имат дванадесет групи, защото последната беше сборна: сега дванадесетата е застраховки и
        банкови услуги, а новата тринадесета покрива лична грижа, социални грижи и други услуги.
        Затова двете подредби не съвпадат.
      </span>
      <span class="l-en">
        Prices are grouped by a European classification (ECOICOP), which for Bulgaria gives thirteen
        groups. A group's share is how much of everything the country's households spend goes to it;
        Eurostat publishes it once a year. Older Bulgarian tables show twelve groups because the
        last one was a catch-all: the twelfth is now insurance and financial services and a new
        thirteenth covers personal care, social care and other services. That is why the two do not
        line up.
      </span>
    </p>

    {#if calc.categories.length > 0}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <!-- A scroll container IS interactive to a keyboard, and the rule cannot
           see that: without the attribute the arrow keys reach nothing, which
           is what WAI asks for on a scrollable region. The `role` and the name
           are the other half — a tab stop that announces nothing is worse than
           none. See the .scroll rule below. -->
      <div
        class="scroll"
        use:scrollCue
        role="region"
        tabindex="0"
        aria-label={t(COPY.howTblBasket, $lang)}
      >
        <table class="fig-table">
          <thead>
            <tr>
              <th scope="col">
                <span class="l-bg">{COPY.howColGroup.bg}</span>
                <span class="l-en">{COPY.howColGroup.en}</span>
              </th>
              <th scope="col" class="num">
                <span class="l-bg">{COPY.howColWeight.bg}</span>
                <span class="l-en">{COPY.howColWeight.en}</span>
              </th>
              <th scope="col" class="num">
                <span class="l-bg">{COPY.howColYoy.bg}</span>
                <span class="l-en">{COPY.howColYoy.en}</span>
              </th>
              <th scope="col">
                <span class="l-bg">{COPY.howColCheck.bg}</span>
                <span class="l-en">{COPY.howColCheck.en}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {#each calc.categories as cat (cat.cp_code)}
              <tr>
                <th scope="row">
                  <span class="l-bg">{cat.bg_name}</span>
                  <span class="l-en">{cat.en_name}</span>
                </th>
                <!-- The weight at the precision Eurostat publishes it, not at
                     the strip's. A reader following the ↗ link lands on 22.323,
                     and a table rounded to 22.3 beside it is a figure they
                     cannot match to the cube it claims to come from. -->
                <td class="num mono">{fmt(cat.weight_pct, 3)}%</td>
                <td class="num mono">{fmt(cat.annual_rate_pct)}%</td>
                <td class="mono lnk">
                  <a
                    href={httpUrl(calc.estatCatUrl(cat))}
                    target="_blank"
                    rel="noopener"
                    aria-label={t(COPY.detailEstatK, $lang, {
                      d: $lang === "bg" ? cat.bg_name : cat.en_name,
                    })}
                  >
                    ↗
                  </a>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <!-- **The caption is the weight column's citation and nothing else is.**
           Two Eurostat cubes meet in this table: the rate column is
           `prc_hicp_minr` and every row carries its own ↗ into it, and the
           share column is `prc_hicp_iw`, which no row links because no row is
           a query for it. Uncited, thirteen shares sit on the page with the
           dataset that publishes them named nowhere — the omission direction
           of `verify_wiring.mjs` §"the country page cites every Eurostat
           dataset it renders", and the one a reader cannot notice, because a
           figure with no link looks exactly like a figure whose link is
           elsewhere. -->
      <p class="cap">
        <a href={ESTAT_WEIGHTS_URL} target="_blank" rel="noopener">
          <span class="l-bg">
            {t(COPY.howSrc, "bg", {
              s: COPY.srcEurostat.bg,
              p: when(calc.basketRefPeriod).bg,
            })}
          </span>
          <span class="l-en">
            {t(COPY.howSrc, "en", {
              s: COPY.srcEurostat.en,
              p: when(calc.basketRefPeriod).en,
            })}
          </span>
        </a>
      </p>
      <p class="tool">
        <a href={langHref("/ceni/", $lang)}>
          <span class="l-bg">{COPY.prcFromHow.bg} →</span>
          <span class="l-en">{COPY.prcFromHow.en} →</span>
        </a>
      </p>
    {/if}
  </section>

  <!-- 3 ------------------------------------------------------------------ -->
  <section id="pay">
    <h2>
      <span class="l-bg">От бруто към нето: какво взимат данъкът и осигуровките</span>
      <span class="l-en">From gross to net: what tax and contributions take</span>
    </h2>
    <p>
      <span class="l-bg">
        От брутната заплата първо се удържат осигуровките за сметка на работника, а данъкът върху
        дохода се начислява върху остатъка. Ставките са в закона и се сменят с него, не с пазара.
      </span>
      <span class="l-en">
        Employee social contributions come out of the gross first, and income tax is charged on what
        is left. The rates are in statute and change with it rather than with the market.
      </span>
    </p>

    <div class="stats">
      {#if calc.data.payroll}
        {@render stat(
          `${fmt(calc.systemWedge.contributionRatePct, 2)}%`,
          COPY.howKContrib,
          COPY.howSrcDv,
          DV_URL,
          dvWhen
        )}
        {@render stat(
          `${fmt(calc.systemWedge.incomeTaxRatePct, 0)}%`,
          COPY.howKTax,
          COPY.howSrcDv,
          DV_URL,
          dvWhen
        )}
        {@render stat(
          money(calc.systemWedge.maxInsurable),
          COPY.howKCeiling,
          COPY.howSrcDv,
          DV_URL,
          dvWhen
        )}
        {@render stat(
          money(calc.systemWedge.minWageGross, 2),
          COPY.howKMinWage,
          COPY.howSrcDv,
          DV_URL,
          minWageWhen
        )}
      {/if}
    </div>
    <PayrollNote note={calc.payrollNote} announce />
    <p class="tool">
      <a href={langHref("/salary/", $lang)}>
        <span class="l-bg">{COPY.howToSalaryK.bg} →</span>
        <span class="l-en">{COPY.howToSalaryK.en} →</span>
      </a>
    </p>

    <p>
      <span class="l-bg">
        Данъкът е един за всички, но осигуровки се плащат само до определена заплата. Под тази
        граница от всяко увеличение се удържа едно и също. Над нея осигуровките спират, така че от
        увеличението остава само данъкът, и колкото по-висока е заплатата, толкова по-малка част от
        нея взима държавата. И кривата, и таблицата под нея са сметнати от ставките и границата
        горе. Никоя институция не ги публикува: никой не е длъжен да ги състави.
      </span>
      <span class="l-en">
        The tax is the same for everyone, but contributions are only paid up to a certain salary.
        Below that line the same share comes out of any raise. Above it contributions stop, so only
        the tax comes out of a raise, and the higher the pay, the smaller the share of it the state
        takes. Both the curve below and the table under it are worked out from the rates and the
        line above. No agency publishes them: nobody is obliged to put them together.
      </span>
    </p>

    <!-- **The shape, then the figures.** The finding on this section is that
         the share the state takes holds flat and then falls, and five rows ask
         a reader to hold five effective rates in their head and do the drawing
         themselves. The table stays and stays open: it is the exact figures, it
         is what a keyboard and a screen reader get, and it is what a journalist
         quotes — a picture is not a text alternative for itself.

         `$lib/WedgeChart.svelte` rather than a second drawing, and no markers:
         the results card mounts the same component over the reader's own
         contracts, and `systemWedgeCurve` is the curve with nobody standing on
         it (`view/country.js#wedgeCurve`). -->
    {#if calc.data.payroll && calc.systemWedgeCurve.points.length > 0}
      <figure class="wedge-fig">
        <WedgeChart wedge={calc.systemWedgeCurve} />
      </figure>
    {/if}

    {#if calc.data.payroll}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <!-- A scroll container IS interactive to a keyboard, and the rule cannot
           see that: without the attribute the arrow keys reach nothing, which
           is what WAI asks for on a scrollable region. The `role` and the name
           are the other half — a tab stop that announces nothing is worse than
           none. See the .scroll rule below. -->
      <div
        class="scroll"
        use:scrollCue
        role="region"
        tabindex="0"
        aria-label={t(COPY.howTblWedge, $lang)}
      >
        <table class="fig-table">
          <thead>
            <tr>
              <th scope="col" class="num">
                <span class="l-bg">{COPY.howColGross.bg}</span>
                <span class="l-en">{COPY.howColGross.en}</span>
              </th>
              <th scope="col" class="num">
                <span class="l-bg">{COPY.howColNet.bg}</span>
                <span class="l-en">{COPY.howColNet.en}</span>
              </th>
              <th scope="col" class="num">
                <span class="l-bg">{COPY.howColTaken.bg}</span>
                <span class="l-en">{COPY.howColTaken.en}</span>
              </th>
              <th scope="col" class="num">
                <span class="l-bg">{COPY.howColEffective.bg}</span>
                <span class="l-en">{COPY.howColEffective.en}</span>
              </th>
              <th scope="col" class="num">
                <span class="l-bg">{COPY.howColMarginal.bg}</span>
                <span class="l-en">{COPY.howColMarginal.en}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {#each calc.systemWedge.rungs as rung (rung.gross)}
              <tr class:mark={rung.atCeiling}>
                <th scope="row" class="num mono">
                  {money(rung.gross)}
                  {#if rung.atCeiling}
                    <span class="tag">
                      <span class="l-bg">{COPY.howAtCeiling.bg}</span>
                      <span class="l-en">{COPY.howAtCeiling.en}</span>
                    </span>
                  {/if}
                </th>
                <td class="num mono">{money(rung.net)}</td>
                <td class="num mono">{money(rung.deductions)}</td>
                <td class="num mono">{fmt(rung.effectivePct)}%</td>
                <td class="num mono">{fmt(rung.marginalPct)}%</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <!-- The table is computed from the four figures above it, so it carries
           their citation rather than a year of its own. Two captions on one
           section naming one publisher at two levels of precision is a reader
           working out which of them is the instrument. -->
      <p class="cap">
        <span class="l-bg">{t(COPY.howSrc, "bg", { s: COPY.howSrcDv.bg, p: dvWhen.bg })}</span>
        <span class="l-en">{t(COPY.howSrc, "en", { s: COPY.howSrcDv.en, p: dvWhen.en })}</span>
      </p>
    {/if}

    <!-- **The second denominator, and it gets its own picture rather than a
         second series on the one above.** Everything up to here is a share of
         the GROSS salary; everything below is a share of what the job costs.
         They are the same euros — 22,4% and 34,7% — and drawn on one axis a
         reader cannot say which they are looking at. Both charts mark €2300 so
         the two can be lined up vertically, and neither shares the other's
         y-axis. -->
    {#if calc.data.payroll && calc.systemLabourCost.points.length > 0}
      <h3>
        <span class="l-bg">Колко струва един работник</span>
        <span class="l-en">What a worker costs</span>
      </h3>
      <p>
        <span class="l-bg">
          Освен брутото работодателят внася и своя част от същите пет фонда, <b>
            {fmt(calc.systemLabourCost.employerRatePct, 2)}%
          </b>
          върху същия осигурителен доход и до същата граница, плюс вноска за трудова злополука между
          <b>{fmt(calc.systemLabourCost.workAccidentMinPct, 1)}%</b>
          и <b>{fmt(calc.systemLabourCost.workAccidentMaxPct, 1)}%</b> според дейността. Под
          границата
          <b>{fmt(calc.systemLabourCost.peakWedgePct)}%</b> от целия разход за труд не стига до заплатата
          на работника, а над нея делът пада: осигуровките спират, заплатата не. В този дял е и вноската
          за втората му пенсия: тя не стига до заплатата, но отива в негова собствена сметка в пенсионен
          фонд.
        </span>
        <span class="l-en">
          On top of the gross, the employer pays its own share of the same five funds, <b>
            {fmt(calc.systemLabourCost.employerRatePct, 2)}%
          </b>
          on the same insurable income, under the same ceiling, plus a work-accident contribution of
          <b>{fmt(calc.systemLabourCost.workAccidentMinPct, 1)}%</b>
          to <b>{fmt(calc.systemLabourCost.workAccidentMaxPct, 1)}%</b> depending on the activity.
          Under the ceiling <b>{fmt(calc.systemLabourCost.peakWedgePct)}%</b> of the whole cost of employment
          never reaches the worker's pay, and above it the share falls: contributions stop, the salary
          does not. That share includes the contribution to their second-pillar pension, which misses
          their pay but goes to an account of their own at a pension fund.
        </span>
      </p>
      <figure class="wedge-fig">
        <LabourCostChart cost={calc.systemLabourCost} />
      </figure>
      <!-- P3: the ТЗПБ figures are the only ones on this page read out of a
           fetched act rather than a transcribed table, so the appendix that
           sets them is named and its ДВ permalink is the link. -->
      {#if calc.systemLabourCost.sourceUrl}
        <p class="cap">
          <span class="l-bg">
            източник: <a href={calc.systemLabourCost.sourceUrl} target="_blank" rel="noopener">
              Държавен вестник · ЗБДОО 2026, {calc.systemLabourCost.appendix}
            </a>
            · {tzpbWhen.bg}
          </span>
          <span class="l-en">
            source: <a href={calc.systemLabourCost.sourceUrl} target="_blank" rel="noopener">
              State Gazette · State Social Insurance Budget Act 2026 (ЗБДОО), {calc.systemLabourCost
                .appendix}
            </a>
            · {tzpbWhen.en}
          </span>
        </p>
      {/if}
    {/if}
  </section>

  <!-- 4 ------------------------------------------------------------------ -->
  <section id="ladder">
    <h2>
      <span class="l-bg">Къде сяда една заплата в страната</span>
      <span class="l-en">Where a salary sits in the country</span>
    </h2>
    <!-- **The figure, then the table, then how they were made.** A reader who
         came for the average wage — the one figure on this section, and the
         one nobody publishing it puts on a page of its own — met 121 words of
         method first and the number 588px below the heading, which is off a
         phone screen. The method has not moved out of anyone's way: it sits
         under the table, where the two caveats already are, in the order
         `docs/writing-style.md` §"Sentence length is a review note" sets out —
         the answer, then what qualifies it, then how it was produced. -->
    <div class="stats">
      {#if calc.data.sectorSalary}
        {@render stat(
          money(calc.payLadderRows.anchorGross),
          COPY.howKNationalWage,
          COPY.srcNsiWages,
          calc.payLadderRows.anchorUrl,
          when(calc.payLadderRows.anchorPeriod, wagesArePreliminary)
        )}
      {/if}
    </div>

    {#if calc.payLadderRows.anchorGross > 0 && calc.data.salaryDist}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <!-- A scroll container IS interactive to a keyboard, and the rule cannot
           see that: without the attribute the arrow keys reach nothing, which
           is what WAI asks for on a scrollable region. The `role` and the name
           are the other half — a tab stop that announces nothing is worse than
           none. See the .scroll rule below. -->
      <div
        class="scroll"
        use:scrollCue
        role="region"
        tabindex="0"
        aria-label={t(COPY.howTblLadder, $lang)}
      >
        <table class="fig-table">
          <thead>
            <tr>
              <th scope="col">
                <span class="l-bg">{COPY.howColRung.bg}</span>
                <span class="l-en">{COPY.howColRung.en}</span>
              </th>
              <th scope="col" class="num">
                <span class="l-bg">{COPY.howColGross.bg}</span>
                <span class="l-en">{COPY.howColGross.en}</span>
              </th>
              <th scope="col" class="num">
                <span class="l-bg">{COPY.howColNet.bg}</span>
                <span class="l-en">{COPY.howColNet.en}</span>
              </th>
              <th scope="col">
                <span class="l-bg">{COPY.howColBasis.bg}</span>
                <span class="l-en">{COPY.howColBasis.en}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {#each calc.payLadderRows.rungs as rung (rung.cut)}
              <tr>
                <th scope="row" class="mono">P{rung.cut}</th>
                <td class="num mono">{money(rung.gross)}</td>
                <td class="num mono">{money(rung.net)}</td>
                <td>
                  {#if rung.atMinWage}
                    <!-- Neither of the other two, and the difference is the
                         column's whole point: the figure on this row came out
                         of the ЗБДОО rather than out of Eurostat's survey or
                         out of an interpolation between two of their points.
                         See `mirror.js#flooredCuts`. -->
                    <span class="soft">
                      <span class="l-bg">{COPY.howAtMinWage.bg}</span>
                      <span class="l-en">{COPY.howAtMinWage.en}</span>
                    </span>
                  {:else if rung.surveyed}
                    <span class="l-bg">{COPY.howSurveyed.bg}</span>
                    <span class="l-en">{COPY.howSurveyed.en}</span>
                  {:else}
                    <span class="soft">
                      <span class="l-bg">{COPY.howModelled.bg}</span>
                      <span class="l-en">{COPY.howModelled.en}</span>
                    </span>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="cap">
        <span class="l-bg">
          Разликите между заплатите: <a
            href={httpUrl(calc.payLadderRows.shapeUrl) || ESTAT_SES_URL}
          >
            {t(COPY.howSrc, "bg", {
              s: COPY.srcEurostat.bg,
              p: calc.payLadderRows.shapeYear,
            })}
          </a>. Днешната средна:
          <a href={httpUrl(calc.payLadderRows.anchorUrl)}>
            {t(COPY.howSrc, "bg", {
              s: COPY.srcNsiWages.bg,
              p: when(calc.payLadderRows.anchorPeriod, wagesArePreliminary).bg,
            })}
          </a>.
        </span>
        <span class="l-en">
          The spread: <a href={httpUrl(calc.payLadderRows.shapeUrl) || ESTAT_SES_URL}>
            {t(COPY.howSrc, "en", {
              s: COPY.srcEurostat.en,
              p: calc.payLadderRows.shapeYear,
            })}
          </a>. Today's average:
          <a href={httpUrl(calc.payLadderRows.anchorUrl)}>
            {t(COPY.howSrc, "en", {
              s: COPY.srcNsiWages.en,
              p: when(calc.payLadderRows.anchorPeriod, wagesArePreliminary).en,
            })}
          </a>.
        </span>
      </p>
      {@render ours()}
      <p>
        <span class="l-bg">
          Изследването дава три числа за България: колко изкарват най-ниско платените 10%, колко
          изкарва човекът точно по средата и колко изкарват най-високо платените 10%. Затова числото
          показва приблизително къде се нарежда една заплата, а не точно.
        </span>
        <span class="l-en">
          The survey gives three figures for Bulgaria: what the lowest-paid 10% earn, what the
          person exactly in the middle earns, and what the highest-paid 10% earn. So the figure
          shows roughly where a salary sits, not exactly.
        </span>
      </p>
      <!-- Only where the floor actually binds, so the paragraph is not
           explaining a row that is not on the table. It reads off the rungs
           rather than off a threshold of its own — a second comparison here
           would be a second thing to keep in step with `flooredCuts`. -->
      {#if calc.payLadderRows.rungs.some((r) => r.atMinWage)}
        <p>
          <span class="l-bg">
            Изследването е от {calc.payLadderRows.shapeYear} г., а минималната заплата оттогава се е вдигнала
            по-бързо от средната. Затова долните стъпала, преизчислени към днешната средна, излизат под
            минималната, а под нея не е законно да се плаща на човек на пълен работен ден. Тези стъпала
            показват самата минимална заплата и таблицата ги отбелязва така: тя не е нито измерена от
            Евростат, нито пресметната между две негови числа.
          </span>
          <span class="l-en">
            The survey is from {calc.payLadderRows.shapeYear}, and the minimum wage has risen faster
            than the average since. So the bottom rungs, set against today's average, come out below
            the minimum, and below it is not a lawful wage for a full-time employee. Those rungs
            show the minimum wage itself, and the table marks them as that: it is neither measured
            by Eurostat nor worked out between two of its figures.
          </span>
        </p>
      {/if}
    {/if}

    <p>
      <span class="l-bg">
        Стъпалата идват от две официални числа. <b>Колко далеч една от друга са заплатите</b> казва
        изследването на Евростат, което мери по една заплата на човек, но излиза веднъж на четири
        години. НСИ публикува <b>днешната средна заплата за страната</b> всяко тримесечие. Прилагаме разликите
        от първото върху днешната средна, за да носят стъпалата днешни суми. И двете са за цялата страна:
        никой не публикува как са разпределени заплатите вътре в една област, затова подредбата не зависи
        от нея.
      </span>
      <span class="l-en">
        The rungs come from two official figures. <b>How far apart wages are</b> comes from
        Eurostat's earnings survey, which counts one wage per person but is published once every
        four years. NSI publishes <b>today's average wage for the country</b> every quarter. We set the
        spread from the first against today's average, so the rungs carry today's amounts. Both are the
        whole country's: nobody publishes how wages are spread inside one oblast, so the ladder does not
        change with the oblast.
      </span>
    </p>
  </section>

  <!-- 7 ------------------------------------------------------------------ -->
  <section id="work">
    <h2>
      <span class="l-bg">Работа и заплати</span>
      <span class="l-en">Work and pay</span>
    </h2>
    <p>
      <span class="l-bg">
        Безработицата е сезонно изгладена: месечните ѝ колебания от селското стопанство, туризма и
        строителството са извадени, за да се вижда посоката, а не сезонът. Заплатите под нея са
        тримесечните числа на НСИ за страната, така както са публикувани: избираме клетка, не
        смятаме средни от числата му.
      </span>
      <span class="l-en">
        Unemployment is seasonally adjusted: the month-to-month swings from farming, tourism and
        construction are taken out so the direction shows rather than the season. The wages below
        are NSI's own quarterly figures for the country, exactly as published: a cell is selected,
        never averaged.
      </span>
    </p>

    <div class="stats">
      {#if calc.data.unemployment}
        {@render stat(
          `${fmt(calc.data.unemployment.value)}%`,
          COPY.howKUnemp,
          COPY.srcEurostat,
          ESTAT_UNEMPLOYMENT_URL,
          when(calc.data.unemployment.ref_period)
        )}
      {/if}
    </div>

    {#if unemployment}
      {@const axis = niceTicks(0, unemployment.max, 4)}
      <p>
        <!-- No stop of our own after «{месец} {година} г.» — the abbreviation's
             dot ends the sentence, and a second one renders «г..» on the page
             (БАН's rule for изречение, завършващо със съкращение). The EN span
             keeps its stops: "2026" ends with no dot to reuse. -->
        <span class="l-bg">
          Върхът е {number(unemployment.peak.value, 1, $lang)}% през {periodLong(
            unemployment.peak.period,
            $lang
          )} Най-ниската стойност, която Евростат е отчел за България в този период, е {number(
            unemployment.trough.value,
            1,
            $lang
          )}% през {periodLong(unemployment.trough.period, $lang)}
        </span>
        <span class="l-en">
          The peak is {number(unemployment.peak.value, 1, $lang)}% in {periodLong(
            unemployment.peak.period,
            $lang
          )}. The lowest Eurostat have recorded for Bulgaria over this window is {number(
            unemployment.trough.value,
            1,
            $lang
          )}% in {periodLong(unemployment.trough.period, $lang)}.
        </span>
      </p>
      <figure class="chart">
        <div class="plot">
          {@render yAxis(
            axis.values.map((v) => ({ at: tickAt(v, axis), label: `${number(v, 0, $lang)}%` }))
          )}
          <svg
            class="pane"
            viewBox="0 0 {CH_W} {CH_H}"
            role="img"
            aria-label={t(COPY.howChartUnemp, $lang, {
              from: periodLong(unemployment.from, $lang),
              to: periodLong(unemployment.to, $lang),
              fromPct: number(unemployment.points[0].value, 1, $lang),
              toPct: number(unemployment.latest.value, 1, $lang),
              peakPct: number(unemployment.peak.value, 1, $lang),
              peakAt: periodLong(unemployment.peak.period, $lang),
              troughPct: number(unemployment.trough.value, 1, $lang),
              troughAt: periodLong(unemployment.trough.period, $lang),
            })}
          >
            {#each axis.values as v (v)}
              <line class="plot-grid" x1="0" y1={yOf(v, axis)} x2={CH_W} y2={yOf(v, axis)} />
            {/each}
            {#each xTicks(unemployment) as tick (tick.year)}
              <line class="plot-year" x1={yearX(tick.at)} y1="0" x2={yearX(tick.at)} y2={CH_H} />
            {/each}
            <!-- A month Eurostat marked as a break in their own series. Drawn as
                 a rule rather than smoothed over: the line either side of it is
                 not one continuous measurement, and joining them without saying
                 so is a claim the publisher declined to make. -->
            {#each unemployment.breaks as brk (brk.period)}
              {@const x = xOf(brk.i, unemployment.points.length)}
              <line class="plot-break" x1={x} y1="0" x2={x} y2={CH_H}>
                <title>{periodLong(brk.period, $lang)}: {t(COPY.mktFlagB, $lang)}</title>
              </line>
            {/each}
            <path class="plot-line" d={pathOf({ ...unemployment, ...axis }, CH_W, CH_H)} />
            <line class="plot-axis" x1="0" y1={yOf(0, axis)} x2={CH_W} y2={yOf(0, axis)} />
            <!-- One band per month, tiled, so a month's tooltip is the month
                 under the pointer. `plot.js#hitX` carries why a fixed width
                 stops working at three hundred points. -->
            {#each unemployment.points as p, i (p.period)}
              <rect
                class="plot-hit"
                x={hitOf(i, unemployment.points.length)}
                y="0"
                width={bandOf(unemployment.points.length)}
                height={CH_H}
              >
                <title>{periodLong(p.period, $lang)}: {number(p.value, 1, $lang)}%</title>
              </rect>
            {/each}
          </svg>
          {@render xYears(xTicks(unemployment))}
        </div>
        {#if unemployment.breaks.length > 0}
          <!-- Named only where one is drawn, `Market.svelte`'s rule: a mark with
               no key is a mark a reader cannot account for, and a key for a mark
               nowhere on the picture is a question they cannot answer. -->
          <figcaption>
            <span class="key brk">
              <span class="l-bg">{COPY.mktKeyBreak.bg}</span><span class="l-en">
                {COPY.mktKeyBreak.en}
              </span>
            </span>
          </figcaption>
        {/if}
      </figure>
      <p class="cap">
        <span class="l-bg">
          Това не са регистрираните в бюрата по труда, а хората, които изследването на работната
          сила брои: без работа през наблюдаваната седмица, търсили активно през последния месец и
          готови да започнат работа до две седмици. Който се е отказал да търси, не влиза нито в
          безработните, нито в работната сила, а един платен час през седмицата се брои за работа.
        </span>
        <span class="l-en">
          These are not the people registered at the labour offices. They are the ones the labour
          force survey counts: out of work in the reference week, actively looking over the past
          four weeks, and available to start within two. Somebody who has given up looking counts as
          neither unemployed nor in the labour force, and one paid hour in the week counts as
          employed.
        </span>
      </p>
    {/if}

    <!-- A year to a row and a quarter to a column, so the whole series is on
         screen at once. One row per quarter is twenty-five rows of a single
         number each, which is either a very long column or a scroll box — and
         a scroll box on a reference page hides the half of the series a reader
         came for behind an affordance they have to notice first.

         `view/country.js#quarterGrid` does the placing. Nothing is combined on the way:
         a year row is four cells НСИ published, side by side, and the column a
         reader would expect at the end of it — the year's average — is exactly
         what their licence does not allow us to distribute. -->
    {#if calc.nationalWageGrid.length > 0}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <!-- A scroll container IS interactive to a keyboard, and the rule cannot
           see that: without the attribute the arrow keys reach nothing, which
           is what WAI asks for on a scrollable region. The `role` and the name
           are the other half — a tab stop that announces nothing is worse than
           none. See the .scroll rule below. -->
      <div
        class="scroll"
        use:scrollCue
        role="region"
        tabindex="0"
        aria-label={t(COPY.howColWage, $lang)}
      >
        <table class="fig-table">
          <!-- A caption rather than a column heading: with the quarters across
               the top and the years down the side there is no column left to
               say what the cells ARE, and a grid of bare euro amounts under a
               heading about unemployment names nothing. It is also what a
               screen reader announces on entering the table. -->
          <caption>
            <span class="l-bg">{COPY.howColWage.bg}</span>
            <span class="l-en">{COPY.howColWage.en}</span>
          </caption>
          <thead>
            <tr>
              <th scope="col">
                <span class="l-bg">{COPY.howColYear.bg}</span>
                <span class="l-en">{COPY.howColYear.en}</span>
              </th>
              {#each QUARTERS as quarter (quarter)}
                <th scope="col" class="num mono">
                  <span class="l-bg">{quarterName(quarter, "bg")}</span>
                  <span class="l-en">{quarterName(quarter, "en")}</span>
                </th>
              {/each}
            </tr>
          </thead>
          <tbody>
            {#each calc.nationalWageGrid as row (row.year)}
              <tr>
                <th scope="row" class="mono">{row.year}</th>
                {#each row.cells as cell, i (QUARTERS[i])}
                  <td class="num mono">
                    {#if cell}
                      {money(cell.value)}
                    {:else}
                      <span class="soft">—</span>
                    {/if}
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="cap">
        <span class="l-bg">
          <a href={httpUrl(calc.payLadderRows.anchorUrl)} target="_blank" rel="noopener">
            {t(COPY.howSrc, "bg", {
              s: COPY.srcNsiWages.bg,
              p: when(calc.payLadderRows.anchorPeriod, wagesArePreliminary).bg,
            })}
          </a>
        </span>
        <span class="l-en">
          <a href={httpUrl(calc.payLadderRows.anchorUrl)} target="_blank" rel="noopener">
            {t(COPY.howSrc, "en", {
              s: COPY.srcNsiWages.en,
              p: when(calc.payLadderRows.anchorPeriod, wagesArePreliminary).en,
            })}
          </a>
        </span>
      </p>
    {/if}
  </section>

  <!-- 5 ------------------------------------------------------------------ -->
  <!-- The section keeps its heading and its `id`, and its depth moved to
       `/credit/`. `docs/seo.md`'s rule is one page per query cluster, and a
       full three-rate explainer here plus a deeper one there splits the
       borrowing cluster between two pages of ours. This page is a TOUR of the
       country's figures, and a tour may point at a room without walking you
       through it — so what stays is the one rate a tour needs and the way on.
       `#loan` is a deep-linkable anchor with inbound links; they keep landing
       on a section about loans, which is the obligation. -->
  <section id="loan">
    <h2>
      <span class="l-bg">Жилищният кредит</span>
      <span class="l-en">The home loan</span>
    </h2>
    <div class="stats">
      {#if calc.data.mortgage}
        {@render stat(
          `${fmt(calc.mortgageRateData.pct, 2)}%`,
          COPY.howKAar,
          COPY.srcEcbMir,
          calc.data.mortgage.new_business?.source_url,
          when(calc.mortgageRateData.refPeriod)
        )}
      {/if}
    </div>
    <p>
      <span class="l-bg">
        Това е средното по споразуменията, подписани през месеца под числото, и от него се смята
        вноската. Три различни числа обаче се наричат „лихвата по жилищен кредит“, ГПР е второто от
        тях, а БНБ поставя и три граници на всеки нов кредит. Всичко това е на
        <a href={langHref("/credit/", $lang)}>страницата за кредитите</a>.
      </span>
      <span class="l-en">
        This is the average across the agreements signed in the month shown under the figure, and it
        is what the monthly payment is computed from. Three different numbers go by “the mortgage
        rate” though, the APRC is the second of them, and BNB places three limits on every new loan
        besides. All of that is on <a href={langHref("/credit/", $lang)}>the borrowing page</a>.
      </span>
    </p>
  </section>

  <!-- 6 ------------------------------------------------------------------ -->
  <section id="home">
    <h2>
      <span class="l-bg">Цената на квадратен метър в обявите</span>
      <span class="l-en">The €/m² in the listings</span>
    </h2>
    <p>
      <span class="l-bg">
        Никоя институция не публикува цената на квадратен метър в България. Евростат казва само с
        колко се е променила, не и колко струва. Затова самата цена идва от обявите: имот.bg
        публикува средна цена на квадратен метър по квартали, за всеки от градовете, които покрива.
        Тук е София, защото тази страница е за цялата страна и не пита къде живееш; калкулаторът
        показва града, който избереш. Това са <b>искани</b> цени, не цени по сключени сделки, и между
        най-евтиния и най-скъпия квартал разликата е няколко пъти.
      </span>
      <span class="l-en">
        No institution publishes the price of a square metre in Bulgaria. Eurostat says only how
        much it has changed, not what it costs. So the price itself comes from listings: imot.bg
        publishes an average €/m² per district, for each city it covers. Sofia is the one shown
        here, because this page is the whole country's and does not ask where you live; the
        calculator shows the city you pick. These are <b>asking</b> prices rather than prices from closed
        sales, and the cheapest district and the dearest are several times apart.
      </span>
    </p>

    <div class="stats">
      {#if calc.refCityPriceIsLive}
        {@render stat(
          money(calc.cityHome.eurPerM2),
          COPY.howKEurM2,
          COPY.howSrcImot,
          calc.cityHome.sourceUrl || IMOT_URL,
          imotDated
        )}
        {@render stat(
          $lang === "bg"
            ? `${fmt0(calc.cityHome.eurPerM2Min)}–${money(calc.cityHome.eurPerM2Max)}`
            : `${money(calc.cityHome.eurPerM2Min)}–${money(calc.cityHome.eurPerM2Max)}`,
          {
            bg: t(COPY.howKEurM2Range, "bg", { n: fmt0(calc.cityHome.nDistricts) }),
            en: t(COPY.howKEurM2Range, "en", { n: fmt0(calc.cityHome.nDistricts) }),
          },
          COPY.howSrcImot,
          calc.cityHome.sourceUrl || IMOT_URL,
          imotDated
        )}
        {@render stat(
          money(calc.cityHome.price),
          {
            bg: t(COPY.howKHomePrice, "bg", { m2: fmt0(HOME.m2Default) }),
            en: t(COPY.howKHomePrice, "en", { m2: fmt0(HOME.m2Default) }),
          },
          COPY.howSrcImot,
          calc.cityHome.sourceUrl || IMOT_URL,
          imotDated
        )}
      {/if}
    </div>

    {#if calc.refCityPriceIsLive}
      {@render ours()}
      <p>
        <span class="l-bg">
          имот.bg публикува по едно число на квартал и нито едно за София като цяло. Медианата на
          {fmt0(calc.cityHome.nDistricts)} квартала и сравнението с {calc.cityHome.baselineYear} г. са
          наши сметки върху числата на сайта, затова стоят тук, а не се приписват на него. Числата по
          сключени сделки са на
          <a href="/market/">страницата за пазара</a>, защото идват от Евростат и НСИ и мерят друго.
        </span>
        <span class="l-en">
          imot.bg publishes one figure per district and none for Sofia as a whole. The median across
          {fmt0(calc.cityHome.nDistricts)} districts, and the comparison with {calc.cityHome
            .baselineYear}, are our arithmetic over its figures, which is why they are named here
          rather than attributed to it. The figures from closed sales are on
          <a href={langHref("/market/", "en")}>the market page</a>, because they come from Eurostat
          and NSI and measure something else.
        </span>
      </p>
    {/if}
  </section>

  <!-- Where a reader who has read the country's figures goes next, and both
       answers named rather than one. `/market/` was reachable from this page
       only through a clause inside §цената в обявите, which is a route for
       somebody who read that section and no route at all for the reader who
       came for the wedge. Each link says what it gives, because «Пазарът на
       жилища →» answers where it goes and not why anyone would follow it.

       Not in the section row: `verify_render_country.mjs` holds that row to
       one entry per section on THIS page, which is what catches it drifting
       from the page, and an eighth entry pointing somewhere else would be
       bought by taking that check off. -->
  <nav class="onward" aria-label={t(COPY.howTitle, $lang)}>
    <p>
      <a class="tap" href={langHref("/", $lang)}>
        <span class="l-bg">{COPY.howToCalculatorK.bg} →</span>
        <span class="l-en">{COPY.howToCalculatorK.en} →</span>
      </a>
      <span class="sub">
        <span class="l-bg">{COPY.howToCalculatorSub.bg}</span>
        <span class="l-en">{COPY.howToCalculatorSub.en}</span>
      </span>
    </p>
    <p>
      <a class="tap" href={langHref("/market/", $lang)}>
        <span class="l-bg">{COPY.howToMarketK.bg} →</span>
        <span class="l-en">{COPY.howToMarketK.en} →</span>
      </a>
      <span class="sub">
        <span class="l-bg">{COPY.howToMarketSub.bg}</span>
        <span class="l-en">{COPY.howToMarketSub.en}</span>
      </span>
    </p>
  </nav>
</main>

<!-- The chart's two axes, drawn as HTML in a gutter beside the box rather than
     as text inside it: an SVG scaled to the viewport scales its type too, and
     an 11px label reaches a 360px phone at 6.2px. `chart.css` carries the grid
     that lands a percentage `top` on its own gridline, and `plot.js` decides
     the tick VALUES — a number a reader reads off an axis is not a component's
     to compute. -->
{#snippet yAxis(ticks)}
  <div class="yaxis" aria-hidden="true">
    {#each ticks as tick (tick.label)}
      <span class="plot-tick" style="top:{tick.at.toFixed(2)}%">{tick.label}</span>
    {/each}
  </div>
{/snippet}

{#snippet xYears(ticks)}
  <div class="xyears" aria-hidden="true">
    {#each ticks as tick (tick.year)}
      <span
        class="plot-tick"
        style="left:{tick.at.toFixed(2)}%; transform:translateX({tick.at < 5
          ? '0'
          : tick.at > 95
            ? '-100%'
            : '-50%'})"
      >
        {tick.year}
      </span>
    {/each}
  </div>
{/snippet}

<SiteFooter page="how" />

<style>
  /* The column a FIGURE gets. A sentence gets `--measure` below and is
     narrower — the two were one number, which set every paragraph on this page
     85 characters wide. Tables and charts keep the column. */
  main.how {
    /* Block axis only: this rule outranks `.wrap`, so a shorthand's inline `0`
       deletes the gutter and sets every line at a phone's edge. */
    padding-block: 30px 10px;
    max-width: var(--col-box);
    /* The skip link's target, offset by the same amount the sections are: a
       bare `#main` jump parks the h1 under whatever `--masthead-h` says is stuck. */
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  h1 {
    font-family: var(--serif);
    font-size: var(--fs-title);
    line-height: 1.12;
    letter-spacing: -0.018em;
    margin: 0;
  }
  h2 {
    font-family: var(--serif);
    font-size: var(--fs-h2);
    line-height: 1.2;
    letter-spacing: -0.012em;
    margin: 0 0 10px;
    color: var(--ink);
  }
  section {
    margin-top: 38px;
    padding-top: 20px;
    border-top: 1px solid var(--line);
    /* Below the section row as well, where it stays stuck (`CityMove.svelte`). */
    scroll-margin-top: calc(var(--masthead-h, 0px) + var(--move-h, 0px) + 0.75rem);
  }
  p {
    margin: 12px 0 0;
    max-width: var(--measure);
    font-size: var(--fs-lead);
    line-height: 1.62;
    color: var(--ink-2);
  }
  .lead {
    margin-top: 12px;
  }
  /* A source line is not prose: one string of mono at the 11px floor, and
     holding it to the reading measure wraps a period away from the publisher it
     belongs to. It takes the width of the figure it dates. */
  .cap {
    margin-top: 6px;
    max-width: none;
    font-family: var(--mono);
    font-size: var(--fs-micro);
    color: var(--muted);
  }
  /* This page's one legend entry: the break rule `chart.css#.plot-break` draws
     where Eurostat flag their own series. Self-contained rather than an
     override of a shared base, because /market/ and /credit/ each build a key
     out of a different one — a filled block and a stroked rule — so there is no
     base here to extend. The swatch is a vertical dotted rule because that is
     what the mark on the plot is. */
  .chart figcaption .key.brk::before {
    content: "";
    display: inline-block;
    width: 0;
    height: 11px;
    margin-right: 5px;
    border-left: 1px dashed var(--muted);
    vertical-align: -2px;
  }
  /* The disclosure that a figure is ours. Marked, not buried: it sits directly
     under the number it is about, in the erode accent the app already uses for
     "this one costs you something to believe". */
  .ours {
    margin-top: 10px;
    padding-left: 10px;
    border-left: 2px solid var(--erode);
    font-size: var(--fs-meta);
  }

  .cap a,
  .ours a,
  .tool a,
  .onward a {
    color: var(--real-ink);
    text-decoration: none;
    border-bottom: 1px solid var(--real-soft);
  }
  .cap a:hover,
  .ours a:hover,
  .tool a:hover,
  .onward a:hover {
    border-bottom-color: var(--real);
  }
  /* The one line from the explanation to the page that computes it, set as a
     route out the way `.onward` is rather than as a sentence of the prose. */
  p.tool {
    margin-top: 16px;
    font-family: var(--mono);
    font-size: var(--fs-small);
  }
  .onward {
    margin: 34px 0 0;
    font-family: var(--mono);
    font-size: var(--fs-small);
  }
  /* A box of its own for the hit area to centre on: an inline link's area is
     measured from wherever the line breaks it. */
  .onward a {
    display: inline-block;
  }
  .onward p {
    margin: 0 0 12px;
    font-family: inherit;
    font-size: inherit;
  }
  /* On its own line rather than after the link, so the two routes read as two
     entries with a subtitle each. Beside it at 360px the second one wraps
     under the first and the pair looks like one sentence with a link in it. */
  .onward .sub {
    display: block;
    margin-top: 2px;
    color: var(--muted);
    font-size: var(--fs-micro);
    line-height: 1.45;
  }

  /* The stat blocks. A wrapping flex row for the same reason the national
     strip is one: the count per section is 1, 2, 3 or 4 and no fixed column
     count divides all of them, so a grid leaves a hole on the last row. */
  .stats {
    display: flex;
    flex-wrap: wrap;
    /* Wide enough that two tiles' labels do not read as one paragraph now
       that nothing but the gap separates them. */
    gap: 22px;
    align-items: stretch;
    margin-top: 16px;
  }
  .stats:empty {
    display: none;
  }
  /* The six tiles: three across at the page's measure and two at 360px, the
     grid `/market/`'s first screen uses. */
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(max(9.375rem, 28%), 1fr));
    gap: 18px 22px;
    margin-top: 18px;
  }
  .tiles .sl {
    font-size: var(--fs-small);
  }
  /* How the figure moved, in the figure's own face and a step quieter. */
  .stat .sd {
    margin-top: 6px;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  /* `height: auto` keeps the box 1:1 rather than stretched to the tile: a
     sparkline scaled on one axis and not the other is a distortion. */
  .spark {
    width: 108px;
    height: auto;
    display: block;
    margin-top: 8px;
  }
  .spark .plot-line {
    stroke-width: 1.5;
  }
  /* Hung from a rule rather than drawn as a box — `docs/design.md` §"A figure
     is hung from a rule, not drawn in a box" is the argument, and `/market/`,
     `/credit/` and the calculator's strip already follow it. This page was the
     one still boxing the same object, so a reader moving between two sibling
     documents met two designs of one stat. */
  .stat {
    flex: 1 1 11.875rem;
    min-width: 0;
    border-top: 2px solid var(--ink);
    padding-top: 11px;
    display: flex;
    flex-direction: column;
  }
  /* `--fs-figure` and not `--fs-h2`: a card's number has to outrank the
     heading of a section carrying a row of them, so the two are separate
     steps (`tokens.css` argues the pair). */
  .stat .sv {
    font-size: var(--fs-figure);
    font-weight: 600;
    letter-spacing: -0.025em;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
  .stat .sl {
    font-size: var(--fs-meta);
    color: var(--ink-2);
    margin-top: 8px;
    line-height: 1.35;
  }
  /* Pinned to the foot, so the source captions line up across a row whatever
     the labels above them wrapped to. */
  .stat .ss {
    margin-top: auto;
    padding-top: 10px;
    border-top: 1px solid var(--rule);
    font-family: var(--mono);
    font-size: var(--fs-micro);
    color: var(--muted);
  }
  .stat .ss a {
    color: inherit;
    text-decoration: none;
    border-bottom: 1px dotted var(--muted);
  }
  .stat .ss a:hover {
    color: var(--real-ink);
    border-bottom-color: var(--real);
  }
  /* WHO says this figure, at a weight that carries down a column of eighteen.
     The caption is one line at one size, so the separation is colour and
     weight rather than a second line — the period stays where the whole line
     was and only the publisher steps forward. `--ink-2` on `--surface` is a
     pair `verify_contrast.mjs` already computes, so this adds no ratio to
     check. */
  .stat .ss .pub {
    color: var(--ink-2);
    font-weight: 600;
  }
  .stat .ss a:hover .pub {
    color: inherit;
  }

  /* The chart draws to its own 320-unit box and this page's measure is 760, so
     unconstrained it renders at more than twice the size it was drawn for and
     its labels come out larger than the body text beside them. Capped at the
     width it is legible at, and left-aligned with the table it belongs to. */
  .wedge-fig {
    margin: 16px 0 0;
    max-width: 420px;
  }

  .fig-table thead th {
    font-weight: 600;
    color: var(--muted);
    font-size: var(--fs-micro);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .fig-table .soft {
    color: var(--muted);
  }
  .fig-table caption {
    text-align: left;
    padding-bottom: 8px;
    font-size: var(--fs-micro);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--muted);
  }
  .fig-table .tag {
    font-family: var(--mono);
    font-size: var(--fs-micro);
    color: var(--real-ink);
    margin-left: 6px;
  }
  .fig-table a {
    color: var(--real-ink);
    text-decoration: none;
  }
</style>
