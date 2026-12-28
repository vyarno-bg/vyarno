<!--
  «Сподели» and «Запази сметката» under the page's answer. What goes out is
  `calc.share`, the closed list; what stays is the whole of what the reader told
  the page, as the switch that remembers it writes it.
-->
<script>
  import { COPY, t } from "../lib/content.js";
  import { percentSigned } from "../lib/format.js";
  import { homeSent, homeSheet } from "../lib/sheets/home.js";
  import { INPUT_FIELDS, lang } from "../lib/stores.js";
  import { sofiaDay } from "../lib/view/freshness.js";
  import { barShare } from "../lib/view/share.js";
  import Keep from "../lib/Keep.svelte";
  import Send from "../lib/Send.svelte";

  /**
   * @type {{
   *   calc: import("../lib/calculator.svelte.js").Calculator,
   *   cost: ReturnType<typeof import("../lib/view/results.js").costLine>,
   *   ends: {from: string, to: string},
   *   preset: {bg: string, en: string} | null,
   *   ceiling: number,
   *   fill: string,
   * }}
   *   `ceiling` and `fill` are those of the two bars on the card, so that the
   *   picture's are the same pair.
   */
  const { calc, cost, ends, preset, ceiling, fill } = $props();

  const share = $derived(calc.share);
  const mine = $derived(calc.earnersDirty || !!share?.ownBasket);

  // A rate and a basket that are the published ones are the day's when the
  // result is opened (`Calculator#restore`), so they are not kept as figures: a
  // kept result would no longer be recognised as the one on the screen.
  const held = $derived.by(() => {
    const all = calc.snapshot();
    return {
      ...all,
      rate: all.rateTouched ? all.rate : 0,
      weights:
        all.activePreset === "official" && all.spendMode === "pct"
          ? all.weights.map(() => 0)
          : all.weights,
    };
  });

  /** As long as today's basket, or the thirteen amounts are not of its groups. */
  const FIELDS = {
    ...INPUT_FIELDS,
    weights: (x) => INPUT_FIELDS.weights(x) && x.length === calc.categories.length,
    splits: (x) => INPUT_FIELDS.splits(x) && x.length === calc.categories.length,
  };
</script>

{#snippet bars()}
  <div class="pair">
    {#each [[COPY.shareMine, share.piPct, fill], [COPY.averageBasket, share.officialPct, "var(--muted)"]] as [name, pct, colour] (name)}
      <p>
        <span>{t(name, $lang)}</span>
        <b>{percentSigned(pct, 1, $lang)}</b>
      </p>
      <div class="track">
        <div style="width:{100 * barShare(pct, ceiling)}%;background:{colour}"></div>
      </div>
    {/each}
  </div>
{/snippet}

<div class="hand">
  <Send
    {mine}
    sent={(l) => homeSent(share, l)}
    note={share?.ownBasket ? COPY.shareNoteMine : COPY.shareNoteAverage}
    art={share?.ownBasket ? bars : null}
  />
  <Keep
    page="calc"
    day={sofiaDay(Date.now())}
    figures={mine ? held : null}
    fields={FIELDS}
    sheet={(l) =>
      homeSheet(
        {
          share,
          cost,
          net: calc.householdNet,
          paid: calc.earnersDirty,
          rent: calc.rent,
          extra: calc.extra,
          rentExtra: calc.rentExtra,
          ranked: calc.ranked,
          preset,
          ends,
          payPeriod: calc.salaryAnchorPeriod,
        },
        l
      )}
    reopen={(kept) => calc.restore(kept)}
  />
</div>

<style>
  .pair {
    margin: 12px 0;
  }
  .pair p {
    display: flex;
    justify-content: space-between;
    margin: 8px 0 3px;
  }
  .track {
    height: 10px;
    background: var(--track);
  }
  .track div {
    height: 100%;
  }
</style>
