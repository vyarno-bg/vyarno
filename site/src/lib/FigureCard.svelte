<!--
  One new figure on `/kalendar/`: the day it came and whose it is, its name, the
  number with the period it is for, and the run of readings or the ranking it is
  read in. Each is said once, and under a chart the number is the chart's own: it
  follows a finger along the picture and comes back to the newest.

  The card is `view/board.js`'s, built with the page. All this adds is the
  picture, the way to send it (`sheets/figure.js`) and, once the reader's clock
  is in, whether the figure is still news.
-->
<script>
  import { COPY } from "./content.js";
  import Reading from "./Reading.svelte";
  import FigureRun from "./FigureRun.svelte";
  import SendFigure from "./SendFigure.svelte";
  import { lang, langHref } from "./stores.js";
  import { dayWords, isNews } from "./view/calendar.js";

  const { card, lead = false, today = "" } = $props();

  const LANGS = ["bg", "en"];
</script>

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
    {#if isNews(card.since, today)}
      <span class="new">
        <span class="l-bg">{COPY.newMark.bg}</span>
        <span class="l-en">{COPY.newMark.en}</span>
      </span>
    {/if}
  </div>

  <h2>
    {#each LANGS as l (l)}
      <a class="l-{l}" href={langHref(card.href, l)}>{card.name[l]}</a>
    {/each}
  </h2>

  {#if card.form === "ranks"}
    <Reading
      said={{ values: [{ text: card.value[$lang] }], when: card.when[$lang] }}
      what={card.what}
    />
    <FigureRun {card} />
  {:else}
    <FigureRun {card} {...lead ? { w: 640, h: 340, years: 7 } : { w: 300, h: 150, years: 4 }} />
  {/if}

  {#if card.note}
    <p class="note">{card.note[$lang]}</p>
  {/if}
  <p class="foot">
    <SendFigure {card} />
  </p>
</li>

<style>
  .card {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 14px 18px 16px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  .came {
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
  /* On the card's edge, where it takes no room from the byline: the verdict waits
     for the reader's clock, and a line that broke anew then would move the cards
     under it. */
  .new {
    position: absolute;
    top: 0;
    right: 17px;
    transform: translateY(-50%);
    padding: 0 7px;
    line-height: 1.25rem;
    border-radius: var(--radius);
    /* The wash is see-through, and the edge ran through the word. */
    background: linear-gradient(var(--real-soft) 0 0), var(--surface);
    color: var(--real-ink);
    font-weight: 600;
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
  /* The site's own sign of a way onward, on a title that looks like nothing else
     to press. The «/ ""» keeps it out of the link's name. */
  h2 a::after {
    content: "\00a0→" / "";
    color: var(--real-ink);
  }
  h2 a:hover {
    color: var(--real-ink);
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 3px;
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
  .note {
    margin: 12px 0 0;
    font-size: var(--fs-small);
    line-height: 1.4;
    color: var(--muted);
  }
  /* The card's own edge is the room a thumb needs under the button. */
  .foot {
    --under-send: 0px;
    margin: 10px 0 0;
  }
  /* Its one button answers nothing without a script (`Send.svelte`). */
  @media (scripting: none) {
    .foot {
      display: none;
    }
  }
  .lead h2 {
    font-size: var(--fs-h2);
  }
  .lead :global(.figure b) {
    font-size: var(--fs-hero);
    line-height: 1.1;
  }
  .lead :global(.what),
  .lead :global(.told) {
    font-size: var(--fs-body);
  }
  /* Beside a card of half its width the newest reads across: the figure, then its
     picture, which over the whole card would stand half a screen tall. */
  @media (min-width: 1024px) {
    .lead > :global(.chart .plotted) {
      display: grid;
      grid-template-columns: minmax(0, 4fr) minmax(0, 9fr);
      column-gap: 28px;
      align-items: end;
    }
    .lead :global(.figure) {
      gap: 8px;
      align-self: start;
    }
    .lead :global(.told) {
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
