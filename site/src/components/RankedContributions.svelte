<!--
  "What is pushing your number up" — the exact decomposition of personal
  inflation into per-group percentage points.

  The rows come from $lib/mirror.js#contributions and sum to π by construction,
  which is what lets the copy say they add up to exactly the reader's number.
  Anything derived here rather than passed in would break that promise
  silently, so nothing is.
-->
<script>
  import { lang, langHref } from "$lib/stores.js";
  import { COPY, t } from "$lib/content.js";
  import { number, integer, signed } from "$lib/format.js";
  import { divisionRateState } from "$lib/view/basket.js";
  import { groupQuery } from "$lib/view/prices.js";

  // The working under a row, one sentence per direction. The STATE is decided
  // in `view/basket.js`; the words are picked here, because that layer does not
  // import COPY. The rate is rendered unsigned for the same reason the euro
  // figure already was: a sentence that says «поевтиня» and then prints a minus
  // has stated the direction twice, and one of the two is redundant.
  const RANK_ROW = {
    up: COPY.rankRow,
    down: COPY.rankRowDown,
    flat: COPY.rankRowFlat,
    unsaid: COPY.rankRowFlat,
  };
  const RANK_ROW_NO_PAY = {
    up: COPY.rankRowNoPay,
    down: COPY.rankRowNoPayDown,
    flat: COPY.rankRowNoPayFlat,
    unsaid: COPY.rankRowNoPayFlat,
  };

  const {
    /** Rows from mirror.js#contributions, already ordered by size. */
    ranked = [],
    /** The same rows split into shown/rest at RANK_ROWS_SHOWN. */
    rankedSplit = { shown: [], restN: 0, restPp: 0 },
    /** Sum of the basket entries; the list is hidden when nothing is entered. */
    enteredTotal = 0,
    /** Monthly take-home; without it the euro column has no basis. */
    householdNet = 0,
    /** Personal inflation, in percent — the total these rows add up to. */
    pi = 0,
    /** Builds a category's Eurostat verify link. */
    estatCatUrl,
  } = $props();

  const fmt = (x, d = 1) => number(x, d, $lang);
  // Points, so no unit here — «пункта» is its own <small> beside the
  // figure, and the rest sits in COPY.rankRest. The sign and the zero rule
  // are the shared half, which is why this reaches for `signed` rather than
  // choosing a "+" the way the three sites below it used to.
  const signedPp = (x) => signed(x, 1, $lang);
  const fmt0 = (x) => integer(x, $lang);

  /**
   * How many rows to draw, and why it is not one number.
   *
   * Eight rows is around 1,000px, which on a 390px phone is a screen and a
   * half of table between the reader's headline figure and «в джоба» — the row
   * that answers whether their raise beat their prices, and the question the
   * page is named for. Five rows carry 3.9 of the default basket's 5.4 points
   * and cut that by a third; the rest stay one tap away.
   *
   * The cap is safe to move at all only because `rankedSplit` folds whatever
   * is not drawn into a remainder that keeps Σshown + restPp === π at ANY
   * limit. Capping a list that the lead sentence promises adds up, without
   * rendering the tail, is the defect that test exists to catch.
   *
   * Measured from the list's own width rather than a `matchMedia` on 820px,
   * which would put a second copy of the layout breakpoint in a file that
   * cannot see the first. What decides whether eight rows are readable is the
   * width this list actually got, and that is the thing being measured. Before
   * the first measurement `listW` is 0 and the desktop cap applies — erring
   * towards showing more, never towards a silent truncation.
   */
  const ROWS_NARROW = 5;
  let listW = $state(0);
  let expanded = $state(false);
  const limit = $derived(
    expanded ? ranked.length : listW > 0 && listW < 480 ? ROWS_NARROW : undefined
  );

  /**
   * Whether each row shows the working under its bar.
   *
   * The row states a name, a verify link and a contribution in points, and the
   * bar puts that figure beside the other twelve. The line under it —
   * «даваш ≈ €216/мес · поскъпна с 11,0% · това ти струва ≈ €21 повече» — is
   * how that figure was arrived at, and it repeats verbatim down the column:
   * five rows on a phone is five three-clause sentences between the reader and
   * «в джоба», the row the site is named for.
   *
   * ONE control for the whole column rather than a disclosure per row. Five
   * chips are more furniture than the five sentences they hide, and a reader
   * comparing rows wants the working on all of them or none — the question is
   * "how are these computed", asked once, not "how is transport computed".
   *
   * It is a link to look at rather than a filled button, matching `rank-more`
   * beside it: both are ways to read more of a table, neither is the thing to
   * do next.
   */
  let whyOpen = $state(false);

  /**
   * The row's own name, as the route to the control behind it.
   *
   * This list is the one place that answers "which of the thirteen is my number
   * made of", in the reader's own points and exactly — and it is a readout,
   * 3,500px from the sliders. Sending each row to its own slider makes the
   * receipt the navigation for the instrument, so «транспорт и гориво +1,6
   * пункта» is one tap from the control saying how much transport this
   * household actually buys.
   *
   * Focus, then scroll, in `JumpTo.svelte#jumpTo`'s order and for another
   * reason: no keyboard is raised by a slider, but the row-level focus mark is
   * what says on arrival which of thirteen the reader was sent to.
   */
  function toRow(code) {
    const row = document.getElementById(`cat-${code}`);
    if (!row) return;
    row.querySelector("input")?.focus({ preventScroll: true });
    row.scrollIntoView({ block: "center" });
  }
