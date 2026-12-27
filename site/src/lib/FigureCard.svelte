<!--
  One new figure on `/kalendar/`: the day it came, the number, and the run of
  readings or the ranking it is read in.

  The card is `view/board.js`'s, built with the page. All this adds is the
  picture and, once the reader's clock is in, whether the figure is still news.
-->
<script>
  import { COPY, t } from "./content.js";
  import SeriesChart from "./SeriesChart.svelte";
  import { lang, langHref } from "./stores.js";
  import { dayWords, forPeriod, isNews } from "./view/calendar.js";

  const { card, lead = false, today = "" } = $props();

  const LANGS = ["bg", "en"];
  // The small print under the period: the reading to set it beside, or what the
  // ranking leaves out.
  const small = $derived(card.was ?? card.note);
</script>

<li class="card" class:lead data-figure={card.id}>
  <p class="came">
    {#each LANGS as l (l)}
      <time class="l-{l}" datetime={card.since}>{dayWords(card.since, l)}</time>
    {/each}
    <!-- Its room is kept either way: the verdict waits for the reader's clock,
         and a card that grew a line then would move the ones under it. -->
    <span class="new" class:off={!isNews(card.since, today)}>
      <span class="l-bg">{COPY.newMark.bg}</span>
      <span class="l-en">{COPY.newMark.en}</span>
    </span>
  </p>

  <h2>
    {#each LANGS as l (l)}
      <a class="l-{l}" href={langHref(card.href, l)}>{card.name[l]}</a>
    {/each}
  </h2>

  <p class="figure">
    {#each LANGS as l (l)}
      <span class="l-{l}"><b>{card.value[l]}</b> <span class="what">{card.what[l]}</span></span>
    {/each}
  </p>

  {#if card.form === "ranks"}
    <ol class="order">
      {#each card.rows as row (row.name.bg)}
        <li class:own={row.own}>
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
    <div class="picture">
      <SeriesChart
        series={card}
        w={lead ? 640 : 300}
        h={lead ? 400 : 116}
        years={lead ? 7 : 4}
        thin={lead}
        aria={t(COPY.newAria, $lang, {
          name: card.name[$lang],
          from: forPeriod(card.points[0].period, $lang),
          to: card.when[$lang],
          value: card.value[$lang],
        })}
      />
    </div>
  {/if}

  <div class="foot">
    {#each LANGS as l (l)}
      <p class="l-{l}">
        <b>{card.when[l]}</b>{card.mark?.[l] ?? ""}
        {#if small}<span class="was">{small[l]}</span>{/if}
      </p>
      <a class="from l-{l}" href={card.from.href[l]} target="_blank" rel="noopener noreferrer">
        {card.from.who[l]}
      </a>
    {/each}
  </div>
</li>

<style>
  .card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 16px 18px 14px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  .came {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 1.5rem;
    margin: 0;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .new {
    padding: 1px 8px;
    border-radius: var(--radius);
    background: var(--real-soft);
    color: var(--real-ink);
    font-weight: 600;
  }
  .new.off {
    visibility: hidden;
  }
  h2 {
    margin: 2px 0 0;
    font-size: var(--fs-h3);
    line-height: 1.25;
  }
  h2 a {
    color: inherit;
    text-decoration: none;
  }
  h2 a:hover {
    color: var(--real-ink);
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 3px;
  }
  .figure {
    margin: 6px 0 0;
    line-height: 1.3;
  }
  .figure b {
    margin-right: 0.25rem;
    font-size: var(--fs-figure);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.01em;
    white-space: nowrap;
  }
  .what {
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .picture,
  .order {
    /* Cards in one row end level: the picture stands on the foot of its card
       and what is left over goes above it. */
    margin-top: auto;
    padding-top: 16px;
  }
  .order {
    margin-bottom: 0;
    padding-left: 0;
    list-style: none;
  }
  .order li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 2px 12px;
    align-items: baseline;
    font-size: var(--fs-small);
    line-height: 1.3;
    color: var(--ink-2);
  }
  .order li + li {
    margin-top: 7px;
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
    grid-column: 1 / -1;
    height: 5px;
  }
  .bar i {
    display: block;
    height: 100%;
    border-radius: 0 3px 3px 0;
    background: var(--real);
    opacity: 0.42;
  }
  .own .bar i {
    opacity: 1;
  }
  .foot {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    justify-content: space-between;
    gap: 4px 16px;
    margin-top: 12px;
    font-size: var(--fs-small);
    line-height: 1.4;
    color: var(--ink-2);
  }
  .foot p {
    margin: 0;
  }
  .foot b {
    font-weight: 600;
    color: var(--ink);
  }
  .was {
    display: block;
  }
  .from {
    flex: none;
    color: var(--real-ink);
    text-decoration-thickness: 1px;
    text-underline-offset: 0.2em;
  }
  @media (pointer: coarse) {
    .from {
      padding-block: 12px;
      margin-block: -12px;
    }
  }
  .lead h2 {
    font-size: var(--fs-h2);
  }
  .lead .figure b {
    margin-right: 0.4rem;
    font-size: var(--fs-hero);
  }
  .lead .what {
    font-size: var(--fs-lead);
  }
  /* On paper the source is its whole address, which takes a line of its own. */
  @media print {
    .card {
      break-inside: avoid;
    }
    .foot {
      display: block;
    }
  }
</style>
