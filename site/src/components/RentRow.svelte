<script>
  /** Rent as a share of take-home, against the conventional 30% line. */
  import { lang } from "../lib/stores.js";
  import { number, integer, ordinalDay } from "../lib/format.js";
  import { COPY, t } from "../lib/content.js";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator }} */
  const { calc } = $props();

  const fmt = (x, d = 1) => number(x, d, $lang);
  const fmt0 = (x) => integer(x, $lang);

  // Every word, colour and figure below is chosen off `calc.rentLine`, the
  // share as printed and its side of the line, so «30%» never stands beside
  // «над» or «под» (`view/results.js#lineVerdict`). `at` reads as not within.
  const line = $derived(calc.rentLine);
  const strained = $derived(line.side !== "under");
</script>

<!-- RENT -->
{#if calc.rent > 0}
  <div class="r-row">
    <div class="rr-top">
      <span class="rr-k">
        <span class="l-bg">{COPY.rentK.bg}</span><span class="l-en">{COPY.rentK.en}</span>
      </span>
      <span class="rr-v mono" style="color: {strained ? 'var(--erode)' : 'var(--real-ink)'}">
        {fmt(line.shown, 0)}%
      </span>
    </div>
    <!-- The rent row's "you entered €X" line, mirroring the
         mortgage row. Wrapped in {@html} because the copy carries
         <b>...</b> markup. -->
    <div class="rr-t">
      <span class="l-bg">
        {@html t(calc.hasHousehold ? COPY.rentEnteredHousehold : COPY.rentEntered, "bg", {
          r: fmt0(calc.rent),
          p: fmt(line.shown, 0),
          s: fmt0(calc.householdNet),
        })}
      </span>
      <span class="l-en">
        {@html t(calc.hasHousehold ? COPY.rentEnteredHousehold : COPY.rentEntered, "en", {
          r: fmt0(calc.rent),
          p: fmt(line.shown, 0),
          s: fmt0(calc.householdNet),
        })}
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
  </div>
{/if}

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
