<!--
  What else the site answers, as the questions somebody would ask: a visitor who
  came for one of them has to see it before they give up on the first. Out of
  `nav.js`, so a new page is here by its entry there.

  The last thing in `main`, under the menu's five words, so whoever finds an
  answer here finds it in the menu the next time, and without the answers this
  page has above it. The build serves it too, for a crawler and
  for a reader whose scripts never run.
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
  <div class="groups">
    {#each OTHERS as group (group.id)}
      <div>
        <h3>
          <span class="l-bg">{group.label.bg}</span>
          <span class="l-en">{group.label.en}</span>
        </h3>
        <AskLinks tools={group.tools} />
      </div>
    {/each}
    <!-- In the grid, so it closes the list in the place five groups leave. -->
    <p>
      {#each ["bg", "en"] as l (l)}
        <a class="all tap l-{l}" href={langHref(DIRECTORY.href, l)}>{COPY.othersAll[l]} →</a>
      {/each}
    </p>
  </div>
</nav>

<style>
  h2 {
    margin: 0;
  }
  /* As many columns as hold a question on a line or two. */
  .groups {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    column-gap: 32px;
  }
  .groups h3 {
    margin: 18px 0 4px;
    font-size: var(--fs-strong);
    font-weight: 600;
    letter-spacing: 0;
    text-transform: none;
    color: var(--ink);
  }
  p {
    margin: 18px 0 0;
  }
  .all {
    display: inline-block;
    font-size: var(--fs-body);
    color: var(--real-ink);
    text-underline-offset: 3px;
  }
</style>
