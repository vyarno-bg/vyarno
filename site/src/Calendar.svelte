<script>
  /**
   * `/kalendar/`: the newest figures, drawn, and when the next of each is out.
   *
   * Every row is worked out at build time from the committed payloads and the
   * windows `release_calendar.py` watches (`view/releases.js`), and reaches
   * this component as `virtual:release-rows`, so the page fetches nothing and
   * its prerendered copy is already the whole page. The reader's tab adds only
   * what is a question for their clock: which figure is still news, which entry
   * is expected now and which is late. A verdict baked into the build would go
   * stale before the next one.
   */
  import { onMount } from "svelte";
  import { rows } from "virtual:release-rows";
  import FigureCard from "./lib/FigureCard.svelte";
  import NextQuestions from "./lib/NextQuestions.svelte";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import { COPY, t } from "./lib/content.js";
  import { lang, langHref } from "./lib/stores.js";
  import { sofiaDay } from "./lib/view/freshness.js";
  import {
    FEED,
    aheadByMonth,
    beside,
    board,
    comingUp,
    dayWords,
    daysWords,
    figurePeriod,
    forPeriod,
    latestByDay,
    officialCalendars,
    releaseIsLate,
    releaseIsNear,
    soonest,
  } from "./lib/view/calendar.js";

  const { servedLang = null } = $props();
  if (servedLang) lang.set(servedLang);

  // Empty at build, so the prerender calls nothing late (`releaseIsLate`).
  let today = $state("");
  onMount(() => {
    today = sofiaDay(Date.now());
  });

  const LANGS = ["bg", "en"];

  const ahead = comingUp(rows);
  const months = aheadByMonth(ahead);
  const cards = board(rows);
  const latest = latestByDay(beside(rows));
  const calendars = officialCalendars(rows);
  const first = $derived(soonest(ahead, today));

  /** Several names as one quoted list: «A“, „B» inside the sentence's own quotes. */
  const quoted = (names, l) => names.map((name) => name[l]).join(l === "bg" ? "“, „" : "”, “");
</script>

<SiteHeader page="/kalendar/" tagline={COPY.taglineCalendar} />

