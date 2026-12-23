<!--
  Every payload the page depends on, one row each: how fresh it is, what it
  feeds, the period it describes, the day we fetched it, and a link to the
  publisher.

  The reader-facing side of P3 ("every number is sourced, dated and clickable").
  The method drawer's source line says which datasets feed the page; this says
  what each one produced, when, and whether it is current. `verify_wiring.mjs`
  holds the same rule from the other direction — no upstream is cited that feeds
  nothing.

  A single date cannot answer "how fresh is this page" honestly, because there
  are eight of them on three different release rhythms. So the answer is the
  eight, visible.

  Rows come from `view/freshness.js#dataAge`, computed from the manifest in `payloads.js`.
  This component picks words and colours and nothing else.
-->
<script>
  import { lang } from "$lib/stores.js";
  import { COPY, t } from "$lib/content.js";
  import { scrollCue } from "$lib/scrollCue.js";
  import { dateShort, periodLong, httpUrl } from "$lib/format.js";
  import WhenNext from "$lib/WhenNext.svelte";

  let {
    /** Rows from `view/freshness.js#dataAge`. One per manifest payload, in panel order. */
    rows = [],
    /** What the page is dated by, drawn on the control's own row. */
    lead,
    /** Bound: the panel's own open state, which App persists like the drawer's. */
    open = $bindable(false),
  } = $props();

  /** The status word under a row's dot. `{n}` is only used by the overdue one. */
  const statusCopy = (row) =>
    ({
      fresh: t(COPY.dataRowFresh, $lang),
      due: t(COPY.dataRowDue, $lang),
      // A lapsed statute is overdue by its own last day, not by our fetch.
      overdue: row.lapsedOn
        ? t(COPY.dataRowLapsed, $lang, { date: dateShort(row.lapsedOn, $lang) })
        : t(COPY.dataRowOverdue, $lang, { n: row.daysOld ?? 0 }),
      absent: t(COPY.dataRowAbsent, $lang),
    })[row.status];

  /**
   * A row's period, formatted for the language.
   *
   * Two shapes reach here, both normalised in `payloads.js`: a pipeline period
   * label ("2026-06", "2026-Q1", "2026") for a statistical series, and an ISO
   * day for `city_price`, a listings average whose reference is the page on the
   * day it was read. Both formatters constrain the shape and return an em dash
   * for anything else, so nothing from a payload reaches the DOM unchecked
   * (format.js, verify_template_safety.mjs).
   */
  const periodCopy = (row) =>
    row.refPeriod === null
      ? "—"
      : row.refPeriodIsDayDate
        ? dateShort(row.refPeriod, $lang)
        : periodLong(row.refPeriod, $lang);

  /**
   * A row's publisher, named in the reader's language. A payload carries a
   * pipeline id, and printed raw «nsi» and «legislation» are the English words
   * in a Bulgarian table. An id with no entry prints as itself.
   */
  const PUBLISHERS = {
    eurostat: [COPY.srcEurostat],
    nsi: [COPY.srcNsi],
    ecb: [COPY.crdWhoseEcb],
    bnb: [COPY.srcBnb],
    "ecb+bnb": [COPY.crdWhoseEcb, COPY.srcBnb],
    legislation: [COPY.srcGazette],
    "imot.bg": [COPY.howSrcImot],
  };
  const sourceCopy = (id) => PUBLISHERS[id]?.map((name) => t(name, $lang)).join(" + ") ?? id ?? "—";
</script>

<!-- `.numbers` keeps it off paper, where every source prints beside its figure
     and this table would stand over the page's own title. -->
