<!--
  The results card's euro line, drawn under the field on the one-column layout:
  there the card is a screen down, behind the keyboard, and a reader typing a
  salary watched nothing change. It reads `calc.extra` and `calc.householdNet`,
  computes nothing, and names the pay it used (docs/site.md, the components).
-->
<script>
  import { lang } from "$lib/stores.js";
  import { integer, yearText } from "$lib/format.js";
  import { COPY, t } from "$lib/content.js";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator }} */
  const { calc } = $props();

  const fmt0 = (x) => integer(x, $lang);
  // "Since 2025" would call the months since the changeover a year
  // (`view/basket.js#anchorKind`).
  const PAY_ANSWER = {
    y1: COPY.payAnswerY1,
    euro: COPY.payAnswerEuro,
    year: COPY.payAnswerSince,
  };
</script>

{#if calc.householdNet > 0}
  <p class="pay-answer">
    <span class="l-bg">
      {@html t(PAY_ANSWER[calc.anchorKind], "bg", {
        s: fmt0(calc.householdNet),
        e: fmt0(calc.extra),
        y: yearText(calc.anchor),
      })}
    </span>
    <span class="l-en">
      {@html t(PAY_ANSWER[calc.anchorKind], "en", {
        s: fmt0(calc.householdNet),
        e: fmt0(calc.extra),
        y: yearText(calc.anchor),
      })}
    </span>
  </p>
{/if}

<style>
  .pay-answer {
    display: none;
  }
  @media (max-width: 820px) {
    /* Ruled off like the payslip answer further down the card: what the page
       worked out, under what the reader was asked. */
    .pay-answer {
      display: block;
      margin: 10px 0 8px;
      padding-top: 9px;
      border-top: 1px solid var(--line);
      font-size: var(--fs-lead);
      line-height: 1.45;
      color: var(--ink);
    }
    .pay-answer :global(b) {
      font-weight: 600;
      white-space: nowrap;
    }
  }
</style>
