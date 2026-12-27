<script>
  /**
   * `/market/` — what is actually happening in Bulgarian property.
   *
   * In the order a buyer, a seller, a broker and a neighbour ask: what a home
   * costs in my city, how prices moved, what it is in years of pay, how many are
   * sold and for how much, what a loan costs, what is being built, then the EU.
   * What fewer people come for is a heading each, closed.
   *
   * **No input on it, ever.** Every derived value takes payloads rather than
   * scalars (`view/market.js`), so a reader's own salary has no signature to be
   * threaded into and this page cannot drift into a calculator.
   *
   * THE PAGE TAKES NO VIEW ON THE MARKET, and that is a design constraint
   * rather than a tone: it gives the figures and stops. `verify_copy.mjs` holds
   * it to that with a vocabulary rule, because "describe, do not advise" is easy
   * to agree with and easy to lose one adjective at a time.
   *
   * WHERE A NUMBER COMES FROM IS PART OF THE NUMBER. Under every figure one
   * line: the publisher, the period and a link, and «наша сметка» where the
   * figure is ours. Everything longer, the working and the queries that
   * reproduce it, is in the one disclosure its section has.
   */
  import { onMount } from "svelte";
  import { lang, langHref } from "./lib/stores.js";
  import { cityTable } from "./lib/view/city.js";
  import { priceMap } from "./lib/view/map.js";
  import BulgariaMap from "./lib/BulgariaMap.svelte";
  import CityMove from "./lib/CityMove.svelte";
  import WhenNext from "./lib/WhenNext.svelte";
  import NextQuestions from "./lib/NextQuestions.svelte";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataLate from "./components/DataLate.svelte";
  import { COPY, t } from "./lib/content.js";
  import { scrollCue } from "./lib/scrollCue.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { dataAge, dataNotice } from "./lib/view/freshness.js";
  import { bankOf } from "./lib/view/lending.js";
  import {
    marketVolume,
    marketAverageDeal,
    marketPriceRate,
    marketStructure,
    marketCities,
    marketNsiNationalRate,
    marketVolumeSeries,
    marketPriceIndexSeries,
    marketAverageDealSeries,
    marketOverburdenSeries,
    marketGeneralPrices,
    marketPriceIndexRealSeries,
    marketDealInYearsOfPay,
    marketRent,
    homesAgainstRents,
    marketRentSeries,
    marketBorrowedShare,
    statusLettersUsed,
    marketCityAffordability,
    marketFirstScreen,
    marketEuComparison,
    marketPriceToIncome,
    marketSupply,
    marketConditionsTable,
    marketRegionPopulation,
    marketRegionPopulationLines,
    rankedWithAverages,
    newestHousing,
    isCarried,
    closingMonth,
    EU_HORIZONS,
    NSI_REGISTER_YEAR,
  } from "./lib/view/market.js";
  import {
    bgWith,
    bgIn,
    dateShort,
    ecbPage,
    euro,
    httpUrl,
    integer,
    number,
    ordinalDay,
    percentShare,
    percentSigned,
    periodLong,
    periodMonths,
  } from "./lib/format.js";
  import { direction, listed } from "./lib/words.js";
  import {
    plotY,
    plotX,
    columnX,
    columnW,
    hitX,
    hitW,
    tickAt,
    niceTicks,
    yearTicks,
    pathParts,
    spreadLabels,
  } from "./lib/plot.js";
  import { readout } from "./lib/readout.js";
  import { nextSort, sortedBy } from "./lib/sort.js";
  import { eurostatFile, inUnit, periodTable } from "./lib/reuse.js";
  import TakeAway from "./lib/TakeAway.svelte";

  const { payloads = null, servedLang = null } = $props();

  if (servedLang) lang.set(servedLang);

  /**
   * The payloads, and the route they are fetched for.
   *
   * `"market"` rather than the whole manifest: the calculator's payroll table
   * and percentile ladder render nothing here, and `payloadsFor` is what stops
   * a reader of this page paying for them (`payloads.js`).
   */
  let data = $state(payloads ?? {});
  /**
   * Which of this page's payloads are overdue, and which never arrived at all.
   *
   * **`ready: true` because this line only runs once the fetch resolved.** The
   * gate exists for the surfaces that render while the fetch is outstanding,
   * where every payload reads as absent; here the assignment IS the moment it
   * resolved (view/freshness.js#dataNotice).
   *
   * **Set in `onMount` and never seeded from the prop, for the reason
   * `calculator.svelte.js`'s constructor gives.** The verdict is a function of
   * the clock, and the build's clock is not the reader's: computed at prerender
   * it would be frozen into the served HTML, so a page built the day a payload
   * was fresh goes on calling it fresh for as long as it is served — which is
   * the exact failure this line exists to report.
   */
  let notice = $state(null);
  // `market-main.js` fetches before it mounts and hands the payloads in, so
  // the page's first frame carries its figures; fetching here too would ask
  // for every file twice.
  onMount(async () => {
    if (!payloads) data = await loadAll("market");
    notice = dataNotice({ age: dataAge(data, payloadsFor("market")), ready: true });
  });

  const fmt = (x, d = 1) => number(x, d, $lang);
  const fmt0 = (x) => integer(x, $lang);
  const money = (x, d = 0) => euro(x, $lang, d);

  /** A period's months in Bulgarian, with its «г.» held to its year in a narrow tile. */
  const monthsOf = (p) => periodMonths(p, "bg");
  /**
   * A period as a `{bg, en}` pair, never picked by `$lang`.
   *
   * Both languages ship in the DOM at once and the prerender strips the half
   * the entry does not declare, so a caption assembled from the store reaches a
   * crawler in one language only — the same reason every paragraph below is a
   * pair rather than a `t(...)` call.
   */
  const when = (p) => ({ bg: monthsOf(p), en: periodMonths(p, "en") });

  /**
   * The same period for a slot that is NOT a bilingual pair — a chart's
   * accessible name, a readout, which are one language each.
   */
  const at = (p) => periodLong(p, $lang);

  /** A signed percentage, from the one implementation the whole site shares. */
  const pct = (x) => percentSigned(x, 1, $lang);
  /** A share, which takes no plus and still needs a real minus. */
  const share = (x) => percentShare(x, 1, $lang);

  /**
   * Eurostat's sales and prices, on to the quarter НСИ have announced since.
   * Everything drawn or said reads this; the files a reader takes read
   * `data.houseMarket`, because НСИ's terms keep what is worked out from their
   * figures off anything handed on (`view/market.js#newestHousing`).
   */
  const housing = $derived(newestHousing(data.houseMarket, data.nsiHousing));
  const volume = $derived(marketVolume(housing));
  const deal = $derived(marketAverageDeal(housing));
  const priceRate = $derived(marketPriceRate(data.houseMarket));
  const structure = $derived(marketStructure(data.houseMarketStructure));
  /** The sentence and the four tiles at the top, each read in `view/market.js`. */
  const first = $derived(marketFirstScreen(data));
  const abs1 = (x) => fmt(Math.abs(x));

  /**
   * Bulgaria against every EU member, both sides and all three spans, read
   * once. The two switches pick which of the six published rankings the table
   * shows: a view over figures already on the page, never a figure of the
   * reader's, so the rule that this page has no input holds.
   */
  const eu = $derived(marketEuComparison(data.houseMarket));
  let euSide = $state("nominal");
  let euSpan = $state("year");
  const euShown = $derived(eu[euSide]);
  const euRank = $derived(euShown.rankings[euSpan]);
  const euTable = $derived(rankedWithAverages(euRank));
  const EU_SPAN_COPY = { year: COPY.mktEuYear, five: COPY.mktEuFive, base: COPY.mktEuBase };
  /** A span's label, with the base year from the payload rather than a literal. */
  const spanLabel = (key, lang) => t(EU_SPAN_COPY[key], lang, { year: euShown.baseYear });

  /** Eurostat's geo codes as the page names them; an unknown code reads as itself. */
  const GEO = {
    AT: COPY.geoAT,
    BE: COPY.geoBE,
    BG: COPY.geoBG,
    CY: COPY.geoCY,
    CZ: COPY.geoCZ,
    DE: COPY.geoDE,
    DK: COPY.geoDK,
    EE: COPY.geoEE,
    EL: COPY.geoEL,
    ES: COPY.geoES,
    FI: COPY.geoFI,
    FR: COPY.geoFR,
    HR: COPY.geoHR,
    HU: COPY.geoHU,
    IE: COPY.geoIE,
    IT: COPY.geoIT,
    LT: COPY.geoLT,
    LU: COPY.geoLU,
    LV: COPY.geoLV,
    MT: COPY.geoMT,
    NL: COPY.geoNL,
    PL: COPY.geoPL,
    PT: COPY.geoPT,
    RO: COPY.geoRO,
    SE: COPY.geoSE,
    SI: COPY.geoSI,
    SK: COPY.geoSK,
    EU27_2020: COPY.geoEU,
    EA21: COPY.geoEA,
  };
  const geo = (code) => GEO[code] ?? { bg: code, en: code };
  const geoNames = (codes, lang) =>
    listed(
      codes.map((code) => geo(code)[lang]),
      lang
    );
  const cities = $derived(marketCities(data.nsiHousing, data.houseMarket));
  /**
   * The cross-city years-of-pay table, joined in the reader's own tab.
   *
   * Three payloads meet here and the joining is `view/market.js`'s: имот.bg's
   * median, НСИ's published quarter and the payroll table the gross is
   * converted with. НСИ's licence forbids distributing a figure computed over
   * their cells, so the division may not exist in any file we publish
   * (docs/legal.md §НСИ) — it exists here, on screen, and nowhere else.
   */
  const afford = $derived(marketCityAffordability(data.cityPrice, data.regionSalary, data.payroll));
  /** Every city, a row each: the figures each city's own page leads with. */
  const m2 = $derived(cityTable(data));
  const prices = $derived(priceMap(data));
  /**
   * The order a reader asked for, dearest first until they ask. That is the
   * order the HTML is served in, so a crawler and a reader without script read
   * the rank every city page names.
   */
  let m2Sort = $state({ key: "price", dir: "desc" });
  const m2Rows = $derived(
    sortedBy(
      m2.rows,
      {
        name: (row) => ($lang === "bg" ? row.bgName : row.enName),
        price: (row) => row.eurPerM2,
        change: (row) => row.lastChange?.pct,
        years: (row) => row.years,
      }[m2Sort.key],
      m2Sort.dir,
      $lang
    )
  );
  /** House prices against income per head, Bulgaria and the EU, each against its own past. */
  const pti = $derived(marketPriceToIncome(data.houseMarketStructure));
  /**
   * The dwellings given a permit and what building one costs against what a
   * new one sells for. The one figure of ours in it is the new-dwelling line
   * put on the cost index's base year (`view/market.js#marketSupply`).
   */
  const supply = $derived(marketSupply(housing, data.nsiHousing));
  const dealYears = $derived(marketDealInYearsOfPay(housing, data.sectorSalary));
  /**
   * Crowding and young adults at home, a row per member with the two averages
   * among them, most crowded first until a reader asks. By name the averages
   * go last: they are not countries.
   */
  const living = $derived(marketConditionsTable(data.houseMarketStructure));
  let livingSort = $state({ key: "overcrowding", dir: "desc" });
  const livingRows = $derived(
    sortedBy(
      living.rows,
      {
        name: (row) => (row.average ? null : geo(row.geo)[$lang]),
        overcrowding: (row) => row.overcrowding,
        withParents: (row) => row.withParents,
      }[livingSort.key],
      livingSort.dir,
      $lang
    )
  );
  /**
   * Each област's people and the country's, served most-grown first, and the
   * place the chart draws: the country until a reader presses a name. The
   * country's row sorts among the области by its figures and last by name.
   */
  const people = $derived(
    marketRegionPopulation(data.houseMarketStructure, data.regionSalary, data.cityPrice)
  );
  let peoplePick = $state("BG");
  const peopleLines = $derived(marketRegionPopulationLines(data.houseMarketStructure, peoplePick));
  let peopleSort = $state({ key: "change", dir: "desc" });
  const peopleRows = $derived(
    sortedBy(
      [
        ...people.rows,
        {
          code: "BG",
          bgName: COPY.geoBG.bg,
          enName: COPY.geoBG.en,
          national: true,
          ...people.national,
        },
      ],
      {
        name: (row) => (row.national ? null : $lang === "bg" ? row.bgName : row.enName),
        population: (row) => row.population,
        change: (row) => row.changePct,
        workingAge: (row) => row.workingAgePct,
      }[peopleSort.key],
      peopleSort.dir,
      $lang
    )
  );
  const pickedName = $derived.by(() => {
    const row = peopleRows.find((r) => r.code === peoplePick);
    return { bg: row?.bgName ?? peoplePick, en: row?.enName ?? peoplePick };
  });
  const peopleHead = $derived({
    bg: t(COPY.mktPeopleHead, "bg", { in: bgIn(pickedName.bg), place: pickedName.bg }),
    en: t(COPY.mktPeopleHead, "en", { place: pickedName.en }),
  });
  /**
   * A head count on the chart: millions for the country, thousands for an
   * област, so an axis never reads «1,3 млн.» for a tick at 1 250 000.
   */
  const heads = (v, millions) =>
    millions
      ? t(COPY.mktMillions, $lang, { n: number(v / 1e6, Number.isInteger(v / 1e6) ? 0 : 1, $lang) })
      : t(COPY.mktThousands, $lang, { n: integer(Math.round(v / 1e3), $lang) });
  const onJanFirst = (year) => filled(COPY.mktOnJanFirst, () => ({ year }));
  const sinceCol = (from) => filled(COPY.mktColSince, () => ({ from }));
  /** A year as a column head, from the one key the track's key already fills. */
  const yearCol = (year) => filled(COPY.mktAffordKeyYear, () => ({ year }));
  const namesJoined = (rows, lang) =>
    listed(
      rows.map((row) => (lang === "bg" ? row.bgName : row.enName)),
      lang
    );
  const nsiNational = $derived(marketNsiNationalRate(data.nsiHousing));
  const nsiSales = $derived(data.nsiHousing?.national_deals_yoy ?? null);
  const volumeSeries = $derived(marketVolumeSeries(housing));
  /**
   * Which quarter of the year the newest count belongs to.
   *
   * The sawtooth on the count chart is the loudest thing on this page and it is
   * the calendar: winter and summer are not traded alike, so a reader who takes
   * the shape for the market has learned the opposite of what the picture
   * shows. Marking the quarters that share the newest one's place in the year
   * makes the repetition visible AND marks the columns the year-on-year figure
   * beside it actually compares.
   *
   * Read off the data rather than written down as Q1. Which quarter is newest
   * moves four times a year, and a marked quarter that is not the one the
   * figures are about would be a second thing to decode rather than a key.
   */
  const sameQuarter = $derived(String(volumeSeries.to ?? "").slice(-2));
  const isSameQuarter = (period) => Boolean(sameQuarter) && String(period).endsWith(sameQuarter);

  /**
   * The plot box this page draws in. The mapping into it is `$lib/plot.js`,
   * which carries the constraints that hold whatever the box: why a scale is
   * never cropped, and why no axis text may be drawn inside the SVG.
   *
   * The numbers are here because they are this page's editorial decision and
   * nothing else's. 600 by 264 is a shape rather than a size — the SVG is
   * `width: 100%` and scales — so what these fix is the aspect a reader sees
   * every plot in, and a page that drew each chart to its own would be saying
   * something about them by their proportions. It is as wide as the shape can
   * go while a 360px phone, inside the page gutter, still gives the plot beside
   * the widest axis («150 000 €») the 110px `verify_render_market.mjs` asks of
   * every chart.
   */
  /**
   * `CH_TALL` is for the index chart, the one a reader follows for twenty years
   * on two lines, and for a chart in a desk's 20rem column of words, which in the
   * common shape is a finger high. `CH_LOW` is for one line that barely moves.
   */
  const CH_W = 600,
    CH_H = 264,
    CH_TALL = 420,
    CH_LOW = 220;
  /**
   * This page's box, bound to the geometry in `$lib/plot.js`.
   *
   * Each of these is a binding and not a calculation — the arithmetic is one
   * layer down, where `verify_plot.mjs` can reach it, and what is left here is
   * the one fact the module deliberately does not hold: how big this page draws
   * its plots. A caller writing `plotX(i, n, 600)` at a mark site would be
   * spelling the box out a seventh time.
   *
   * `yOf` keeps its height parameter, because one plot on the page is drawn
   * taller and every mark inside it has to be placed in ITS box.
   */
  const yOf = (value, s, h = CH_H) => plotY(value, s, h);
  const lineX = (i, n) => plotX(i, n, CH_W);
  const colX = (i, n) => columnX(i, n, CH_W);
  const colW = (n) => columnW(n, CH_W);
  const xTicks = (series, most) => yearTicks(series, CH_W, most);

  const paths = (s, h = CH_H, grid = undefined) => pathParts(s, CH_W, h, grid);

  /**
   * Every series the page draws, and the ones it draws a table of.
   *
   * **A page that renders only the newest reading of each throws the history
   * away**, and every one of these payloads carries decades of it. A single
   * reading of a figure that has swung by fifteen points twice tells a reader
   * almost nothing about it, and the swing is what they came to see.
   *
   * The four series are on four different windows and no two start in the same
   * year. Nothing here states a span in words: each carries its own `from` and
   * `to`, the source lines print them, and a count written into a comment is
   * one the next backfilled quarter makes wrong with nothing to catch it.
   */
  const indexSeries = $derived(marketPriceIndexSeries(housing));
  const indexRealSeries = $derived(marketPriceIndexRealSeries(data.houseMarket));
  /** What everything people buy costs together, on the same base year. */
  const general = $derived(marketGeneralPrices(data.hicpHeadline, indexSeries.baseYear));
  /** A level of an index whose base year is 100, as what 100 € of then is now. */
  const per100 = (level) => money(level);
  const flagKey = $derived(statusLettersUsed([indexSeries.flags, indexRealSeries.flags]));
  const dealNewSeries = $derived(marketAverageDealSeries(housing, "new"));
  const dealExistingSeries = $derived(marketAverageDealSeries(housing, "existing"));
  const overburdenSeries = $derived(marketOverburdenSeries(data.houseMarketStructure));

  /**
   * Both average-deal lines on ONE scale, so the gap between them is the gap.
   *
   * Drawn against their own maxima the two lines would sit on top of each other
   * and a new build would look the same price as an existing dwelling — which
   * is the single thing this pair exists to show is not so.
   */
  const dealScale = $derived({
    min: 0,
    max: Math.max(dealNewSeries.max, dealExistingSeries.max),
  });

  /** The day a page was read, as the period a source line prints. */
  const onDay = (day) => ({ bg: dateShort(day, "bg"), en: dateShort(day, "en") });
  /** The address that opens a figure itself, or its publisher's table where none does. */
  const exact = (figure) => figure.apiUrl ?? figure.sourceUrl;
  /** That a tile's figure is ours, where `view/market.js` says it is. */
  const OURS = { all: COPY.mktOurs };
  /** A period, and that its publisher may still correct it. */
  const whenMaybe = (p, preliminary) =>
    preliminary
      ? { bg: when(p).bg + COPY.srcPrelim.bg, en: when(p).en + COPY.srcPrelim.en }
      : when(p);
  /** That a table's newest quarter may still change, or nothing once it may not. */
  const lateQuarter = (p, preliminary) =>
    preliminary ? filled(COPY.mktLateQuarter, (lang) => ({ period: periodMonths(p, lang) })) : null;
  /** A series' own window, as the `{bg, en}` period a source line prints. */
  const spanned = (series) => ({
    bg: `${periodLong(series.from, "bg")} – ${periodLong(series.to, "bg")}`,
    en: `${periodLong(series.from, "en")} – ${periodLong(series.to, "en")}`,
  });

  /**
   * Whose a series is, for the line under it: its publisher as far as their own
   * last reading, then НСИ for a quarter worked out from the change they print.
   */
  const whose = (series, href) => [
    {
      who: COPY.srcEurostat,
      when: spanned(series.carried ? { ...series, to: series.carried.after } : series),
      href,
    },
    ...(series.carried ? [announced(series.carried)] : []),
  ];
  /** НСИ's announcement behind a carried quarter, as one item of a source line. */
  const announced = (carried, what = null) => ({
    who: COPY.srcNsi,
    when: whenMaybe(carried.to, true),
    href: carried.url,
    what,
  });
  /** What a carried quarter is, for the disclosure of the section that draws it. */
  const carriedNote = (carried, words = COPY.mktCarriedNote) =>
    filled(words, (lang) => ({
      p: periodMonths(carried.to, lang),
      y: periodMonths(carried.from, lang),
    }));
  /** A figure of ours carried past its publisher is about, never exactly, that. */
  const about = (carried) => (carried ? { bg: "около ", en: "about " } : { bg: "", en: "" });

  /** A string's two halves with their slots filled, each language's own way. */
  const filled = (key, slots) => ({
    bg: t(key, "bg", slots("bg")),
    en: t(key, "en", slots("en")),
  });
  /** Notes as one paragraph, the ones with nothing to say left out. */
  const joined = (...notes) => {
    const said = notes.filter(Boolean);
    return { bg: said.map((n) => n.bg).join(" "), en: said.map((n) => n.en).join(" ") };
  };
  /** A disclosure label with its own row count in it, never a written figure. */
  const countLabel = (key, n) => filled(key, () => ({ n: fmt0(n) }));

  /** The rent line the calculator already publishes, read here rather than refetched. */
  const rent = $derived(marketRent(data.hicpCategories));
  const rentLines = $derived(marketRentSeries(data.hicpCategories, indexSeries));
  /**
   * How much of what households paid for homes was borrowed, counted two ways.
   *
   * Three payloads meet in this one call and the joining is `view/market.js`'s,
   * not a `$derived`'s: two are in millions of euro and the third in euro, and
   * each of those is a wrong number rather than a wrong picture.
   */
  const borrowed = $derived(marketBorrowedShare(housing, data.credit, data.mortgage));
  /** Twelve months, by the one they end with, as the period a source line prints. */
  const yearTo = (month) => filled(COPY.mktYearTo, (lang) => ({ m: periodLong(month, lang) }));
  /** How far into its year the newest permits have got, by the quarters out. */
  const SOFAR = { 1: COPY.mktSofar1, 2: COPY.mktSofar2, 3: COPY.mktSofar3 };
  /** A row's bar in a ranking table, drawn 1:1 in its own small box. */
  const BAR_W = 48;

  /**
   * The affordability rows in the shape `numbersTable` takes: a city per row and
   * a year per column, because 25 cities across the top is 26 columns, which a
   * scroll box holds and a printed sheet loses.
   */
  const affordRows = (years, rows) =>
    rows.map((row) => ({
      period: row.code,
      label: { bg: row.bgName, en: row.enName },
      values: years.map((year) => row.points.find((p) => p.year === year)?.value ?? null),
    }));

  /**
   * The rows of a numbers table. **Matched on the PERIOD, never on position**:
   * two series drawn together need not be of one length, and read by index the
   * shorter one's first reading is filed against the longer one's first year.
   * Newest first: the box shows ten rows, and a table opened for what came out
   * this month is not to start in 2005.
   */
  const rowsOf = (series, extra = []) => {
    const byPeriod = extra.map((e) => new Map(e.points.map((p) => [p.period, p.value])));
    return [...series.points].reverse().map((p) => ({
      period: p.period,
      values: [p.value, ...byPeriod.map((m) => m.get(p.period) ?? null)],
      carried: [series, ...extra].map((one) => isCarried(one, p.period)),
      flag: series.flags?.[p.period] ?? null,
    }));
  };

  /**
   * What the readout says over a chart (`readout.js`): the period the way this
   * page writes it, then each line's figure at that period, named by the key
   * under the chart when there is more than one. Matched on the period, for the
   * reason `rowsOf` gives.
   */
  const readAt =
    (series, extra, fmtv, keys = null) =>
    (i) => {
      const p = series.points[i];
      if (!p) return "";
      const values = [
        p.value,
        ...extra.map((e) => e.points.find((q) => q.period === p.period)?.value),
      ];
      const figures = values.map((v, j) => {
        const figure = Number.isFinite(v) ? fmtv(v) : "—";
        return keys ? `${t(keys[j], $lang)} ${figure}` : figure;
      });
      return [at(p.period), ...figures].join(" · ");
    };
  /** The action's parameters for one chart; `kind` is how its marks are placed. */
  const reads = (series, text, kind = "line") => ({
    n: series.points.length,
    text,
    kind,
    hint: t(COPY.readoutHint, $lang),
  });

  /**
   * The sections, as the row of links under the sentence, in the page's order.
   * One or two words each: the row is what a reader steers by on a phone.
   */
  const SECTIONS = [
    { href: "#m2", label: { bg: "Градове", en: "Cities" } },
    { href: "#prices", label: { bg: "Цени", en: "Prices" } },
    { href: "#afford", label: { bg: "Години заплата", en: "Years of pay" } },
    { href: "#volume", label: { bg: "Продажби", en: "Sales" } },
    { href: "#credit", label: { bg: "Лихва", en: "Loan rate" } },
    { href: "#rent", label: { bg: "Наеми", en: "Rents" } },
    { href: "#supply", label: { bg: "Строеж", en: "Building" } },
    { href: "#eu", label: { bg: "ЕС", en: "EU" } },
    { href: "#living", opens: "living", label: { bg: "Как живеем", en: "How we live" } },
    { href: "#people", opens: "people", label: { bg: "Население", en: "Population" } },
  ];

  /**
   * The rows a phone shows before it is asked for the rest: the first few, the
   * last, and the ones a reader here looks for. The others are in the page and
   * only folded, so a crawler, a printer and a desk have every one of them.
   */
  const nearRows = (rows, keep, head = 3, tail = 1) =>
    new Set(rows.filter((row, i) => i < head || i >= rows.length - tail || keep(row)));
  /** Bulgaria, its neighbour and the EU average, in the tables of member states. */
  const isOurs = (row) => row.geo === "BG" || row.geo === eu.neighbour || row.geo === "EU27_2020";
  /** The place name over the population chart. */
  let panel = $state();
  /**
   * Draws a place, and brings the chart back where the press left it above the
   * window: it is drawn over the table, so on a phone it is.
   */
  const draw = (code) => {
    peoplePick = code;
    if (panel && panel.getBoundingClientRect().top < 0) panel.scrollIntoView();
  };
  /** Which of those tables a phone has been asked to show whole. */
  const whole = $state({});
  // A link to one city's row lands on it, folded or not.
  onMount(() => {
    if (location.hash.startsWith("#m2-")) whole.m2 = true;
  });

  /** Of a hundred people, how many: a share nobody has to translate. */
  const of100 = (x) => fmt0(x);

  /** One town's price as the map says it, with its year where a trend may be said. */
  const priceSaid = (row) =>
    t(row.change ? COPY.mapPriceMoved : COPY.mapPriceSaid, $lang, {
      e: money(row.value),
      p: row.change ? pct(row.change.pct) : "",
      y: row.change ? row.change.since : "",
    });

  /** A dataset's code, read off its query: `…/data/prc_hpi_q?…` is prc_hpi_q. */
  const datasetOf = (url) => /\/data\/([^?/]+)/.exec(url ?? "")?.[1] ?? null;
  /**
   * The datasets behind some series, each once: its own query's, then, for a
   * series of ours, those of the queries it was worked out from.
   */
  const datasetsOf = (series) => {
    const urls = series.flatMap((s) => {
      const { apiUrl, derivedFrom } = s ?? {};
      return [apiUrl, ...(derivedFrom ?? [])];
    });
    return [...new Set(urls.map(datasetOf).filter(Boolean))].join(" ");
  };
  /** A figure of ours, at the precision the page prints it at. */
  const round1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : null);
  /** A per-period file's cells: the period as the payload keys it, then each
      series, and time running down as a spreadsheet plots it. */
  const periodRows = (series, extra = []) =>
    rowsOf(series, extra)
      .reverse()
      .map((r) => [r.period, ...r.values]);

  /**
   * A figure as a file and a citation. Every figure offered is Eurostat's,
   * the one publisher on this page whose terms let a file carry a column of
   * ours (`lib/reuse.js#eurostatFile`).
   */
  const take = (spec) => {
    const file = eurostatFile(spec, "/market/");
    return file && { ...file, period: spec.period };
  };
  const PERIOD = { bg: "период", en: "period" };
  const GEO_CODE = { bg: "код", en: "code" };
  const readMarket = $derived(data.houseMarket?.as_of ?? null);
  const readStructure = $derived(data.houseMarketStructure?.as_of ?? null);
  const geoRows = (rows, values) => (lang) =>
    rows.map((row) => [row.geo, geo(row.geo)[lang], ...values(row)]);

  /** A column of levels says in its head which year they are a hundred in. */
  const ofBase = (key) => filled(key, () => ({ year: indexSeries.baseYear }));
  /** The files' own series, Eurostat's and nothing carried past them (`housing`). */
  const filed = $derived({
    index: marketPriceIndexSeries(data.houseMarket),
    dealNew: marketAverageDealSeries(data.houseMarket, "new"),
    dealExisting: marketAverageDealSeries(data.houseMarket, "existing"),
    volume: marketVolumeSeries(data.houseMarket),
    supply: marketSupply(data.houseMarket),
  });
  const takePrices = $derived(
    take({
      file: "vyarno-house-prices",
      anchor: "prices",
      what: COPY.mktTblIndexNumbers,
      period: spanned(filed.index),
      read: readMarket,
      source: filed.index.sourceUrl,
      datasets: datasetsOf([filed.index, indexRealSeries]),
      ...periodTable(PERIOD, [
        [ofBase(COPY.mktColIndex), filed.index],
        [ofBase(COPY.mktColIndexReal), indexRealSeries],
      ]),
    })
  );
  /** What the ranking's change is over. A change over a year carries the name of
      its last quarter alone, so the file's name has to say it as well. */
  const euOver = $derived(
    euSpan === "year"
      ? { bg: " за една година", en: " over one year" }
      : {
          bg: ` от ${periodLong(euRank.from, "bg")}`,
          en: ` since ${periodLong(euRank.from, "en")}`,
        }
  );
  const euChange = $derived({
    bg: `${COPY.mktColChange.bg}${euOver.bg}, %`,
    en: `${COPY.mktColChange.en}${euOver.en}, %`,
  });
  const takeEu = $derived(
    take({
      file: `vyarno-eu-house-prices-${euSide}-${euSpan}`,
      anchor: "eu",
      what: {
        bg: `${COPY.mktTblEu.bg}${euSpan === "year" ? euOver.bg : ""}, ${t(euSide === "real" ? COPY.mktKeyReal : COPY.mktKeyNominal, "bg")}`,
        en: `${COPY.mktTblEu.en}${euSpan === "year" ? euOver.en : ""}, ${t(euSide === "real" ? COPY.mktKeyReal : COPY.mktKeyNominal, "en")}`,
      },
      period:
        euSpan === "year"
          ? when(euRank.to)
          : {
              bg: `${periodLong(euRank.from, "bg")} – ${periodLong(euRank.to, "bg")}`,
              en: `${periodLong(euRank.from, "en")} – ${periodLong(euRank.to, "en")}`,
            },
      read: readMarket,
      source: euRank.sourceUrl,
      datasets: datasetsOf([euRank]),
      columns: [GEO_CODE, COPY.mktColCountry, euChange, COPY.mktColRank, COPY.mktColFlag],
      rows: geoRows(euTable.rows, (row) => [round1(row.value), row.rank, row.flag]),
      ours: euRank.method ? [euChange, COPY.mktColRank] : [COPY.mktColRank],
    })
  );
  const takeDeal = $derived(
    take({
      file: "vyarno-average-deal",
      anchor: "deal",
      what: COPY.mktTblDealNumbers,
      period: spanned(filed.dealNew),
      read: readMarket,
      source: filed.dealNew.sourceUrl,
      datasets: datasetsOf([filed.dealNew, filed.dealExisting]),
      columns: [PERIOD, inUnit(COPY.mktColAvgNew, "€"), inUnit(COPY.mktColAvgExisting, "€")],
      rows: () =>
        periodRows(filed.dealNew, [filed.dealExisting]).map(([p, ...v]) => [
          p,
          ...v.map((x) => (Number.isFinite(x) ? Math.round(x) : null)),
        ]),
      ours: [inUnit(COPY.mktColAvgNew, "€"), inUnit(COPY.mktColAvgExisting, "€")],
    })
  );
  const takeVolume = $derived(
    take({
      file: "vyarno-dwellings-sold",
      anchor: "volume",
      what: COPY.mktTblVolumeNumbers,
      period: spanned(filed.volume),
      read: readMarket,
      source: filed.volume.sourceUrl,
      datasets: datasetsOf([filed.volume]),
      columns: [PERIOD, COPY.mktColSold],
      rows: () => periodRows(filed.volume),
    })
  );
  const takePti = $derived(
    take({
      file: "vyarno-price-to-income",
      anchor: "pti",
      what: COPY.mktTblPtiNumbers,
      period: spanned(pti.lines.at(-1)),
      read: readStructure,
      source: pti.sourceUrl,
      datasets: datasetsOf([pti]),
      ...periodTable(
        PERIOD,
        [pti.lines.at(-1), pti.lines[0]].map((line) => [
          filled(COPY.mktCsvOwnAverage, (lang) => ({ who: geo(line.geo)[lang] })),
          line,
        ])
      ),
    })
  );
  const takePermits = $derived(
    take({
      file: "vyarno-building-permits",
      anchor: "supply",
      what: COPY.mktTblPermitsNumbers,
      period: spanned(filed.supply.permits.annual),
      read: readMarket,
      source: filed.supply.permits.annual.sourceUrl,
      datasets: datasetsOf([filed.supply.permits.annual]),
      columns: [PERIOD, COPY.mktColPermits],
      rows: () => periodRows(filed.supply.permits.annual),
    })
  );
  const takeCost = $derived.by(() => {
    const lines = filed.supply.costAgainstPrice.lines;
    const cost = lines.find((l) => l.key === "cost");
    const price = lines.find((l) => l.key === "newBuildPrice");
    const of = (key) => filled(key, () => ({ year: filed.supply.costAgainstPrice.baseYear }));
    const points = price.points.map((p) => ({ ...p, value: round1(p.value) }));
    return take({
      file: "vyarno-building-cost",
      anchor: "cost",
      what: COPY.mktTblCostNumbers,
      period: spanned(cost),
      read: readMarket,
      source: cost.sourceUrl,
      datasets: datasetsOf(lines),
      ...periodTable(PERIOD, [
        [of(COPY.mktCsvCost), cost],
        [of(COPY.mktCsvNewPrice), { ...price, points }],
      ]),
      ours: [of(COPY.mktCsvNewPrice)],
    });
  });
  const takeLiving = $derived(
    take({
      file: "vyarno-overcrowding-and-living-with-parents",
      anchor: "living",
      what: COPY.mktTblLiving,
      period: when(living.overcrowding.year),
      read: readStructure,
      source: living.overcrowding.sourceUrl,
      datasets: datasetsOf([living.overcrowding, living.withParents]),
      columns: [
        GEO_CODE,
        COPY.mktColCountry,
        inUnit(COPY.mktColCrowded, "%"),
        inUnit(COPY.mktColWithParents, "%"),
        COPY.mktColFlag,
      ],
      rows: geoRows(living.rows, (row) => [row.overcrowding, row.withParents, row.flag]),
    })
  );
  const takeTenure = $derived(
    take({
      file: "vyarno-tenure",
      anchor: "tenure",
      what: COPY.mktTblTenure,
      period: when(structure.owner.refPeriod),
      read: readStructure,
      source: structure.owner.sourceUrl,
      datasets: datasetsOf([structure.owner]),
      columns: [COPY.mktColHowLive, inUnit(COPY.mktColShareOfPeople, "%")],
      rows: (lang) =>
        [
          [COPY.mktRowOwn, structure.owner],
          [COPY.mktRowOwnLoan, structure.ownerWithMortgage],
          [COPY.mktRowOwnNoLoan, structure.ownerNoMortgage],
          [COPY.mktRowRent, structure.renter],
          [COPY.mktRowRentMarket, structure.renterAtMarketPrice],
          [COPY.mktRowRentReduced, structure.renterReducedOrFree],
        ].map(([label, figure]) => [label[lang], figure.value]),
    })
  );
  const takeOverburden = $derived(
    take({
      file: "vyarno-housing-cost-overburden",
      anchor: "ratio",
      what: COPY.mktTblOverburdenNumbers,
      period: spanned(overburdenSeries),
      read: readStructure,
      source: overburdenSeries.sourceUrl,
      datasets: datasetsOf([overburdenSeries]),
      columns: [PERIOD, inUnit(COPY.mktColShareOfPeople, "%")],
      rows: () => periodRows(overburdenSeries),
    })
  );
  const takePeople = $derived(
    take({
      file: "vyarno-population-by-oblast",
      anchor: "people",
      what: filled(COPY.mktTblPeople, () => ({ from: people.from })),
      period: when(people.year),
      read: readStructure,
      source: people.sourceUrl,
      datasets: datasetsOf([people]),
      columns: [
        { bg: "NUTS 3", en: "NUTS 3" },
        COPY.salColRegion,
        filled(COPY.mktCsvPeople, (lang) => ({ day: onJanFirst(people.year)[lang] })),
        inUnit(sinceCol(people.from), "%"),
        inUnit(COPY.mktColWorkingAge, "%"),
      ],
      rows: (lang) =>
        [
          ...people.rows,
          { nuts3: "BG", bgName: COPY.geoBG.bg, enName: COPY.geoBG.en, ...people.national },
        ].map((row) => [
          row.nuts3,
          lang === "bg" ? row.bgName : row.enName,
          row.population,
          round1(row.changePct),
          round1(row.workingAgePct),
        ]),
      ours: [inUnit(sinceCol(people.from), "%"), inUnit(COPY.mktColWorkingAge, "%")],
    })
  );

  /** Eurostat's own key, for the letters this page's series actually carry. */
  const FLAG_COPY = {
    b: COPY.mktFlagB,
    e: COPY.mktFlagE,
    p: COPY.mktFlagP,
    d: COPY.mktFlagD,
  };
  /** Which rows a publisher marked, and what each mark means, in words. */
  const flagNotes = (rows, year, lang) =>
    statusLettersUsed([Object.fromEntries(rows.map((r) => [r.geo, r.flag ?? ""]))])
      .map((letter) => {
        const marked = rows.filter((r) => r.flag?.includes(letter)).map((r) => r.geo);
        // The table is one year, so «from here on» has no here to point at.
        const note = letter === "b" ? t(COPY.mktBreakAt, lang, { year }) : FLAG_COPY[letter][lang];
        return ` ${geoNames(marked, lang)}: ${note.replace(/^\w: /, "")}.`;
      })
      .join("");
