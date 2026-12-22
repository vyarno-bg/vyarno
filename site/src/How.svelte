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
  import { COPY, t } from "./lib/content.js";
  import { scrollCue } from "./lib/scrollCue.js";
  import { readout } from "./lib/readout.js";
  import { eurostatFile } from "./lib/reuse.js";
  import TakeAway from "./lib/TakeAway.svelte";
  import {
    QUARTERS,
    countryFirstScreen,
    datasetIds,
    hundredAYearOn,
    hundredOfPay,
    inflationByYear,
    tenPeople,
    unemploymentHistory,
  } from "./lib/view/country.js";
  import {
    basketByRise,
    divisionRateState,
    fastestRisingDivision,
    heaviestDivision,
  } from "./lib/view/basket.js";
  import { labelFrom } from "./lib/view/payroll.js";
  import { groupQuery } from "./lib/view/prices.js";
  import { monthsSplit as monthsAreSplit } from "./lib/view/results.js";
  import {
    euro,
    number,
    integer,
    percentShare,
    percentSigned,
    periodLong,
    periodMonths,
    quarterName,
    dateShort,
    httpUrl,
  } from "./lib/format.js";
  import {
    columnW,
    columnX,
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
  const money = (x, d = 0) => euro(x, $lang, d);
  /** An amount a law sets: to the cent where it has cents, bare where it has none. */
  const moneyExact = (x) => money(x, Number.isInteger(x) ? 0 : 2);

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
    bg: periodMonths(p, "bg") + (preliminary ? t(COPY.srcPrelim, "bg") : ""),
    en: periodMonths(p, "en") + (preliminary ? t(COPY.srcPrelim, "en") : ""),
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
  // — a row's source link is a `prc_hicp_minr` query and returns no weight — so this is
  // the one place on the page `prc_hicp_iw` is reachable from.
  const ESTAT_WEIGHTS_URL =
    "https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_iw/default/table?lang=en";
  const ESTAT_SES_URL =
    "https://ec.europa.eu/eurostat/databrowser/view/earn_ses_monthly/default/table?lang=en";
  const DV_URL = "https://dv.parliament.bg/";
  // The citation for the ТЗПБ appendix, which dates itself off a different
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
  /**
   * Which act prints each payroll figure. ЗБДОО's issue is the set's and holds
   * the ceiling; the tax and the minimum wage are each printed in another, and
   * a reader who opens the one named has to find the figure in it. No one issue
   * prints the contributions, so they carry their two laws and the year.
   */
  const acts = $derived.by(() => {
    const { gazetteIssue, gazetteDate, effectiveYear, ...wedge } = calc.systemWedge;
    // A figure the payload names no act for says the year and no issue: the
    // set's own prints the ceiling and nothing else here.
    const cite = (act) => ({ url: act?.url || DV_URL, when: dvIssue(act, effectiveYear) });
    return {
      contrib: cite(null),
      ceiling: cite(
        wedge.ceilingGazette ??
          (gazetteIssue ? { issue: gazetteIssue, date: gazetteDate, url: null } : null)
      ),
      tax: cite(wedge.incomeTaxGazette),
      minWage: cite(wedge.minWageGazette),
    };
  });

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
   * The sections, as the row of links under the sentence, in the order a
   * reader's questions come: what prices did, which ones, what people earn, what
   * is left of it, who has no work, and the two subjects with pages of their own.
   */
  const SECTIONS = [
    { href: "#inflation", label: { bg: "Инфлация", en: "Inflation" } },
    { href: "#basket", label: { bg: "Какво поскъпна", en: "What rose" } },
    { href: "#ladder", label: { bg: "Заплати", en: "Pay" } },
    { href: "#pay", label: { bg: "Данъци", en: "Tax" } },
    { href: "#work", label: { bg: "Безработица", en: "Unemployment" } },
    { href: "#loan", label: { bg: "Кредит", en: "Loans" } },
    { href: "#home", label: { bg: "Жилища", en: "Homes" } },
  ];
  // The box the page's two plots over time are drawn in, in its own units.
  // `chart.css` holds the furniture around it.
  const CH_W = 600,
    CH_H = 190;
  const yOf = (v, axis) => plotY(v, axis, CH_H);
  const xOf = (i, n) => plotX(i, n, CH_W);
  const hitOf = (i, n) => hitX(i, n, CH_W);
  const bandOf = (n) => hitW(n, CH_W);
  // A year rule's x. `yearTicks` answers in a percentage, so one value places
  // both the HTML label in the gutter and the rule inside the box; this is the
  // inverse, through the same width, so the two land on the same column.
  const yearX = (at) => (at / 100) * CH_W;
  const xTicks = (series) => yearTicks(series, CH_W);
  // A column from the zero line to its value, up or down, and never thinner
  // than a hairline: a year of 0,0% is still a year on the axis.
  const colX = (i, n) => columnX(i, n, CH_W);
  const colW = (n) => columnW(n, CH_W);
  const colTop = (v, axis) => Math.min(yOf(v, axis), yOf(0, axis));
  const colH = (v, axis) => Math.max(0.8, Math.abs(yOf(v, axis) - yOf(0, axis)));
  // Where a figure written on a plot stands, as shares of the box: over the
  // middle of its column, or at its month on the line.
  const overColumn = (i, n) => columnX(i, n, 100) + columnW(n, 100) / 2;
  const onLine = (i, n) => plotX(i, n, 100);
  // Whether the newest column's figure can stand under the zero line: over it, on
  // a phone, it lies on the columns of the years before and reads as theirs.
  const clearUnder = (series, axis) =>
    axis.values[0] < 0 && series.points.slice(-5).every((p) => p.value >= 0);
  const placeOf = (series, period) => series.points.findIndex((p) => p.period === period);

  /** Each year's inflation, December on December (`view/country.js#inflationByYear`). */
  const years = $derived(inflationByYear(calc.data.hicpHeadline));
  /** A basket group's own list on `/ceni/`, as that page's menu addresses it. */
  const ceniGroup = (code) => langHref(`/ceni/${groupQuery(code)}`, $lang);
  /** The year the newest month is in, while it has no December to be drawn by. */
  const openYear = $derived.by(() => {
    const now = String(calc.headlineRefPeriod ?? "").slice(0, 4);
    return years && now > years.to ? now : "";
  });
  const yearOn = $derived(hundredAYearOn(calc.data.hicpHeadline));
  const ten = $derived(tenPeople({ ladder: calc.payLadderRows, payroll: calc.payrollNow }));
  const split = $derived(hundredOfPay(calc.payrollNow));
  const basket = $derived(basketByRise(calc.categories));
  /** The two rows of the basket its sentences name, selected rather than summed. */
  const heaviest = $derived(heaviestDivision(calc.categories));
  const fastest = $derived(fastestRisingDivision(calc.categories));

  /** A table's summary, with how many rows it opens onto. */
  const countLabel = (key, n) => ({
    bg: t(key, "bg", { n: integer(n, "bg") }),
    en: t(key, "en", { n: integer(n, "en") }),
  });
  /** What `lib/readout.js` says at mark `i`: the period and figure its `<title>` has. */
  const reads = (n, text, kind) => ({ n, text, kind, hint: t(COPY.readoutHint, $lang) });
  const yearAt = (i) => {
    const p = years?.points[i];
    return p ? `${p.period} · ${percentSigned(p.value, 1, $lang)}` : "";
  };
  const monthAt = (i) => {
    const p = unemployment?.points[i];
    return p ? `${periodLong(p.period, $lang)} · ${number(p.value, 1, $lang)}%` : "";
  };

  // The three Eurostat tables offered as files (`lib/reuse.js#eurostatFile`).
  // A rate of ours goes at the precision the page prints it; a published cell
  // goes as published.
  const PERIOD = { bg: "период", en: "period" };
  const YEAR = { bg: "година", en: "year" };
  const CODE = { bg: "код", en: "code" };
  const round1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : null);
  /** The index column's head names the year the index is 100 in, as published. */
  const decIndexCol = $derived({
    bg: t(COPY.howColDecIndex, "bg", { base: years?.base ?? "" }),
    en: t(COPY.howColDecIndex, "en", { base: years?.base ?? "" }),
  });
  const fileYears = $derived(
    years &&
      eurostatFile(
        {
          file: "vyarno-inflation-by-year",
          anchor: "inflation",
          what: COPY.howFileYears,
          period: { bg: `${years.from}–${years.to}`, en: `${years.from}–${years.to}` },
          read: calc.data.hicpHeadline?.as_of,
          source: years.sourceUrl,
          datasets: years.datasets,
          columns: [YEAR, COPY.howColDecDec, decIndexCol],
          rows: () => years.points.map((p) => [p.period, round1(p.value), p.december]),
          ours: [COPY.howColDecDec],
        },
        "/how/"
      )
  );
  const fileBasket = $derived(
    eurostatFile(
      {
        file: "vyarno-basket",
        anchor: "basket",
        what: COPY.howFileBasket,
        period: when(calc.basketRefPeriod),
        read: calc.data.hicpCategories?.as_of,
        source: calc.data.hicpCategories?.source_url,
        datasets: datasetIds(
          calc.data.hicpCategories?.classification?.weights_dataset,
          calc.data.hicpCategories?.classification?.rates_dataset
        ),
        columns: [CODE, COPY.howColGroup, COPY.howColShare, COPY.howColRate],
        rows: (l) =>
          calc.categories.map((c) => [
            c.cp_code,
            l === "en" ? c.en_name : c.bg_name,
            c.weight_pct,
            c.annual_rate_pct,
          ]),
      },
      "/how/"
    )
  );
  const fileWork = $derived(
    unemployment &&
      eurostatFile(
        {
          file: "vyarno-unemployment",
          anchor: "work",
          what: COPY.howFileUnemp,
          period: {
            bg: `${periodLong(unemployment.from, "bg")} – ${periodLong(unemployment.to, "bg")}`,
            en: `${periodLong(unemployment.from, "en")} – ${periodLong(unemployment.to, "en")}`,
          },
          read: calc.data.unemployment?.as_of,
          source: unemployment.sourceUrl,
          datasets: unemployment.datasets,
          columns: [PERIOD, COPY.howColUnemp, COPY.mktColFlag],
          rows: () => unemployment.points.map((p) => [p.period, p.value, p.flag]),
        },
        "/how/"
      )
  );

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
  One figure: the number, what it is, whose it is and for when.

  `label`, `source` and `period` arrive as `{bg, en}` pairs and both are
  rendered, because the served HTML is what a crawler reads and a caption
  assembled from `$lang` would reach it in one language. `period` is the one
  the figure DESCRIBES, never the day we fetched it (P3, P4).
