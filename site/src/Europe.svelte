<script>
  /**
   * `/evropa/`: Bulgaria among the 27 on six of Eurostat's figures.
   *
   * One sentence first, the price level and take-home pay as euros against the
   * EU's hundred, then a tile per figure, and under each tile's anchor every member
   * ranked with Bulgaria marked and the EU drawn. Every value is a cell of
   * `eu_compare.json` and every place is ours, which the page says once at
   * the top and each file says at its head. Which number feeds which figure is
   * `view/europe.js`; this decides where it goes and in which words.
   *
   * There is one control, the minimum wage's unit, and it only chooses
   * between two published columns.
   */
  import { onMount } from "svelte";
  import { lang, langHref } from "./lib/stores.js";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import TakeAway from "./lib/TakeAway.svelte";
  import WhenNext from "./lib/WhenNext.svelte";
  import DataLate from "./components/DataLate.svelte";
  import { COPY, t } from "./lib/content.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { readout } from "./lib/readout.js";
  import { eurostatFile } from "./lib/reuse.js";
  import { scrollCue } from "./lib/scrollCue.js";
  import { dataAge, dataNotice } from "./lib/view/freshness.js";
  import { statusLettersUsed } from "./lib/view/market.js";
  import {
    EU_AGGREGATE,
    EU_FIGURES,
    euFigureText,
    euPeriodText,
    europeView,
  } from "./lib/view/europe.js";
  import { euro, httpUrl, integer, number, ordinalDay } from "./lib/format.js";

  const { payloads = null, servedLang = null } = $props();

  // A number is written off the `lang` store, which has no `<html>` to read
  // in a Node build (`How.svelte` says why this is safe here).
  if (servedLang) lang.set(servedLang);

  // svelte-ignore state_referenced_locally
  let data = $state(payloads ?? {});
  // Which payloads are late is the reader's clock to decide, never the build's.
  let notice = $state(null);

  onMount(async () => {
    if (!payloads) data = await loadAll("europe");
    notice = dataNotice({ age: dataAge(data, payloadsFor("europe")), ready: true });
  });

  /** The minimum wage's column: euro as paid, or Eurostat's purchasing power. */
  let units = $state({ minimum_wage: "eur" });
  const view = $derived(europeView(data, units));
  const first = $derived(view.first);

  /**
   * What each section is called and what its column holds. The label is the
   * tile's and the file's; the column is the unit the table's figures are in;
   * `by` is what first place means, said wherever a place is printed.
   */
  const FIG = {
    price_level: {
      h2: { bg: "Колко струват нещата", en: "What things cost" },
      label: COPY.euFigPriceLevel,
      col: { eur: COPY.euColShareEu },
      by: COPY.euByPriceLevel,
    },
    net_earnings: {
      h2: { bg: "Заплатата на ръка", en: "Take-home pay" },
      label: COPY.euFigNetEarnings,
      col: { eur: COPY.euColEurYear },
      by: COPY.euByNetEarnings,
    },
    minimum_wage: {
      h2: { bg: "Минималната заплата", en: "The minimum wage" },
      label: COPY.euFigMinimumWage,
      col: { eur: COPY.euColEurMonth, pps: COPY.euColPpsMonth },
      by: COPY.euByMinimumWage,
    },
    inflation: {
      h2: { bg: "Инфлацията", en: "Inflation" },
      label: COPY.euFigInflation,
      col: { eur: COPY.euColRateYear },
      by: COPY.euByInflation,
    },
    unemployment: {
      h2: { bg: "Безработицата", en: "Unemployment" },
      label: COPY.euFigUnemployment,
      col: { eur: COPY.euColLabour },
      by: COPY.euByUnemployment,
    },
    gdp_per_head: {
      h2: { bg: "БВП на човек", en: "GDP per head" },
      label: COPY.euFigGdp,
      col: { eur: COPY.euColShareEu },
      by: COPY.euByGdp,
    },
  };

  /** A member by the name the tables give it; the EU's figure is Eurostat's own. */
  const geo = (code) =>
    code === EU_AGGREGATE ? COPY.geoEU : (COPY[`geo${code}`] ?? { bg: code, en: code });
  /** Members named in a sentence, in the reader's alphabet: «А, Б и В». */
  const names = (codes, l) => {
    const list = codes.map((c) => geo(c)[l]).sort((a, b) => a.localeCompare(b, l));
    if (list.length < 2) return list.join("");
    return `${list.slice(0, -1).join(", ")} ${l === "bg" ? "и" : "and"} ${list.at(-1)}`;
  };
  const fig = (r, v, l) => euFigureText(r.key, v, l, r.unit);
  /** «Евростат · tec00120 · 2025 г.», in the language of the half it is in. */
  const source = (l, ...parts) => [COPY.srcEurostat[l], ...parts].join(" · ");
  const when = (r, l) => euPeriodText(r.period, l);
  const place = (r, rank, l) => t(COPY.euPlace, l, { rank: ordinalDay(rank, l), of: r.of });
  /** Bulgaria's place with what first place is, for a tile, which has no sentence. */
  const placeBy = (r, l) =>
    t(COPY.euPlaceBy, l, { place: place(r, r.bg.rank, l), by: FIG[r.key].by[l] });

  // The box each ranking is drawn in: a hundred units across, one unit a row.
  // The rows are as tall as the text beside them rather than as the box is
  // wide, so the box is stretched to fit (`preserveAspectRatio="none"`), and
  // the only stroke in it is drawn at one pixel whatever the stretch.
  const W = 100;
  const xOf = (v, scale) => ((v - scale.min) / (scale.max - scale.min || 1)) * W;
  const barX = (v, scale) => Math.min(xOf(0, scale), xOf(v, scale));
  const barW = (v, scale) => Math.max(0.4, Math.abs(xOf(v, scale) - xOf(0, scale)));

  /** What `lib/readout.js` says on a row: the member, its figure and its place. */
  const reads = (r) => ({
    n: r.rows.length,
    kind: "row",
    start: r.bgIndex,
    hint: t(COPY.euReadoutHint, $lang),
    text: (i) => {
      const row = r.rows[i];
      return row
        ? `${geo(row.geo)[$lang]} · ${fig(r, row.value, $lang)} · ${place(r, row.rank, $lang)}`
        : "";
    },
  });

  const FLAG = { b: COPY.mktFlagB, e: COPY.mktFlagE, p: COPY.mktFlagP, d: COPY.mktFlagD };
  const flagsOf = (r) => statusLettersUsed(r.table.map((row) => ({ f: row.flag ?? "" })));

  // Each table as a file (`lib/reuse.js#eurostatFile`): the place is ours and
  // says so; the figure is Eurostat's cell as published.
  const PLACE = COPY.mktColRank;
  const CODE = { bg: "код", en: "code" };
  const fileOf = (r) =>
    eurostatFile(
      {
        file: `vyarno-eu-${r.anchor}${r.unit === "pps" ? "-pps" : ""}`,
        anchor: r.anchor,
        what: {
          bg: t(COPY.euFileWhat, "bg", { what: FIG[r.key].label.bg }),
          en: t(COPY.euFileWhat, "en", { what: FIG[r.key].label.en }),
        },
        period: { bg: when(r, "bg"), en: when(r, "en") },
        read: data.euCompare?.as_of,
        source: r.apiUrl,
        datasets: r.dataset,
        columns: [PLACE, CODE, COPY.mktColCountry, FIG[r.key].col[r.unit], COPY.mktColFlag],
        rows: (l) =>
          r.table.map((row) => [row.rank, row.geo, geo(row.geo)[l], row.value, row.flag]),
        ours: [PLACE],
      },
      "/evropa/"
    );
