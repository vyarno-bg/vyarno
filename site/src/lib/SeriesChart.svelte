<!--
  One figure's run of readings, as a line over its area or a column a period:
  the picture on every card of `/kalendar/`, and average pay on `/salary/`.

  `series` carries `points`, the `unit` its axis and readout are written in, and
  the extent they are drawn over, which holds zero (`view/board.js#series`). The
  caller owns the box, the count of years it has room for, and the words, a
  `title` over the plot among them where nothing beside it says what is drawn.
  What it is a chart of is said once round it, by `.of-prices` or `.of-pay`
  (`tokens.css`), and the marks take their colour from there.

  `own` is the reader's figure in the same unit, as a level across the run, with
  its words. It lives in their tab: no served page and no picture of ours has it.
-->
<script>
  import {
    columnW,
    columnX,
    hitW,
    hitX,
    pathOf,
    plotX,
    plotY,
    tickAt,
    withLevel,
    yearTicks,
  } from "./plot.js";
  import Plot from "./Plot.svelte";
  import { lang } from "./stores.js";
  import { axisOf, forPeriod, unitText } from "./view/calendar.js";
  import { readingAt } from "./view/reading.js";

  const {
    series,
    title: over = "",
    w,
    h,
    years,
    thin = false,
    aria,
    own = null,
    bare = false,
  } = $props();

  const columns = $derived(series.form === "columns");
  const n = $derived(series.points.length);
  const extent = $derived(withLevel(series, own?.value));
  const level = $derived(extent.level);
  const axis = $derived(axisOf({ ...series, min: extent.min, max: extent.max }, $lang));
  const line = $derived(pathOf({ ...series, ...axis }, w, h));
  const zero = $derived(plotY(0, axis, h));

  const show = (value) => unitText(value, series.unit, $lang);
  /** The points the publisher measured another way from, where `breaksKey` says so. */
  const broken = $derived(
    series.breaksKey ? series.points.filter((p) => series.breaks.includes(p.period)) : []
  );
  const reading = (point) => `${forPeriod(point.period, $lang)}: ${show(point.value)}`;
</script>

{#snippet title(point)}<title>{reading(point)}</title>{/snippet}

<div class="chart">
  {#if over}<p class="ctitle">{over}</p>{/if}
  <Plot
    {n}
    kind={columns ? "column" : "line"}
    what={series.what}
    told={series.told}
    {bare}
    read={(i) =>
      readingAt(i, {
        lines: [{ points: series.points, breaks: series.breaks }],
        axis,
        show,
        lang: $lang,
        aside: series.yearly ? null : undefined,
      })}
  >
    <div class="yaxis" aria-hidden="true">
      {#each axis.ticks as tick (tick.value)}
        <span class="plot-tick" style="top:{tick.at.toFixed(2)}%">{tick.label}</span>
      {/each}
    </div>
    <svg
      class="pane"
      viewBox="0 0 {w} {h}"
      role="img"
      aria-label={level === null ? aria : `${aria}. ${own.label}`}
    >
      {#each axis.ticks as { value } (value)}
        {@const y = plotY(value, axis, h)}
        <line class={value === 0 ? "plot-axis" : "plot-grid"} x1="0" y1={y} x2={w} y2={y} />
      {/each}
      {#if columns}
        {#each series.points as point, i (point.period)}
          <!-- Never flat on the line: a change of 0,0% is a reading too. -->
          {@const tall = Math.max(Math.abs(zero - plotY(point.value, axis, h)), 2)}
          <rect
            class="plot-bar"
            class:past={i < n - 1}
            x={columnX(i, n, w)}
            y={point.value < 0 ? zero : zero - tall}
            width={columnW(n, w)}
            height={tall}
          >
            {@render title(point)}
          </rect>
        {/each}
      {:else}
        <path class="under" d="{line} L{w} {zero} L0 {zero} Z" />
        {#each broken as point (point.period)}
          {@const x = plotX(series.points.indexOf(point), n, w)}
          <line class="plot-break" x1={x} y1="0" x2={x} y2={h} />
        {/each}
        <path class="plot-line" d={line} />
        <circle class="plot-last" cx={w} cy={plotY(series.points[n - 1].value, axis, h)} />
        {#each series.points as point, i (point.period)}
          <rect class="plot-hit" x={hitX(i, n, w)} y="0" width={hitW(n, w)} height={h}>
            {@render title(point)}
          </rect>
        {/each}
      {/if}
      {#if level !== null}
        {@const y = plotY(level, axis, h)}
        <line class="plot-own" x1="0" y1={y} x2={w} y2={y} />
      {/if}
    </svg>
    {#if level !== null}
      {@const at = tickAt(level, axis)}
      <span class="own-name" class:under={at < 12} style="top:{at.toFixed(2)}%" aria-hidden="true">
        <b>{own.label}</b>
      </span>
    {/if}
    <div class="xyears" class:thin aria-hidden="true">
      {#each yearTicks(series, w, years) as tick (tick.year)}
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
  </Plot>
  {#if broken.length}<p class="broke">{series.breaksKey[$lang]}</p>{/if}
</div>

<style>
  .chart {
    margin: 0;
  }
  /* The new reading is the solid one; the rest are what it is read against. */
  .plot-bar {
    fill: var(--tone);
  }
  .plot-bar.past {
    opacity: 0.42;
  }
  .under {
    fill: var(--tone-soft);
  }
  .broke {
    margin: 8px 0 0;
    font-size: var(--fs-fine);
    color: var(--muted);
  }
  .broke::before {
    content: "";
    display: inline-block;
    height: 11px;
    margin-right: 5px;
    border-left: 1px dashed var(--muted);
    vertical-align: -2px;
  }
  /* Seven years on a phone stand shoulder to shoulder; every other one reads,
     counted from the newest. */
  @media (max-width: 640px) {
    .thin .plot-tick:nth-last-child(even) {
      display: none;
    }
  }
</style>
