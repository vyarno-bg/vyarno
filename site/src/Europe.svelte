<script>
  /**
   * `/evropa/`: Bulgaria among the 27 on six of Eurostat's figures.
   *
   * One sentence and its picture first, what costs 100 € in the EU and what a
   * hundred of take-home pay there is here; then Bulgaria beside one country of
   * the reader's choosing on all six; then every country ranked, each under a
   * heading that says where Bulgaria came. Every value is a cell of
   * `eu_compare.json` and the order is ours. Which number feeds which figure is
   * `view/europe.js`; this decides where it goes and in which words.
   */
  import { onMount } from "svelte";
  import { lang, langHref } from "./lib/stores.js";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import TakeAway from "./lib/TakeAway.svelte";
  import DataLate from "./components/DataLate.svelte";
  import { COPY, t } from "./lib/content.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { readout } from "./lib/readout.js";
  import { eurostatFile } from "./lib/reuse.js";
  import { scrollCue } from "./lib/scrollCue.js";
  import { dataAge, dataNotice, sofiaDay } from "./lib/view/freshness.js";
  import { statusLettersUsed } from "./lib/view/market.js";
  import {
    EU_AGGREGATE,
    EU_FIGURES,
    EU_FIRST_ASKED,
    euFigureText,
    euGeo as geo,
    euNames as names,
    euOthers,
    euPeriodText,
    euSideBySide,
    euStandingText,
    europeView,
  } from "./lib/view/europe.js";
  import { dateLong, euro, httpUrl, integer, number } from "./lib/format.js";

  const { payloads = null, servedLang = null } = $props();

  // A number is written off the `lang` store, which has no `<html>` to read
  // in a Node build (`How.svelte` says why this is safe here).
  if (servedLang) lang.set(servedLang);

  // svelte-ignore state_referenced_locally
  let data = $state(payloads ?? {});
  // Which payloads are late is the reader's clock to decide, never the build's.
  let notice = $state(null);
  // Which minimum wage is the newer one is, too.
  let today = $state("");

  onMount(async () => {
    today = sofiaDay(Date.now());
    if (!payloads) data = await loadAll("europe");
    notice = dataNotice({ age: dataAge(data, payloadsFor("europe")), ready: true });
  });

  /** The minimum wage's column: euro as paid, or Eurostat's purchasing power. */
  let units = $state({ minimum_wage: "eur" });
  const view = $derived(europeView(data, units, today));
  const first = $derived(view.first);

  // Nobody is chosen until the reader chooses, and the bars say «Пример» until
  // then: a comparison drawn over nothing shows no one what it is for. The
  // example's button is pressed, because its country is the one drawn.
  let picked = $state("");
  const other = $derived(picked || EU_FIRST_ASKED[0]);
  const besides = $derived(euSideBySide(data.euCompare, other));

  /**
   * How each figure is named: `label` over its bars and in its chart's name,
   * `file` where a table that leaves the page needs a plainer one, `axis` for
   * what a ranking's bars are, `col` for the table's unit.
   */
  const FIG = {
    price_level: {
      label: COPY.euFigPriceLevel,
      file: { bg: "Цени спрямо средните за ЕС", en: "Prices against the EU average" },
      axis: { eur: COPY.euAxisPriceLevel },
      col: { eur: COPY.euColShareEu },
    },
    net_earnings: {
      label: COPY.euFigNetEarnings,
      axis: { eur: COPY.euAxisNetEarnings },
      col: { eur: COPY.euColEurYear },
    },
    minimum_wage: {
      label: COPY.euFigMinimumWage,
      axis: { eur: COPY.euAxisMinimumWage, pps: COPY.euAxisMinimumPps },
      col: { eur: COPY.euColEurMonth, pps: COPY.euColPpsMonth },
    },
    inflation: {
      label: COPY.euFigInflation,
      axis: { eur: COPY.euAxisInflation },
      col: { eur: COPY.euColRateYear },
    },
    unemployment: {
      label: COPY.euFigUnemployment,
      axis: { eur: COPY.euAxisUnemployment },
      col: { eur: COPY.euColLabour },
    },
    gdp_per_head: {
      label: COPY.euFigGdp,
      axis: { eur: COPY.euAxisGdp },
      col: { eur: COPY.euColShareEu },
    },
  };
  const named = (key) => FIG[key].file ?? FIG[key].label;

  const fig = (r, v, l) => euFigureText(r.key, v, l, r.unit);
  /** What stands at the end of a bar: money for the prices, which are of 100 €. */
  const barText = (f, row, l) => {
    if (row.value === null) {
      if (row.geo === EU_AGGREGATE) return COPY.euNoAverage[l];
      return (f.excused ? COPY.euNoMinimum : COPY.euNoFigure)[l];
    }
    return f.key === "price_level" ? euro(row.value, l) : euFigureText(f.key, row.value, l);
  };
  /** «Евростат, 2025 г.»: whose it is and for when. The dataset is in the link. */
  const source = (period, l) => `${COPY.srcEurostat[l]}, ${euPeriodText(period, l)}`;
  const when = (r, l) => euPeriodText(r.period, l);

  /** The page's picture: a hundred in the EU, and what stands for it here. */
  const HUNDRED = [
    ["prices", { bg: "Едни и същи покупки", en: "The same shopping" }],
    ["pay", { bg: "Средна заплата на ръка", en: "Average take-home pay" }],
  ];

  // The box each ranking is drawn in: a hundred units across, one unit a row.
  // The rows are as tall as the text beside them rather than as the box is
  // wide, so the box is stretched to fit (`preserveAspectRatio="none"`), and
  // the only stroke in it is drawn at one pixel whatever the stretch.
  const W = 100;
  const xOf = (v, scale) => ((v - scale.min) / (scale.max - scale.min || 1)) * W;
  const barX = (v, scale) => Math.min(xOf(0, scale), xOf(v, scale));
  const barW = (v, scale) => Math.max(0.4, Math.abs(xOf(v, scale) - xOf(0, scale)));

  /** What `lib/readout.js` says on a row: that country's figure, and Bulgaria's by it. */
  const reads = (r) => ({
    n: r.rows.length,
    kind: "row",
    start: r.bgIndex,
    hint: t(COPY.euReadoutHint, $lang),
    text: (i) => {
      const row = r.rows[i];
      if (!row) return "";
      const said = `${geo(row.geo)[$lang]} · ${fig(r, row.value, $lang)}`;
      return row.geo === "BG"
        ? said
        : `${said} · ${COPY.geoBG[$lang]}: ${fig(r, r.bg.value, $lang)}`;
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
          bg: t(COPY.euFileWhat, "bg", { what: named(r.key).bg }),
          en: t(COPY.euFileWhat, "en", { what: named(r.key).en }),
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

<!-- One bar with whose it is before it and its figure after it: the page's
     picture and the comparison are both rows of these. -->
{#snippet bar(who, width, said, tone = "")}
  <li class="bar {tone}">
    <span class="who">
      <span class="l-bg">{who.bg}</span>
      <span class="l-en">{who.en}</span>
    </span>
    <span class="rail" aria-hidden="true"><i style="width: {width}%"></i></span>
    <span class="said">{said}</span>
  </li>
{/snippet}

<!-- A heading on a phone broke «най-ниската» and «22-те» at their hyphens. -->
{#snippet whole(text)}
  {#each text.split(" ") as word, i (i)}
    {i ? " " : ""}{#if word.includes("-")}<span class="nb">{word}</span>{:else}{word}{/if}
  {/each}
{/snippet}

<!-- One figure's ranking: the names down the left, the bars, the figures down
     the right, and the EU's figure as a dashed rule across every row. The
     names and figures are HTML beside the box (`chart.css` says why). -->
{#snippet ranking(r)}
  {@const top = r.rows[0]}
  {@const bottom = r.rows.at(-1)}
  <figure class="chart rank">
    <p class="axis">
      <span class="l-bg">{FIG[r.key].axis[r.unit].bg}</span>
      <span class="l-en">{FIG[r.key].axis[r.unit].en}</span>
    </p>
    <div class="plot ranked" style="--n: {r.rows.length}" use:readout={reads(r)}>
      <ol class="names" aria-hidden="true">
        {#each r.rows as row (row.geo)}
          <li class:bgrow={row.geo === "BG"} class:withrow={row.geo === picked}>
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
          what: named(r.key)[$lang],
          when: when(r, $lang),
          of: r.of,
          top: geo(top.geo)[$lang],
          topV: fig(r, top.value, $lang),
          bottom: geo(bottom.geo)[$lang],
          bottomV: fig(r, bottom.value, $lang),
          place: euStandingText(r, $lang),
          bgV: fig(r, r.bg.value, $lang),
        })}
      >
        <rect class="plot-band" x="0" y={r.bgIndex} width={W} height="1" />
        {#each r.rows as row, i (row.geo)}
          <rect
            class="plot-bar"
            class:bgbar={row.geo === "BG"}
            class:withbar={row.geo === picked}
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
          {@const x = xOf(r.eu.value, r.scale)}
          <line class="plot-eu bed" x1={x} y1="0" x2={x} y2={r.rows.length} />
          <line class="plot-eu" x1={x} y1="0" x2={x} y2={r.rows.length} />
        {/if}
      </svg>
      <ol class="vals mono" aria-hidden="true">
        {#each r.rows as row (row.geo)}
          <li class:bgrow={row.geo === "BG"} class:withrow={row.geo === picked}>
            {r.unit === "pps" ? integer(row.value, $lang) : fig(r, row.value, $lang)}
          </li>
        {/each}
      </ol>
    </div>
    {#if r.eu}
      <figcaption>
        <span class="key euk">
          <span class="l-bg">{COPY.geoEU.bg}: {fig(r, r.eu.value, "bg")}</span>
          <span class="l-en">{COPY.geoEU.en}: {fig(r, r.eu.value, "en")}</span>
        </span>
      </figcaption>
    {/if}
  </figure>
{/snippet}

<!-- What a heading leaves to say: Bulgaria's figure in words somebody could
     repeat, the EU's beside it, and why any country is not in the list. GDP
     opens on what it is, since the abbreviation says nothing. -->
{#snippet reading(r)}
  {@const v = (l) => fig(r, r.bg.value, l)}
  {@const eu = (l) => (r.eu ? fig(r, r.eu.value, l) : "")}
  {@const since = r.key === "minimum_wage" && r.unit === "eur" ? view.minimumWage : null}
  {@const newer = (l) => euro(since.wage, l, Number.isInteger(since.wage) ? 0 : 2)}
  {@const one = (codes) => codes.length === 1}
  {@const top = r.rows[0]}
  <p class="reading">
    <span class="l-bg">
      {#if r.key === "price_level"}
        {geo(top.geo).bg} е най-скъпа: каквото там струва {euro(top.value, "bg")}, в България струва
        около <b>{euro(r.bg.value, "bg")}</b>.
      {:else if r.key === "net_earnings"}
        В България човек със средна заплата и без деца взима <b>{v("bg")}</b> на ръка за цяла
        година. Средно в ЕС са {eu("bg")}. Държавната администрация, училищата и болниците не са
        включени.
      {:else if r.key === "minimum_wage" && r.unit === "pps"}
        С минималната заплата в България се купува толкова, колкото с <b>
          {euro(r.bg.value, "bg")}
        </b>
        при средните цени в ЕС. Така са сметнати числата за всяка държава.
      {:else if r.key === "minimum_wage"}
        <b>{v("bg")}</b> на месец преди данъка и осигуровките, към {when(r, "bg")}
        {since ? `От ${dateLong(since.from, "bg")} е ${newer("bg")}.` : ""}
      {:else if r.key === "inflation"}
        За 12 месеца, до {when(r, "bg")}, цените в България {r.bg.value < 0
          ? "паднаха"
          : "се вдигнаха"} с <b>{fig(r, Math.abs(r.bg.value), "bg")}</b>. Средно в ЕС: {eu("bg")}.
      {:else if r.key === "unemployment"}
        През {when(r, "bg")} без работа са <b>{v("bg")}</b> от хората, които работят или търсят
        работа. Средно в ЕС: {eu("bg")}.
      {:else}
        БВП на човек показва колко произвежда страната за година, разделено на всички хора в нея, а
        не колко взима всеки от тях. В България е <b>{v("bg")}</b> от средното за ЕС.
      {/if}
      {#if r.missing.length}
        За {names(r.missing, "bg")} още няма число.
      {/if}
      {#if r.excused.length}
        {names(r.excused, "bg")}
        {one(r.excused) ? "няма" : "нямат"} минимална заплата за цялата страна.
      {/if}
    </span>
    <span class="l-en">
      {#if r.key === "price_level"}
        {geo(top.geo).en} is the most expensive: what costs {euro(top.value, "en")} there costs about
        <b>{euro(r.bg.value, "en")}</b> in Bulgaria.
      {:else if r.key === "net_earnings"}
        In Bulgaria, a person without children on the average wage takes home <b>{v("en")}</b> for a
        whole year. The EU average is {eu("en")}. Public administration, schools and hospitals are
        not included.
      {:else if r.key === "minimum_wage" && r.unit === "pps"}
        Bulgaria's minimum wage buys as much as <b>{euro(r.bg.value, "en")}</b> would at average EU prices.
        Every country here is worked out that way.
      {:else if r.key === "minimum_wage"}
        <b>{v("en")}</b> a month before tax and contributions, as of {when(r, "en")}.
        {since ? `From ${dateLong(since.from, "en")} it is ${newer("en")}.` : ""}
      {:else if r.key === "inflation"}
        In the 12 months to {when(r, "en")} prices in Bulgaria {r.bg.value < 0 ? "fell" : "rose"} by
        <b>{fig(r, Math.abs(r.bg.value), "en")}</b>. The EU average: {eu("en")}.
      {:else if r.key === "unemployment"}
        In {when(r, "en")}, <b>{v("en")}</b> of the people working or looking for work were out of
        work. The EU average: {eu("en")}.
      {:else}
        GDP per person is what the country produces in a year divided by everyone in it, not what
        people earn. In Bulgaria it is <b>{v("en")}</b> of the EU average.
      {/if}
      {#if r.missing.length}
        There is no figure yet for {names(r.missing, "en")}.
      {/if}
      {#if r.excused.length}
        {names(r.excused, "en")}
        {one(r.excused) ? "has" : "have"} no national minimum wage.
      {/if}
    </span>
  </p>
{/snippet}

<!-- The numbers as a table, the EU placed where its figure falls and given no
     place, then Eurostat's notes on them and the table as a file. -->
{#snippet numbers(r)}
  {@const letters = flagsOf(r)}
  {@const file = fileOf(r)}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    class="scroll"
    use:scrollCue
    role="region"
    tabindex="0"
    aria-label={t(COPY.euTbl, $lang, { what: named(r.key)[$lang] })}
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
  <p class="cap note">
    <a href={httpUrl(r.sourceUrl ?? r.apiUrl)} target="_blank" rel="noopener">
      <span class="l-bg">{source(r.period, "bg")}</span>
      <span class="l-en">{source(r.period, "en")}</span>
    </a>
    <TakeAway file={file.file} csv={file.csv} cite={file.cite} />
  </p>
  <p class="cap note">
    <span class="l-bg">
      Подредбата е наша, от най-високото към най-ниското. Държавите с еднакво число са на едно и
      също място.{#if r.eu}
        Средното за ЕС го смята Евростат.{/if}
      {#if letters.length}
        {COPY.mktFlagsLead.bg}
        {letters.map((f) => FLAG[f].bg).join("; ")}.
      {/if}
    </span>
    <span class="l-en">
      The order is ours, highest to lowest; equal figures share a place.{#if r.eu}
        The EU average is Eurostat's own.{/if}
      {#if letters.length}
        {COPY.mktFlagsLead.en}
        {letters.map((f) => FLAG[f].en).join("; ")}.
      {/if}
    </span>
  </p>
{/snippet}

<SiteHeader page="/evropa/" tagline={COPY.euTagline} />

<main id="main" class="europe wrap">
  <!-- The two figures a reader most asks this page for. A share of the EU's
       says nothing to most people, so each is money out of 100 €, said once
       and drawn once; the exact shares and the division that is ours are one
       tap under it. Each sentence dates itself where the two calendars part. -->
  {#if first.prices && first.pay}
    {@const level = (l) => euFigureText("price_level", first.prices.value, l)}
    {@const share = (l) => `${number(first.pay.value, 1, l)}%`}
    {@const pp = (l) => euPeriodText(first.prices.period, l)}
    {@const wp = (l) => euPeriodText(first.pay.period, l)}
    {@const here = { prices: first.prices.value, pay: first.pay.value }}
    <div class="pair opening">
      <div>
        <h1>
          <span class="l-bg">Къде сме спрямо Европа?</span>
          <span class="l-en">Where does Bulgaria stand in Europe?</span>
        </h1>
        <p class="lead">
          <span class="l-bg">
            За каквото в ЕС плащат средно 100&nbsp;€, в България плащаме около
            <b>{euro(first.prices.value, "bg")}</b>. А на всеки 100&nbsp;€ заплата, които в ЕС
            взимат средно на ръка, в България взимаме около <b>{euro(first.pay.value, "bg")}</b>.
          </span>
          <span class="l-en">
            What costs €100 on average in the EU costs about
            <b>{euro(first.prices.value, "en")}</b> in Bulgaria. For every €100 of average take-home
            pay in the EU, the average in Bulgaria is about <b>{euro(first.pay.value, "en")}</b>.
          </span>
        </p>
      </div>
      <figure class="hundred">
        {#each HUNDRED as [key, title] (key)}
          <div>
            <p class="axis">
              <span class="l-bg">{title.bg}</span>
              <span class="l-en">{title.en}</span>
            </p>
            <ul class="bars">
              {@render bar(COPY.euShortEu, 100, euro(100, $lang), "eu")}
              {@render bar(COPY.geoBG, here[key], euro(here[key], $lang), "bg")}
            </ul>
          </div>
        {/each}
        <details class="method" id="opening-how">
          <summary class="disclose">
            <span class="dc-caret" aria-hidden="true">›</span>
            <!-- The exact shares are in the open: the tile that led here says the
                 first of them (`verify_render_nav.mjs`). -->
            <span class="l-bg">
              Точните числа: {level("bg")} и {share("bg")} от средното в ЕС ({source(
                first.prices.period,
                "bg"
              )})
            </span>
            <span class="l-en">
              The exact figures: {level("en")} and {share("en")} of the EU average ({source(
                first.prices.period,
                "en"
              )})
            </span>
          </summary>
          <p>
            <span class="l-bg">
              Цените в България през {pp("bg")} са {level("bg")} от средните за ЕС, така ги е сметнал
              Евростат. Процента за заплатата сметнахме ние: {euro(first.pay.bg, "bg")} на ръка в България
              за {wp("bg")}, разделени на {euro(first.pay.eu, "bg")} за ЕС, правят {share("bg")}.
              <a href={httpUrl(first.pay.apiUrl)} target="_blank" rel="noopener">Двете заплати</a>
              са от една и съща таблица на Евростат.
              <a href="/legal/#sources">{COPY.oursMoreK.bg} →</a>
            </span>
            <span class="l-en">
              Prices in Bulgaria in {pp("en")} were {level("en")} of the EU average; Eurostat works that
              out. The pay is our calculation: {euro(first.pay.bg, "en")} take-home for {wp("en")} in
              Bulgaria, divided by {euro(first.pay.eu, "en")} for the EU, makes {share("en")}.
              <a href={httpUrl(first.pay.apiUrl)} target="_blank" rel="noopener">Both figures</a>
              are from one Eurostat table.
              <a href="{langHref('/legal/', 'en')}#sources">{COPY.oursMoreK.en} →</a>
            </span>
          </p>
        </details>
      </figure>
    </div>
  {:else}
    <h1>
      <span class="l-bg">Къде сме спрямо Европа?</span>
      <span class="l-en">Where does Bulgaria stand in Europe?</span>
    </h1>
  {/if}

  <DataLate {notice} inset />

  <!-- Bulgaria, one country the reader picks, and the EU, on all six at once.
       Each heading is the way to that figure's own ranking below. -->
  {#if besides.length}
    <div class="with" id="with">
      <div class="ask">
        <h2>
          <span class="l-bg">{COPY.euWithK.bg}</span>
          <span class="l-en">{COPY.euWithK.en}</span>
        </h2>
        <div class="pick">
          <div class="seg" role="group" aria-label={t(COPY.euWithK, $lang)}>
            {#each EU_FIRST_ASKED as code (code)}
              <button
                type="button"
                class="segbtn"
                aria-pressed={other === code}
                onclick={() => (picked = code)}
              >
                {geo(code)[$lang]}
              </button>
            {/each}
          </div>
          <span class="any">
            <select bind:value={picked} aria-label={t(COPY.euWithPick, $lang)}>
              <option value="">{t(COPY.euWithPick, $lang)}</option>
              {#each euOthers(data.euCompare, $lang) as code (code)}
                <option value={code}>{geo(code)[$lang]}</option>
              {/each}
            </select>
          </span>
        </div>
        {#if !picked}
          <p class="eg">
            <span class="l-bg">{t(COPY.euWithExample, "bg", { name: geo(other).bg })}</span>
            <span class="l-en">{t(COPY.euWithExample, "en", { name: geo(other).en })}</span>
          </p>
        {/if}
        <!-- The bars redraw in silence; this is their figures, said once. -->
        <p class="vh" aria-live="polite">
          {#if picked}
            {geo(picked)[$lang]}: {besides
              .map((f) => `${FIG[f.key].label[$lang]} ${barText(f, f.rows[1], $lang)}`)
              .join(", ")}
          {/if}
        </p>
      </div>
      <ul class="tiles">
        {#each besides as f (f.key)}
          <li>
            <a class="tile" href="#{f.anchor}">
              <span class="l-bg">{FIG[f.key].label.bg}</span>
              <span class="l-en">{FIG[f.key].label.en}</span>
            </a>
            <ul class="bars">
              {#each f.rows as row (row.geo)}
                {@render bar(
                  row.geo === EU_AGGREGATE ? COPY.euShortEu : geo(row.geo),
                  row.bar,
                  barText(f, row, $lang),
                  row.geo === "BG" ? "bg" : row.geo === EU_AGGREGATE ? "eu" : "other"
                )}
              {/each}
            </ul>
            <p class="ts mono">
              <span class="l-bg">{source(f.period, "bg")}</span>
              <span class="l-en">{source(f.period, "en")}</span>
            </p>
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  <div class="pair ranks">
    {#each EU_FIGURES as spec (spec.key)}
      {@const r = view.rankings[spec.key]}
      {#if r}
        <section id={r.anchor}>
          <div class="said-first">
            <h2>
              <span class="l-bg">{@render whole(euStandingText(r, "bg"))}</span>
              <span class="l-en">{@render whole(euStandingText(r, "en"))}</span>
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
          </div>

          <div class="listed">
            <details class="all">
              <summary class="disclose">
                <span class="dc-caret" aria-hidden="true">›</span>
                <span class="l-bg">{t(COPY.euOpenAll, "bg", { n: integer(r.of, "bg") })}</span>
                <span class="l-en">{t(COPY.euOpenAll, "en", { n: integer(r.of, "en") })}</span>
              </summary>
              {@render ranking(r)}
            </details>

            <p class="cap">
              <a href={httpUrl(r.apiUrl)} target="_blank" rel="noopener">
                <span class="l-bg">{source(r.period, "bg")}</span>
                <span class="l-en">{source(r.period, "en")}</span>
              </a>
            </p>

            <details class="method" id="{r.anchor}-how">
              <summary class="disclose">
                <span class="dc-caret" aria-hidden="true">›</span>
                <span class="l-bg">{COPY.euWhatK.bg}</span>
                <span class="l-en">{COPY.euWhatK.en}</span>
              </summary>
              {#if r.key === "price_level"}
                <p>
                  <span class="l-bg">
                    Евростат сравнява колко струва една и съща кошница от стоки и услуги във всяка
                    държава. Това е средно за цялата кошница: при някои неща цените са по-близо до
                    тези в ЕС, при други са по-далеч. Числото за последната година е предварително и
                    се преизчислява, когато се съберат всички цени.
                  </span>
                  <span class="l-en">
                    Eurostat compares what the same basket of goods and services costs in each
                    country. This is an average for the whole basket: some things are closer to EU
                    prices, others further off. The figure for the latest year is provisional and is
                    worked out again once all the prices are in.
                  </span>
                </p>
              {:else if r.key === "net_earnings"}
                <p>
                  <span class="l-bg">
                    Евростат смята средната заплата с премиите за годината и без държавната
                    администрация, образованието, здравеопазването и селското стопанство. От нея
                    вади данъка и осигуровките на човек без деца. Средната на НСИ в
                    <a href="{langHref('/how/', $lang)}#ladder">„Инфлация, заплати и данъци“</a> е друга:
                    тя е за всички наети.
                  </span>
                  <span class="l-en">
                    Eurostat's average wage includes the year's bonuses and leaves out public
                    administration, education, healthcare and farming. The tax and contributions of
                    a person without children are then taken off. The average from Bulgaria's
                    National Statistical Institute (NSI) in
                    <a href="{langHref('/how/', $lang)}#ladder">“Inflation, pay and tax”</a> is a different
                    one: it covers every employee.
                  </span>
                </p>
              {:else if r.key === "minimum_wage"}
                <p>
                  <span class="l-bg">
                    Заплатата е бруто, към 1 януари или 1 юли, в цели евро. „Според цените там“
                    значи, че сумата е преизчислена в стандарт на покупателната способност (СПС): с
                    1 СПС във всяка държава се купува едно и също, толкова, колкото с 1&nbsp;€ при
                    средните цени в ЕС. Евростат не смята средна минимална заплата за ЕС. <a
                      href={langHref("/salary/", $lang)}
                    >
                      Колко остава на ръка от минималната
                    </a>
                  </span>
                  <span class="l-en">
                    Pay is gross, as at 1 January or 1 July, in whole euros. “What it buys there” is
                    in the purchasing power standard (PPS): 1 PPS buys the same in every country, as
                    much as €1 at average EU prices. Eurostat does not work out an average minimum
                    wage for the EU.
                    <a href={langHref("/salary/", $lang)}>
                      How much of the minimum wage you take home
                    </a>
                  </span>
                </p>
              {:else if r.key === "inflation"}
                <p>
                  <span class="l-bg">
                    Цените спрямо същия месец година по-рано, мерени по еднакви правила в целия ЕС.
                    Със същото число смята и калкулаторът, а го има и на страницата <a
                      href="{langHref('/how/', $lang)}#inflation"
                    >
                      „Инфлация, заплати и данъци“
                    </a>. Там понякога има и по-ново, приблизително число, за месец, за който още
                    няма данни за целия ЕС.
                  </span>
                  <span class="l-en">
                    Prices against the same month a year earlier, measured by the same rules across
                    the EU. It is the figure the calculator uses and
                    <a href="{langHref('/how/', $lang)}#inflation">“Inflation, pay and tax”</a> shows;
                    that page sometimes has a quick estimate for a newer month the EU has no figure for
                    yet.
                  </span>
                </p>
              {:else if r.key === "unemployment"}
                <p>
                  <span class="l-bg">
                    Каква част от хората между 15 и 74 години, които работят или търсят работа, са
                    без работа. Обичайните сезонни скокове са извадени. На страницата <a
                      href="{langHref('/how/', $lang)}#work"
                    >
                      „Инфлация, заплати и данъци“
                    </a> може да има данни за по-нов месец. Тук е последният, за който има число и за
                    ЕС.
                  </span>
                  <span class="l-en">
                    People aged 15 to 74 who are looking for work, as a share of everyone working or
                    looking. The seasonal swings are taken out.
                    <a href="{langHref('/how/', $lang)}#work">“Inflation, pay and tax”</a> may have a
                    newer month: this is the latest with an EU figure too.
                  </span>
                </p>
              {:else}
                <p>
                  <span class="l-bg">
                    Брутният вътрешен продукт за годината, разделен на броя на хората и преизчислен
                    така, че разликите в цените между държавите да не се броят.
                  </span>
                  <span class="l-en">
                    Gross domestic product for the year, divided by the number of people and
                    adjusted so that price differences between countries do not count.
                  </span>
                </p>
              {/if}
              {@render numbers(r)}
            </details>
          </div>
        </section>
      {/if}
    {/each}
  </div>

  <nav class="onward" aria-label={t(COPY.euOnwardK, $lang)}>
    <p>
      <a class="tap" href={langHref("/how/", $lang)}>
        <span class="l-bg">Инфлация, заплати и данъци в България →</span>
        <span class="l-en">Inflation, pay and tax in Bulgaria →</span>
      </a>
      <span class="sub">
        <span class="l-bg">колко са сега и как са се променяли</span>
        <span class="l-en">what they are now and how they have changed</span>
      </span>
    </p>
    <p>
      <a class="tap" href="{langHref('/market/', $lang)}#eu">
        <span class="l-bg">Цените на жилищата в ЕС →</span>
        <span class="l-en">House prices across the EU →</span>
      </a>
      <span class="sub">
        <span class="l-bg">как се променят у нас и в другите 26 държави</span>
        <span class="l-en">how they move here and in the other 26</span>
      </span>
    </p>
    <!-- Once for the six: each of them says its own period above. -->
    <p>
      <a class="tap" href={langHref("/kalendar/", $lang)}>
        <span class="l-bg">{COPY.navCalendarAsks.bg} →</span>
        <span class="l-en">{COPY.navCalendarAsks.en} →</span>
      </a>
    </p>
  </nav>
</main>

<SiteFooter page="europe" />

<style>
  main.europe {
    padding-block: 20px 10px;
    /* The skip link's target, clear of the stuck masthead (`How.svelte`). */
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  h1 {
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
  p {
    margin: 10px 0 0;
    max-width: var(--measure);
    font-size: var(--fs-lead);
    line-height: 1.55;
    color: var(--ink-2);
  }

  /* The opening. The sentence is the one people repeat, so it stands a step
     over the text around it and its two answers are the only bold in it. */
  .lead {
    margin-top: 14px;
    font-size: var(--fs-h3);
    line-height: 1.45;
    color: var(--ink);
  }
  .vh {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .lead b {
    font-weight: 600;
    color: var(--real-ink);
    white-space: nowrap;
  }
  .hundred {
    margin: 22px 0 0;
    display: grid;
    gap: 18px;
  }
  .hundred .bars {
    --thick: 1.5rem;
  }
  .hundred .said {
    font-size: var(--fs-h3);
    font-weight: 600;
  }

  .axis {
    margin: 0;
    font-size: var(--fs-meta);
    line-height: 1.35;
    color: var(--ink-2);
  }

  /* A row: whose, the bar, the figure. It wraps rather than running off a
     narrow screen at a raised font size. */
  .bars {
    --thick: 0.75rem;
    margin: 6px 0 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 5px;
    /* A printer drops backgrounds, and the bars are nothing else. */
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: 10px;
  }
  .who {
    flex: 0 0 5.6rem;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .rail {
    flex: 1 1 4rem;
    height: var(--thick);
  }
  .rail i {
    display: block;
    height: 100%;
    background: var(--muted);
  }
  .said {
    flex: 0 0 auto;
    min-width: 4.6rem;
    text-align: right;
    font-size: var(--fs-small);
    color: var(--ink);
    font-variant-numeric: tabular-nums;
  }
  .bar.bg .who,
  .bar.bg .said {
    font-weight: 600;
    color: var(--real-ink);
  }
  .bar.bg .rail i {
    background: var(--real);
  }
  .bar.other .rail i {
    background: var(--series-2);
  }

  /* The comparison. */
  .with {
    margin-top: 34px;
    padding-top: 20px;
    border-top: 1px solid var(--line);
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  .pick {
    margin-top: 12px;
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .pick .seg {
    flex-wrap: wrap;
  }
  .any select {
    min-height: 36px;
    max-width: 100%;
    padding: 0 10px;
    font: inherit;
    font-size: var(--fs-lead);
    color: var(--ink);
    background: var(--paper-2);
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
  }
  @media (pointer: coarse) {
    .any select {
      min-height: 46px;
    }
  }
  .eg {
    font-size: var(--fs-meta);
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, max(17rem, 30%)), 1fr));
    gap: 22px 3rem;
    margin: 18px 0 0;
    padding: 0;
    list-style: none;
  }
  .tile {
    display: inline-block;
    margin-top: calc(-1 * var(--over-link));
    font-weight: 600;
    font-size: var(--fs-body);
    line-height: 1.35;
    color: var(--ink);
    text-decoration: none;
    border-bottom: 1px solid var(--real-soft);
  }
  .tile:hover {
    color: var(--real-ink);
    border-bottom-color: var(--real);
  }
  .ts,
  .cap {
    margin-top: 6px;
    max-width: none;
    font-size: var(--fs-fine);
    line-height: 1.55;
    color: var(--muted);
  }
  .cap.note {
    max-width: var(--measure);
    font-family: inherit;
    font-size: var(--fs-small);
  }
  .cap a,
  .method a,
  .onward a {
    color: var(--real-ink);
    text-decoration: none;
    border-bottom: 1px solid var(--real-soft);
  }
  .cap a:hover,
  .method a:hover,
  .onward a:hover {
    border-bottom-color: var(--real);
  }

  /* The six rankings, two abreast on a desk. A pair shares its rows, so two
     headings of different lengths still start their bars level. */
  section {
    margin-top: 34px;
    padding-top: 20px;
    border-top: 1px solid var(--line);
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  @media screen and (min-width: 64em) {
    .lead {
      font-size: var(--fs-h2);
      line-height: 1.4;
    }
    .hundred {
      margin-top: 4px;
    }
    .ask {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 28px;
    }
    .pick,
    .eg {
      margin-top: 0;
    }
    section {
      display: grid;
      grid-row: span 2;
      grid-template-rows: subgrid;
    }
  }
  /* A box of its own rather than `nowrap`: at 200% text on a small phone the
     word is wider than the page, and then its hyphen is where it should break. */
  .nb {
    display: inline-block;
  }
  .reading {
    margin-top: 6px;
  }
  .reading b {
    font-weight: 600;
    color: var(--ink);
  }
  .unit {
    margin-top: 12px;
  }

  /* A phone opens a ranking when it is asked for one; a desk has the room and
     draws all six. Print does the same (`print.css`). */
  .listed {
    margin-top: 10px;
    min-width: 0;
  }
  @supports selector(::details-content) {
    @media screen and (min-width: 64em) {
      .all > summary {
        display: none;
      }
      .all::details-content {
        content-visibility: visible;
        block-size: auto;
      }
    }
  }

  /* A ranking: names, box, figures, one row each, the row as tall as its
     text. The figures' column closes where the box would be too narrow to
     read a bar in; the readout and the table carry them then. */
  .rank {
    container-type: inline-size;
    --row: 1.25rem;
  }
  .plot.ranked {
    margin-top: 8px;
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
  .names li.bgrow,
  .vals li.bgrow {
    font-weight: 600;
    color: var(--real-ink);
  }
  .names li.withrow,
  .vals li.withrow {
    font-weight: 600;
    color: var(--ink);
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
  .withbar {
    fill: var(--series-2);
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
  /* A strip of paper under it, or it is lost across the grey bars. */
  .plot-eu.bed {
    stroke: var(--paper);
    stroke-width: 3;
    stroke-dasharray: none;
  }
  .euk::before {
    content: "";
    display: inline-block;
    margin-right: 5px;
    vertical-align: -1px;
    width: 0;
    height: 11px;
    border-left: 1px dashed var(--ink);
  }

  .method .scroll {
    max-height: 22rem;
    overflow-y: auto;
    margin-top: 12px;
  }
  /* Paper has the ranking with every figure beside its bar. */
  @media print {
    .method .scroll {
      display: none;
    }
  }
  .method {
    margin-top: 6px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  .method > p:not(.cap) {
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
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
    gap: 12px 3rem;
    margin: 34px 0 0;
    font-size: var(--fs-body);
  }
  .onward a {
    display: inline-block;
  }
  .onward p {
    margin: 0;
    font-size: inherit;
  }
  .onward .sub {
    display: block;
    margin-top: 2px;
    color: var(--muted);
    font-size: var(--fs-small);
    line-height: 1.45;
  }
</style>
