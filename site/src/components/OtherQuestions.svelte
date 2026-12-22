<!--
  What else the site answers, as the questions somebody would ask: a visitor who
  came for one of them has to see it before they give up on the first. Out of
  `nav.js`, so a new page is here by its entry there.

  Under the answer card beside the basket, and on a phone under both
  (`card.css`). The build serves it too, below the room it holds for the
  calculator, for a crawler and for a reader whose scripts never run.
-->
<script>
  import { COPY } from "$lib/content.js";
  import { langHref } from "$lib/stores.js";
  import { DIRECTORY, OTHERS } from "$lib/nav.js";
  import AskLinks from "$lib/AskLinks.svelte";
</script>

<nav class="m-card m-others" aria-labelledby="others-h">
  <h2 id="others-h">
    <span class="l-bg">{COPY.othersHead.bg}</span>
    <span class="l-en">{COPY.othersHead.en}</span>
  </h2>
  <AskLinks tools={OTHERS} />
  {#each ["bg", "en"] as l (l)}
    <a class="all tap l-{l}" href={langHref(DIRECTORY.href, l)}>{COPY.othersAll[l]} →</a>
  {/each}
</nav>

<style>
  h2 {
    margin: 0 0 6px;
  }
  .all {
    display: inline-block;
    margin-top: 12px;
    font-size: var(--fs-small);
    color: var(--real-ink);
    text-underline-offset: 3px;
  }
</style>
