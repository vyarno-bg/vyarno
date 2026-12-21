<script>
  /**
   * `/kalendar/`: what was refreshed last, and when the next of each is due.
   *
   * Every row is worked out at build time from the committed payloads and the
   * windows `release_calendar.py` watches (`view/releases.js`), and reaches
   * this component as `virtual:release-rows`, so the page fetches nothing and
   * its prerendered copy is already the whole page. The one thing left to the
   * reader's tab is whether an entry is late, because that is a question for
   * their clock and a verdict baked into the build goes stale before the next.
   */
  import { onMount } from "svelte";
  import { rows } from "virtual:release-rows";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import { COPY, t } from "./lib/content.js";
  import { dateShort, periodLong } from "./lib/format.js";
  import { lang, langHref } from "./lib/stores.js";
  import { toolAt } from "./lib/nav.js";
  import { sofiaDay } from "./lib/view/freshness.js";
  import { FEED, comingUp, latestFirst, releaseIsLate, windowWords } from "./lib/view/calendar.js";

  const { servedLang = null } = $props();
  if (servedLang) lang.set(servedLang);

  // Empty at build, so the prerender calls nothing late (`releaseIsLate`).
  let today = $state("");
  onMount(() => {
    today = sofiaDay(Date.now());
  });

  const latest = latestFirst(rows);
  const ahead = comingUp(rows);

  const LANGS = ["bg", "en"];

  /** The period as the row's own page states it: a month, a quarter, a day. */
  const period = (row, l) =>
    row.periodIsDay ? dateShort(row.period, l) : periodLong(row.period, l);

  /** The page a row links to, by the name the masthead gives it. */
  const pageOf = (href) => toolAt(href) ?? toolAt(String(href).split("#")[0]);
</script>

<SiteHeader page="/kalendar/" tagline={COPY.taglineCalendar} />

