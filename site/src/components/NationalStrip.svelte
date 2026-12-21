<!--
  The national strip: five or six stat cards under the calculator, describing
  the country rather than the visitor.

  Everything here is read-only — published figures and the links that prove
  them. The one piece of state it owns is the measured width of the housing
  card, which the sparkline is drawn against.
-->
<script>
  import { lang, langHref } from "$lib/stores.js";
  import { COPY, HOME, t } from "$lib/content.js";
  import {
    bgIn,
    euro,
    number,
    integer,
    percentSigned,
    periodLong,
    safeText,
    yearText,
  } from "$lib/format.js";
  import { fastestRisingDivision, divisionRateState } from "$lib/view/basket.js";

  // The card draws the highest of the thirteen rates, signed. Its label follows
  // that sign: in a broad price fall the maximum is still negative, and
  // «най-бързо поскъпващата група» printed over «−0,4%» is the caption denying
  // the figure under it.
  const FAST_K = {
    up: COPY.statFastK,
    down: COPY.statFastKDown,
    flat: COPY.statFastKFlat,
    unsaid: COPY.statFastKFlat,
  };
  import { CITY_PRICED, CITY_UNREAD, CITY_NO_PAGE, CITY_UNKNOWN } from "$lib/view/region.js";
  import { jumpTo } from "./JumpTo.svelte";

  const {
    /** Published HICP divisions, for the fastest-rising card. */
    categories = [],
    /** The loaded payloads, for the two cards that read them directly. */
    data = {},
    /** Official annual HICP rate; the strip's first card. */
    headline = 0,
    /** True when that rate is Eurostat's flash estimate for the month — their
        early all-items reading, ahead of the index and the divisions. The
        card's source line carries the marker, beside the month it qualifies. */
    headlineIsFlash = false,
    /** 11-point gross earnings ladder; index 5 is the median. */
    ladder = [],
    /** The chosen област's average NET wage, for the comparator card. */
    regionNet = 0,
    /** The COUNTRY's average NET wage. The median card's foot line sets the
        modelled median beside a mean, and both have to describe the same
        people: a national median against an област's mean says «средната е
        по-висока» where НСИ publish a lower one, and in Видин it is. */
    nationalNet = 0,
    /** НСИ's own name for that област, in each language, or "" before a reader
        has picked one. Both languages arrive because the strip renders both
        and lets CSS pick — a single string would put a Bulgarian name in the
        English column. */
    regionNameBg = "",
    regionNameEn = "",
    /** НСИ's own published gross for the same quarter, which `regionNet` is our
        conversion of. Both go on the card: the credit beside them is theirs. */
    regionMeanGross = 0,
    salaryShapeUrl = "",
    salaryShapeYear = "",
    salaryAnchorPeriod = "",
    /** The chosen city's €/m² median and its provenance. */
    cityEurPerM2 = 0,
    /** имот.bg's own name for that град, in each language. Distinct from the
        област's on purpose: they are the same word for 26 of the 28 and NOT
        for София, and the two cards are about different areas. */
    cityNameBg = "",
    cityNameEn = "",
    /** True once the reader has picked an област. The two city-scoped cards
        gate on this rather than on a zero figure, because "nobody has chosen"
        and "the payload did not load" are different claims and the copy says
        different things about them. */
    regionChosen = false,
    /** Which of `view/region.js`'s three coverage states the chosen област's €/m² is
        in. The card says three different things and only one of them may be
        said in имот.bg's name — «имот.bg не публикува цени за Варна» is false,
        and it is what a single flag prints for every city a refresh missed. */
    cityCoverage = CITY_PRICED,
    regionMeanGrossUrl = "",
    regionWagePeriod = "",
    /** НСИ star the year until they finalise it; the card has to say so. */
    regionWageIsPreliminary = false,
    cityNDistricts = 0,
    /** True when the €/m² came from city_price.json, not the offline constant. */
    cityPriceIsLive = false,
    cityPriceDated = "",
    /** That city's own per-year €/m² medians, oldest first, for the sparkline.
        How far back they run is per city and is not a constant — имот.bg's
        archive reaches 2003 for three of them and last year for others. */
    cityHistorical = [],
    citySinceBaselinePct = 0,
    cityBaselineYear = 0,
    cityBaselineMedian = 0,
    /** Whether имот.bg's coverage of this city runs long enough to speak of a
        trend. Decided in the pipeline over the whole series
        (`sources/imot.py#MIN_TREND_YEARS`), so every surface reaches the same
        conclusion instead of counting rows and each reaching its own. */
    cityTrendPublishable = false,
    /** Builds a category's Eurostat verify link; anchor-dependent, so it is
        passed in rather than rebuilt here. */
    estatCatUrl,
  } = $props();

  const fmt = (x, d = 1) => number(x, d, $lang);
  const fmt0 = (x) => integer(x, $lang);
  const money = (x, d = 0) => euro(x, $lang, d);
  /** НСИ's name for the chosen област, in one language. */
  const regionName = (l) => safeText(l === "bg" ? regionNameBg : regionNameEn);
  /** имот.bg's name for the chosen град, in one language. */
  const cityName = (l) => safeText(l === "bg" ? cityNameBg : cityNameEn);
  const signedPct = (x, d = 1) => percentSigned(x, d, $lang);

  // Everything on the wage card's source line, built in one place so the two
  // language spans cannot be handed different numbers. The gross is НСИ's own
  // published cell and the net is our conversion of it; the em dash is what a
  // missing payload renders as, because a caption reading «0 €» under their
  // name is a figure nobody published.
  //
  // It takes the language rather than reading `$lang`, because one of these is
  // a TRANSLATED string and the rest are digits. Both language spans are in the
  // DOM whatever the reader chose, so a shared `$lang` lookup files
  // «(предварителни данни)» inside the English sentence for every Bulgarian
  // reader — invisible to them, and to a suite reading only what is on screen.
  const regionSrcArgs = (lang) => ({
    region: regionName(lang),
    gross: regionMeanGross > 0 ? fmt0(regionMeanGross) : "—",
    net: regionNet > 0 ? fmt0(regionNet) : "—",
    period: periodLong(regionWagePeriod, lang),
    // Empty for a settled quarter, so the marker is absent rather than negated.
    prelim: regionWageIsPreliminary ? t(COPY.srcPrelim, lang) : "",
  });

  // The sparkline is drawn in user units scaled to the card's measured width,
  // so it has no intrinsic size to lay out against until the card exists.
  let histW = $state(300);

  // Both are singleton figures rather than one per category, so their verify
  // links are fixed extracts rather than anything derived. They point at the
  // exact dissemination query behind the number, not the Data Browser table:
  // that would land on the silently-defaulted CP01/Food view (the headline is
  // all-items, CP00 → TOTAL upstream) or on the dataset's default geo instead
  // of BG. The bare dataset links in the Sources footer stay as they are —
  // those cite whole datasets, not a single figure.
  const estatHeadlineUrl =
    "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=BG&coicop18=TOTAL&unit=RCH_A&lastTimePeriod=12";
  const estatUnempUrl =
    "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/une_rt_m?geo=BG&s_adj=SA&sex=T&age=TOTAL&unit=PC_ACT&sinceTimePeriod=2000-01";
