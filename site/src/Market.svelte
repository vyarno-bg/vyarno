<script>
  /**
   * `/market/` — what is actually happening in Bulgarian property.
   *
   * The fifth route, built like `/how/`: prerendered in both languages, every
   * figure carrying its publisher, the period it describes and a link to the
   * table it came from. **No input on it, ever.** Every derived value takes
   * payloads rather than scalars (`view/market.js`), so a reader's own salary has no
   * signature to be threaded into and this page cannot drift into a calculator.
   *
   * THE PAGE TAKES NO VIEW ON THE MARKET, and that is a design constraint
   * rather than a tone. Some of these figures point one way and some the other
   * — prices rising while transactions fall, rent inflation running ahead of
   * the headline while the share of people over the housing-cost line sits near
   * its own low — and the page's job is to put them where a reader can see all
   * of them at once. It gives the figures and stops. `verify_copy.mjs` holds it
   * to that with a vocabulary rule, because "describe, do not advise" is easy
   * to agree with and easy to lose one adjective at a time.
   *
   * WHERE A NUMBER COMES FROM IS PART OF THE NUMBER. Under every digit: the
   * publisher, the period, and a link. Where the figure is ours rather than
   * read off a table, the arithmetic is stated in words and the queries that
   * reproduce it are linked — a reader who does not believe a figure should not
   * have to take our word for it, and the people most likely to doubt this page
   * are the ones it is most worth convincing.
   *
   * The words are here and the wiring is in `view/market.js`, which is the split the
   * rest of the SPA uses: a claim about which payload field feeds which figure
   * is one a test can hold, and an expression inside a `$derived` is not.
   */
  import { onMount } from "svelte";
  import { lang, langHref } from "./lib/stores.js";
  import { cityRoster, cityTable } from "./lib/view/city.js";
  import CityMove from "./lib/CityMove.svelte";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataLate from "./components/DataLate.svelte";
  import { COPY, t } from "./lib/content.js";
  import { scrollCue } from "./lib/scrollCue.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { dataAge, dataNotice } from "./lib/view/freshness.js";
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
    marketPriceIndexRealSeries,
    marketIndexReading,
    marketRent,
    marketBorrowedShare,
    statusLettersUsed,
    marketCityAffordability,
    marketFirstScreen,
    marketEuComparison,
    marketPriceToIncome,
    marketSupply,
    rankedWithAverages,
    EU_HORIZONS,
    PRICE_TO_INCOME_DECIMALS,
  } from "./lib/view/market.js";
  import {
    dateShort,
    euro,
    number,
    integer,
    percentShare,
    percentSigned,
    periodLong,
    httpUrl,
    bgIn,
    ordinalDay,
  } from "./lib/format.js";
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
    sparkY,
    pathOf,
  } from "./lib/plot.js";
  import { indexTimesBase } from "./lib/mirror.js";
  import { readout } from "./lib/readout.js";
  import { nextSort, sortedBy } from "./lib/sort.js";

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

  /**
   * A period as a `{bg, en}` pair, never picked by `$lang`.
   *
   * Both languages ship in the DOM at once and the prerender strips the half
   * the entry does not declare, so a caption assembled from the store reaches a
   * crawler in one language only — the same reason every paragraph below is a
   * pair rather than a `t(...)` call.
   */
  const when = (p) => ({ bg: periodLong(p, "bg"), en: periodLong(p, "en") });

  /**
   * The same period for a slot that is NOT a bilingual pair — a chart's
   * accessible name, which is one attribute and therefore one language.
   *
   * A series states its own window as the payload keys it — `2006-Q1`, `2011`
   * — and four of the six charts put those keys straight into their text
   * alternative while the two beside them read «Q1 2006». So one plot was
   * described to a screen reader in the notation the page uses and the next in
   * the one the pipeline uses, on the page whose smallest promise is that a
   * figure and its period are legible together. An annual series hides it:
   * `periodLong("2011")` is `"2011"`, so the same slip in the overburden
   * sentence changes nothing on screen today and changes it the day EU-SILC
   * publish a quarter.
   */
  const at = (p) => periodLong(p, $lang);

  /**
   * The period slot for a figure built from two publishers on two clocks.
   *
   * One quarter under a figure describing two is the caption error that needs
   * no wrong number to mislead, and it is the likelier state rather than the
   * exceptional one: Eurostat disseminate the transaction cubes about a week
   * behind НСИ publishing the wage table, so for the days between two releases
   * the years-of-pay figure is this quarter's deal over last quarter's pay.
   * Dated by one of them the card names half its own arithmetic, and the half
   * it names is the one a reader is least likely to go and check.
   *
   * Each period is spelled with the publisher it belongs to rather than left in
   * source order beside «Евростат и НСИ». Positional pairing is a convention a
   * reader has to already know, and the source line is the one thing on this
   * page that may not be guessable.
   */
  const whenPair = (a, sa, b, sb) =>
    a === b
      ? when(a)
      : {
          bg: `${sa.bg} ${periodLong(a, "bg")}, ${sb.bg} ${periodLong(b, "bg")}`,
          en: `${sa.en} ${periodLong(a, "en")}, ${sb.en} ${periodLong(b, "en")}`,
        };

  /**
   * A signed percentage, from the one implementation the whole site shares.
   *
   * Written out here it was six characters shorter than the import and wrong in
   * three ways at once, all of them invisible on a payload whose figures happen
   * to be comfortably positive: a magnitude that rounds to zero took a sign, so
   * a +0.04% quarter printed «+0,0%» — a direction the digits beside it do not
   * support — with «−0,0%» able to sit under it asking a reader to read a
   * difference out of two identical numbers; a fall took `toLocaleString`'s
   * hyphen rather than the U+2212 every other figure on the site is drawn with;
   * and a city НСИ has not published yet printed an empty cell rather than a
   * visibly missing one. `format.js#percentSigned` is where those three rules
   * live, and it exists because six templates each got a different one wrong.
   */
  const pct = (x) => percentSigned(x, 1, $lang);
  /**
   * A SHARE, which takes no plus and still needs a real minus.
   *
   * `pct` would write «+55,7%» over the part of the money that was borrowed and
   * invent a movement; `number` would write the one year households repaid more
   * than they took out with `toLocaleString`'s hyphen, which reads as a dash.
   * `format.js#percentShare` is the pair's third rule and the only place it is
   * written.
   */
  const share = (x) => percentShare(x, 1, $lang);
  /** The same on an axis, whose steps this file chose to be round. */
  const shareAxis = (x) => percentShare(x, 0, $lang);

  const volume = $derived(marketVolume(data.houseMarket));
  const deal = $derived(marketAverageDeal(data.houseMarket));
  const priceRate = $derived(marketPriceRate(data.houseMarket));
  const structure = $derived(marketStructure(data.houseMarketStructure));
  /** The sentence and the six tiles at the top, each read in `view/market.js`. */
  const first = $derived(marketFirstScreen(data));
  /** Every city with a page, for the list folded under «Избери град». */
  const roster = $derived(cityRoster(data.cityPrice ?? null));
  /**
   * Which way a change went, at the decimal it is printed at, so the sentence
   * never calls a figure that prints as 0,0 a rise or a fall.
   */
  const way = (x) => (!Number.isFinite(x) || Math.abs(x) < 0.05 ? "flat" : x > 0 ? "up" : "down");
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
  const cities = $derived(marketCities(data.nsiHousing));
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
  /**
   * The order a reader asked for, dearest first until they ask. That is the
   * order the HTML is served in, so a crawler and a reader without script read
   * the rank every city page names.
   */
  let m2Sort = $state({ key: "price", dir: "desc" });
  const setM2Sort = (next) => (m2Sort = next);
  const m2Rows = $derived(
    sortedBy(
      m2.rows,
      {
        name: (row) => ($lang === "bg" ? row.bgName : row.enName),
        price: (row) => row.eurPerM2,
        change: (row) => row.lastChange?.pct,
        years: (row) => row.years,
        nsiPrice: (row) => row.nsiPricePct,
        nsiDeals: (row) => row.nsiDealsPct,
      }[m2Sort.key],
      m2Sort.dir,
      $lang
    )
  );
  /**
   * House prices against income per head, Bulgaria beside every member. Each
   * country is measured against its own history, so the rank is a distance
   * from a norm and never a price level (`view/market.js#marketPriceToIncome`).
   */
  const pti = $derived(marketPriceToIncome(data.houseMarketStructure));
  /**
   * The dwellings given a permit and what building one costs against what a
   * new one sells for. The one figure of ours in it is the new-dwelling line
   * put on the cost index's base year (`view/market.js#marketSupply`).
   */
  const supply = $derived(marketSupply(data.houseMarket));
  const ptiTable = $derived(rankedWithAverages(pti));
  const ratio = (x) => fmt(x, PRICE_TO_INCOME_DECIMALS);
  /** Eurostat's letters on the ranking's rows, for the key under it. */
  const ptiFlagKey = $derived(
    statusLettersUsed([Object.fromEntries(pti.rows.map((r) => [r.geo, r.flag ?? ""]))])
  );
  /** The three cities that moved most, which is where the finding is. */
  const affordMoved = $derived(
    [...afford.rows].sort((a, b) => b.changePct - a.changePct).slice(0, 3)
  );
  /** A year as a column head, from the one key the track's key already fills. */
  const yearCol = (year) => ({
    bg: t(COPY.mktAffordKeyYear, "bg", { year }),
    en: t(COPY.mktAffordKeyYear, "en", { year }),
  });
  /**
   * Names in a list, joined the way the reader's own language joins them.
   *
   * `Intl.ListFormat` rather than a comma and a hardcoded conjunction: «и» and
   * "and" go in different places against a serial comma, and a conjunction
   * written into a COPY string is grammar the string cannot carry — the rule
   * `format.js#ordinalDay` exists for. Built in, so it adds no dependency.
   */
  const affordNames = (rows, lang) =>
    new Intl.ListFormat(lang, { style: "long", type: "conjunction" }).format(
      rows.map((row) => (lang === "bg" ? row.bgName : row.enName))
    );
  const nsiNational = $derived(marketNsiNationalRate(data.nsiHousing));
  const volumeSeries = $derived(marketVolumeSeries(data.houseMarket));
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
   * `CH_TALL` is the one plot on the page drawn bigger than the others, and
   * which one it is is an editorial decision the page is entitled to make.
   *
   * Six identically-sized plots say every figure here weighs the same, which is
   * a claim as much as any other arrangement would be — and it is not the one
   * this page would make if asked. The nominal line against the deflated one is
   * the reading nobody else in Bulgaria publishes with a source attached: the
   * same series, twice, answering "more money" and "dearer than everything
   * else" — and the second is the correction this whole site exists to apply,
   * withheld from property prices until it was drawn.
   *
   * **Size is not a verdict and may not become one.** A taller box says look
   * here; it says nothing about which direction the line should be read as good
   * news, and it is given to the plot that carries two lines rather than to
   * whichever one is currently falling. Nothing else about the chart differs —
   * same accent, same zero, same axis in multiples.
   */
  const CH_W = 600,
    CH_H = 264,
    CH_TALL = 352;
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
  const xTicks = (series) => yearTicks(series, CH_W);

  /** The sparkline box, and its own mapping. Small, and drawn 1:1 like the rest. */
  const SP_W = 108,
    SP_H = 26;
  const spY = (value, scale) => sparkY(value, scale, SP_H);

  const path = (s, h = CH_H, grid = undefined) => pathOf(s, CH_W, h, grid);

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
  const indexSeries = $derived(marketPriceIndexSeries(data.houseMarket));
  const indexRealSeries = $derived(marketPriceIndexRealSeries(data.houseMarket));
  /**
   * Both index lines on ONE scale, which they are already on.
   *
   * Eurostat publish the deflated series on the same 2015 base as the nominal
   * one and the gate holds them to it, so nothing is rescaled here — the shared
   * maximum is the only thing the drawing needs, and the two lines mean the
   * same 100.
   */
  const indexScale = $derived({
    min: 0,
    max: Math.max(indexSeries.max, indexRealSeries.max),
    reference: 100,
  });
  /**
   * The index in words: how many times the base year, and where the deflated
   * line sits against its own highest reading.
   *
   * The chart, the axis and every sentence about the index are drawn from this
   * one object rather than from the raw level, so the page cannot print «272,63»
   * in one place and «×2,7» in another and leave a reader to work out that they
   * are the same figure.
   */
  const reading = $derived(marketIndexReading(data.houseMarket));
  /**
   * An index level as the multiple of its base the reader is shown.
   *
   * `decimals` exists for the base itself, which is exactly ×1 and reads as a
   * measurement rather than as a definition when it is printed «×1,0» — and
   * the caption beside the plot says «×1 = колкото през {year} г.», so the
   * axis has to agree with it.
   */
  const times = (value, decimals = 1) =>
    `×${number(indexTimesBase(value, indexScale.reference), decimals, $lang)}`;
  const flagKey = $derived(statusLettersUsed([indexSeries.flags, indexRealSeries.flags]));
  const dealNewSeries = $derived(marketAverageDealSeries(data.houseMarket, "new"));
  const dealExistingSeries = $derived(marketAverageDealSeries(data.houseMarket, "existing"));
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

  /** A series' own window, as the `{bg, en}` period a source line prints. */
  const spanned = (series) => ({
    bg: `${periodLong(series.from, "bg")} – ${periodLong(series.to, "bg")}`,
    en: `${periodLong(series.from, "en")} – ${periodLong(series.to, "en")}`,
  });

  /** A disclosure label with its own row count in it, never a written figure. */
  const countLabel = (key, n) => ({
    bg: t(key, "bg", { n: fmt0(n) }),
    en: t(key, "en", { n: fmt0(n) }),
  });

  /** The rent line the calculator already publishes, read here rather than refetched. */
  const rent = $derived(marketRent(data.hicpCategories));
  /**
   * How much of what households paid for homes was borrowed, counted two ways.
   *
   * Three payloads meet in this one call and the joining is `view/market.js`'s,
   * not a `$derived`'s: two are in millions of euro and the third in euro, and
   * each of those is a wrong number rather than a wrong picture.
   */
  const borrowed = $derived(marketBorrowedShare(data.houseMarket, data.credit, data.mortgage));
  /** A row's bar in a ranking table, drawn 1:1 in its own small box. */
  const BAR_W = 64;

  /**
   * The rows of a numbers table: one period, one value per column.
   *
   * **Matched on the PERIOD, never on position.** Two series drawn together need
   * not be of one length: §borrowed's second line starts five years into the
   * first, and read by index its earliest reading would be filed against the
   * first line's earliest year — every digit published and every row wrong.
   */
  /**
   * The affordability rows in the shape `numbersTable` takes: a city per row,
   * a year per column.
   *
   * **The one table on this page whose rows are places rather than periods**,
   * and the sheet decides it rather than the screen. 25 cities across the top
   * is 26 columns: a scroll box holds them and paper does not, because
   * `print.css` releases the clipping instead of widening the page, so every
   * column past the eighth would be missing from a printed copy. Seven years
   * across the top is eight, and it matches the table above, where a reader has
   * already found their own city as a row.
   */
  const affordRows = (years, rows) =>
    rows.map((row) => ({
      period: row.code,
      label: { bg: row.bgName, en: row.enName },
      values: years.map((year) => row.points.find((p) => p.year === year)?.value ?? null),
    }));

  const rowsOf = (series, extra = []) => {
    const byPeriod = extra.map((e) => new Map(e.points.map((p) => [p.period, p.value])));
    return series.points.map((p) => ({
      period: p.period,
      values: [p.value, ...byPeriod.map((m) => m.get(p.period) ?? null)],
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
   * The sections, as the row of links under the city list. The order is the
   * page's: what a home costs, how many change hands, where, and what is
   * borrowed, counted and earned around it.
   */
  const SECTIONS = [
    { href: "#prices", label: { bg: "Цени", en: "Prices" } },
    { href: "#eu", label: { bg: "ЕС", en: "EU" } },
    { href: "#deal", label: { bg: "Средна сделка", en: "Average deal" } },
    { href: "#volume", label: { bg: "Сделки", en: "Sales" } },
    { href: "#m2", label: { bg: "Цена на кв. м", en: "Price per m²" } },
    { href: "#afford", label: { bg: "Години заплата", en: "Years of pay" } },
    { href: "#credit", label: { bg: "Собственост", en: "Ownership" } },
    { href: "#borrowed", label: { bg: "Кредит", en: "Borrowing" } },
    { href: "#ratio", label: { bg: "Спрямо доходите", en: "Against incomes" } },
  ];

  /** Eurostat's own key, for the letters this page's series actually carry. */
  const FLAG_COPY = {
    b: COPY.mktFlagB,
    e: COPY.mktFlagE,
    p: COPY.mktFlagP,
    d: COPY.mktFlagD,
  };
</script>

<svelte:head>
  <title>{t(COPY.marketTitle, $lang)}</title>
</svelte:head>

<SiteHeader page="/market/" tagline={COPY.taglineMarket} />

<!--
  One tile: the figure, how it moved, its history, what it is, and everything
  that has to travel under it.

  `label`, `change`, `source` and `period` arrive as `{bg, en}` pairs and both
  languages render into the DOM, hidden by the rule in `tokens.css`: the served
  HTML is what a crawler and a citing agent read. `period` is what the figure
  DESCRIBES, never the day it was fetched.
-->
{#snippet tile(value, change, history, label, source, href, period, apiHref = null)}
  <div class="stat">
    <div class="sv mono">{value}</div>
    {#if change}
      <div class="sd mono">
        <span class="l-bg">{change.bg}</span>
        <span class="l-en">{change.en}</span>
      </div>
    {/if}
    <!-- The tile's own series, drawn small from zero; its numbers are in the
         section below, so the picture is not announced on its own. -->
    {#if history?.points?.length > 2}
      <svg class="spark tile-spark" viewBox="0 0 {SP_W} {SP_H}" aria-hidden="true">
        <path
          class="plot-line"
          d={history.points
            .map(
              (p, i) =>
                `${i ? "L" : "M"}${((SP_W * i) / (history.points.length - 1)).toFixed(2)} ${spY(p.value, history).toFixed(2)}`
            )
            .join(" ")}
        />
      </svg>
    {/if}
    <div class="sl">
      <span class="l-bg">{label.bg}</span>
      <span class="l-en">{label.en}</span>
    </div>
    <div class="ss">
      {@render srcLine(source, href, period, apiHref)}
    </div>
  </div>
{/snippet}

<!--
  The publisher, the period and the two links, under a figure or under a table.

  THE SECOND LINK IS NOT A CONVENIENCE. Eurostat's table view opens a dataset
  with every unit it carries at once, and `prc_hpi_hsnq` carries a count, two
  indices and three rates — so a reader following «16 227 · Евростат» arrives
  at a table reading −19.8 for the same country and the same quarter, which is
  the quarter-on-quarter rate of change. One click from the page's argument to
  a figure that appears to contradict it, on the page whose entire claim is
  that a sceptic can check it.

  Fixing that by deep-linking the unit would mean pinning a URL shape nobody
  documents and this container cannot reach a browser to verify against. So
  both links are here and each says what it is: the publisher's own table to
  browse, and the query that returns this number and nothing else.
-->
{#snippet srcLine(source, href, period, apiHref = null)}
  <a href={httpUrl(href)} target="_blank" rel="noopener">
    <span class="l-bg">{t(COPY.howSrc, "bg", { s: source.bg, p: period.bg })}</span>
    <span class="l-en">{t(COPY.howSrc, "en", { s: source.en, p: period.en })}</span>
  </a>
  {#if apiHref}
    <a class="q-link" href={httpUrl(apiHref)} target="_blank" rel="noopener">
      <span class="l-bg">{COPY.mktSrcQuery.bg} ↗</span>
      <span class="l-en">{COPY.mktSrcQuery.en} ↗</span>
    </a>
  {/if}
{/snippet}

<!--
  How a figure of ours was worked out, and the queries that reproduce it.

  Two obligations meet here and one block discharges both. Eurostat's terms
  permit derivation on condition it is stated clearly to the end user, with
  their non-responsibility clause; and a reader who thinks a number is invented
  needs to be able to get it back themselves. The link is the answer to both,
  so it is the raw query rather than a page about the dataset — open it and the
  digits are there.

  `explain` is a bilingual pair written here rather than read from the payload.
  The payload's own `method` string is English and machine-facing; words a
  reader sees belong to the component that renders them (`site/AGENTS.md`).
-->
{#snippet ourSum(explain, urls)}
  <!-- **The number is a list marker, so a list of one does not get one.** Half
       these derivations divide one published series by another and need both
       queries — «провери 1» and «провери 2» are different cubes, and a division
       is not reproducible from one of them. The other half are computed from a
       single series, and there the «1» announces a second link that does not
       exist: a reader looks for it, and what they find nearby is the same URL
       again under the card's own «точно това число ↗».

       The link itself stays either way, duplicate or not. Eurostat permit
       derivation on condition it is stated to the end user, and the disclosure
       has to carry its own way to re-run the sum — a query one paragraph up
       discharges the licence but not the sceptic, which is the split
       `verify_render_market.mjs` §"every figure of ours says so" holds. -->
  {@const queries = urls ?? []}
  <p class="ours">
    <span class="l-bg">
      {explain.bg}
      {#each queries as url, i (url)}
        <a href={httpUrl(url)} target="_blank" rel="noopener">
          провери{queries.length > 1 ? ` ${i + 1}` : ""}
        </a>&nbsp;
      {/each}
      <a href="/legal/#sources">{COPY.oursMoreK.bg} →</a>
    </span>
    <span class="l-en">
      {explain.en}
      {#each queries as url, i (url)}
        <a href={httpUrl(url)} target="_blank" rel="noopener">
          check{queries.length > 1 ? ` ${i + 1}` : ""}
        </a>&nbsp;
      {/each}
      <a href="{langHref('/legal/', 'en')}#sources">{COPY.oursMoreK.en} →</a>
    </span>
  </p>
{/snippet}

<!--
  Method, one interaction away — and the line that decides what may go in here.

  A CAVEAT changes how the figure above it should be read: an asking price that
  is not a paid price, a mean that is not a middle, a smaller rise that is not a
  fall. A reader who never sees one draws a wrong conclusion from a number on
  their screen, so it stays beside that number whatever it costs in length.
  METHOD is how the figure was produced — which cube divided by which, why the
  quarter rather than the month. Skipping it costs a reader no conclusion.

  **Never between a table or a chart and its source line.**
  `verify_render_market.mjs` finds a table's citation by walking to the element
  beside it, so a disclosure dropped in between leaves that table reading as
  uncited — every digit still sourced, and the check that says so gone.
-->
{#snippet howMade(explain, label = COPY.mktHowMade)}
  <details class="method">
    <summary>
      <span class="l-bg">{label.bg}</span>
      <span class="l-en">{label.en}</span>
    </summary>
    <p class="cap">
      <span class="l-bg">{explain.bg}</span>
      <span class="l-en">{explain.en}</span>
    </p>
  </details>
{/snippet}

<!--
  A plot, and the two things that make it readable rather than decorative.

  EVERY MARK CARRIES A `<title>`. It is the browser's own tooltip, it costs one
  element per point, it needs no script and no CSP exception, and it is the
  answer to "what is that bar" for anyone with a pointer. Touch and the keyboard
  get the same point from `use:readout` on the plot (`lib/readout.js`), and
  every chart on this page is also published as a table.

  THE TABLE IS THE CHART. `numbersTable` below renders the same series as rows,
  inside a `<details>` a reader opens — the WCAG text alternative, the way to
  read an exact figure off a 85-quarter plot, and the thing that makes the page
  quotable. A `<details>` is a disclosure, not an input: it takes nothing from
  the reader and there is nothing in it a figure of theirs could be threaded
  into, so the rule that this page has no input control is untouched.

  The scale comes from `plotSeries`, which clamps its own minimum at or below
  zero. Nothing here can crop an axis because nothing here is handed a floor.
-->
{#snippet columns(series, label, scale = null, marked = null)}
  {@const s = scale ?? series}
  {@const n = series.points.length}
  {#each series.points as p, i (p.period)}
    <rect
      class="plot-bar {marked?.(p.period) ? 'season' : ''}"
      x={colX(i, n)}
      y={Math.min(yOf(p.value, s), yOf(0, s))}
      width={colW(n)}
      height={Math.max(0.8, Math.abs(yOf(p.value, s) - yOf(0, s)))}
    >
      <title>{p.period}: {label(p.value)}</title>
    </rect>
  {/each}
{/snippet}

<!--
  The y axis, as HTML beside the plot rather than as text inside it.

  Each tick carries its own height as a percentage, which the grid cell it sits
  in can honour because the browser stretches that cell to exactly the height
  the SVG next to it resolved to. So the label lands on its own gridline at
  every viewport, and it is set in the page's type rather than in the plot's
  coordinate system — which is what stops it shrinking to 6px on a phone.

  `aria-hidden`, because the SVG is `role="img"` with a text alternative that
  already names the extremes and the latest reading. Read out as well, these
  become a run of loose digits after the description of the same chart.
-->
{#snippet yAxis(ticks)}
  <div class="yaxis" aria-hidden="true">
    {#each ticks as tick (tick.label)}
      <span class="plot-tick" style="top:{tick.at.toFixed(2)}%">{tick.label}</span>
    {/each}
  </div>
{/snippet}

<!--
  The gridlines a y label needs in order to be a scale rather than a caption.

  Drawn for every tick EXCEPT the two that already have a rule of their own:
  zero, which the axis line marks, and the base the payload declares, which is
  dashed. Two rules on one height paint a heavier line at exactly the place the
  page means something quieter.

  Before the data in document order, so a column sits on top of its gridline.
-->
{#snippet gridlines(axis, reference = null, h = CH_H)}
  {#each axis.values as value (value)}
    {#if value !== 0 && value !== reference}
      <line class="plot-grid" x1="0" y1={yOf(value, axis, h)} x2={CH_W} y2={yOf(value, axis, h)} />
    {/if}
  {/each}
{/snippet}

<!--
  The time axis: a year at the position of its own first point.

  **Two end labels are a caption, not an axis.** «Q1 2005» at one end and
  «Q1 2026» at the other tell a reader what a plot spans and nothing about where
  they are inside it, so the rise in the middle of a twenty-one-year index had no
  date on it at all — and on the two panels drawn together the whole point is
  that a column can be carried down onto the line below, which no reader can do
  against an unmarked box.

  The labels are HTML positioned as percentages of the plot, the device the y
  axis uses and for the same measured reason: text inside the box renders at
  6.2px on a 360px screen, and this is the page's own 11px at every width. The
  same years are drawn as rules inside both panels, which is what makes an
  alignment visible rather than merely true.

  The exact window stays under every chart in the source line, in quarters, which
  is where a reader who needs the precise ends already looks.
-->
{#snippet xYears(ticks)}
  <div class="xyears" aria-hidden="true">
    {#each ticks as tick (tick.year)}
      <!-- Centred on its own rule, except near the ends, where half a label
           would hang off the plot — and off the PAGE, since the plot runs to the
           measure. A label overhanging the right edge scrolls the whole document
           sideways at 360px, taking the sticky header and every paragraph with
           it, which `verify_render_market.mjs` fails the page for.

           Decided by WHERE the tick lands rather than by which one it is: with
           the step counted back from the newest year the first tick is usually
           not at the left edge, and anchoring it there by its index would put
           its text beside a rule it is supposed to sit on. -->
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

<!-- The same years as rules inside the box. Quiet, and behind the data: a
     gridline is furniture, and this page's only emphatic rules are zero and the
     base a payload declares. The first tick is skipped where it sits on the
     left edge, which the plot's own border already marks. -->
{#snippet yearRules(ticks, h = CH_H)}
  {#each ticks as tick (tick.year)}
    {#if tick.at > 0.5}
      <line
        class="plot-year"
        x1={(tick.at / 100) * CH_W}
        y1="0"
        x2={(tick.at / 100) * CH_W}
        y2={h}
      />
    {/if}
  {/each}
{/snippet}

{#snippet dots(series, label, h = CH_H)}
  {@const n = series.points.length}
  {#each series.points as p, i (p.period)}
    <!-- An invisible target over each point of a line. A line has no mark to
         put a `<title>` on, and a reader hunting for one quarter out of decades
         needs a box wide enough to hit rather than a stroke one pixel wide.

         The height is the box's, so a target covers its own column of the plot
         it is drawn in — handed the default in the tall chart it would leave
         the bottom quarter of the picture with nothing to point at. -->
    <rect class="plot-hit" x={hitX(i, n, CH_W)} y="0" width={hitW(n, CH_W)} height={h}>
      <title>{p.period}: {label(p.value)}</title>
    </rect>
  {/each}
{/snippet}

<!--
  The newest reading, marked.

  Every figure on this page is the last point of some series, and on a plot 85
  quarters wide that point is a seven-pixel stub at the right edge with nothing
  to say it is the one the prose above just quoted. The mark takes the ground as
  its stroke so it reads as a point rather than as the line getting thicker —
  `chart.css#.plot-last` carries the rest.
-->
{#snippet lastPoint(series, axis, h = CH_H, second = false)}
  {@const p = series.points[series.points.length - 1]}
  {#if p}
    <circle
      class="plot-last {second ? 'second' : ''}"
      cx={CH_W}
      cy={yOf(p.value, axis, h)}
      aria-hidden="true"
    />
  {/if}
{/snippet}

<!--
  The series names, in a gutter to the right of the plot at the height each
  line ends on.

  **A key under a plot is a lookup and a label on the line is not.** Holding a
  swatch in mind, carrying it up into the picture and finding the matching stroke
  is work a reader does once per series per glance, and on the index chart — two
  lines that cross twice — it is the whole reading. Written where the line ends,
  there is nothing to carry.

  Positioned exactly as the y ticks are, because it is the same problem: a
  percentage `top` against a cell the grid has stretched to the plot's height.
  `chart.css` closes the column below 760px, where the key under the figure does
  the naming instead, so both are kept rather than one replacing the other.
-->
{#snippet sLabels(items)}
  <div class="slabels" aria-hidden="true">
    <!-- Keyed by position, not by text: two series can read the same multiple
         in the same quarter, and a duplicate key is a runtime failure on a
         chart that was drawing correctly the day before the figures converged. -->
    {#each items as item, i (i)}
      <span class="slabel" style="top:{item.at.toFixed(2)}%">{item.label}</span>
    {/each}
  </div>
{/snippet}

<!-- The three biggest movers, named with their own figures. A snippet because
     the same list appears in both languages, and a second copy of the loop is a
     second place for the order to stop matching the sort. -->
{#snippet affordMovers(lang)}{#each affordMoved as row, i (row.code)}{i ? ", " : ""}{lang === "bg"
      ? row.bgName
      : row.enName}
    {pct(row.changePct)}{/each}{/snippet}

<!--
  The same series as a table a reader can read a figure off.

  Closed by default, because it is the long form and the plot above it is the
  short one — and open on a `#`-linked visit is not something a `<details>` can
  do without script. `cols` are `{bg, en}` pairs; `rows` come from `rowsOf`.

  `note` is for what a reader needs IN ORDER TO READ THIS TABLE and nowhere
  else — the notation its cells are in, the publisher's key to the flag column.
  Set beside the disclosure it belongs to two quiet paragraphs on every reader's
  screen to serve the ones who opened it; inside, it is on screen exactly when
  the column it explains is.
-->
{#snippet numbersTable(
  open,
  caption,
  cols,
  rows,
  format,
  flagged = false,
  note = null,
  rowHead = null
)}
  <details class="numbers">
    <summary>
      <span class="l-bg">{open.bg}</span>
      <span class="l-en">{open.en}</span>
    </summary>
    <div class="scroll" use:scrollCue role="region" tabindex="0" aria-label={t(caption, $lang)}>
      <table class="fig-table">
        <thead>
          <tr>
            <!-- A period down the left is what every series here has, and the
                 cross-city table is the one whose rows are PLACES: 25 cities
                 across the top is 26 columns, which a scroll box holds and a
                 sheet loses at the edge, since print releases the clipping
                 rather than widening the page. -->
            <th scope="col">
              <span class="l-bg">{(rowHead ?? COPY.mktColPeriod).bg}</span>
              <span class="l-en">{(rowHead ?? COPY.mktColPeriod).en}</span>
            </th>
            {#each cols as c (c.bg)}
              <th scope="col" class="num">
                <span class="l-bg">{c.bg}</span>
                <span class="l-en">{c.en}</span>
              </th>
            {/each}
            {#if flagged}
              <th scope="col">
                <span class="l-bg">{COPY.mktColFlag.bg}</span>
                <span class="l-en">{COPY.mktColFlag.en}</span>
              </th>
            {/if}
          </tr>
        </thead>
        <tbody>
          {#each rows as r (r.period)}
            <tr>
              {#if r.label}
                <th scope="row">
                  <span class="l-bg">{r.label.bg}</span>
                  <span class="l-en">{r.label.en}</span>
                </th>
              {:else}
                <th scope="row" class="mono">{periodLong(r.period, $lang)}</th>
              {/if}
              {#each r.values as v, i (i)}
                <td class="num mono">{format(v)}</td>
              {/each}
              {#if flagged}
                <td class="mono flag">{r.flag ?? ""}</td>
              {/if}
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

<!-- A signed figure as a bar from the column's one zero, so each row is read
     against every other row. Hidden from assistive technology: the figure is
     the text beside it, and the bar adds only the comparison by eye. -->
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

<!-- A column head with the quarter its own workbook or cube is at. Two
     publishers on four release calendars reach this page, and the period is
     what tells two adjacent columns apart when one of them falls behind. -->
{#snippet colHead(label, period)}
  <span class="l-bg">{label.bg}</span>
  <span class="l-en">{label.en}</span>
  {#if period}{@render cellPeriod(period)}{/if}
{/snippet}

<!-- A cell's own period, where it is not its column's, and a column head's.
     A key like "2026-Q2", or a `{bg, en}` pair for a year, which `periodLong`
     would write bare where Bulgarian writes «2026 г.». -->
{#snippet cellPeriod(period)}
  <small class="q">
    <span class="l-bg">{typeof period === "string" ? periodLong(period, "bg") : period.bg}</span>
    <span class="l-en">{typeof period === "string" ? periodLong(period, "en") : period.en}</span>
  </small>
{/snippet}

<!--
  A column head that sorts its table: WAI's sortable-table pattern, a button in
  the `th` and `aria-sort` on the `th`, so a screen reader hears the column, that
  it is a control and which way the rows run now. The arrow is for the eye only.
  A whole-cell button rather than `.tap`, because the cell is already the
  target a thumb aims at and a scroll box would clip a hit area grown past it.
-->
{#snippet sortHead(sort, onsort, key, label, period = null, first = "desc")}
  <th
    scope="col"
    class={first === "asc" ? "" : "num"}
    aria-sort={sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
  >
    <!-- `data-prints`, because its words are the column's head: on paper the
         button goes on being the label and only its arrow stops. -->
    <button
      type="button"
      class="sort"
      data-prints
      onclick={() => onsort(nextSort(sort, key, first))}
    >
      <span class="head">{@render colHead(label, period)}</span>
      <span class="dir" aria-hidden="true">
        {sort.key !== key ? "↕" : sort.dir === "asc" ? "↑" : "↓"}
      </span>
    </button>
  </th>
{/snippet}

<main id="main" class="wrap market">
  <h1>
    <span class="l-bg">Цените на имотите и пазарът на жилища</span>
    <span class="l-en">Property prices and the housing market</span>
  </h1>

  <!-- One sentence with the two figures most asked for, both slots from the
       tiles under it, so the prose and the tile cannot quote two quarters. -->
  {#if first.prices.value != null && first.sales.changePct.value != null}
    {@const price = way(first.prices.value)}
    {@const sold = way(first.sales.changePct.value)}
    <p class="lead">
      <span class="l-bg">
        За година до {periodLong(first.prices.period, "bg")} жилищата
        {#if price === "up"}поскъпнаха с {abs1(
            first.prices.value
          )}%{:else if price === "down"}поевтиняха с {abs1(first.prices.value)}%{:else}запазиха
          цената си{/if}, а продадените жилища
        {#if sold === "up"}се увеличиха с {abs1(
            first.sales.changePct.value
          )}%{:else if sold === "down"}намаляха с {abs1(first.sales.changePct.value)}%{:else}бяха
          колкото година по-рано{/if}.
      </span>
      <span class="l-en">
        In the year to {periodLong(first.prices.period, "en")} homes
        {#if price === "up"}rose {abs1(first.prices.value)}% in price{:else if price === "down"}fell
          {abs1(first.prices.value)}% in price{:else}held their price{/if}, and
        {#if sold === "up"}{abs1(first.sales.changePct.value)}% more{:else if sold === "down"}{abs1(
            first.sales.changePct.value
          )}% fewer{:else}as many{/if}
        were sold.
      </span>
    </p>
  {/if}

  <!-- The city list before the tiles: at 360px six tiles run past the first
       screen, and the way to a reader's own city may not. -->
  <CityMove
    label={t(COPY.mktMoveK, $lang)}
    pick={t(COPY.mktMovePick, $lang)}
    rows={roster.rows}
    links={SECTIONS.map((s) => ({ href: s.href, label: t(s.label, $lang) }))}
  />

  <div class="stats tiles">
    {#if first.prices.value != null}
      {@render tile(
        pct(first.prices.value),
        first.prices.real
          ? {
              bg: `${COPY.mktKeyReal.bg} ${percentSigned(first.prices.real.value, 1, "bg")}`,
              en: `${COPY.mktKeyReal.en} ${percentSigned(first.prices.real.value, 1, "en")}`,
            }
          : null,
        first.prices.spark,
        COPY.mktTilePrices,
        COPY.srcEurostat,
        first.prices.sourceUrl,
        when(first.prices.period),
        first.prices.apiUrl
      )}
    {/if}
    {#if first.sales.value}
      {@render tile(
        fmt0(first.sales.value),
        first.sales.changePct.value != null
          ? {
              bg: t(COPY.mktTileOnYear, "bg", {
                p: percentSigned(first.sales.changePct.value, 1, "bg"),
              }),
              en: t(COPY.mktTileOnYear, "en", {
                p: percentSigned(first.sales.changePct.value, 1, "en"),
              }),
            }
          : null,
        first.sales.spark,
        COPY.mktKDeals,
        COPY.srcEurostat,
        first.sales.sourceUrl,
        when(first.sales.period),
        first.sales.apiUrl
      )}
    {/if}
    {#if first.years.value != null}
      {@render tile(
        fmt(first.years.value),
        null,
        null,
        COPY.mktKYearsOfPay,
        COPY.srcEurostatNsi,
        first.years.wageUrl,
        whenPair(first.years.dealPeriod, COPY.srcEurostat, first.years.wagePeriod, COPY.srcNsi)
      )}
    {/if}
    {#if first.rate.value != null}
      {@render tile(
        `${fmt(first.rate.value, 2)}%`,
        first.rate.yearAgo
          ? {
              bg: t(COPY.mktTileYearAgo, "bg", {
                v: `${number(first.rate.yearAgo.value, 2, "bg")}%`,
              }),
              en: t(COPY.mktTileYearAgo, "en", {
                v: `${number(first.rate.yearAgo.value, 2, "en")}%`,
              }),
            }
          : null,
        first.rate.spark,
        COPY.howKAar,
        COPY.srcEcbMir,
        first.rate.sourceUrl,
        when(first.rate.refPeriod)
      )}
    {/if}
    {#if first.permits.value != null}
      {@render tile(
        pct(first.permits.value),
        null,
        first.permits.spark,
        COPY.mktTilePermits,
        COPY.srcEurostat,
        first.permits.sourceUrl,
        when(first.permits.refPeriod),
        first.permits.apiUrl
      )}
    {/if}
    {#if first.rank}
      {@render tile(
        fmt0(first.rank.rank),
        {
          bg: t(COPY.mktTileOf, "bg", { n: integer(first.rank.of, "bg") }),
          en: t(COPY.mktTileOf, "en", { n: integer(first.rank.of, "en") }),
        },
        null,
        COPY.mktTileRank,
        COPY.srcEurostat,
        first.rank.sourceUrl,
        when(first.rank.refPeriod),
        first.rank.apiUrl
      )}
    {/if}
  </div>

  <!-- What the price is not: the notary, the taxes and the cash on the day,
       which the deal-cost calculator adds up for one purchase. -->
  <p class="onward deal">
    <span class="l-bg"><a href="/sdelka/">Колко струва самата сделка →</a></span>
    <span class="l-en"><a href={langHref("/sdelka/", "en")}>What the deal itself costs →</a></span>
  </p>

  <!-- Under the tiles rather than above the page: at 360px a band above them
       pushes the first row off the screen on exactly the day it matters. -->
  <DataLate {notice} inset />

  <!-- Directly under the tiles it discloses: three of them are ours, and
       Eurostat permit that on condition it is stated to the end user. -->
  {#if first.prices.real || first.sales.changePct.value != null || first.years.value != null}
    {@render ourSum(
      {
        bg:
          `Три от числата горе са наша сметка от публикувани числа: промяната ` +
          `${COPY.mktKeyReal.bg}, промяната в продадените жилища и годините заплата. Заплатата ` +
          `в последното е брутната, както я публикува НСИ, а не парите на ръка, а жилището и ` +
          `заплатата са средни за цялата страна, а не сметката на конкретен купувач в ` +
          `конкретен град.`,
        en:
          `Three of the figures above are our arithmetic from published numbers: the change ` +
          `${COPY.mktKeyReal.en}, the change in dwellings sold and the years of pay. The wage in ` +
          `the last is the one before tax and contributions, as NSI publish it, and both it and ` +
          `the dwelling are country-wide averages rather than any particular buyer's ` +
          `arithmetic in any particular city.`,
      },
      first.derivedFrom
    )}
    {@render howMade({
      bg:
        `Промяната ${COPY.mktKeyReal.bg} е индексът на Евростат без общото поскъпване, ` +
        `тримесечието срещу същото тримесечие година по-рано; промяната в продадените жилища ` +
        `сравнява броя по същия начин. „Колко години заплата“ е средната сделка на Евростат, ` +
        `разделена на дванадесет средни месечни заплати на НСИ за всички дейности. Двата файла ` +
        `се срещат едва тук, в браузъра ти, така че във всеки от тях стоят числата само на един ` +
        `публикуващ орган. Таблицата на НСИ мери наетите по трудово правоотношение, така че ` +
        `работещите на свободна практика и собствениците на фирми не влизат в тази средна ` +
        `заплата. Смятаме с брутната заплата, защото нетната зависи от данъчните правила за ` +
        `съответната година, а те биха добавили трети източник към сметка между две институции.`,
      en:
        `The change ${COPY.mktKeyReal.en} is Eurostat's index with the general rise in prices ` +
        `taken out, the quarter against the same quarter a year earlier; the change in ` +
        `dwellings sold compares the count the same way. The years figure is Eurostat's average ` +
        `transaction divided by twelve of NSI's published average monthly wages across all ` +
        `activities. The two files meet only here, in your browser, which is what keeps each of ` +
        `them one publisher's data. NSI's table measures employees under a labour contract, so ` +
        `the self-employed and company owners are not in that average. We use the gross wage ` +
        `because the net one depends on each year's tax rules, and those would add a third ` +
        `source to arithmetic between two publishers.`,
    })}
  {/if}

  <!-- Interface documentation for a pattern the page uses two dozen times, one
       interaction from the source lines it is about. -->
  {@render howMade(
    {
      bg:
        `Първата отваря таблицата на публикуващия. Там до нашето число стоят и всички останали ` +
        `мерки от същия набор: брой, индекс, месечна и годишна промяна, затова за същата ` +
        `държава и същото тримесечие там се вижда повече от едно число. Втората, ` +
        `„${COPY.mktSrcQuery.bg}“, връща точно това, което пише тук, и нищо друго.`,
      en:
        `The first opens the publisher's own table. Our figure sits there beside every other ` +
        `measure in the same dataset (a count, an index, a quarterly and an annual rate), so ` +
        `the same country and quarter shows more than one number there. The second, ` +
        `“${COPY.mktSrcQuery.en}”, returns exactly what is printed here and nothing else.`,
    },
    COPY.mktHowLinks
  )}

  <!-- 1 ------------------------------------------------------------------ -->
  <section id="prices">
    <h2>
      <span class="l-bg">Колко струва</span>
      <span class="l-en">What it costs</span>
    </h2>
    <!-- The window, and only the window. Two columns headed «Евростат» and
         «НСИ» over rows named by dwelling type say whose the figures are and
         what they cover, and «нито едната не е наша сметка» is the first line
         of the disclosure under them — but nothing in the table says the
         percentages are a year's. -->
    <p>
      <span class="l-bg">С колко са се променили цените на сделките за една година.</span>
      <span class="l-en">How much transaction prices moved in a year.</span>
    </p>

    {#if priceRate.total.value != null}
      <div
        class="scroll"
        use:scrollCue
        role="region"
        tabindex="0"
        aria-label={t(COPY.mktTblPrices, $lang)}
      >
        <table class="fig-table">
          <thead>
            <tr>
              <th scope="col">{@render colHead(COPY.mktColKind, null)}</th>
              <th scope="col" class="num">
                {@render colHead(COPY.mktColEurostat, priceRate.period)}
              </th>
              <th scope="col" class="num">
                {@render colHead(COPY.mktColNsi, nsiNational.refPeriod)}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr class="mark">
              <th scope="row">{@render colHead(COPY.mktRowTotal, null)}</th>
              <td class="num mono">{pct(priceRate.total.value)}</td>
              <td class="num mono">{pct(nsiNational.value)}</td>
            </tr>
            <tr>
              <th scope="row">{@render colHead(COPY.mktRowNew, null)}</th>
              <td class="num mono">{pct(priceRate.newBuild)}</td>
              <td class="num mono">{pct(nsiNational.newBuild)}</td>
            </tr>
            <tr>
              <th scope="row">{@render colHead(COPY.mktRowExisting, null)}</th>
              <td class="num mono">{pct(priceRate.existing)}</td>
              <td class="num mono">{pct(nsiNational.existing)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="ss tsrc">
        {@render srcLine(
          COPY.srcEurostat,
          priceRate.total.sourceUrl,
          when(priceRate.period),
          priceRate.total.apiUrl
        )}
        {#if nsiNational.value != null}
          <span class="sep">·</span>
          {@render srcLine(COPY.srcNsi, nsiNational.sourceUrl, when(nsiNational.refPeriod))}
        {/if}
      </p>
      <!-- Why there are two columns, and why neither of them is worked out here
           from the index this section draws twice. Both are commitments rather
           than details, and both are answers to a question a reader has only
           once they are already checking one column against the other. After
           the source line, never between it and the table. -->
      {@render howMade({
        bg:
          `Едно и също число стига дотук по два пътя: НСИ го изчислява, Евростат го ` +
          `разпространява, затова таблицата има две колони, за да се види, че съвпадат. Нито ` +
          `едната не е наша сметка от индекса. НСИ е сменял базата му (годината, приравнена ` +
          `на 100), и процент, пресметнат наново през старата и през новата, може да се ` +
          `разминава с публикувания в последния знак.`,
        en:
          `One figure reaches this page by two routes: NSI compile it and Eurostat disseminate ` +
          `it, so the table has two columns and a reader can see they agree. Neither is worked ` +
          `out here from the index. NSI has changed its base (the year set to 100), and a rate ` +
          `recomputed across the old base and the new one can differ from the published one in ` +
          `the last decimal.`,
      })}
    {/if}

    <!-- The index, and the one thing the base year may not be called.

         `base_year` is the year Eurostat SET TO 100. It is not where the record
         begins: the series runs from long before it, and its early quarters are
         under the reference rule. Call it the start and the sentence contradicts
         the picture beside it — every digit stays correct, the axis stays
         correct, and a reader concludes we hold no data before that year and
         cannot read a point drawn below ×1. `verify_copy.mjs` §"the index's base
         year is never called the start of the series" is the guard.

         The base is also an ANNUAL average and no single quarter equals it, so
         the ×1 rule passes between the base year's own points rather than
         through one of them. A reader who goes looking for the quarter where
         the line touches ×1 does not find it. -->
    {#if indexSeries.points.length > 8}
      <!-- The two readings said out loud, from the payload. A chart answers
           «how much dearer» only for a reader who can read a line off an axis;
           this is the same two numbers in a sentence, and the second sentence
           is the one comparison on the page nobody else in Bulgaria publishes
           with a source attached. Both are slots — the years, the multiples and
           the shortfall all come out of the series' own extremes, so a quarter
           that moves any of them moves the sentence too. -->
      {#if reading.times != null && reading.realTimes != null}
        <p class="reading">
          <span class="l-bg">
            Парите, които се плащат за жилище днес, са <b>×{fmt(reading.times)}</b> от тези през {reading.baseYear}
            г. Но и всичко останало поскъпна, и мерено спрямо него жилището е
            <b>×{fmt(reading.realTimes)}</b> от тогавашната си цена.
            {#if reading.realBelowPeakPct != null && reading.realPeakPeriod}
              Така мерено, нивото днес е с {fmt(reading.realBelowPeakPct)}% под най-високото, което
              Евростат е отчитал (през {periodLong(reading.realPeakPeriod, "bg")}).{/if}
          </span>
          <!-- «×N» is a RATIO and the English has to keep it one. "takes ×2.7
               as much money" is missing the word the construction needs — "as
               much as" governs "times", not a multiplication sign — and "homes
               are ×1.6 dearer" turns the ratio into a difference, which is a
               different figure: ×1,6 is sixty per cent dearer, not a hundred
               and sixty. Both halves say what the level IS a multiple of, which
               is what the axis beside them is labelled in. -->
          <span class="l-en">
            The money paid for a home today is <b>×{fmt(reading.times)}</b> what it was in {reading.baseYear}.
            But everything else got dearer too, and measured against that a home is
            <b>×{fmt(reading.realTimes)}</b> what it was.
            {#if reading.realBelowPeakPct != null && reading.realPeakPeriod}
              On that measure today's level is {fmt(reading.realBelowPeakPct)}% below the highest
              Eurostat have recorded, in {periodLong(reading.realPeakPeriod, "en")}.{/if}
          </span>
        </p>
        <p class="ss tsrc">
          {@render srcLine(
            COPY.srcEurostat,
            reading.sourceUrl,
            spanned(indexSeries),
            reading.apiUrl
          )}
          <span class="sep">·</span>
          {@render srcLine(
            COPY.srcEurostat,
            reading.realSourceUrl,
            spanned(indexRealSeries),
            reading.realApiUrl
          )}
        </p>
      {/if}

      <!-- **The ticks are chosen in MULTIPLES and then converted back to index
           levels, never the other way round.** This is the one axis on the page
           whose labels are not the unit its data is in: the series is an index
           on the base the payload declares and the axis reads «×1», «×2». Round
           steps found over the levels are 50s and 100s, which come out as ×0,5
           and ×1,5 — round in a unit nobody sees. Found over the multiples they
           are round in the unit on screen, and the level they correspond to is
           whatever it has to be.

           Six intervals rather than five, because this plot is the tall one and
           the extra room is what it was given for. -->
      {@const indexMultiples = niceTicks(
        indexScale.min / indexScale.reference,
        indexScale.max / indexScale.reference,
        6
      )}
      {@const indexAxis = {
        min: indexMultiples.min * indexScale.reference,
        max: indexMultiples.max * indexScale.reference,
        reference: indexScale.reference,
      }}
      <figure class="chart">
        <div
          class="plot labelled"
          use:readout={reads(
            indexSeries,
            readAt(indexSeries, [indexRealSeries], times, [COPY.mktKeyNominal, COPY.mktKeyReal])
          )}
        >
          <!-- The axis is in multiples, which is what makes it readable at all.
               «272,63» names no unit, is anchored to a year somebody picked, and
               connects to nothing a reader has ever paid; «×2,7» is the same
               cell divided by the base the payload declares. The numbers table
               under the chart keeps the published index, because that is the
               figure a sceptic checks against Eurostat. -->
          {@render yAxis(
            indexMultiples.values.map((m) => ({
              at: tickAt(m * indexScale.reference, indexAxis),
              // «×1,0» reads as a measurement where «×1» is a definition, and
              // the key beside the chart says «×1 = средното за {year} г.» — so
              // a whole multiple is written whole and a half keeps its decimal.
              label: m === 0 ? "0" : times(m * indexScale.reference, Number.isInteger(m) ? 0 : 1),
            }))
          )}
          <svg
            class="pane"
            viewBox="0 0 {CH_W} {CH_TALL}"
            role="img"
            aria-label={t(COPY.mktChartIndex, $lang, {
              from: periodLong(indexSeries.from, $lang),
              to: periodLong(indexSeries.to, $lang),
              base: reading.baseYear,
              low: fmt(indexTimesBase(indexSeries.trough?.value, indexScale.reference)),
              lowAt: periodLong(indexSeries.trough?.period, $lang),
              peak: fmt(indexTimesBase(indexSeries.peak?.value, indexScale.reference)),
              peakAt: periodLong(indexSeries.peak?.period, $lang),
              last: fmt(reading.times),
              realPeak: fmt(indexTimesBase(indexRealSeries.peak?.value, indexScale.reference)),
              realPeakAt: periodLong(indexRealSeries.peak?.period, $lang),
              realLast: fmt(reading.realTimes),
            })}
          >
            {@render gridlines(indexAxis, indexScale.reference, CH_TALL)}
            {@render yearRules(xTicks(indexSeries), CH_TALL)}
            <line
              class="plot-base"
              x1="0"
              y1={yOf(indexScale.reference, indexAxis, CH_TALL)}
              x2={CH_W}
              y2={yOf(indexScale.reference, indexAxis, CH_TALL)}
            />
            <!-- A quarter Eurostat marked as a break in their own series. Drawn as
                 a rule rather than smoothed over: the line either side of it is
                 not one continuous measurement, and joining them without saying
                 so is a claim the publisher declined to make. -->
            {#each Object.entries(indexSeries.flags) as [period, letter] (period)}
              {#if letter.includes("b")}
                {@const i = indexSeries.points.findIndex((p) => p.period === period)}
                {#if i >= 0}
                  <line
                    class="plot-break"
                    x1={lineX(i, indexSeries.points.length)}
                    y1="0"
                    x2={lineX(i, indexSeries.points.length)}
                    y2={CH_TALL}
                  >
                    <title>{period}: {t(COPY.mktFlagB, $lang)}</title>
                  </line>
                {/if}
              {/if}
            {/each}
            <path
              class="plot-line second"
              d={path({ ...indexRealSeries, ...indexAxis }, CH_TALL)}
            />
            <path class="plot-line" d={path({ ...indexSeries, ...indexAxis }, CH_TALL)} />
            <!-- The quarter the paragraph above this chart names, marked on the
                 chart. «нивото днес е с 4,3% под най-високото, което Евростат е
                 отчитал — през Q3 2008» is a sentence about a point a reader
                 then has to find by eye across eighty-five columns; a ring puts
                 the sentence and the picture in the same place. Only the
                 deflated line has an interior peak — the nominal one is still
                 rising, so its highest reading IS its last point and already
                 carries the newest-reading mark. -->
            {#if indexRealSeries.peak && indexRealSeries.peak !== indexRealSeries.points.at(-1)}
              {@const i = indexRealSeries.points.indexOf(indexRealSeries.peak)}
              <circle
                class="plot-peak"
                cx={lineX(i, indexRealSeries.points.length)}
                cy={yOf(indexRealSeries.peak.value, indexAxis, CH_TALL)}
                aria-hidden="true"
              />
            {/if}
            {@render lastPoint({ ...indexRealSeries, ...indexAxis }, indexAxis, CH_TALL, true)}
            {@render lastPoint({ ...indexSeries, ...indexAxis }, indexAxis, CH_TALL)}
            {@render dots({ ...indexSeries, ...indexAxis }, times, CH_TALL)}
            <line
              class="plot-axis"
              x1="0"
              y1={yOf(0, indexAxis, CH_TALL)}
              x2={CH_W}
              y2={yOf(0, indexAxis, CH_TALL)}
            />
          </svg>
          <!-- The two series' own current multiples, which is what a reader
               came for and what an axis eleven ticks long makes them estimate.
               Read off the last POINT rather than out of `reading`, so the digits
               and the mark beside them cannot come from two different quarters. -->
          {@render sLabels(
            [indexSeries, indexRealSeries]
              .map((s) => s.points.at(-1))
              .filter(Boolean)
              .map((p) => ({ at: tickAt(p.value, indexAxis), label: times(p.value) }))
          )}
          {@render xYears(xTicks(indexSeries))}
        </div>
        <figcaption>
          <span class="key one">
            <span class="l-bg">{COPY.mktKeyNominal.bg}</span><span class="l-en">
              {COPY.mktKeyNominal.en}
            </span>
          </span>
          <span class="key two">
            <span class="l-bg">{COPY.mktKeyReal.bg}</span><span class="l-en">
              {COPY.mktKeyReal.en}
            </span>
          </span>
          <span>
            <span class="l-bg">
              {t(COPY.mktRefIndexBase, "bg", { year: reading.baseYear })}
            </span><span class="l-en">
              {t(COPY.mktRefIndexBase, "en", { year: reading.baseYear })}
            </span>
          </span>
          <!-- Named only where one is drawn. The rules come out of the
               payload's own flags, so a quarter Eurostat stops flagging takes
               its key with it rather than leaving a legend entry for a mark
               that is no longer on the picture. A mark with no key is a mark a
               reader cannot account for, and these two are the only ones on the
               plot with nothing in the caption to look them up in. -->
          {#if indexRealSeries.peak && indexRealSeries.peak !== indexRealSeries.points.at(-1)}
            <span class="key peak">
              <span class="l-bg">{COPY.mktKeyPeak.bg}</span><span class="l-en">
                {COPY.mktKeyPeak.en}
              </span>
            </span>
          {/if}
          {#if Object.values(indexSeries.flags).some((f) => f.includes("b"))}
            <span class="key brk">
              <span class="l-bg">{COPY.mktKeyBreak.bg}</span><span class="l-en">
                {COPY.mktKeyBreak.en}
              </span>
            </span>
          {/if}
        </figcaption>
      </figure>
      <p class="ss tsrc">
        {@render srcLine(
          COPY.srcEurostat,
          indexSeries.sourceUrl,
          spanned(indexSeries),
          indexSeries.apiUrl
        )}
      </p>
      {@render numbersTable(
        countLabel(COPY.mktOpenQuarters, indexSeries.points.length),
        COPY.mktTblIndexNumbers,
        [COPY.mktColIndex, COPY.mktColIndexReal],
        rowsOf(indexSeries, [indexRealSeries]),
        (v) => fmt(v),
        true,
        // The bridge between the two forms, and it has to be written or one
        // cell reads «×2,7» on the chart and «272,63» in the table with nothing
        // saying they are the same figure. The table keeps the published form on
        // purpose: an index level is what a sceptic checks against Eurostat's
        // own table, and the multiple is what a reader understands. Eurostat's
        // key travels with it, because the letters it decodes are in a column of
        // this table and on nothing else the page draws.
        //
        // WHICH price rise the second column takes out, in the one place the
        // question can be asked: this table is where both columns are on screen
        // at once. The headline figure the calculator is built on is the HICP,
        // so «без поскъпването на всичко останало» reads as "without THAT" —
        // and Eurostat deflate by the national accounts deflator for household
        // final consumption instead, a near neighbour of the HICP and not the
        // same series. Somebody reconciling this column against our published
        // inflation gets figures that nearly agree, which is the worst way to
        // find out they are two measurements.
        {
          bg:
            `Числата са както ги публикува Евростат: индекс, в който средното за ` +
            `${reading.baseYear} г. е 100; картинката отгоре показва същите числа, разделени на ` +
            `това 100. Втората колона е разделена и на дефлатора за крайното потребление на ` +
            `домакинствата, роднина на инфлацията, която този сайт показва, но не същият ред.` +
            (flagKey.length
              ? ` ${COPY.mktFlagsLead.bg} ${flagKey.map((l) => FLAG_COPY[l].bg).join(" · ")}`
              : ""),
          en:
            `The figures are as Eurostat publish them: an index with the average for ` +
            `${reading.baseYear} written as 100; the chart above shows the same figures divided ` +
            `by that 100. The second column is divided by the national accounts deflator for ` +
            `household final consumption as well, a near relative of the inflation figure this ` +
            `site publishes rather than the same series.` +
            (flagKey.length
              ? ` ${COPY.mktFlagsLead.en} ${flagKey.map((l) => FLAG_COPY[l].en).join(" · ")}`
              : ""),
        }
      )}
    {/if}
    <!-- What the chart's unit is and what the two lines answer: how to read
         it, one interaction away, rather than two paragraphs above it. -->
    {#if indexSeries.points.length > 8}
      {@render howMade({
        bg:
          `Картинката мери колко пъти са по-високи цените от една година, взета за мерило: ` +
          `${reading.baseYear} г., линията ×1. Тя е мерилото, а не началото на редицата, затова ` +
          `вляво от нея има точки под ×1: тогава жилищата са стрували по-малко. Плътният ред ` +
          `брои пари, колко пъти повече пари се дават за жилище. Пунктираният маха поскъпването ` +
          `на всичко останало и отговаря на другия въпрос: поскъпнали ли са жилищата повече от ` +
          `всичко друго, което купуваме.`,
        en:
          `The chart measures how many times higher prices are than in one year taken as the ` +
          `yardstick: ${reading.baseYear}, the ×1 line. It is the yardstick rather than the start ` +
          `of the record, which is why there are points below ×1 to the left of it: ` +
          `homes cost less then. The solid line counts money: how many times more of it changes ` +
          `hands for a home. The dashed one takes the rise in everything else out and answers the other ` +
          `question: have homes got dearer than everything else we buy.`,
      })}
    {/if}
  </section>

  <!-- Bulgaria in the EU --------------------------------------------------- -->
  <section id="eu">
    <h2>
      <span class="l-bg">България в ЕС</span>
      <span class="l-en">Bulgaria in the EU</span>
    </h2>
    {#if euRank.bg}
      {@const sideK = euSide === "real" ? COPY.mktKeyReal : COPY.mktKeyNominal}
      {@const nb = euRank.neighbour}
      <!-- One sentence, read off the same ranking as the row it names, so the
           place and the figure cannot come from two spans. -->
      <p>
        <span class="l-bg">
          {#if euSpan === "year"}За година до{:else if euSpan === "five"}За пет години до{:else}От
            средното за {euShown.baseYear} г. до{/if}
          {periodLong(euRank.to, "bg")} България е на {ordinalDay(euRank.bg.rank, "bg")} място от {euRank.of}
          държави в ЕС по промяната в цените на жилищата, {sideK.bg}: {percentSigned(
            euRank.bg.value,
            1,
            "bg"
          )}.
          {#if euRank.eu}{geo(euRank.eu.geo).bg}: {percentSigned(
              euRank.eu.value,
              1,
              "bg"
            )}{/if}{#if nb};
            {geo(nb.geo).bg}: {percentSigned(nb.value, 1, "bg")}{/if}.
        </span>
        <span class="l-en">
          {#if euSpan === "year"}In the year to{:else if euSpan === "five"}In the five years to{:else}From
            the {euShown.baseYear} average to{/if}
          {periodLong(euRank.to, "en")} Bulgaria comes {ordinalDay(euRank.bg.rank, "en")} of {euRank.of}
          EU members by the change in house prices, {sideK.en}: {percentSigned(
            euRank.bg.value,
            1,
            "en"
          )}.
          {#if euRank.eu}{geo(euRank.eu.geo).en}: {percentSigned(
              euRank.eu.value,
              1,
              "en"
            )}{/if}{#if nb};
            {geo(nb.geo).en}: {percentSigned(nb.value, 1, "en")}{/if}.
        </span>
      </p>

      <div class="switches">
        <div class="switch-row" role="group" aria-label={t(COPY.mktEuGroupSide, $lang)}>
          {#each [["nominal", COPY.mktKeyNominal], ["real", COPY.mktKeyReal]] as [key, label] (key)}
            <button
              type="button"
              class="tap"
              aria-pressed={euSide === key}
              onclick={() => (euSide = key)}
            >
              {t(label, $lang)}
            </button>
          {/each}
        </div>
        <div class="switch-row" role="group" aria-label={t(COPY.mktEuGroupSpan, $lang)}>
          {#each EU_HORIZONS as key (key)}
            <button
              type="button"
              class="tap"
              aria-pressed={euSpan === key}
              onclick={() => (euSpan = key)}
            >
              {spanLabel(key, $lang)}
            </button>
          {/each}
        </div>
      </div>

      <div
        class="scroll tall"
        use:scrollCue
        role="region"
        tabindex="0"
        aria-label={t(COPY.mktTblEu, $lang)}
      >
        <table class="fig-table eu">
          <thead>
            <tr>
              <th scope="col" class="num">{@render colHead(COPY.mktColRank, null)}</th>
              <th scope="col">{@render colHead(COPY.mktColCountry, null)}</th>
              <th scope="col" class="num">
                <span class="l-bg">{COPY.mktColChange.bg}, {spanLabel(euSpan, "bg")}</span>
                <span class="l-en">{COPY.mktColChange.en}, {spanLabel(euSpan, "en")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {#each euTable.rows as row (row.geo)}
              <tr
                class:mark={row.geo === "BG" || row.geo === eu.neighbour}
                class:avg={row.rank === null}
              >
                <td class="num mono">{row.rank ?? "—"}</td>
                <th scope="row">
                  <span class="l-bg">{geo(row.geo).bg}</span>
                  <span class="l-en">{geo(row.geo).en}</span>
                </th>
                <td class="num mono">
                  {@render signedBar(row.value, euTable.scale)}{pct(row.value)}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="ss tsrc">
        {@render srcLine(
          COPY.srcEurostat,
          euRank.sourceUrl,
          euSpan === "year"
            ? when(euRank.to)
            : {
                bg: `${periodLong(euRank.from, "bg")} – ${periodLong(euRank.to, "bg")}`,
                en: `${periodLong(euRank.from, "en")} – ${periodLong(euRank.to, "en")}`,
              },
          euRank.apiUrl
        )}
      </p>
      {#if euRank.method}
        {@render ourSum(
          {
            bg:
              (euSpan === "base"
                ? `Тази промяна е наша сметка: индексът на всяка държава за ` +
                  `${periodLong(euRank.to, "bg")}, разделен на средното ѝ за ${euShown.baseYear} г., ` +
                  `което по определение е 100.`
                : `Тази промяна е наша сметка: индексът на всяка държава за ` +
                  `${periodLong(euRank.to, "bg")} срещу същото тримесечие ` +
                  `${euSpan === "five" ? "пет години" : "година"} по-рано в нейния собствен ред.`) +
              ` Числото на Евростат е само промяната за година в пари.`,
            en:
              (euSpan === "base"
                ? `This change is our arithmetic: each country's index for ` +
                  `${periodLong(euRank.to, "en")} over its own ${euShown.baseYear} average, which ` +
                  `is 100 by definition.`
                : `This change is our arithmetic: each country's index for ` +
                  `${periodLong(euRank.to, "en")} against the same quarter ` +
                  `${euSpan === "five" ? "five years" : "a year"} earlier in its own series.`) +
              ` Eurostat's own figure is only the one-year change in money.`,
          },
          euRank.derivedFrom
        )}
      {/if}
    {/if}

    {#if euShown.lines.find((l) => l.geo === "BG")?.points.length > 8}
      {@const bgLine = euShown.lines.find((l) => l.geo === "BG")}
      {@const others = euShown.lines.filter((l) => l.geo !== "BG")}
      {@const axis = niceTicks(0, euShown.scale.max)}
      {@const last = (l) => l.points.at(-1)?.value}
      {@const nbLine = others.find((l) => l.geo === eu.neighbour)}
      {@const euLine = others.find((l) => l.geo !== eu.neighbour)}
      <figure class="chart">
        <div
          class="plot labelled"
          use:readout={reads(
            bgLine,
            readAt(
              bgLine,
              others,
              fmt0,
              [bgLine, ...others].map((l) => geo(l.geo))
            )
          )}
        >
          {@render yAxis(axis.values.map((v) => ({ at: tickAt(v, axis), label: fmt0(v) })))}
          <svg
            class="pane"
            viewBox="0 0 {CH_W} {CH_H}"
            role="img"
            aria-label={t(COPY.mktChartEu, $lang, {
              side: t(euSide === "real" ? COPY.mktKeyReal : COPY.mktKeyNominal, $lang),
              nbName: t(geo(eu.neighbour), $lang),
              from: at(bgLine.from),
              to: at(bgLine.to),
              year: euShown.baseYear,
              bg: fmt0(last(bgLine)),
              nb: fmt0(nbLine ? last(nbLine) : null),
              eu: fmt0(euLine ? last(euLine) : null),
            })}
          >
            {@render gridlines(axis, 100)}
            {@render yearRules(xTicks(bgLine))}
            <line class="plot-base" x1="0" y1={yOf(100, axis)} x2={CH_W} y2={yOf(100, axis)} />
            <!-- Bulgaria last, so its stroke is on top; the other two are
                 `.second`, the class the chart's measurement steps over. -->
            {#each others as line (line.geo)}
              <path
                class="plot-line second {line.geo === eu.neighbour ? '' : 'third'}"
                d={path({ ...line, ...axis })}
              />
            {/each}
            <path class="plot-line" d={path({ ...bgLine, ...axis })} />
            {@render lastPoint({ ...bgLine, ...axis }, axis)}
            {@render dots({ ...bgLine, ...axis }, fmt0)}
            <line class="plot-axis" x1="0" y1={yOf(0, axis)} x2={CH_W} y2={yOf(0, axis)} />
          </svg>
          {@render sLabels(
            [bgLine, ...others]
              .filter((l) => Number.isFinite(last(l)))
              .map((l) => ({ at: tickAt(last(l), axis), label: fmt0(last(l)) }))
          )}
          {@render xYears(xTicks(bgLine))}
        </div>
        <figcaption>
          <span class="key one">
            <span class="l-bg">{COPY.geoBG.bg}</span><span class="l-en">{COPY.geoBG.en}</span>
          </span>
          <span class="key two">
            <span class="l-bg">{geo(eu.neighbour).bg}</span><span class="l-en">
              {geo(eu.neighbour).en}
            </span>
          </span>
          {#if euLine}
            <span class="key three">
              <span class="l-bg">{geo(euLine.geo).bg}</span><span class="l-en">
                {geo(euLine.geo).en}
              </span>
            </span>
          {/if}
          <span>
            <span class="l-bg">{t(COPY.mktEuRef, "bg", { year: euShown.baseYear })}</span><span
              class="l-en"
            >
              {t(COPY.mktEuRef, "en", { year: euShown.baseYear })}
            </span>
          </span>
        </figcaption>
      </figure>
      <p class="ss tsrc">
        {@render srcLine(COPY.srcEurostat, bgLine.sourceUrl, spanned(bgLine), bgLine.apiUrl)}
      </p>
      {@render numbersTable(
        countLabel(COPY.mktOpenQuarters, bgLine.points.length),
        COPY.mktTblEuNumbers,
        [bgLine, ...others].map((l) => geo(l.geo)),
        rowsOf(bgLine, others),
        (v) => fmt(v, 2)
      )}
    {/if}
    {@render howMade({
      bg:
        `Класирани са само държавите членки; средните за ЕС и за еврозоната стоят там, където ` +
        `пада тяхната промяна, без място. Две държави с еднакво закръглено число делят едно ` +
        `място. „${COPY.mktKeyReal.bg}“ е индексът на Евростат, разделен на дефлатора за ` +
        `крайното потребление на домакинствата.` +
        (eu.notPublished.length
          ? ` ${eu.notPublished.map((g) => geo(g).bg).join(", ")} липсва: Евростат не ` +
            `публикува индекс на цените на жилищата за нея.`
          : ""),
      en:
        `Only member states are ranked; the EU and euro-area averages sit where their own ` +
        `change falls, with no place. Two countries with the same rounded figure share a ` +
        `place. “${COPY.mktKeyReal.en}” is Eurostat's index divided by the deflator for ` +
        `household final consumption.` +
        (eu.notPublished.length
          ? ` ${eu.notPublished.map((g) => geo(g).en).join(", ")} is missing: Eurostat publish ` +
            `no house price index for it.`
          : ""),
    })}
  </section>

  <!-- 2 ------------------------------------------------------------------ -->
  <section id="deal">
    <h2>
      <span class="l-bg">Средната сделка</span>
      <span class="l-en">The average deal</span>
    </h2>
    <!-- What is INSIDE «общо платено», which the column head cannot carry. That
         the two figures are Eurostat's, for one scope and one quarter, is the
         three column heads and the period on each of them. -->
    <p>
      <span class="l-bg">
        „Платено общо“ е цената на самите жилища заедно със земята под тях, с ДДС при новото
        строителство; нотариусът, комисионата и банковите такси стоят извън нея, така че средната
        сделка е цената на жилището, а не цената на купуването му.
      </span>
      <span class="l-en">
        “Total paid” is the price of the dwellings themselves together with the land under them, VAT
        included on new builds; the notary, the agency commission and the bank fees sit outside it,
        so the average deal is what a home costs rather than what buying one costs.
      </span>
    </p>

    {#if deal.avg.value}
      <div
        class="scroll"
        use:scrollCue
        role="region"
        tabindex="0"
        aria-label={t(COPY.mktTblDeal, $lang)}
      >
        <table class="fig-table">
          <thead>
            <tr>
              <th scope="col">{@render colHead(COPY.mktColKind, null)}</th>
              <th scope="col" class="num">{@render colHead(COPY.mktColAvgPaid, deal.period)}</th>
              <th scope="col" class="num">{@render colHead(COPY.mktColTotalPaid, deal.period)}</th>
              <th scope="col" class="num">{@render colHead(COPY.mktColCount, deal.period)}</th>
            </tr>
          </thead>
          <tbody>
            <tr class="mark">
              <th scope="row">{@render colHead(COPY.mktRowTotal, null)}</th>
              <td class="num mono">{money(deal.avg.value)}</td>
              <td class="num mono">{money(deal.totalValue)}</td>
              <td class="num mono">{fmt0(deal.deals)}</td>
            </tr>
            <tr>
              <th scope="row">{@render colHead(COPY.mktRowNew, null)}</th>
              <td class="num mono">{money(deal.newBuild)}</td>
              <td class="num mono">{money(deal.newValue)}</td>
              <td class="num mono">{fmt0(deal.newDeals)}</td>
            </tr>
            <tr>
              <th scope="row">{@render colHead(COPY.mktRowExisting, null)}</th>
              <td class="num mono">{money(deal.existing)}</td>
              <td class="num mono">{money(deal.existingValue)}</td>
              <td class="num mono">{fmt0(deal.existingDeals)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="ss tsrc">
        {@render srcLine(COPY.srcEurostat, deal.avg.sourceUrl, when(deal.period), deal.avg.apiUrl)}
      </p>

      <!--
        The section's figure, said out loud, and the chart's introduction — one
        paragraph doing both jobs because they are the same sentence.

        THE PAGE'S SIGNATURE FIGURE WAS ONLY EVER A TABLE CELL. It is the one
        number here a reader can picture — every other price on the page is an
        index, a multiple or a percentage — and a cell in the second column of a
        four-column table is not where a reader takes a figure away from. The
        section states it the way §prices states its own, in the marked
        paragraph, so the two sections that answer "what does a home cost" both
        answer it in words.

        And it is the one chart on the page a reader met with nothing: every
        other plot has a sentence above it saying what it draws.

        **The gap between the two lines is not stated as a ratio, and that is a
        decision rather than an omission.** «×1,55» over these two would be our
        arithmetic over two figures that are already our division, and it reads
        as a claim about one dwelling against another — while each is a mean
        over a different mix, new builds weighted to the cities and existing
        dwellings sweeping in the whole country. The two figures are here and
        the subtraction is the reader's.
      -->
      <p class="reading">
        <span class="l-bg">
          За едно жилище са платени средно <b>{fmt0(deal.avg.value)} €</b> през тримесечието:
          {fmt0(deal.newBuild)} € за новото строителство и {fmt0(deal.existing)} € за съществуващото.
          Двата реда отдолу са на един мащаб.
        </span>
        <span class="l-en">
          A dwelling changed hands for <b>{money(deal.avg.value)}</b> on average in the quarter:
          {money(deal.newBuild)} for a new build and {money(deal.existing)} for an existing dwelling.
          The two lines below are drawn on one scale.
        </span>
      </p>

      <!-- The two lines apart, never one line for the total ---------------
           The average deal is a mean over whatever sold that quarter, so a
           TOTAL line moves with the mix of new builds and existing dwellings as
           much as with prices — and a line chart invites exactly the reading
           that mix will not support. Within one purchase type the mix is far
           narrower, and the two drawn on one scale show the gap between them,
           which is what the mix caveat is about. -->
      {#if dealNewSeries.points.length > 4}
        {@const dealAxis = niceTicks(dealScale.min, dealScale.max, 4)}
        <figure class="chart">
          <div
            class="plot labelled"
            use:readout={reads(
              dealNewSeries,
              readAt(dealNewSeries, [dealExistingSeries], money, [
                COPY.mktKeyNew,
                COPY.mktKeyExisting,
              ])
            )}
          >
            {@render yAxis(
              dealAxis.values.map((v) => ({
                at: tickAt(v, dealAxis),
                label: v === 0 ? "0" : money(v),
              }))
            )}
            <svg
              class="pane"
              viewBox="0 0 {CH_W} {CH_H}"
              role="img"
              aria-label={t(COPY.mktChartDeal, $lang, {
                from: at(dealNewSeries.from),
                to: at(dealNewSeries.to),
                new: fmt0(dealNewSeries.latest?.value),
                existing: fmt0(dealExistingSeries.latest?.value),
              })}
            >
              {@render gridlines(dealAxis)}
              {@render yearRules(xTicks(dealNewSeries))}
              <path class="plot-line" d={path({ ...dealNewSeries, ...dealAxis })} />
              <path class="plot-line second" d={path({ ...dealExistingSeries, ...dealAxis })} />
              {@render lastPoint({ ...dealExistingSeries, ...dealAxis }, dealAxis, CH_H, true)}
              {@render lastPoint({ ...dealNewSeries, ...dealAxis }, dealAxis, CH_H)}
              {@render dots({ ...dealNewSeries, ...dealAxis }, (v) => money(v))}
              <line
                class="plot-axis"
                x1="0"
                y1={yOf(0, dealAxis)}
                x2={CH_W}
                y2={yOf(0, dealAxis)}
              />
            </svg>
            {@render sLabels(
              [dealNewSeries, dealExistingSeries]
                .map((s) => s.points.at(-1))
                .filter(Boolean)
                .map((p) => ({ at: tickAt(p.value, dealAxis), label: money(p.value) }))
            )}
            {@render xYears(xTicks(dealNewSeries))}
          </div>
          <figcaption>
            <span class="key one">
              <span class="l-bg">{COPY.mktKeyNew.bg}</span><span class="l-en">
                {COPY.mktKeyNew.en}
              </span>
            </span>
            <span class="key two">
              <span class="l-bg">{COPY.mktKeyExisting.bg}</span><span class="l-en">
                {COPY.mktKeyExisting.en}
              </span>
            </span>
          </figcaption>
        </figure>
        <p class="ss tsrc">
          {@render srcLine(
            COPY.srcEurostat,
            deal.avg.sourceUrl,
            spanned(dealNewSeries),
            deal.avg.apiUrl
          )}
        </p>
        {@render numbersTable(
          countLabel(COPY.mktOpenQuarters, dealNewSeries.points.length),
          COPY.mktTblDealNumbers,
          [COPY.mktColAvgNew, COPY.mktColAvgExisting],
          rowsOf(dealNewSeries, [dealExistingSeries]),
          (v) => (v == null ? "—" : money(v))
        )}
      {/if}

      {@render ourSum(
        {
          bg:
            `Средната сделка е наша сметка: платеното общо, разделено на броя сделки, ` +
            `${fmt0(deal.totalValue)} € върху ${fmt0(deal.deals)} жилища. Това е средна сума за ` +
            `едно жилище, не цена на квадратен метър и не цената по средата на сделките; какво се ` +
            `е продавало, къщи или апартаменти, я движи. Евростат не отговаря за делението, нито ` +
            `за изводите от него.`,
          en:
            `The average deal is our arithmetic: the total paid divided by the number of deals, ` +
            `€${fmt0(deal.totalValue)} over ${fmt0(deal.deals)} dwellings. It is a mean amount ` +
            `paid for a dwelling, not a price per square metre and not the middle price of the ` +
            `quarter's deals; the mix of flats and houses sold moves it. Eurostat are not ` +
            `responsible for the division or for conclusions drawn from it.`,
        },
        deal.avg.derivedFrom
      )}

      <!-- The years-of-pay tile at the top is built from this section's
           figure and НСИ's wage, so the deal and its price in pay are read
           off one cell. -->
    {/if}
  </section>

  <!-- 3 ------------------------------------------------------------------ -->
  <section id="volume">
    <h2>
      <span class="l-bg">Колко се търгува</span>
      <span class="l-en">How much changes hands</span>
    </h2>
    <p>
      <span class="l-bg">
        Евростат брои жилищата (апартаменти и къщи), които домакинствата са купили през тримесечието
        на пазарна цена. Дарения, наследства, продажбите между роднини на занижена цена и
        построеното за себе си остават извън броя.
      </span>
      <span class="l-en">
        Eurostat count the dwellings households bought during the quarter, flats and houses, bought
        at a market price. Gifts, inheritances, discounted sales between relatives and anything
        built for oneself stay outside the count.
      </span>
    </p>

    {#if volume.deals.value}
      <div
        class="scroll"
        use:scrollCue
        role="region"
        tabindex="0"
        aria-label={t(COPY.mktTblVolume, $lang)}
      >
        <table class="fig-table">
          <thead>
            <tr>
              <th scope="col">{@render colHead(COPY.mktColKind, null)}</th>
              <th scope="col" class="num">{@render colHead(COPY.mktColCount, volume.period)}</th>
              <th scope="col" class="num">{@render colHead(COPY.mktColYoy, volume.period)}</th>
            </tr>
          </thead>
          <tbody>
            <tr class="mark">
              <th scope="row">{@render colHead(COPY.mktRowTotal, null)}</th>
              <td class="num mono">{fmt0(volume.deals.value)}</td>
              <td class="num mono">{pct(volume.changePct.value)}</td>
            </tr>
            <tr>
              <th scope="row">{@render colHead(COPY.mktRowNew, null)}</th>
              <td class="num mono">{fmt0(volume.newBuild)}</td>
              <td class="num mono">{pct(volume.changeNewPct)}</td>
            </tr>
            <tr>
              <th scope="row">{@render colHead(COPY.mktRowExisting, null)}</th>
              <td class="num mono">{fmt0(volume.existing)}</td>
              <td class="num mono">{pct(volume.changeExistingPct)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="ss tsrc">
        {@render srcLine(
          COPY.srcEurostat,
          volume.deals.sourceUrl,
          when(volume.period),
          volume.deals.apiUrl
        )}
      </p>

      <!-- The volume series, which IS this section's finding. One quarter and a
           percentage state it; the whole series shows the shape it sits in, and
           the shape is what the year-on-year figure is a single reading of.

           Columns start at zero and there is no axis minimum to set: a count
           chart cropped to its own range makes any series look like a cliff,
           and on this subject that is the one distortion the page cannot
           afford. `marketVolumeSeries` offers no `min` for the same reason. -->
      {#if volumeSeries.points.length > 4}
        <!-- Why the shape is a sawtooth, ABOVE the plot it is about. The
             explanation existed and it was underneath, inside the note on how
             the percentage is worked out — so the loudest picture on the page
             was met with nothing, read as a market lurching about twice a year,
             and corrected two paragraphs later for a reader who got that far.
             What the sentence may not do is name a quarter or claim which one
             is weakest: the tint is drawn from the newest reading's own place
             in the year, and it moves with the data.

             **What the tint MEANS is the figcaption's**, and what it is
             compared against is the derivation note under the chart. A sentence
             here saying either is the same key in a third place. -->
        <p>
          <span class="l-bg">
            Стълбчетата се редуват високо-ниско всяка година, защото зимата и лятото не се търгуват
            еднакво.
          </span>
          <span class="l-en">
            The columns alternate high and low every year because winter and summer are not traded
            alike.
          </span>
        </p>
        {@const volumeAxis = niceTicks(volumeSeries.min, volumeSeries.max)}
        <figure class="chart">
          <div
            class="plot"
            use:readout={reads(volumeSeries, readAt(volumeSeries, [], fmt0), "column")}
          >
            {@render yAxis(
              volumeAxis.values.map((v) => ({
                at: tickAt(v, volumeAxis),
                label: v === 0 ? "0" : fmt0(v),
              }))
            )}
            <svg
              class="pane"
              viewBox="0 0 {CH_W} {CH_H}"
              role="img"
              aria-label={t(COPY.mktChartVolume, $lang, {
                from: periodLong(volumeSeries.from, $lang),
                to: periodLong(volumeSeries.to, $lang),
                peak: fmt0(volumeSeries.peak?.value),
                peakAt: periodLong(volumeSeries.peak?.period, $lang),
                last: fmt0(volumeSeries.latest?.value),
              })}
            >
              {@render gridlines(volumeAxis)}
              {@render yearRules(xTicks(volumeSeries))}
              {@render columns(volumeSeries, (v) => `${fmt0(v)}`, volumeAxis, isSameQuarter)}
              <line
                class="plot-axis"
                x1="0"
                y1={yOf(0, volumeAxis)}
                x2={CH_W}
                y2={yOf(0, volumeAxis)}
              />
            </svg>
            {@render xYears(xTicks(volumeSeries))}
          </div>
          <figcaption>
            <span class="key season">
              <span class="l-bg">{COPY.mktKeySeason.bg}</span><span class="l-en">
                {COPY.mktKeySeason.en}
              </span>
            </span>
          </figcaption>
        </figure>
        <p class="ss tsrc">
          {@render srcLine(
            COPY.srcEurostat,
            volume.deals.sourceUrl,
            spanned(volumeSeries),
            volume.deals.apiUrl
          )}
        </p>
        {@render numbersTable(
          countLabel(COPY.mktOpenQuarters, volumeSeries.points.length),
          COPY.mktTblVolumeNumbers,
          [COPY.mktColSold],
          rowsOf(volumeSeries),
          fmt0
        )}
      {/if}

      {#if volume.changePct.value != null}
        {@render ourSum(
          {
            bg:
              "Промяната спрямо година по-рано е наша сметка: броят за това тримесечие срещу броя " +
              "за същото тримесечие година по-рано. Сравняват се едни и същи тримесечия, а не " +
              "съседни: спадът от лято към зима мери календара, а не пазара.",
            en:
              "The year-on-year change is our arithmetic: this quarter's count against the same " +
              "quarter a year earlier. Like quarters are compared rather than neighbouring ones: " +
              "a summer-to-winter fall measures the calendar rather than the market.",
          },
          volume.changePct.derivedFrom
        )}
      {/if}
    {/if}

    <!-- Both qualifications in one paragraph. They are two readings a figure
         here invites and neither is the other's subject, but four lines of
         quiet type in two blocks read as two things to skip rather than one to
         read — and the register comparison is the one that decides whether a
         reader trusts the rest of the page. -->
    <p class="cap">
      <span class="l-bg">
        Първата точка на редицата е начало на запис, а не дъно на пазара: преди нея е имало сделки,
        просто не в тази таблица. И това не е броят на всички сделки с имоти: имотният регистър
        вписва и земя, гаражи, магазини и офиси и затова брои чувствително повече за същото
        тримесечие. Двете мерят различни неща и нито едното не е сгрешено.
      </span>
      <span class="l-en">
        The series' first point is the start of a record rather than a floor in the market: there
        were sales before it, just not in this table. Nor is this a count of all property sales: the
        land register also records land, garages, shops and offices, and so counts considerably more
        for the same quarter. The two measure different things and neither is wrong.
      </span>
    </p>
  </section>

  <!-- 4 ------------------------------------------------------------------ -->
  <!-- Every city in one table, and the index of the city pages a crawler
       follows (docs/seo.md). A row is the figures that city's own page leads
       with, read by `view/city.js#cityTable` through the same functions, so the
       two cannot disagree. Each column is one publisher's; the one sentence
       above it is the figure somebody searching «цена на квадратен метър»
       came for. -->
  {#if m2.rows.length > 1}
    {@const dearest = m2.rows[0]}
    {@const cheapest = m2.rows[m2.rows.length - 1]}
    <section id="m2">
      <h2>
        <span class="l-bg">Цена на квадратен метър по градове</span>
        <span class="l-en">Price per square metre, city by city</span>
      </h2>
      <p class="lead">
        <span class="l-bg">
          Най-висока е обявената цена {bgIn(dearest.bgName)}
          {dearest.bgName}: {euro(dearest.eurPerM2, "bg")} на кв. м, а най-ниска {bgIn(
            cheapest.bgName
          )}
          {cheapest.bgName}: {euro(cheapest.eurPerM2, "bg")}.
        </span>
        <span class="l-en">
          The asking price is highest in {dearest.enName}, at {euro(dearest.eurPerM2, "en")} per m², and
          lowest in {cheapest.enName}, at {euro(cheapest.eurPerM2, "en")}.
        </span>
      </p>

      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <!-- A scroll container IS interactive to a keyboard and the rule cannot
           see that: without the attribute the arrow keys reach nothing, which
           is what WAI asks for on a scrollable region. The role and the name
           are the other half. -->
      <div
        class="scroll m2"
        use:scrollCue
        role="region"
        tabindex="0"
        aria-label={t(COPY.mktM2Tbl, $lang)}
      >
        <table class="fig-table m2">
          <caption>
            <span class="l-bg">{t(COPY.mktM2Caption, "bg", { d: dateShort(m2.asOf, "bg") })}</span>
            <span class="l-en">{t(COPY.mktM2Caption, "en", { d: dateShort(m2.asOf, "en") })}</span>
          </caption>
          <!-- Each figure column names its own period, because four release
               calendars meet in one row: имот.bg's pages, НСИ's wage quarter
               and НСИ's two city workbooks, either of which can be republished
               first. A cell whose period is not its column's carries its own. -->
          <thead>
            <tr>
              {@render sortHead(m2Sort, setM2Sort, "name", COPY.mktColCity, null, "asc")}
              {@render sortHead(m2Sort, setM2Sort, "price", COPY.mktM2ColPrice)}
              {@render sortHead(
                m2Sort,
                setM2Sort,
                "change",
                COPY.mktM2ColChange,
                m2.changeYear ? yearCol(m2.changeYear) : null
              )}
              {@render sortHead(m2Sort, setM2Sort, "years", COPY.mktM2ColYears, m2.payPeriod)}
              {@render sortHead(m2Sort, setM2Sort, "nsiPrice", COPY.mktColPrice, m2.nsiPricePeriod)}
              {@render sortHead(m2Sort, setM2Sort, "nsiDeals", COPY.mktColDeals, m2.nsiDealsPeriod)}
              <th scope="col">{@render colHead(COPY.mktM2ColPage, null)}</th>
            </tr>
          </thead>
          <tbody>
            {#each m2Rows as row (row.code)}
              <tr id="m2-{row.code}">
                <!-- Each city's own page: this table is the index of them,
                     for a reader and for a crawler (scripts/city-pages.mjs). -->
                <th scope="row">
                  <a href={langHref(row.href, $lang)}>
                    <span class="l-bg">{row.bgName}</span>
                    <span class="l-en">{row.enName}</span>
                  </a>
                </th>
                <td class="num mono">
                  <span class="l-bg">{euro(row.eurPerM2, "bg")}</span>
                  <span class="l-en">{euro(row.eurPerM2, "en")}</span>
                </td>
                <td class="num mono">
                  {pct(row.lastChange?.pct ?? null)}
                  {#if row.lastChange && row.lastChange.year !== m2.changeYear}
                    {@render cellPeriod(yearCol(row.lastChange.year))}
                  {/if}
                </td>
                <td class="num mono">
                  {fmt(row.years)}
                  {#if row.payPeriod && row.payPeriod !== m2.payPeriod}
                    {@render cellPeriod(row.payPeriod)}
                  {/if}
                </td>
                <td class="num mono">
                  {pct(row.nsiPricePct)}
                  {#if row.nsiPricePeriod && row.nsiPricePeriod !== m2.nsiPricePeriod}
                    {@render cellPeriod(row.nsiPricePeriod)}
                  {/if}
                </td>
                <td class="num mono">
                  {pct(row.nsiDealsPct)}
                  {#if row.nsiDealsPeriod && row.nsiDealsPeriod !== m2.nsiDealsPeriod}
                    {@render cellPeriod(row.nsiDealsPeriod)}
                  {/if}
                </td>
                <td class="ss">
                  <a href={httpUrl(row.sourceUrl)} target="_blank" rel="noopener">
                    <span class="l-bg">имот.bg · {dateShort(row.pageDate, "bg")}</span>
                    <span class="l-en">imot.bg · {dateShort(row.pageDate, "en")}</span>
                  </a>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <!-- The citation, and it names every publisher a column comes from: one
           publisher under a row built from three is the caption error that
           needs no wrong number to mislead. -->
      <p class="cap">
        <span class="l-bg">
          Цените са от страницата на всеки град в имот.bg. Заплатите са средните по области на
          <a href={httpUrl(m2.wageUrlBg)} target="_blank" rel="noopener">{COPY.srcNsi.bg}</a>
          за {periodLong(m2.payPeriod, "bg")}{m2.payPreliminary ? COPY.srcPrelim.bg : ""}. Сделките
          са на {COPY.srcNsi.bg}:
          <a href={httpUrl(m2.nsiPriceUrl)} target="_blank" rel="noopener">цените</a> и
          <a href={httpUrl(m2.nsiDealsUrl)} target="_blank" rel="noopener">броят им</a>, само за
          шестте града с над 120 000 жители.
        </span>
        <span class="l-en">
          The prices come from each city's own page on imot.bg. The wages are the averages by oblast
          from
          <a href={httpUrl(m2.wageUrl)} target="_blank" rel="noopener">{COPY.srcNsi.en}</a>
          for {periodLong(m2.payPeriod, "en")}{m2.payPreliminary ? COPY.srcPrelim.en : ""}. The
          sales are {COPY.srcNsi.en}'s:
          <a href={httpUrl(m2.nsiPriceUrl)} target="_blank" rel="noopener">their prices</a> and
          <a href={httpUrl(m2.nsiDealsUrl)} target="_blank" rel="noopener">their number</a>, for the
          six cities over 120,000 people only.
        </span>
      </p>

      <!-- НСИ's history of the two changes, quarter by quarter, which the table
           prints the newest of. Two disclosures rather than one, because the
           sales record starts years after the price record and a shared table
           would invite a comparison across two windows. -->
      {#if cities.cities[0]?.priceSeries.points.length > 2}
        {@render numbersTable(
          countLabel(COPY.mktOpenCityPrices, cities.cities[0].priceSeries.points.length),
          COPY.mktTblCityNumbers,
          cities.cities.map((c) => ({ bg: c.nameBg, en: c.nameEn })),
          rowsOf(
            cities.cities[0].priceSeries,
            cities.cities.slice(1).map((c) => c.priceSeries)
          ),
          (v) => pct(v)
        )}
      {/if}
      {#if cities.cities[0]?.dealsSeries.points.length > 2}
        {@render numbersTable(
          countLabel(COPY.mktOpenCityDeals, cities.cities[0].dealsSeries.points.length),
          COPY.mktTblCityDealNumbers,
          cities.cities.map((c) => ({ bg: c.nameBg, en: c.nameEn })),
          rowsOf(
            cities.cities[0].dealsSeries,
            cities.cities.slice(1).map((c) => c.dealsSeries)
          ),
          (v) => pct(v)
        )}
      {/if}

      {@render howMade({
        bg:
          `Цена на кв. м: имот.bg публикува средна обявена цена за всеки квартал, а ние ` +
          `показваме средния квартал. Половината квартали са по-скъпи, половината по-евтини, ` +
          `и всеки тежи еднакво, колкото и обяви да има. Промяната за година е наша сметка от ` +
          `същото число година по-рано, и я показваме само където имот.bg имат поне пет години ` +
          `подред сравними данни за града. Години заплата: жилище от ${fmt0(m2.m2)} кв. м по ` +
          `цената на средния квартал за годината, делено на средната заплата в областта след осигуровки и ` +
          `данък, цялата, до последното евро. Числото не е бюджет, а мярка за сравнение между ` +
          `градовете. ` +
          `Обявената цена и платената цена са различни неща: цена на кв. м по сделки за отделен град не публикува никой, а колоните на НСИ са промени в сделките, всяка клетка публикувана от НСИ без промяна.`,
        en:
          `Price per m²: imot.bg publish an average asking price for each district, and we ` +
          `show the middle district. Half the districts are dearer and half cheaper, and each ` +
          `counts once however many listings it has. The change over a year is our arithmetic ` +
          `on the same figure a year earlier, shown only where imot.bg have at least five ` +
          `years in a row of comparable data for the city. Years of pay: a ${fmt0(m2.m2)} m² ` +
          `home at the middle district's price for the year, divided by the average wage in the oblast after ` +
          `contributions and tax, all of it, down to the last euro. The figure is not a ` +
          `budget, it is a yardstick for comparing cities. ` +
          `An asking price and a paid price are different things: nobody publishes a transaction price per m² for an individual Bulgarian city, and NSI's columns are changes in sales, every cell one NSI published, unaltered.`,
      })}
    </section>
  {/if}

  <!-- 5 ------------------------------------------------------------------ -->
  <section id="afford">
    <h2>
      <span class="l-bg">Колко години заплата струва едно жилище</span>
      <span class="l-en">How many years of pay a home costs</span>
    </h2>

    {#if afford.rows.length > 4 && afford.capital}
      <!-- The answer first. Every city's figure is a column of the table in
           §m2; this is what the column says read down, and how it moved.

           **Every claim here is computed or conditional.** A sentence saying
           the capital is not at the top, or that the gap narrowed, is a claim
           the next имот.bg read can falsify, and nothing recomputes prose. -->
      <p class="lead">
        <span class="l-bg">
          {#if afford.rows[0].code !== afford.capital.code}Най-дълго се работи не в София, а {bgIn(
              afford.rows[0].bgName
            )}
            {afford.rows[0].bgName}: {fmt(afford.rows[0].latest.value)} години заплата срещу {fmt(
              afford.capital.latest.value
            )} в столицата.
          {:else}Най-дълго се работи в София: {fmt(afford.capital.latest.value)} години заплата.{/if}
          {#if afford.aboveCapital.length === 2}Още в един град се работи по-дълго, отколкото в
            София.
          {:else if afford.aboveCapital.length > 2}Още в {fmt0(afford.aboveCapital.length - 1)} града
            се работи по-дълго, отколкото в София.{/if}
        </span>
        <span class="l-en">
          {#if afford.rows[0].code !== afford.capital.code}The longest is not Sofia but {afford
              .rows[0].enName}: {fmt(afford.rows[0].latest.value)} years of pay against {fmt(
              afford.capital.latest.value
            )} in the capital.
          {:else}The longest is Sofia: {fmt(afford.capital.latest.value)} years of pay.{/if}
          {#if afford.aboveCapital.length === 2}One more city takes longer than Sofia does.
          {:else if afford.aboveCapital.length > 2}Another
            {fmt0(afford.aboveCapital.length - 1)} cities take longer than Sofia does.{/if}
        </span>
      </p>

      <p>
        <span class="l-bg">
          От {afford.baseYear} г. насам в {fmt0(afford.worse)} от {fmt0(afford.rows.length)} града жилището
          поскъпва по-бързо от заплатата. Най-много: {@render affordMovers("bg")}. В София промяната
          е {pct(afford.capital.changePct)}, а в половината градове тя е над {pct(
            afford.medianChangePct
          )}.
        </span>
        <span class="l-en">
          Since {afford.baseYear} a home has grown dearer against pay in {fmt0(afford.worse)} of {fmt0(
            afford.rows.length
          )} cities. Most of all: {@render affordMovers("en")}. In Sofia the change is {pct(
            afford.capital.changePct
          )}, and in half of them it is above {pct(afford.medianChangePct)}.
        </span>
      </p>

      <!-- The citation, and it names both halves of the division. One publisher
           under a figure built from two is the caption error that needs no
           wrong number to mislead, and it is the half a reader is least likely
           to check that goes unnamed. «Наша сметка» is here rather than in a
           disclosure, because the division is the figure. -->
      <p class="cap">
        <span class="l-bg">
          Наша сметка от две публикувани числа. Цените са средните обявени цени на кв. м по квартали
          от
          <a href={httpUrl(afford.priceUrl)} target="_blank" rel="noopener">имот.bg</a>, а заплатите
          са средната брутна заплата по области, както
          <a href={httpUrl(afford.wageUrlBg)} target="_blank" rel="noopener">
            {COPY.srcNsi.bg} я публикува
          </a>
          за {periodLong(afford.refPeriod, "bg")} и за същото тримесечие на всяка предходна година. Никое
          от двете публикувани числа не е променяно.
        </span>
        <span class="l-en">
          Our arithmetic over two published figures. The prices are the average asking prices per m²
          by district from
          <a href={httpUrl(afford.priceUrl)} target="_blank" rel="noopener">imot.bg</a>, and the
          wages are the average gross wage by oblast
          <a href={httpUrl(afford.wageUrl)} target="_blank" rel="noopener">
            as {COPY.srcNsi.en} publish it
          </a>
          for {periodLong(afford.refPeriod, "en")} and for the same quarter of every earlier year. Neither
          of the two published figures is altered.
        </span>
      </p>

      {@render numbersTable(
        countLabel(COPY.mktAffordOpenYears, afford.years.length),
        COPY.mktAffordTblYears,
        afford.years.map((year) => yearCol(year)),
        affordRows(afford.years, afford.rows),
        (v) => fmt(v),
        false,
        null,
        COPY.mktAffordCol
      )}

      <!-- What «години заплата» means, and the three things that qualify it:
           the quarter every year is read at, the asking price, the oblast
           wage. One disclosure, because a reader who opens it wants all of
           them and a reader who does not has the figure and its source. -->
      {@render howMade({
        bg:
          `„${fmt(afford.rows[0].latest.value)} години“ значи: толкова години цялата заплата, до ` +
          `последното евро, отива за жилището. Смятаме колко струва жилище от ${fmt0(afford.m2)} ` +
          `кв. м по средната обявена цена в града и делим на средната заплата за областта, след ` +
          `осигуровки и данък. Никой не дава цялата си заплата за жилище, така че числото е ` +
          `мярка за сравнение между градовете. НСИ публикува средна заплата по области, не по ` +
          `градове. За всяка година вземаме едно и също тримесечие: ` +
          `${periodLong(afford.refPeriod, "bg")} и същото тримесечие назад, защото заплатите ` +
          `растат в течение на годината. Цените са обявените, а не платените. Между двете години ` +
          `числата не се движат по права линия: всяка година е в таблицата отгоре.`,
        en:
          `“${fmt(afford.rows[0].latest.value)} years” means: that many years of the whole wage, ` +
          `down to the last euro, going to the home. We take what a ${fmt0(afford.m2)} m² home ` +
          `costs at the city's average asking price and divide by the average wage for the ` +
          `oblast, after contributions and tax. Nobody spends a whole wage on a home, so the ` +
          `figure is a yardstick for comparing cities. NSI publish an average wage by oblast ` +
          `rather than by city. The same quarter is taken for every year: ` +
          `${periodLong(afford.refPeriod, "en")} and that quarter in each earlier year, because ` +
          `wages rise through the year. The prices are asking prices, not the prices paid. ` +
          `Between the two years the figures do not move in a straight line: every year is in ` +
          `the table above.`,
      })}

      {#if afford.omitted.length}
        <!-- The области with no row. A table of 25 under a heading saying «по
             градове» reads as the country; a reader who lives in one of the
             missing ones and cannot find out that they are missing has been
             told something false by omission (P11). -->
        <p class="cap">
          <span class="l-bg">
            {t(COPY.mktAffordNoRow, "bg", {
              places: affordNames(afford.omitted, "bg"),
              year: afford.baseYear,
            })}
          </span>
          <span class="l-en">
            {t(COPY.mktAffordNoRow, "en", {
              places: affordNames(afford.omitted, "en"),
              year: afford.baseYear,
            })}
          </span>
        </p>
      {/if}
    {/if}

    <!-- The same question across the EU, in the one form Eurostat publish it
         for every member: price over income per head, each country against
         its own average. **What the rank is NOT is said in the sentence that
         gives it**, because 26th of 27 read as "second cheapest" is the
         misreading every reader brings, and a disclosure is too late for it. -->
    {#if pti.bg && pti.lines.length === 2}
      {@const bgLine = pti.lines.find((l) => l.geo === "BG")}
      {@const euLine = pti.lines.find((l) => l.geo !== "BG")}
      {@const axis = niceTicks(0, pti.scale.max)}
      {@const grid = {
        n: bgLine.points.length,
        offset: Math.max(
          0,
          bgLine.points.findIndex((p) => p.period === euLine.from)
        ),
      }}
      {@const off = ptiTable.rows.map((r) => r.value - 100)}
      {@const bars = { min: Math.min(0, ...off), max: Math.max(0, ...off) }}
      {@const lineKey = statusLettersUsed([bgLine.flags])}
      <h3 id="pti">
        <span class="l-bg">Цените спрямо дохода, в ЕС</span>
        <span class="l-en">Prices against income, across the EU</span>
      </h3>
      <p>
        <span class="l-bg">
          За {pti.year} г. цените на жилищата в България спрямо дохода на човек са {ratio(
            pti.bg.value
          )}, при 100 за средното им съотношение от {bgLine.from} г. насам{#if pti.eu}; средно за ЕС
            е {ratio(pti.eu.value)}{/if}. Подредени от най-високото, България е на {ordinalDay(
            pti.bg.rank,
            "bg"
          )} място от {pti.of} държави в ЕС. Всяка държава е мерена спрямо собственото си средно, така
          че мястото казва колко далеч е от него, а не къде жилищата са по-евтини.
        </span>
        <span class="l-en">
          In {pti.year} house prices in Bulgaria against income per head stand at {ratio(
            pti.bg.value
          )}, where 100 is their average ratio since {bgLine.from}{#if pti.eu}; the EU average is
            {ratio(pti.eu.value)}{/if}. Ranked from the highest, Bulgaria comes {ordinalDay(
            pti.bg.rank,
            "en"
          )} of {pti.of} EU members. Each country is measured against its own average, so the place says
          how far it is from that, not which country's homes are cheaper.
        </span>
      </p>

      <div
        class="scroll tall"
        use:scrollCue
        role="region"
        tabindex="0"
        aria-label={t(COPY.mktTblPti, $lang)}
      >
        <table class="fig-table eu">
          <thead>
            <tr>
              <th scope="col" class="num">{@render colHead(COPY.mktColRank, null)}</th>
              <th scope="col">{@render colHead(COPY.mktColCountry, null)}</th>
              <th scope="col" class="num">{@render colHead(COPY.mktColPti, yearCol(pti.year))}</th>
              <th scope="col">{@render colHead(COPY.mktColFlag, null)}</th>
            </tr>
          </thead>
          <tbody>
            {#each ptiTable.rows as row (row.geo)}
              <tr
                class:mark={row.geo === "BG" || row.geo === eu.neighbour}
                class:avg={row.rank === null}
              >
                <td class="num mono">{row.rank ?? "—"}</td>
                <th scope="row">
                  <span class="l-bg">{geo(row.geo).bg}</span>
                  <span class="l-en">{geo(row.geo).en}</span>
                </th>
                <!-- The bar starts at 100, each country's own average, because
                     distance from it is what the rank orders. -->
                <td class="num mono">
                  {@render signedBar(row.value - 100, bars)}{ratio(row.value)}
                </td>
                <td class="mono flag">{row.flag ?? ""}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="ss tsrc">
        {@render srcLine(COPY.srcEurostat, pti.sourceUrl, when(pti.year), pti.apiUrl)}
      </p>
      {#if ptiFlagKey.length}
        <p class="cap">
          <span class="l-bg">
            {COPY.mktFlagsLead.bg}
            {ptiFlagKey.map((l) => FLAG_COPY[l].bg).join(" · ")}
          </span>
          <span class="l-en">
            {COPY.mktFlagsLead.en}
            {ptiFlagKey.map((l) => FLAG_COPY[l].en).join(" · ")}
          </span>
        </p>
      {/if}

      <figure class="chart">
        <div
          class="plot labelled"
          use:readout={reads(
            bgLine,
            readAt(bgLine, [euLine], ratio, [geo(bgLine.geo), geo(euLine.geo)])
          )}
        >
          {@render yAxis(axis.values.map((v) => ({ at: tickAt(v, axis), label: fmt0(v) })))}
          <svg
            class="pane"
            viewBox="0 0 {CH_W} {CH_H}"
            role="img"
            aria-label={t(COPY.mktChartPti, $lang, {
              from: at(bgLine.from),
              to: at(bgLine.to),
              euFrom: at(euLine.from),
              peak: ratio(bgLine.peak?.value),
              peakAt: at(bgLine.peak?.period),
              bg: ratio(bgLine.latest?.value),
              eu: ratio(euLine.latest?.value),
            })}
          >
            {@render gridlines(axis, 100)}
            {@render yearRules(xTicks(bgLine))}
            <line class="plot-base" x1="0" y1={yOf(100, axis)} x2={CH_W} y2={yOf(100, axis)} />
            <!-- The EU's record starts later than Bulgaria's, so it is drawn on
                 Bulgaria's grid from its own first year rather than stretched
                 across the whole box. -->
            <path class="plot-line second third" d={path({ ...euLine, ...axis }, CH_H, grid)} />
            <path class="plot-line" d={path({ ...bgLine, ...axis })} />
            {@render lastPoint({ ...bgLine, ...axis }, axis)}
            {@render dots({ ...bgLine, ...axis }, ratio)}
            <line class="plot-axis" x1="0" y1={yOf(0, axis)} x2={CH_W} y2={yOf(0, axis)} />
          </svg>
          {@render sLabels(
            [bgLine, euLine].map((l) => ({
              at: tickAt(l.latest.value, axis),
              label: ratio(l.latest.value),
            }))
          )}
          {@render xYears(xTicks(bgLine))}
        </div>
        <figcaption>
          <span class="key one">
            <span class="l-bg">{geo(bgLine.geo).bg}</span><span class="l-en">
              {geo(bgLine.geo).en}
            </span>
          </span>
          <span class="key three">
            <span class="l-bg">{geo(euLine.geo).bg}</span><span class="l-en">
              {geo(euLine.geo).en}
            </span>
          </span>
          <span>
            <span class="l-bg">{COPY.mktPtiRef.bg}</span><span class="l-en">
              {COPY.mktPtiRef.en}
            </span>
          </span>
        </figcaption>
      </figure>
      <p class="ss tsrc">
        {@render srcLine(COPY.srcEurostat, pti.sourceUrl, spanned(bgLine), pti.apiUrl)}
      </p>
      {@render numbersTable(
        countLabel(COPY.mktOpenYears, bgLine.points.length),
        COPY.mktTblPtiNumbers,
        [geo(bgLine.geo), geo(euLine.geo)],
        rowsOf(bgLine, [euLine]),
        (v) => fmt(v, 2),
        true,
        lineKey.length
          ? {
              bg: `${COPY.mktPtiFlagsLead.bg} ${lineKey.map((l) => FLAG_COPY[l].bg).join(" · ")}`,
              en: `${COPY.mktPtiFlagsLead.en} ${lineKey.map((l) => FLAG_COPY[l].en).join(" · ")}`,
            }
          : null
      )}
      {@render howMade({
        bg:
          `Евростат дели индекса на цените на жилищата на коригирания брутен разполагаем доход ` +
          `на домакинствата на човек от населението и сравнява частното със средното му за ` +
          `всички публикувани години на същата държава; 100 значи, че днес е колкото средното. ` +
          `Доходът на човек е общият доход, разделен на броя на хората, така че по-малко хора ` +
          `при същия общ доход дават по-висок доход на човек. С всяка нова година средното се ` +
          `смята наново и по-старите числа леко се местят. Класирани са само държавите членки; ` +
          `средните за ЕС и за еврозоната стоят там, където пада тяхното число, без място. Две ` +
          `държави с еднакво закръглено число делят едно място.` +
          (pti.missing.length
            ? ` Без число от Евростат: ${pti.missing.map((g) => geo(g).bg).join(", ")}.`
            : ""),
        en:
          `Eurostat divide the house price index by households' adjusted gross disposable ` +
          `income per head of population, and set the result against its own average over every ` +
          `year published for that country; 100 means today equals that average. Income per head ` +
          `is the total divided by the number of people, so fewer people on the same total income ` +
          `give a higher income per head. Each new year moves the average, and the earlier ` +
          `figures shift slightly with it. Only member states are ranked; the EU and euro-area ` +
          `averages sit where their own figure falls, with no place. Two countries with the same ` +
          `rounded figure share a place.` +
          (pti.missing.length
            ? ` No figure from Eurostat for: ${pti.missing.map((g) => geo(g).en).join(", ")}.`
            : ""),
      })}
    {/if}
  </section>

  <!-- 5½ ----------------------------------------------------------------- -->
  <!-- What is being started under the prices above: the permits a year, and
       what building costs against what a new home sells for. Two Eurostat
       cubes on their own clocks, each dated under its own figure. -->
  <section id="supply">
    <h2>
      <span class="l-bg">Ново строителство</span>
      <span class="l-en">New building</span>
    </h2>

    {#if supply.permits.annual.points.length > 4}
      {@const annual = supply.permits.annual}
      {@const quarter = supply.permits.changePct}
      {@const permitsAxis = niceTicks(0, annual.max)}
      {@const permitsK = (v) => t(COPY.mktPermitsK, $lang, { n: fmt(v) })}
      <p>
        <span class="l-bg">
          През {annual.to} г. са разрешени за строеж {fmt(annual.latest.value)} хил. нови жилища. Най-много
          са през {annual.peak.period} г., {fmt(annual.peak.value)} хил., а най-малко през {annual
            .trough.period} г., {fmt(annual.trough.value)} хил. {#if quarter.value != null}
            За {periodLong(quarter.refPeriod, "bg")} разрешените жилища са {pct(quarter.value)} спрямо
            същото тримесечие година по-рано.{/if}
        </span>
        <span class="l-en">
          In {annual.to} building permits were given for {fmt(annual.latest.value)} thousand new dwellings.
          The most were in {annual.peak.period}, {fmt(annual.peak.value)} thousand, and the fewest in
          {annual.trough.period}, {fmt(annual.trough.value)} thousand. {#if quarter.value != null}
            For {periodLong(quarter.refPeriod, "en")} the dwellings permitted are {pct(
              quarter.value
            )}
            on the same quarter a year earlier.{/if}
        </span>
      </p>
      <figure class="chart">
        <div class="plot" use:readout={reads(annual, readAt(annual, [], permitsK), "column")}>
          {@render yAxis(
            permitsAxis.values.map((v) => ({ at: tickAt(v, permitsAxis), label: fmt0(v) }))
          )}
          <svg
            class="pane"
            viewBox="0 0 {CH_W} {CH_H}"
            role="img"
            aria-label={t(COPY.mktChartPermits, $lang, {
              from: at(annual.from),
              to: at(annual.to),
              peak: fmt(annual.peak?.value),
              peakAt: at(annual.peak?.period),
              low: fmt(annual.trough?.value),
              lowAt: at(annual.trough?.period),
              last: fmt(annual.latest?.value),
            })}
          >
            {@render gridlines(permitsAxis)}
            {@render yearRules(xTicks(annual))}
            {@render columns(annual, permitsK, permitsAxis)}
            <line
              class="plot-axis"
              x1="0"
              y1={yOf(0, permitsAxis)}
              x2={CH_W}
              y2={yOf(0, permitsAxis)}
            />
          </svg>
          {@render xYears(xTicks(annual))}
        </div>
        <figcaption>
          <span class="l-bg">{COPY.mktPermitsUnit.bg}</span>
          <span class="l-en">{COPY.mktPermitsUnit.en}</span>
        </figcaption>
      </figure>
      <!-- The count and the quarter are two cubes, so two links: the annual
           table does not carry the rate the sentence quotes. -->
      <p class="ss tsrc">
        {@render srcLine(COPY.srcEurostat, annual.sourceUrl, spanned(annual), annual.apiUrl)}
        {#if quarter.value != null}
          <span class="sep">·</span>
          {@render srcLine(
            COPY.srcEurostat,
            quarter.sourceUrl,
            when(quarter.refPeriod),
            quarter.apiUrl
          )}
        {/if}
      </p>
      {@render numbersTable(
        countLabel(COPY.mktOpenYears, annual.points.length),
        COPY.mktTblPermitsNumbers,
        [COPY.mktColPermits],
        rowsOf(annual),
        (v) => fmt(v)
      )}
      {@render howMade({
        bg:
          `Евростат брои жилищата в жилищните сгради, получили разрешение за строеж, без ` +
          `общежитията и другите сгради за колективно живеене. Разрешението е план: жилището ` +
          `може да бъде построено години по-късно или никога. Промяната за тримесечието е на ` +
          `Евростат, спрямо същото тримесечие година по-рано, защото през годината се разрешава ` +
          `неравномерно.`,
        en:
          `Eurostat count the dwellings in residential buildings given a building permit, leaving ` +
          `out halls of residence and other buildings for communities. A permit is a plan: the ` +
          `home may be built years later or never. The quarter's change is Eurostat's, against ` +
          `the same quarter a year earlier, because permits are not spread evenly through the ` +
          `year.`,
      })}
    {/if}

    {#if supply.costAgainstPrice.lines.every((l) => l.points.length > 4)}
      {@const cost = supply.costAgainstPrice}
      {@const costLine = cost.lines.find((l) => l.key === "cost")}
      {@const priceLine = cost.lines.find((l) => l.key === "newBuildPrice")}
      {@const costAxis = niceTicks(0, cost.scale.max)}
      {@const costKey = statusLettersUsed([costLine.flags])}
      <h3 id="cost">
        <span class="l-bg">Колко струва да се построи</span>
        <span class="l-en">What it costs to build</span>
      </h3>
      <p>
        <span class="l-bg">
          От средното за {cost.baseYear} г. до {periodLong(cost.to, "bg")} цената на строежа на жилищна
          сграда се е променила с {pct(cost.costSincePct)}, а цената на новите жилища с {pct(
            cost.newBuildPriceSincePct
          )}.
        </span>
        <span class="l-en">
          From the {cost.baseYear} average to {periodLong(cost.to, "en")} the cost of putting up a residential
          building changed by {pct(cost.costSincePct)}, and the price of new dwellings by {pct(
            cost.newBuildPriceSincePct
          )}.
        </span>
      </p>
      <figure class="chart">
        <div
          class="plot labelled"
          use:readout={reads(
            costLine,
            readAt(costLine, [priceLine], (v) => fmt(v), [COPY.mktKeyCost, COPY.mktKeyNew])
          )}
        >
          {@render yAxis(costAxis.values.map((v) => ({ at: tickAt(v, costAxis), label: fmt0(v) })))}
          <svg
            class="pane"
            viewBox="0 0 {CH_W} {CH_H}"
            role="img"
            aria-label={t(COPY.mktChartCost, $lang, {
              year: cost.baseYear,
              from: at(cost.from),
              to: at(cost.to),
              cost: fmt(costLine.latest?.value),
              price: fmt(priceLine.latest?.value),
            })}
          >
            {@render gridlines(costAxis, 100)}
            {@render yearRules(xTicks(costLine))}
            <line
              class="plot-base"
              x1="0"
              y1={yOf(100, costAxis)}
              x2={CH_W}
              y2={yOf(100, costAxis)}
            />
            <path class="plot-line second" d={path({ ...priceLine, ...costAxis })} />
            <path class="plot-line" d={path({ ...costLine, ...costAxis })} />
            {@render lastPoint({ ...priceLine, ...costAxis }, costAxis, CH_H, true)}
            {@render lastPoint({ ...costLine, ...costAxis }, costAxis)}
            {@render dots({ ...costLine, ...costAxis }, (v) => fmt(v))}
            <line class="plot-axis" x1="0" y1={yOf(0, costAxis)} x2={CH_W} y2={yOf(0, costAxis)} />
          </svg>
          {@render sLabels(
            [costLine, priceLine].map((l) => ({
              at: tickAt(l.latest.value, costAxis),
              label: fmt(l.latest.value),
            }))
          )}
          {@render xYears(xTicks(costLine))}
        </div>
        <figcaption>
          <span class="key one">
            <span class="l-bg">{COPY.mktKeyCost.bg}</span><span class="l-en">
              {COPY.mktKeyCost.en}
            </span>
          </span>
          <span class="key two">
            <span class="l-bg">{COPY.mktKeyNew.bg}</span><span class="l-en">
              {COPY.mktKeyNew.en}
            </span>
          </span>
          <span>
            <span class="l-bg">{t(COPY.mktEuRef, "bg", { year: cost.baseYear })}</span><span
              class="l-en"
            >
              {t(COPY.mktEuRef, "en", { year: cost.baseYear })}
            </span>
          </span>
        </figcaption>
      </figure>
      <p class="ss tsrc">
        {@render srcLine(COPY.srcEurostat, costLine.sourceUrl, spanned(costLine), costLine.apiUrl)}
        <span class="sep">·</span>
        {@render srcLine(
          COPY.srcEurostat,
          priceLine.sourceUrl,
          spanned(priceLine),
          priceLine.apiUrl
        )}
      </p>
      {@render numbersTable(
        countLabel(COPY.mktOpenQuarters, costLine.points.length),
        COPY.mktTblCostNumbers,
        [COPY.mktKeyCost, COPY.mktKeyNew],
        rowsOf(costLine, [priceLine]),
        (v) => fmt(v),
        true,
        costKey.length
          ? {
              bg: `${COPY.mktCostFlagsLead.bg} ${costKey.map((l) => FLAG_COPY[l].bg).join(" · ")}`,
              en: `${COPY.mktCostFlagsLead.en} ${costKey.map((l) => FLAG_COPY[l].en).join(" · ")}`,
            }
          : null
      )}
      {@render ourSum(
        {
          bg:
            `Линията за новите жилища е наша сметка: индексът на Евростат за цените на новите ` +
            `жилища, разделен на собственото си средно за ${cost.baseYear} г., за да е 100 в ` +
            `същата година като строежа. Двете промени са всеки индекс срещу това 100. Евростат ` +
            `не отговаря за сметката, нито за изводите от нея.`,
          en:
            `The new-dwelling line is our arithmetic: Eurostat's index of new-dwelling prices ` +
            `divided by its own ${cost.baseYear} average, so that it reads 100 in the same year ` +
            `as building cost. The two changes are each index against that 100. Eurostat are not ` +
            `responsible for the arithmetic or for conclusions drawn from it.`,
        },
        priceLine.derivedFrom
      )}
      {@render howMade({
        bg:
          `Цената на строежа е индексът на Евростат за материалите и труда при строеж на нова ` +
          `жилищна сграда, както България го отчита. Цената на новото жилище съдържа още земята, ` +
          `ДДС и печалбата на строителя, а индексът на строежа не съдържа нито едно от тях, така ` +
          `че разликата между двете линии не казва колко печели строителят.`,
        en:
          `Building cost is Eurostat's index of materials and labour for putting up a new ` +
          `residential building, as Bulgaria reports it. The price of a new home also carries ` +
          `the land, VAT and the builder's margin, and the cost index carries none of them, so ` +
          `the gap between the two lines does not say what a builder earns.`,
      })}
    {/if}
  </section>

  <!-- 6 ------------------------------------------------------------------ -->
  <section id="credit">
    <h2>
      <span class="l-bg">Кой купува с кредит</span>
      <span class="l-en">Who borrows</span>
    </h2>
    <!-- That the rows nest and the two top ones close, which the four indented
         «от тях» labels imply and no column head states. WHOSE share it is the
         column head does state, twice over — «Дял от хората», and the
         disclosure under it. -->
    <p>
      <span class="l-bg">
        Числата са на една и съща основа: собствениците и наемателите правят сто.
      </span>
      <span class="l-en">
        The figures are on one and the same base: owners and renters make a hundred.
      </span>
    </p>
    <!-- The three tenure states stay ONE sentence: split, they stop reading as
         one set, which is the worked example docs/writing-style.md gives for a
         sentence that has earned its length. -->
    {@render howMade({
      bg:
        `Всяка година част от домакинствата в страната отговарят на едно и също изследване. Наред ` +
        `с останалото ги питат и какво е жилището, в което са: тяхно и изплатено, тяхно, но с ` +
        `кредит по него, или под наем. Евростат публикува резултата. Дяловете са от хората, ` +
        `живеещи в частни домакинства: изследването не стига до домовете за стари хора, ` +
        `общежитията и другите колективни домакинства.`,
      en:
        `Every year a part of the country's households answer the same survey. Among the rest ` +
        `they are asked what the home they are in is: theirs and paid off, theirs but with a loan ` +
        `on it, or rented. Eurostat publish the result. The shares are of the people living in ` +
        `private households: the survey does not reach care homes, halls of residence and other ` +
        `collective households.`,
    })}

    {#if structure.owner.value != null}
      <div
        class="scroll"
        use:scrollCue
        role="region"
        tabindex="0"
        aria-label={t(COPY.mktTblTenure, $lang)}
      >
        <table class="fig-table">
          <thead>
            <tr>
              <th scope="col">{@render colHead(COPY.mktColHowLive, null)}</th>
              <th scope="col" class="num">
                {@render colHead(COPY.mktColShareOfPeople, structure.owner.refPeriod)}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr class="mark">
              <th scope="row">{@render colHead(COPY.mktRowOwn, null)}</th>
              <td class="num mono">{fmt(structure.owner.value)}%</td>
            </tr>
            <tr>
              <th scope="row" class="sub">{@render colHead(COPY.mktRowOwnLoan, null)}</th>
              <td class="num mono">{fmt(structure.ownerWithMortgage.value)}%</td>
            </tr>
            <tr>
              <th scope="row" class="sub">{@render colHead(COPY.mktRowOwnNoLoan, null)}</th>
              <td class="num mono">{fmt(structure.ownerNoMortgage.value)}%</td>
            </tr>
            <tr class="mark">
              <th scope="row">{@render colHead(COPY.mktRowRent, null)}</th>
              <td class="num mono">{fmt(structure.renter.value)}%</td>
            </tr>
            <tr>
              <th scope="row" class="sub">{@render colHead(COPY.mktRowRentMarket, null)}</th>
              <td class="num mono">{fmt(structure.renterAtMarketPrice.value)}%</td>
            </tr>
            <tr>
              <th scope="row" class="sub">{@render colHead(COPY.mktRowRentReduced, null)}</th>
              <td class="num mono">{fmt(structure.renterReducedOrFree.value)}%</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="ss tsrc">
        {@render srcLine(
          COPY.srcEurostat,
          structure.owner.sourceUrl,
          when(structure.owner.refPeriod),
          structure.owner.apiUrl
        )}
      </p>

      <!--
        The figure on this page a reader is likeliest to take for a mistake, and
        it is the same repair §volume makes for the land register — «Двете мерят
        различни неща и нито едното не е сгрешено», held in place by
        verify_copy.mjs. A figure that READS as wrong and is right costs the
        page as much as two figures that disagree, and it costs it silently:
        somebody who follows the mortgage market knows how many loans are
        signed, reads a share of the population in the low single digits, and
        concludes the page cannot be trusted about anything else on it.

        BODY COPY rather than a `.cap`, which is the whole point of where it
        sits. The reader who has to be caught here is not the sceptic reading
        11px mono for the method — it is the one who read the row, believed
        their own knowledge over it, and is about to leave. What the sentences
        say is what the figure MEANS, which is what body copy is for.

        WHAT THE ROW MEASURES, and never why the level is what it is. How the
        housing stock came to be owned is a claim no series on this page
        carries and a reader cannot check against anything on it.
      -->
      <p>
        <span class="l-bg">
          Този ред изглежда невъзможно малък, а не е сгрешен. Той брои хора, а не сделки: колко от
          живеещите в страната имат кредит по жилището си, децата и пенсионерите включително. Новите
          кредити са друго нещо, поток от това колко договора се подписват през годината, и двете
          могат да вървят в различни посоки с години.
        </span>
        <span class="l-en">
          That row looks impossibly small and it is not wrong. It counts people rather than
          purchases: how many of those living in the country have a loan on their home, children and
          pensioners included. New lending is a different thing, a flow of how many contracts are
          signed in a year, and the two can move in opposite directions for years.
        </span>
      </p>

      <!--
        The renters' own figure, beside the rows that say how many of them there
        are.

        It was the third paragraph from the bottom of §ratio, under two
        indicators that section itself describes as mostly about owners — so the
        one number on the page addressed to the people who pay rent arrived after
        everything addressed to the people who do not, and a reader who stopped
        earlier never met it. Here the share and the price sit together: the
        table says how many rent, and the sentence says what renting did.

        BODY COPY, and the tenure table is why. Every figure around it is a share
        of the population measured once a year by a survey; this one is a price
        measured every month, from a different cube on a different clock. A
        reader who takes it for another row of the table has a monthly index
        filed as an annual share.
      -->
      {#if rent}
        <p>
          <span class="l-bg">
            За хората от последните три реда цената на жилището е наемът. Той се мери всеки месец, а
            не всяко тримесечие: за {periodLong(rent.refPeriod, "bg")} наемите са {pct(rent.value)} спрямо
            същия месец година по-рано. Това е цената на наема, а не цената на жилището, и е за всички
            плащани наеми в страната.
          </span>
          <span class="l-en">
            For the people in the last three rows the price of housing is the rent. It is measured
            every month rather than every quarter: for {periodLong(rent.refPeriod, "en")} rents are
            {pct(rent.value)} against the same month a year earlier. That is the price of renting rather
            than the price of a home, and it covers every rent actually paid in the country.
          </span>
        </p>
        <p class="ss tsrc">
          {@render srcLine(COPY.srcEurostat, rent.sourceUrl, when(rent.refPeriod), rent.apiUrl)}
        </p>
      {/if}
    {/if}
  </section>

  <!-- 7 -----------------------------------------------------------------
       ITS OWN SECTION: a different subject and different publishers.
       Everything in §credit is one survey's shares of the
       population; this is a flow of money, from БНБ's loan book and ЕЦБ's
       monthly lending against Eurostat's transaction value.

       AFTER §credit rather than inside it. That section counts PEOPLE living
       with a loan and says so out loud, ending on «новите кредити са друго
       нещо, поток» — and that sentence has somewhere to lead now. Under one
       heading the two would read as one measurement, which is the failure the
       paragraph there exists to prevent.

       NOTHING HERE SAYS ONE MOVED THE OTHER. The share is drawn and the
       fixation split is linked at the foot; what the pair of them means is the
       reader's (docs/principles.md P6).
  -->
  <section id="borrowed">
    <h2>
      <span class="l-bg">Колко от парите са кредит</span>
      <span class="l-en">How much of the money is borrowed</span>
    </h2>
    <!-- The two lines, explained ABOVE the plot. A reader who meets two lines
         with no idea why there are two reads the gap between them as a finding;
         it is the width of the answer, which is a different thing and the one
         the section is honest about.

         IT OPENS ON THE MEASUREMENT, and the heading is what «това» points at.
         A sentence characterising the market before the chart is a claim of
         ours standing where a reader expects one of the publishers'. -->
    <p>
      <span class="l-bg">
        Това се мери по два начина и те не дават едно число. Едната линия е ръстът на жилищните
        кредити в банките: отпуснатото минус погасеното. Другата е само отпуснатото по нови жилищни
        кредити, без предоговорените стари. Истинското число е между двете.
      </span>
      <span class="l-en">
        It is measured two ways and the two do not give one figure. One line is the growth in the
        banks' housing loans: what was lent less what was repaid. The other is only what was lent on
        new home loans, with the repriced old ones taken out. The true figure is between the two.
      </span>
    </p>
    {@render howMade({
      bg:
        `Всяко число е за цяла година и за цялата страна. И двете линии се делят на едно и също: ` +
        `платеното от домакинствата за жилища през четирите тримесечия на годината. Линията за ` +
        `ръста дели разликата между жилищните кредити в банките в края на годината и в края на ` +
        `предишната; линията за отпуснатото дели сумата по нови жилищни кредити през годината. ` +
        `Незапълнена година не се показва: плащания за три тримесечия срещу кредити за дванадесет ` +
        `месеца дават число, сгрешено точно с липсващото тримесечие. Текущата година влиза, ` +
        `когато и трите институции я публикуват докрай.`,
      en:
        `Every figure is for a whole year and the whole country. Both lines are divided by the ` +
        `same thing: what households paid for dwellings over the four quarters of that year. The ` +
        `growth line divides the difference between the banks' housing loans at the end of the ` +
        `year and at the end of the one before; the lending line divides what was lent on new ` +
        `home loans during the year. A year that is not full yet is not shown: payments for three ` +
        `quarters against lending for twelve months give a figure wrong by exactly the missing ` +
        `quarter. The current year goes in once all three institutions have published it in full.`,
    })}

    {#if borrowed.net.points.length > 4}
      <!-- ABOVE the plot, the way §volume's tint key is: a mark a reader takes
           wrongly is not repaired by a paragraph they meet after they have taken
           it. Drawn from the data rather than written down, so a record with no
           year below zero carries no sentence about a mark nobody can see. -->
      {#if borrowed.net.min < 0}
        <p>
          <span class="l-bg">
            Под нулата жилищните кредити в банките са намалели за годината: погасено е повече,
            отколкото е отпуснато.
          </span>
          <span class="l-en">
            Below zero the banks' housing loans shrank over the year: more was repaid than was lent.
          </span>
        </p>
      {/if}
      <!-- ONE scale for the two lines, because they are one quantity counted
           two ways and the gap between them is the reading. Drawn against their
           own maxima the strict count and the broad one would occupy the same
           box and the picture would say they agree. -->
      {@const borrowedScale = {
        min: Math.min(borrowed.net.min, borrowed.gross.min),
        max: Math.max(borrowed.net.max, borrowed.gross.max),
      }}
      {@const borrowedAxis = niceTicks(borrowedScale.min, borrowedScale.max)}
      {@const grid = { n: borrowed.net.span, offset: borrowed.gross.offset }}
      {@const grossFrom = borrowed.gross.points[0]}
      <p class="panel">
        <span class="l-bg">{COPY.mktPanelBorrowed.bg}</span>
        <span class="l-en">{COPY.mktPanelBorrowed.en}</span>
      </p>
      <figure class="chart">
        <div
          class="plot labelled"
          use:readout={reads(
            borrowed.net,
            readAt(borrowed.net, [borrowed.gross], share, [
              COPY.mktKeyBorrowedNet,
              COPY.mktKeyBorrowedGross,
            ])
          )}
        >
          {@render yAxis(
            borrowedAxis.values.map((v) => ({
              at: tickAt(v, borrowedAxis),
              label: v === 0 ? "0" : shareAxis(v),
            }))
          )}
          <svg
            class="pane"
            viewBox="0 0 {CH_W} {CH_H}"
            role="img"
            aria-label={t(COPY.mktChartBorrowed, $lang, {
              from: at(borrowed.net.from),
              to: at(borrowed.net.to),
              low: share(borrowed.net.trough?.value),
              lowAt: at(borrowed.net.trough?.period),
              last: share(borrowed.net.latest?.value),
              grossFrom: at(borrowed.gross.from),
              grossLast: share(borrowed.gross.latest?.value),
            })}
          >
            {@render gridlines(borrowedAxis)}
            {@render yearRules(xTicks(borrowed.net))}
            <path
              class="plot-line second"
              d={path({ ...borrowed.gross, ...borrowedAxis }, CH_H, grid)}
            />
            <path class="plot-line" d={path({ ...borrowed.net, ...borrowedAxis })} />
            <!-- Where the second line's record BEGINS, in the mark `lastPoint`
                 uses for where one ends. A stroke that simply appears in the
                 middle of the box reads as a line the picture cut off; a point
                 says the publisher's own split starts there, which the source
                 line under the plot then dates. -->
            {#if grossFrom}
              <circle
                class="plot-last second"
                cx={lineX(grid.offset, grid.n)}
                cy={yOf(grossFrom.value, borrowedAxis)}
                aria-hidden="true"
              />
            {/if}
            {@render lastPoint({ ...borrowed.gross, ...borrowedAxis }, borrowedAxis, CH_H, true)}
            {@render lastPoint({ ...borrowed.net, ...borrowedAxis }, borrowedAxis, CH_H)}
            {@render dots({ ...borrowed.net, ...borrowedAxis }, share)}
            <line
              class="plot-axis"
              x1="0"
              y1={yOf(0, borrowedAxis)}
              x2={CH_W}
              y2={yOf(0, borrowedAxis)}
            />
          </svg>
          {@render sLabels(
            [borrowed.net, borrowed.gross]
              .map((s) => s.points.at(-1))
              .filter(Boolean)
              .map((p) => ({ at: tickAt(p.value, borrowedAxis), label: share(p.value) }))
          )}
          {@render xYears(xTicks(borrowed.net))}
        </div>
        <figcaption>
          <span class="key one">
            <span class="l-bg">{COPY.mktKeyBorrowedNet.bg}</span><span class="l-en">
              {COPY.mktKeyBorrowedNet.en}
            </span>
          </span>
          <span class="key two">
            <span class="l-bg">{COPY.mktKeyBorrowedGross.bg}</span><span class="l-en">
              {COPY.mktKeyBorrowedGross.en}
            </span>
          </span>
          <span>
            <span class="l-bg">{COPY.mktRefBorrowedZero.bg}</span><span class="l-en">
              {COPY.mktRefBorrowedZero.en}
            </span>
          </span>
        </figcaption>
      </figure>
      <!-- Three publishers, three source lines, each with its own link. One
           line reading «Евростат, БНБ и ЕЦБ» would offer a reader one URL for a
           figure none of them published. -->
      <p class="ss tsrc">
        {@render srcLine(
          COPY.srcEurostat,
          borrowed.net.sourceUrl,
          spanned(borrowed.net),
          borrowed.net.apiUrl
        )}
        <span class="sep">·</span>
        {@render srcLine(COPY.srcBnb, borrowed.lenderUrls.net, spanned(borrowed.net))}
        <span class="sep">·</span>
        {@render srcLine(COPY.srcEcbMir, borrowed.lenderUrls.gross, spanned(borrowed.gross))}
      </p>
      {@render numbersTable(
        countLabel(COPY.mktOpenYears, borrowed.net.points.length),
        COPY.mktTblBorrowedNumbers,
        [COPY.mktColBorrowed, COPY.mktColBorrowedGross],
        rowsOf(borrowed.net, [borrowed.gross]),
        share
      )}
      {@render ourSum(
        {
          bg:
            `Двете линии са наша сметка: кредитите са на БНБ и на ЕЦБ, а платеното за жилища, на ` +
            `което ги делим, е на Евростат. ` +
            (borrowed.convertedBefore
              ? `Сумите на ЕЦБ преди ${periodLong(borrowed.convertedBefore, "bg")} са в лева и ` +
                `се превалутират по официалния курс, преди делението. `
              : "") +
            `Евростат не отговаря за делението, нито за изводите от него.`,
          en:
            `Both lines are our arithmetic: the lending is the BNB's and the ECB's, and what was ` +
            `paid for dwellings, which we divide it by, is Eurostat's. ` +
            (borrowed.convertedBefore
              ? `The ECB amounts before ${periodLong(borrowed.convertedBefore, "en")} are in ` +
                `leva and are converted at the official rate before the division. `
              : "") +
            `Eurostat are not responsible for the division or for conclusions drawn from it.`,
        },
        borrowed.derivedFrom
      )}
      <!-- The caveat, beside the figure it changes the reading of: the two sides
           of the division are not two cuts of one population. A reader who takes
           this for a part of a whole has a share that cannot pass 100 and a
           residual that is all savings, and neither is what the digits say. Said
           in what a loan pays for rather than in «двете страни на делението»,
           because the reader who draws that conclusion is the one who has not
           been thinking about the division at all. -->
      <p class="cap">
        <span class="l-bg">
          Жилищен кредит се тегли и за ремонт, за парцел или за строеж на собствена къща, а Евростат
          брои само купените жилища.
        </span>
        <span class="l-en">
          A housing loan is also taken out for a renovation, for a plot or to build a house of one's
          own, and Eurostat count only the dwellings that were bought.
        </span>
      </p>
    {/if}

    <p class="cap">
      <span class="l-bg">
        Каква част от тези кредити са с плаваща лихва пише на
        <a href="/credit/#fixation">страницата за кредитите</a>.
      </span>
      <span class="l-en">
        What part of those loans carry a floating rate is on
        <a href="{langHref('/credit/', 'en')}#fixation">the borrowing page</a>.
      </span>
    </p>
  </section>

  <!-- 8 ------------------------------------------------------------------ -->
  <section id="stock">
    <h2>
      <span class="l-bg">Колко жилища отчете преброяването</span>
      <span class="l-en">What the census counted</span>
    </h2>
    <!-- The examples are НСИ's own, from the enumerator's instruction: «Сграда
         за колективно домакинство — интернати, пансиони, манастири, домове за
         отглеждане на деца, домове за стари хора, затвори и други подобни». The
         cube behind the table counts CONVENTIONAL dwellings, so the category
         that sits outside it has to be named the way the publisher names it —
         an example list assembled from the international definition instead
         puts institutions on the page that this census does not enumerate, and
         nothing in the payload can contradict a wrong example. -->
    <!-- TWO KINDS OF TIME ON ONE PAGE, and this is the section where they meet.
         Everything above is a series: a quarter, then the next quarter, each
         one replacing the last. This is a single count, taken once, and it does
         not update — so a reader who has been reading quarters arrives at a
         figure that looks like the newest one and is not. The date is under
         every number here already; what was missing is what KIND of number it
         is, which no date beside a digit can say. The period is rendered from
         the payload rather than written, like every other one on the page. -->
    <p>
      <span class="l-bg">
        Числата тук са от преброяване, което се прави веднъж: не се обновяват до следващото{#if structure.dwellings.refPeriod};
          последното е от {periodLong(structure.dwellings.refPeriod, "bg")} г{/if}.
      </span>
      <span class="l-en">
        These figures come from a census, which is taken once: they are not updated until the next
        one{#if structure.dwellings.refPeriod}, and the last was {periodLong(
            structure.dwellings.refPeriod,
            "en"
          )}{/if}.
      </span>
    </p>
    <p>
      <span class="l-bg">
        „Необитавано“ значи, че към момента на преброяването жилището не е било постоянен дом на
        никого. Не се пита кой е нощувал там, така че вътре влизат и вилите, и вторите жилища, и
        жилищата на хора в чужбина, а не само наистина празните.
      </span>
      <span class="l-en">
        “Unoccupied” means the dwelling was nobody's permanent home at the time of the census. Who
        slept there is not the test, so holiday homes, second homes and the homes of people abroad
        are all inside it, not only the genuinely empty ones.
      </span>
    </p>
    {@render howMade({
      bg:
        `Преброяването е единственият път, когато някой брои всички жилища. „Жилище“ тук е ` +
        `апартамент или къща със собствен вход; домовете за стари хора, интернатите, манастирите ` +
        `и затворите се описват отделно като „колективни жилища“ и в тази таблица ги няма.`,
      en:
        `The census is the only time anybody counts every dwelling there is. “Dwelling” here is a ` +
        `flat or a house with its own entrance; care homes for the elderly, boarding schools, ` +
        `monasteries and prisons are described separately as “collective dwellings” and are not ` +
        `in this table.`,
    })}
    <!-- The heading names the CENSUS rather than the housing stock, because the
         page has no current stock figure and «Колко жилища има» invites a reader
         to take a count from one night years ago as one. The date is under every
         figure; the heading is what a reader skimming the contents reads. -->

    {#if structure.dwellings.value}
      <div
        class="scroll"
        use:scrollCue
        role="region"
        tabindex="0"
        aria-label={t(COPY.mktTblStock, $lang)}
      >
        <table class="fig-table">
          <thead>
            <tr>
              <th scope="col">{@render colHead(COPY.mktColDwelling, null)}</th>
              <th scope="col" class="num">
                {@render colHead(COPY.mktColHowMany, structure.dwellings.refPeriod)}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr class="mark">
              <th scope="row">{@render colHead(COPY.mktRowAllDwellings, null)}</th>
              <td class="num mono">{fmt0(structure.dwellings.value)}</td>
            </tr>
            <tr>
              <th scope="row">{@render colHead(COPY.mktRowOccupied, null)}</th>
              <td class="num mono">{fmt0(structure.occupied.value)}</td>
            </tr>
            <tr>
              <th scope="row">{@render colHead(COPY.mktRowUnoccupied, null)}</th>
              <td class="num mono">{fmt0(structure.unoccupied.value)}</td>
            </tr>
            <tr>
              <th scope="row">{@render colHead(COPY.mktRowUnoccupiedShare, null)}</th>
              <td class="num mono">{fmt(structure.unoccupiedPct.value)}%</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="ss tsrc">
        {@render srcLine(
          COPY.srcEurostat,
          structure.dwellings.sourceUrl,
          when(structure.dwellings.refPeriod),
          structure.dwellings.apiUrl
        )}
      </p>

      <!--
        The share as one bar, under the table it is the fourth row of.

        Two counts and a percentage are three numbers a reader adds up in their
        head to get one picture, and this is the picture: how much of the
        country's dwelling stock was nobody's home. It is drawn from the SHARE
        the wiring computed, not from the two counts again — a bar that did its
        own division could disagree with the row above it.

        AFTER the source line and never between it and the table. The render
        suite finds a table's citation by walking to the element beside it, so a
        drawing dropped in between leaves the table reading as uncited.

        It is deliberately not a `figure.chart`: it draws one reading rather than
        a series, so there is no window to caption, no axis to contain zero and
        no numbers table to publish under it. The table above IS its numbers.
      -->
      {#if structure.unoccupiedPct.value != null}
        <div class="stock">
          <svg
            class="stockbar"
            viewBox="0 0 100 8"
            preserveAspectRatio="none"
            role="img"
            aria-label={t(COPY.mktChartStock, $lang, {
              occupied: fmt0(structure.occupied.value),
              unoccupied: fmt0(structure.unoccupied.value),
              share: fmt(structure.unoccupiedPct.value),
            })}
          >
            <rect
              class="stock-occupied"
              x="0"
              y="0"
              width={100 - structure.unoccupiedPct.value}
              height="8"
            >
              <title>{t(COPY.mktStockOccupied, $lang)}: {fmt0(structure.occupied.value)}</title>
            </rect>
            <rect
              class="stock-unoccupied"
              x={100 - structure.unoccupiedPct.value}
              y="0"
              width={structure.unoccupiedPct.value}
              height="8"
            >
              <title>{t(COPY.mktStockUnoccupied, $lang)}: {fmt0(structure.unoccupied.value)}</title>
            </rect>
          </svg>
          <p class="ends cap">
            <span>
              <span class="l-bg">{COPY.mktStockOccupied.bg}</span>
              <span class="l-en">{COPY.mktStockOccupied.en}</span>
              <span class="mono">{fmt0(structure.occupied.value)}</span>
            </span>
            <span>
              <span class="l-bg">{COPY.mktStockUnoccupied.bg}</span>
              <span class="l-en">{COPY.mktStockUnoccupied.en}</span>
              <span class="mono">{fmt0(structure.unoccupied.value)}</span>
            </span>
          </p>
        </div>
      {/if}

      {@render ourSum(
        {
          bg:
            `Делът е наша сметка: необитаваните жилища върху всички жилища от същото ` +
            `преброяване: ${fmt0(structure.unoccupied.value)} върху ` +
            `${fmt0(structure.dwellings.value)}. И двете числа са в таблицата отгоре.`,
          en:
            `The share is our arithmetic: unoccupied dwellings over all the dwellings from ` +
            `the same census: ${fmt0(structure.unoccupied.value)} over ` +
            `${fmt0(structure.dwellings.value)}. Both counts are in the table above.`,
        },
        structure.unoccupiedPct.derivedFrom
      )}
    {/if}
  </section>

  <!-- 9 ------------------------------------------------------------------ -->
  <section id="ratio">
    <h2>
      <span class="l-bg">Скъпо ли е спрямо доходите</span>
      <span class="l-en">Expensive against incomes?</span>
    </h2>
    <!-- What housing costs a household against its income. What a home costs
         against income is §afford's, beside years of pay, because that one is a
         price and this one is a bill. -->
    <p>
      <span class="l-bg">
        Числото отдолу не мери какво струва едно жилище: то брои хората, които дават за жилище над
        40% от разполагаемия доход на домакинството си.
      </span>
      <span class="l-en">
        The figure below does not measure what one home costs: it counts the people who spend more
        than 40% of their household's disposable income on housing.
      </span>
    </p>

    <!-- Twenty years of the overburden share, which was one number ------- -->
    {#if overburdenSeries.points.length > 4}
      <!-- The arithmetic before the definition: this is the one plot here
           drawing a ratio, and it fell while the bills in its own numerator
           rose. That the ratio CAN fall while they rise is a property of
           division; that income has outrun them here is a claim about Bulgaria,
           which §ratio does not make (P6). -->
      <p>
        <span class="l-bg">
          В това число се делят две неща едно на друго: разходите за жилище и разполагаемият доход
          на домакинството. Стълбчето пада, когато разходите заемат по-малка част от дохода, а това
          става и докато самите сметки растат, стига доходът да расте по-бързо от тях.
        </span>
        <span class="l-en">
          The figure divides one thing by another: what housing costs, and the household's
          disposable income. A bar falls when housing takes a smaller share of that income, and that
          happens while the bills themselves are going up, so long as income goes up faster than
          they do.
        </span>
      </p>
      <!-- **Two denominators, and both have to be named in the same breath.**
           The figure counts PEOPLE — everyone in a household over the line, not
           the households — while the 40% is a share of that HOUSEHOLD's
           disposable income. A label short enough for a card («плащат над 40% от
           дохода си за жилище») can carry at most one of them, and a reader who
           takes the percentage for a share of households has the wrong number by
           a household's worth. So this is a sentence, and the chart beside it is
           the same series a card would have repeated. -->
      <p>
        <span class="l-bg">
          „Разходи за жилище“ тук е всичко около него: ток, парно, вода, поддръжка, застраховка и
          данък; наем за наемателите, а за собствениците с кредит само лихвата, не и главницата.
          Процентът е дял от хората, а не от домакинствата: брои всички, които живеят в домакинство
          над чертата, от хората в частни домакинства{#if overburdenSeries.value != null}, а за
            {periodLong(overburdenSeries.refPeriod, "bg")} те са {fmt(
              overburdenSeries.value
            )}%{/if}. Огромната част от хората живеят в собствено жилище без кредит, така че този
          ред се движи от тези сметки, а не от цените на сделките.
        </span>
        <span class="l-en">
          “Housing costs” here is everything around the home: electricity, heating, water,
          maintenance, insurance and tax; rent for tenants, and for owners with a loan the interest
          alone, never the capital. The percentage is a share of people rather than of households:
          it counts everyone living in a household over the line, out of the people in private
          households{#if overburdenSeries.value != null}, and for {periodLong(
              overburdenSeries.refPeriod,
              "en"
            )} that is {fmt(overburdenSeries.value)}%{/if}. Most people here live in a home they own
          outright, so this series moves with those bills rather than with transaction prices.
        </span>
      </p>
      {@const overburdenAxis = niceTicks(overburdenSeries.min, overburdenSeries.max, 4)}
      <!-- Subject above the box and direction under it, because a reader who
           scrolled to this chart sees a percentage falling under a heading
           about incomes and reads a cost. Neither may be reachable only
           through the paragraphs. -->
      <p class="panel">
        <span class="l-bg">{COPY.mktPanelOverburden.bg}</span>
        <span class="l-en">{COPY.mktPanelOverburden.en}</span>
      </p>
      <figure class="chart">
        <div
          class="plot"
          use:readout={reads(
            overburdenSeries,
            readAt(overburdenSeries, [], (v) => `${fmt(v)}%`),
            "column"
          )}
        >
          {@render yAxis(
            overburdenAxis.values.map((v) => ({
              at: tickAt(v, overburdenAxis),
              label: v === 0 ? "0" : `${fmt0(v)}%`,
            }))
          )}
          <svg
            class="pane"
            viewBox="0 0 {CH_W} {CH_H}"
            role="img"
            aria-label={t(COPY.mktChartOverburden, $lang, {
              from: at(overburdenSeries.from),
              to: at(overburdenSeries.to),
              peak: fmt(overburdenSeries.peak?.value),
              peakAt: at(overburdenSeries.peak?.period),
              low: fmt(overburdenSeries.trough?.value),
              lowAt: at(overburdenSeries.trough?.period),
              last: fmt(overburdenSeries.latest?.value),
            })}
          >
            {@render gridlines(overburdenAxis)}
            {@render yearRules(xTicks(overburdenSeries))}
            {@render columns(overburdenSeries, (v) => `${fmt(v)}%`, overburdenAxis)}
            <line
              class="plot-axis"
              x1="0"
              y1={yOf(0, overburdenAxis)}
              x2={CH_W}
              y2={yOf(0, overburdenAxis)}
            />
          </svg>
          {@render xYears(xTicks(overburdenSeries))}
        </div>
        <figcaption>
          <span class="l-bg">{COPY.mktRefOverburdenDown.bg}</span>
          <span class="l-en">{COPY.mktRefOverburdenDown.en}</span>
        </figcaption>
      </figure>
      <p class="ss tsrc">
        {@render srcLine(
          COPY.srcEurostat,
          overburdenSeries.sourceUrl,
          spanned(overburdenSeries),
          overburdenSeries.apiUrl
        )}
      </p>
      {@render numbersTable(
        countLabel(COPY.mktOpenYears, overburdenSeries.points.length),
        COPY.mktTblOverburdenNumbers,
        [COPY.mktColShare],
        rowsOf(overburdenSeries),
        (v) => `${fmt(v)}%`
      )}
    {/if}
  </section>

  <p class="onward">
    <span class="l-bg">
      Как е сметнато всичко останало на сайта е на <a href="/how/">страницата с числата</a>, а
      твоята собствена сметка е в <a href="/">калкулатора</a>.
    </span>
    <span class="l-en">
      How everything else on the site is worked out is on <a href={langHref("/how/", "en")}>
        the numbers page
      </a>, and your own arithmetic is in <a href={langHref("/", "en")}>the calculator</a>.
    </span>
  </p>
</main>

<SiteFooter page="market" />

<style>
  /* `.wrap` centres itself and stops at `--maxw`, which is 1120px — a measure
     for the calculator's two-column grid and far too wide for a document. The
     column was capped per SECTION instead, so every heading and every table sat
     against the left edge of a container twice their width and the page read as
     though it had slipped. One column on the main element and the sections
     inherit it.

     **The column is what a FIGURE gets; a sentence gets `--measure` and is
     narrower.** The two were one number, which set every paragraph here 85
     characters wide — a line a reader loses on the way back to the left margin.
     Charts and tables keep the full column, which is the whole point of having
     two. */
  main.market {
    /* Block axis only: `How.svelte`'s `main.how` carries why. */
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
  /* A second question inside a section, on another publisher's figures. */
  h3 {
    font-family: var(--serif);
    font-size: var(--fs-h3);
    line-height: 1.25;
    margin: 34px 0 0;
    color: var(--ink);
    scroll-margin-top: 64px;
  }
  section {
    margin-top: 38px;
    padding-top: 20px;
    border-top: 1px solid var(--line);
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  p {
    margin: 12px 0 0;
    max-width: var(--measure);
    font-size: var(--fs-lead);
    line-height: 1.62;
    color: var(--ink-2);
  }
  /* A source line is not prose: it is one string of mono at the 11px floor, and
     holding it to the reading measure wraps a period away from the publisher it
     belongs to. It takes the figure's width, because that is what it dates. */
  p.ss {
    max-width: none;
  }
  .lead {
    margin-top: 12px;
  }
  /* The two readings of the index, in words. Marked as the paragraph carrying
     the figures rather than the one explaining them — a reader who takes one
     sentence off this section takes this one. */
  .reading {
    margin-top: 14px;
    padding-left: 12px;
    border-left: 2px solid var(--real);
    color: var(--ink);
  }
  .reading b {
    font-weight: 600;
    white-space: nowrap;
  }
  /* TWO QUIET REGISTERS ON THE PAGE, not four. A qualification is prose a
     reader has to actually read — it is what stops them drawing the wrong
     conclusion from the figure above it — so it is set in the page's own face
     at `--fs-meta`, and only the provenance line under a figure is mono at the
     11px floor. A third quiet size, smaller again, buys room for more words at
     the price of the words being read, and on this page that trade is what
     produced a wall of 11px mono under every figure. */
  .cap,
  .ours {
    margin-top: 8px;
    font-size: var(--fs-meta);
    line-height: 1.55;
    color: var(--muted);
  }
  /* The disclosure that a figure is ours. Marked, not buried: it sits directly
     under the number it is about, in the erode accent the app already uses for
     "this one costs you something to believe". */
  .ours {
    margin-top: 10px;
    padding-left: 10px;
    border-left: 2px solid var(--erode);
  }
  /* Every in-text link on the page, in one rule. `section p a` covers body copy
     as well as the quiet registers, because a cross-reference between two
     sections belongs in the sentence that makes it — and an unstyled anchor in
     body copy is the one link on the page a reader cannot tell goes anywhere.
     The `.cap` and `.ours` paragraphs inside a section match both selectors and
     take the same declarations either way. */
  section p a,
  .cap a,
  .ours a,
  .onward a {
    color: var(--real-ink);
    text-decoration: none;
    border-bottom: 1px solid var(--real-soft);
  }
  section p a:hover,
  .cap a:hover,
  .ours a:hover,
  .onward a:hover {
    border-bottom-color: var(--real);
  }
  .onward {
    margin: 34px 0 0;
    font-family: var(--mono);
    font-size: var(--fs-small);
  }

  .stats {
    display: flex;
    flex-wrap: wrap;
    /* Wide enough that two tiles' labels do not read as one paragraph now that
       nothing but the gap separates them. */
    gap: 22px;
    align-items: stretch;
    margin-top: 16px;
  }
  .stats:empty {
    display: none;
  }
  /* The six tiles: three across at the page's measure and two at 360px, which
     is what the basis below buys. */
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
  .tile-spark {
    margin-top: 8px;
  }
  .onward.deal {
    margin-top: 18px;
    font-size: var(--fs-meta);
  }
  /* Hung from a rule rather than drawn as a box — `docs/site.md` §"A figure is
     hung from a rule, not drawn in a box" is the argument, and it covers the
     same tile on `/credit/` and in the calculator's strip. */
  .stat {
    /* The basis is in `rem` so it follows the TEXT. At 150px a reader on 200%
       text still got two tiles per row on a phone — 184px columns holding
       doubled type, where a source caption alone is wider than its column and
       ran off the page. In `rem` the same row goes one-up instead, which is
       what the sentence above means by "the screen they are holding". Same
       number at the default root size: 9.375rem is 150px. */
    flex: 1 1 9.375rem;
    min-width: 0;
    border-top: 2px solid var(--ink);
    padding-top: 11px;
    display: flex;
    flex-direction: column;
  }
  /* `--fs-figure` and not `--fs-h2`: a card's number has to outrank the heading
     of a section carrying four of them, so the two are separate steps. */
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
  }
  /* The source line is the smallest thing on the page and the one that makes
     the figure above it usable. It stays legible: a provenance caption nobody
     can read is the same as none. */
  .ss {
    font-family: var(--mono);
    font-size: var(--fs-micro);
    line-height: 1.5;
    color: var(--muted);
  }
  .ss a {
    color: inherit;
    text-decoration: none;
    border-bottom: 1px dotted var(--muted);
  }
  .ss a:hover {
    color: var(--real-ink);
    border-bottom-color: var(--real);
  }
  /* The source line under a table or a chart, rather than inside a card. */
  .tsrc {
    margin-top: 8px;
  }
  .tsrc .sep {
    margin: 0 6px;
  }
  .q-link {
    margin-left: 8px;
    white-space: nowrap;
  }

  /* **The head is separated from the data by a real rule, not by the same
     hairline every row carries.** `--rule` is a ledger line at 5% ink and it
     divides row from row; used for the head as well it makes a column label
     and the first cell under it one continuous list, worst where that cell is
     a picture and the label reads as part of the drawing. `--line` is the
     border the site's own cards and header are drawn with, and two pixels of
     it at the foot of the head says where the table's data starts. */
  .fig-table thead th {
    font-weight: 600;
    color: var(--muted);
    font-size: var(--fs-micro);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    padding-bottom: 10px;
    border-bottom: 2px solid var(--line);
  }
  /* The indent is the ONLY thing saying these four rows are parts of the row
     above them, and «от тях» in the label is not enough on its own: a reader
     scanning the column meets four percentages that do not sum to 100 and has
     to work out why. Weight and colour separate a child from a parent; the
     step is what makes it a child of THAT parent. */
  .fig-table tbody th.sub {
    font-weight: 400;
    color: var(--muted);
    padding-left: 20px;
  }
  /* A COLUMN HEAD MAY WRAP; A FIGURE MAY NOT. «Спрямо година по-рано» held on
     one line pushed the three-column volume table 19px past a 360px screen, so
     a table that fits was scrolled sideways to read three numbers — and the
     heading is the one thing in the column with somewhere to go. The cells keep
     `nowrap`: «1 343 368 578 €» broken across two lines is a figure a reader
     has to reassemble. */
  .fig-table thead th.num {
    white-space: normal;
  }
  /* The row a section's headline figure is on. The same `--real-soft` wash
     `/how/` marks the reader's own row with: one row per table, or the mark
  /* A period that belongs to one column, or to one cell that is behind its
     column. Set small and quiet on purpose — it is a qualifier on the figure
     beside it, not a second figure. */
  .q {
    display: block;
    font-family: var(--mono);
    font-size: var(--fs-micro);
    font-weight: 400;
    letter-spacing: 0;
    text-transform: none;
    color: var(--muted);
  }

  /* A series key is a painted swatch with real area, for the reason the tax
     wedge's is: a zero-height box carrying a border names a series a reader
     cannot match to the plot. */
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
  /* The token the second line is actually stroked with. A swatch that names a
     colour nowhere on the plot is worse than no swatch: it sends a reader
     looking for a stroke that is not there. */
  .key.two::before {
    background: var(--series-2);
  }
  /* The third line on a shared scale is an average, so it takes the quiet ink
     and a dot pattern the two series above it do not use. */
  .key.three::before {
    background: var(--muted);
  }
  .plot-line.third {
    stroke: var(--muted);
    stroke-dasharray: 1.5 3.5;
  }

  /* The switches over a table: which published side and span it shows. Chips
     like the section links, pitched apart under a finger for the same reason. */
  .switches {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 18px;
    margin: 12px 0;
  }
  .switch-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .switch-row button {
    font: inherit;
    font-size: var(--fs-small);
    line-height: 1.4;
    padding: 4px 11px;
    border: 1px solid var(--control-line);
    border-radius: 999px;
    background: none;
    color: var(--ink);
    cursor: pointer;
  }
  .switch-row button[aria-pressed="true"] {
    border-color: var(--real);
    background: var(--real-soft);
    color: var(--real-ink);
    font-weight: 600;
  }
  @media (pointer: coarse) {
    .switches,
    .switch-row {
      row-gap: 16px;
    }
  }

  /* A ranking of every member is thirty rows; the box shows about ten at a
     time, so the chart under it stays near the sentence that reads it. Print
     releases the height (`print.css`). */
  .scroll.tall {
    max-height: 24rem;
    overflow-y: auto;
  }
  .scroll.tall thead th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--paper);
  }
  /* A row's bar in a ranking table, before its figure. */
  .rowbar {
    display: inline-block;
    width: 64px;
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
  tr.avg th,
  tr.avg td {
    color: var(--muted);
  }
  tr.avg .rowbar-fill {
    fill: var(--muted);
  }
  /* The marked quarters' swatch, drawn at the tint the columns are drawn at, or
     the key names a colour that is nowhere on the plot. Taller than a line
     swatch because what it stands for is a bar. */
  /* The ring on the deflated line's own highest reading. Hollow, in that line's
     colour, with the ground as its stroke so it reads as a ring on the line
     rather than as a third series' marker — the same device `.plot-last` uses
     for the newest point, filled there and open here because one is a value and
     the other is a record. */
  :global(.plot-peak) {
    r: 4.2;
    fill: none;
    stroke: var(--series-2);
    stroke-width: 2;
  }
  .key.peak::before {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: none;
    border: 2px solid var(--series-2);
    vertical-align: -1px;
  }
  /* The break's own swatch: a vertical dotted rule, because that is what the
     mark is. A 14x3 block like the line keys above would name a horizontal
     stroke nowhere on this plot. */
  .key.brk::before {
    width: 0;
    height: 11px;
    border-left: 1px dashed var(--muted);
    vertical-align: -2px;
  }
  .key.season::before {
    background: var(--real);
    opacity: 0.42;
    height: 9px;
  }

  /* The panel label is separated from its own plot the same way the table's
     head is separated from its cells: a rule, so the words read as a caption
     ABOUT the box rather than as the top line of it. It runs the full measure
     rather than stopping at the plot's left edge, because the label belongs to
     the whole panel, the axis in the gutter included. */
  .panel {
    margin-top: 14px;
    padding-bottom: 6px;
    border-bottom: 1px solid var(--line);
    font-family: var(--mono);
    font-size: var(--fs-micro);
    color: var(--muted);
    line-height: 1.4;
  }

  /* The census stock as one bar. `preserveAspectRatio="none"` is safe here and
     nowhere else on the page: this draws two widths and no line, no stroke and
     no diagonal, so stretching the box distorts nothing that carries meaning —
     and a bar whose height came from its own aspect ratio would be 8px tall at
     360px and 30px at the full measure. */
  .stock {
    margin-top: 14px;
  }
  .stockbar {
    width: 100%;
    height: 14px;
    display: block;
    border-radius: 3px;
    overflow: hidden;
  }
  .stock-occupied {
    fill: var(--real);
  }
  /* The other side of the same total, in the same hue at less weight — the
     tint the season marks use. NOT `--erode`: that accent means "money leaving
     you" everywhere on this site, and an unoccupied dwelling is a count rather
     than a loss. Which of the two shares is the bad news is exactly the
     question this page does not answer. */
  .stock-unoccupied {
    fill: var(--real);
    opacity: 0.42;
  }
  .stock .ends {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    margin-top: 6px;
    /* The two ends of the census bar stack rather than leaving the page. At
       200% text on a 320px phone «необитавани · 1 657 674» alone is wider than
       half the column, and a flex row that cannot wrap puts the second end
       past the right edge and scrolls the document with it. */
    flex-wrap: wrap;
  }
  .stock .ends > * {
    /* A flex item's minimum is its min-content, which held the row open at the
       width of the longest label even after it was allowed to wrap. */
    min-width: 0;
  }
  .stock .ends .mono {
    font-family: var(--mono);
  }

  /* The numbers under a chart, and the method behind a figure. Both closed,
     both the long form of something short that is already on the page; the
     numbers are a real <table>, because that one is also the WCAG text
     alternative and the only way to read an exact quarter off decades of line.
     ONE affordance for "there is more here" rather than two — a page with two
     kinds of toggle asks a reader to learn which is which before opening one. */
  .numbers,
  .method {
    margin-top: 8px;
  }
  .numbers > summary,
  .method > summary {
    font-family: var(--mono);
    font-size: var(--fs-micro);
    color: var(--real-ink);
    cursor: pointer;
    padding: 2px 0;
  }
  .numbers > summary:hover,
  .method > summary:hover {
    color: var(--ink);
  }
  /* Alone on their line, so under a thumb they grow their own box. */
  @media (pointer: coarse) {
    .numbers > summary,
    .method > summary {
      min-height: 44px;
      padding: 13px 0;
    }
  }
  .numbers .scroll {
    max-height: 22rem;
    overflow-y: auto;
    margin-top: 6px;
  }
  /* Every chart mark is `.plot-*`, and the prefix is a namespace rather than
     tidiness. Scoped styles reach every element in THIS component, and this
     file also carries the page's furniture — `.cap`, `.num`, `.scroll`,
     `.stat`. A mark that shared one of those names would take its rule and
     draw a chart that renders, looks plausible and is not the data. */
  .plot-bar {
    fill: var(--real);
  }
  /* The quarters that share the newest reading's place in the year. Marked in
     the SAME hue at less weight, never in a second colour: a different colour
     on this page means a different series, and these are the same one. What the
     tint says is "these are the comparable ones", which is a statement about
     the calendar and not about the market. */
  .plot-bar.season {
    fill: var(--real);
    opacity: 0.42;
  }
  .fig-table .flag {
    color: var(--muted);
    font-size: var(--fs-micro);
  }
  /* A tile's history. `height: auto` keeps the box 1:1 rather than stretching
     to the tile — a sparkline drawn with one axis scaled and the other not is
     the distortion `verify_render_strip.mjs` fails a chart for. */
  .spark {
    width: 108px;
    height: auto;
    display: block;
  }
  .spark .plot-line {
    stroke-width: 1.5;
  }
  /* A head that sorts its table is still its column's name, in the head's own
     type, with an arrow after it, and it is the whole cell to a thumb: 44px
     tall whatever the label wraps to (`docs/design.md` §"A thumb gets 44px"). */
  .fig-table th button.sort {
    display: flex;
    align-items: flex-end;
    gap: 4px;
    width: 100%;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
    text-align: inherit;
    cursor: pointer;
  }
  .fig-table th.num button.sort {
    justify-content: flex-end;
  }
  .fig-table th[aria-sort] button.sort {
    color: var(--ink);
  }
  .sort .dir {
    font-family: var(--mono);
    color: var(--muted);
  }
  .fig-table th[aria-sort] .sort .dir {
    color: var(--ink);
  }
  @media print {
    .sort .dir {
      display: none;
    }
  }
  /* Every head sits on the bottom of the head block, so each label is the line
     directly above the first city rather than three rows of air above it. */
  .fig-table.m2 thead th {
    vertical-align: bottom;
  }
  /* НСИ's two heads name the comparison as well as the measure and run to
     forty characters; at a figure's own width they stack six lines deep over
     a column of one-line cells. 6rem still fits all seven in the desk's
     measure, and the box scrolls on a phone either way. */
  .fig-table.m2 thead th.num {
    min-width: 6rem;
  }
  /* Seven columns are wider than a phone, and the caption over them is not a
     column: held to the box and to its left edge, it reads whole while the
     figures under it scroll, and it stops short of the 32px the box fades at
     its edge (`tokens.css`). A row stays one line tall for the same reason. */
  .scroll.m2 {
    container-type: inline-size;
  }
  .fig-table.m2 caption {
    position: sticky;
    left: 0;
    box-sizing: border-box;
    max-width: 100cqi;
    padding-right: 32px;
  }
  .fig-table.m2 td.ss {
    white-space: nowrap;
  }
</style>
