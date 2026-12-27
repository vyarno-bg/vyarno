<!--
  «Пример: 1000 € на ръка. Напиши своята»: the line that keeps an example from
  being read as the reader's own, straight over the figure (`tokens.css#eg`).
  Every such sentence opens with the word that says so, and that word is bold.
-->
<script>
  import JumpTo from "./JumpTo.svelte";

  /** @type {{ said: string, to: string, yours: string, served?: boolean }} */
  const { said, to, yours, served = false } = $props();
  const [word, rest] = $derived(said.split(/ (.*)/s));
</script>

<p class="eg">
  <b>{word}</b>
  {rest}
  {#if served}
    <!-- The way to the box is the script's (`JumpTo`), and its place is held, so
         the figure under the line does not move when it comes. -->
    <span aria-hidden="true">{yours}</span>
  {:else}
    <JumpTo {to}>{yours}</JumpTo>
  {/if}
</p>

<style>
  span {
    display: inline-block;
    visibility: hidden;
  }
</style>