</script>

<svelte:head>
  <title>{t(COPY.marketTitle, $lang)}</title>
</svelte:head>

<SiteHeader page="/market/" tagline={COPY.taglineMarket} />

<!-- Both halves of a pair, one hidden by `tokens.css`: the served HTML is what
     a crawler and a citing agent read, and it carries each language whole. -->
{#snippet both(pair)}<span class="l-bg">{pair.bg}</span><span class="l-en">
    {pair.en}
  </span>{/snippet}

<!--
  THE line under a figure: whose it is, for when, and a link to it; that the
  figure is ours, where it is; the table as a file, and a citation.

  **One link a source, and it opens the figure itself where the publisher has an
  address for it.** Eurostat's table view opens a dataset with every unit it
  carries at once, so a reader following a count lands on a rate for the same
  quarter that appears to contradict it. The query returns this number and
  nothing else; the table is linked from the section's disclosure (`tables`).

  `items` are `{who, when, href}`, with `what` where one publisher is cited
  twice; `ours` is the pair to print after them, `COPY.mktOurs` for a figure
  that is ours whole.
-->
{#snippet src(items, ours = null, spec = null)}
  {@const alone = items.every((s) => s.who === COPY.srcEurostat)}
  <p class="src line">
    <span>
      {@render cited(items)}
      {#if ours}<span class="mine">· {@render both(ours)}</span>{/if}
    </span>
    <!-- The file is Eurostat's and ends where theirs does, so beside a chart
         that runs on by НСИ's figures it says whose it is and up to when. -->
    {#if spec}
      <TakeAway
        file={spec.file}
        csv={spec.csv}
        cite={spec.cite}
        only={alone ? null : filled(COPY.mktFileOnly, (lang) => ({ p: spec.period[lang] }))}
      />
    {/if}
  </p>
{/snippet}
{#snippet cited(items)}
  {#each items.filter((s) => s.href) as s, i (i)}
    {@const text = s.when
      ? filled(COPY.howSrc, (lang) => ({
          s: s.what ? `${s.who[lang]}, ${s.what[lang]}` : s.who[lang],
          p: s.when[lang],
        }))
      : s.what}
    {i ? "\u00a0· " : ""}<a href={httpUrl(s.href)} target="_blank" rel="noopener">
      {@render both(text)}
    </a>
  {/each}
{/snippet}

<!--
  How a figure of ours was worked out, and the queries that reproduce it.

  Eurostat permit derivation on condition it is stated to the end user, with
  their non-responsibility clause, and a reader who thinks a number is invented
  needs to get it back themselves. The words are «наша сметка» beside the figure;
  this is what stands behind them, and the links are the raw queries.
-->
{#snippet ourSum(explain, urls)}
  <p class="ours">
    <span class="l-bg">
      Наша сметка: {explain.bg} Евростат не отговаря за тази сметка. Откъде са данните:
      {#each urls ?? [] as url, i (i)}{i ? ", " : ""}<a
          href={httpUrl(url)}
          target="_blank"
          rel="noopener"
        >
          {urls.length > 1 ? `таблица ${i + 1}` : "таблицата в Евростат"}
        </a>{/each}.
    </span>
    <span class="l-en">
      Our arithmetic: {explain.en} Eurostat is not responsible for it. The figures it starts from:
      {#each urls ?? [] as url, i (i)}{i ? ", " : ""}<a
          href={httpUrl(url)}
          target="_blank"
          rel="noopener"
        >
          {urls.length > 1 ? `table ${i + 1}` : "the table at Eurostat"}
        </a>{/each}.
    </span>
  </p>
{/snippet}

<!-- The label of a section's one disclosure, and a paragraph inside it. -->
{#snippet howHead()}
  <summary class="disclose">
    <span class="dc-caret" aria-hidden="true">›</span>
    {@render both(COPY.mktHowMade)}
  </summary>
{/snippet}
{#snippet note(pair)}
  <p class="cap">{@render both(pair)}</p>
{/snippet}

<!-- The publishers' own tables, for a reader who wants everything in the
     dataset rather than the one figure the source line opens. -->
{#snippet tables(items)}
  <p class="cap">
    <span class="l-bg">
      Целите таблици: {#each items as s, i (i)}{i ? ", " : ""}<a
          href={httpUrl(s.href)}
          target="_blank"
          rel="noopener"
        >
          {s.what.bg}
        </a>{/each}.
    </span>
    <span class="l-en">
      Full tables: {#each items as s, i (i)}{i ? ", " : ""}<a
          href={httpUrl(s.href)}
          target="_blank"
          rel="noopener"
        >
          {s.what.en}
        </a>{/each}.
    </span>
  </p>
{/snippet}

<!--
  One tile: the figure, what it is, one line of context, and its source.

  The label is a link to the section that has the rest. `label` and `aside`
  arrive as `{bg, en}` pairs; `period` is what the figure DESCRIBES, never the
  day it was fetched.
-->
{#snippet tile({ value, unit = null, label, aside = null, to, items, ours = null })}
  <div class="stat">
    <div class="sv">
      {value}{#if unit}<span class="unit">&nbsp;{@render both(unit)}</span>{/if}
    </div>
    <a class="sl" href={to}>{@render both(label)}</a>
    {#if aside}<div class="sd">{@render both(aside)}</div>{/if}
    <div class="src">
      {@render cited(items)}
      {#if ours}<span class="mine">· {@render both(ours)}</span>{/if}
    </div>
  </div>
{/snippet}

<!--
  The y axis, as HTML beside the plot rather than as text inside it, so it is
  set in the page's type and does not shrink to 6px on a phone. Each tick
  carries its height as a percentage of the cell the browser stretched to the
  plot. `aria-hidden`, because the SVG's own text already names the extremes.
-->
{#snippet yAxis(ticks)}
  <div class="yaxis" aria-hidden="true">
    {#each ticks as tick (tick.at)}
      <span class="plot-tick" style="top:{tick.at.toFixed(2)}%">{tick.label}</span>
    {/each}
  </div>
{/snippet}

<!-- A year at the position of its own first point. Centred on its rule except
     near the ends, where half a label would hang off the PAGE and scroll it
     sideways at 360px; decided by where the tick lands, not by which it is. -->
{#snippet xYears(ticks)}
  <div class="xyears" aria-hidden="true">
    {#each ticks as tick (tick.year)}
      <span
        class="plot-tick"
        style="left:{tick.at.toFixed(2)}%; transform: translateX({tick.at <= 3
          ? '0'
          : tick.at >= 90
            ? '-100%'
            : '-50%'})"
      >
        {tick.year}
      </span>
    {/each}
  </div>
{/snippet}

<!-- The furniture, drawn before the data so a mark sits on top of it. Zero and
     the base have a rule of their own, so neither gets a gridline as well. -->
{#snippet furniture(series, axis, base, h, most = undefined)}
  {#each axis.values as value (value)}
    {#if value !== 0 && value !== base}
      <line class="plot-grid" x1="0" y1={yOf(value, axis, h)} x2={CH_W} y2={yOf(value, axis, h)} />
    {/if}
  {/each}
  {#each xTicks(series, most) as tick (tick.year)}
    {#if tick.at > 0.5}
      {@const x = (tick.at / 100) * CH_W}
      <line class="plot-year" x1={x} y1="0" x2={x} y2={h} />
    {/if}
  {/each}
  {#if base !== null}
    <line class="plot-base" x1="0" y1={yOf(base, axis, h)} x2={CH_W} y2={yOf(base, axis, h)} />
  {/if}
{/snippet}

<!--
  A line chart: the first of `lines` is the one it is about, the others are
  what it is read against, all on one scale.

  EVERY MARK CARRIES A `<title>` for a pointer, `use:readout` gives the same
  point to a finger and to the arrow keys, and the series is a table in the
  section's disclosure, which is the WCAG text alternative. The scale comes from
  `plotSeries`, which clamps its own minimum at or below zero: nothing here can
  crop an axis because nothing here is handed a floor.

  `title` says what is measured and in what, over the plot, because an axis of
  bare numbers says neither. `named` writes each line's name where it ends, and
  `side` draws for a desk's column of words, with fewer years marked. Where the
  ends have no room, the key under the plot names the lines with their figures.
-->
{#snippet lineChart({
  title,
  lines,
  axis,
  show,
  tick = show,
  aria,
  base = null,
  h = CH_H,
  named = false,
  side = false,
})}
  {@const main = lines[0].series}
  {@const others = lines.slice(1)}
  <figure class="chart" class:named class:side>
    <p class="ctitle">{@render both(title)}</p>
    <div
      class="plot labelled"
      use:readout={reads(
        main,
        readAt(
          main,
          others.map((l) => ({ points: l.series.byMonth ?? l.series.points })),
          show,
          lines.map((l) => l.key)
        )
      )}
    >
      {@render yAxis(axis.values.map((v) => ({ at: tickAt(v, axis), label: v ? tick(v) : "0" })))}
      <svg class="pane" viewBox="0 0 {CH_W} {h}" role="img" aria-label={aria}>
        {@render furniture(main, axis, base, h, side ? 4 : undefined)}
        <!-- A quarter the publisher marked as a break in their own series: the
             line either side of it is not one continuous measurement. -->
        {#each Object.entries(main.flags ?? {}).filter( ([, f]) => f.includes("b") ) as [period] (period)}
          {@const i = main.points.findIndex((p) => p.period === period)}
          {#if i >= 0}
            {@const x = lineX(i, main.points.length)}
            <line class="plot-break" x1={x} y1="0" x2={x} y2={h}>
              <title>{period}: {t(COPY.mktFlagB, $lang)}</title>
            </line>
          {/if}
        {/each}
        {#each [...lines].reverse() as l (l.key.bg)}
          {@const drawn = paths({ ...l.series, ...axis }, h, l.grid)}
          <path class="plot-line {l.cls ?? ''}" d={drawn.printed} />
          {#if drawn.carried}
            <path class="plot-line {l.cls ?? ''} carried" d={drawn.carried} />
          {/if}
        {/each}
        <!-- The newest reading, marked: on a plot eighty quarters wide it is a
             seven-pixel stub, and it is the one the sentence quotes. -->
        {#each lines.filter((l) => !l.cls?.includes("third")).reverse() as l (l.key.bg)}
          <circle
            class="plot-last {l.cls ?? ''}"
            class:carried={l.series.carried}
            cx={lineX(
              (l.grid?.offset ?? 0) + l.series.points.length - 1,
              l.grid?.n ?? l.series.points.length
            )}
            cy={yOf(l.series.points.at(-1).value, axis, h)}
            aria-hidden="true"
          />
        {/each}
        {#each main.points as p, i (p.period)}
          {@const n = main.points.length}
          <rect class="plot-hit" x={hitX(i, n, CH_W)} y="0" width={hitW(n, CH_W)} height={h}>
            <title>{p.period}: {show(p.value)}</title>
          </rect>
        {/each}
        <line class="plot-axis" x1="0" y1={yOf(0, axis, h)} x2={CH_W} y2={yOf(0, axis, h)} />
      </svg>
      <div class="slabels" aria-hidden="true">
        {#each spreadLabels( lines.map( (l) => ({ at: tickAt(l.series.points.at(-1).value, axis), label: tick(l.series.points.at(-1).value), key: l.key }) ), named ? 15 : 9 ) as item, i (i)}
          <span class="slabel" style="top:{item.at.toFixed(2)}%">
            <b>{item.label}</b>
            {#if named}<span class="who">{@render both(item.key)}</span>{/if}
          </span>
        {/each}
      </div>
      {@render xYears(xTicks(main, side ? 4 : undefined))}
    </div>
    <figcaption>
      {#each lines.length > 1 ? lines : [] as l, i (i)}
        <span class="key line {['one', 'two', 'three'][l.cls?.includes('third') ? 2 : i]}">
          {@render both(l.key)}
          <b class="now">{tick(l.series.points.at(-1).value)}</b>
        </span>
      {/each}
      {#if Object.values(main.flags ?? {}).some((f) => f.includes("b"))}
        <span class="key brk">{@render both(COPY.mktKeyBreak)}</span>
      {/if}
      {@render carriedKey(lines.find((l) => l.series.carried)?.series.carried, "dot")}
    </figcaption>
  </figure>
{/snippet}

<!-- What the hollow mark at the end of a chart is, and whose figure it is. -->
{#snippet carriedKey(carried, shape)}
  {#if carried}
    <span class="key carried {shape}">
      {@render both(filled(COPY.mktKeyCarried, (lang) => ({ p: periodMonths(carried.to, lang) })))}
    </span>
  {/if}
{/snippet}

<!-- A column a period, from zero. `marked` tints the columns the newest one is
     to be read against, and `key` says which those are.

     `sofar` splits each column at how far the newest one has got, by period:
     that much of it is drawn solid and the rest tinted, so a year still running
     stands beside the same months of the others. `said` reads both out. The
     solid part is no `.plot-bar`: `readout.js` counts those, one a period. -->
{#snippet barChart({
  title,
  series,
  show,
  tick = show,
  aria,
  marked = null,
  key = null,
  sofar = null,
  keys = [],
  said = readAt(series, [], show),
})}
  {@const axis = niceTicks(series.min, series.max, 4)}
  {@const n = series.points.length}
  <figure class="chart">
    <p class="ctitle">{@render both(title)}</p>
    <div class="plot" use:readout={reads(series, said, "column")}>
      {@render yAxis(axis.values.map((v) => ({ at: tickAt(v, axis), label: v ? tick(v) : "0" })))}
      <svg class="pane" viewBox="0 0 {CH_W} {CH_H}" role="img" aria-label={aria}>
        {@render furniture(series, axis, null, CH_H)}
        {#each series.points as p, i (p.period)}
          <rect
            class="plot-bar {marked?.(p.period) || sofar ? 'season' : ''}"
            class:carried={isCarried(series, p.period)}
            x={colX(i, n)}
            y={Math.min(yOf(p.value, axis), yOf(0, axis))}
            width={colW(n)}
            height={Math.max(0.8, Math.abs(yOf(p.value, axis) - yOf(0, axis)))}
          >
            <title>{sofar ? said(i).replace(" · ", ": ") : `${p.period}: ${show(p.value)}`}</title>
          </rect>
          {#if sofar?.[p.period] > 0}
            <rect
              class="plot-part"
              x={colX(i, n)}
              y={yOf(sofar[p.period], axis)}
              width={colW(n)}
              height={yOf(0, axis) - yOf(sofar[p.period], axis)}
              aria-hidden="true"
            />
          {/if}
        {/each}
        <line class="plot-axis" x1="0" y1={yOf(0, axis)} x2={CH_W} y2={yOf(0, axis)} />
      </svg>
      {@render xYears(xTicks(series))}
    </div>
    {#if key || keys.length || series.carried}
      <figcaption>
        {#each keys as k (k.cls)}<span class="key {k.cls}">{@render both(k.label)}</span>{/each}
        {#if key}<span class="key season">{@render both(key)}</span>{/if}
        {@render carriedKey(series.carried, "box")}
      </figcaption>
    {/if}
  </figure>
{/snippet}

<!--
  The same series as a table a reader can read a figure off: inside the
  section's disclosure, closed, with its own source line because it is met far
  from the chart it belongs to. `rows` come from `rowsOf`; `explain` is what a
  reader needs in order to read THIS table, and nowhere else. `format` is told
  when a cell is ours, carried past the publisher: it has no cents to print.
-->
{#snippet numbersTable({ open, name, cols, rows, format, from, flagged = false, head, explain })}
  <details class="numbers">
    <summary class="disclose">
      <span class="dc-caret" aria-hidden="true">›</span>
      {@render both(open)}
    </summary>
    <div class="scroll" use:scrollCue role="region" tabindex="0" aria-label={t(name, $lang)}>
      <table class="fig-table">
        <thead>
          <tr>
            <th scope="col">{@render both(head ?? COPY.mktColPeriod)}</th>
            {#each cols as c (c.bg)}<th scope="col" class="num">{@render both(c)}</th>{/each}
            {#if flagged}<th scope="col">{@render both(COPY.mktColFlag)}</th>{/if}
          </tr>
        </thead>
        <tbody>
          {#each rows as r (r.period)}
            <tr class:ahead={r.ahead || r.carried?.some(Boolean)}>
              <th scope="row">
                {#if r.label}{@render both(r.label)}{:else}{periodLong(r.period, $lang)}{/if}
                {#if r.carried?.some(Boolean)}{@render cellPeriod(COPY.mktOurs)}{/if}
              </th>
              {#each r.values as v, i (i)}
                <td class="num">{format(v, i, Boolean(r.carried?.[i]))}</td>
              {/each}
              {#if flagged}<td class="flag">{r.flag ?? ""}</td>{/if}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    {@render src(from)}
    {#if explain}{@render note(explain)}{/if}
  </details>
{/snippet}

<!-- A figure as a bar from the column's one zero, so each row is read against
     every other row. Hidden from assistive technology: the figure is the text
     beside it, and the bar adds only the comparison by eye. -->
{#snippet signedBar(value, scale)}
  {@const span = scale.max - scale.min || 1}
  {@const xOf = (v) => ((v - scale.min) / span) * BAR_W}
  <svg class="rowbar" viewBox="0 0 {BAR_W} 10" preserveAspectRatio="none" aria-hidden="true">
    <rect
      class="rowbar-fill"
      x={Math.min(xOf(0), xOf(value))}
      y="1"
      width={Math.max(0.8, Math.abs(xOf(value) - xOf(0)))}
      height="8"
    />
    <line class="rowbar-zero" x1={xOf(0)} y1="0" x2={xOf(0)} y2="10" />
  </svg>
{/snippet}

<!-- A cell's own period, where it is not its column's: four release calendars
     meet on this page and any one of them can fall behind. -->
{#snippet cellPeriod(period)}
  <small class="q">{@render both(typeof period === "string" ? when(period) : period)}</small>
{/snippet}

<!--
  A long table of short rows: every city, every member state, every област.

  A desk lays it out in two columns (`fig-table.css#abreast`), which is what the
  second head row is for; a phone shows the rows in `near` and a button for the
  rest. All the rows are in the page either way. Nothing here scrolls inside a
  box of its own, because a table cut through the middle of a row looks broken.

  A column with a `sort` key sorts: WAI's pattern, a button in the `th` and
  `aria-sort` on the `th`. `cell` draws one row's cells.
-->
{#snippet listTable({
  id,
  name,
  cols,
  rows,
  near,
  more,
  cell,
  sort = null,
  onsort = null,
  caption = null,
  marked = () => false,
  quiet = () => false,
})}
  <div
    class="scroll abreast t-{id}"
    class:whole={whole[id]}
    style="--rows:{Math.ceil(rows.length / 2)}"
    use:scrollCue
    role="region"
    tabindex="0"
    aria-label={name}
  >
    <table class="fig-table {id}">
      {#if caption}<caption>{@render caption()}</caption>{/if}
      <thead>
        <tr>
          {#each cols as c, i (i)}
            {#if c.sort}
              {@const on = sort.key === c.sort}
              <th
                scope="col"
                class={c.num ? "num" : ""}
                aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
              >
                <!-- `data-prints`, because its words are the column's head. -->
                <button
                  type="button"
                  class="sort"
                  data-prints
                  onclick={() => onsort(nextSort(sort, c.sort, c.num ? "desc" : "asc"))}
                >
                  <span class="head">{@render both(c.label)}</span>
                  <span class="dir" aria-hidden="true">
                    {!on ? "↕" : sort.dir === "asc" ? "↑" : "↓"}
                  </span>
                </button>
              </th>
            {:else}
              <th scope="col" class={c.num ? "num" : ""}>{@render both(c.label)}</th>
            {/if}
          {/each}
        </tr>
        <tr class="again" aria-hidden="true">
          {#each cols as c, i (i)}
            <th class={c.num ? "num" : ""}>{@render both(c.label)}</th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each rows as row (row.code ?? row.geo)}
          <tr
            id={id === "m2" ? `m2-${row.code}` : undefined}
            class:mark={marked(row)}
            class:avg={quiet(row)}
            class:far={!near.has(row)}
          >
            {@render cell(row)}
          </tr>
        {/each}
      </tbody>
    </table>
    <button
      type="button"
      class="btn wide rest"
      aria-expanded={Boolean(whole[id])}
      onclick={() => (whole[id] = !whole[id])}
    >
      {@render both(whole[id] ? COPY.mktLess : more)}
    </button>
  </div>
{/snippet}

<!-- A hundred of something, cut into its parts: the census, and the hundred euro
     paid for homes. Widths and no line, so stretching the box distorts nothing. -->
{#snippet shareBar(parts, aria)}
  <div class="stock">
    <svg
      class="stockbar"
      viewBox="0 0 100 8"
      preserveAspectRatio="none"
      role="img"
      aria-label={aria}
    >
      {#each parts as part, i (i)}
        <rect
          class="stock-{part.cls}"
          x={parts.slice(0, i).reduce((sum, p) => sum + p.share, 0)}
          y="0"
          width={part.share}
          height="8"
        />
      {/each}
    </svg>
    <p class="ends cap">
      {#each parts as part, i (i)}
        <span class="end {part.cls}">
          {@render both(part.label)} <b>{part.value}</b>
        </span>
      {/each}
    </p>
  </div>
{/snippet}

<main id="main" class="wrap market">
  <div class="front">
    <h1>
      <span class="l-bg">Цените на имотите в България</span>
      <span class="l-en">Property prices in Bulgaria</span>
    </h1>

    <!-- What was PAID across the country, over a map of what is ASKED in each
       town: the verbs carry which is which, and the source line whose it is. -->
    {#if first.prices.value != null}
      {@const price = direction(first.prices.value)}
      <p class="lead">
        <span class="l-bg">
          През {monthsOf(first.prices.period)} жилищата в страната се продаваха {#if price === "flat"}на
            същите цени като{:else}{bgWith(abs1(first.prices.value))}
            <b>{abs1(first.prices.value)}%</b>
            {price === "up" ? "по-скъпо" : "по-евтино"}, отколкото{/if} година по-рано. Виж какви цени
          искат в твоя град.
        </span>
        <span class="l-en">
          In {periodMonths(first.prices.period, "en")} homes across the country sold for {#if price === "flat"}the
            same as{:else}<b>{abs1(first.prices.value)}%</b>
            {price === "up" ? "more" : "less"} than{/if} a year earlier. See what sellers ask in your
          city.
        </span>
      </p>
      {@render src([
        {
          who: COPY.srcNsi,
          when: whenMaybe(first.prices.period, first.prices.preliminary),
          href: first.prices.sourceUrl,
        },
      ])}
    {/if}

    <!-- Where every city is and what it asks, each one the way to its own page:
       the first thing a reader looks for here is their own town. The price is
       the town's and the fill is the област's, so the words say whose it is. -->
    {#if m2.rows.length > 1}
      {@const dearest = m2.rows[0]}
      {@const lowest = m2.rows[m2.rows.length - 1]}
      <div class="where">
        <BulgariaMap
          rows={prices.rows}
          towns
          label={t(COPY.mapPriceK, $lang)}
          hint={t(COPY.mapPriceHint, $lang)}
          of={t(COPY.mapPriceOf, $lang)}
          cuts={prices.cuts}
          cut={fmt0}
          say={priceSaid}
          short={(row) => fmt0(row.value)}
          none={(row) => t(row.code === "sofia-oblast" ? COPY.mapNoTown : COPY.mapNoPrice, $lang)}
        />
        {@render src(
          [{ who: COPY.howSrcImot, when: onDay(m2.asOf), href: m2.priceUrl }],
          COPY.mktOurs
        )}
        <p class="ends">
          <span class="l-bg">
            Най-висока е {bgIn(dearest.bgName)}
            {dearest.bgName}, {euro(dearest.eurPerM2, "bg")}, а най-ниска {bgIn(lowest.bgName)}
            {lowest.bgName}, {euro(lowest.eurPerM2, "bg")}. Това са обявените цени; платените са
            други.
          </span>
          <span class="l-en">
            Highest in {dearest.enName}, {euro(dearest.eurPerM2, "en")}, and lowest in {lowest.enName},
            {euro(lowest.eurPerM2, "en")}. These are asking prices; the prices paid are different.
          </span>
        </p>
        <p class="onward">
          <span class="l-bg">
            <a href="/kvadrati/">За колко квадрата стигат парите ти →</a>
          </span>
          <span class="l-en">
            <a href={langHref("/kvadrati/", "en")}>How many square metres your money buys →</a>
          </span>
        </p>
      </div>
    {/if}

    <div class="stats tiles">
      {#if first.deal.value != null}
        {@render tile({
          value: money(first.deal.value),
          label: COPY.mktTileDeal,
          aside: filled(COPY.mktTileDealParts, (lang) => ({
            new: euro(first.deal.newBuild, lang),
            old: euro(first.deal.existing, lang),
          })),
          to: "#deal",
          items: first.deal.carried
            ? [
                announced(first.deal.carried),
                {
                  who: COPY.srcEurostat,
                  when: when(first.deal.carried.from),
                  href: exact(first.deal),
                },
              ]
            : [
                {
                  who: COPY.srcEurostat,
                  when: when(first.deal.refPeriod),
                  href: exact(first.deal),
                },
              ],
          ours: OURS[first.deal.ours],
        })}
      {/if}
      {#if first.years}
        {@const high = first.years.highest}
        {@render tile({
          value: fmt(first.years.value),
          unit: COPY.mktTileYears,
          label: filled(COPY.mktTileYearsOf, () => ({ m2: fmt0(first.years.m2) })),
          aside: high
            ? filled(COPY.mktTileYearsMost, (lang) => ({
                in: bgIn(high.bgName),
                city: lang === "bg" ? high.bgName : high.enName,
                n: number(high.latest.value, 1, lang),
              }))
            : null,
          to: "#afford",
          items: [
            {
              who: COPY.mktSrcImotNsi,
              when: whenMaybe(first.years.refPeriod, first.years.preliminary),
              href: first.years.priceUrl,
            },
          ],
          ours: OURS[first.years.ours],
        })}
      {/if}
      {#if first.rate.value != null}
        {@render tile({
          value: `${fmt(first.rate.value, 2)}%`,
          label: COPY.mktTileRate,
          aside: first.rate.yearAgo
            ? filled(COPY.mktTileYearAgo, (lang) => ({
                v: `${number(first.rate.yearAgo.value, 2, lang)}%`,
              }))
            : null,
          to: "#credit",
          items: [
            {
              who: bankOf(first.rate.source),
              when: when(first.rate.refPeriod),
              href: ecbPage(first.rate.sourceUrl),
            },
          ],
          ours: OURS[first.rate.ours],
        })}
      {/if}
      {#if first.rank}
        {@render tile({
          value: ordinalDay(first.rank.rank, $lang),
          unit: COPY.mktTilePlace,
          label: filled(COPY.mktTileRank, () => ({ n: fmt0(first.rank.of) })),
          to: "#eu",
          items: [
            {
              who: COPY.srcEurostat,
              when: when(first.rank.refPeriod),
              href: exact(first.rank),
            },
          ],
          ours: OURS[first.rank.ours],
        })}
      {/if}
    </div>
    <!-- Under the tiles rather than above the page: at 360px a band above them
           pushes the first row off the screen on exactly the day it matters. -->
    <DataLate {notice} inset />
  </div>

  <CityMove
    label={t(COPY.mktMoveK, $lang)}
    links={SECTIONS.map((s) => ({ ...s, label: t(s.label, $lang) }))}
  />

  <!-- Every city in one table, and the index of the city pages a crawler
         follows (docs/seo.md). A row is the figures that city's own page leads
         with, read by `view/city.js#cityTable` through the same functions, so
         the two cannot disagree. -->
  {#if m2.rows.length > 1}
    <section id="m2" class="desk">
      <div class="say">
        <h2>
          <span class="l-bg">Цени на жилищата по градове</span>
          <span class="l-en">Home prices by city</span>
        </h2>
        <p class="answer">
          <span class="l-bg">Натисни града си, за да видиш всичко за него.</span>
          <span class="l-en">Press your city to see everything about it.</span>
        </p>
      </div>
      <div class="show">
        {#snippet m2Caption()}
          <span class="l-bg">{t(COPY.mktM2Caption, "bg", { d: dateShort(m2.asOf, "bg") })}</span>
          <span class="l-en">{t(COPY.mktM2Caption, "en", { d: dateShort(m2.asOf, "en") })}</span>
          <WhenNext />
        {/snippet}
        <!-- The price is the link to the page it was read off, so a row needs no
             column of its own for a source. A cell whose period is not the one
             the table names carries its own. -->
        {#snippet m2Cells(row)}
          <th scope="row">
            <a href={langHref(row.href, $lang)}>
              {@render both({ bg: row.bgName, en: row.enName })}
            </a>
          </th>
          <td class="num">
            <a
              class="from"
              href={httpUrl(row.sourceUrl)}
              target="_blank"
              rel="noopener"
              aria-label={t(COPY.mktPriceAt, $lang, {
                price: money(row.eurPerM2),
                city: $lang === "bg" ? row.bgName : row.enName,
              })}
            >
              {money(row.eurPerM2)}
            </a>
          </td>
          {#if m2.changes}
            <td class="num">
              {pct(row.lastChange?.pct ?? null)}
              {#if row.lastChange && m2.changeSince === null}
                {@render cellPeriod(yearCol(row.lastChange.year))}
              {/if}
            </td>
          {/if}
          <td class="num">
            {fmt(row.years)}
            {#if row.payPeriod && row.payPeriod !== m2.payPeriod}
              {@render cellPeriod(row.payPeriod)}
            {/if}
          </td>
        {/snippet}
        {@render listTable({
          id: "m2",
          name: t(COPY.mktM2Tbl, $lang),
          caption: m2Caption,
          cols: [
            { label: COPY.mktColCity, sort: "name" },
            { label: COPY.mktM2ColPrice, sort: "price", num: true },
            ...(m2.changes
              ? [
                  {
                    label:
                      m2.changeSince === null
                        ? COPY.mktM2ColChangeAny
                        : filled(COPY.mktM2ColChange, () => ({ year: m2.changeSince })),
                    sort: "change",
                    num: true,
                  },
                ]
              : []),
            {
              label: filled(COPY.mktM2ColYears, () => ({ m: fmt0(m2.m2) })),
              sort: "years",
              num: true,
            },
          ],
          rows: m2Rows,
          near: nearRows(m2Rows, () => false, 8, 0),
          more: countLabel(COPY.mktAllCities, m2Rows.length),
          cell: m2Cells,
          sort: m2Sort,
          onsort: (next) => (m2Sort = next),
        })}
        {@render src(
          [
            { who: COPY.howSrcImot, when: onDay(m2.asOf), href: m2.priceUrl },
            {
              who: COPY.srcNsi,
              when: whenMaybe(m2.payPeriod, m2.payPreliminary),
              what: COPY.mktSrcWages,
              href: $lang === "bg" ? m2.wageUrlBg : m2.wageUrl,
            },
          ],
          COPY.mktOurs
        )}
      </div>
      <div class="more">
        <details class="method">
          {@render howHead()}
          {@render note({
            bg:
              `Цената: имот.bg публикува средна обявена цена за всеки квартал, а тук е цената на ` +
              `квартала по средата: половината са по-скъпи, половината по-евтини. Промяната е спрямо ` +
              `цената, която имот.bg показва за предишната година, и е само за градовете с поне ` +
              `${m2.changeFrom} квартала. В по-малките един нов квартал в списъка може да промени числото повече от самите цени.`,
            en:
              `The price: imot.bg publishes an average asking price for each district, and this is ` +
              `the price of the middle district: half cost more, half cost less. The change is ` +
              `against the price imot.bg shows for the year before, and only for cities with at ` +
              `least ${m2.changeFrom} districts. In smaller ones a single new district on the list can move the figure more than prices themselves do.`,
          })}
          {@render note({
            bg:
              `Години заплата: цената на жилище от ${fmt0(m2.m2)}\u00a0кв.\u00a0м, разделена на средната заплата на ръка в областта за дванайсет месеца. Смятаме, все едно цялата заплата отива за жилището, затова по това число се сравняват градовете, но от него не се разбира след колко години ще купиш. НСИ публикува ` +
              `заплатите по области, не по градове${m2.payPreliminary ? ", и последните още не са окончателни" : ""}.`,
            en:
              `Years of pay: the price of a ${fmt0(m2.m2)} m² home, divided by twelve months of the average take-home wage in the region. We assume the whole wage goes on the home, so use this figure to compare cities: it does not tell you how many years it would take you to buy. The national statistics institute (NSI) publishes wages by region rather ` +
              `than by city${m2.payPreliminary ? ", and the latest are not final yet" : ""}.`,
          })}
          {@render note({
            bg: `Колко е платено на кв. м в отделен град, не публикува никой.`,
            en: `Nobody publishes the price paid per m² in an individual city.`,
          })}
        </details>
      </div>
    </section>
  {/if}

  <!-- How fast. The index is drawn as what a hundred euro of the base year is
       now, because its base year IS 100: the published level, no arithmetic of
       ours, in a unit a reader has held.

       `base_year` is the year Eurostat SET TO 100 and never the start of the
       record, which runs from long before it; `verify_copy.mjs` §"the index's
       base year is never called the start of the series" is the guard. -->
  <section id="prices" class="desk">
    <div class="say">
      <h2>
        <span class="l-bg">С колко поскъпнаха жилищата</span>
        <span class="l-en">How much home prices have risen</span>
      </h2>
      {#if indexSeries.latest}
        <!-- The quarter before, because a year's change hides which way the last
             step went. -->
        {@const before = indexSeries.points.at(-2)}
        <p class="answer">
          <span class="l-bg">
            Жилище, което през {indexSeries.baseYear}&nbsp;г. струваше 100&nbsp;€, през
            {periodMonths(indexSeries.latest.period, "bg")} беше
            <b>{per100(indexSeries.latest.value)}</b>{#if before}, а три месеца по-рано
              {per100(before.value)}{/if}.
            {#if general}Всичко, което купуваме, от 100&nbsp;€ стана
              <b>{per100(general.value)}</b>.{/if}
          </span>
          <span class="l-en">
            A home that cost €100 in {indexSeries.baseYear} cost
            <b>{per100(indexSeries.latest.value)}</b> in {periodMonths(
              indexSeries.latest.period,
              "en"
            )}{#if before}, and {per100(before.value)} three months earlier{/if}.
            {#if general}Everything we buy went from €100 to
              <b>{per100(general.value)}</b>.{/if}
          </span>
        </p>
        {#if general}
          {@render src([
            {
              who: COPY.srcEurostat,
              when: when(general.refPeriod),
              what: COPY.mktSrcInflation,
              href: exact(general),
            },
          ])}
          <p class="onward">
            <span class="l-bg"><a href="/how/">С колко поскъпна животът →</a></span>
            <span class="l-en">
              <a href={langHref("/how/", "en")}>How much the cost of living has risen →</a>
            </span>
          </p>
        {/if}
      {/if}
    </div>
    <div class="show">
      {#if indexSeries.points.length > 8}
        {@render lineChart({
          title: filled(COPY.mktTitleHome100, () => ({ year: indexSeries.baseYear })),
          lines: [{ series: indexSeries, key: COPY.mktKeyHomes }],
          axis: niceTicks(0, indexSeries.max, 6),
          show: per100,
          base: 100,
          aria: t(COPY.mktChartIndex, $lang, {
            from: at(indexSeries.from),
            to: at(indexSeries.to),
            base: indexSeries.baseYear,
            low: per100(indexSeries.trough?.value),
            lowAt: at(indexSeries.trough?.period),
            last: per100(indexSeries.latest?.value),
          }),
        })}
        {@render src(
          whose(indexSeries, exact(indexSeries)),
          indexSeries.carried ? COPY.mktOursLast : null,
          takePrices
        )}
      {/if}
      <!-- One year's change, in prices and in sales, for the country, by age of
           the home and for НСИ's six cities: every cell is a change НСИ print. -->
      {#if nsiNational.value != null}
        <div
          class="scroll"
          use:scrollCue
          role="region"
          tabindex="0"
          aria-label={t(COPY.mktTblYear, $lang)}
        >
          <table class="fig-table year">
            <caption>
              <span class="l-bg">
                С колко се промениха за една година платените цени и броят на продажбите: в страната
                и в шестте града с над 120&nbsp;000 жители
              </span>
              <span class="l-en">
                How much the prices paid and the number of sales changed in a year, across the
                country and in the six cities with over 120,000 people
              </span>
            </caption>
            <thead>
              <tr>
                <th scope="col">{@render both(COPY.mktColWhat)}</th>
                <th scope="col" class="num">{@render both(COPY.mktColPrices)}</th>
                <th scope="col" class="num">{@render both(COPY.mktColSales)}</th>
              </tr>
            </thead>
            <tbody>
              {#each [[COPY.mktRowTotal, nsiNational.value, "total"], [COPY.mktRowNew, nsiNational.newBuild, "new"], [COPY.mktRowExisting, nsiNational.existing, "existing"]] as [label, price, kind], i (i)}
                <tr class:mark={i === 0}>
                  <th scope="row">{@render both(label)}</th>
                  <td class="num">{pct(price)}</td>
                  <td class="num">
                    {pct(nsiSales?.value_pct?.[kind])}
                    {#if nsiSales && nsiSales.ref_period !== nsiNational.refPeriod}
                      {@render cellPeriod(whenMaybe(nsiSales.ref_period, true))}
                    {/if}
                  </td>
                </tr>
              {/each}
              {#each cities.cities as c (c.code)}
                <tr>
                  <th scope="row">{@render both({ bg: c.nameBg, en: c.nameEn })}</th>
                  <td class="num">
                    {pct(c.pricePct)}
                    {#if c.pricePeriod !== nsiNational.refPeriod}{@render cellPeriod(
                        whenMaybe(c.pricePeriod, c.pricePreliminary)
                      )}{/if}
                  </td>
                  <td class="num">
                    {pct(c.dealsPct)}
                    {#if c.dealsPeriod !== nsiNational.refPeriod}{@render cellPeriod(
                        whenMaybe(c.dealsPeriod, c.dealsPreliminary)
                      )}{/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {@render src([
          {
            who: COPY.srcNsi,
            when: whenMaybe(first.prices.period, first.prices.preliminary),
            what: COPY.mktSrcPrices,
            href: nsiNational.sourceUrl,
          },
          { what: COPY.mktSrcSales, href: nsiSales?.source_url },
          { what: COPY.mktSrcCityPrices, href: cities.priceUrl },
          { what: COPY.mktSrcCitySales, href: cities.dealsUrl },
        ])}
        <p class="cap">
          <span class="l-bg">
            В таблицата с градовете цените са от обявите. Тук са от сделките, затова промяната е
            друга.
          </span>
          <span class="l-en">
            The table of cities uses asking prices. These come from sales, so the change differs.
          </span>
        </p>
      {/if}
    </div>
    <div class="more">
      <details class="method">
        {@render howHead()}
        {#if priceRate.total.value != null}
          {@render note({
            bg:
              `Цените са от сделките, а не от обявите. НСИ ги смята, а Евростат публикува числото ` +
              `за страната. Последното там е за ${periodMonths(priceRate.period, "bg")}: ` +
              `${percentSigned(priceRate.total.value, 1, "bg")}.`,
            en:
              `The prices are from sales, not from listings. NSI works them out and Eurostat ` +
              `publishes the country's figure. The latest there is for ` +
              `${periodMonths(priceRate.period, "en")}: ` +
              `${percentSigned(priceRate.total.value, 1, "en")}.`,
          })}
        {/if}
        {#if indexSeries.baseYear}
          {@render note({
            bg:
              `На графиката 100 € е средното за ${indexSeries.baseYear}\u00a0г., но данните ` +
              `започват по-рано. Вляво има тримесечия под 100 €, защото тогава жилищата са ` +
              `стрували по-малко.`,
            en:
              `On the chart €100 is the average for ${indexSeries.baseYear}, but the data ` +
              `starts earlier. To its left there are quarters below €100, because homes ` +
              `cost less then.`,
          })}
        {/if}
        {@render note({
          bg: `В таблицата долу има и колона, в която общото поскъпване е махнато от цените на жилищата. Това общо поскъпване Евростат го смята отделно, за всички разходи на домакинствата, и не е инфлацията, която показваме другаде.`,
          en: `The table below also has a column with the general rise in prices taken out of home prices. That general rise comes from a separate Eurostat calculation covering all household spending, and it is not the inflation we show elsewhere.`,
        })}
        {#if indexSeries.carried}{@render note(
            carriedNote(indexSeries.carried, COPY.mktCarriedIndexNote)
          )}{/if}
        {@render numbersTable({
          open: countLabel(COPY.mktOpenQuarters, indexSeries.points.length),
          name: COPY.mktTblIndexNumbers,
          cols: [COPY.mktKeyHomes, COPY.mktKeyHomesReal],
          rows: rowsOf(indexSeries, [indexRealSeries]),
          format: (v, i, carried) => (v == null ? "—" : money(v, carried ? 0 : 2)),
          flagged: true,
          from: whose(indexSeries, exact(indexSeries)),
          explain: flagKey.length
            ? {
                bg: `${COPY.mktFlagsLead.bg} ${flagKey.map((l) => FLAG_COPY[l].bg).join(" · ")}`,
                en: `${COPY.mktFlagsLead.en} ${flagKey.map((l) => FLAG_COPY[l].en).join(" · ")}`,
              }
            : null,
        })}
        <!-- Two tables rather than one, because the sales record starts years
             after the price record and one table would invite a comparison
             across two windows. -->
        {#if cities.cities[0]?.priceSeries.points.length > 2}
          {@render numbersTable({
            open: countLabel(COPY.mktOpenCityPrices, cities.cities[0].priceSeries.points.length),
            name: COPY.mktTblCityNumbers,
            cols: cities.cities.map((c) => ({ bg: c.nameBg, en: c.nameEn })),
            rows: rowsOf(
              cities.cities[0].priceSeries,
              cities.cities.slice(1).map((c) => c.priceSeries)
            ),
            format: pct,
            from: [
              {
                who: COPY.srcNsi,
                when: spanned(cities.cities[0].priceSeries),
                href: cities.priceUrl,
              },
            ],
            explain: joined(
              filled(COPY.mktCityBreak, () => ({ year: NSI_REGISTER_YEAR })),
              lateQuarter(cities.cities[0].pricePeriod, cities.cities[0].pricePreliminary)
            ),
          })}
        {/if}
        {#if cities.cities[0]?.dealsSeries.points.length > 2}
          {@render numbersTable({
            open: countLabel(COPY.mktOpenCityDeals, cities.cities[0].dealsSeries.points.length),
            name: COPY.mktTblCityDealNumbers,
            cols: cities.cities.map((c) => ({ bg: c.nameBg, en: c.nameEn })),
            rows: rowsOf(
              cities.cities[0].dealsSeries,
              cities.cities.slice(1).map((c) => c.dealsSeries)
            ),
            format: pct,
            from: [
              {
                who: COPY.srcNsi,
                when: spanned(cities.cities[0].dealsSeries),
                href: cities.dealsUrl,
              },
            ],
            explain: lateQuarter(cities.cities[0].dealsPeriod, cities.cities[0].dealsPreliminary),
          })}
        {/if}
        {@render tables([
          { what: COPY.mktKeyHomes, href: indexSeries.sourceUrl },
          { what: COPY.mktKeyHomesReal, href: indexRealSeries.sourceUrl },
        ])}
      </details>
    </div>
  </section>

  <!-- The same measure as the city table's last column, over time. Every claim
       is computed: that the capital leads, or that the gap grew, is one the
       next имот.bg read can falsify, and nothing recomputes prose. -->
  {#if afford.rows.length > 4 && afford.capital}
    <section id="afford" class="desk">
      <div class="say">
        <h2>
          <span class="l-bg">Колко годишни заплати струва едно жилище</span>
          <span class="l-en">How many years of pay a home costs</span>
        </h2>
        <p class="answer">
          <span class="l-bg">
            Жилище от {fmt0(afford.m2)}&nbsp;кв.&nbsp;м в София струва колкото средната заплата на
            ръка за
            <b>{fmt(afford.capital.latest.value)} години</b>, ако цялата отива за него. През {afford.baseYear}&nbsp;г.
            бяха {fmt(afford.capital.base.value)}.
          </span>
          <span class="l-en">
            A {fmt0(afford.m2)} m² home in Sofia costs
            <b>{fmt(afford.capital.latest.value)} years</b>
            of average take-home pay, if all of it goes on the home. In {afford.baseYear} it was {fmt(
              afford.capital.base.value
            )}.
          </span>
        </p>
        <p>
          <span class="l-bg">
            От {afford.baseYear}&nbsp;г. насам жилищата {afford.against.state === "dearer"
              ? "поскъпнаха"
              : "поевтиняха"} спрямо заплатите в {fmt0(afford.against.cities)}
            от {fmt0(afford.rows.length)} града.
          </span>
          <span class="l-en">
            Since {afford.baseYear} homes have become {afford.against.state} against pay in {fmt0(
              afford.against.cities
            )} of
            {fmt0(afford.rows.length)} cities.
          </span>
        </p>
      </div>
      <div class="show">
        {#snippet affordCells(row)}
          <th scope="row">{@render both({ bg: row.bgName, en: row.enName })}</th>
          <td class="num">{fmt(row.base.value)}</td>
          <td class="num">{fmt(row.latest.value)}</td>
          <td class="num">{pct(row.changePct)}</td>
        {/snippet}
        {#snippet affordCaption()}{@render both(COPY.mktAffordCaption)}{/snippet}
        {@render listTable({
          id: "afford",
          name: t(COPY.mktAffordCaption, $lang),
          caption: affordCaption,
          cols: [
            { label: COPY.mktColCity },
            { label: yearCol(afford.baseYear), num: true },
            { label: yearCol(afford.latestYear), num: true },
            { label: COPY.mktColChange, num: true },
          ],
          rows: afford.rows,
          near: nearRows(afford.rows, (row) => row.code === afford.capital.code, 6, 1),
          more: countLabel(COPY.mktAllCities, afford.rows.length),
          marked: (row) => row.code === afford.capital.code,
          cell: affordCells,
        })}
        {@render src(
          [
            { who: COPY.howSrcImot, when: onDay(m2.asOf), href: afford.priceUrl },
            {
              who: COPY.srcNsi,
              when: whenMaybe(first.years.refPeriod, afford.preliminary),
              what: COPY.mktSrcWages,
              href: $lang === "bg" ? afford.wageUrlBg : afford.wageUrl,
            },
          ],
          COPY.mktOurs
        )}
      </div>
      <div class="more">
        <details class="method">
          {@render howHead()}
          {@render note({
            bg:
              `Обявената цена на ${fmt0(afford.m2)}\u00a0кв.\u00a0м в града, разделена на средната заплата в областта за дванайсет месеца, след осигуровки и данък. Взимаме едно и също тримесечие от всяка година, ` +
              `защото заплатите растат и през годината.`,
            en:
              `The asking price of ${fmt0(afford.m2)} m² in the city, divided by twelve months of the average wage in the region, after contributions and tax. The same quarter is taken from every ` +
              `year, because wages also rise through the year.`,
          })}
          {@render numbersTable({
            open: countLabel(COPY.mktAffordOpenYears, afford.years.length),
            name: COPY.mktAffordTblYears,
            cols: afford.years.map((year) => yearCol(year)),
            rows: affordRows(afford.years, afford.rows),
            format: (v) => fmt(v),
            head: COPY.mktAffordCol,
            from: [
              { who: COPY.howSrcImot, when: onDay(m2.asOf), href: afford.priceUrl },
              {
                who: COPY.srcNsi,
                when: whenMaybe(first.years.refPeriod, afford.preliminary),
                href: afford.wageUrl,
              },
            ],
          })}
          <!-- The области with no row: a reader who lives in one and cannot find
               out that it is missing has been told something false by omission. -->
          {#each [["short", COPY.mktAffordShort], ["noPrice", COPY.mktAffordNoPrice], ["noTown", COPY.mktAffordNoTown]] as [why, said] (why)}
            {@const places = afford.omitted.filter((row) => row.why === why)}
            {#if places.length}
              {@render note(
                filled(said, (lang) => ({
                  places: namesJoined(places, lang),
                  from: afford.baseYear,
                  now: afford.latestYear,
                }))
              )}
            {/if}
          {/each}
        </details>
      </div>
    </section>
  {/if}

  <!-- Prices over income per head. Said as a distance from Bulgaria's own
       average and never as a rank: a list of the members by this figure reads as
       a list of where homes are cheap, and no caveat has undone that. -->
  {#if pti.reading && pti.lines.length === 2}
    {@const [euLine, bgLine] = pti.lines}
    {@const { offPct, from, peak, trough, risingSince } = pti.reading}
    {@const since = homesAgainstRents(rentLines, offPct)}
    {@const lineKey = statusLettersUsed([bgLine.flags])}
    <details class="fold" id="pti">
      <summary>
        <span class="dc-caret" aria-hidden="true">›</span>
        <h2>
          <span class="l-bg">Цените спрямо доходите на хората</span>
          <span class="l-en">Prices against people's incomes</span>
        </h2>
        <span class="in">
          <span class="l-bg">за цялата страна, от {from}&nbsp;г. насам</span>
          <span class="l-en">for the whole country, since {from}</span>
        </span>
      </summary>
      <div class="desk">
        <div class="say">
          <p class="answer">
            <span class="l-bg">
              Спрямо доходите на хората цените на жилищата в България през {pti.year}&nbsp;г. бяха {#if offPct === 0}колкото{:else}{bgWith(
                  fmt0(Math.abs(offPct))
                )}
                <b>{fmt0(Math.abs(offPct))}%</b>
                {offPct < 0 ? "под" : "над"}{/if} средното от {from}&nbsp;г. насам, в което влиза и
              {peak.period}&nbsp;г., когато бяха най-високи. Най-ниски бяха през {trough.period}&nbsp;г.
              {#if risingSince}и оттогава растат по-бързо от доходите.{/if}
              {#if since}
                Спрямо <a href="#rent">наемите</a>{#if since.reversed}&nbsp;е обратното{/if}: от
                100&nbsp;€ през {since.year}&nbsp;г. наемът стана <b>{per100(since.rent)}</b>, а
                жилището <b>{per100(since.home)}</b>.{/if}
            </span>
            <span class="l-en">
              Compared with people's incomes, home prices in Bulgaria in {pti.year} were {#if offPct === 0}at{:else}<b>
                  {fmt0(Math.abs(offPct))}%
                </b>
                {offPct < 0 ? "below" : "above"}{/if} their average since {from}, which includes
              {peak.period}, when they were highest. They were lowest in {trough.period}{#if risingSince},
                and have since risen faster than incomes{/if}.
              {#if since}
                Against <a href="#rent">rents</a>{#if since.reversed}&nbsp;it is the other way round{/if}:
                from €100 in {since.year}, rent became <b>{per100(since.rent)}</b>
                and a home <b>{per100(since.home)}</b>.{/if}
            </span>
          </p>
        </div>
        <div class="show">
          {@render lineChart({
            title: COPY.mktPtiRef,
            lines: [
              { series: bgLine, key: geo("BG") },
              {
                series: euLine,
                key: geo("EU27_2020"),
                cls: "second third",
                // The EU's record starts later, so it is drawn on Bulgaria's grid
                // from its own first year rather than stretched over the box.
                grid: {
                  n: bgLine.points.length,
                  offset: Math.max(
                    0,
                    bgLine.points.findIndex((p) => p.period === euLine.from)
                  ),
                },
              },
            ],
            axis: niceTicks(0, pti.scale.max, 4),
            show: fmt0,
            base: 100,
            aria: t(COPY.mktChartPti, $lang, {
              from: at(bgLine.from),
              to: at(bgLine.to),
              euFrom: at(euLine.from),
              peak: fmt0(peak.value),
              peakAt: at(peak.period),
              bg: fmt0(bgLine.latest.value),
              eu: fmt0(euLine.latest?.value),
            }),
          })}
          {@render src(
            [{ who: COPY.srcEurostat, when: spanned(bgLine), href: exact(pti) }],
            null,
            takePti
          )}
        </div>
        <div class="more">
          <details class="method">
            {@render howHead()}
            {@render note({
              bg:
                `Евростат дели цените на жилищата на дохода, който се пада на един човек в домакинствата след данъците и заедно с помощите, и приема за 100 средното за всички години, за които има данни. ` +
                `С всяка нова година леко се променят и старите числа. По това число ` +
                `държавите не се сравняват една с друга: всяка се мери със собственото си ` +
                `минало.`,
              en: `Eurostat divides home prices by household income per person, after tax and including benefits, and sets the average of all the years it has data for at 100. Each new year shifts the older figures a little. This figure does not compare one country with another: each is measured against its own past.`,
            })}
            {@render numbersTable({
              open: countLabel(COPY.mktOpenYears, bgLine.points.length),
              name: COPY.mktTblPtiNumbers,
              cols: [geo("BG"), geo("EU27_2020")],
              rows: rowsOf(bgLine, [euLine]),
              format: (v) => fmt(v, 2),
              flagged: true,
              from: [{ who: COPY.srcEurostat, when: spanned(bgLine), href: exact(pti) }],
              explain: lineKey.length
                ? {
                    bg: `${COPY.mktPtiFlagsLead.bg} ${lineKey.map((l) => FLAG_COPY[l].bg).join(" · ")}`,
                    en: `${COPY.mktPtiFlagsLead.en} ${lineKey.map((l) => FLAG_COPY[l].en).join(" · ")}`,
                  }
                : null,
            })}
            {@render tables([{ what: COPY.mktTblPti, href: pti.sourceUrl }])}
          </details>
        </div>
      </div>
    </details>
  {/if}

  <div class="pair">
    <section id="volume">
      <h2>
        <span class="l-bg">Колко жилища се продават</span>
        <span class="l-en">How many homes are sold</span>
      </h2>
      {#if volume.deals.value}
        {@const sold = volume.changePct.value}
        <p class="answer">
          <span class="l-bg">
            През {periodMonths(volume.period, "bg")} хората купиха {about(volume.carried).bg}<b>
              {fmt0(volume.deals.value)}
            </b>
            жилища{#if sold != null}, {#if direction(sold) === "flat"}колкото{:else}{bgWith(
                  abs1(sold)
                )}
                {abs1(sold)}% {direction(sold) === "up" ? "повече" : "по-малко"}, отколкото{/if} година
              по-рано{/if}. От тях {fmt0(volume.newBuild)} са нови.
          </span>
          <span class="l-en">
            In {periodMonths(volume.period, "en")} people bought {about(volume.carried).en}<b>
              {fmt0(volume.deals.value)}
            </b>
            homes{#if sold != null}, {#if direction(sold) === "flat"}as many as{:else}{abs1(sold)}% {direction(
                  sold
                ) === "up"
                  ? "more"
                  : "fewer"} than{/if} a year earlier{/if}. Of those, {fmt0(volume.newBuild)} were new.
          </span>
        </p>
        {#if volumeSeries.points.length > 4}
          {@render barChart({
            title: COPY.mktTitleVolume,
            series: volumeSeries,
            show: fmt0,
            marked: isSameQuarter,
            key: COPY.mktKeySeason,
            aria: t(COPY.mktChartVolume, $lang, {
              from: at(volumeSeries.from),
              to: at(volumeSeries.to),
              peak: fmt0(volumeSeries.peak?.value),
              peakAt: at(volumeSeries.peak?.period),
              last: fmt0(volumeSeries.latest?.value),
            }),
          })}
          {@render src(
            whose(volumeSeries, exact(volume.deals)),
            volumeSeries.carried
              ? COPY.mktOursLast
              : volume.changePct.method
                ? COPY.mktOursChange
                : null,
            takeVolume
          )}
        {/if}
        <details class="method">
          {@render howHead()}
          <!-- The register comparison decides whether a reader trusts the rest of
               the page: its figure is the one in the news, and it counts deeds
               for much that is not a home. -->
          {@render note({
            bg:
              `Броят се апартаментите и къщите, купени от домакинства на пазарна цена. Дарения, ` +
              `наследства и продажби между роднини на занижена цена не влизат. Имотният регистър ` +
              `брои и земя, гаражи, магазини и офиси, затова неговото число е по-голямо.`,
            en:
              `The count is of flats and houses bought by households at a market price. Gifts, ` +
              `inheritances and discounted sales between relatives are left out. The land register ` +
              `also counts land, garages, shops and offices, so its figure is bigger.`,
          })}
          {#if volume.changePct.method}
            {@render ourSum(
              {
                bg:
                  "сравняваме едно и също тримесечие в две поредни години, защото през " +
                  "зимата и през лятото не се продава еднакво.",
                en: "we compare the same quarter in two consecutive years, because homes do not sell equally well in winter and in summer.",
              },
              volume.changePct.derivedFrom
            )}
          {:else}
            {@render note({
              bg:
                "Промяната е на НСИ. Сравнява се едно и също тримесечие в две поредни години, " +
                "защото през зимата и през лятото не се продава еднакво.",
              en:
                "The change is NSI's. It compares the same quarter in two consecutive years, " +
                "because homes do not sell equally well in winter and in summer.",
            })}
          {/if}
          {#if volume.carried}{@render note(carriedNote(volume.carried))}{/if}
          {@render numbersTable({
            open: countLabel(COPY.mktOpenQuarters, volumeSeries.points.length),
            name: COPY.mktTblVolumeNumbers,
            cols: [COPY.mktColSold],
            rows: rowsOf(volumeSeries),
            format: fmt0,
            from: whose(volumeSeries, exact(volume.deals)),
          })}
          {@render tables([{ what: COPY.mktColSold, href: volume.deals.sourceUrl }])}
        </details>
      {/if}
    </section>

    <section id="deal">
      <h2>
        <span class="l-bg">Колко се плаща за едно жилище</span>
        <span class="l-en">What people pay for a home</span>
      </h2>
      {#if deal.avg.value}
        <!-- The gap between the two is never printed as a ratio: each is a mean
             over a different mix, new homes weighted to the cities and older
             ones taking in the whole country. The two figures are here and the
             subtraction is the reader's. -->
        <p class="answer">
          <span class="l-bg">
            През {periodMonths(deal.period, "bg")} средно <b>{euro(deal.avg.value, "bg")}</b>:
            {euro(deal.newBuild, "bg")} за ново и
            {euro(deal.existing, "bg")} за старо. В сметката са и апартаментите в София, и къщите на село.
          </span>
          <span class="l-en">
            In {periodMonths(deal.period, "en")} <b>{euro(deal.avg.value, "en")}</b> on average:
            {euro(deal.newBuild, "en")} for a new home and {euro(deal.existing, "en")} for a resale. That
            takes in flats in Sofia and village houses alike.
          </span>
        </p>
        <!-- The two lines apart, never one for the total: a mean over whatever
             sold moves with the mix, and a line invites the reading the mix will
             not support. -->
        {#if dealNewSeries.points.length > 4}
          {@render lineChart({
            title: COPY.mktTitleDeal,
            lines: [
              { series: dealNewSeries, key: COPY.mktKeyNew },
              { series: dealExistingSeries, key: COPY.mktKeyExisting, cls: "second" },
            ],
            axis: niceTicks(dealScale.min, dealScale.max, 4),
            show: money,
            aria: t(COPY.mktChartDeal, $lang, {
              from: at(dealNewSeries.from),
              to: at(dealNewSeries.to),
              new: fmt0(dealNewSeries.latest?.value),
              existing: fmt0(dealExistingSeries.latest?.value),
            }),
          })}
          {@render src(whose(dealNewSeries, exact(deal.avg)), COPY.mktOurs, takeDeal)}
        {/if}
        <details class="method">
          {@render howHead()}
          {@render ourSum(
            {
              bg:
                `средното е платеното общо, разделено на броя на жилищата: ` +
                `${euro(deal.totalValue, "bg")} за ${fmt0(deal.deals)} жилища. В цената са земята ` +
                `под жилището и ДДС при новите, но не и нотариусът, комисионата и банковите такси.`,
              en:
                `the average is the total paid divided by the number of homes: ` +
                `${euro(deal.totalValue, "en")} for ${fmt0(deal.deals)}. The price takes in the ` +
                `land under the home and VAT on new ones, and leaves out the notary, the agency ` +
                `commission and the bank fees.`,
            },
            deal.avg.derivedFrom
          )}
          {#if deal.carried}{@render note(carriedNote(deal.carried))}{/if}
          <!-- A national figure on the gross wage, where the city table divides
               by the take-home one: named here and not on a tile, where the two
               read as one measure that contradicts itself. -->
          {#if dealYears.value != null}
            {@render ourSum(
              {
                bg:
                  `${euro(deal.avg.value, "bg")} са колкото средната брутна заплата в страната за ${fmt(dealYears.value)} години (НСИ, ${periodMonths(dealYears.wagePeriod, "bg")}${dealYears.wagePreliminary ? ", предварителни данни" : ""}). В таблицата по градове годините са сметнати със ` +
                  `заплатата на ръка и с обявените цени, затова числата са други.`,
                en:
                  `going by NSI's ${dealYears.wagePreliminary ? "preliminary " : ""}wage figure for ${periodMonths(dealYears.wagePeriod, "en")}, ${euro(deal.avg.value, "en")} is ${fmt(dealYears.value)} years of the country's ` +
                  `average gross wage. The city table uses take-home pay and asking prices, so its figures differ.`,
              },
              dealYears.derivedFrom
            )}
          {/if}
          {@render numbersTable({
            open: countLabel(COPY.mktOpenQuarters, dealNewSeries.points.length),
            name: COPY.mktTblDealNumbers,
            cols: [COPY.mktColAvgNew, COPY.mktColAvgExisting],
            rows: rowsOf(dealNewSeries, [dealExistingSeries]),
            format: (v) => (v == null ? "—" : money(v)),
            from: whose(dealNewSeries, exact(deal.avg)),
          })}
          {@render numbersTable({
            open: COPY.mktOpenDealSums,
            name: COPY.mktTblDeal,
            cols: [COPY.mktColTotalPaid, COPY.mktColCount, COPY.mktColAvgPaid],
            head: COPY.mktColKind,
            rows: [
              [COPY.mktRowTotal, deal.totalValue, deal.deals, deal.avg.value],
              [COPY.mktRowNew, deal.newValue, deal.newDeals, deal.newBuild],
              [COPY.mktRowExisting, deal.existingValue, deal.existingDeals, deal.existing],
            ].map(([label, ...values]) => ({ period: label.en, label, values })),
            format: (v, i) => (i === 1 ? fmt0(v) : money(v)),
            from: deal.carried
              ? [
                  announced(volume.carried, COPY.mktSrcSales),
                  announced(deal.carried, COPY.mktSrcPaid),
                  {
                    who: COPY.srcEurostat,
                    when: when(deal.carried.from),
                    href: exact(deal.avg),
                  },
                ]
              : [{ who: COPY.srcEurostat, when: when(deal.period), href: exact(deal.avg) }],
          })}
          {@render tables([
            { what: COPY.mktColTotalPaid, href: deal.avg.sourceUrl },
            { what: COPY.mktColSold, href: volume.deals.sourceUrl },
          ])}
        </details>
        <p class="onward">
          <span class="l-bg">
            <a href="/sdelka/">Нотариус, данък и комисиона: колко излизат →</a>
          </span>
          <span class="l-en">
            <a href={langHref("/sdelka/", "en")}>Notary, tax and commission: what they come to →</a>
          </span>
        </p>
      {/if}
    </section>
  </div>

  <div class="pair">
    <div class="col">
      <section id="credit">
        <h2>
          <span class="l-bg">Лихвата по жилищните кредити</span>
          <span class="l-en">Interest on home loans</span>
        </h2>
        {#if first.rate.value != null}
          {@const rates = first.rate.series}
          {@const ratesFrom = first.rate.banks.map((bank) => ({
            who: bankOf(bank.source),
            when: bank.from === bank.to ? when(bank.to) : spanned(bank),
            href: bank.sourceUrl,
          }))}
          {@const pct2 = (v) => percentShare(v, 2, $lang)}
          <p class="answer">
            <span class="l-bg">
              През {monthsOf(first.rate.refPeriod)} средната лихва по новите жилищни кредити беше
              <b>{pct2(first.rate.value)}</b>. През {monthsOf(rates.from)} беше {pct2(
                rates.first?.value
              )}.
            </span>
            <span class="l-en">
              In {periodMonths(first.rate.refPeriod, "en")} new home loans averaged
              <b>{pct2(first.rate.value)}</b> interest. In {periodMonths(rates.from, "en")} it was {pct2(
                rates.first?.value
              )}.
            </span>
          </p>
          {#if rates.points.length > 12}
            {@render lineChart({
              title: COPY.mktTitleRate,
              lines: [{ series: rates, key: COPY.mktTitleRate }],
              axis: niceTicks(0, rates.max, 3),
              show: pct2,
              tick: (v) => (Number.isInteger(v) ? percentShare(v, 0, $lang) : pct2(v)),
              h: CH_LOW,
              aria: t(COPY.mktChartRate, $lang, {
                from: at(rates.from),
                to: at(rates.to),
                peak: pct2(rates.peak?.value),
                peakAt: at(rates.peak?.period),
                low: pct2(rates.trough?.value),
                lowAt: at(rates.trough?.period),
                last: pct2(rates.latest?.value),
              }),
            })}
          {/if}
          {@render src(ratesFrom)}
          <details class="method">
            {@render howHead()}
            {@render note({
              bg:
                `Това е средната лихва за всички банки. Банката, която е отпуснала повече кредити през месеца, тежи повече в нея. ` +
                `Таксите на банките не са включени. До приемането на еврото се броят ` +
                `кредитите в левове, а след това тези в евро.`,
              en:
                `The average over every bank, weighted by what each lent in the month. The bank's ` +
                `fees are not included. Until the euro was adopted loans in leva are counted, and from ` +
                `then on loans in euro.`,
            })}
            {@render numbersTable({
              open: countLabel(COPY.mktOpenMonths, rates.points.length),
              name: COPY.mktTblRateNumbers,
              cols: [COPY.mktTitleRate],
              rows: rowsOf({ ...rates, flags: null }),
              format: pct2,
              from: ratesFrom,
            })}
          </details>
          <p class="onward">
            <span class="l-bg"><a href="/credit/">Колко ще е вноската ти →</a></span>
            <span class="l-en">
              <a href={langHref("/credit/", "en")}>What your payment would be →</a>
            </span>
          </p>
        {/if}
      </section>

      <section id="rent">
        <h2>
          <span class="l-bg">Наемите</span>
          <span class="l-en">Rents</span>
        </h2>
        {#if rent?.value != null}
          {@const moved = direction(rent.value)}
          <p class="answer">
            <span class="l-bg">
              За една година, до {periodMonths(rent.refPeriod, "bg")}, наемите за жилища и гаражи {#if moved === "flat"}не
                са се променили{:else}{moved === "up" ? "поскъпнаха" : "поевтиняха"}
                {bgWith(abs1(rent.value))} <b>{abs1(rent.value)}%</b>{/if}.
            </span>
            <span class="l-en">
              In the year to {periodMonths(rent.refPeriod, "en")}, the rents people pay for homes
              and garages
              {#if moved === "flat"}did not change{:else}{moved === "up" ? "rose" : "fell"} by
                <b>{abs1(rent.value)}%</b>{/if}.
            </span>
          </p>
          {@render src([{ who: COPY.srcEurostat, when: when(rent.refPeriod), href: exact(rent) }])}
        {/if}
        <!-- Both indices are 100 in one year, so one scale holds the pair and
             reads in euro, the way the prices chart does. -->
        {#if rentLines}
          {@const { rents, homes, baseYear } = rentLines}
          {@render lineChart({
            title: filled(COPY.mktTitleRent100, () => ({ year: baseYear })),
            lines: [
              { series: rents, key: COPY.mktKeyRents },
              ...(homes
                ? [{ series: homes, key: COPY.mktKeyHomes, cls: "second", grid: homes.grid }]
                : []),
            ],
            axis: niceTicks(0, Math.max(rents.max, homes?.max ?? 0), 4),
            show: per100,
            base: 100,
            named: true,
            aria:
              t(COPY.mktChartRent, $lang, {
                base: baseYear,
                from: at(rents.from),
                to: at(rents.to),
                last: per100(rents.latest.value),
              }) +
              (homes
                ? t(COPY.mktChartRentHomes, $lang, {
                    to: at(homes.to),
                    last: per100(homes.latest.value),
                  })
                : ""),
          })}
          {@render src([
            {
              who: COPY.srcEurostat,
              when: spanned(rents),
              href: rents.apiUrl,
              what: COPY.mktKeyRents,
            },
            ...(homes
              ? whose(homes, exact(homes)).map((item) => ({ ...item, what: COPY.mktKeyHomes }))
              : []),
          ])}
          <details class="method">
            {@render howHead()}
            {@render note({
              bg:
                `Наемите са тези, които хората плащат, а не тези в обявите, и са по месеци. ` +
                `Цените на жилищата са по тримесечия и излизат по-късно.`,
              en:
                `The rents are the ones people pay, not the ones in adverts, and come by month. ` +
                `Home prices come by quarter and later.`,
            })}
            {#if homes?.carried}{@render note(
                carriedNote(homes.carried, COPY.mktCarriedIndexNote)
              )}{/if}
            {@render numbersTable({
              open: countLabel(COPY.mktOpenMonths, rents.points.length),
              name: filled(COPY.mktTblRentNumbers, () => ({ year: baseYear })),
              cols: [COPY.mktKeyRents],
              rows: rowsOf(rents),
              format: (v) => money(v, 2),
              from: [{ who: COPY.srcEurostat, when: spanned(rents), href: rents.apiUrl }],
            })}
            {@render tables([
              { what: COPY.mktKeyRents, href: rents.sourceUrl },
              ...(homes ? [{ what: COPY.mktKeyHomes, href: homes.sourceUrl }] : []),
            ])}
          </details>
        {/if}
      </section>
    </div>

    <div class="col">
      <section id="supply">
        <h2>
          <span class="l-bg">Колко нови жилища ще се строят</span>
          <span class="l-en">How many new homes are on the way</span>
        </h2>
        {#if supply.permits.annual.points.length > 4}
          {@const { annual, running, drawn, counted, count } = supply.permits}
          {@const quarter = supply.permits.changePct}
          {@const permitsK = (v) => t(COPY.mktPermitsK, $lang, { n: fmt(v) })}
          {@const part = running ? SOFAR[running.quarters] : null}
          {@const ofNsi = {
            who: COPY.srcNsi,
            when: running
              ? filled(COPY.mktSofarOf, (lang) => ({ part: part[lang], year: running.year }))
              : when(counted.refPeriod),
            href: counted.sourceUrl,
          }}
          {@const ofEurostat = {
            who: COPY.srcEurostat,
            when: spanned({ from: annual.from, to: annual.refPeriod }),
            href: exact(annual),
          }}
          <!-- The year so far against the same months of the one before, then
               the newest quarter alone: said first, one quarter's fall reads as
               the year's, and the year may have barely moved. -->
          {#if running}
            {@const moved = running.changePct}
            <p class="answer">
              <span class="l-bg">
                През {part.bg} на {running.year}&nbsp;г. разрешение за строеж получиха
                <b>{fmt(running.value)}&nbsp;хил.</b>
                нови жилища{#if moved != null}, {#if direction(moved) === "flat"}колкото{:else}{bgWith(
                      abs1(moved)
                    )}
                    {abs1(moved)}% {direction(moved) === "up" ? "повече" : "по-малко"}, отколкото{/if}
                  за същите месеци година по-рано{/if}. За цялата {annual.to}&nbsp;г. бяха {fmt(
                  annual.latest.value
                )}&nbsp;хил.{#if annual.latestIsMost}, най-много от {annual.from}&nbsp;г. насам.{/if}
              </span>
              <span class="l-en">
                In the {part.en} of {running.year} building permits were issued for
                <b>{fmt(running.value)} thousand</b>
                new homes{#if moved != null}, {#if direction(moved) === "flat"}as many as{:else}{abs1(
                      moved
                    )}% {direction(moved) === "up" ? "more" : "fewer"} than{/if} in the same months a
                  year earlier{/if}. The whole of {annual.to} had {fmt(annual.latest.value)} thousand{#if annual.latestIsMost},
                  the most since {annual.from}{/if}.
              </span>
            </p>
          {:else}
            <p class="answer">
              <span class="l-bg">
                През {annual.to}&nbsp;г. разрешение за строеж получиха
                <b>{fmt(annual.latest.value)}&nbsp;хил.</b> нови жилища.
                {#if annual.latestIsMost}Това е най-много от {annual.from}&nbsp;г. насам.{:else}Най-много
                  бяха през {annual.peak.period}&nbsp;г.: {fmt(annual.peak.value)}&nbsp;хил.{/if}
              </span>
              <span class="l-en">
                In {annual.to} building permits were issued for
                <b>{fmt(annual.latest.value)} thousand</b>
                new homes. {#if annual.latestIsMost}That is the most since {annual.from}.{:else}The
                  highest figure was {fmt(annual.peak.value)} thousand, in {annual.peak
                    .period}.{/if}
              </span>
            </p>
          {/if}
          {#if quarter.value != null}
            {@const fell = direction(quarter.value)}
            <p>
              <span class="l-bg">
                Само през {periodMonths(quarter.refPeriod, "bg")} бяха {#if count.value != null}{fmt(
                    count.value / 1000
                  )}&nbsp;хил.,&nbsp;{/if}{#if fell === "flat"}колкото{:else}{bgWith(
                    abs1(quarter.value)
                  )}
                  {abs1(quarter.value)}% {fell === "up" ? "повече" : "по-малко"}, отколкото{/if} година
                по-рано.
              </span>
              <span class="l-en">
                {periodMonths(quarter.refPeriod, "en")} alone had {#if count.value != null}{fmt(
                    count.value / 1000
                  )} thousand,&nbsp;{/if}{#if fell === "flat"}as many as{:else}{abs1(
                    quarter.value
                  )}% {fell === "up" ? "more" : "fewer"} than{/if} a year earlier.
              </span>
            </p>
          {/if}
          {@render barChart({
            title: COPY.mktPermitsUnit,
            series: drawn,
            show: permitsK,
            tick: fmt0,
            sofar: running?.byYear ?? null,
            said: running
              ? (i) => {
                  const { period, value } = drawn.points[i];
                  const whole = period === running.year ? null : value;
                  return [
                    at(period),
                    ...(whole === null
                      ? []
                      : [`${t(COPY.mktWholeYear, $lang)} ${permitsK(whole)}`]),
                    ...(running.byYear[period] == null
                      ? []
                      : [`${t(part, $lang)} ${permitsK(running.byYear[period])}`]),
                  ].join(" · ");
                }
              : undefined,
            keys: running
              ? [
                  { cls: "part", label: part },
                  { cls: "season", label: COPY.mktRestOfYear },
                ]
              : [],
            aria: running
              ? t(COPY.mktChartPermitsRunning, $lang, {
                  from: at(drawn.from),
                  to: at(drawn.to),
                  part: t(part, $lang),
                  peak: fmt(annual.peak?.value),
                  peakAt: at(annual.peak?.period),
                  low: fmt(annual.trough?.value),
                  lowAt: at(annual.trough?.period),
                  last: fmt(running.value),
                  before: fmt(running.yearAgo),
                })
              : t(COPY.mktChartPermits, $lang, {
                  from: at(annual.from),
                  to: at(annual.to),
                  peak: fmt(annual.peak?.value),
                  peakAt: at(annual.peak?.period),
                  low: fmt(annual.trough?.value),
                  lowAt: at(annual.trough?.period),
                  last: fmt(annual.latest?.value),
                }),
          })}
          <!-- Two datasets, so two links: the yearly one does not carry the
             quarter's change. -->
          {@render src(
            [
              ...(running || counted.years.length ? [ofNsi] : []),
              ofEurostat,
              ...(quarter.method
                ? []
                : [
                    {
                      who: COPY.srcEurostat,
                      when: when(quarter.refPeriod),
                      what: COPY.mktSrcQuarterChange,
                      href: exact(quarter),
                    },
                  ]),
            ],
            running || counted.years.length ? COPY.mktOursSums : null,
            takePermits
          )}
          <details class="method">
            {@render howHead()}
            {@render note({
              bg:
                `Разрешението е само план: жилището може да се построи години по-късно или изобщо да не се построи. ` +
                `Броят се жилищата в жилищни сгради, без общежития и социални домове.`,
              en:
                `A permit is a plan: the home may be built years later or never. The count is of ` +
                `homes in residential buildings, without halls of residence and care homes.`,
            })}
            {#if running}
              {@render ourSum(
                {
                  bg:
                    `Евростат дава броя чак след края на годината, а НСИ на всеки три месеца. ` +
                    `Затова за ${running.year}\u00a0г. събираме тримесечията на НСИ. За годините, ` +
                    `които таблицата на НСИ не показва, делим годишния брой според тримесечните данни на ` +
                    `Евростат.`,
                  en:
                    `Eurostat counts the permits only once the year is over, and NSI every three ` +
                    `months. So for ${running.year} we add up NSI's quarters. For the years NSI's table ` +
                    `does not show, we split the yearly count by Eurostat's quarterly figures.`,
                },
                running.derivedFrom
              )}
            {/if}
            {@render numbersTable({
              open: countLabel(COPY.mktOpenYears, drawn.points.length),
              name: COPY.mktTblPermitsNumbers,
              cols: running ? [part, COPY.mktWholeYear] : [COPY.mktColPermits],
              rows: running
                ? [...drawn.points].reverse().map(({ period, value }) => ({
                    period,
                    values: [
                      running.byYear[period] ?? null,
                      period === running.year ? null : value,
                    ],
                    ahead: period === running.year || counted.years.includes(period),
                  }))
                : rowsOf(drawn),
              format: (v) => fmt(v),
              from: [...(running || counted.years.length ? [ofNsi] : []), ofEurostat],
            })}
            {@render tables([
              { what: COPY.mktTblByYear, href: annual.sourceUrl },
              { what: COPY.mktTblByQuarter, href: quarter.sourceUrl },
            ])}
          </details>
        {/if}
      </section>

      {#if supply.costAgainstPrice.lines.every((l) => l.points.length > 4)}
        {@const cost = supply.costAgainstPrice}
        {@const costLine = cost.lines.find((l) => l.key === "cost")}
        {@const priceLine = cost.lines.find((l) => l.key === "newBuildPrice")}
        {@const costKey = statusLettersUsed([costLine.flags])}
        <details class="fold" id="cost">
          <summary>
            <span class="dc-caret" aria-hidden="true">›</span>
            <h2>
              <span class="l-bg">Колко струва да се построи</span>
              <span class="l-en">What it costs to build</span>
            </h2>
          </summary>
          <p class="answer">
            <span class="l-bg">
              Строеж, който през {cost.baseYear}&nbsp;г. струваше 100&nbsp;€, през
              {periodMonths(cost.to, "bg")} беше
              <b>{per100(costLine.latest.value)}</b>. Новото жилище от 100&nbsp;€ стана
              <b>{per100(priceLine.latest.value)}</b>.
            </span>
            <span class="l-en">
              Building work that cost €100 in {cost.baseYear} cost
              <b>{per100(costLine.latest.value)}</b>
              in {periodMonths(cost.to, "en")}. A new home went from €100 to
              <b>{per100(priceLine.latest.value)}</b>.
            </span>
          </p>
          <!-- Beside the figures and not in the method: 231 over 178 reads as
             building at a loss until this is said. -->
          <p>
            <span class="l-bg">
              Това са две отделни сметки и не се събират. Строежът е само материалите и трудът, а в
              цената на жилището са и земята, ДДС и печалбата на строителя.
            </span>
            <span class="l-en">
              These are two separate figures, not to be added together. Building work is only
              materials and labour; the price of a home also includes the land, VAT and the
              builder's profit.
            </span>
          </p>
          {@render lineChart({
            title: filled(COPY.mktTitlePer100, () => ({ year: cost.baseYear })),
            lines: [
              { series: costLine, key: COPY.mktKeyCost },
              { series: priceLine, key: COPY.mktKeyNewPrice, cls: "second" },
            ],
            axis: niceTicks(0, cost.scale.max, 4),
            show: per100,
            base: 100,
            aria: t(COPY.mktChartCost, $lang, {
              year: cost.baseYear,
              from: at(cost.from),
              to: at(cost.to),
              cost: per100(costLine.latest?.value),
              price: per100(priceLine.latest?.value),
            }),
          })}
          {@render src(
            [
              { who: COPY.srcEurostat, when: spanned(costLine), href: exact(costLine) },
              ...(priceLine.carried ? [announced(priceLine.carried)] : []),
            ],
            COPY.mktOursNewPrice,
            takeCost
          )}
          <details class="method">
            {@render howHead()}
            {@render ourSum(
              {
                bg:
                  `цените на новите жилища са разделени на средната си стойност за ${cost.baseYear}\u00a0г., за да ` +
                  `тръгват и двете линии от 100 € в една и съща година.`,
                en:
                  `the prices of new homes are divided by their own ${cost.baseYear} average, so both ` +
                  `lines are €100 in the same year.`,
              },
              priceLine.derivedFrom
            )}
            {#if priceLine.carried}{@render note(
                carriedNote(priceLine.carried, COPY.mktCarriedIndexNote)
              )}{/if}
            {@render numbersTable({
              open: countLabel(COPY.mktOpenQuarters, costLine.points.length),
              name: COPY.mktTblCostNumbers,
              cols: [COPY.mktKeyCost, COPY.mktKeyNewPrice],
              rows: rowsOf(costLine, [priceLine]),
              format: (v, i, carried) => money(v, carried ? 0 : 2),
              flagged: true,
              from: [
                { who: COPY.srcEurostat, when: spanned(costLine), href: exact(costLine) },
                {
                  who: COPY.srcEurostat,
                  when: spanned(priceLine),
                  what: COPY.mktKeyNewPrice,
                  href: exact(priceLine),
                },
              ],
              explain: costKey.length
                ? {
                    bg: `${COPY.mktCostFlagsLead.bg} ${costKey.map((l) => FLAG_COPY[l].bg).join(" · ")}`,
                    en: `${COPY.mktCostFlagsLead.en} ${costKey.map((l) => FLAG_COPY[l].en).join(" · ")}`,
                  }
                : null,
            })}
            {@render tables([
              { what: COPY.mktKeyCost, href: costLine.sourceUrl },
              { what: COPY.mktKeyNewPrice, href: priceLine.sourceUrl },
            ])}
          </details>
        </details>
      {/if}
    </div>
  </div>

  <!-- House prices across the EU, the speed of the rise and never the level. The
       two switches pick which of the six published rankings the table shows: a
       view over figures already on the page, never a figure of the reader's. -->
  <section id="eu" class="desk">
    <div class="say">
      <h2>
        <span class="l-bg">Къде в ЕС жилищата поскъпват най-много</span>
        <span class="l-en">Where in the EU home prices rise most</span>
      </h2>
      {#if euRank.bg}
        <p class="answer">
          <span class="l-bg">
            {#if euSpan === "year"}За една година,{:else if euSpan === "five"}За пет години,{:else}От
              {euShown.baseYear}&nbsp;г.{/if} до {periodMonths(euRank.to, "bg")}{euSide === "real"
              ? `, ${COPY.mktKeyReal.bg}`
              : ""}: България <b>{percentSigned(euRank.bg.value, 1, "bg")}</b>{#if euRank.eu},
              средно за ЕС {percentSigned(euRank.eu.value, 1, "bg")}{/if}. Това е {ordinalDay(
              euRank.bg.rank,
              "bg"
            )} място по поскъпване от {euRank.of} държави.
          </span>
          <span class="l-en">
            {#if euSpan === "year"}Over a year,{:else if euSpan === "five"}Over five years,{:else}From
              {euShown.baseYear}{/if} to {periodMonths(euRank.to, "en")}{euSide === "real"
              ? `, ${COPY.mktKeyReal.en}`
              : ""}: Bulgaria
            <b>{percentSigned(euRank.bg.value, 1, "en")}</b>{#if euRank.eu}, the EU average {percentSigned(
                euRank.eu.value,
                1,
                "en"
              )}{/if}. That is {ordinalDay(euRank.bg.rank, "en")} of {euRank.of} countries, biggest rise
            first.
          </span>
        </p>
        <!-- What the rank is NOT: a place near the top under a heading about
             prices is quoted as one of the dearest countries. -->
        <p>
          <span class="l-bg">
            Тук се сравнява колко са поскъпнали жилищата, а не къде са най-скъпи.
          </span>
          <span class="l-en">
            This compares how much home prices have risen, not where homes cost the most.
          </span>
        </p>
        <div class="switches">
          <div class="seg" role="group" aria-label={t(COPY.mktEuGroupSpan, $lang)}>
            {#each EU_HORIZONS as key (key)}
              <button
                type="button"
                class="segbtn"
                aria-pressed={euSpan === key}
                onclick={() => (euSpan = key)}
              >
                {spanLabel(key, $lang)}
              </button>
            {/each}
          </div>
          <div class="seg" role="group" aria-label={t(COPY.mktEuGroupSide, $lang)}>
            {#each [["nominal", COPY.mktKeyNominal], ["real", COPY.mktKeyReal]] as [key, label] (key)}
              <button
                type="button"
                class="segbtn"
                aria-pressed={euSide === key}
                onclick={() => (euSide = key)}
              >
                {t(label, $lang)}
              </button>
            {/each}
          </div>
          {#if euSide === "real"}
            <p class="src-line">{t(COPY.mktRealBy, $lang)}</p>
          {/if}
        </div>
      {/if}
    </div>
    <div class="show">
      {#if euRank.bg}
        {#snippet euCells(row)}
          <td class="num">{row.rank ?? "—"}</td>
          <th scope="row">{@render both(geo(row.geo))}</th>
          <td class="num">
            {@render signedBar(row.value, euTable.scale)}<span class="v">{pct(row.value)}</span>
          </td>
        {/snippet}
        {@render listTable({
          id: "eu",
          name: t(COPY.mktTblEu, $lang),
          cols: [
            { label: COPY.mktColRank, num: true },
            { label: COPY.mktColCountry },
            {
              label: { bg: spanLabel(euSpan, "bg"), en: spanLabel(euSpan, "en") },
              num: true,
            },
          ],
          rows: euTable.rows,
          near: nearRows(euTable.rows, isOurs),
          more: countLabel(COPY.mktAllCountries, euRank.of),
          marked: (row) => row.geo === "BG" || row.geo === eu.neighbour,
          quiet: (row) => row.rank === null,
          cell: euCells,
        })}
        {@render src(
          [
            {
              who: COPY.srcEurostat,
              when:
                euSpan === "year"
                  ? when(euRank.to)
                  : {
                      bg: `${periodLong(euRank.from, "bg")} – ${periodLong(euRank.to, "bg")}`,
                      en: `${periodLong(euRank.from, "en")} – ${periodLong(euRank.to, "en")}`,
                    },
              href: exact(euRank),
            },
          ],
          euRank.method ? COPY.mktOurs : null,
          takeEu
        )}
      {/if}
    </div>
    <div class="more">
      {#if euShown.lines.find((l) => l.geo === "BG")?.points.length > 8}
        {@const bgLine = euShown.lines.find((l) => l.geo === "BG")}
        {@const nbLine = euShown.lines.find((l) => l.geo === eu.neighbour)}
        {@const euLine = euShown.lines.find((l) => l.geo !== "BG" && l.geo !== eu.neighbour)}
        {@const lines = [
          { series: bgLine, key: geo("BG") },
          { series: nbLine, key: geo(eu.neighbour), cls: "second" },
          { series: euLine, key: geo("EU27_2020"), cls: "second third" },
        ].filter((l) => l.series)}
        {@render lineChart({
          side: true,
          h: CH_TALL,
          title: filled(COPY.mktTitlePer100, () => ({ year: euShown.baseYear })),
          lines,
          axis: niceTicks(0, euShown.scale.max, 4),
          show: per100,
          base: 100,
          aria: t(COPY.mktChartEu, $lang, {
            side: t(euSide === "real" ? COPY.mktChartEuReal : COPY.mktChartEuPaid, $lang),
            nbName: t(geo(eu.neighbour), $lang),
            from: at(bgLine.from),
            to: at(bgLine.to),
            year: euShown.baseYear,
            bg: per100(bgLine.points.at(-1)?.value),
            nb: per100(nbLine?.points.at(-1)?.value),
            eu: per100(euLine?.points.at(-1)?.value),
          }),
        })}
        {@render src([{ who: COPY.srcEurostat, when: spanned(bgLine), href: exact(bgLine) }])}
        <details class="method">
          {@render howHead()}
          {@render note({
            bg:
              `Класирани са държавите членки, без средните за ЕС и еврозоната. Две държави с еднакво число след закръглянето делят едно място. На графиката всяка държава тръгва от 100 €: най-горе е тази, в която жилищата са поскъпнали най-много, а не тази, в която са най-скъпи.` +
              (euSide === "real"
                ? ` Поскъпването на всичко останало Евростат смята по всички разходи на ` +
                  `домакинствата.`
                : "") +
              (euRank.unpublished.length
                ? ` Евростат не публикува такова число за ${geoNames(euRank.unpublished, "bg")}.`
                : "") +
              (euRank.missing.length
                ? ` Без число от Евростат за този период: ${geoNames(euRank.missing, "bg")}.`
                : ""),
            en:
              `Member states are ranked, without the averages. Two with the same rounded figure ` +
              `share a place. Every line on the chart starts from its own €100, so the top one ` +
              `rose most and need not have the highest prices.` +
              (euSide === "real"
                ? ` Eurostat counts the rise in everything else over all household spending.`
                : "") +
              (euRank.unpublished.length
                ? ` Eurostat publishes no such figure for ${geoNames(euRank.unpublished, "en")}.`
                : "") +
              (euRank.missing.length
                ? ` No figure from Eurostat for this span: ${geoNames(euRank.missing, "en")}.`
                : ""),
          })}
          {#if euRank.method}
            {@render ourSum(
              {
                bg:
                  euSpan === "base"
                    ? `числото на всяка държава за ${periodMonths(euRank.to, "bg")} срещу средното ` +
                      `ѝ за ${euShown.baseYear}\u00a0г.`
                    : `числото на всяка държава за ${periodMonths(euRank.to, "bg")} срещу същото ` +
                      `тримесечие ${euSpan === "five" ? "пет години" : "година"} по-рано.`,
                en:
                  euSpan === "base"
                    ? `each country's figure for ${periodMonths(euRank.to, "en")} against its ` +
                      `${euShown.baseYear} average.`
                    : `each country's figure for ${periodMonths(euRank.to, "en")} against the same ` +
                      `quarter ${euSpan === "five" ? "five years" : "a year"} earlier.`,
              },
              euRank.derivedFrom
            )}
          {/if}
          {@render numbersTable({
            open: countLabel(COPY.mktOpenQuarters, bgLine.points.length),
            name: COPY.mktTblEuNumbers,
            cols: lines.map((l) => l.key),
            rows: rowsOf(
              bgLine,
              lines.slice(1).map((l) => l.series)
            ),
            format: (v) => money(v, 2),
            from: [{ who: COPY.srcEurostat, when: spanned(bgLine), href: exact(bgLine) }],
          })}
          {@render tables([
            {
              what: euSide === "real" ? COPY.mktKeyHomesReal : COPY.mktKeyHomes,
              href: euRank.sourceUrl,
            },
          ])}
        </details>
      {/if}
      <p class="onward eu">
        <span class="l-bg">
          <a href="/evropa/">Цени, заплати и безработица в ЕС и мястото на България →</a>
        </span>
        <span class="l-en">
          <a href={langHref("/evropa/", "en")}>
            Prices, pay and jobs across the EU, and where Bulgaria stands →
          </a>
        </span>
      </p>
    </div>
  </section>

  <!-- **Folded, and opening on whose money it is.** Beside a loan rate a share
         of the price reads as what a bank will lend the reader, and this is every
         buyer in the country at once. Lending is counted two ways and neither is
         the borrowed share: the growth in the banks' loans misses what repayments
         hid, and new lending also pays for repairs and plots. -->
  {#if borrowed.between}
    {@const { opens, closes, low, high } = borrowed.between}
    <details class="fold" id="borrowed">
      <summary>
        <span class="dc-caret" aria-hidden="true">›</span>
        <h2>
          <span class="l-bg">Колко от парите за жилища в страната са от кредити</span>
          <span class="l-en">How much of what is paid for homes is borrowed</span>
        </h2>
        <span class="in">
          <span class="l-bg">за всички купувачи заедно, не за твоя кредит</span>
          <span class="l-en">for every buyer together, not for your loan</span>
        </span>
      </summary>
      <p class="answer">
        <span class="l-bg">
          За всички купувачи в страната заедно: на всеки 100&nbsp;€, платени за жилища от
          {periodLong(opens, "bg")} до {periodLong(closes, "bg")}, се падат {#if low < 0}най-много{:else}между
            <b>
              {euro(low, "bg")}
            </b> и{/if}
          <b>{euro(high, "bg")}</b> жилищни кредити. Част от тях са за ремонт, парцел или строеж.
        </span>
        <span class="l-en">
          Across all buyers in the country, for every €100 paid for homes from
          {periodLong(opens, "en")} to {periodLong(closes, "en")} there were {#if low < 0}at most{:else}between
            <b>
              {euro(low, "en")}
            </b> and{/if}
          <b>{euro(high, "en")}</b> of home loans. Some of those are for repairs, plots or self-building.
        </span>
      </p>
      <p>
        <span class="l-bg">
          Виж в <a href="/credit/#limits">кредитния калкулатор</a> колко може да ти даде банката.
        </span>
        <span class="l-en">
          <a href={langHref("/credit/#limits", "en")}>The loan calculator</a> shows how much a bank may
          lend you.
        </span>
      </p>
      {#if low >= 0 && high <= 100}
        {@render shareBar(
          [
            { cls: "occupied", share: low, label: COPY.mktBarLoan, value: money(low) },
            {
              cls: "unoccupied",
              share: high - low,
              label: COPY.mktBarMaybe,
              value: money(Math.round(high) - Math.round(low)),
            },
            {
              cls: "rest",
              share: 100 - high,
              label: COPY.mktBarOwn,
              value: money(100 - Math.round(high)),
            },
          ],
          t(COPY.mktBarAria, $lang, {
            from: at(opens),
            to: at(closes),
            low: money(low),
            high: money(high),
          })
        )}
      {/if}
      {@render src(
        [
          { who: COPY.srcEurostat, when: yearTo(closes), href: exact(borrowed.net) },
          ...(borrowed.net.carried ? [announced(borrowed.net.carried)] : []),
          { who: COPY.srcBnb, when: yearTo(closes), href: borrowed.lenderUrls.net },
          { who: COPY.mktSrcEcb, when: yearTo(closes), href: borrowed.lenderUrls.gross },
        ],
        COPY.mktOurs
      )}
      <details class="method">
        {@render howHead()}
        {@render note({
          bg:
            `Кредитите се броят по два начина. По-малкото показва с колко са нараснали жилищните ` +
            `кредити в банките, тоест отпуснатото минус погасеното. Когато хората погасяват ` +
            `повече, отколкото теглят, то пада под нулата. По-голямото е сумата на новите жилищни ` +
            `кредити, без старите, за които само е договорена нова лихва. И двете се делят на ` +
            `платеното от домакинствата за жилища през същото време.`,
          en:
            `The loans are counted in two ways. The smaller figure is how much the banks' home loans grew: what was lent less what was repaid. When people repay more than they borrow, it falls below zero. The bigger figure is the sum of new home loans, leaving out old ones where only a new rate was agreed. Both are divided by what households paid for homes ` +
            `over the same time.`,
        })}
        {@render ourSum(
          {
            bg:
              `числата за кредитите са на БНБ и ЕЦБ, а числото за парите, платени за жилища, е на Евростат.` +
              (borrowed.convertedBefore
                ? ` Преди ${periodLong(borrowed.convertedBefore, "bg")} са събрани кредитите в левове, превърнати в евро по официалния курс, и тези в евро.`
                : ""),
            en:
              `the lending figures are from Bulgaria's central bank (BNB) and the ECB, and what was paid for homes is from Eurostat.` +
              (borrowed.convertedBefore
                ? ` Before ${periodLong(borrowed.convertedBefore, "en")} the loans in leva, converted ` +
                  `at the official rate, and the ones in euro are added together.`
                : ""),
          },
          borrowed.derivedFrom
        )}
        {#if borrowed.net.carried}{@render note(carriedNote(borrowed.net.carried))}{/if}
        {@render numbersTable({
          open: countLabel(COPY.mktOpenYearsTo, borrowed.net.points.length),
          name: COPY.mktTblBorrowedNumbers,
          head: COPY.mktColYearTo,
          cols: [COPY.mktColBorrowed, COPY.mktColBorrowedGross],
          rows: rowsOf(borrowed.net, [borrowed.gross]).map((row) => ({
            ...row,
            label: when(closingMonth(row.period)),
          })),
          format: share,
          from: [
            ...whose(borrowed.net, exact(borrowed.net)),
            { who: COPY.srcBnb, when: spanned(borrowed.net), href: borrowed.lenderUrls.net },
            {
              who: COPY.mktSrcEcb,
              when: spanned(borrowed.gross),
              href: borrowed.lenderUrls.gross,
            },
          ],
        })}
        {@render tables([{ what: COPY.mktColTotalPaid, href: borrowed.net.sourceUrl }])}
      </details>
    </details>
  {/if}

  <!-- How homes are lived in, against every member. Both shares are levels every
       country shares, so unlike the two rankings above this one does compare
       countries. -->
  <!-- What a reader looking for a home does not come for, closed under a heading
       each and still in the served page. The id is on the disclosure, so a link
       to it, or to a section inside it, opens it (`lib/fragment.js`). -->
  <details class="fold" id="living">
    <summary>
      <span class="dc-caret" aria-hidden="true">›</span>
      <h2>
        <span class="l-bg">Как живеят хората</span>
        <span class="l-en">How people live</span>
      </h2>
      <span class="in">
        <span class="l-bg">
          пренаселени и празни жилища, кой живее в свое и кой под наем, колко отива за сметки
        </span>
        <span class="l-en">crowded and empty homes, owned or rented, the bills</span>
      </span>
    </summary>
    {#if living.overcrowding.bg && living.withParents.bg}
      {@const oc = living.overcrowding}
      {@const wp = living.withParents}
      {@const half = living.halves}
      {@const missing = [...new Set([...oc.missing, ...wp.missing])].sort()}
      <div class="desk">
        <div class="say">
          <p class="answer">
            <span class="l-bg">
              <b>{of100(oc.bg.value)} от 100</b> души в България живеят в пренаселено жилище{#if oc.eu};
                в ЕС са {of100(oc.eu.value)}{/if}. При родителите си живеят
              <b>{of100(wp.bg.value)} от 100</b> души на 25–34 години{#if wp.eu}; в ЕС са {of100(
                  wp.eu.value
                )}{/if}.
            </span>
            <span class="l-en">
              <b>{of100(oc.bg.value)} in 100</b> people in Bulgaria live in an overcrowded home{#if oc.eu};
                in the EU it is {of100(oc.eu.value)}{/if}. Of people aged 25 to 34,
              <b>{of100(wp.bg.value)} in 100</b> live with their parents{#if wp.eu}; in the EU it is {of100(
                  wp.eu.value
                )}{/if}.
            </span>
          </p>
        </div>
        <div class="show">
          {#snippet livingCells(row)}
            <th scope="row">{@render both(geo(row.geo))}</th>
            <td class="num">{share(row.overcrowding)}</td>
            <td class="num">{share(row.withParents)}</td>
          {/snippet}
          {@render listTable({
            id: "living",
            name: t(COPY.mktTblLiving, $lang),
            cols: [
              { label: COPY.mktColCountry, sort: "name" },
              { label: COPY.mktColCrowded, sort: "overcrowding", num: true },
              { label: COPY.mktColWithParents, sort: "withParents", num: true },
            ],
            rows: livingRows,
            near: nearRows(livingRows, isOurs),
            more: countLabel(COPY.mktAllCountries, oc.of),
            marked: (row) => row.geo === "BG" || row.geo === eu.neighbour,
            quiet: (row) => row.average,
            cell: livingCells,
            sort: livingSort,
            onsort: (next) => (livingSort = next),
          })}
          {@render src(
            [
              {
                who: COPY.srcEurostat,
                when: when(oc.year),
                what: COPY.mktSrcCrowded,
                href: exact(oc),
              },
              {
                who: COPY.srcEurostat,
                when: when(wp.year),
                what: COPY.mktSrcParents,
                href: exact(wp),
              },
            ],
            null,
            takeLiving
          )}
        </div>
        <div class="more">
          <details class="method">
            {@render howHead()}
            {@render note({
              bg:
                `Пренаселено е жилище с по-малко стаи, отколкото трябват по мярката на Евростат: ` +
                `една обща, по една за всяка двойка и за всеки друг възрастен, и по една за две ` +
                `деца. При родителите се броят и студентите, които учат в друг град, но живеят от ` +
                `парите на семейството.` +
                (half.belowPoverty != null && half.abovePoverty != null
                  ? ` Сред бедните в пренаселено жилище живеят ${of100(half.belowPoverty)} от 100, ` +
                    `сред останалите ${of100(half.abovePoverty)}.`
                  : "") +
                (half.men != null && half.women != null
                  ? ` При родителите си живеят ${of100(half.men)} от 100 мъже на 25–34 години и ` +
                    `${of100(half.women)} от 100 жени.`
                  : "") +
                (missing.length ? ` Без число от Евростат: ${geoNames(missing, "bg")}.` : "") +
                flagNotes(living.rows, living.overcrowding.year, "bg"),
              en:
                `A home is overcrowded when it has fewer rooms than Eurostat's measure asks for: one shared room, one for each couple and for every other adult, and one for every two children. ` +
                `Living with parents includes students in another town who live on the family's ` +
                `money.` +
                (half.belowPoverty != null && half.abovePoverty != null
                  ? ` Among poor people ${of100(half.belowPoverty)} in 100 live in an overcrowded home, among the rest ${of100(half.abovePoverty)}.`
                  : "") +
                (half.men != null && half.women != null
                  ? ` At ages 25 to 34, ${of100(half.men)} in 100 men and ${of100(half.women)} in 100 women live with their parents.`
                  : "") +
                (missing.length ? ` No figure from Eurostat: ${geoNames(missing, "en")}.` : "") +
                flagNotes(living.rows, living.overcrowding.year, "en"),
            })}
            {@render tables([
              { what: COPY.mktSrcCrowded, href: oc.sourceUrl },
              { what: COPY.mktSrcParents, href: wp.sourceUrl },
            ])}
          </details>
          <!-- A single count taken once, among series that replace themselves every
         quarter: the sentence says so before the date does. -->
          <section id="stock">
            <h2>
              <span class="l-bg">Жилища, в които никой не живее постоянно</span>
              <span class="l-en">Homes with no permanent residents</span>
            </h2>
            {#if structure.dwellings.value && structure.unoccupiedPct.value != null}
              <p class="answer">
                <span class="l-bg">
                  При последното преброяване, през {periodLong(
                    structure.dwellings.refPeriod,
                    "bg"
                  )}&nbsp;г., такива бяха <b>{of100(structure.unoccupiedPct.value)} от 100</b> жилища.
                  Сред тях са и вилите, и вторите жилища.
                </span>
                <span class="l-en">
                  At the last census, in {periodLong(structure.dwellings.refPeriod, "en")}, that was
                  <b>{of100(structure.unoccupiedPct.value)} in 100</b> homes, holiday and second homes
                  among them.
                </span>
              </p>
              <!-- Drawn from the SHARE the wiring computed, never from the two counts
             again, so the bar cannot disagree with the sentence. -->
              {@render shareBar(
                [
                  {
                    cls: "occupied",
                    share: 100 - structure.unoccupiedPct.value,
                    label: COPY.mktStockOccupied,
                    value: fmt0(structure.occupied.value),
                  },
                  {
                    cls: "unoccupied",
                    share: structure.unoccupiedPct.value,
                    label: COPY.mktStockUnoccupied,
                    value: fmt0(structure.unoccupied.value),
                  },
                ],
                t(COPY.mktChartStock, $lang, {
                  occupied: fmt0(structure.occupied.value),
                  unoccupied: fmt0(structure.unoccupied.value),
                  share: fmt(structure.unoccupiedPct.value),
                })
              )}
              {@render src(
                [
                  {
                    who: COPY.srcEurostat,
                    when: when(structure.dwellings.refPeriod),
                    href: exact(structure.dwellings),
                  },
                ],
                COPY.mktOursShare
              )}
              <details class="method">
                {@render howHead()}
                {@render note({
                  bg:
                    `Преброяването се прави веднъж на десет години и само тогава се броят ` +
                    `всички жилища. Пита се дали жилището е нечий постоянен дом, а не дали някой е ` +
                    `спал там, затова сред необитаваните са и жилищата на хора в чужбина.`,
                  en:
                    `A census is taken once in ten years and is the only time anybody counts every home. ` +
                    `It asks whether the home is somebody's permanent one and not whether anyone slept ` +
                    `there, so the homes of people living abroad count as unoccupied too.`,
                })}
                {@render ourSum(
                  {
                    bg:
                      `${fmt0(structure.unoccupied.value)} необитавани от общо ` +
                      `${fmt0(structure.dwellings.value)} жилища.`,
                    en:
                      `${fmt0(structure.unoccupied.value)} unoccupied out of ` +
                      `${fmt0(structure.dwellings.value)} homes in all.`,
                  },
                  structure.unoccupiedPct.derivedFrom
                )}
                {@render tables([
                  { what: COPY.mktStockTable, href: structure.dwellings.sourceUrl },
                ])}
              </details>
            {/if}
          </section>
        </div>
      </div>
    {/if}

    <div class="pair">
      <section id="tenure">
        <h2>
          <span class="l-bg">Свое жилище или под наем</span>
          <span class="l-en">Owned or rented</span>
        </h2>
        {#if structure.owner.value != null}
          <p class="answer">
            <span class="l-bg">
              <b>{of100(structure.owner.value)} от 100</b> души живеят в собствено жилище, {of100(
                structure.ownerWithMortgage.value
              )} от тях с кредит за него.
            </span>
            <span class="l-en">
              <b>{of100(structure.owner.value)} in 100</b> people live in a home they own, {of100(
                structure.ownerWithMortgage.value
              )} of them with a loan on it.
            </span>
          </p>
          <div
            class="scroll"
            use:scrollCue
            role="region"
            tabindex="0"
            aria-label={t(COPY.mktTblTenure, $lang)}
          >
            <table class="fig-table tenure">
              <thead>
                <tr>
                  <th scope="col">{@render both(COPY.mktColHowLive)}</th>
                  <th scope="col" class="num">{@render both(COPY.mktColShareOfPeople)}</th>
                </tr>
              </thead>
              <tbody>
                {#each [[COPY.mktRowOwn, structure.owner, true], [COPY.mktRowOwnNoLoan, structure.ownerNoMortgage], [COPY.mktRowOwnLoan, structure.ownerWithMortgage], [COPY.mktRowRent, structure.renter, true], [COPY.mktRowRentReduced, structure.renterReducedOrFree], [COPY.mktRowRentMarket, structure.renterAtMarketPrice]] as [label, figure, whole], i (i)}
                  <tr class:mark={whole}>
                    <th scope="row" class:sub={!whole}>{@render both(label)}</th>
                    <td class="num">{share(figure.value)}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
          {@render src(
            [
              {
                who: COPY.srcEurostat,
                when: when(structure.owner.refPeriod),
                href: exact(structure.owner),
              },
            ],
            null,
            takeTenure
          )}
          <details class="method">
            {@render howHead()}
            {@render note({
              bg:
                `Данните са от изследване на домакинствата, което се прави всяка година. Броят се хората, и децата също, а не жилищата. Не влизат ` +
                `живеещите в общежития и социални домове.`,
              en:
                `From a yearly survey of households. People are counted, children too, and not homes. Those ` +
                `living in halls of residence and care homes are left out.`,
            })}
            {@render tables([{ what: COPY.mktTblTenure, href: structure.owner.sourceUrl }])}
          </details>
        {/if}
      </section>

      <!-- «разполагаемия» and never a bare «дохода»: 40% of a gross figure is a
         different line (`verify_payload_prose.mjs`). -->
      <section id="ratio">
        <h2>
          <span class="l-bg">Колко хора дават над 40% от парите си за жилище</span>
          <span class="l-en">How many people spend over 40% of their money on housing</span>
        </h2>
        {#if overburdenSeries.points.length > 4}
          <p class="answer">
            <span class="l-bg">
              <b>{of100(overburdenSeries.value)} от 100</b> души живеят в домакинство, което дава за сметки,
              наем и лихви над 40% от разполагаемия си доход, тоест от парите след данъците.
            </span>
            <span class="l-en">
              <b>{of100(overburdenSeries.value)} in 100</b> people live in a household that spends over
              40% of its disposable income, the money left after tax, on bills, rent and loan interest.
            </span>
          </p>
          {@render barChart({
            title: COPY.mktTitleOverburden,
            series: overburdenSeries,
            show: share,
            tick: (v) => percentShare(v, 0, $lang),
            aria: t(COPY.mktChartOverburden, $lang, {
              from: at(overburdenSeries.from),
              to: at(overburdenSeries.to),
              peak: fmt(overburdenSeries.peak?.value),
              peakAt: at(overburdenSeries.peak?.period),
              low: fmt(overburdenSeries.trough?.value),
              lowAt: at(overburdenSeries.trough?.period),
              last: fmt(overburdenSeries.latest?.value),
            }),
          })}
          {@render src(
            [
              {
                who: COPY.srcEurostat,
                when: spanned(overburdenSeries),
                href: exact(overburdenSeries),
              },
            ],
            null,
            takeOverburden
          )}
          <details class="method">
            {@render howHead()}
            <!-- That the share can fall while bills rise is division; that income
               outran them is a claim this page does not make (P6). -->
            {@render note({
              bg:
                `Влизат токът, парното, водата, поддръжката, данъкът и наемът, а при кредит само лихвата, без главницата. По-ниско стълбче значи, че по-малко хора дават над 40%, а не че ` +
                `сметките са по-малки: може и доходите да са пораснали повече.`,
              en:
                `Electricity, heating, water, upkeep, tax and rent are in it, and for a loan the ` +
                `interest alone, without the principal. People over that line are counted. A lower ` +
                `column means fewer people over it, not smaller bills: incomes may have grown more.`,
            })}
            {@render numbersTable({
              open: countLabel(COPY.mktOpenYears, overburdenSeries.points.length),
              name: COPY.mktTblOverburdenNumbers,
              cols: [COPY.mktColShare],
              rows: rowsOf(overburdenSeries),
              format: share,
              from: [
                {
                  who: COPY.srcEurostat,
                  when: spanned(overburdenSeries),
                  href: exact(overburdenSeries),
                },
              ],
            })}
            {@render tables([{ what: COPY.mktTitleOverburden, href: overburdenSeries.sourceUrl }])}
          </details>
        {/if}
      </section>
    </div>
  </details>

  <!-- How many people each област has and how that moved: the demand under every
       price above, which a buyer and a seller read in opposite directions, so
       the page states it and stops (P6). -->
  {#if people.rows.length && people.national.population != null}
    {@const n = people.country}
    {@const moved = direction(n.changePct)}
    {@const grew = people.grew}
    {@const named = grew.every((r) => r.bgName && r.enName)}
    {@const [all, working, old] = peopleLines.lines}
    {@const millions = peopleLines.scale.max >= 2e6}
    <!-- The age groups end a year before the country's total. -->
    {@const upTo = (line) =>
      `${fmt0(line.latest?.value)}${line.to === all.to ? "" : ` (${at(line.to)})`}`}
    {@const peopleFrom = [
      { who: COPY.srcEurostat, when: spanned(working ?? all), href: exact(people) },
      ...(peoplePick === "BG" && n.first
        ? [
            {
              who: COPY.srcEurostat,
              when: n.first.estimate
                ? {
                    bg: onJanFirst(n.first.refPeriod).bg + COPY.srcFlash.bg,
                    en: onJanFirst(n.first.refPeriod).en + COPY.srcFlash.en,
                  }
                : onJanFirst(n.first.refPeriod),
              href: exact(n.first),
            },
          ]
        : []),
    ]}
    <details class="fold" id="people">
      <summary>
        <span class="dc-caret" aria-hidden="true">›</span>
        <h2>
          <span class="l-bg">Колко хора живеят в страната</span>
          <span class="l-en">How many people live here</span>
        </h2>
        <span class="in">
          <span class="l-bg">и във всяка област, от {people.from}&nbsp;г. насам</span>
          <span class="l-en">and in every region, since {people.from}</span>
        </span>
      </summary>
      <div class="desk">
        <div class="say">
          <p class="answer">
            <span class="l-bg">
              <b>{fmt0(n.population)}</b> души на 1&nbsp;януари {n.year}&nbsp;г., {#if moved === "flat"}колкото{:else}{bgWith(
                  abs1(n.changePct)
                )}
                {abs1(n.changePct)}% {moved === "up" ? "повече" : "по-малко"}, отколкото{/if} през {people.from}&nbsp;г.
              {#if grew.length > 3}В {grew.length} от {people.of} области хората са повече, отколкото
                тогава.{:else if named && grew.length}Само {bgIn(grew[0].bgName)}
                {namesJoined(grew, "bg")} хората са повече, отколкото тогава.{:else if !grew.length}Във
                всяка област са по-малко, отколкото тогава.{/if}
              {#if n.first}По области показваме броя на 1&nbsp;януари {people.year}&nbsp;г.{/if}
            </span>
            <span class="l-en">
              <b>{fmt0(n.population)}</b> people on 1&nbsp;January {n.year}, {#if moved === "flat"}as
                many as{:else}{abs1(n.changePct)}% {moved === "up" ? "more" : "fewer"} than{/if} in {people.from}.
              {#if grew.length > 3}In {grew.length} of {people.of} regions there are more people than
                then.{:else if named && grew.length}Only {namesJoined(grew, "en")}
                {grew.length === 1 ? "has" : "have"} more people than then.{:else if !grew.length}Every
                region has fewer than then.{/if}
              {#if n.first}By region we show the count on 1&nbsp;January {people.year}.{/if}
            </span>
          </p>
          {#if all && working && old && all.points.length > 4}
            <!-- The chart is with the words and above the table that drives it, so
               a press on a name changes a picture still on the screen of a desk.
               The place is announced when it changes. -->
            <div aria-live="polite">
              <p class="panel" bind:this={panel}>{@render both(pickedName)}</p>
            </div>
            {@render lineChart({
              side: true,
              h: CH_TALL,
              title: COPY.mktTitlePeople,
              lines: [
                { series: all, key: COPY.mktKeyPeopleAll },
                {
                  series: working,
                  key: COPY.mktKeyPeopleWorking,
                  cls: "second",
                  grid: working.grid,
                },
                { series: old, key: COPY.mktKeyPeopleOld, cls: "second third", grid: old.grid },
              ],
              axis: niceTicks(peopleLines.scale.min, peopleLines.scale.max, 4),
              show: fmt0,
              tick: (v) => heads(v, millions),
              aria: t(COPY.mktChartPeople, $lang, {
                in: bgIn(pickedName.bg),
                place: pickedName[$lang],
                from: at(all.from),
                to: at(all.to),
                allFrom: fmt0(all.points[0]?.value),
                allTo: fmt0(all.latest?.value),
                wFrom: fmt0(working.points[0]?.value),
                wTo: upTo(working),
                oFrom: fmt0(old.points[0]?.value),
                oTo: upTo(old),
              }),
            })}
            {@render src(peopleFrom)}
          {/if}
        </div>
        <div class="show">
          {#snippet peopleCells(row)}
            <!-- `data-prints`: the button's words are the row's name, and on paper
               it goes on being that. -->
            <th scope="row">
              <button
                type="button"
                class="pick tap"
                data-prints
                aria-pressed={row.code === peoplePick}
                onclick={() => draw(row.code)}
              >
                {@render both({ bg: row.bgName, en: row.enName })}
              </button>
            </th>
            <td class="num">{fmt0(row.population)}</td>
            <td class="num">{pct(row.changePct)}</td>
            <td class="num">{share(row.workingAgePct)}</td>
          {/snippet}
          {#snippet peopleCaption()}{@render both(COPY.mktPeopleHint)}{/snippet}
          {@render listTable({
            id: "people",
            name: t(COPY.mktTblPeople, $lang, { from: people.from }),
            caption: peopleCaption,
            cols: [
              { label: COPY.salColRegion, sort: "name" },
              { label: COPY.mktColPeople, sort: "population", num: true },
              { label: sinceCol(people.from), sort: "change", num: true },
              { label: COPY.mktColWorkingAge, sort: "workingAge", num: true },
            ],
            rows: peopleRows,
            near: nearRows(peopleRows, (row) => row.national || row.code === peoplePick, 5, 1),
            more: countLabel(COPY.mktAllRegions, people.rows.length),
            marked: (row) => row.code === peoplePick,
            quiet: (row) => row.national,
            cell: peopleCells,
            sort: peopleSort,
            onsort: (next) => (peopleSort = next),
          })}
          {@render src(
            [{ who: COPY.srcEurostat, when: onJanFirst(people.year), href: exact(people) }],
            COPY.mktOursPeople,
            takePeople
          )}
        </div>
        <div class="more">
          <details class="method">
            {@render howHead()}
            {@render note({
              bg:
                `Хората, които живеят постоянно в страната на 1\u00a0януари. „София“ е столицата с ` +
                `областта ѝ, а „Софийска област“ е отделната област около нея.`,
              en:
                `People who live here permanently on 1\u00a0January. “Sofia” is the capital with its own ` +
                `region, and “Sofia region” is the one around it.`,
            })}
            {@render ourSum(
              {
                bg:
                  `промяната е броят на 1\u00a0януари ${people.year}\u00a0г.` +
                  (n.first ? `, а в първото изречение на 1\u00a0януари ${n.year}\u00a0г.,` : "") +
                  ` спрямо броя на ` +
                  `1\u00a0януари ${people.from}\u00a0г., а делът на 15–64-годишните е от всички в областта.`,
                en:
                  `the change is the count on 1\u00a0January ${people.year}` +
                  (n.first ? `, and in the first sentence on 1\u00a0January ${n.year},` : "") +
                  ` against the count on 1\u00a0January ` +
                  `${people.from}, and the share aged 15 to 64 is of everybody in the region.`,
              },
              people.derivedFrom
            )}
            {#if all}
              {@const popKey = statusLettersUsed([all.flags])}
              {@render numbersTable({
                open: countLabel(COPY.mktOpenYears, all.points.length),
                name: peopleHead,
                cols: [COPY.mktKeyPeopleAll, COPY.mktKeyPeopleWorking, COPY.mktKeyPeopleOld],
                rows: rowsOf(all, [working, old]),
                format: fmt0,
                flagged: popKey.length > 0,
                from: peopleFrom,
                explain: popKey.length
                  ? {
                      bg: `${COPY.mktFlagsLead.bg} ${popKey.map((l) => FLAG_COPY[l].bg).join(" · ")}`,
                      en: `${COPY.mktFlagsLead.en} ${popKey.map((l) => FLAG_COPY[l].en).join(" · ")}`,
                    }
                  : null,
              })}
            {/if}
            {@render tables([
              { what: COPY.mktTitlePeople, href: people.sourceUrl },
              ...(n.first ? [{ what: COPY.mktTblPeopleFirst, href: n.first.sourceUrl }] : []),
            ])}
          </details>
        </div>
      </div>
    </details>
  {/if}

  <NextQuestions from="market" />
</main>

<SiteFooter page="market" />

<style>
  /* Every place a link lands, the skip link's `#main` included: a bare jump
     parks the heading under whatever the two stuck bars say they cover. */
  main.market,
  section {
    scroll-margin-top: calc(var(--masthead-h, 0px) + var(--move-h, 0px) + 0.75rem);
  }
  section {
    margin-top: 40px;
  }
  /* The strip that stays on screen draws a line under itself. */
  :global(.move.stuck) + section {
    margin-top: 24px;
  }
  p:where(:not(.src)) {
    margin: 12px 0 0;
    max-width: var(--measure);
    font-size: var(--fs-lead);
    line-height: 1.55;
    color: var(--ink-2);
  }
  /* As near the title as the sentence under any other. */
  .lead {
    margin-top: 6px;
    line-height: 1.45;
  }
  /* The answer to the heading over it, and what a reader takes away. */
  .answer {
    font-size: var(--fs-strong);
    color: var(--ink);
  }
  .answer b {
    font-weight: 600;
    white-space: nowrap;
  }
  .where {
    margin-top: 16px;
  }
  .where .ends {
    font-size: var(--fs-meta);
  }
  .front {
    padding-bottom: 8px;
  }
  /* The map beside the words and the figures, so a desk opens on all three. The
     left column is two tiles wide and never less than the sentence needs. */
  @media screen and (min-width: 64em) {
    /* A grid keeps the title's own margin beside this one. */
    .lead {
      margin-top: 0;
    }
    .front {
      display: grid;
      grid-template-columns: minmax(0, 25rem) minmax(0, 1fr);
      grid-template-rows: auto auto auto 1fr;
      column-gap: 3rem;
    }
    .front > * {
      grid-column: 1;
    }
    .front > h1 {
      grid-column: 1 / -1;
    }
    .front > .where {
      grid-area: 2 / 2 / span 3;
    }
  }

  /* Two across on a phone and beside the map, three on a tablet. */
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(max(8rem, 40%), 1fr));
    gap: 22px 20px;
    margin-top: 18px;
  }
  .tiles:empty {
    display: none;
  }
  @media screen and (min-width: 40em) {
    .tiles {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
  @media screen and (min-width: 64em) {
    .tiles {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-content: start;
      margin-top: 24px;
    }
  }
  .stat {
    align-items: flex-start;
  }
  .stat .unit {
    font-size: var(--fs-lead);
    letter-spacing: 0;
  }
  .stat a.sl {
    margin-top: calc(8px - var(--over-link));
    text-decoration: none;
  }
  .stat a.sl:hover {
    color: var(--real-ink);
    text-decoration: underline;
  }
  .stat .sd {
    margin-top: 4px;
    font-size: var(--fs-small);
    line-height: 1.35;
    color: var(--ink-2);
  }
  /* Pinned to the foot, so the sources line up across a row of tiles whatever
     the labels over them wrapped to. */
  .stat .src {
    margin-top: auto;
    padding-top: 8px;
  }

  /* Clear of the button that unfolds the table, whose thumb-sized area the
     file's own would lie over. */
  .abreast + .src {
    margin-top: 18px;
  }
  .src.line {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 14px;
  }
  /* The line has its own gaps here, and most of the room a thumb needs between
     the buttons and the disclosure under them. */
  .src.line > :global(.takeaway)::before {
    content: none;
  }
  @media (pointer: coarse) {
    .src.line {
      row-gap: 14px;
    }
    .src.line :global(.takes) {
      margin-bottom: 10px;
    }
    .src :has(> a ~ a),
    .src:has(> a ~ a) {
      line-height: 2.2;
    }
  }
  .cap,
  .ours {
    margin-top: 10px;
    font-size: var(--fs-meta);
    line-height: 1.5;
    color: var(--muted);
  }
  p:where(:not(.src, .onward)) a {
    color: var(--real-ink);
  }
  .onward {
    margin-top: 16px;
  }

  /* One affordance for "there is more here": the section's method, and inside
     it the numbers behind its chart. Both closed. */
  .method,
  .numbers {
    margin-top: 10px;
  }
  .numbers .scroll {
    max-height: 22rem;
    overflow-y: auto;
    margin-top: 6px;
  }

  /* A part of the row above it: the step is what says of which. */
  .fig-table tbody th.sub {
    font-weight: 400;
    color: var(--muted);
    padding-left: 20px;
  }
  .fig-table .flag {
    color: var(--muted);
    font-size: var(--fs-micro);
  }
  .fig-table tbody th a {
    color: var(--real-ink);
  }
  .fig-table a.from {
    color: inherit;
    text-decoration-style: dotted;
  }
  tr.avg th,
  tr.avg td {
    color: var(--muted);
  }
  tr.avg .rowbar-fill {
    fill: var(--muted);
  }
  /* Three short columns: across the whole frame a row's figures lose its name. */
  .fig-table.year {
    max-width: var(--measure);
  }
  /* A cell that is behind its column, or its column's own date. */
  .q {
    display: block;
    font-size: var(--fs-micro);
    font-weight: 400;
    color: var(--muted);
  }
  /* The grid each long table's rows are laid on (`fig-table.css#abreast`). */
  .t-m2 {
    --cols: minmax(0, 1.7fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 0.9fr);
  }
  .t-afford {
    --cols: minmax(0, 1.6fr) minmax(0, 0.8fr) minmax(0, 0.8fr) minmax(0, 1fr);
  }
  .t-eu {
    --cols: 3rem minmax(0, 1fr) 8rem;
  }
  .t-living {
    --cols: minmax(0, 1.6fr) minmax(0, 0.9fr) minmax(0, 1fr);
  }
  .t-people {
    --cols: minmax(0, 1.65fr) minmax(0, 1.05fr) minmax(0, 0.95fr) minmax(0, 0.8fr);
  }

  /* One width for every figure beside a bar, or the bars' zeros do not line up. */
  .v {
    display: inline-block;
    min-width: 7ch;
  }
  .rowbar {
    display: inline-block;
    width: 48px;
    height: 10px;
    margin-right: 8px;
    vertical-align: -1px;
  }
  .rowbar-fill {
    fill: var(--real);
  }
  .rowbar-zero {
    stroke: var(--ink);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }

  /* A key's swatch is painted as its line is drawn: colour and dash both. */
  .key::before {
    content: "";
    display: inline-block;
    width: 14px;
    height: 3px;
    margin-right: 5px;
    vertical-align: middle;
  }
  .key.one::before {
    background: var(--real);
  }
  .key.two::before {
    background: var(--key-second);
  }
  /* The third line is context for the two above it, so it and its key take the
     quiet ink and a dot pattern they do not use. */
  .key.three::before {
    background: repeating-linear-gradient(90deg, var(--muted) 0 1.5px, transparent 1.5px 5px);
  }
  /* The width it was drawn at whatever the box scaled to: in a phone's plot, or a
     desk's column of words, two units would be a hairline. */
  .plot-line {
    vector-effect: non-scaling-stroke;
  }
  .plot-line.third {
    stroke: var(--muted);
    stroke-dasharray: 1.5 3.5;
  }
  /* The box is drawn at half its size on a phone and in a desk's column of
     words, and a dot has to be a dot in both. */
  @media (max-width: 40em) {
    .plot-last {
      r: 7;
    }
  }
  @media screen and (min-width: 64em) {
    .side .plot-last {
      r: 7;
    }
  }
  .key.brk::before {
    width: 0;
    height: 11px;
    border-left: 1px dashed var(--muted);
    vertical-align: -2px;
  }
  .key.season::before,
  .key.part::before {
    background: var(--real);
    opacity: 0.42;
    height: 9px;
  }
  .key.part::before {
    opacity: 1;
  }
  /* Hollow, as the last bar and the last point of a line are drawn. */
  .key.carried::before {
    box-sizing: border-box;
    width: 9px;
    height: 9px;
    border: 1.5px solid var(--real);
  }
  .key.carried.dot::before {
    border-radius: 50%;
  }
  .key.carried.box::before {
    width: 14px;
    background: var(--real-soft);
    border-style: dashed;
  }
  .plot-bar,
  .plot-part {
    fill: var(--real);
  }
  .plot-bar:global(.is-read) + .plot-part {
    fill: var(--real-ink);
  }
  /* The quarters that share the newest one's place in the year: the same hue at
     less weight, because a second colour here means a second series. */
  .plot-bar.season {
    opacity: 0.42;
  }
  .plot-bar.carried {
    fill: var(--real-soft);
    stroke: var(--real);
    stroke-width: 1.5;
    stroke-dasharray: 3 2;
    vector-effect: non-scaling-stroke;
    opacity: 1;
  }

  .switches {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 18px;
    margin-top: 16px;
  }
  .panel {
    margin-top: 18px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + var(--move-h, 0px) + 0.75rem);
    padding-bottom: 4px;
    border-bottom: 1px solid var(--line);
    font-weight: 600;
    color: var(--ink);
  }
  /* An област's name is the button that draws it. 30px and the cell's padding
     pitch the rows 44px apart, which is what `.tap` grows each hit area to. */
  .fig-table th button.pick {
    display: block;
    width: 100%;
    min-height: 30px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--real-ink);
    font: inherit;
    text-align: left;
    text-decoration: underline dotted;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .fig-table th button.pick[aria-pressed="true"] {
    font-weight: 600;
    text-decoration: none;
  }
  .fig-table tr:has(button.pick[aria-pressed="true"]) {
    background: var(--real-soft);
  }

  /* `preserveAspectRatio="none"` is safe on a bar and on nothing else here: it
     draws widths and no line, so stretching it distorts nothing. */
  .stock {
    margin-top: 16px;
  }
  .stockbar {
    width: 100%;
    height: 22px;
    display: block;
    border-radius: 3px;
    overflow: hidden;
  }
  .stock-occupied {
    fill: var(--real);
  }
  /* The same hue at less weight and NOT `--erode`, which means "money leaving
     you" everywhere on this site: which share is the bad news is the question
     this page does not answer. */
  .stock-unoccupied {
    fill: var(--real);
    opacity: 0.42;
  }
  .stock-rest {
    fill: var(--rule);
  }
  .stock .ends {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 2px 16px;
    max-width: none;
    margin-top: 8px;
  }
  .stock .end {
    min-width: 0;
  }
  .stock .end::before {
    content: "";
    display: inline-block;
    width: 9px;
    height: 9px;
    margin-right: 6px;
    background: var(--real);
  }
  .stock .end.unoccupied::before {
    opacity: 0.42;
  }
  .stock .end.rest::before {
    background: var(--line);
  }
  .stock .end b {
    font-weight: 600;
    color: var(--ink);
  }

  /* A head that sorts is still its column's name, with an arrow after it, and
     it is the whole cell to a thumb (`docs/design.md` §"A thumb gets 44px"). */
  .fig-table th button.sort {
    display: flex;
    align-items: flex-end;
    gap: 3px;
    width: 100%;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: inherit;
    cursor: pointer;
  }
  .fig-table th.num button.sort {
    justify-content: flex-end;
  }
  .fig-table th[aria-sort] button.sort,
  .fig-table th[aria-sort] .dir {
    color: var(--ink);
  }
  .sort .dir {
    color: var(--muted);
  }
  @media print {
    .sort .dir {
      display: none;
    }
  }

  /* A mouse needs no 44px between two rows, and these tables are long. */
  @media (pointer: fine) {
    .fig-table tbody :is(th, td) {
      padding-block: 5px;
    }
    .fig-table th button.sort {
      min-height: 0;
    }
    .fig-table th button.pick {
      min-height: 22px;
    }
    .fig-table th button.pick::after {
      inset: 0;
    }
  }
</style>
