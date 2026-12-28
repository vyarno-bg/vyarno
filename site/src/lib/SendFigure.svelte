<!--
  «Сподели» at the foot of one published figure (`view/card.js`). It stands in
  the figure's source line, and a figure its publisher lets nobody hand on has no
  card and no button.

  The button is the page's and what it opens is fetched behind it: the drawing,
  the photograph and the panel weigh more than most sections they stand under,
  and a reader who came for the number waits for none of it.
-->
<script>
  import { onMount } from "svelte";
  import { COPY } from "./content.js";

  const { card } = $props();

  let Way = $state(null);
  onMount(async () => {
    Way = (await import("./SendCard.svelte")).default;
  });
</script>

{#if card}
  <span class="sendfig">
    {#if Way}
      <Way {card} />
    {:else}
      <button type="button" class="act tap send" disabled aria-haspopup="dialog">
        <span class="l-bg">{COPY.send.bg}</span>
        <span class="l-en">{COPY.send.en}</span>
      </button>
    {/if}
  </span>
{/if}

<style>
  /* Off the source before it by the space `TakeAway.svelte` has, for its reason. */
  .sendfig:not(:only-child)::before {
    content: " ";
    white-space: pre-wrap;
    word-spacing: 0.7em;
  }
  /* A thumb's room over the disclosure under it. The file's buttons, where they
     stand after it, bring their own. */
  @media (pointer: coarse) {
    .sendfig:not(:has(+ :global(.takeaway))) :global(.send) {
      margin-bottom: var(--under-send, 14px);
    }
  }
  /* It answers nothing without a script, or on paper. */
  @media print, (scripting: none) {
    .sendfig {
      display: none;
    }
  }
</style>
