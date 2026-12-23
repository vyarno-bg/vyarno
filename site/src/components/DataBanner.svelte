<!--
  One row between the header and the calculator: the official rate, the month it
  is from and the way to every other date, with a warning above it only when a
  figure has actually fallen behind.

  It is dated by the reference period, not by any fetch date: a reader quoting
  "inflation is 2.6%" needs to know it is June's. The fetch dates live in
  `DataPanel`, one per payload, beside the period each describes. And one row,
  because everything here stands between a stranger and the page's question.

  All of it describes the published payloads rather than anything the visitor
  typed, so they take their figures as props and hold no state beyond the panel's
  open flag, which App owns.
-->
<script>
  import { lang } from "$lib/stores.js";
  import { COPY, t } from "$lib/content.js";
  import { number, dateShort, periodLong } from "$lib/format.js";
  import WhenNext from "$lib/WhenNext.svelte";
  import DataPanel from "./DataPanel.svelte";

  // `let`, not `const`: `panelOpen` is `$bindable`, and a const destructure
  // cannot be reassigned. Same reason MethodDrawer's props are `let`.
  let {
    /** False until the payloads have loaded; the strip is absent before that. */
    dataReady = false,
    /**
     * The month the headline prices are FROM ("YYYY-MM") — the strip dates
     * itself by the figures, never by the day they were downloaded.
     */
    asOfDisplay = "",
    /** Official HICP annual rate, or null when the headline payload is absent. */
    headline = null,
    /** The month the headline rate describes, as "YYYY-MM". */
    headlineRefPeriod = "",
    /**
     * True when that rate is Eurostat's flash — their early all-items estimate
     * for the month, published ahead of the index and the divisions. The strip
     * says so, because the figure beside it moves when the full release lands
     * and nothing else on this line would tell a reader that.
     */
    headlineIsFlash = false,
    /**
     * True when the headline payload is itself one of the late ones, which
     * decides whether its figure is stamped or marked. See
     * calculator.svelte.js#headlineOverdue.
     */
    headlineOverdue = false,
    /**
     * The whole verdict from `view/freshness.js#dataNotice` — the overdue
     * payloads and the ones that never arrived, together.
     *
     * **The object rather than a flag and a count**, for the reason
     * `DataLate` gives: the pair that was here before could only describe the
     * late ones, so a payload that failed to fetch raised nothing at all. It
     * carries its own readiness gate, so this strip does not need a second one
     * — before `loadAll` resolves every payload reads as absent, which is the
     * alarm condition.
     */
    notice = { late: [], lateSince: "", gone: [], count: 0, show: false },
    /** Drawn as a card in the calculator's column, on a phone, and not as a
        band across the window under the masthead. */
    inset = false,
    /** One row per payload, for the panel. See view/freshness.js#dataAge. */
    dataRows = [],
    /** Bound: the panel's open state, persisted by App alongside the drawer's. */
    panelOpen = $bindable(false),
  } = $props();

  const fmtDate = (value) => dateShort(value, $lang);

  /**
   * The plural or the singular sentence, chosen by the count.
   *
   * One late payload out of eight is the commonest shape of this banner, and
   * both languages break on it — Bulgarian needs the participle to agree in the
   * singular, English needs "is". Picked here rather than inside the string
   * because neither language builds the singular by editing the plural.
   */
  const late = $derived(notice?.late ?? []);
  const gone = $derived(notice?.gone ?? []);
  const staleCopy = $derived(late.length === 1 ? COPY.dataStaleOne : COPY.dataStale);
  /**
   * The same singular/plural choice for the absent ones.
   *
   * These COUNT rather than name, which is the split `DataLate` argues: the
   * panel directly below this lists every payload with its own state, so the
   * banner's job is to send a reader who never opens it there.
   */
  const goneCopy = $derived(gone.length === 1 ? COPY.dataGoneBannerOne : COPY.dataGoneBanner);
  // Picked by the same count as the sentence above it: the hint's pronoun has
  // to agree, in both languages.
  const goneHint = $derived(gone.length === 1 ? COPY.dataGoneHintOne : COPY.dataGoneHint);
