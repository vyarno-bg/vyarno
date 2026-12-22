<script>
  /**
   * The basket: what the reader's money goes on, which is what makes the answer
   * beside it theirs rather than the country's.
   *
   * Only that. What moves another figure (the raise, the rent, the savings, the
   * home) is asked beside the figure it moves (`MoreAnswers.svelte`).
   */
  import BasketEditor from "./BasketEditor.svelte";
  import BasketReadout from "./BasketReadout.svelte";
  import RememberInputs from "./RememberInputs.svelte";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator }} */
  const { calc } = $props();
</script>

<div class="m-card m-inputs">
  <BasketReadout {calc}>
    <BasketEditor {calc} />
  </BasketReadout>

  <!-- Here and not under the pay box as on the other pages: there it pushed a
       phone's first answer behind the tab bar once a pay was typed. -->
  <RememberInputs ruled />
</div>
