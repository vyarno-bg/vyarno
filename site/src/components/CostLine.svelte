<!--
  What the same life costs now against the start of the window, in euro a
  month. Drawn in the results card and, on one column, under the pay field, so
  the one figure is never worded two ways. `view/results.js#costLine` picks the
  sentence; this names the pay it was priced on (P7) and computes nothing.
-->
<script>
  import { lang } from "$lib/stores.js";
  import { integer, yearText } from "$lib/format.js";
  import { COPY, t } from "$lib/content.js";
  import { costLine } from "$lib/view/results.js";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator }} */
  const { calc } = $props();

  const fmt0 = (x) => integer(x, $lang);
  const COST_LINE = {
    y1Up: COPY.payAnswerY1,
    y1Down: COPY.payAnswerY1Down,
    y1Flat: COPY.payAnswerY1Flat,
    yearUp: COPY.payAnswerSince,
    yearDown: COPY.payAnswerSinceDown,
    yearFlat: COPY.payAnswerSinceFlat,
    euroUp: COPY.payAnswerEuro,
    euroDown: COPY.payAnswerEuroDown,
    euroFlat: COPY.payAnswerEuroFlat,
  };
  const line = $derived(costLine({ anchor: calc.anchor, ratePct: calc.pi, extraEur: calc.extra }));
</script>

{#if line}
  <span class="l-bg">
    {@html t(COST_LINE[line.key], "bg", {
      s: fmt0(calc.householdNet),
      e: fmt0(line.eur),
      y: yearText(calc.anchor),
    })}
  </span>
  <span class="l-en">
    {@html t(COST_LINE[line.key], "en", {
      s: fmt0(calc.householdNet),
      e: fmt0(line.eur),
      y: yearText(calc.anchor),
    })}
  </span>
{/if}