</script>

<!-- WHAT'S PUSHING YOUR NUMBER UP
     The exact decomposition of `pi`: each row's contribution in
     percentage points, and Σ of them IS the user's number. That is
     why it can be stated as "they add up to exactly your number"
     without a caveat. The € figure on each row is per-row correct
     (spend × r / (100+r) — what the same goods cost a year ago) and
     is deliberately never summed on screen: the whole-basket €
     above answers a different question. See mirror.js#contributions. -->
{#if ranked.length > 0 && enteredTotal > 0}
  <!-- The list is capped so it stays readable, and the lead sentence
       says the rows add up to exactly the user's number — so the
       remainder has to be on screen. `view/results.js#rankedSplit` owns that
       arithmetic (Σshown + restPp === π, asserted in
       verify_view_results.mjs); the template only draws it. -->
  {@const { shown, restN, restPp } = rankedSplit(ranked, limit)}
  {@const span = Math.max(...ranked.map((r) => Math.abs(r.contributionPp)), 0.1)}
  <div class="rank" bind:clientWidth={listW}>
    <div class="bars-cap mono">
      <span class="l-bg">{COPY.rankHead.bg}</span>
      <span class="l-en">{COPY.rankHead.en}</span>
    </div>
    <p class="leg">
      <span class="l-bg">{t(COPY.rankLead, "bg", { pi: fmt(pi) })}</span>
      <span class="l-en">{t(COPY.rankLead, "en", { pi: fmt(pi) })}</span>
    </p>
    {#each shown as r (r.division.cp_code)}
      <div class="rankrow" class:down={r.contributionPp < 0}>
        <div class="rankhead">
          <span class="rk">
            <!-- Two destinations on one row, told apart by their glyph rather
                 than by which words you tap: ↓ goes down this page, ↗ leaves
                 for Eurostat. The name keeps `--ink-2`, so a column of five
                 does not read as five links. -->
            <button
              type="button"
              class="rk-to tap tap-up"
              data-prints
              onclick={() => toRow(r.division.cp_code)}
              aria-label={t(COPY.rankToRow, $lang, {
                c: $lang === "bg" ? r.division.bg_name : r.division.en_name,
              })}
            >
              <span class="l-bg">{r.division.bg_name}</span><span class="l-en">
                {r.division.en_name}
              </span><span class="to" aria-hidden="true">&nbsp;↓</span>
            </button>
          </span>
          <span class="rv mono">
            {signedPp(r.contributionPp)}
            <small>
              <span class="l-bg">{COPY.rankPp.bg}</span><span class="l-en">{COPY.rankPp.en}</span>
            </small>
          </span>
          <a
            class="vlink tap"
            href={estatCatUrl(r.division)}
            target="_blank"
            rel="noopener"
            aria-label={t(COPY.detailEstatK, $lang, {
              d: $lang === "bg" ? r.division.bg_name : r.division.en_name,
            })}
            title={r.division.eurostat_label ?? ""}
          >
            ↗
          </a>
        </div>
        <div class="track">
          <div
            class="fill"
            style="width:{Math.max(2, (100 * Math.abs(r.contributionPp)) / span)}%"
          ></div>
        </div>
        {#if whyOpen}
          <div class="rankwhy">
            {#if householdNet > 0}
              <span class="l-bg">
                {@html t(RANK_ROW[divisionRateState(r.rate)], "bg", {
                  s: fmt0(r.spendEur),
                  r: fmt(Math.abs(r.rate)),
                  e: fmt0(Math.abs(r.eurPerMonth)),
                })}
              </span>
              <span class="l-en">
                {@html t(RANK_ROW[divisionRateState(r.rate)], "en", {
                  s: fmt0(r.spendEur),
                  r: fmt(Math.abs(r.rate)),
                  e: fmt0(Math.abs(r.eurPerMonth)),
                })}
              </span>
            {:else}
              <span class="l-bg">
                {@html t(RANK_ROW_NO_PAY[divisionRateState(r.rate)], "bg", {
                  r: fmt(Math.abs(r.rate)),
                  w: fmt0(100 * r.share),
                })}
              </span>
              <span class="l-en">
                {@html t(RANK_ROW_NO_PAY[divisionRateState(r.rate)], "en", {
                  r: fmt(Math.abs(r.rate)),
                  w: fmt0(100 * r.share),
                })}
              </span>
            {/if}
            {#if r.rate < 0}
              · <span class="l-bg">{COPY.rankFalling.bg}</span><span class="l-en">
                {COPY.rankFalling.en}
              </span>
            {/if}
          </div>
        {/if}
      </div>
    {/each}
    {#if restN > 0}
      <div class="rankrest">
        {#if restN === 1}
          <span class="l-bg">{t(COPY.rankRestOne, "bg", { pp: signedPp(restPp) })}</span>
          <span class="l-en">{t(COPY.rankRestOne, "en", { pp: signedPp(restPp) })}</span>
        {:else}
          <span class="l-bg">
            {t(COPY.rankRest, "bg", {
              n: restN,
              pp: signedPp(restPp),
            })}
          </span>
          <span class="l-en">
            {t(COPY.rankRest, "en", {
              n: restN,
              pp: signedPp(restPp),
            })}
          </span>
        {/if}
      </div>
    {/if}
    <div class="rank-controls">
      <!-- Rendered only where rows are actually folded, so a full list on a
           wide screen carries no control that would do nothing. It is a link
           rather than a button to look at, for the same reason the footer's
           donate ask is: this is a way to read more of a table, not the thing
           to do next. -->
      {#if restN > 0 || expanded}
        <button type="button" class="rank-more rank-all tap" onclick={() => (expanded = !expanded)}>
          {#if expanded}
            <span class="l-bg">{COPY.rankShowFewer.bg}</span>
            <span class="l-en">{COPY.rankShowFewer.en}</span>
          {:else}
            <span class="l-bg">{t(COPY.rankShowAll, "bg", { n: ranked.length })}</span>
            <span class="l-en">{t(COPY.rankShowAll, "en", { n: ranked.length })}</span>
          {/if}
        </button>
      {/if}
      <!-- Always drawn, unlike its neighbour: the working exists on every row
           at every width, so a control that appeared only on a phone would
           make the same table checkable on one screen and not on another. -->
      <button
        type="button"
        class="rank-more rank-why tap"
        aria-expanded={whyOpen}
        onclick={() => (whyOpen = !whyOpen)}
      >
        {#if whyOpen}
          <span class="l-bg">{COPY.discloseRankWhyHide.bg}</span>
          <span class="l-en">{COPY.discloseRankWhyHide.en}</span>
        {:else}
          <span class="l-bg">{COPY.discloseRankWhy.bg}</span>
          <span class="l-en">{COPY.discloseRankWhy.en}</span>
        {/if}
      </button>
    </div>
    <!-- The row that weighs most, opened item by item on /ceni/: the answer
         to "which prices, exactly" sits one level below this list. -->
    <p class="toitems">
      <a class="l-bg" href={langHref(`/ceni/${groupQuery(ranked[0].division.cp_code)}`, "bg")}>
        {t(COPY.prcFromRank, "bg", { c: ranked[0].division.bg_name })} →
      </a>
      <a class="l-en" href={langHref(`/ceni/${groupQuery(ranked[0].division.cp_code)}`, "en")}>
        {t(COPY.prcFromRank, "en", { c: ranked[0].division.en_name })} →
      </a>
    </p>
    {#if householdNet <= 0}
      <p class="leg">
        <span class="l-bg">{COPY.rankNoSalary.bg}</span>
        <span class="l-en">{COPY.rankNoSalary.en}</span>
      </p>
    {/if}
  </div>
{/if}

<style>
  /* Ranked contribution list — the exact decomposition of the user's %. */
  .rank {
    margin: 14px 0 4px;
  }
  .rankrow {
    margin: 0 0 9px;
  }
  /* A name takes taps over 44px (`.tap`), and where its link fits beside it
     the rows come 38px apart; this holds them a thumb apart. */
  @media (pointer: coarse) {
    .rankrow {
      min-height: 36px;
    }
  }
  /* The name, its figure, and the «↗» in a column of its own a thumb wide
     (`.vlink`), so a long name wraps inside its own track and never pushes
     the link onto a line of its own or under the name's «↓». */
  .rankhead {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: baseline;
    column-gap: 8px;
    font-size: var(--fs-meta);
    margin-bottom: 3px;
  }
  .rankhead .rk {
    color: var(--ink-2);
    /* The NAME gives way, never the figure. A grid item's minimum is its
       min-content, so at 200% text one long division name held the row open
       and pushed `.rv` — which is `nowrap` — past the card, scrolling the
       document. Zeroed, the name wraps inside its own half and «+1,3 пункта»
       stays in the column the five rows are read down. Wrapping the ROW
       instead was tried and is worse: it drops the figure to its own line on
       the two longest names only, so the column a reader is comparing down
       breaks on exactly the rows they are comparing. */
    min-width: 0;
  }
  /* The name, as a control that does not look like five controls. It inherits
     the row's ink and carries the affordance on the glyph alone; the underline
     arrives on hover and focus, where it is unambiguously about this row. */
  .rk-to {
    display: inline;
    margin: 0;
    padding: 0;
    font: inherit;
    color: inherit;
    background: none;
    border: 0;
    /* A button centres its text, which only shows once a name wraps: the
       second line of «Жилище, вода, ток и горива» then sits under the middle
       of the first instead of under its start. */
    text-align: start;
    cursor: pointer;
  }
  .rk-to .to {
    color: var(--real-ink);
  }
  .rk-to:hover,
  .rk-to:focus-visible {
    color: var(--ink);
    text-decoration: underline;
  }
  .rankhead .rv {
    font-family: var(--mono);
    font-size: var(--fs-meta);
    color: var(--ink);
    font-weight: 500;
    white-space: nowrap;
  }
  .rankhead .rv small {
    color: var(--muted);
    font-weight: 400;
    font-size: var(--fs-micro);
    margin-left: 2px;
  }
  .rank .track {
    height: 5px;
    border-radius: 3px;
    background: var(--track);
    overflow: hidden;
  }
  .rank .fill {
    height: 100%;
    background: var(--erode);
    border-radius: 3px;
  }
  .rankrow.down .fill {
    background: var(--real);
  }
  .rankwhy {
    font-size: var(--fs-small);
    color: var(--muted);
    line-height: 1.5;
    margin-top: 3px;
  }
  /* The remainder row. Deliberately plain — it is bookkeeping that makes the
     column add up, not a fourteenth finding competing for attention. */
  .rankrest {
    font-size: var(--fs-small);
    color: var(--muted);
    line-height: 1.5;
    margin-top: 8px;
    padding-top: 6px;
    border-top: 1px dashed var(--line);
  }
  /* Two ways to read more of the same table, on one line. They wrap rather
     than stack, so a narrow column — where both are most likely to be
     needed — does not spend two rows on controls.
     `.rank-all` and `.rank-why` carry no styling and exist to be named: two
     buttons under one class is a selector that matches both, and a test that
     clicks "the control" then clicks whichever the DOM happened to put
     first. */
  .rank-controls {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 18px;
  }
  .rank-more {
    display: inline;
    margin-top: 8px;
    padding: 0;
    font-family: var(--sans);
    font-size: var(--fs-small);
    line-height: 1.5;
    color: var(--real-ink);
    background: none;
    border: 0;
    border-bottom: 1px solid var(--real);
    cursor: pointer;
  }
  /* No `display` on the links: they are .l-bg/.l-en (`BasketEditor.svelte`). */
  .toitems {
    margin: 4px 0 0;
    padding: 10px 0;
    font-size: var(--fs-small);
  }
  .rank-more:hover {
    color: var(--ink);
    border-bottom-color: var(--ink);
  }
</style>
