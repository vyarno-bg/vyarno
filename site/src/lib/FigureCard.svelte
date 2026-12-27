<!--
  One new figure on `/kalendar/`: the day it came and whose it is, its name, the
  number with the period it is for, and the run of readings or the ranking it is
  read in. Each is said once, and under a chart the number is the chart's own: it
  follows a finger along the picture and comes back to the newest.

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
</script>

<!-- The line `Plot.svelte` reads a point in, at the size of a card's figure. The
     sentence is about the newest, so while another point is read its place says
     what that one was a year before, and nothing under it moves. -->
{#snippet figure(said, room, moved = false)}
  <p class={card.points ? "reads figure" : "figure"}>
    <b class="hold" data-room={room.values[0].text}>{said.values[0].text}</b>
    <span class="dated">
      <span class="what">{card.what[$lang]}</span>
      <span class="when hold" data-room={room.when}>{said.when}</span>
    </span>
    {#if card.told || room.aside}
      <span class="told" class:moved>
        {#if card.told}<span class="sentence">{card.told[$lang]}</span>{/if}
        {#if room.aside}<span class="aside">{said.aside ?? ""}</span>{/if}
      </span>
    {/if}
  </p>
{/snippet}

<li class={["card", card.of && `of-${card.of}`]} class:lead data-figure={card.id}>
  <div class="came">
    {#each LANGS as l (l)}
      <p class="l-{l}">
        <time datetime={card.since}>{dayWords(card.since, l)}</time> ·
        <a class="from" href={card.from.href[l]} target="_blank" rel="noopener noreferrer">
          {card.from.who[l]}
        </a>{card.mark?.[l] ?? ""}
      </p>
    {/each}
    <!-- Its room is kept either way: the verdict waits for the reader's clock,
         and a byline that broke anew then would move the cards under it. -->
    <span class="new" class:off={!isNews(card.since, today)}>
      <span class="l-bg">{COPY.newMark.bg}</span>
      <span class="l-en">{COPY.newMark.en}</span>
    </span>
  </div>

  <h2>
    {#each LANGS as l (l)}
      <a class="l-{l}" href={langHref(card.href, l)}>{card.name[l]}</a>
    {/each}
  </h2>

  {#if card.form === "ranks"}
    {@const said = { values: [{ text: card.value[$lang] }], when: card.when[$lang] }}
    {@render figure(said, said)}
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
      head={figure}
      w={lead ? 640 : 300}
      h={lead ? 340 : 150}
      years={lead ? 7 : 4}
      thin={lead}
      aria={t(COPY.newAria, $lang, {
        name: card.draws[$lang],
        from: forPeriod(card.points[0].period, $lang),
        to: card.when[$lang],
        value: card.value[$lang],
      })}
    />
  {/if}

  {#if card.note}
    <p class="note">{card.note[$lang]}</p>
  {/if}
</li>

<style>
  .card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 14px 18px 16px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  .came {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 8px;
    font-size: var(--fs-small);
    line-height: 1.5rem;
    color: var(--muted);
  }
  .came p {
    margin: 0;
  }
  .from {
    color: var(--real-ink);
    text-decoration-thickness: 1px;
    text-underline-offset: 0.2em;
  }
  @media (pointer: coarse) {
    /* «NSI» alone is narrower than a finger's 24px. */
    .from {
      padding: 10px 4px;
      margin: -10px -4px;
    }
  }
  .new {
    flex: none;
    margin-left: auto;
    padding: 0 8px;
    border-radius: var(--radius);
    background: var(--real-soft);
    color: var(--real-ink);
    font-weight: 600;
  }
  .new.off {
    visibility: hidden;
  }
  h2 {
    margin: 4px 0 0;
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
    display: flex;
    flex-direction: column;
    flex-wrap: nowrap;
    gap: 2px;
    align-items: start;
    margin: 6px 0 14px;
    font-size: var(--fs-small);
    line-height: 1.4;
    color: var(--ink-2);
  }
  .figure b {
    font-size: var(--fs-figure);
    font-weight: 600;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.01em;
    white-space: nowrap;
    color: var(--ink);
  }
  .dated {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 10px;
  }
  .dated .when {
    flex: 0 1 auto;
    font-weight: 600;
    color: var(--ink);
  }
  .told {
    display: grid;
    min-height: 1.4em;
  }
  .told > * {
    grid-area: 1 / 1;
  }
  .moved .sentence,
  .told:not(.moved) .sentence ~ .aside {
    visibility: hidden;
  }
  .aside::first-letter {
    text-transform: uppercase;
  }
  /* Cards in one row stand their pictures on one line, and the room a shorter
     sentence leaves is over the picture. */
  .card :global(.chart),
  .card :global(.plotted) {
    display: flex;
    flex: 1;
    flex-direction: column;
    margin: 0;
  }
  .card :global(.plot) {
    margin-top: auto;
  }
  .over,
  .note {
    margin: 0;
    font-size: var(--fs-small);
    line-height: 1.4;
    color: var(--ink-2);
  }
  .over {
    margin-bottom: 8px;
  }
  .note {
    margin-top: 12px;
    color: var(--muted);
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
  .lead h2 {
    font-size: var(--fs-h2);
  }
  .lead .figure b {
    font-size: var(--fs-hero);
    line-height: 1.1;
  }
  .lead .what,
  .lead .told {
    font-size: var(--fs-body);
  }
  /* Beside a card of half its width the newest reads across: the figure, then its
     picture, which over the whole card would stand half a screen tall. */
  @media (min-width: 1024px) {
    .lead :global(.plotted) {
      display: grid;
      grid-template-columns: minmax(0, 4fr) minmax(0, 9fr);
      column-gap: 28px;
      align-items: end;
    }
    .lead .figure {
      gap: 8px;
      align-self: start;
    }
    .lead .told {
      margin-top: 8px;
    }
  }
  /* On paper the source is its whole address, which takes a line of its own. */
  @media print {
    .card {
      break-inside: avoid;
    }
  }
</style>
