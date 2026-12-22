<!--
  Where the reader's rise comes from: the groups that cost them the most more a
  month, dearest first, in euro.

  Two readings of one list. In euro each row is right on its own and no total is
  drawn, because the rows do not add up to the amount at the top of the card:
  `spend × r / (100 + r)` per group is not the whole basket's
  (`mirror.js#contributions`). «Как е сметнато» turns on the reading that does
  add up, each group's piece of the per cent, and with it the remainder that
  makes its sentence true.
-->
<script>
  import { unfold } from "../lib/fragment.js";
  import { lang, langHref } from "$lib/stores.js";
  import { COPY, t } from "$lib/content.js";
  import { euro, number, integer, signed } from "$lib/format.js";
  import { divisionRateState } from "$lib/view/basket.js";
  import { groupQuery } from "$lib/view/prices.js";

  // The working under a row, one sentence per direction. The STATE is decided
  // in `view/basket.js`; the words are picked here. The rate goes in unsigned,
  // because «надолу» beside a minus states the direction twice.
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
    /** `view/results.js#rankedSplit`: the rows drawn, and what they leave out. */
    rankedSplit = () => ({ shown: [], restN: 0, restPp: 0 }),
    /** Sum of the basket entries; the list is hidden when nothing is entered. */
    enteredTotal = 0,
    /** Monthly take-home; without it the euro column has no basis. */
    householdNet = 0,
    /** Whether a rent or a loan payment was set aside before the rows. */
    housing = false,
    /** Personal inflation, in percent: the total the pieces add up to. */
    pi = 0,
    /** Builds a category's Eurostat verify link. */
    estatCatUrl,
  } = $props();

  const fmt = (x, d = 1) => number(x, d, $lang);
  // A piece of the per cent, so no unit here: the words round it name the whole.
  const signedPp = (x) => signed(x, 1, $lang);
  const fmt0 = (x) => integer(x, $lang);

  let expanded = $state(false);
  let whyOpen = $state(false);
  const limit = $derived(expanded ? ranked.length : undefined);

  const inEuro = $derived(householdNet > 0);
  // What a row is measured in, and the bar beside it is drawn on the same.
  const size = (r) => Math.abs(inEuro ? r.eurPerMonth : r.contributionPp);
  function amount(r) {
    if (!inEuro) return `${signedPp(r.contributionPp)}%`;
    if (r.eurPerMonth !== 0 && Math.round(Math.abs(r.eurPerMonth)) === 0) {
      return t(COPY.rankUnder, $lang);
    }
    return euro(r.eurPerMonth, $lang);
  }

  /**
   * The row's own name, as the route to the slider behind it: the list answers
   * "which of the thirteen is my number made of", and this is one tap from the
   * control saying how much of it this household buys.
   *
   * Focus, then scroll, in `JumpTo.svelte#jumpTo`'s order: the row-level focus
   * mark is what says on arrival which of thirteen the reader was sent to.
   */
  function toRow(code) {
    const row = document.getElementById(`cat-${code}`);
    if (!row) return;
    unfold(row);
    row.querySelector("input")?.focus({ preventScroll: true });
    row.scrollIntoView({ block: "center" });
  }
</script>

