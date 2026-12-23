<!--
  Where the reader's rise comes from: the groups that cost them the most more a
  month, dearest first, in euro. The column adds up to the amount at the top of
  the card, whatever is folded: `mirror.js#contributions` splits that amount.
-->
<script>
  import { unfold } from "../lib/fragment.js";
  import { lang, langHref } from "$lib/stores.js";
  import { COPY, t } from "$lib/content.js";
  import { euro, integer, percentSigned } from "$lib/format.js";
  import { rankedSplit } from "$lib/view/results.js";
  import { groupQuery } from "$lib/view/prices.js";
  import { jumpTo } from "./JumpTo.svelte";

  const {
    /** Rows from mirror.js#contributions, already ordered by size. */
    ranked = [],
    /** Sum of the basket entries; the list is hidden when nothing is entered. */
    enteredTotal = 0,
    /** Monthly take-home; without it a row has nothing to be a sum of. */
    householdNet = 0,
    /** The rent's own part of the amount at the top, and 0 without one. */
    rentExtra = 0,
    /** Builds a category's Eurostat verify link. */
    estatCatUrl,
  } = $props();

  const fmt0 = (x) => integer(x, $lang);
  const signedPct = (x) => percentSigned(x, 1, $lang);

  let expanded = $state(false);
  let whyOpen = $state(false);

  // Whole euros, and a row that rounds to none says so under either sign.
  const amount = (eur) => (Math.round(eur) === 0 ? "≈ " : "") + euro(eur, $lang);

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

{#if ranked.length > 0 && enteredTotal > 0 && householdNet > 0}
  {@const { shown, count, rest } = rankedSplit(ranked, expanded ? ranked.length : undefined)}
  {@const span = Math.max(...ranked.map((r) => Math.abs(r.eurPerMonth)), Math.abs(rentExtra), 0.1)}
  <section class="rank" aria-labelledby="rank-h">
    <div class="rank-top">
      <h2 id="rank-h">
        <span class="l-bg">{COPY.rankHead.bg}</span>
        <span class="l-en">{COPY.rankHead.en}</span>
      </h2>
      <span class="unit-k">
        <span class="l-bg">{COPY.rankUnit.bg}</span>
        <span class="l-en">{COPY.rankUnit.en}</span>
      </span>
    </div>
    {#if whyOpen}
      <p class="leg">
        <span class="l-bg">{COPY.rankLead.bg}</span>
        <span class="l-en">{COPY.rankLead.en}</span>
      </p>
    {/if}
    {#each shown as r (r.division.cp_code)}
      <div class="rankrow" class:down={r.eurPerMonth < 0}>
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
          <span class="rk-end">
            <span class="rv mono">{amount(r.eurPerMonth)}</span>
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
          </span>
        </div>
        <div class="track">
          <div
            class="fill"
            style="width:{Math.max(1, (100 * Math.abs(r.eurPerMonth)) / span)}%"
          ></div>
        </div>
        {#if whyOpen}
          <div class="rankwhy">
            <span class="l-bg">
              {@html t(COPY.rankRow, "bg", {
                s: fmt0(r.spendEur),
                b: fmt0(r.thenEur),
                r: signedPct(r.rate),
              })}
            </span>
            <span class="l-en">
              {@html t(COPY.rankRow, "en", {
                s: fmt0(r.spendEur),
                b: fmt0(r.thenEur),
                r: signedPct(r.rate),
              })}
            </span>
          </div>
        {/if}
      </div>
    {/each}
    {#if rest.n > 0}
      <div class="rankrow rankrest" class:down={rest.eurPerMonth < 0}>
        <div class="rankhead">
          <span class="rk-name">
            <span class="l-bg">{t(COPY.rankRest, "bg", { n: rest.n })}</span>
            <span class="l-en">{t(COPY.rankRest, "en", { n: rest.n })}</span>
          </span>
          <span class="rv mono">{amount(rest.eurPerMonth)}</span>
        </div>
      </div>
    {/if}
    {#if rentExtra !== 0}
      <div class="rankrow rankrent" class:down={rentExtra < 0}>
        <div class="rankhead">
          <button
            type="button"
            class="rk-to tap tap-up"
            data-prints
            data-jump="inRent"
            onclick={() => jumpTo("inRent")}
          >
            <span class="l-bg">{COPY.rankRent.bg}</span>
            <span class="l-en">{COPY.rankRent.en}</span>
          </button>
          <span class="rv mono">{amount(rentExtra)}</span>
        </div>
        <div class="track">
          <div class="fill" style="width:{Math.max(1, (100 * Math.abs(rentExtra)) / span)}%"></div>
        </div>
      </div>
    {/if}
    <div class="rank-controls">
      {#if rest.n > 0 || expanded}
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
            <span class="l-bg">{t(COPY.rankShowAll, "bg", { n: count })}</span>
            <span class="l-en">{t(COPY.rankShowAll, "en", { n: count })}</span>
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
     wide (`.vlink`), so a long name wraps inside its own part. Below 7em of
     it the figure takes the next line, or at 200% text it stands in the name. */
  .rankhead {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 0.5em;
    font-size: var(--fs-body);
    margin-bottom: 3px;
  }
  /* The name, as a control that does not look like five controls: a thin rule
     under it says it can be pressed, and hover and focus darken it. The NAME
     gives way and never the figure, so the column the rows are read down holds
     at 200% text. */
  .rk-to {
    flex: 1 1 7em;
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
  .rk-end {
    display: flex;
    align-items: baseline;
  }
  .rk-end,
  .rankhead > .rv {
    margin-left: auto;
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
  .rankwhy {
    margin-top: 3px;
    font-size: var(--fs-small);
    color: var(--ink-2);
    line-height: 1.45;
  }
  /* The rows with no source link of their own keep its column, so every figure
     stands under the one above. */
  .rankrest .rankhead,
  .rankrent .rankhead {
    padding-right: 44px;
  }
  .rk-name {
    flex: 1 1 7em;
    min-width: 0;
    color: var(--ink-2);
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