</script>

<!-- One figure's ranking: the names down the left, the bars, the figures down
     the right, and the EU's figure as a dashed rule across every row. The
     names and figures are HTML beside the box (`chart.css` says why). -->
{#snippet ranking(r)}
  {@const top = r.rows[0]}
  {@const bottom = r.rows.at(-1)}
  <figure class="chart rank">
    <div class="plot ranked" style="--n: {r.rows.length}" use:readout={reads(r)}>
      <ol class="names" aria-hidden="true">
        {#each r.rows as row (row.geo)}
          <li class:bgrow={row.geo === "BG"}>
            <span class="rk mono">{row.rank}</span>
            <span class="l-bg">{geo(row.geo).bg}</span>
            <span class="l-en">{geo(row.geo).en}</span>
          </li>
        {/each}
      </ol>
      <svg
        class="pane"
        viewBox="0 0 {W} {r.rows.length}"
        preserveAspectRatio="none"
        role="img"
        aria-label={t(COPY.euChart, $lang, {
          what: FIG[r.key].label[$lang],
          when: when(r, $lang),
          of: r.of,
          top: geo(top.geo)[$lang],
          topV: fig(r, top.value, $lang),
          bottom: geo(bottom.geo)[$lang],
          bottomV: fig(r, bottom.value, $lang),
          place: place(r, r.bg.rank, $lang),
          bgV: fig(r, r.bg.value, $lang),
        })}
      >
        <rect class="plot-band" x="0" y={r.bgIndex} width={W} height="1" />
        {#each r.rows as row, i (row.geo)}
          <rect
            class="plot-bar"
            class:bgbar={row.geo === "BG"}
            x={barX(row.value, r.scale)}
            y={i + 0.2}
            width={barW(row.value, r.scale)}
            height="0.6"
          >
            <title>{geo(row.geo)[$lang]}: {fig(r, row.value, $lang)}</title>
          </rect>
        {/each}
        <line
          class="plot-zero"
          x1={xOf(0, r.scale)}
          y1="0"
          x2={xOf(0, r.scale)}
          y2={r.rows.length}
        />
        {#if r.eu}
          <line
            class="plot-eu"
            x1={xOf(r.eu.value, r.scale)}
            y1="0"
            x2={xOf(r.eu.value, r.scale)}
            y2={r.rows.length}
          />
        {/if}
      </svg>
      <ol class="vals mono" aria-hidden="true">
        {#each r.rows as row (row.geo)}
          <li class:bgrow={row.geo === "BG"}>{fig(r, row.value, $lang)}</li>
        {/each}
      </ol>
    </div>
    <figcaption>
      <span class="key bgk">
        <span class="l-bg">{COPY.geoBG.bg}</span>
        <span class="l-en">{COPY.geoBG.en}</span>
      </span>
      {#if r.eu}
        <span class="key euk">
          <span class="l-bg">{COPY.geoEU.bg}: {fig(r, r.eu.value, "bg")}</span>
          <span class="l-en">{COPY.geoEU.en}: {fig(r, r.eu.value, "en")}</span>
        </span>
      {/if}
    </figcaption>
  </figure>
{/snippet}

<!-- The ranking's numbers as a table a reader opens, the EU placed where its
     figure falls and given no place; then Eurostat's notes on them. -->
{#snippet numbers(r)}
  {@const letters = flagsOf(r)}
  <details class="numbers">
    <summary>
      <span class="l-bg">{t(COPY.euOpenTable, "bg", { n: integer(r.of, "bg") })}</span>
      <span class="l-en">{t(COPY.euOpenTable, "en", { n: integer(r.of, "en") })}</span>
    </summary>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="scroll"
      use:scrollCue
      role="region"
      tabindex="0"
      aria-label={t(COPY.euTbl, $lang, { what: FIG[r.key].label[$lang] })}
    >
      <table class="fig-table">
        <thead>
          <tr>
            <th scope="col" class="num">
              <span class="l-bg">{PLACE.bg}</span>
              <span class="l-en">{PLACE.en}</span>
            </th>
            <th scope="col">
              <span class="l-bg">{COPY.mktColCountry.bg}</span>
              <span class="l-en">{COPY.mktColCountry.en}</span>
            </th>
            <th scope="col" class="num">
              <span class="l-bg">{FIG[r.key].col[r.unit].bg}</span>
              <span class="l-en">{FIG[r.key].col[r.unit].en}</span>
            </th>
            {#if letters.length}
              <th scope="col">
                <span class="l-bg">{COPY.mktColFlag.bg}</span>
                <span class="l-en">{COPY.mktColFlag.en}</span>
              </th>
            {/if}
          </tr>
        </thead>
        <tbody>
          {#each r.table as row (row.geo)}
            <tr class:mark={row.geo === "BG"} class:avg={row.rank === null}>
              <td class="num mono">{row.rank ?? "—"}</td>
              <th scope="row">
                <span class="l-bg">{geo(row.geo).bg}</span>
                <span class="l-en">{geo(row.geo).en}</span>
              </th>
              <td class="num mono">{fig(r, row.value, $lang)}</td>
              {#if letters.length}<td class="mono">{row.flag ?? ""}</td>{/if}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if letters.length}
      <p class="cap note">
        <span class="l-bg">
          {COPY.mktFlagsLead.bg}
          {letters.map((f) => FLAG[f].bg).join("; ")}.
        </span>
        <span class="l-en">
          {COPY.mktFlagsLead.en}
          {letters.map((f) => FLAG[f].en).join("; ")}.
        </span>
      </p>
    {/if}
  </details>
{/snippet}

<!-- The sentence a section opens on: Bulgaria's figure, the EU's, and where
     the figure puts Bulgaria, with what first place means, the members level
     with it, and why any member is not counted, beside the count it changes.
     GDP opens on what it is not, the reading a reader would otherwise bring. -->
{#snippet reading(r)}
  {@const v = (l) => fig(r, r.bg.value, l)}
  {@const eu = (l) => (r.eu ? fig(r, r.eu.value, l) : "")}
  {@const law = r.key === "minimum_wage" && r.unit === "eur" ? view.minimumWage : null}
  {@const one = (codes) => codes.length === 1}
  <p class="reading">
    <span class="l-bg">
      {#if r.key === "price_level"}
        През {when(r, "bg")} цените в България са <b>{v("bg")}</b> от средните за ЕС: каквото там
        струва 100&nbsp;€, тук струва около {euro(r.bg.value, "bg")}.
      {:else if r.key === "net_earnings"}
        През {when(r, "bg")} самотен човек без деца на средна заплата взима на ръка
        <b>{v("bg")}</b> за годината, при {eu("bg")} средно за ЕС.
      {:else if r.key === "minimum_wage"}
        От {when(r, "bg")} минималната брутна заплата в България е <b>{v("bg")}</b> на месец{r.unit ===
        "pps"
          ? ": в СПС една и съща сума купува едно и също във всяка държава"
          : ""}.
        {law ? `Евростат я дава в цели евро, а по закона е ${euro(law.law, "bg", 2)}.` : ""}
      {:else if r.key === "inflation"}
        Инфлацията за 12-те месеца до {when(r, "bg")} е <b>{v("bg")}</b> в България, при {eu("bg")}
        средно за ЕС.
      {:else if r.key === "unemployment"}
        През {when(r, "bg")} без работа са <b>{v("bg")}</b> от хората в България, които работят или
        търсят работа, при {eu("bg")} средно за ЕС.
      {:else}
        БВП на човек мери колко произвежда икономиката, а не колко получават хората. През {when(
          r,
          "bg"
        )} в България той е <b>{v("bg")}</b> от средния за ЕС, след като се изравнят цените.
      {/if}
      По {FIG[r.key].by.bg} България е на
      <b>{place(r, r.bg.rank, "bg")}</b>{#if r.ties.length}, заедно с {names(r.ties, "bg")}{/if}.
      {#if r.missing.length}
        {names(r.missing, "bg")}
        {one(r.missing) ? "не е в подредбата: няма" : "не са в подредбата: нямат"} число за {when(
          r,
          "bg"
        )}
      {/if}
      {#if r.excused.length}
        {names(r.excused, "bg")}
        {one(r.excused) ? "не е в подредбата: няма" : "не са в подредбата: нямат"} минимална заплата за
        цялата страна, там тя се договаря по отрасли.
      {/if}
      {#if r.key === "minimum_wage"}Евростат не изчислява средна минимална заплата за ЕС.{/if}
    </span>
    <span class="l-en">
      {#if r.key === "price_level"}
        In {when(r, "en")} prices in Bulgaria were <b>{v("en")}</b> of the EU average: what cost
        €100 there cost about {euro(r.bg.value, "en")} here.
      {:else if r.key === "net_earnings"}
        In {when(r, "en")} a single person without children on the average wage took home
        <b>{v("en")}</b> for the year, against {eu("en")} for the EU.
      {:else if r.key === "minimum_wage"}
        From {when(r, "en")} the gross minimum wage in Bulgaria is <b>{v("en")}</b> a month{r.unit ===
        "pps"
          ? ": in PPS one amount buys the same in every country"
          : ""}.
        {law ? `Eurostat give it in whole euro; the law sets ${euro(law.law, "en", 2)}.` : ""}
      {:else if r.key === "inflation"}
        Inflation over the 12 months to {when(r, "en")} was <b>{v("en")}</b> in Bulgaria, against
        {eu("en")} for the EU.
      {:else if r.key === "unemployment"}
        In {when(r, "en")} <b>{v("en")}</b> of the people in Bulgaria who work or are looking for
        work were out of work, against {eu("en")} for the EU.
      {:else}
        GDP per head measures what the economy produces, not what people receive. In {when(r, "en")}
        Bulgaria's was <b>{v("en")}</b> of the EU average, once prices are evened out.
      {/if}
      Ranked {FIG[r.key].by.en} first, Bulgaria comes
      <b>{place(r, r.bg.rank, "en")}</b>{#if r.ties.length}, level with {names(r.ties, "en")}{/if}.
      {#if r.missing.length}
        {names(r.missing, "en")}
        {one(r.missing) ? "is not ranked: it has" : "are not ranked: they have"} no figure for {when(
          r,
          "en"
        )}.
      {/if}
      {#if r.excused.length}
        {names(r.excused, "en")}
        {one(r.excused) ? "is not ranked: it has" : "are not ranked: they have"} no national minimum wage,
        as minimum pay there is agreed sector by sector.
      {/if}
      {#if r.key === "minimum_wage"}Eurostat compute no EU minimum wage.{/if}
    </span>
  </p>
{/snippet}

<SiteHeader page="/evropa/" tagline={COPY.euTagline} />

<main id="main" class="europe wrap">
  <h1>
    <span class="l-bg">България в ЕС</span>
    <span class="l-en">Bulgaria in the EU</span>
  </h1>

  <!-- The two figures a reader most asks this page for, each from its tile
       below. A bare share of the EU's says nothing to most readers, so each
       is said as euros out of the EU's 100 €, the published figure in
       brackets; each sentence opens on its own period where the two cubes'
       calendars part. -->
  {#if first.prices && first.pay}
    {@const level = (l) => euFigureText("price_level", first.prices.value, l)}
    {@const share = (l) => `${number(first.pay.value, 1, l)}%`}
    {@const pp = (l) => euPeriodText(first.prices.period, l)}
    {@const wp = (l) => euPeriodText(first.pay.period, l)}
    <p class="lead">
      <span class="l-bg">
        През {pp("bg")} каквото в ЕС струва средно 100&nbsp;€, в България струва около
        <b>{euro(first.prices.value, "bg")}</b>
        ({level("bg")}). {first.samePeriod ? "Където" : `През ${wp("bg")}, където`} човек на средна заплата
        в ЕС взима на ръка 100&nbsp;€, в България взима около
        <b>{euro(first.pay.value, "bg")}</b>
        ({share("bg")}).
      </span>
      <span class="l-en">
        In {pp("en")} what cost €100 on average in the EU cost about
        <b>{euro(first.prices.value, "en")}</b>
        in Bulgaria ({level("en")}). {first.samePeriod ? "Where" : `In ${wp("en")}, where`} a person on
        the average wage in the EU took home €100, one in Bulgaria took home about
        <b>{euro(first.pay.value, "en")}</b>
        ({share("en")}).
      </span>
    </p>
    <!-- The share is ours, so it is disclosed under the sentence that prints
         it, with the query that re-runs both of its halves. -->
    <p class="ours">
      <span class="l-bg">
        {number(first.pay.value, 1, "bg")}% е наша сметка: {euro(first.pay.bg, "bg")} на ръка за година
        в България, разделени на {euro(first.pay.eu, "bg")} за ЕС, двете от една таблица на Евростат.
        <a href={httpUrl(first.pay.apiUrl)} target="_blank" rel="noopener">провери</a>&nbsp;
        <a href="/legal/#sources">{COPY.oursMoreK.bg} →</a>
      </span>
      <span class="l-en">
        {number(first.pay.value, 1, "en")}% is our arithmetic: {euro(first.pay.bg, "en")} take-home for
        the year in Bulgaria, divided by {euro(first.pay.eu, "en")} for the EU, both from one Eurostat
        table.
        <a href={httpUrl(first.pay.apiUrl)} target="_blank" rel="noopener">check</a>&nbsp;
        <a href="{langHref('/legal/', 'en')}#sources">{COPY.oursMoreK.en} →</a>
      </span>
    </p>
  {/if}

  <DataLate {notice} inset />

  <!-- A tile per figure, each the way to its ranking further down. -->
  <ul class="tiles">
    {#each first.tiles as r (r.key)}
      <li>
        <a class="tile" href="#{r.anchor}">
          <span class="tl">
            <span class="l-bg">{FIG[r.key].label.bg}</span>
            <span class="l-en">{FIG[r.key].label.en}</span>
          </span>
          <span class="tv mono">{fig(r, r.bg.value, $lang)}</span>
          <span class="te">
            {#if r.eu}
              <span class="l-bg">{t(COPY.euEuTile, "bg", { v: fig(r, r.eu.value, "bg") })}</span>
              <span class="l-en">{t(COPY.euEuTile, "en", { v: fig(r, r.eu.value, "en") })}</span>
            {:else}
              <span class="l-bg">{COPY.euEuNone.bg}</span>
              <span class="l-en">{COPY.euEuNone.en}</span>
            {/if}
          </span>
          <span class="tp">
            <span class="l-bg">{placeBy(r, "bg")}</span>
            <span class="l-en">{placeBy(r, "en")}</span>
          </span>
          <span class="ts mono">
            <span class="l-bg">{source("bg", when(r, "bg"))}</span>
            <span class="l-en">{source("en", when(r, "en"))}</span>
          </span>
        </a>
      </li>
    {/each}
  </ul>
  <p class="ours">
    <span class="l-bg">
      Местата са наша подредба на числата на Евростат, от най-високото към най-ниското, и две
      еднакви числа делят място. Средното за ЕС е числото на Евростат за 27-те, а не наше, и не е в
      подредбата.
    </span>
    <span class="l-en">
      The places are our ordering of Eurostat's figures, highest to lowest, and two equal figures
      share a place. The EU figure is Eurostat's own for the 27, not ours, and it is not ranked.
    </span>
  </p>

  {#each EU_FIGURES as spec (spec.key)}
    {@const r = view.rankings[spec.key]}
    {#if r}
      {@const file = fileOf(r)}
      <section id={r.anchor}>
        <h2>
          <span class="l-bg">{FIG[r.key].h2.bg}</span>
          <span class="l-en">{FIG[r.key].h2.en}</span>
        </h2>
        {@render reading(r)}

        {#if r.key === "minimum_wage"}
          <div class="seg unit" role="group" aria-label={t(COPY.euUnitK, $lang)}>
            {#each [["eur", COPY.euUnitEur], ["pps", COPY.euUnitPps]] as [unit, label] (unit)}
              <button
                type="button"
                class="segbtn"
                aria-pressed={r.unit === unit}
                onclick={() => (units = { ...units, minimum_wage: unit })}
              >
                {t(label, $lang)}
              </button>
            {/each}
          </div>
        {/if}

        {@render ranking(r)}
        <p class="cap">
          <a href={httpUrl(r.apiUrl)} target="_blank" rel="noopener">
            <span class="l-bg">{source("bg", r.dataset, when(r, "bg"))}</span>
            <span class="l-en">{source("en", r.dataset, when(r, "en"))}</span>
          </a>
          <TakeAway file={file.file} csv={file.csv} cite={file.cite} />
          <WhenNext />
        </p>
        {@render numbers(r)}

        <details class="method" id="{r.anchor}-how">
          <summary>
            <span class="l-bg">{COPY.euWhatK.bg}</span>
            <span class="l-en">{COPY.euWhatK.en}</span>
          </summary>
          {#if r.key === "price_level"}
            <p>
              <span class="l-bg">
                Ценовото равнище сравнява цената на една и съща кошница от стоки и услуги, които
                домакинствата купуват, във всяка държава. Това е средно за цялата кошница: някои
                неща са по-близо до цените в ЕС, други по-далеч. Числото за последната година е
                оценка, която Евростат преразглежда, когато съберат цените за цялата година.
              </span>
              <span class="l-en">
                The price level compares the price of one basket of the goods and services
                households buy, country by country. It is an average over the whole basket: some
                things are closer to EU prices, others further off. The newest year is an estimate
                Eurostat revise once the whole year's prices are in.
              </span>
            </p>
          {:else if r.key === "net_earnings"}
            <p>
              <span class="l-bg">
                Евростат смята нетната заплата за един образец: самотен човек без деца, който взима
                средната заплата в своята държава, след данъка и осигуровките, които плаща сам. Това
                не е средната заплата на НСИ, която е бруто и е за всички работещи, и не е колкото
                взима едно домакинство. Затова тук числото е друго от това на
                <a href={langHref("/how/", $lang)}>страницата с числата</a>.
              </span>
              <span class="l-en">
                Eurostat work out take-home pay for one model case: a single person without children
                who earns their country's average wage, after the tax and contributions they pay
                themselves. It is not NSI's average wage, which is gross and covers everyone in
                work, and it is not what a household takes home. That is why the figure here differs
                from the one on <a href={langHref("/how/", $lang)}>the numbers page</a>.
              </span>
            </p>
            <p>
              <span class="l-bg">
                Евростат дава същата заплата и в стандарт на покупателната способност, но там за
                България излиза по-малко, отколкото в евро, обратното на всяка друга държава с цени
                под средните. Затова тук е само в евро.
              </span>
              <span class="l-en">
                Eurostat give the same pay in purchasing power standards too, but there Bulgaria's
                comes out lower than in euro, the opposite of every other member with prices under
                the average. So it is shown in euro only.
              </span>
            </p>
          {:else if r.key === "minimum_wage"}
            <p>
              <span class="l-bg">
                Евростат дава минималната заплата към 1 януари и към 1 юли, бруто, в цели евро.
                Стандартът на покупателната способност (СПС) я превръща по това колко струва
                кошницата на домакинствата във всяка държава, така че 1 СПС купува едно и също
                навсякъде; тези числа са изчислени (e).
              </span>
              <span class="l-en">
                Eurostat give the minimum wage as at 1 January and 1 July, gross, in whole euro. The
                purchasing power standard (PPS) converts it by what the household basket costs in
                each country, so 1 PPS buys the same everywhere; those figures are worked out (e).
              </span>
            </p>
            {#if view.minimumWage}
              <p>
                <span class="l-bg">
                  По закона минималната заплата от {euPeriodText(r.period, "bg")} е {euro(
                    view.minimumWage.law,
                    "bg",
                    2
                  )}, а Евростат я дава като {euro(view.minimumWage.eurostat, "bg")}.
                  <a href={langHref("/salary/", $lang)}>Колко остава на ръка от нея</a>
                </span>
                <span class="l-en">
                  By law the minimum wage from {euPeriodText(r.period, "en")} is {euro(
                    view.minimumWage.law,
                    "en",
                    2
                  )}, and Eurostat give it as {euro(view.minimumWage.eurostat, "en")}.
                  <a href={langHref("/salary/", $lang)}>What it leaves take-home</a>
                </span>
              </p>
            {/if}
          {:else if r.key === "inflation"}
            <p>
              <span class="l-bg">
                Колко са се променили цените спрямо същия месец година по-рано, по общите правила на
                ЕС (хармонизиран индекс на потребителските цени): същата таблица на Евростат, от
                която тръгва калкулаторът и която е на
                <a href="{langHref('/how/', $lang)}#inflation">страницата с числата</a>. Когато там
                вече има бърза предварителна оценка за следващия месец, тук остава последният месец,
                за който има число и за ЕС.
              </span>
              <span class="l-en">
                How much prices changed against the same month a year earlier, by the EU's common
                rules (the harmonised index of consumer prices): the Eurostat table the calculator
                starts from and <a href="{langHref('/how/', $lang)}#inflation">the numbers page</a>
                shows. When there is already a quick early estimate for the next month there, this stays
                on the latest month with a figure for the EU too.
              </span>
            </p>
          {:else if r.key === "unemployment"}
            <p>
              <span class="l-bg">
                Безработните като дял от работната сила: всички на 15 до 74 години, които работят
                или търсят работа. Сезонните колебания от месец на месец са извадени. Серията е
                същата като на <a href="{langHref('/how/', $lang)}#work">страницата с числата</a>,
                но тук е последният месец, за който Евростат има число и за България, и за ЕС, така
                че там може да има по-нов месец.
              </span>
              <span class="l-en">
                The unemployed as a share of the labour force: everyone aged 15 to 74 who works or
                is looking for work. The seasonal swings from month to month are taken out. The
                series is the one on <a href="{langHref('/how/', $lang)}#work">the numbers page</a>,
                but this is the latest month Eurostat have a figure for both Bulgaria and the EU, so
                the series there may have a newer month.
              </span>
            </p>
          {:else}
            <p>
              <span class="l-bg">
                Брутният вътрешен продукт на човек, в стандарт на покупателната способност, така че
                разликите в цените не се броят. Средното за ЕС е 100.
              </span>
              <span class="l-en">
                Gross domestic product per head, in purchasing power standards, so differences in
                prices are taken out. The EU average is 100.
              </span>
            </p>
          {/if}
        </details>
      </section>
    {/if}
  {/each}

  <nav class="onward" aria-label={t(COPY.euOnwardK, $lang)}>
    <p>
      <a class="tap" href={langHref("/how/", $lang)}>
        <span class="l-bg">Числата за България поотделно →</span>
        <span class="l-en">Bulgaria's own figures →</span>
      </a>
      <span class="sub">
        <span class="l-bg">инфлация, заплати, данъци и безработица, с историята им</span>
        <span class="l-en">inflation, pay, tax and unemployment, with their history</span>
      </span>
    </p>
    <p>
      <a class="tap" href="{langHref('/market/', $lang)}#eu">
        <span class="l-bg">Цените на жилищата в ЕС →</span>
        <span class="l-en">House prices across the EU →</span>
      </a>
      <span class="sub">
        <span class="l-bg">как се менят у нас и в другите 26</span>
        <span class="l-en">how they move here and in the other 26</span>
      </span>
    </p>
  </nav>
</main>

<SiteFooter page="europe" />

<style>
  main.europe {
    padding-block: 30px 10px;
    max-width: var(--col-box);
    /* The skip link's target, clear of the stuck masthead (`How.svelte`). */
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
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  p {
    margin: 12px 0 0;
    max-width: var(--measure);
    font-size: var(--fs-lead);
    line-height: 1.62;
    color: var(--ink-2);
  }
  .lead {
    color: var(--ink);
  }
  /* No `nowrap`: «27-мо място от 27» at 200% text is wider than a 320px
     phone, and every figure already holds its unit with a no-break space. */
  .lead b,
  .reading b {
    font-weight: 600;
  }
  /* The sentence a section opens on, `/how/`'s mark for it. */
  .reading {
    margin-top: 4px;
    padding-left: 12px;
    border-left: 2px solid var(--real);
    color: var(--ink);
  }
  /* A figure of ours, disclosed under it in the accent `/how/` uses for it. */
  .ours {
    margin-top: 10px;
    padding-left: 10px;
    border-left: 2px solid var(--erode);
    font-size: var(--fs-meta);
  }
  .cap {
    margin-top: 6px;
    max-width: none;
    font-family: var(--mono);
    font-size: var(--fs-micro);
    color: var(--muted);
  }
  .cap.note {
    max-width: var(--measure);
    font-family: inherit;
    font-size: var(--fs-meta);
    line-height: 1.55;
  }
  .cap a,
  .ours a,
  .method a,
  .onward a {
    color: var(--real-ink);
    text-decoration: none;
    border-bottom: 1px solid var(--real-soft);
  }
  .cap a:hover,
  .ours a:hover,
  .method a:hover,
  .onward a:hover {
    border-bottom-color: var(--real);
  }

  /* The six tiles: two across on a phone, three at the page's width, so six
     fill their rows. A third of the row is the floor that stops a fourth;
     9.5rem the one that drops to one across at 200% text. Each is a link to
     its ranking, so the whole tile is the target. */
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, max(9.5rem, 28%)), 1fr));
    gap: 14px 18px;
    margin: 18px 0 0;
    padding: 0;
    list-style: none;
  }
  .tiles li {
    display: flex;
  }
  .tile {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
    border-top: 2px solid var(--ink);
    padding-top: 10px;
    color: var(--ink);
    text-decoration: none;
  }
  .tile:hover .tl {
    color: var(--real-ink);
  }
  .tl {
    font-size: var(--fs-meta);
    line-height: 1.35;
    color: var(--ink-2);
  }
  .tv {
    margin-top: 6px;
    font-size: var(--fs-figure);
    font-weight: 600;
    letter-spacing: -0.025em;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
  .te,
  .tp {
    margin-top: 6px;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .tp {
    margin-top: 2px;
    color: var(--real-ink);
    font-weight: 600;
  }
  /* Pinned to the foot, so the captions line up across a row. */
  .ts {
    margin-top: auto;
    padding-top: 8px;
    font-size: var(--fs-micro);
    color: var(--muted);
  }

  /* The minimum wage's unit, the page's one control: `/salary/`'s month or
     year pair (`card.css`), since both decide what every figure under it is in. */
  .unit {
    margin-top: 14px;
  }

  /* A ranking: names, box, figures, one row each, the row as tall as its
     text. The figures' column closes where the box would be too narrow to
     read a bar in; the readout and the table carry them then. */
  .rank {
    container-type: inline-size;
    --row: 1.5rem;
  }
  .plot.ranked {
    grid-template-columns: auto minmax(0, 1fr) auto;
  }
  .rank svg.pane {
    height: calc(var(--n) * var(--row));
  }
  .names,
  .vals {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .names li,
  .vals li {
    height: var(--row);
    line-height: var(--row);
    white-space: nowrap;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .names li {
    text-align: right;
  }
  .vals {
    grid-column: 3;
  }
  .vals li {
    font-size: var(--fs-fine);
    text-align: right;
  }
  .rk {
    display: inline-block;
    min-width: 2ch;
    margin-right: 6px;
    font-size: var(--fs-micro);
    color: var(--muted);
  }
  .names li.bgrow,
  .vals li.bgrow {
    font-weight: 600;
    color: var(--real-ink);
  }
  @container (max-width: 18rem) {
    .plot.ranked {
      grid-template-columns: auto minmax(0, 1fr);
    }
    .vals {
      display: none;
    }
  }
  .plot-bar {
    fill: var(--muted);
  }
  .bgbar {
    fill: var(--real);
  }
  .plot-band {
    fill: var(--real-soft);
  }
  .plot-zero,
  .plot-eu {
    stroke: var(--ink);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }
  .plot-eu {
    stroke-dasharray: 4 3;
  }
  .key::before {
    content: "";
    display: inline-block;
    margin-right: 5px;
    vertical-align: -1px;
  }
  .bgk::before {
    width: 14px;
    height: 9px;
    background: var(--real);
  }
  .euk::before {
    width: 0;
    height: 11px;
    border-left: 1px dashed var(--ink);
  }

  /* A figure's numbers and its method, one kind of toggle, as on `/how/`. */
  .numbers {
    margin-top: 8px;
  }
  .numbers .scroll {
    max-height: 22rem;
    overflow-y: auto;
    margin-top: 6px;
  }
  .method {
    margin-top: 10px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  .numbers > summary,
  .method > summary {
    font-family: var(--mono);
    font-size: var(--fs-small);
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
  .method > p {
    font-size: var(--fs-meta);
    line-height: 1.6;
  }
  .fig-table thead th {
    font-weight: 600;
    color: var(--muted);
    font-size: var(--fs-micro);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .fig-table tr.mark th,
  .fig-table tr.mark td {
    font-weight: 600;
    color: var(--real-ink);
    background: var(--real-soft);
  }
  .fig-table tr.avg th,
  .fig-table tr.avg td {
    color: var(--muted);
    font-style: italic;
  }

  .onward {
    margin: 34px 0 0;
    font-family: var(--mono);
    font-size: var(--fs-small);
  }
  .onward a {
    display: inline-block;
  }
  .onward p {
    margin: 0 0 12px;
    font-family: inherit;
    font-size: inherit;
  }
  .onward .sub {
    display: block;
    margin-top: 2px;
    color: var(--muted);
    font-size: var(--fs-micro);
    line-height: 1.45;
  }
</style>