<main id="main" class="wrap cal">
  <h1>
    <span class="l-bg">{COPY.calH1.bg}</span>
    <span class="l-en">{COPY.calH1.en}</span>
  </h1>
  {#if first}
    <p class="lede">
      {#each LANGS as l (l)}
        <a class="l-{l}" href="#cal-next">
          {t(COPY.calLede, l, {
            when: daysWords(first.days.slice(0, 1), l),
            names: quoted(first.names, l),
          })}
        </a>
      {/each}
    </p>
  {/if}

  <ol class="board">
    {#each cards as card, i (card.id)}
      <FigureCard {card} {today} lead={i === 0} />
    {/each}
  </ol>

  <div class="pair">
    <section aria-labelledby="cal-next">
      <h2 id="cal-next">
        <span class="l-bg">{COPY.calNextH.bg}</span>
        <span class="l-en">{COPY.calNextH.en}</span>
      </h2>
      {#each months as { key, items } (key)}
        <h3>
          {#each LANGS as l (l)}
            <span class="l-{l}">{key ? forPeriod(key, l) : t(COPY.calNoMonth, l)}</span>
          {/each}
        </h3>
        <ol class="rows ahead">
          {#each items as entry (entry.key)}
            {@const late = releaseIsLate(entry, today)}
            {@const near = releaseIsNear(entry, today)}
            <li data-key={entry.key} class:late class:near>
              {#each LANGS as l (l)}
                <div class="row l-{l}">
                  <p class="when">
                    {entry.days.length
                      ? daysWords(entry.days, l)
                      : t(COPY.calEveryYears, l, { n: entry.step })}
                  </p>
                  <div class="what">
                    {#each entry.names as name (name.bg)}<b>{name[l]}</b>{/each}
                    {#if entry.why}
                      <span class="sub">{entry.why[l]}</span>
                    {:else if entry.period}
                      <span class="sub">
                        {t(COPY.calFor, l, {
                          p: forPeriod(entry.period, l),
                        })}{#if entry.days.length > 1},
                          {t(COPY.calTwice, l)}{/if}
                      </span>
                    {/if}
                    {#if late}
                      <span class="flag">{t(COPY.calLate, l)}</span>
                    {:else if near}
                      <span class="soon">{t(COPY.calNear, l)}</span>
                    {/if}
                  </div>
                </div>
              {/each}
            </li>
          {/each}
        </ol>
      {/each}
    </section>

    <section aria-labelledby="cal-latest">
      <h2 id="cal-latest">
        <span class="l-bg">{COPY.calLatestH.bg}</span>
        <span class="l-en">{COPY.calLatestH.en}</span>
      </h2>
      {#each latest as { key, items } (key)}
        <h3>
          {#each LANGS as l (l)}
            <time class="l-{l}" datetime={key}>{key ? dayWords(key, l, true) : "—"}</time>
          {/each}
        </h3>
        <ol class="rows latest">
          {#each items as row (row.key)}
            <li data-key={row.key}>
              {#each LANGS as l (l)}
                <a class="lead l-{l}" href={langHref(row.href, l)}>
                  <b>{row.name[l]}</b>
                  {#if row.figure}<span class="v">{row.figure.value[l]}</span>{/if}
                  <span class="sub">
                    {#if row.figure}{row.figure.what[l]},{/if}
                    {figurePeriod(row, l, today)}{row.mark?.[l]}
                  </span>
                </a>
              {/each}
            </li>
          {/each}
        </ol>
      {/each}
    </section>
  </div>

  <section class="end">
    <p class="note">
      {#each LANGS as l (l)}
        <span class="l-{l}">
          {t(COPY.calNote, l)}
          {#each calendars as official (official.href.bg)}
            <a class="ext" href={official.href[l]} target="_blank" rel="noopener noreferrer">
              {official.name[l]}
            </a>
          {/each}
        </span>
      {/each}
    </p>
    <details class="method">
      <summary class="disclose">
        <span class="dc-caret" aria-hidden="true">›</span>
        <span class="l-bg">{COPY.calHowH.bg}</span>
        <span class="l-en">{COPY.calHowH.en}</span>
      </summary>
      <p class="opened">
        <span class="l-bg">{COPY.calHowBody.bg}</span>
        <span class="l-en">{COPY.calHowBody.en}</span>
      </p>
    </details>
    <p class="note">
      {#each LANGS as l (l)}
        <a class="l-{l}" href={langHref(FEED, l)} type="application/atom+xml">
          {t(COPY.calFeed, l)}
        </a>
      {/each}
    </p>
  </section>

  <NextQuestions from="calendar" />
</main>

<SiteFooter page="calendar" />

<style>
  /* A link in the lede, because a reader who came for what is next has it one
     tap away and not under twelve cards. */
  .lede a {
    color: inherit;
    text-decoration-color: var(--control-line);
    text-decoration-thickness: 1px;
    text-underline-offset: 0.2em;
  }
  .board {
    display: grid;
    gap: 12px;
    margin: 16px 0 0;
    padding: 0;
    list-style: none;
  }
  /* Two in a row under the newest, and one left over closes its row. */
  @media (min-width: 641px) {
    .board {
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 18px;
      margin-top: 20px;
    }
    .board > :global(li) {
      grid-column: span 3;
    }
    .board > :global(.lead),
    .board > :global(li:last-child:nth-child(even)) {
      grid-column: 1 / -1;
    }
  }
  /* The newest stands two cards wide, with the rest in threes beside and under
     it. The one or two a last row would leave over share it by halves, with the
     row above where it is one: across the page a chart is half a screen tall. */
  @media (min-width: 1024px) {
    .board > :global(li:nth-child(n)) {
      grid-column: span 2;
    }
    .board > :global(.lead:nth-child(n)) {
      grid-column: span 4;
    }
    .board > :global(li:nth-last-child(4):nth-child(3n)),
    .board > :global(li:nth-last-child(4):nth-child(3n) ~ li),
    .board > :global(li:nth-last-child(2):nth-child(3n)),
    .board > :global(li:nth-last-child(2):nth-child(3n) ~ li) {
      grid-column: span 3;
    }
  }
  section {
    margin-top: 32px;
  }
  /* A link to #cal-next lands here, clear of the stuck masthead. */
  h2 {
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  h3 {
    margin: 18px 0 0;
    padding-bottom: 6px;
    border-bottom: 1px solid var(--control-line);
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--muted);
  }
  /* A month's name opens the line here, and ::first-letter needs a box. */
  h3 > * {
    display: inline-block;
  }
  h3 > *::first-letter {
    text-transform: uppercase;
  }
  .rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .rows > li {
    border-bottom: 1px solid var(--rule);
  }
  /* `display` here is on a half of a language pair, and the pair's hiding
     rule outranks a single class. */
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 16px;
    padding: 11px 0;
  }
  /* The days keep a column of their own until enlarged text needs the line. */
  .when {
    flex: 0 1 8.5rem;
  }
  .what {
    flex: 1 1 8.5rem;
    min-width: 0;
  }
  /* The figure stands beside the words that say what it counts, under the
     name: on the name's own line it reads as a figure for all of it. */
  .lead {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 16px;
    align-items: baseline;
    padding: 11px 0;
    color: inherit;
    text-decoration: none;
  }
  .lead:hover b {
    color: var(--real-ink);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .when,
  .what b,
  .lead b {
    margin: 0;
    font-size: var(--fs-lead);
    line-height: 1.35;
  }
  .when {
    font-weight: 600;
    text-wrap: balance;
  }
  .what b {
    display: block;
    font-weight: 400;
  }
  .what b + b {
    margin-top: 6px;
  }
  .lead b {
    font-weight: 400;
  }
  .v {
    font-size: var(--fs-h3);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .sub {
    display: block;
    margin-top: 2px;
    font-size: var(--fs-small);
    line-height: 1.4;
    color: var(--ink-2);
  }
  .lead b {
    grid-column: 1 / -1;
  }
  .lead .sub {
    grid-area: 2 / 1;
  }
  .lead .v {
    grid-area: 2 / 2;
  }
  .flag,
  .soon {
    display: inline-block;
    margin-top: 6px;
    padding: 2px 10px;
    /* No edge and square corners: a pill with one is the filter above, pressed. */
    border-radius: var(--radius);
    background: var(--real-soft);
    color: var(--real-ink);
    font-size: var(--fs-small);
    font-weight: 600;
  }
  /* `DataLate`'s colours, so a late entry reads as the same news the pages
     raise for a late figure. */
  .flag {
    background: var(--erode-soft);
    color: var(--erode-ink);
  }
  .end {
    margin-top: 40px;
  }
  .note {
    max-width: var(--measure);
    margin: 10px 0 0;
    font-size: var(--fs-body);
    line-height: 1.5;
    color: var(--ink-2);
  }
  .note a {
    margin-right: 14px;
    color: var(--real-ink);
    text-decoration-thickness: 1px;
    text-underline-offset: 0.2em;
  }
  .method {
    margin-top: 10px;
  }
  @media (pointer: coarse) {
    .note a {
      padding-block: 10px;
    }
  }
</style>