<details class="datapanel numbers" bind:open>
  <summary class="tap">
    {@render lead?.()}
    <span class="opens">
      <span class="l-bg">{COPY.dataPanelToggle.bg}</span>
      <span class="l-en">{COPY.dataPanelToggle.en}</span>
      <span class="plus" aria-hidden="true">+</span>
    </span>
  </summary>

  <h2 class="mono">
    <span class="l-bg">{COPY.dataPanelTitle.bg}</span>
    <span class="l-en">{COPY.dataPanelTitle.en}</span>
  </h2>

  <!-- A real table: eight rows of four parallel facts is tabular data, and a
       screen reader announcing "период, юни 2026" beats a bare string. The
       scroll sits on the wrapper so the page body never scrolls sideways, and
       the wrapper is a named tab stop: between the phone stack and about 700px
       no key reaches the last two columns otherwise. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    class="scroll"
    use:scrollCue
    role="region"
    tabindex="0"
    aria-label={t(COPY.dataPanelTitle, $lang)}
  >
    <table class="mono">
      <thead>
        <tr>
          <th scope="col" class="col-name">
            <span class="l-bg">{COPY.dataPanelHeadWhat.bg}</span>
            <span class="l-en">{COPY.dataPanelHeadWhat.en}</span>
          </th>
          <th scope="col">
            <span class="l-bg">{COPY.dataPanelHeadPeriod.bg}</span>
            <span class="l-en">{COPY.dataPanelHeadPeriod.en}</span>
          </th>
          <th scope="col">
            <span class="l-bg">{COPY.dataPanelHeadFetched.bg}</span>
            <span class="l-en">{COPY.dataPanelHeadFetched.en}</span>
          </th>
          <th scope="col">
            <span class="l-bg">{COPY.dataPanelHeadSource.bg}</span>
            <span class="l-en">{COPY.dataPanelHeadSource.en}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {#each rows as row (row.key)}
          <tr class:absent={row.status === "absent"}>
            <th scope="row" class="col-name">
              <span class="dot dot-{row.status}" aria-hidden="true"></span>
              <span class="rowname">
                <span class="l-bg">{row.name.bg}</span>
                <span class="l-en">{row.name.en}</span>
              </span>
              <!-- What it produces on the page, and its freshness in words.
                   The words carry the status for anyone who cannot see the
                   dot's colour. -->
              <span class="feeds">
                <span class="l-bg">{row.feeds.bg}</span>
                <span class="l-en">{row.feeds.en}</span>
                <span class="status status-{row.status}"> · {statusCopy(row)}</span>
              </span>
            </th>
            <!-- The period and the day we fetched it are a PAYLOAD's two
                 dates, not anything written in this repository, and they are
                 kept in their own elements rather than interpolated into a
                 sentence — the words around them are copy and are checked by
                 `verify_copy.mjs`, the figures are the payload's and are
                 gated where they are produced (`validate.py`, and
                 `verify_view_freshness.mjs` for what the panel does with
                 them). A named vintage's label — «форма: Евростат SES»,
                 copy — sits beside the period it labels, not inside it. -->
            <td data-k={t(COPY.dataPanelHeadPeriod, $lang)}>
              {periodCopy(row)}
              <!-- A payload on more than one release names every one of them.
                   Dating `salary_dist` by its anchor quarter alone would
                   present a four-year-old survey's dispersion as this
                   quarter's, and `credit` runs on three. -->
              {#each row.refPeriodsBeside as beside (beside.period)}
                <span class="second">
                  <span class="l-bg">
                    {beside.label.bg}
                    {periodLong(beside.period, "bg")}
                  </span>
                  <span class="l-en">
                    {beside.label.en}
                    {periodLong(beside.period, "en")}
                  </span>
                </span>
              {/each}
            </td>
            <td data-k={t(COPY.dataPanelHeadFetched, $lang)}>
              {row.asOf ? dateShort(row.asOf, $lang) : "—"}
            </td>
            <td data-k={t(COPY.dataPanelHeadSource, $lang)}>
              {#if httpUrl(row.sourceUrl)}
                <a href={httpUrl(row.sourceUrl)} target="_blank" rel="noopener noreferrer">
                  {sourceCopy(row.source)}
                </a>
              {:else}
                {sourceCopy(row.source)}
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <p class="note">
    <span class="l-bg">{COPY.dataPanelNote.bg}</span>
    <span class="l-en">{COPY.dataPanelNote.en}</span>
    <WhenNext />
  </p>
</details>

<style>
  .datapanel[open] {
    padding-bottom: 14px;
  }
  .datapanel summary {
    cursor: pointer;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 14px;
    padding: 7px 0;
    line-height: 1.4;
  }
  /* The masthead lies over whatever a hit area would add above this row, so
     under a thumb the row is that tall itself. */
  @media (pointer: coarse) {
    .datapanel summary {
      min-height: 44px;
    }
  }
  .opens {
    flex: none;
    color: var(--ink-2);
    white-space: nowrap;
  }
  .datapanel summary:hover .opens {
    color: var(--real-ink);
  }
  .datapanel summary::-webkit-details-marker {
    display: none;
  }
  .datapanel[open] .plus {
    transform: rotate(45deg);
  }
  .plus {
    display: inline-block;
    transition: transform 0.15s ease;
  }
  h2 {
    margin: 16px 0 8px;
    font-size: var(--fs-fine);
    letter-spacing: 0.045em;
    text-transform: uppercase;
    color: var(--muted);
    font-weight: 400;
  }
  .scroll {
    overflow-x: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-fine);
  }
  th,
  td {
    text-align: left;
    padding: 8px 14px 8px 0;
    border-bottom: 1px solid var(--line-2);
    vertical-align: top;
    white-space: nowrap;
    color: var(--muted);
  }
  thead th {
    letter-spacing: 0.045em;
    text-transform: uppercase;
    font-weight: 400;
    border-bottom-color: var(--line);
  }
  tbody th {
    font-weight: 400;
  }
  /* The name column absorbs the slack so the three date/source columns sit at
     their content width instead of leaving a gutter between them. */
  .col-name {
    white-space: normal;
    width: 100%;
    min-width: 16rem;
    padding-right: 24px;
  }
  .rowname {
    color: var(--ink);
    letter-spacing: 0.03em;
    text-transform: uppercase;
  }
  /* The second line of the name cell: what the payload feeds, plus its
     freshness in words. Deliberately quieter than the row name — it is the
     answer to "why is this here", read once, not scanned. */
  .feeds {
    display: block;
    line-height: 1.5;
    margin-top: 3px;
    white-space: normal;
  }
  /* Two hues carry meaning in this palette and no more: accountant's green for
     healthy, brick red for loss (tokens.css). A fresh row is green, an overdue
     or missing one is red, and "due" is an outline — not a third hue, because a
     third hue would be a third meaning the palette does not have, and a payload
     the upstream may have refreshed is not yet a problem. The dot is never the
     only signal: `statusCopy` puts the same verdict in words, which is why the
     dot is aria-hidden. */
  .dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    margin-right: 8px;
    vertical-align: 0.08em;
    background: var(--muted);
  }
  .dot-fresh {
    background: var(--real);
  }
  .dot-due {
    background: transparent;
    box-shadow: inset 0 0 0 1.5px var(--muted);
  }
  .dot-overdue,
  .dot-absent {
    background: var(--erode);
  }
  .status-overdue,
  .status-absent {
    color: var(--erode);
  }
  tr.absent .rowname {
    text-decoration: line-through;
  }
  /* The second vintage line under a blended payload's period. Kept on one line
     so it sets the column's width rather than folding into four; the wrapper's
     horizontal scroll is what handles a narrow screen. */
  .second {
    display: block;
    margin-top: 3px;
  }
  /* On a phone each row is a stack, each value behind its column's own name:
     four columns need about 630px, so at 360px «Период» read «ноември 20» and
     two columns were off-screen. The heads go with `display: none`, because a
     table laid out as blocks loses its roles in some browsers and the label
     drawn beside each value is the naming that reaches every reader. */
  @media (max-width: 480px) {
    table,
    tbody,
    tr,
    th,
    td {
      display: block;
    }
    thead {
      display: none;
    }
    tbody tr {
      padding: 10px 0;
      border-bottom: 1px solid var(--line-2);
    }
    tbody th,
    td {
      padding: 0;
      border-bottom: 0;
      white-space: normal;
    }
    .col-name {
      min-width: 0;
    }
    /* Indented to the name, past the status dot and its margin. */
    td {
      display: grid;
      grid-template-columns: 6.5rem minmax(0, 1fr);
      margin: 4px 0 0 16px;
    }
    td::before {
      content: attr(data-k);
      letter-spacing: 0.045em;
      text-transform: uppercase;
    }
    td > * {
      grid-column: 2;
    }
  }
  .note {
    margin: 14px 0 0;
    color: var(--muted);
    font-size: var(--fs-fine);
    line-height: 1.55;
    max-width: 68ch;
  }
  a {
    color: inherit;
  }
  a:hover {
    color: var(--ink);
  }
</style>