<main id="main" class="wrap cal">
  <h1>
    <span class="l-bg">{COPY.calH1.bg}</span>
    <span class="l-en">{COPY.calH1.en}</span>
  </h1>
  <p class="lede">
    <span class="l-bg">{COPY.calLede.bg}</span>
    <span class="l-en">{COPY.calLede.en}</span>
  </p>
  <p class="feed">
    {#each LANGS as l (l)}
      <a class="go l-{l}" href={langHref(FEED, l)} type="application/atom+xml">
        {t(COPY.calFeed, l)}
      </a>
    {/each}
  </p>

  <section aria-labelledby="cal-latest">
    <h2 id="cal-latest">
      <span class="l-bg">{COPY.calLatestH.bg}</span>
      <span class="l-en">{COPY.calLatestH.en}</span>
    </h2>
    <p class="note">
      <span class="l-bg">{COPY.calLatestNote.bg}</span>
      <span class="l-en">{COPY.calLatestNote.en}</span>
    </p>
    <ol class="rows latest">
      {#each latest as row (row.key)}
        {@const to = pageOf(row.href)}
        <li data-key={row.key}>
          {#each LANGS as l (l)}
            <div class="row l-{l}">
              <time class="when mono" datetime={row.asOf}>
                {row.asOf ? dateShort(row.asOf, l) : "—"}
              </time>
              <p class="what">
                <b>{row.name[l]}</b>, {period(row, l)}{#if row.flash}
                  <span class="flash">({t(COPY.srcFlash, l)})</span>{/if}
              </p>
              {#if row.figure}
                <!-- A figure for another period than the row's says which. -->
                <p class="fig">
                  <b class="mono">{row.figure.value[l]}</b>
                  {row.figure.what[l]}{#if row.figure.period}, {row.figure.period[l]}{/if}
                </p>
              {/if}
              {#if to}
                <a class="go" href={langHref(row.href, l)}>
                  {t(COPY.calOnPage, l, { page: to.label[l] })} →
                </a>
              {/if}
            </div>
          {/each}
        </li>
      {/each}
    </ol>
  </section>

  <section aria-labelledby="cal-next">
    <h2 id="cal-next">
      <span class="l-bg">{COPY.calNextH.bg}</span>
      <span class="l-en">{COPY.calNextH.en}</span>
    </h2>
    <p class="note">
      <span class="l-bg">{COPY.calNextNote.bg}</span>
      <span class="l-en">{COPY.calNextNote.en}</span>
    </p>
    <ol class="rows ahead">
      {#each ahead as entry (entry.key)}
        {@const late = releaseIsLate(entry, today)}
        <li data-key={entry.key} class:late>
          {#each LANGS as l (l)}
            <div class="row l-{l}">
              <p class="what"><b>{entry.names.map((name) => name[l]).join(", ")}</b></p>
              {#if entry.period}
                <p class="next">{t(COPY.calNext, l, { p: periodLong(entry.period, l) })}</p>
              {/if}
              {#if entry.window}
                <p class="window">{windowWords(entry.window, l)}</p>
              {/if}
              {#if entry.unit === "year" && entry.step > 1}
                <p class="window">{t(COPY.calEveryYears, l, { n: entry.step })}</p>
              {/if}
              {#if entry.why}
                <p class="window">{entry.why[l]}</p>
              {/if}
              {#if late}
                <p class="flag">{t(COPY.calLate, l)}</p>
              {/if}
              {#if entry.calendar}
                <a
                  class="ext"
                  href={entry.calendar.href[l]}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {entry.calendar.name[l]} ↗
                </a>
              {/if}
            </div>
          {/each}
        </li>
      {/each}
    </ol>
  </section>

  <section aria-labelledby="cal-how">
    <h2 id="cal-how">
      <span class="l-bg">{COPY.calHowH.bg}</span>
      <span class="l-en">{COPY.calHowH.en}</span>
    </h2>
    <p class="body">
      <span class="l-bg">{COPY.calHowBody.bg}</span>
      <span class="l-en">{COPY.calHowBody.en}</span>
    </p>
  </section>
</main>

<SiteFooter page="calendar" />

<style>
  .cal {
    max-width: var(--maxw);
    padding-block: 30px 10px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  h1 {
    margin: 0 0 10px;
    font-family: var(--serif);
    font-size: var(--fs-title);
    line-height: 1.15;
  }
  .lede,
  .body {
    max-width: var(--measure);
    margin: 0;
    font-size: var(--fs-lead);
    color: var(--ink-2);
  }
  .feed {
    margin: 6px 0 0;
  }
  section {
    margin-top: 36px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  /* `/vsichko/`'s register for a section's name: the two lists are the
     page's own structure, as the groups are there. */
  h2 {
    margin: 0 0 6px;
    font-size: var(--fs-body);
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--muted);
    /* A link to #cal-next lands here, clear of the stuck masthead. */
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  .note {
    max-width: var(--measure);
    margin: 0 0 14px;
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }
  .rows {
    margin: 0;
    padding: 0;
    list-style: none;
    border-top: 1px solid var(--line);
  }
  .rows > li {
    border-bottom: 1px solid var(--line);
  }
  /* One row a line on a phone, stacked; on a desktop the date takes a column
     of its own so the list reads down the dates. `display` here is on a half
     of a language pair, and the pair's hiding rule outranks it. */
  .row {
    display: grid;
    gap: 4px;
    padding: 14px 0;
  }
  .row > * {
    margin: 0;
  }
  .when {
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .what {
    font-size: var(--fs-lead);
  }
  .flash,
  .window {
    color: var(--ink-2);
    font-size: var(--fs-meta);
  }
  .fig {
    font-size: var(--fs-body);
    color: var(--ink-2);
  }
  .fig b {
    font-size: var(--fs-h3);
    color: var(--ink);
    margin-right: 4px;
  }
  .next {
    font-size: var(--fs-body);
  }
  .go,
  .ext {
    justify-self: start;
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: var(--real-ink);
    font-size: var(--fs-meta);
    font-weight: 600;
  }
  /* `DataLate`'s colours, so a late entry reads as the same news the pages
     raise for a late figure. */
  .flag {
    justify-self: start;
    padding: 2px 10px;
    border: 1px solid var(--erode);
    border-radius: var(--radius-pill);
    background: var(--erode-soft);
    color: var(--erode-ink);
    font-size: var(--fs-small);
    font-weight: 600;
  }
  @media (min-width: 760px) {
    .latest .row {
      grid-template-columns: 9.5rem 1fr;
      column-gap: 20px;
    }
    .latest .row > :not(.when) {
      grid-column: 2;
    }
    .latest .when {
      grid-row: 1 / span 3;
      padding-top: 3px;
    }
  }
</style>
