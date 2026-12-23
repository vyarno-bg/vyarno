<script>
  /** Rent as a share of take-home, against the conventional 30% line. */
  import { lang } from "../lib/stores.js";
  import { number, integer, ordinalDay } from "../lib/format.js";
  import { COPY, t } from "../lib/content.js";
  import JumpTo from "./JumpTo.svelte";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator, aloud?: boolean }} */
  const { calc, aloud = false } = $props();

  const fmt = (x, d = 1) => number(x, d, $lang);
  const fmt0 = (x) => integer(x, $lang);

  // Every word, colour and figure below is chosen off `calc.rentLine`, the
  // share as printed and its side of the line, so «30%» never stands beside
  // «над» or «под» (`view/results.js#lineVerdict`). `at` reads as not within.
  const line = $derived(calc.rentLine);
  const strained = $derived(line.side !== "under");
  /** A pay of the reader's that came to a figure: «0» and «abc» did not. */
  const paid = $derived(calc.earnersDirty && calc.householdNet > 0);
</script>

<!-- A share of pay needs a pay: against the example wage it would be a verdict
     about somebody else's rent (P7). With no rent yet the card says the line the
     answer will be measured against, in money. -->
<div class="r-row" aria-live={aloud ? "polite" : "off"}>
  {#if calc.rent > 0 && !paid}
    <div class="rr-t">
      <JumpTo to="inSalary">
        <span class="l-bg">{COPY.rentNoSalary.bg}</span>
        <span class="l-en">{COPY.rentNoSalary.en}</span>
      </JumpTo>
    </div>
  {:else if !(calc.rent > 0)}
    {#if calc.mortCapEur > 0}
      <div class="rr-t">
        <span class="l-bg">
          {calc.earnersDirty ? "" : COPY.payIsExample.bg}
          {@html t(COPY.rentLineIs, "bg", {
            s: fmt0(calc.householdNet),
            c: fmt0(calc.mortCapEur),
          })}
        </span>
        <span class="l-en">
          {calc.earnersDirty ? "" : COPY.payIsExample.en}
          {@html t(COPY.rentLineIs, "en", {
            s: fmt0(calc.householdNet),
            c: fmt0(calc.mortCapEur),
          })}
        </span>
      </div>
    {/if}
  {:else}
    <div class="rr-top">
      <span class="rr-k">
        <span class="l-bg">{COPY.rentK.bg}</span><span class="l-en">{COPY.rentK.en}</span>
      </span>
      <span class="rr-v" style="color: {strained ? 'var(--erode)' : 'var(--real-ink)'}">
        {fmt(line.shown, 0)}%
      </span>
    </div>
    <!-- The burden line: {p}% / {dir} / {drama} are computed here
         so the COPY string owns the markup. A tag inlined in a
         template literal renders as literal text. -->
    <div class="rr-t">
      <span class="l-bg">
        {@html t(COPY.rentBurdenTxt, $lang, {
          p: fmt(line.shown, 0),
          dir:
            line.side === "over"
              ? t(COPY.rentDirOver, $lang)
              : line.side === "at"
                ? t(COPY.rentDirAt, $lang)
                : t(COPY.rentDirUnder, $lang),
          drama:
            line.shown > 100
              ? t(COPY.rentDramaAll, $lang)
              : strained
                ? t(COPY.rentDramaOver, $lang, { day: ordinalDay(calc.rentDay, $lang) })
                : t(COPY.rentDramaFine, $lang, { day: ordinalDay(calc.rentDay, $lang) }),
        })}
      </span>
      <span class="l-en">
        {@html t(COPY.rentBurdenTxt, $lang, {
          p: fmt(line.shown, 0),
          dir:
            line.side === "over"
              ? COPY.rentDirOver.en
              : line.side === "at"
                ? COPY.rentDirAt.en
                : COPY.rentDirUnder.en,
          drama:
            line.shown > 100
              ? t(COPY.rentDramaAll, $lang)
              : strained
                ? t(COPY.rentDramaOver, $lang, { day: ordinalDay(calc.rentDay, $lang) })
                : t(COPY.rentDramaFine, $lang, { day: ordinalDay(calc.rentDay, $lang) }),
        })}
      </span>
    </div>
    <div class="gauge" aria-hidden="true">
      <div class="strain">
        <div
          class="fill"
          style="width:{Math.min(100, calc.rentBurdenPct)}%;background: {strained
            ? 'var(--erode)'
            : 'var(--real)'}"
        ></div>
        <div class="limit"></div>
      </div>
      <i class="limit-lab">
        <span class="l-bg">граница 30%</span>
        <span class="l-en">30% line</span>
      </i>
    </div>
  {/if}
</div>

<style>
  .strain {
    position: relative;
    height: 8px;
    background: var(--track);
    border-radius: 2px;
    margin-top: 9px;
  }
  .strain .fill {
    position: absolute;
    left: 0;
    top: 0;
    height: 100%;
    border-radius: 2px;
    transition: width 0.25s;
  }
  .strain .limit {
    position: absolute;
    left: 30%;
    top: -4px;
    bottom: -4px;
    width: 2px;
    background: var(--ink);
  }
  .gauge {
    container-type: inline-size;
  }
  /* The limit's label sits BELOW the bar: above it, it collides with the
     rent-burden text on the line above. In the flow, so it has room at 200%
     text instead of being drawn over the bar, and centred on the line only
     as far as the bar's left edge, so a long one starts there and stays in
     the card. */
  .limit-lab {
    display: block;
    width: max-content;
    max-width: 100%;
    margin: 3px 0 0 calc(30% + 1px);
    transform: translateX(max(-50%, -30cqw - 1px));
    font-style: normal;
    font-size: var(--fs-micro);
    color: var(--muted);
  }
</style>