{#if ranked.length > 0 && enteredTotal > 0}
  {@const { shown, restN, restPp } = rankedSplit(ranked, limit)}
  {@const span = Math.max(...ranked.map(size), 0.1)}
  <section class="rank" aria-labelledby="rank-h">
    <div class="rank-top">
      <h2 id="rank-h">
        <span class="l-bg">{COPY.rankHead.bg}</span>
        <span class="l-en">{COPY.rankHead.en}</span>
      </h2>
      {#if inEuro}
        <span class="unit-k">
          <span class="l-bg">{(housing ? COPY.rankUnitHousing : COPY.rankUnit).bg}</span>
          <span class="l-en">{(housing ? COPY.rankUnitHousing : COPY.rankUnit).en}</span>
        </span>
      {/if}
    </div>
    {#if whyOpen}
      <p class="leg">
        <span class="l-bg">{t(COPY.rankLead, "bg", { pi: fmt(pi) })}</span>
        <span class="l-en">{t(COPY.rankLead, "en", { pi: fmt(pi) })}</span>
      </p>
    {/if}
    {#each shown as r (r.division.cp_code)}
      <div class="rankrow" class:down={r.contributionPp < 0}>
        <div class="rankhead">
          <!-- Two destinations on one row: the name goes down this page, the
               link mark leaves for Eurostat. No arrow on either, because an
               arrow beside a price is read as the price's own direction. -->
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
            </span>
          </button>
          <span class="rv mono">{amount(r)}</span>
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
            <span class="src-mark"></span>
          </a>
        </div>
        <div class="track">
          <div class="fill" style="width:{Math.max(1, (100 * size(r)) / span)}%"></div>
        </div>
        {#if whyOpen}
          <div class="rankwhy">
            <span class="pp mono">{signedPp(r.contributionPp)}</span>
            <span class="l-bg">{t(COPY.rankPp, "bg", { pi: fmt(pi) })}:</span>
            <span class="l-en">{t(COPY.rankPp, "en", { pi: fmt(pi) })}:</span>
            {#if inEuro}
              <span class="l-bg">
                {@html t(RANK_ROW[divisionRateState(r.rate)], "bg", {
                  s: fmt0(r.spendEur),
                  r: fmt(Math.abs(r.rate)),
                })}
              </span>
              <span class="l-en">
                {@html t(RANK_ROW[divisionRateState(r.rate)], "en", {
                  s: fmt0(r.spendEur),
                  r: fmt(Math.abs(r.rate)),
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
          </div>
        {/if}
      </div>
    {/each}
    {#if whyOpen && restN > 0}
      <div class="rankrest">
        {#if restN === 1}
          <span class="l-bg">
            {t(COPY.rankRestOne, "bg", { pp: signedPp(restPp), pi: fmt(pi) })}
          </span>
          <span class="l-en">
            {t(COPY.rankRestOne, "en", { pp: signedPp(restPp), pi: fmt(pi) })}
          </span>
        {:else}
          <span class="l-bg">
            {t(COPY.rankRest, "bg", { n: restN, pp: signedPp(restPp), pi: fmt(pi) })}
          </span>
          <span class="l-en">
            {t(COPY.rankRest, "en", { n: restN, pp: signedPp(restPp), pi: fmt(pi) })}
          </span>
        {/if}
      </div>
    {/if}
    <div class="rank-controls">
      {#if restN > 0 || expanded}
        <button
          type="button"
          class="rank-more rank-all tap"
          aria-expanded={expanded}
          onclick={() => (expanded = !expanded)}
        >
          {#if expanded}
            <span class="l-bg">{COPY.rankShowFewer.bg}</span>
            <span class="l-en">{COPY.rankShowFewer.en}</span>
          {:else}
            <span class="l-bg">{t(COPY.rankShowAll, "bg", { n: ranked.length })}</span>
            <span class="l-en">{t(COPY.rankShowAll, "en", { n: ranked.length })}</span>
          {/if}
        </button>
      {/if}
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
    <!-- The row that weighs most, opened item by item on /ceni/. -->
    {#if whyOpen}
      <p class="toitems">
        <a class="l-bg" href={langHref(`/ceni/${groupQuery(ranked[0].division.cp_code)}`, "bg")}>
          {t(COPY.prcFromRank, "bg", { c: ranked[0].division.bg_name })} →
        </a>
        <a class="l-en" href={langHref(`/ceni/${groupQuery(ranked[0].division.cp_code)}`, "en")}>
          {t(COPY.prcFromRank, "en", { c: ranked[0].division.en_name })} →
        </a>
      </p>
    {/if}
  </section>
{/if}

<style>
  .rank {
    margin-top: 16px;
    padding-top: 14px;
    border-top: 1px solid var(--line);
  }
  .rank-top {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 2px 12px;
    /* The unit stands over the figures, left of the links' column. */
    padding-right: 44px;
    margin-bottom: 8px;
  }
  .rank-top h2 {
    margin: 0;
  }
  .unit-k,
  .leg {
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .leg {
    margin: 0 0 10px;
    line-height: 1.45;
    color: var(--ink-2);
  }
  .rankrow {
    margin: 0 0 8px;
  }
  /* A name takes taps over 44px (`.tap`), and where its link fits beside it
     the rows come 38px apart; this holds them a thumb apart. */
  @media (pointer: coarse) {
    .rankrow {
      min-height: 36px;
    }
  }
  /* The name, its figure, and the source link in a column of its own a thumb
     wide (`.vlink`), so a long name wraps inside its own track and never
     pushes the link onto a line of its own. */
  .rankhead {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: baseline;
    column-gap: 8px;
    font-size: var(--fs-body);
    margin-bottom: 3px;
  }
  /* The name, as a control that does not look like five controls: a thin rule
     under it says it can be pressed, and hover and focus darken it. The NAME
     gives way and never the figure, so the column the rows are read down holds
     at 200% text. */
  .rk-to {
    justify-self: start;
    min-width: 0;
    margin: 0;
    padding: 0;
    font: inherit;
    color: var(--ink-2);
    background: none;
    border: 0;
    /* A button centres its text, which shows once a name wraps. */
    text-align: start;
    text-decoration: underline;
    text-decoration-color: var(--control-line);
    text-decoration-thickness: 1px;
    text-underline-offset: 0.25em;
    cursor: pointer;
  }
  .rk-to:hover,
  .rk-to:focus-visible {
    color: var(--ink);
    text-decoration-color: currentColor;
  }
  .rankhead .rv {
    color: var(--ink);
    font-weight: 600;
    white-space: nowrap;
  }
  .rank .track {
    height: 5px;
    margin-right: 44px;
    border-radius: 3px;
    background: var(--track);
    overflow: hidden;
  }
  .rank .fill {
    height: 100%;
    background: var(--erode);
    border-radius: 3px;
    transition: width 0.25s;
  }
  .rankrow.down .fill {
    background: var(--real);
  }
  .rankwhy,
  .rankrest {
    font-size: var(--fs-small);
    color: var(--ink-2);
    line-height: 1.45;
  }
  .rankwhy {
    margin-top: 3px;
  }
  .rankwhy .pp {
    color: var(--ink);
    font-weight: 600;
  }
  /* Deliberately plain: bookkeeping that makes the pieces add up, not a
     fourteenth finding. */
  .rankrest {
    margin-top: 8px;
    padding-top: 6px;
    border-top: 1px dashed var(--line);
  }
  /* `.rank-all` and `.rank-why` carry no styling and exist to be named: two
     buttons under one class is a selector that matches both. */
  .rank-controls {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 18px;
  }
  .rank-more {
    display: inline;
    margin-top: 6px;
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
  .rank-more:hover {
    color: var(--ink);
    border-bottom-color: var(--ink);
  }
  /* No `display` on the links: they are .l-bg/.l-en (`BasketEditor.svelte`). */
  .toitems {
    margin: 4px 0 0;
    padding: 16px 0 0;
    font-size: var(--fs-small);
  }
</style>