-->
{#snippet stat(value, label, source, href, period, change = null, spark = null)}
  <div class="stat">
    <div class="sv mono">{value}</div>
    <div class="sl">
      <span class="l-bg">{label.bg}</span>
      <span class="l-en">{label.en}</span>
    </div>
    {#if change}
      <div class="sd mono">
        <span class="l-bg">{change.bg}</span>
        <span class="l-en">{change.en}</span>
      </div>
    {/if}
    <!-- Its figures are in the section below, so it is not announced here. -->
    {#if spark?.points?.length > 2}
      <svg class="spark" viewBox="0 0 {SP_W} {SP_H}" aria-hidden="true">
        <path class="plot-line" d={sparkOf(spark)} />
      </svg>
    {/if}
    <div class="ss">
      <!-- Two elements, so WHOSE a figure is can be read down the page by its
           weight. The separator sits between them and not in a `::before`,
           which an accessible name leaves out. -->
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

<!-- A source line's one link: whose figures, and for when. -->
{#snippet cited(source, href, period)}
  <a href={httpUrl(href)} target="_blank" rel="noopener">
    <span class="l-bg">{t(COPY.howSrc, "bg", { s: source.bg, p: period.bg })}</span>
    <span class="l-en">{t(COPY.howSrc, "en", { s: source.en, p: period.en })}</span>
  </a>
{/snippet}

<!-- What a sum over the rates is worked from: the contributions, the act that
     holds the ceiling and the one that sets the tax. -->
{#snippet payActs()}
  {@render cited(COPY.howSrcContribK, acts.contrib.url, acts.contrib.when)}
  <span class="l-bg">и</span>
  <span class="l-en">and</span>
  {@render cited(COPY.howSrcDv, acts.ceiling.url, acts.ceiling.when)}
  <span class="l-bg">и</span>
  <span class="l-en">and</span>
  <a href={httpUrl(acts.tax.url)} target="_blank" rel="noopener">
    <span class="l-bg">{acts.tax.when.bg}</span>
    <span class="l-en">{acts.tax.when.en}</span>
  </a>
{/snippet}

<!-- A way on to another page of the site. -->
{#snippet route(href, label)}
  <p class="tool">
    <a href={langHref(href, $lang)}>
      <span class="l-bg">{label.bg} →</span>
      <span class="l-en">{label.en} →</span>
    </a>
  </p>
{/snippet}

<!-- The line over a picture: what one mark in it stands for. -->
{#snippet axisLine(label)}
  <p class="axis">
    <span class="l-bg">{label.bg}</span>
    <span class="l-en">{label.en}</span>
  </p>
{/snippet}

<!-- The figures a reader takes off a plot, written on it, so nothing has to be
     pointed at to be read. The plot's own name says them too. -->
{#snippet marks(list)}
  <div class="marks" aria-hidden="true">
    {#each list as m (m.text)}
      <span class={m.side} style="--at:{m.at.toFixed(2)}%; top:{m.top.toFixed(2)}%">{m.text}</span>
    {/each}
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
  <p class="ours">
    <span class="l-bg">
      {#if note}{note.bg}{:else}{COPY.oursNote.bg}{/if}
      {#if check}
        <a href={httpUrl(check)} target="_blank" rel="noopener">провери</a>&nbsp;
      {/if}
      <a href="/legal/#sources">{COPY.oursMoreK.bg} →</a>
    </span>
    <span class="l-en">
      {#if note}{note.en}{:else}{COPY.oursNote.en}{/if}
      {#if check}
        <a href={httpUrl(check)} target="_blank" rel="noopener">check</a>&nbsp;
      {/if}
      <a href="{langHref('/legal/', 'en')}#sources">{COPY.oursMoreK.en} →</a>
    </span>
  </p>
{/snippet}

<!-- A chart's own numbers, as a table a reader opens: the text alternative
     to the plot, and the way to read one exact cell off it. `cols` name the
     figures after the period `head` names, `rows` are `{key, head, cells}` in the
     reader's language, and a column marked `text` is not a number. -->
{#snippet numbers(open, name, head, cols, rows, note = null)}
  <details class="numbers">
    {@render summary(open)}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="scroll" use:scrollCue role="region" tabindex="0" aria-label={t(name, $lang)}>
      <table class="fig-table">
        <thead>
          <tr>
            <th scope="col">
              <span class="l-bg">{head.bg}</span>
              <span class="l-en">{head.en}</span>
            </th>
            {#each cols as c (c.bg)}
              <th scope="col" class={c.text ? "" : "num"}>
                <span class="l-bg">{c.bg}</span>
                <span class="l-en">{c.en}</span>
              </th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each rows as r (r.key)}
            <tr>
              <th scope="row" class="mono">{r.head}</th>
              {#each r.cells as v, i (i)}
                <td class={cols[i].text ? "mono" : "num mono"}>{v}</td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if note}
      <p class="cap">
        <span class="l-bg">{note.bg}</span>
        <span class="l-en">{note.en}</span>
      </p>
    {/if}
  </details>
{/snippet}

<!-- A disclosure's label. Closed, it is one line a thumb can open; a fragment
     naming the disclosure opens it (`lib/fragment.js`). -->
{#snippet summary(label)}
  <summary>
    <span class="l-bg">{label.bg}</span>
    <span class="l-en">{label.en}</span>
  </summary>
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

  <!-- What a reader came to ask, out of the tiles under it, so the sentence and
       a tile cannot quote two periods. The average is before tax and the middle
       is after it, and each says which: in one breath they read as one person's
       gross and net. -->
  {#if first.inflation}
    {@const prices = way(first.inflation.value)}
    <p class="lead">
      <span class="l-bg">
        За една година, до {periodLong(first.inflation.refPeriod, "bg")}, цените {#if prices === "up"}се
          вдигнаха с <b>{abs1(first.inflation.value)}%</b>{:else if prices === "down"}паднаха с
          <b>{abs1(first.inflation.value)}%</b>{:else}останаха на нивото си{/if}.
        {#if first.wage}Средната заплата е <b>{euro(first.wage.value, "bg")}</b> преди данъци и
          осигуровки{#if first.medianNet}, а човекът по средата взима на ръка около
            <b>{euro(first.medianNet.value, "bg")}</b>{/if}.{/if}
      </span>
      <span class="l-en">
        In the year to {periodLong(first.inflation.refPeriod, "en")} prices {#if prices === "up"}rose
          <b>{abs1(first.inflation.value)}%</b>{:else if prices === "down"}fell
          <b>{abs1(first.inflation.value)}%</b>{:else}held level{/if}.
        {#if first.wage}The average wage is <b>{euro(first.wage.value, "en")}</b> a month before tax
          and contributions{#if first.medianNet}, and the person in the middle takes home about
            <b>{euro(first.medianNet.value, "en")}</b>{/if}.{/if}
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
      {@render stat(
        `${fmt(first.inflation.value)}%`,
        COPY.howKHeadline,
        COPY.srcEurostat,
        first.inflation.apiUrl || ESTAT_HEADLINE_URL,
        first.inflation.isFlash
          ? both((l) => periodLong(first.inflation.refPeriod, l) + t(COPY.srcFlash, l))
          : when(first.inflation.refPeriod)
      )}
    {/if}
    {#if first.sinceEuro}
      {@render stat(
        percentSigned(first.sinceEuro.value, 1, $lang),
        COPY.howKSinceEuro,
        COPY.howSrcOurEstat,
        first.sinceEuro.apiUrl,
        both((l) => `${periodLong(first.sinceEuro.from, l)} – ${periodLong(first.sinceEuro.to, l)}`)
      )}
    {/if}
    {#if first.wage}
      {@render stat(
        money(first.wage.value),
        COPY.howKNationalWage,
        COPY.srcNsiWages,
        first.wage.sourceUrl,
        when(first.wage.refPeriod, first.wage.isPreliminary),
        yearAgo(first.wage.yearAgo, (v, l) => euro(v, l)),
        first.wage.spark
      )}
    {/if}
    {#if first.medianNet}
      {@render stat(
        money(first.medianNet.value),
        COPY.howKMiddleNet,
        COPY.howSrcOurLadder,
        first.medianNet.shapeUrl || ESTAT_SES_URL,
        when(first.medianNet.refPeriod, first.medianNet.isPreliminary)
      )}
    {/if}
    {#if first.minWage}
      <!-- Its first day is on the tile: the row has no other word of it, and
           nobody is owed this wage before then. -->
      {@render stat(
        moneyExact(first.minWage.value),
        labelFrom(COPY.howKMinWage, calc.payrollNote),
        COPY.howSrcDv,
        first.minWage.sourceUrl || DV_URL,
        dvIssue(first.minWage.gazette, first.minWage.year)
      )}
    {/if}
    {#if first.unemployment}
      {@render stat(
        `${fmt(first.unemployment.value)}%`,
        COPY.howKUnempShare,
        COPY.srcEurostat,
        ESTAT_UNEMPLOYMENT_URL,
        when(first.unemployment.refPeriod),
        yearAgo(first.unemployment.yearAgo, (v, l) => `${number(v, 1, l)}%`),
        first.unemployment.spark
      )}
    {/if}
  </div>
  <!-- «От еврото насам» is a time, never a cause, and the tile has no room to
       say so; the line under the row is the nearest place that does. -->
  {#if first.sinceEuro}
    <p class="ours">
      <span class="l-bg">{COPY.howSinceEuroCause.bg}</span>
      <span class="l-en">{COPY.howSinceEuroCause.en}</span>
    </p>
  {/if}
  <!-- The two tiles of ours, each by what it is worked from. -->
  {#if first.sinceEuro || first.medianNet}
    <details class="method" id="tiles-how">
      {@render summary(COPY.howMoreTiles)}
      <p>
        <span class="l-bg">
          Под всяко число пише кой го е публикувал и за кога. „Наша сметка“ значи, че числото сме го
          сметнали ние от публикуваните.
          {#if first.sinceEuro}
            Цените от еврото насам са от
            <a href={httpUrl(first.sinceEuro.apiUrl)} target="_blank" rel="noopener">
              индекса на цените на Евростат
            </a>, последният месец спрямо {periodLong(first.sinceEuro.from, "bg")}
          {/if}
          {#if first.medianNet}
            Човекът по средата е от
            <a href={httpUrl(first.medianNet.shapeUrl)} target="_blank" rel="noopener">
              изследването на Евростат за заплатите
            </a>
            и от
            <a href={httpUrl(first.medianNet.sourceUrl)} target="_blank" rel="noopener">
              средната заплата на НСИ
            </a>.
          {/if}
          <a href="/legal/#sources">{COPY.oursMoreK.bg} →</a>
        </span>
        <span class="l-en">
          Each figure says who published it and for when. “Our arithmetic” means we worked it out
          from the published ones.
          {#if first.sinceEuro}
            Prices since the euro come from
            <a href={httpUrl(first.sinceEuro.apiUrl)} target="_blank" rel="noopener">
              Eurostat's price index
            </a>, the latest month against {periodLong(first.sinceEuro.from, "en")}.
          {/if}
          {#if first.medianNet}
            The person in the middle comes from
            <a href={httpUrl(first.medianNet.shapeUrl)} target="_blank" rel="noopener">
              Eurostat's pay survey
            </a>
            and
            <a href={httpUrl(first.medianNet.sourceUrl)} target="_blank" rel="noopener">
              NSI's average wage
            </a>.
          {/if}
          <a href="{langHref('/legal/', 'en')}#sources">{COPY.oursMoreK.en} →</a>
        </span>
      </p>
    </details>
  {/if}

  <!--
    Every section is a question a neighbour asks, its answer in a sentence and
    the answer drawn. How it was made, what the terms mean and the numbers as a
    table are behind the section's one disclosure, which prints open
    (`print.css`); a caveat that changes how the figure reads stays outside it.
  -->

  <!-- 1 ------------------------------------------------------------------ -->
  <section id="inflation" class="desk">
    <div class="say">
      <h2>
        <span class="l-bg">Колко поскъпна животът</span>
        <span class="l-en">How much the cost of living went up</span>
      </h2>
      {#if yearOn}
        <p class="answer">
          <span class="l-bg">
            Каквото струваше 100&nbsp;€ през {periodLong(yearOn.from, "bg")}, през {periodLong(
              yearOn.to,
              "bg"
            )} струва <b>{money(yearOn.now, yearOn.now % 1 ? 2 : 0)}</b>.
          </span>
          <span class="l-en">
            What cost €100 in {periodLong(yearOn.from, "en")} cost
            <b>{money(yearOn.now, yearOn.now % 1 ? 2 : 0)}</b> in {periodLong(yearOn.to, "en")}.
          </span>
        </p>
      {/if}
      {#if years && years.peak.value >= 0.05}
        <p>
          <span class="l-bg">
            От {years.from} г. насам цените скочиха най-много през {years.peak.period} г.: с {abs1(
              years.peak.value
            )}%.
          </span>
          <span class="l-en">
            Since {years.from} prices have jumped most in {years.peak.period}: by {abs1(
              years.peak.value
            )}%.
          </span>
        </p>
      {/if}
    </div>

    <div class="show">
      {#if years}
        {@const axis = niceTicks(years.min, years.max, 4)}
        {@const n = years.points.length}
        {@const peakAt = placeOf(years, years.peak.period)}
        {@const said = (p) => `${p.period}: ${percentSigned(p.value, 1, $lang)}`}
        {@render axisLine(
          both(
            (l) =>
              t(COPY.howAxisYears, l) +
              (openYear ? ` ${t(COPY.howYearOpen, l, { y: openYear })}` : "")
          )
        )}
        <figure class="chart">
          <div class="plot written" use:readout={reads(n, yearAt, "column")}>
            {@render yAxis(
              axis.values.map((v) => ({ at: tickAt(v, axis), label: percentShare(v, 0, $lang) }))
            )}
            <svg
              class="pane"
              viewBox="0 0 {CH_W} {CH_H}"
              role="img"
              aria-label={t(COPY.howChartYears, $lang, {
                from: years.from,
                to: years.to,
                peakPct: percentSigned(years.peak.value, 1, $lang),
                peakAt: years.peak.period,
                troughPct: percentSigned(years.trough.value, 1, $lang),
                troughAt: years.trough.period,
                toPct: percentSigned(years.latest.value, 1, $lang),
              })}
            >
              {#each axis.values as v (v)}
                <line class="plot-grid" x1="0" y1={yOf(v, axis)} x2={CH_W} y2={yOf(v, axis)} />
              {/each}
              {#each years.points as p, i (p.period)}
                <rect
                  class="plot-bar"
                  x={colX(i, n)}
                  y={colTop(p.value, axis)}
                  width={colW(n)}
                  height={colH(p.value, axis)}
                >
                  <title>{p.period}: {percentSigned(p.value, 1, $lang)}</title>
                </rect>
              {/each}
              <line class="plot-axis" x1="0" y1={yOf(0, axis)} x2={CH_W} y2={yOf(0, axis)} />
            </svg>
            {@render marks([
              {
                at: overColumn(peakAt, n),
                top: tickAt(years.peak.value, axis),
                side: "dated",
                text: said(years.peak),
              },
              ...(years.latest.value > 0 && years.latest.period !== years.peak.period
                ? [
                    {
                      at: overColumn(placeOf(years, years.latest.period), n),
                      ...(clearUnder(years, axis)
                        ? { top: tickAt(0, axis), side: "dated under" }
                        : { top: tickAt(years.latest.value, axis), side: "dated" }),
                      text: said(years.latest),
                    },
                  ]
                : []),
            ])}
            {@render xYears(xTicks(years))}
          </div>
        </figure>
        <p class="cap">
          {@render cited(
            COPY.howSrcOurEstat,
            years.apiUrl || ESTAT_HEADLINE_URL,
            asIs(`${years.from}–${years.to}`)
          )}
        </p>
      {/if}
    </div>

    <div class="more">
      {@render route("/evropa/#inflation", COPY.howToEuInflation)}
    </div>

    <!-- The official figure beside our sum of the groups, and why the two and
           a reader's own differ, opened by whoever asks. -->
    <details class="method" id="inflation-yours">
      {@render summary(COPY.howWhyYours)}
      <div class="pair">
        <div>
          <p>
            <span class="l-bg">
              Твоята инфлация е същата сметка с твоите разходи. Ако за храна даваш една трета от
              парите си, а средното домакинство една пета, поскъпването на храната тежи повече при
              теб.
            </span>
            <span class="l-en">
              Your own inflation is the same sum with your spending in it. If a third of your money
              goes on food and a fifth of the average household's does, a rise in food prices weighs
              more for you.
            </span>
          </p>
          <p>
            <span class="l-bg">
              Цените ги събира НСИ всеки месец и смята от тях българския индекс по общите европейски
              правила. Евростат проверява правилата и публикува резултата, а Вярно го взима без
              промяна. Годините в графиката са сметнати от него: всеки декември, разделен на
              предишния.
            </span>
            <span class="l-en">
              NSI collects the prices every month and works out Bulgaria's index from them, by the
              common European rules. Eurostat checks the rules and publishes the result, and Vyarno
              takes it unchanged. The years on the chart are worked out from it: each December
              divided by the one before.
            </span>
          </p>
          {#if years}
            <p class="cap">
              {@render cited(
                COPY.howSrcOurEstat,
                years.apiUrl || ESTAT_HEADLINE_URL,
                asIs(`${years.from}–${years.to}`)
              )}
              <TakeAway file={fileYears.file} csv={fileYears.csv} cite={fileYears.cite} />
            </p>
            {@render numbers(
              countLabel(COPY.mktOpenYears, years.points.length),
              COPY.howTblYears,
              COPY.howColYear,
              [COPY.howColDecDec, decIndexCol],
              years.points.map((p) => ({
                key: p.period,
                head: p.period,
                cells: [percentSigned(p.value, 1, $lang), number(p.december, 2, $lang)],
              }))
            )}
            {@render ours(years.apiUrl, COPY.howOursYears)}
          {/if}
        </div>
        <div>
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
              <!-- **The publisher slot says US.** This is Σ(w·r) over the thirteen
                 divisions, which Eurostat has never printed, beside their own
                 all-items rate. Named «Евростат» it is their number, in their
                 voice, contradicting their published one. -->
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
          <!-- Which reason for the gap is TRUE depends on whether the two describe
             the same month: during Eurostat's flash they do not, and then most
             of it is the fortnight. `ExplainerBand.svelte` branches the same. -->
          <p>
            <span class="l-bg">
              Първото число е на Евростат. Второто е сборът на 13-те групи, всяка според това каква
              част от парите отива за нея. {monthsSplit
                ? t(COPY.explainSplitMonth, "bg", {
                    headline: periodLong(calc.headlineRefPeriod, "bg"),
                    basket: periodLong(calc.basketRefPeriod, "bg"),
                  })
                : COPY.explainSameMonth.bg} Остава малка разлика, защото
              <b>всеки януари Евростат обновява теглата в кошницата</b>: числото за 12 месеца хваща
              и старите, и новите, а нашият сбор само днешните.
            </span>
            <span class="l-en">
              The first figure is Eurostat's. The second is the 13 groups added up, each by the
              share of the money that goes on it. {monthsSplit
                ? t(COPY.explainSplitMonth, "en", {
                    headline: periodLong(calc.headlineRefPeriod, "en"),
                    basket: periodLong(calc.basketRefPeriod, "en"),
                  })
                : COPY.explainSameMonth.en} A small gap is left, because
              <b>every January Eurostat refreshes the basket's weights</b>: the 12-month figure
              catches the old ones and the new, our sum only today's.
            </span>
          </p>
        </div>
      </div>
    </details>
  </section>

  <!-- 2 ------------------------------------------------------------------ -->
  <section id="basket" class="desk">
    <div class="say">
      <h2>
        <span class="l-bg">Какво поскъпна най-много</span>
        <span class="l-en">What rose most</span>
      </h2>
      <!-- Two rows of the table beside it, selected and named, so the sentences
           state nothing the table does not. -->
      {#if fastest && divisionRateState(fastest.annual_rate_pct) === "up"}
        <p class="answer">
          <span class="l-bg">
            „{fastest.bg_name}“: с <b>{fmt(fastest.annual_rate_pct)}%</b> за 12 месеца.
          </span>
          <span class="l-en">
            “{fastest.en_name}”: up <b>{fmt(fastest.annual_rate_pct)}%</b> in 12 months.
          </span>
        </p>
      {/if}
      {#if heaviest}
        {@const moved = divisionRateState(heaviest.annual_rate_pct)}
        <p>
          <span class="l-bg">
            Най-много пари отиват за „{heaviest.bg_name}“: около {money(heaviest.weight_pct)} от всеки
            100&nbsp;€{#if moved === "up"}, а цените там се вдигнаха с {abs1(
                heaviest.annual_rate_pct
              )}%{:else if moved === "down"}, а цените там паднаха с {abs1(
                heaviest.annual_rate_pct
              )}%{/if}.
          </span>
          <span class="l-en">
            Most money goes on “{heaviest.en_name}”: about {money(heaviest.weight_pct)} of every €100{#if moved === "up"},
              and prices there rose {abs1(heaviest.annual_rate_pct)}%{:else if moved === "down"},
              and prices there fell {abs1(heaviest.annual_rate_pct)}%{/if}.
          </span>
        </p>
      {/if}
    </div>

    <div class="show">
      {#if calc.categories.length > 0}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <!-- A scroll container IS interactive to a keyboard, and the rule cannot
             see that: without the attribute the arrow keys reach nothing. The
             `role` and the name are the other half, because a tab stop that
             announces nothing is worse than none. -->
        <div
          class="scroll"
          use:scrollCue
          role="region"
          tabindex="0"
          aria-label={t(COPY.howTblBasket, $lang)}
        >
          <!-- The table is the picture: the biggest rise first, each drawn on
               one scale beside its own figure (`view/basket.js#basketByRise`). -->
          <table class="fig-table rises">
            <thead>
              <tr>
                <th scope="col">
                  <span class="l-bg">{COPY.howColGroup.bg}</span>
                  <span class="l-en">{COPY.howColGroup.en}</span>
                </th>
                <th scope="col" class="rise">
                  <span class="l-bg">{COPY.howColYoy.bg}</span>
                  <span class="l-en">{COPY.howColYoy.en}</span>
                </th>
                <th scope="col" class="of">
                  <span class="l-bg">{COPY.howColWeight.bg}</span>
                  <span class="l-en">{COPY.howColWeight.en}</span>
                </th>
                <th scope="col" class="lnk">
                  <span class="vh">
                    <span class="l-bg">{COPY.howColCheck.bg}</span>
                    <span class="l-en">{COPY.howColCheck.en}</span>
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {#each basket.rows as cat (cat.cp_code)}
                <tr>
                  <!-- The group's name is the way to every item in it: `/ceni/`
                       narrowed to that group by its own menu. -->
                  <th scope="row">
                    <a href={ceniGroup(cat.cp_code)}>
                      <span class="l-bg">{cat.bg_name}</span>
                      <span class="l-en">{cat.en_name}</span>
                    </a>
                  </th>
                  <td class="rise">
                    <span class="drawn">
                      <span class="track" aria-hidden="true" style="--zero:{basket.zero}%">
                        <i
                          class:fell={cat.annual_rate_pct < 0}
                          style="left:{cat.left}%; width:{cat.width}%"
                        ></i>
                      </span>
                      <span class="mono">{percentSigned(cat.annual_rate_pct, 1, $lang)}</span>
                    </span>
                  </td>
                  <td class="of mono">{money(cat.ofHundred)}</td>
                  <td class="lnk mono">
                    <a
                      href={httpUrl(calc.estatCatUrl(cat))}
                      target="_blank"
                      rel="noopener"
                      aria-label={t(COPY.detailEstatK, $lang, {
                        d: $lang === "bg" ? cat.bg_name : cat.en_name,
                      })}
                    >
                      <span class="src-mark"></span>
                    </a>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <!-- **The caption is the share column's citation and nothing else is.**
             The rises are `prc_hicp_minr` and every row carries its own link into
             it; the shares are `prc_hicp_iw`, which no row links because no row
             is a query for it. -->
        <p class="cap">
          {@render cited(COPY.srcEurostat, ESTAT_WEIGHTS_URL, when(calc.basketRefPeriod))}
          <TakeAway file={fileBasket.file} csv={fileBasket.csv} cite={fileBasket.cite} />
        </p>
      {/if}
    </div>

    <div class="more">
      {@render route("/ceni/", COPY.prcFromHow)}
    </div>

    <details class="method" id="basket-how">
      {@render summary(COPY.howMoreBasket)}
      <div class="pair">
        <p>
          <span class="l-bg">
            Евростат дели всичко, което домакинствата купуват, на тринадесет групи и веднъж годишно
            обновява каква част от парите отива за всяка. Тук частта е закръглена до цяло евро,
            затова колоната не прави точно 100&nbsp;€; точните дялове са във файла под таблицата.
          </span>
          <span class="l-en">
            Eurostat divides everything households buy into thirteen groups and once a year updates
            how much of the money goes on each. Here that is rounded to a whole euro, so the column
            does not add up to exactly €100; the exact shares are in the file under the table.
          </span>
        </p>
        <p>
          <span class="l-bg">
            По-старите български таблици имат дванадесет групи. Последната беше сборна и сега е
            разделена: банки и застраховки отделно, лична грижа и други услуги отделно.
          </span>
          <span class="l-en">
            Older Bulgarian tables have twelve groups. The last was a catch-all and is now split:
            banking and insurance on one side, personal care and other services on the other.
          </span>
        </p>
      </div>
    </details>
  </section>

  <!-- 3 ------------------------------------------------------------------ -->
  <section id="ladder" class="desk">
    <div class="say">
      <h2>
        <span class="l-bg">Колко взимат хората</span>
        <span class="l-en">What people earn</span>
      </h2>
      {#if ten}
        <p class="answer">
          <span class="l-bg">
            Средната заплата е <b>{money(ten.average.gross)}</b> преди данъци и осигуровки, или
            {money(ten.average.net)} на ръка. Човекът по средата взима около
            <b>{money(ten.middleNet)}</b>.
          </span>
          <span class="l-en">
            The average wage is <b>{money(ten.average.gross)}</b> before tax and contributions, or
            {money(ten.average.net)} take-home. The person in the middle gets about
            <b>{money(ten.middleNet)}</b>.
          </span>
        </p>
        {#if ten.underAverage > 5}
          <p>
            <span class="l-bg">
              Поне {ten.underAverage} от всеки 10 души взимат по-малко от средната, защото най-високите
              заплати я вдигат.
            </span>
            <span class="l-en">
              At least {ten.underAverage} in every 10 people earn less than the average, because the highest
              pay pulls it up.
            </span>
          </p>
        {/if}
      {/if}
    </div>

    <div class="show">
      {#if ten}
        <!-- Ten people out of the published cuts, and no reader among them: the
             page asks for no salary, so there is nobody to mark (P2). -->
        {@render axisLine(COPY.howAxisTen)}
        <figure class="ten">
          <ol>
            {#each ten.people as person (person.nth)}
              <li class:lower={person.lower} class:open={person.open}>
                <span class="spot" aria-hidden="true">
                  <span class="body" style="height:{person.height.toFixed(1)}%"></span>
                </span>
                <span class="pay">
                  <small>
                    <span class="l-bg">
                      {person.open ? COPY.howTenOver.bg : COPY.howTenUpTo.bg}
                    </span>
                    <span class="l-en">
                      {person.open ? COPY.howTenOver.en : COPY.howTenUpTo.en}
                    </span>
                  </small>
                  {integer(person.net, $lang)}
                </span>
              </li>
            {/each}
          </ol>
          <p class="average">
            <span class="line" style="bottom:{ten.average.height.toFixed(1)}%">
              <span class="l-bg">{t(COPY.howTenAverage, "bg", { v: money(ten.average.net) })}</span>
              <span class="l-en">{t(COPY.howTenAverage, "en", { v: money(ten.average.net) })}</span>
            </span>
          </p>
          <figcaption>
            <span>
              <span class="l-bg">{t(COPY.howTenLower, "bg", { v: money(ten.middleNet) })}</span>
              <span class="l-en">{t(COPY.howTenLower, "en", { v: money(ten.middleNet) })}</span>
            </span>
            <span>
              <span class="l-bg">{t(COPY.howTenUpper, "bg", { v: money(ten.middleNet) })}</span>
              <span class="l-en">{t(COPY.howTenUpper, "en", { v: money(ten.middleNet) })}</span>
            </span>
          </figcaption>
        </figure>
        <p class="cap">
          <span class="l-bg">наша сметка:</span>
          <span class="l-en">our arithmetic:</span>
          {@render cited(
            COPY.srcEurostat,
            calc.payLadderRows.shapeUrl || ESTAT_SES_URL,
            asIs(calc.payLadderRows.shapeYear)
          )}
          <span class="l-bg">и</span>
          <span class="l-en">and</span>
          {@render cited(
            COPY.srcNsiWages,
            calc.payLadderRows.anchorUrl,
            when(calc.payLadderRows.anchorPeriod, wagesArePreliminary)
          )}
        </p>
        <!-- The row is after tax and its first person is on the minimum wage. -->
        <PayrollNote note={calc.payrollNote} />
      {/if}
    </div>

    <div class="more">
      {@render route("/evropa/#pay", COPY.howToEuPay)}
    </div>

    {#if calc.payLadderRows.anchorGross > 0 && calc.data.salaryDist}
      <details class="method" id="ladder-how">
        {@render summary(COPY.howMoreNumbers)}
        <div class="pair">
          <div>
            <p>
              <span class="l-bg">
                Числата идват от две места. Изследването на Евростат казва <b>
                  колко далеч една от друга са заплатите
                </b>, но излиза веднъж на четири години. НСИ публикува
                <b>днешната средна заплата</b> всяко тримесечие. Прилагаме разликите от първото върху
                днешната средна.
              </span>
              <span class="l-en">
                The figures come from two places. Eurostat's survey says <b>
                  how far apart wages are
                </b>, but comes out once every four years. NSI publishes <b>today's average wage</b> every
                quarter. We set the spread from the first against today's average.
              </span>
            </p>
            <p>
              <span class="l-bg">
                Изследването дава три числа за България: за най-ниско платените 10%, за човека по
                средата и за най-високо платените 10%. Останалите ги пресмятаме между тях, затова
                картината е приблизителна. И двете са за цялата страна: никой не публикува как са
                разпределени заплатите в една област.
              </span>
              <span class="l-en">
                The survey gives three figures for Bulgaria: for the lowest-paid 10%, for the person
                in the middle and for the highest-paid 10%. We work the rest out between them, so
                the picture is approximate. Both are the whole country's: nobody publishes how wages
                are spread inside one oblast.
              </span>
            </p>
            <!-- Only where the floor actually binds, read off the rungs rather
               than off a threshold of its own, so it cannot explain a row that
               is not on the table. -->
            {#if calc.payLadderRows.rungs.some((r) => r.atMinWage)}
              <p>
                <span class="l-bg">
                  От {calc.payLadderRows.shapeYear} г. насам минималната заплата се вдигна по-бързо от
                  средната. Най-долните заплати, преизчислени към днешната средна, излизат под нея, а
                  на пълен работен ден не е законно да се плаща по-малко. Затова там стои самата минимална
                  заплата.
                </span>
                <span class="l-en">
                  Since {calc.payLadderRows.shapeYear} the minimum wage has risen faster than the average.
                  The lowest pay, set against today's average, comes out below it, and a full-time job
                  may not lawfully pay less. So the minimum wage itself stands there.
                </span>
              </p>
            {/if}
          </div>
          <div>
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <!-- A focusable scroll region with a name, as under the basket. -->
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
                      <th scope="row" class="mono">{rung.cut}%</th>
                      <td class="num mono">{money(rung.gross)}</td>
                      <td class="num mono">{money(rung.net)}</td>
                      <td>
                        {#if rung.atMinWage}
                          <!-- Neither of the other two: the figure on this row came
                             out of the ЗБДОО rather than out of Eurostat's survey
                             or an interpolation between two of their points
                             (`mirror.js#flooredCuts`). -->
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
            {@render ours()}
          </div>
        </div>
        <!-- A year to a row and a quarter to a column. Nothing is combined on
               the way: a year row is four cells НСИ published, and the year's
               average a reader would expect at the end of it is exactly what
               their licence does not allow us to distribute. -->
        {#if calc.nationalWageGrid.length > 0}
          <div class="pair">
            <div>
              <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
              <!-- A focusable scroll region with a name, as under the basket. -->
              <div
                class="scroll"
                use:scrollCue
                role="region"
                tabindex="0"
                aria-label={t(COPY.howColWage, $lang)}
              >
                <table class="fig-table">
                  <!-- A caption rather than a column heading: with the quarters
                     across the top and the years down the side there is no
                     column left to say what the cells ARE. -->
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
                {@render cited(
                  COPY.srcNsiWages,
                  calc.payLadderRows.anchorUrl,
                  when(calc.payLadderRows.anchorPeriod, wagesArePreliminary)
                )}
              </p>
            </div>
            <div>
              <p>
                <span class="l-bg">
                  Това са числата на НСИ, така както са публикувани: избираме клетка, не смятаме
                  средни от тях. {#if wagesArePreliminary}
                    „Предварителни данни“ значи, че НСИ още може да ги поправи.{/if}
                </span>
                <span class="l-en">
                  These are NSI's own figures, exactly as published: a cell is selected, never
                  averaged. {#if wagesArePreliminary}
                    “Preliminary” means NSI may still correct them.{/if}
                </span>
              </p>
            </div>
          </div>
        {/if}
      </details>
    {/if}
  </section>

  <!-- 4 ------------------------------------------------------------------ -->
  <section id="pay" class="desk">
    <div class="say">
      <h2>
        <span class="l-bg">Какво остава от заплатата</span>
        <span class="l-en">What is left of your pay</span>
      </h2>
      {#if split}
        <p class="answer">
          <span class="l-bg">
            От всеки 100&nbsp;€ заплата до теб стигат <b>{money(split.net, 2)}</b>.
          </span>
          <span class="l-en">
            Of every €100 of pay, <b>{money(split.net, 2)}</b> reaches you.
          </span>
        </p>
        <p>
          <span class="l-bg">
            Така е за заплати до {money(split.upTo)} на месец. От парите над тази сума се взима само данък.
          </span>
          <span class="l-en">
            That holds for pay up to {money(split.upTo)} a month. Only income tax comes out of the money
            above it.
          </span>
        </p>
      {/if}
    </div>

    <div class="show">
      {#if split}
        {@render axisLine(COPY.howAxisHundred)}
        <figure class="hundred">
          <div class="bar" aria-hidden="true">
            <i class="net" style="flex-grow:{split.net}"></i>
            <i class="contrib" style="flex-grow:{split.contributions}"></i>
            <i class="tax" style="flex-grow:{split.tax}"></i>
            <i class="employer" style="flex-grow:{split.employerAbout}"></i>
          </div>
          <ul>
            {#each [["net", money(split.net, 2), COPY.howPartNet], ["contrib", money(split.contributions, 2), COPY.howPartContrib], ["tax", money(split.tax, 2), COPY.howPartTax], ["employer", t( COPY.howPartAbout, $lang, { v: money(split.employerAbout) } ), COPY.howPartEmployer]] as [part, amount, label] (part)}
              <li class={part}>
                <b>{amount}</b>
                <span>
                  <span class="l-bg">{label.bg}</span>
                  <span class="l-en">{label.en}</span>
                </span>
              </li>
            {/each}
          </ul>
        </figure>
        <p class="cap">
          <span class="l-bg">наша сметка:</span>
          <span class="l-en">our arithmetic:</span>
          {@render payActs()}
        </p>
      {/if}
      <PayrollNote note={calc.payrollNote} announce />
    </div>

    <div class="more">
      {@render route("/salary/", COPY.howToSalaryK)}
    </div>

    {#if calc.data.payroll}
      <details class="method" id="pay-how">
        {@render summary(COPY.howMoreNumbers)}
        <p>
          <span class="l-bg">
            Първо се удържат осигуровките за сметка на работника, а данъкът се смята върху остатъка.
            Осигуровките са по Кодекса за социално осигуряване (КСО) и Закона за здравното
            осигуряване (ЗЗО), данъкът е по Закона за данъците върху доходите. Осигуровки се плащат
            само до една граница, затова над нея държавата взима все по-малка част от заплатата.
            Сметката е наша, от числата в закона: никоя институция не я публикува, защото никой не е
            длъжен да я направи.
          </span>
          <span class="l-en">
            The employee's contributions come out first, and the tax is worked out on the rest. The
            contributions are set in the Social Insurance Code and the Health Insurance Act, the tax
            in the Income Taxes on Natural Persons Act. Contributions are paid only up to a line, so
            above it the state takes a smaller and smaller share of the pay. The arithmetic is ours,
            from the figures in the law: no agency publishes it, because nobody is obliged to put it
            together.
          </span>
        </p>
        <div class="stats">
          {@render stat(
            `${fmt(calc.systemWedge.contributionRatePct, 2)}%`,
            COPY.howKContrib,
            COPY.howSrcContrib,
            acts.contrib.url,
            acts.contrib.when
          )}
          {@render stat(
            `${fmt(calc.systemWedge.incomeTaxRatePct, 0)}%`,
            COPY.howKTax,
            COPY.howSrcDv,
            acts.tax.url,
            acts.tax.when
          )}
          {@render stat(
            money(calc.systemWedge.maxInsurable),
            COPY.howKCeiling,
            COPY.howSrcDv,
            acts.ceiling.url,
            acts.ceiling.when
          )}
          {@render stat(
            moneyExact(calc.systemWedge.minWageGross),
            COPY.howKMinWage,
            COPY.howSrcDv,
            acts.minWage.url,
            acts.minWage.when
          )}
        </div>
        <div class="pair">
          <div>
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <!-- A focusable scroll region with a name, as under the basket. -->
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
            <p class="cap">{@render payActs()}</p>
          </div>
          <div>
            <!-- `$lib/WedgeChart.svelte` with no markers: `systemWedgeCurve` is the
               curve with nobody standing on it (`view/country.js#wedgeCurve`). -->
            {#if calc.systemWedgeCurve.points.length > 0}
              <figure class="chart wedge-fig">
                <WedgeChart wedge={calc.systemWedgeCurve} read={t(COPY.readoutHint, $lang)} />
              </figure>
              {@render numbers(
                countLabel(COPY.howOpenPays, calc.systemWedgeCurve.points.length),
                COPY.howTblWedgeCurve,
                COPY.howColGross,
                [COPY.howColEffective, COPY.howColMarginal],
                calc.systemWedgeCurve.points.map((p) => ({
                  key: p.gross,
                  head: money(p.gross),
                  cells: [`${fmt(p.effectivePct)}%`, `${fmt(p.marginalPct)}%`],
                }))
              )}
            {/if}
          </div>
        </div>
        <!-- **The second denominator, with its own picture rather than a second
               series on the one above.** Everything up to here is a share of the
               GROSS salary; everything below is a share of what the job costs. -->
        {#if calc.systemLabourCost.points.length > 0}
          <div class="pair">
            <div>
              <h3>
                <span class="l-bg">Колко струва един работник</span>
                <span class="l-en">What a worker costs</span>
              </h3>
              <!-- The share holds the worker's own contributions and tax, which are
                 inside the gross, so it is what never reaches their hand: said as
                 what misses «заплатата», it reads as a cost on top of the gross. -->
              <p>
                <span class="l-bg">
                  Работодателят внася отделно от брутото още
                  {fmt(calc.systemLabourCost.employerRatePct, 2)}% за същите фондове и между
                  {fmt(calc.systemLabourCost.workAccidentMinPct, 1)}% и
                  {fmt(calc.systemLabourCost.workAccidentMaxPct, 1)}% за трудова злополука, според
                  дейността, до същата граница. Така под нея
                  <b>{fmt(calc.systemLabourCost.peakWedgePct)}%</b> от всичко, което плаща за един работник,
                  отиват за осигуровки и данък. Част от тях са вноската за втора пенсия, която отива в
                  сметка на самия работник.
                </span>
                <span class="l-en">
                  On top of the gross the employer pays another
                  {fmt(calc.systemLabourCost.employerRatePct, 2)}% into the same funds and between
                  {fmt(calc.systemLabourCost.workAccidentMinPct, 1)}% and
                  {fmt(calc.systemLabourCost.workAccidentMaxPct, 1)}% for work accidents, depending
                  on the activity, up to the same line. So below it
                  <b>{fmt(calc.systemLabourCost.peakWedgePct)}%</b> of everything paid for a worker goes
                  on contributions and tax. Part of that is the second-pension contribution, which goes
                  to an account of the worker's own.
                </span>
              </p>
              <!-- P3: the ТЗПБ figures are the only ones on this page read out of a
                 fetched act rather than a transcribed table, so the appendix that
                 sets them is named and its ДВ permalink is the link. -->
              {#if calc.systemLabourCost.sourceUrl}
                <p class="cap">
                  <span class="l-bg">
                    източник: <a
                      href={calc.systemLabourCost.sourceUrl}
                      target="_blank"
                      rel="noopener"
                    >
                      Държавен вестник · ЗБДОО 2026, {calc.systemLabourCost.appendix}
                    </a>
                    · {tzpbWhen.bg}
                  </span>
                  <span class="l-en">
                    source: <a
                      href={calc.systemLabourCost.sourceUrl}
                      target="_blank"
                      rel="noopener"
                    >
                      State Gazette · State Social Insurance Budget Act 2026 (ЗБДОО), {calc
                        .systemLabourCost.appendix}
                    </a>
                    · {tzpbWhen.en}
                  </span>
                </p>
              {/if}
            </div>
            <div>
              <figure class="chart wedge-fig">
                <LabourCostChart cost={calc.systemLabourCost} read={t(COPY.readoutHint, $lang)} />
              </figure>
              {@render numbers(
                countLabel(COPY.howOpenPays, calc.systemLabourCost.points.length),
                COPY.howTblLabourCost,
                COPY.howColGross,
                [COPY.lcKeyEmployer, COPY.lcKeyEmployee, COPY.lcKeyNet],
                calc.systemLabourCost.points.map((p) => ({
                  key: p.gross,
                  head: money(p.gross),
                  cells: [p.employerSharePct, p.employeeSharePct, p.netSharePct].map(
                    (v) => `${fmt(v)}%`
                  ),
                }))
              )}
            </div>
          </div>
        {/if}
      </details>
    {/if}
  </section>

  <!-- 5 ------------------------------------------------------------------ -->
  <section id="work" class="desk">
    {#if unemployment && first.unemployment}
      {@const axis = niceTicks(0, unemployment.max, 4)}
      {@const n = unemployment.points.length}
      {@const span = both(
        (l) => `${periodLong(unemployment.from, l)} – ${periodLong(unemployment.to, l)}`
      )}
      <div class="say">
        <h2>
          <span class="l-bg">Колко хора са без работа</span>
          <span class="l-en">How many people have no job</span>
        </h2>
        <p class="answer">
          <span class="l-bg">
            <b>{fmt(first.unemployment.value)}%</b> от хората, които работят или търсят работа{#if first.unemployment.yearAgo}.
              Преди година бяха {fmt(first.unemployment.yearAgo.value)}%{/if}.
          </span>
          <span class="l-en">
            <b>{fmt(first.unemployment.value)}%</b> of everyone working or looking for work{#if first.unemployment.yearAgo}.
              A year ago it was {fmt(first.unemployment.yearAgo.value)}%{/if}.
          </span>
        </p>
        <!-- The caveat that stops the figure being read as the one in the news,
             so it stays in the open beside it. -->
        <p class="cap note">
          <span class="l-bg">
            Това не са записаните в бюрата по труда, а хората, които казват в проучване, че търсят
            работа.
          </span>
          <span class="l-en">
            These are not the people registered at the labour offices but the ones who say in a
            survey that they are looking for work.
          </span>
        </p>
      </div>

      <div class="show">
        {@render axisLine(
          both((l) => t(COPY.howAxisWork, l, { y: unemployment.from.slice(0, 4) }))
        )}
        <figure class="chart">
          <div class="plot written" use:readout={reads(n, monthAt, "line")}>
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
                {@const x = xOf(brk.i, n)}
                <line class="plot-break" x1={x} y1="0" x2={x} y2={CH_H}>
                  <title>{periodLong(brk.period, $lang)}: {t(COPY.mktFlagB, $lang)}</title>
                </line>
              {/each}
              <path class="plot-line" d={pathOf({ ...unemployment, ...axis }, CH_W, CH_H)} />
              <line class="plot-axis" x1="0" y1={yOf(0, axis)} x2={CH_W} y2={yOf(0, axis)} />
              <circle class="plot-last" cx={CH_W} cy={yOf(unemployment.latest.value, axis)} />
              <!-- One band per month, tiled, so a month's tooltip is the month
                   under the pointer. `plot.js#hitX` carries why a fixed width
                   stops working at three hundred points. -->
              {#each unemployment.points as p, i (p.period)}
                <rect class="plot-hit" x={hitOf(i, n)} y="0" width={bandOf(n)} height={CH_H}>
                  <title>{periodLong(p.period, $lang)}: {number(p.value, 1, $lang)}%</title>
                </rect>
              {/each}
            </svg>
            {@render marks([
              {
                at: onLine(placeOf(unemployment, unemployment.peak.period), n),
                top: tickAt(unemployment.peak.value, axis),
                side: "after",
                text: `${periodLong(unemployment.peak.period, $lang)}: ${number(unemployment.peak.value, 1, $lang)}%`,
              },
              {
                at: 100,
                top: tickAt(unemployment.latest.value, axis),
                side: "before",
                text: `${number(unemployment.latest.value, 1, $lang)}%`,
              },
            ])}
            {@render xYears(xTicks(unemployment))}
          </div>
          {#if unemployment.breaks.length > 0}
            <!-- Named only where one is drawn, `Market.svelte`'s rule: a mark with
                 no key is a mark a reader cannot account for. -->
            <figcaption>
              <span class="key brk">
                <span class="l-bg">{COPY.mktKeyBreak.bg}</span><span class="l-en">
                  {COPY.mktKeyBreak.en}
                </span>
              </span>
            </figcaption>
          {/if}
        </figure>
        <p class="cap">{@render cited(COPY.srcEurostat, ESTAT_UNEMPLOYMENT_URL, span)}</p>
      </div>

      <div class="more">
        {@render route("/evropa/#unemployment", COPY.howToEuWork)}
      </div>

      <details class="method" id="work-how">
        {@render summary(COPY.howMoreWork)}
        <div class="pair">
          <div>
            <p>
              <span class="l-bg">
                Без работа е човек, който през седмицата на проучването не е работил, търсил е
                работа през последния месец и може да започне до две седмици. Който се е отказал да
                търси, не се брои никъде, а един платен час в седмицата се брои за работа.
              </span>
              <span class="l-en">
                Out of work means not working in the survey's week, looking for work over the past
                month and able to start within two weeks. Somebody who has given up looking is not
                counted at all, and one paid hour in the week counts as a job.
              </span>
            </p>
            <p>
              <span class="l-bg">
                Числото е сезонно изгладено: лятната и зимната работа в туризма, строителството и
                селското стопанство е извадена, за да се вижда накъде върви.
              </span>
              <span class="l-en">
                The figure is seasonally adjusted: summer and winter work in tourism, construction
                and farming is taken out, so that the direction shows.
              </span>
            </p>
          </div>
          <div>
            <p class="cap">
              {@render cited(COPY.srcEurostat, ESTAT_UNEMPLOYMENT_URL, span)}
              <TakeAway file={fileWork.file} csv={fileWork.csv} cite={fileWork.cite} />
            </p>
            <!-- Newest first: the month a reader opens this for is the latest. The
               key is there only when a flag is, `Market.svelte`'s rule. -->
            {@render numbers(
              countLabel(COPY.howOpenMonths, n),
              COPY.howTblUnemp,
              COPY.mktColPeriod,
              [COPY.howColUnemp, { ...COPY.mktColFlag, text: true }],
              [...unemployment.points].reverse().map((p) => ({
                key: p.period,
                head: periodLong(p.period, $lang),
                cells: [`${number(p.value, 1, $lang)}%`, p.flag],
              })),
              unemployment.breaks.length > 0 ? COPY.mktFlagB : null
            )}
          </div>
        </div>
      </details>
    {/if}
  </section>

  <!-- 6 and 7 ------------------------------------------------------------- -->
  <!-- Two stops, not stubs (`docs/seo.md` §"One cluster, one page"): the one
       rate and the one price a tour needs, and the way on to the page that is
       about each. `#loan` has inbound links, and they keep landing on a section
       about loans. -->
  <div class="pair">
    <section id="loan">
      <h2>
        <span class="l-bg">Колко струва жилищният кредит</span>
        <span class="l-en">What a home loan costs</span>
      </h2>
      <div class="stats">
        {#if calc.data.mortgage}
          {@render stat(
            `${fmt(calc.mortgageRateData.pct, 2)}%`,
            COPY.howKAar,
            COPY.mktSrcEcb,
            calc.data.mortgage.new_business?.source_url,
            when(calc.mortgageRateData.refPeriod)
          )}
        {/if}
      </div>
      {@render route("/credit/", COPY.howToCreditK)}
    </section>

    <section id="home">
      <h2>
        <span class="l-bg">Колко искат за квадрат в София</span>
        <span class="l-en">What sellers ask per m² in Sofia</span>
      </h2>
      <div class="stats">
        {#if calc.refCityPriceIsLive}
          {@render stat(
            money(calc.cityHome.eurPerM2),
            COPY.howKEurM2,
            COPY.howSrcImot,
            calc.cityHome.sourceUrl || IMOT_URL,
            imotDated
          )}
        {/if}
      </div>
      {#if calc.refCityPriceIsLive}
        <!-- What the figure is not, and whose sum it is, in one line beside it. -->
        {@render ours("", COPY.howHomeNote)}
      {/if}
      {@render route("/market/#m2", COPY.howToMarketM2K)}
    </section>
  </div>

  <!-- Where a reader who has read the country's figures goes next. Not in the
       section row: `verify_render_country.mjs` holds that row to one entry per
       section on THIS page, which is what catches it drifting from the page. -->
  <nav class="onward pair" aria-label={t(COPY.howTitle, $lang)}>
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
  main.how {
    /* Block axis only: this rule outranks `.wrap`, so a shorthand's inline `0`
       deletes the gutter and sets every line at a phone's edge. */
    padding-block: 30px 10px;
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
    margin: 0;
    color: var(--ink);
    text-wrap: balance;
  }
  h3 {
    font-family: var(--serif);
    font-size: var(--fs-h3);
    line-height: 1.25;
    margin: 30px 0 0;
    color: var(--ink);
  }
  section {
    margin-top: 34px;
    padding-top: 20px;
    border-top: 1px solid var(--line);
    /* Below the section row as well, where it stays stuck (`CityMove.svelte`). */
    scroll-margin-top: calc(var(--masthead-h, 0px) + var(--move-h, 0px) + 0.75rem);
  }
  p {
    margin: 10px 0 0;
    max-width: var(--measure);
    font-size: var(--fs-lead);
    line-height: 1.55;
    color: var(--ink-2);
  }
  /* The sentence people repeat, in the opening and in each section: a step over
     the text around it, its figures the only bold in it. */
  .lead,
  .answer {
    font-family: var(--serif);
    font-size: var(--fs-h3);
    line-height: 1.4;
    color: var(--ink);
  }
  .lead {
    margin-top: 12px;
    max-width: 46rem;
  }
  .lead b,
  .answer b {
    font-weight: 600;
    color: var(--real-ink);
    white-space: nowrap;
  }
  .vh {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* A source line is not prose: one string of mono at the 11px floor, and
     holding it to the reading measure wraps a period away from the publisher it
     belongs to. It takes the width of the figure it dates. */
  .cap {
    margin-top: 8px;
    max-width: none;
    font-family: var(--mono);
    font-size: var(--fs-micro);
    color: var(--muted);
  }
  /* A qualification a reader needs in order to read the figure beside it:
     prose, in the page's own face, and not the mono of a source line. */
  .cap.note {
    max-width: var(--measure);
    font-family: inherit;
    font-size: var(--fs-meta);
    line-height: 1.55;
  }
  .axis {
    margin: 14px 0 0;
    max-width: none;
    font-size: var(--fs-meta);
    line-height: 1.4;
    color: var(--ink-2);
  }

  /* How a figure was made, one interaction away. Closed on screen and open on
     paper (`print.css`); the summary is alone on its line, so under a thumb it
     grows to 44px. A link lands on a note as it does on a section
     (`lib/fragment.js`), so it clears the same stuck bars. */
  .method {
    margin-top: 8px;
    min-width: 0;
    scroll-margin-top: calc(var(--masthead-h, 0px) + var(--move-h, 0px) + 0.75rem);
  }
  .numbers {
    margin-top: 8px;
  }
  .numbers .scroll {
    max-height: 22rem;
    overflow-y: auto;
    margin-top: 6px;
  }
  .numbers > summary,
  .method > summary {
    font-size: var(--fs-meta);
    color: var(--real-ink);
    cursor: pointer;
    padding: 2px 0;
    width: fit-content;
  }
  .numbers > summary:hover,
  .method > summary:hover {
    color: var(--ink);
  }
  @media (pointer: coarse) {
    .numbers > summary,
    .method > summary {
      min-height: 44px;
      padding: 12px 0;
      box-sizing: border-box;
    }
  }
  .method p:not(.cap, .ours) {
    font-size: var(--fs-meta);
    line-height: 1.6;
  }

  /* The figures written on a plot: one layer in the plot's own cell, so a share
     of its box is a share of the plot's, and nothing in it takes the pointer
     from the marks under it. */
  /* The 4px are the newest point's radius, which paper cuts at the sheet. */
  .plot.written {
    margin: 22px 4px 0 0;
  }
  .plot.written > :global(.yaxis),
  .plot.written > :global(svg.pane) {
    grid-row: 1;
  }
  .plot.written > :global(.xyears) {
    grid-row: 2;
  }
  .marks {
    grid-row: 1;
    grid-column: 2;
    position: relative;
    pointer-events: none;
  }
  /* A label near the right edge stops there: `--reach` is how far one of its
     length runs past its own point. The halo keeps it readable over the bar
     beside its own, where a phone's bars are narrower than the figure. */
  .marks span {
    --reach: 2.5ch;
    position: absolute;
    left: min(var(--at), calc(100% - var(--reach)));
    transform: translate(-50%, calc(-100% - 5px));
    font-family: var(--mono);
    font-size: var(--fs-fine);
    font-weight: 600;
    line-height: 1;
    white-space: nowrap;
    color: var(--real-ink);
    text-shadow:
      0 0 2px var(--paper),
      0 0 2px var(--paper),
      0 0 3px var(--paper);
  }
  .marks .dated {
    --reach: 6ch;
  }
  .marks .under {
    transform: translate(-50%, 7px);
  }
  /* The one label longer than a phone at a raised font size: it wraps in what
     is left of the plot. */
  .marks .after {
    left: var(--at);
    white-space: normal;
    transform: translate(0, calc(-100% - 5px));
  }
  .marks .before {
    --reach: 0px;
    transform: translate(-100%, calc(-100% - 8px));
  }
  /* This page's one legend entry: the break rule `chart.css#.plot-break` draws
     where Eurostat flag their own series. */
  .chart figcaption .key.brk::before {
    content: "";
    display: inline-block;
    width: 0;
    height: 11px;
    margin-right: 5px;
    border-left: 1px dashed var(--muted);
    vertical-align: -2px;
  }

  /* The basket: the table is its own chart. Every bar is on one scale from one
     zero, and a group that got cheaper runs the other way in the fall's colour. */
  /* Fixed, or the two short columns take the room the names need on a phone;
     narrower than this it scrolls in its box, as a raised font size makes it. */
  .rises {
    table-layout: fixed;
    min-width: 18rem;
  }
  .rises .rise {
    width: 36%;
  }
  .drawn {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--ink);
  }
  .track {
    position: relative;
    flex: 1 1 3rem;
    height: 0.75rem;
  }
  .track::before {
    content: "";
    position: absolute;
    inset: -4px auto -4px var(--zero);
    border-left: 1px solid var(--muted);
  }
  .track i {
    position: absolute;
    top: 0;
    bottom: 0;
    min-width: 1px;
    background: var(--real);
  }
  .track i.fell {
    background: var(--series-2);
  }
  .rise .mono {
    flex: 0 0 auto;
    min-width: 6ch;
    text-align: right;
  }
  .rises .of {
    width: 3rem;
    text-align: right;
  }
  .rises td.of {
    white-space: nowrap;
  }
  /* Positioned for the hidden heading in it, which is otherwise placed against
     the page and widens it by the columns the box scrolls. */
  .rises .lnk {
    position: relative;
    width: 44px;
  }
  /* Its word is wider than the column, and paper has no box to clip it: set
     back by the difference, it ends at the table's edge. */
  .rises .lnk .vh {
    right: calc(100% + 1.5rem);
  }

  /* Ten people, each as tall as their pay. */
  .ten {
    --tall: 11rem;
    position: relative;
    margin: 14px 0 0;
  }
  .ten ol {
    display: grid;
    grid-template-columns: repeat(10, minmax(0, 1fr));
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .spot {
    display: flex;
    align-items: flex-end;
    justify-content: center;
    height: var(--tall);
    border-bottom: 1px solid var(--ink);
  }
  .body {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    justify-items: center;
    gap: 2px;
    width: min(66%, 2.6rem);
    color: var(--muted);
  }
  .lower .body {
    color: var(--real);
  }
  .body::before {
    content: "";
    width: 58%;
    aspect-ratio: 1;
    border-radius: 50%;
    background: currentColor;
  }
  .body::after {
    content: "";
    width: 100%;
    border-radius: 0.6rem 0.6rem 0 0;
    background: currentColor;
  }
  /* The last tenth has no top pay, so that figure is drawn without an edge. */
  .open .body {
    mask-image: linear-gradient(to top, #000 60%, transparent);
  }
  .pay {
    display: grid;
    justify-items: center;
    padding-top: 6px;
    /* Ten figures share a phone's width, so a raised font size stops where they
       would run together; the table in the note has them at any size. */
    --most: 3.4vw;
    font-size: min(var(--fs-fine), var(--most));
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    line-height: 1.25;
    color: var(--ink);
  }
  /* «2,021» is a comma wider than «2021», more so before the font arrives. */
  :global(html[data-lang="en"]) .pay {
    --most: 3.1vw;
  }
  .pay small {
    font-size: min(var(--fs-micro), 3.4vw);
    color: var(--muted);
  }
  /* The average, at its own height across the row: whoever is under the line
     earns less than it. */
  .average {
    position: absolute;
    inset: 0 0 auto;
    height: var(--tall);
    margin: 0;
    max-width: none;
    pointer-events: none;
  }
  .average .line {
    position: absolute;
    inset-inline: 0;
    padding-bottom: 4px;
    border-bottom: 1px dashed var(--ink);
    font-size: var(--fs-meta);
    line-height: 1.2;
    color: var(--ink);
  }
  .ten figcaption {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
    margin-top: 8px;
    font-size: var(--fs-meta);
    line-height: 1.3;
    text-align: center;
    color: var(--ink-2);
  }
  .ten figcaption > span {
    padding-top: 6px;
    border-top: 3px solid var(--muted);
  }
  .ten figcaption > span:first-child {
    border-color: var(--real);
    color: var(--real-ink);
    font-weight: 600;
  }

  /* 100 € of pay in one bar, and what the employer adds as a bar of its own
     beyond it, on the same scale. */
  .hundred {
    margin: 10px 0 0;
  }
  .bar {
    display: flex;
    gap: 2px;
    height: 2.75rem;
  }
  .bar i {
    flex: 0 1 0;
  }
  .hundred ul {
    display: grid;
    gap: 8px;
    margin: 14px 0 0;
    padding: 0;
    list-style: none;
  }
  .hundred li {
    display: grid;
    grid-template-columns: 0.75rem 5.5rem minmax(0, 1fr);
    column-gap: 10px;
    align-items: baseline;
    font-size: var(--fs-body);
    line-height: 1.4;
    color: var(--ink-2);
  }
  .hundred li::before {
    content: "";
    width: 0.75rem;
    height: 0.75rem;
    box-sizing: border-box;
  }
  .hundred li b {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    color: var(--ink);
  }
  .bar .net,
  li.net::before {
    background: var(--real);
  }
  .bar .contrib,
  li.contrib::before {
    background: var(--series-2);
  }
  .bar .tax,
  li.tax::before {
    background: var(--erode);
  }
  .bar .employer {
    margin-left: 10px;
    box-sizing: border-box;
  }
  .bar .employer,
  li.employer::before {
    border: 1.5px dashed var(--muted);
  }

  /* Small print: whose figure it is, or what it does not say. No bar and no
     colour, because either one reads as a warning and nothing is wrong. */
  .ours {
    margin-top: 14px;
    font-size: var(--fs-small);
    max-width: 46rem;
  }

  .cap a,
  .ours a,
  #tiles-how a,
  .tool a,
  .onward a {
    color: var(--real-ink);
    text-decoration: none;
    border-bottom: 1px solid var(--real-soft);
  }
  .cap a:hover,
  .ours a:hover,
  #tiles-how a:hover,
  .tool a:hover,
  .onward a:hover {
    border-bottom-color: var(--real);
  }
  /* The one line from the explanation to the page that computes it. */
  p.tool {
    margin-top: 14px;
    font-size: var(--fs-body);
  }
  .onward {
    margin: 34px 0 0;
    font-size: var(--fs-body);
  }
  /* A box of its own for the hit area to centre on: an inline link's area is
     measured from wherever the line breaks it. */
  .onward a {
    display: inline-block;
  }
  .onward p {
    margin: 0 0 12px;
    font-size: inherit;
  }
  .onward .sub {
    display: block;
    margin-top: 2px;
    color: var(--muted);
    font-size: var(--fs-small);
    line-height: 1.45;
  }

  /* The stat blocks. A wrapping flex row because the count per section is 1, 2
     or 4 and no fixed column count divides all of them. */
  .stats {
    display: flex;
    flex-wrap: wrap;
    /* Wide enough that two tiles' labels do not read as one paragraph now
       that nothing but the gap separates them. */
    gap: 22px;
    align-items: stretch;
    margin-top: 14px;
  }
  .stats:empty {
    display: none;
  }
  /* The six tiles: two across on a phone, three on a tablet, one row on a desk. */
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(max(9.375rem, 28%), 1fr));
    gap: 18px 22px;
    margin-top: 18px;
  }
  @media screen and (min-width: 64em) {
    .tiles {
      grid-template-columns: repeat(6, minmax(0, 1fr));
    }
    /* Six across is narrower than the figure's own step expects. */
    .tiles .stat .sv {
      font-size: min(var(--fs-figure), 2.75vw);
    }
    .rises .of {
      width: 5rem;
    }
    /* A note opens under the whole section rather than in the words' column:
       its tables need the room, and opening it moves nothing above it. */
    .desk > .method {
      grid-column: 1 / -1;
    }
    .rises .rise {
      width: 46%;
    }
    .ten {
      --tall: 15rem;
    }
    .pay {
      font-size: var(--fs-body);
    }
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
  /* The years' columns, in the hue every series on these pages is drawn in: an
     SVG rect with no fill is painted black, and black on the dark theme's paper
     is no chart at all. */
  .plot-bar {
    fill: var(--real);
  }
  .spark .plot-line {
    stroke-width: 1.5;
  }
  /* Hung from a rule rather than drawn as a box: `docs/design.md` §"A figure is
     hung from a rule, not drawn in a box". */
  .stat {
    flex: 1 1 9.375rem;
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
  /* WHO says this figure, at a weight that carries down a column of them. */
  .stat .ss .pub {
    color: var(--ink-2);
    font-weight: 600;
  }
  .stat .ss a:hover .pub {
    color: inherit;
  }

  /* The chart draws to its own 320-unit box, so unconstrained its labels come
     out larger than the text beside them. */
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
  .rises thead th {
    font-size: var(--fs-small);
    font-weight: 400;
    line-height: 1.3;
    text-transform: none;
    letter-spacing: 0;
    vertical-align: bottom;
  }
  /* A column of short figures under a long name is as wide as the figures. */
  .fig-table thead .num {
    white-space: normal;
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
  /* A group's name is a way to its items on `/ceni/`: in the row's own ink,
     underlined like every route out of this page. */
  .fig-table th a {
    color: inherit;
    border-bottom: 1px solid var(--real-soft);
  }
  .fig-table th a:hover {
    border-bottom-color: var(--real);
  }

  /* A printer drops backgrounds, and these three pictures are made of them. The
     basket's last column carries an address on paper, which at a thumb's width
     printed one letter-pair to a line and a row to a quarter of the sheet. */
  @media print {
    .rises,
    .ten,
    .hundred {
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .rises .rise {
      width: 28%;
    }
    .rises .lnk {
      width: 40%;
    }
    .rises .lnk a {
      width: auto;
    }
  }
</style>
