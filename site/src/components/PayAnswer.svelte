<!--
  The results card's euro line, drawn under the field on the one-column layout:
  there the card is a screen down, behind the keyboard, and a reader typing a
  salary watched nothing change. The sentence is `CostLine`'s, the card's own.
-->
<script>
  import CostLine from "./CostLine.svelte";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator }} */
  const { calc } = $props();
</script>

{#if calc.householdNet > 0}
  <p class="pay-answer"><CostLine {calc} /></p>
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
