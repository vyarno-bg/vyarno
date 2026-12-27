<!--
  The way back to the card whose sentence sent the reader to this box
  (`JumpTo.svelte`), named by that card's own question. It stands until it is
  pressed: leaving the box, or adding a second pay, does not mean they are done.
-->
<script>
  import { COPY } from "../lib/content.js";
  import { cameFrom } from "./JumpTo.svelte";

  /** @type {{ from: string }} the id of the box it stands under */
  const { from } = $props();

  const card = $derived($cameFrom?.box === from ? $cameFrom.card : null);
  const heading = $derived(card?.querySelector("h2, h3"));

  // The button goes with the press, and the focus with it.
  function back() {
    card.scrollIntoView();
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    cameFrom.set(null);
  }
</script>

{#if heading}
  <button type="button" class="act tap" onclick={back}>
    <span class="l-bg">{COPY.wayBackK.bg}</span>
    <span class="l-en">{COPY.wayBackK.en}</span>
    {heading.innerText.trim()}
  </button>
{/if}

<style>
  button {
    display: block;
    margin-top: 10px;
    text-align: left;
  }
</style>