</script>

<!-- What the page is dated by. The rate where there is one, because it is the
     figure a reader can check; the month alone where that payload is absent;
     nothing where neither arrived, since «към —» is not a date.

     Each span states its OWN language, never `$lang`: both are in the DOM, the
     build writes them into `dist/index.html`, and a crawler reads both. The
     flash marker is the payload's, and it moves with the period it qualifies. -->
{#snippet dated()}
  {#if headline}
    <span class="off-fig" class:off-late={headlineOverdue}>
      <span class="l-bg">
        {t(COPY.headlineRateLead, "bg")}
        <b>{number(headline, 1, "bg")}%</b>, {periodLong(headlineRefPeriod, "bg")}{headlineIsFlash
          ? t(COPY.srcFlash, "bg")
          : ""}
      </span>
      <span class="l-en">
        {t(COPY.headlineRateLead, "en")}
        <b>{number(headline, 1, "en")}%</b>, {periodLong(headlineRefPeriod, "en")}{headlineIsFlash
          ? t(COPY.srcFlash, "en")
          : ""}
      </span>
    </span>
  {:else if asOfDisplay}
    <span class="as-of">
      <span class="l-bg">{t(COPY.dataAsOfLead, "bg")} {periodLong(asOfDisplay, "bg")}</span>
      <span class="l-en">{t(COPY.dataAsOfLead, "en")} {periodLong(asOfDisplay, "en")}</span>
    </span>
  {:else}
    <span></span>
  {/if}
{/snippet}

<!-- As-of data banner -->
{#if dataReady}
  <!-- A named region: the strip is drawn between the masthead and `main`, and
       outside every landmark a reader moving by landmark never reaches the
       dates the whole page is measured to. -->
  <section class="data-strip" class:inset aria-label={t(COPY.dataStripLabel, $lang)}>
    <!-- **Above the disclosure, because the disclosure is the answer to it.**
         Drawn after the panel, the reader met "7 of the figures are late" with
         the control that says WHICH seven already behind them, and opening it
         pushed the warning off a phone screen entirely — a thousand pixels of
         table between the alarm and the rows it is about. -->
    {#if gone.length}
      <!-- Above the late strip, because a figure that is not on the page at all
           outranks one that is merely old — and because the two can be up
           together, which is the shape a broken refresh actually has. -->
      <div class="stale-banner">
        <div class="wrap">
          <span class="mark" aria-hidden="true">⚠</span>
          <span class="said">
            <span class="l-bg">
              {t(goneCopy, "bg", { n: gone.length })}
              {t(goneHint, "bg")}
            </span>
            <span class="l-en">
              {t(goneCopy, "en", { n: gone.length })}
              {t(goneHint, "en")}
            </span>
          </span>
        </div>
      </div>
    {/if}

    {#if late.length}
      <div class="stale-banner">
        <div class="wrap">
          <span class="mark" aria-hidden="true">⚠</span>
          <span class="said">
            <span class="l-bg">
              {t(staleCopy, "bg", { n: late.length, date: fmtDate(notice.lateSince) })}
              {t(COPY.dataStaleHint, "bg")}
            </span>
            <span class="l-en">
              {t(staleCopy, "en", { n: late.length, date: fmtDate(notice.lateSince) })}
              {t(COPY.dataStaleHint, "en")}
            </span>
            <WhenNext />
          </span>
        </div>
      </div>
    {/if}

    <!-- One row, and all of it is the control: what dates the page on the left
         and the way to every date on the right.

         Gated on there being rows, because the build renders this strip with
         the payloads but WITHOUT a freshness verdict, which is a function of a
         clock the build does not share with the reader. It draws the row with
         nothing to press, so the served HTML has no disclosure that opens onto
         an empty table and the mount moves nothing. -->
    <div class="wrap data-strip-inner">
      {#if dataRows.length > 0}
        <DataPanel rows={dataRows} bind:open={panelOpen} lead={dated} />
      {:else}
        <p class="served">
          {@render dated()}
          <span class="held" aria-hidden="true">
            <span class="l-bg">{COPY.dataPanelToggle.bg}</span>
            <span class="l-en">{COPY.dataPanelToggle.en}</span>
            <span>+</span>
          </span>
        </p>
      {/if}
    </div>
  </section>
{/if}

<style>
  .data-strip {
    background: var(--paper-2);
    border-top: 1px solid var(--line-2);
    border-bottom: 1px solid var(--line-2);
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .inset {
    border: 1px solid var(--line-2);
    border-radius: 6px;
    overflow: hidden;
  }
  .inset .wrap {
    padding-inline: 14px;
  }
  /* `DataPanel`'s summary, restated for the build, which has no panel to draw:
     `verify_render_shell.mjs` holds the two to one height. */
  .served {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 14px;
    margin: 0;
    padding: 7px 0;
    line-height: 1.4;
  }
  @media (pointer: coarse) {
    .served {
      min-height: 44px;
    }
  }
  /* One line on a 390px phone, which is where a second one costs most. */
  @media (max-width: 820px) {
    .data-strip-inner {
      font-size: var(--fs-fine);
    }
  }
  .held {
    visibility: hidden;
    white-space: nowrap;
  }
  /* The verified official figure carries a single stamp-tick — an
     "on the record" mark, in the hue of what is right: red a screen further
     down is money lost. */
  .off-fig::before {
    content: "\2713\00a0";
    color: var(--real);
    font-weight: 700;
  }
  .off-fig::before,
  .off-fig :global(b) {
    /* The bold face is its own file: with the regular one in and this one
       still loading, the line holds Plex and the fallback, and a fallback that
       balances ascent and descent unlike Plex (Courier New does) would grow it
       a pixel and move everything under the strip twice. At 0 the strut alone
       sets the line, and the tick and the rate paint the same. */
    line-height: 0;
  }
  /* **A figure nobody has refreshed does not get the stamp.** The tick answers
     "is this the official number", and the rate here can be Eurostat's own AND
     400 days unfetched at once — so the stamp read as reassurance directly
     above a band saying the opposite. The warning below carries the words; this
     is the mark that stops the figure being taken at face value by a reader who
     never opens the panel (P4). */
  .off-fig.off-late::before {
    content: "\26A0\00a0";
    color: var(--erode);
  }
  .off-fig.off-late {
    color: var(--erode-ink);
  }
  /* The text is `--erode-ink` rather than `--erode` because it sits on the
     translucent band: `--erode` on that composite is 4.22:1 light and 4.45:1
     dark, under AA, and this is the sentence a reader gets on the day a
     payload stopped refreshing. The 1px rule is a border, which 1.4.11 asks
     3:1 of and `--erode` clears. Ruled on both edges because it now sits
     between the strip's own two rows rather than under all of them. */
  .stale-banner {
    background: var(--erode-soft);
    border-top: 1px solid var(--erode);
    border-bottom: 1px solid var(--erode);
    padding: 8px 0;
    color: var(--erode-ink);
    font-size: var(--fs-small);
  }
  .stale-banner .wrap {
    display: flex;
    align-items: baseline;
    gap: 9px;
  }
  /* **The mark sits on the first line and keeps its size.** Centred across a
     flex row it landed between the two lines of the commonest wording, beside
     neither, and at the band's own 13px the glyph is a speck — it comes from
     the system stack whatever else is loaded, because `⚠` is in no IBM Plex
     build (`tokens.css`). `flex: none` so it is never the thing that shrinks. */
  .mark {
    flex: none;
    font-size: var(--fs-strong);
    line-height: 1;
    color: var(--erode);
  }
  /* Capped, because the band spans the window and the strip's own `--maxw` is a
     measure for a two-column calculator. With seven payloads late the sentence
     names all seven, and at 1120px that is one 200-character line a reader
     loses their place in. */
  .said {
    max-width: var(--col);
    line-height: 1.5;
  }
</style>
