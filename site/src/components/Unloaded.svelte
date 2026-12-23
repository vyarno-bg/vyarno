<!--
  What a served calculator says when a file it is worked from did not come and
  the build's copy stays up (`lib/swap.js#showPage`). The region is there from
  the start and only its line is shown: one shown together with its line is
  silent in most screen readers.
-->
<script>
  import { COPY } from "../lib/content.js";

  /** @type {{ copy?: {bg: string, en: string} }} */
  const { copy = COPY.calcUnloaded } = $props();
</script>

<div role="status">
  <p data-unloaded hidden>
    <span class="l-bg">{copy.bg}</span>
    <span class="l-en">{copy.en}</span>
  </p>
</div>

<style>
  /* With nothing to say it is out of the flow, so it opens no gap in a card. */
  div:has(> [hidden]) {
    position: absolute;
  }
  div {
    grid-column: 1 / -1;
  }
  p {
    margin: 0;
    font-size: var(--fs-small);
    line-height: 1.5;
    color: var(--ink);
  }
  /* Under the outlines of the boxes where there are any. */
  div:not(:first-child) > p {
    margin-top: 12px;
  }
</style>