</script>

<section class="strip">
  <div class="shead">
    <h2>
      <span class="l-bg">{COPY.stripHead.bg}</span>
      <span class="l-en">{COPY.stripHead.en}</span>
    </h2>
    <span class="rule"></span>
    <!-- No "next data" line here: the page header already shows it, and
         the same string twice on first paint competes with the strip's
         actual job (five stat cards). -->
  </div>
  <!-- The strip is a flex row, not an auto-fit grid, and the order runs
       tiles-then-feature on purpose.

       The grid produced a 5-up row plus a lone sixth card sitting in an
       otherwise empty row — the count is 5 or 6 depending on whether a
       salary has been typed, and no fixed column count divides both. In
       a wrapping flex row every item grows, so a row is always full: the
       tail cards widen instead of leaving a hole, at every width and
       either count. The housing card carries a multi-year sparkline,
       so it takes a wider basis and a heavier grow — and it goes LAST,
       because the one card that may end up alone on a row is then the
       one that reads well at full width. -->
  <div class="stats">
    {#if headline > 0}
      <div class="stat">
        <div class="sv mono">
          <span>{fmt(headline)}%</span>
          <span class="sd up mono">
            {COPY.yoyLabel[$lang] ?? COPY.yoyLabel.en} · {COPY.srcEurostat[$lang] ??
              COPY.srcEurostat.en}
          </span>
        </div>
        <div class="sl">
          <span class="l-bg">{COPY.statInfK.bg}</span><span class="l-en">{COPY.statInfK.en}</span>
        </div>
        <div class="ss">
          <a href={estatHeadlineUrl} target="_blank" rel="noopener">
            {COPY.srcEurostat[$lang] ?? COPY.srcEurostat.en}
          </a>
          · {periodLong(data.hicpHeadline?.ref_period, $lang)}{headlineIsFlash
            ? t(COPY.srcFlash, $lang)
            : ""}
        </div>
      </div>
    {/if}
    <!-- Median NET pay card — ALWAYS ON (no salary needed). The median
         is the honest "what people actually earn" figure: half of the
         country's earners take less, half take more. Unlike the average it isn't
         pulled up by a handful of very high salaries — the foot line
         spells out that gap. {ladder} is the net rung array from
         buildLadder: [5]=P50 (median), [2]=P20, [8]=P80. -->
    {#if ladder.length}
      <div class="stat">
        <div class="sv mono">
          <span>{money(ladder[5])}</span>
        </div>
        <div class="sl">
          <span class="l-bg">{COPY.statMedianK.bg}</span>
          <span class="l-en">{COPY.statMedianK.en}</span>
        </div>
        <!-- ONE footer block, three lines. These were three sibling
             `.ss` blocks, each with its own rule and 10px of padding —
             which made this card twice the height of its neighbours and
             read as a wall of grey. Every fact stays; only the borders
             between them go. The card was once the one figure on the
             page carrying no date and no caveat, so the modelled-spread
             line and the mean-vs-median line are load-bearing (P3). -->
        <div class="ss">
          <div>
            <!-- The band's own caveat, on the band. ladder[2] (P20) and
                 ladder[8] (P80) are interpolated between the SES survey's
                 P10/P50/P90 anchors — more modelled than the median beside
                 them, so they may not be spoken in the same voice as it. -->
            <span class="l-bg">
              {t(COPY.statMedianSub, "bg", { lo: fmt0(ladder[2]), hi: fmt0(ladder[8]) })}
              {COPY.statMedianSubModelled.bg}
            </span>
            <span class="l-en">
              {t(COPY.statMedianSub, "en", { lo: fmt0(ladder[2]), hi: fmt0(ladder[8]) })}
              {COPY.statMedianSubModelled.en}
            </span>
            {#if salaryShapeUrl}
              · <a href={salaryShapeUrl} target="_blank" rel="noopener">
                {t(COPY.statMedianSrc, $lang, {
                  shapeYear: salaryShapeYear,
                  anchorPeriod: periodLong(salaryAnchorPeriod, $lang),
                })}
              </a>
            {/if}
          </div>
          {#if salaryShapeYear}
            <div>
              <span class="l-bg">
                {t(COPY.statMedianModelled, "bg", { shapeYear: salaryShapeYear })}
              </span>
              <span class="l-en">
                {t(COPY.statMedianModelled, "en", { shapeYear: salaryShapeYear })}
              </span>
            </div>
          {/if}
          <!-- Gated on the two figures the sentence compares, not on the mean
               alone: «средната е по-висока» is a claim about the pair, and the
               skew is read off the payload rather than assumed — the rule
               `mirror.js#meanAboveMedian` already keeps for the sector card. A
               euro of band, because both are drawn as whole euro. -->
          {#if nationalNet - ladder[5] >= 1}
            <div>
              <span class="l-bg">
                {t(COPY.statMedianVsMean, "bg", { mean: fmt0(nationalNet) })}
              </span>
              <span class="l-en">
                {t(COPY.statMedianVsMean, "en", { mean: fmt0(nationalNet) })}
              </span>
            </div>
          {/if}
        </div>
      </div>
    {/if}
    <!-- The област comparator card: net vs net. The same bgNetSalary
         formula is applied to both sides, so the comparison is
         apples-to-apples. No personal verdict here — this is a reference
         card, and the verdict lives under the salary input,
         next to the number it compares against. -->
    <!-- Always on, like every other card here. Gating it on a typed
         salary makes "the country at a glance" change shape with what
         the reader entered, and leaves the strip with a card count no
         column layout divides. Nothing on this card is personal:
         `regionNet` comes from region_salary.json alone. The personal
         verdict against it lives under the salary input, where the
         number it compares to is. -->
    <!-- Three states, and they are three different claims. A wage, which is
         НСИ's for the област the reader picked; nobody has picked yet, which
         is a prompt and not a missing figure; and a chosen област whose wage
         did not load, which is the payload being absent and is what the
         `regionNet > 0` branch is gated on. Collapsing the first two would
         either show a number about somewhere the reader may not live or show
         nothing with no way to fix it. -->
    <!-- The two cards that ask for an област sit ~3,000px below the control
         that sets one, and P7 leaves it unset, so this is the state every
         reader meets first. Each carries the way to the picker, because
         telling somebody to choose and giving them nothing to choose with is
         the whole of the defect. -->
    {#if !regionChosen}
      <div class="stat">
        <div class="sv mono none"><span>—</span></div>
        <div class="sl">
          <span class="l-bg">{COPY.statRegionUnset.bg}</span>
          <span class="l-en">{COPY.statRegionUnset.en}</span>
        </div>
        <div class="ss">
          <span class="l-bg">{COPY.statRegionUnsetHint.bg}</span>
          <span class="l-en">{COPY.statRegionUnsetHint.en}</span>
          <button
            type="button"
            class="pick tap"
            data-jump="region-select"
            onclick={() => jumpTo("region-select")}
          >
            <span class="l-bg">{COPY.statPickRegion.bg}</span>
            <span class="l-en">{COPY.statPickRegion.en}</span>
          </button>
        </div>
      </div>
    {:else if regionNet > 0}
      <div class="stat">
        <div class="sv mono">
          <span>{money(regionNet)}</span>
        </div>
        <div class="sl">
          <span class="l-bg">{t(COPY.statRegionK, "bg", { region: regionName("bg") })}</span>
          <span class="l-en">{t(COPY.statRegionK, "en", { region: regionName("en") })}</span>
        </div>
        <div class="ss">
          <a href={regionMeanGrossUrl} target="_blank" rel="noopener">
            <span class="l-bg">{t(COPY.statRegionSrc, "bg", regionSrcArgs("bg"))}</span>
            <span class="l-en">{t(COPY.statRegionSrc, "en", regionSrcArgs("en"))}</span>
          </a>
        </div>
      </div>
    {/if}
    {#if categories.length > 0}
      {@const fastest = fastestRisingDivision(categories)}
      {@const fastK = FAST_K[divisionRateState(fastest.annual_rate_pct)]}
      <div class="stat">
        <div class="sv mono" style="color: var(--erode)">
          <!-- Signed: `fastestRisingDivision` returns the highest rate
               there is, which in a broad price fall is still a negative
               one. Nothing guarantees the maximum is above zero. -->
          <span>{signedPct(fastest.annual_rate_pct)}</span>
          <span class="sd down mono">
            {COPY.yoyLabel[$lang] ?? COPY.yoyLabel.en} · {COPY.srcEurostat[$lang] ??
              COPY.srcEurostat.en}
          </span>
        </div>
        <!-- One span per language, name and caption together: the caption
             opens with its own comma, and markup between the two prints a
             space before it. -->
        <div class="sl">
          <span class="l-bg">{fastest.bg_name}{fastK.bg}</span><span class="l-en">
            {fastest.en_name}{fastK.en}
          </span>
        </div>
        <div class="ss">
          <a href={estatCatUrl(fastest)} target="_blank" rel="noopener">
            {COPY.srcEurostat[$lang] ?? COPY.srcEurostat.en}
          </a>
          · {periodLong(fastest.ref_period, $lang)}
        </div>
      </div>
    {/if}
    <!-- No `.sd` beside the value. The badge slot says what KIND of number the
         card carries — «за 1 г. · Евростат» on the two rates, nothing on the
         two pay levels, because a level is not a change over a period. An
         unemployment rate is a level too, and the string this card put there
         was its reference month, which the source line under it already
         states: one month, printed twice, 199px apart in the same card. The
         rule the strip keeps is that a card names each of its facts once and
         its period in the source line, where every other card's period is. -->
    {#if data.unemployment}
      <div class="stat">
        <div class="sv mono">
          <span>{fmt(data.unemployment.value)}%</span>
        </div>
        <div class="sl">
          <span class="l-bg">{COPY.statUnempK.bg}</span>
          <span class="l-en">{COPY.statUnempK.en}</span>
        </div>
        <div class="ss">
          <a href={estatUnempUrl} target="_blank" rel="noopener">
            {COPY.srcEurostat[$lang] ?? COPY.srcEurostat.en}
          </a>
          · {periodLong(data.unemployment.ref_period, $lang)}
        </div>
      </div>
    {/if}
    <!-- The housing card is the only one carrying a chart, so it is the
         only one that is not a tile: it takes a wider basis, sits last,
         and follows the same value → label → chart → source anatomy as
         its neighbours instead of stuffing the sparkline into the source
         caption, which is what starved it of width. -->
    <!-- Gated on the payload being LIVE, not merely on the number being
         non-zero. The offline fallback is a round constant; this card
         captions it «средата на обявите за {град}» and cites
         imot.bg/sredni-ceni under it, so rendering it from the sentinel
         attributed a figure имот.bg never published to имот.bg — with «0
         квартала» as the only tell. The strip's own rule is that every card
         is gated on its own payload; this restores it. -->
    <!-- The same split as the wage card, plus two states only this one has:
         an област имот.bg publish no city page for, and one they do publish
         that this refresh did not reach. Both are P11 — a figure nobody
         publishes is uncomputed rather than concealed — and they are separate
         because only the first is имот.bg's doing. Saying «имот.bg не
         публикува цени за Варна» about the second is false about a publisher
         who does publish Варна, in wording borrowed from the one place it is
         true.

         A payload that did not load at all is a THIRD state and reaches the
         same objection: both of the above are read off `city_pages`, so
         without it every област answers `nopage` and the sentence in имот.bg's
         name goes to all twenty-eight. `view/region.js#CITY_UNKNOWN` is where
         that is told apart. -->

    {#if categories.length > 0 && !regionChosen}
      <div class="stat">
        <div class="sv mono none"><span>—</span></div>
        <div class="sl">
          <span class="l-bg">{COPY.statHomeUnset.bg}</span>
          <span class="l-en">{COPY.statHomeUnset.en}</span>
        </div>
        <div class="ss">
          <button
            type="button"
            class="pick tap"
            data-jump="region-select"
            onclick={() => jumpTo("region-select")}
          >
            <span class="l-bg">{COPY.statPickRegion.bg}</span>
            <span class="l-en">{COPY.statPickRegion.en}</span>
          </button>
        </div>
      </div>
    {:else if categories.length > 0 && cityCoverage === CITY_NO_PAGE}
      <div class="stat">
        <div class="sv mono none"><span>—</span></div>
        <div class="sl">
          <span class="l-bg">{COPY.statHomeNoCity.bg}</span>
          <span class="l-en">{COPY.statHomeNoCity.en}</span>
        </div>
      </div>
    {:else if categories.length > 0 && (cityCoverage === CITY_UNREAD || cityCoverage === CITY_UNKNOWN)}
      <!-- Two states, one sentence, and the sentence is what they have in
           common: there is no €/m² here yet. «Очакваме данни от имот.bg» claims
           nothing about their coverage, so it stays true whether they serve
           this град and a refresh missed it or the payload never arrived to
           say. The claim that has to be told apart is the one above, in
           имот.bg's name. -->
      <div class="stat">
        <div class="sv mono none"><span>—</span></div>
        <div class="sl">
          <span class="l-bg">{t(COPY.statHomeAwaited, "bg", { city: regionName("bg") })}</span>
          <span class="l-en">{t(COPY.statHomeAwaited, "en", { city: regionName("en") })}</span>
        </div>
      </div>
    {:else if categories.length > 0 && cityPriceIsLive && cityEurPerM2 > 0}
      {@const hP = cityEurPerM2 * HOME.m2Default}
      <div class="stat wide">
        <div class="sv mono" style="color: var(--erode)">
          <span>{money(hP)}</span>
          <span class="sd down mono">
            {$lang === "bg" ? "70 м², по обявите" : "70 m², asking prices"}
          </span>
        </div>
        <div class="sl">
          <span class="l-bg">
            {t(COPY.statHomeK, "bg", { v: bgIn(cityNameBg), city: cityName("bg") })}
          </span>
          <span class="l-en">{t(COPY.statHomeK, "en", { city: cityName("en") })}</span>
        </div>
        {#if cityHistorical.length > 1}
          {@const _minH = Math.min(...cityHistorical.map((r) => r.eur_per_m2_median))}
          {@const _maxH = Math.max(...cityHistorical.map((r) => r.eur_per_m2_median))}
          {@const _rH = _maxH - _minH || 1}
          {@const _last = cityHistorical.length - 1}
          <!-- The plot grows with the card instead of staying a 22px
               ribbon: a 12-point series across 1000px at 22px tall is a
               flat line with no shape in it. Capped so it stays a
               sparkline and never becomes the card. -->
          {@const _h = Math.round(Math.min(96, Math.max(52, histW * 0.11)))}
          {@const _padX = 6}
          {@const _padT = 16}
          {@const _padB = 8}
          {@const _x = (i) => (_last === 0 ? histW / 2 : _padX + (i * (histW - 2 * _padX)) / _last)}
          {@const _y = (v) => _h - _padB - ((v - _minH) / _rH) * (_h - _padT - _padB)}
          <!-- The viewBox is the measured pixel width, so the plot draws
               1:1. A fixed-width box stretched to fit with
               preserveAspectRatio="none" scales x and y by different
               factors: the stroke thins out and every year marker
               renders as an ellipse. -->
          <div class="hist" bind:clientWidth={histW}>
            <svg
              viewBox="0 0 {histW} {_h}"
              width="100%"
              height={_h}
              role="img"
              aria-label={`${t(COPY.statHomeChartLabel, $lang, {
                v: bgIn($lang === "bg" ? cityNameBg : cityNameEn),
                city: cityName($lang),
                from: yearText(cityHistorical[0].year),
                to: yearText(cityHistorical[_last].year),
              })}. ${t(COPY.statHomeChartFigures, $lang, {
                from: yearText(cityHistorical[0].year),
                to: yearText(cityHistorical[_last].year),
                a: money(cityBaselineMedian),
                b: money(cityEurPerM2),
              })}`}
            >
              <polyline
                points={cityHistorical
                  .map((r, i) => `${_x(i).toFixed(1)},${_y(r.eur_per_m2_median).toFixed(1)}`)
                  .join(" ")}
                fill="none"
                stroke="var(--erode)"
                stroke-width="2"
                stroke-linejoin="round"
                stroke-linecap="round"
              />
              {#each cityHistorical as r, i (r.year)}
                <circle
                  cx={_x(i).toFixed(1)}
                  cy={_y(r.eur_per_m2_median).toFixed(1)}
                  r={i === _last ? 4 : 2}
                  fill="var(--erode)"
                  stroke="var(--surface)"
                  stroke-width={i === _last ? 2 : 0}
                />
              {/each}
              <!-- Direct end labels: the first and last observation carry
                   their own value, so the reader never has to match a
                   floating legend to a point. -->
              <text class="hist-lbl" x={_x(0)} y={_y(cityHistorical[0].eur_per_m2_median) - 9}>
                {money(cityBaselineMedian)}
              </text>
              <text
                class="hist-lbl"
                x={_x(_last)}
                y={_y(cityHistorical[_last].eur_per_m2_median) - 11}
                text-anchor="end"
              >
                {money(cityEurPerM2)}
              </text>
            </svg>
            <!-- The axis reads the ends of the array it is drawn from, never
                 the headline beside it. `cityBaselineYear` is the city's own
                 baseline and the two agree today by a pipeline gate — but a
                 chart labelled from anywhere but its own points is the defect
                 this card had, and it is invisible while they do agree. -->
            <div class="hist-axes mono">
              <span>{yearText(cityHistorical[0].year)}</span>
              <span>{yearText(cityHistorical[_last].year)}</span>
            </div>
            <!-- The «since YEAR» line, and only where имот.bg's coverage of
                 this city runs long enough to earn it. The chart above keeps
                 every qualifying year either way — the data is not in doubt,
                 there is simply not enough of it to speak in the voice of a
                 two-decade series, and «+4% от 2024» in that voice is the
                 wrong claim rather than a small one. Three of имот.bg's cities
                 reach 2003; a city they began covering last year does not. -->
            {#if cityTrendPublishable}
              <div class="hist-delta mono">
                <span class="l-bg">
                  {@html t(COPY.statHomeDelta, "bg", {
                    pct: percentSigned(citySinceBaselinePct, 0, "bg"),
                    y: yearText(cityBaselineYear),
                  })}
                </span>
                <span class="l-en">
                  {@html t(COPY.statHomeDelta, "en", {
                    pct: percentSigned(citySinceBaselinePct, 0, "en"),
                    y: yearText(cityBaselineYear),
                  })}
                </span>
              </div>
            {/if}
          </div>
        {/if}
        <div class="ss">
          <div title={HOME.eurPerM2_source}>
            <span class="l-bg">
              ≈{fmt0(cityEurPerM2)}&nbsp;€/м² · {t(COPY.statHomeMedianOf, "bg", {
                city: cityName("bg"),
              })}
            </span>
            <span class="l-en">
              ≈€{fmt0(cityEurPerM2)}/m² · {t(COPY.statHomeMedianOf, "en", {
                city: cityName("en"),
              })}
            </span>
          </div>
          <div>
            <a href="https://www.imot.bg/sredni-ceni" target="_blank" rel="noopener">
              imot.bg/sredni-ceni
            </a>
            · {cityNDistricts}
            {$lang === "bg" ? "квартала" : "districts"} · {cityPriceDated || "—"}
          </div>
          <!-- Three of the figures on this card are OURS, and the credit line
               above names имот.bg. They publish one average per district and
               nothing for a city as a whole, so the median across the districts,
               the price of a 70 m² home built on it and the change since the
               baseline year are all our arithmetic over their cells. A
               publisher's name spanning our own working is the quiet way a card
               stops being checkable — a reader who opens the link has nothing to
               match the number against (P3).
               `/how/` has carried this disclosure beside the same three figures
               since they were added; the calculator was the surface that did
               not. Same key, so the two cannot drift into different admissions
               of the same thing. -->
          <div class="ours">
            <span class="l-bg">
              {COPY.oursNote.bg}
              <a href="/legal/#sources">{COPY.oursMoreK.bg} →</a>
            </span>
            <span class="l-en">
              {COPY.oursNote.en}
              <a href="{langHref('/legal/', 'en')}#sources">{COPY.oursMoreK.en} →</a>
            </span>
          </div>
        </div>
      </div>
    {/if}
  </div>
</section>

<style>
  /* National strip */
  .strip {
    margin-top: 40px;
    border-top: 1px solid var(--line);
    padding-top: 22px;
  }
  .strip .shead {
    display: flex;
    align-items: baseline;
    gap: 12px;
    margin-bottom: 14px;
    flex-wrap: wrap;
  }
  .strip .shead h2 {
    font-weight: 700;
    font-size: var(--fs-body);
    letter-spacing: 0.02em;
    margin: 0;
    text-transform: uppercase;
    color: var(--muted);
  }
  .strip .shead .rule {
    flex: 1;
    height: 1px;
    background: var(--line);
  }
  /* A wrapping flex row, not a grid. `auto-fit` columns hold their width, so
     a card count that does not divide by the column count leaves a hole — five
     up and a lone sixth stranded on its own row. Here every card grows, so the
     tail of a row widens to fill it and there is never an empty cell, at any
     width and whether the strip carries five cards or six. And never more than
     three to a row, which `.stat`'s basis holds: at five a row the sixth grew
     to the strip's full width, and in the default state the sixth is «—». */
  .stats {
    display: flex;
    flex-wrap: wrap;
    /* Wide enough that two tiles' labels do not read as one paragraph now that
       nothing but the gap separates them. */
    gap: 22px;
    /* Cards in the same row stay the same height, so the row reads as a row of
       tiles rather than a ragged edge. Their captions do NOT stretch to meet
       the bottom — see `.ss`. */
    align-items: stretch;
  }
  /* Every stat card has the same internal structure regardless of height:
     headline, label, source caption, each following the one above it. It is
     hung from a rule rather than drawn as a box, which `docs/site.md` §"A figure
     is hung from a rule, not drawn in a box" argues for all three pages that
     carry these. */
  .stat {
    flex: 1 1 max(11.25rem, (100% - 2 * 22px) / 3 - 1px);
    min-width: 0;
    border-top: 2px solid var(--ink);
    padding-top: 11px;
    display: flex;
    flex-direction: column;
  }
  /* The one card with a chart in it takes a row of its own. Two reasons, and
     the second is the one that bites: the sparkline needs the width — the
     series runs two decades for some cities
     (at a tile's 180px it was a scribble), and a card twice its neighbours'
     height sharing their row would stretch each of them to match it, which is
     how you get a stat tile with 120px of nothing under its label. */
  .stat.wide {
    flex: 1 1 100%;
  }
  /* The caption follows its own card's label, and is NOT pushed to the foot of
     the tallest card in the row.

     `margin-top: auto` bought one thing — the captions' rules lining up across
     the row — and it charged for it in the only currency a tile has. The
     median-pay card carries three footer lines to its neighbours' one, which
     makes it 302px where they need around 130, and stretch hands every one of
     them the difference as a hole between the label and the caption: measured
     at 1280px, 175px in the inflation tile, 138px in the fastest-rising one,
     199px in unemployment. «Страната накратко» read as four mostly-empty
     boxes, and the caption each one ended with had visibly come loose from the
     figure it dates.

     The alignment is worth having where the cards are comparable and this row
     is the case where they are not. What replaces it is the ordinary rule for
     a caption: it sits under the thing it captions. The slack goes to the
     bottom of the short cards, where trailing space in a stretched tile reads
     as room rather than as something missing. */
  .stat .ss {
    padding-top: 10px;
    border-top: 1px solid var(--rule);
    font-size: var(--fs-micro);
    color: var(--muted);
  }
  /* Extra footer lines stack inside the ONE footer block. Three sibling `.ss`
     blocks meant three rules and three paddings, which is what made the
     median-pay card twice the height of its neighbours. */
  .stat .ss > div + div {
    margin-top: 5px;
  }
  /* `--fs-figure` and not `--fs-h2`: the figure is the reason the tile exists
     and has to outrank «СТРАНАТА НАКРАТКО» above it, so the two sizes are
     separate steps rather than one token doing both jobs. */
  .stat .sv {
    font-size: var(--fs-figure);
    font-weight: 600;
    letter-spacing: -0.025em;
    line-height: 1;
    font-variant-numeric: tabular-nums;
    display: flex;
    align-items: baseline;
    gap: 8px;
    flex-wrap: wrap;
  }
  /**
   * The cell that holds no figure, and it may not be drawn like one that does.
   *
   * `—` at `--fs-figure` in `--ink` is 36px of the weight this strip reserves
   * for «4,1%» — so a card that has nothing to say was the loudest thing in the
   * row, and the two cards a reader meets before choosing an област are both of
   * them. Demoted to `--fs-h3` and `--muted` it reads as an empty cell rather
   * than as a figure that broke, and the label under it becomes the thing the
   * eye lands on — which is where the sentence a reader can act on is.
   *
   * The SPAN shrinks and the box does not. The cards are top-aligned, so a
   * shorter figure lifts everything under it and the row's five labels stop
   * sitting on one line; `1em` here is `--fs-figure`, the box a figure occupies
   * at `line-height: 1`.
   */
  .stat .sv {
    min-height: 1em;
  }
  .stat .sv.none {
    color: var(--muted);
    font-weight: 400;
  }
  .stat .sv.none span {
    font-size: var(--fs-h3);
  }
  /* The route to the picker. `ResultsSummary`'s inline underlined control, at
     this strip's own footnote size: it sits in the `.ss` slot beside source
     captions, and a filled button there would out-rank the figures in the
     cards either side of it. */
  .stat .ss .pick {
    display: inline;
    margin: 0;
    padding: 0;
    font-family: inherit;
    font-size: inherit;
    line-height: inherit;
    color: var(--real-ink);
    background: none;
    border: 0;
    border-bottom: 1px solid var(--real);
    cursor: pointer;
  }
  .stat .ss .pick:hover {
    color: var(--ink);
    border-bottom-color: var(--ink);
  }
  .stat .sd {
    font-size: var(--fs-fine);
    font-weight: 500;
    padding: 2px 7px;
    border-radius: 2px;
  }
  .stat .sd.up {
    color: var(--real-ink);
    background: var(--real-soft);
  }
  /* `--erode-ink` on the band, mirroring `.up` above: the soft fill is
     translucent, so writing `--erode` on it renders at 3.90:1 in the dark
     theme even though `--erode` on the bare surface is 4.86:1. */
  .stat .sd.down {
    color: var(--erode-ink);
    background: var(--erode-soft);
  }
  .stat .sl {
    font-size: var(--fs-meta);
    color: var(--ink-2);
    margin-top: 6px;
    line-height: 1.35;
  }
  /* Price history sparkline: a polyline of the median €/m² from the city's
     own baseline year to the current one, one marker per year and a ringed
     marker on the latest. The axes show the year range and the
     baseline→current € pair; the since-baseline delta is in the erode colour
     so it reads as a "this is what it costs you" figure rather than a feature. The SVG is
     drawn at the measured pixel width (`histW`), so nothing is stretched. */
  .hist {
    margin-top: 10px;
    padding-top: 8px;
    border-top: 1px solid var(--rule);
  }
  .hist svg {
    display: block;
    overflow: visible;
  }
  .hist-axes {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    font-size: var(--fs-micro);
    color: var(--muted);
    margin-top: 4px;
  }
  .hist-lbl {
    font-size: var(--fs-micro);
    fill: var(--ink-2);
    font-family: var(--mono);
  }
  .hist-delta {
    font-size: var(--fs-fine);
    color: var(--erode);
    margin-top: 4px;
    font-weight: 600;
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
</style>
