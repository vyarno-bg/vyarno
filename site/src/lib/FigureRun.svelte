<!--
  One figure's picture: its run of readings, or the few places that lead its
  ranking. The cards of `/kalendar/` are drawn with it, and so is the picture of
  every published figure that is sent (`sheets/figure.js`), so that what arrives
  is what was on the page.

  `card` is `view/board.js`'s. `sheet` draws it at the size a phone shows a
  picture at, without the number the sheet over it has said.
-->
<script>
  import { COPY, t } from "./content.js";
  import SeriesChart from "./SeriesChart.svelte";
  import { lang } from "./stores.js";
  import { forPeriod } from "./view/calendar.js";

  const { card, sheet = false, w = 400, h = 220, years = 5, thin = false } = $props();
</script>

{#snippet drawn()}
  {#if card.form === "ranks"}
    {#if card.over}
      <p class="over">{card.over[$lang]}</p>
    {/if}
    <ol class="order">
      {#each card.rows as row (row.name.bg)}
        <li class:own={row.own} class:average={row.average}>
          <span class="who">
            <span class="l-bg">{row.name.bg}</span>
            <span class="l-en">{row.name.en}</span>
          </span>
          <span class="much">
            <span class="l-bg">{row.text.bg}</span>
            <span class="l-en">{row.text.en}</span>
          </span>
          <span class="bar" aria-hidden="true"><i style="width:{row.width}%"></i></span>
        </li>
      {/each}
    </ol>
  {:else}
    <SeriesChart
      series={card}
      {w}
      {h}
      {years}
      {thin}
      bare={sheet}
      aria={t(COPY.newAria, $lang, {
        name: card.draws[$lang],
        from: forPeriod(card.points[0].period, $lang),
        to: card.when[$lang],
        value: card.value[$lang],
      })}
    />
  {/if}
{/snippet}

{#if sheet}
  <div class={["art", card.of && `of-${card.of}`]}>{@render drawn()}</div>
{:else}
  {@render drawn()}
{/if}

<style>
  .art {
    margin-top: 14px;
  }
  .over {
    margin: 0 0 8px;
    font-size: var(--fs-small);
    line-height: 1.4;
    color: var(--ink-2);
  }
  /* Beside a taller card the rows share its height and their bars thicken. */
  .order {
    display: grid;
    flex: 1;
    gap: 9px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .order li {
    display: grid;
    grid-template-rows: min-content minmax(5px, auto);
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 3px 12px;
    align-items: baseline;
    font-size: var(--fs-small);
    line-height: 1.3;
    color: var(--ink-2);
  }
  .much {
    font-variant-numeric: tabular-nums;
  }
  .own {
    font-weight: 600;
  }
  .order .own {
    color: var(--ink);
  }
  .bar {
    display: grid;
    grid-column: 1 / -1;
    align-self: stretch;
    min-height: 5px;
    max-height: 14px;
  }
  .bar i {
    border-radius: 0 3px 3px 0;
    background: var(--tone);
    opacity: 0.42;
  }
  .own .bar i {
    opacity: 1;
  }
  .average .bar i {
    background: var(--ink);
    opacity: 1;
  }
</style>
