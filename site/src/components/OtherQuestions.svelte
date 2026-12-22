<!--
  What else the site answers, as the questions somebody would ask: a visitor who
  came for one of them has to see it before they give up on the first. Each is
  one line and one link, with no figure to read first, out of `nav.js`, so a new
  page is here by its entry there.

  Under the answer card beside the basket, and on a phone between the two
  (`card.css`). The build serves it too, below the room it holds for the
  calculator, for a crawler and for a reader whose scripts never run.
-->
<script>
  import { COPY } from "$lib/content.js";
  import { langHref } from "$lib/stores.js";
  import { DIRECTORY, OTHERS } from "$lib/nav.js";
  import Icon from "$lib/Icon.svelte";
</script>

<nav class="m-card m-others" aria-labelledby="others-h">
  <h2 id="others-h">
    <span class="l-bg">{COPY.othersHead.bg}</span>
    <span class="l-en">{COPY.othersHead.en}</span>
  </h2>
  <ul>
    {#each OTHERS as tool (tool.id)}
      <li>
        {#each ["bg", "en"] as l (l)}
          <a class="ask l-{l}" href={langHref(tool.href, l)}>
            <Icon name={tool.icon} size={20} />
            <span>{tool.asks[l]}</span>
          </a>
        {/each}
      </li>
    {/each}
  </ul>
  {#each ["bg", "en"] as l (l)}
    <a class="all tap l-{l}" href={langHref(DIRECTORY.href, l)}>{COPY.othersAll[l]} →</a>
  {/each}
</nav>

<style>
  h2 {
    margin: 0 0 6px;
  }
  /* As many columns as hold a whole question: one beside the basket and on a
     phone, three across the frame while the calculator is on its way. */
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
    column-gap: 24px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    border-bottom: 1px solid var(--rule);
  }
  /* `display` on a single class: `.ask` is half of a language pair, whose
     hiding rule outranks one class. */
  .ask {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 12px;
    min-height: 40px;
    padding: 4px 0;
    font-size: var(--fs-body);
    line-height: 1.3;
    color: var(--ink);
    text-decoration: none;
  }
  .ask :global(.icon) {
    flex: none;
    color: var(--real);
  }
  .ask:hover {
    color: var(--real-ink);
    text-decoration: underline;
    text-decoration-color: var(--real);
    text-underline-offset: 3px;
  }
  @media (pointer: coarse) {
    .ask {
      min-height: 44px;
    }
  }
  .all {
    display: inline-block;
    margin-top: 12px;
    font-size: var(--fs-small);
    color: var(--real-ink);
    text-underline-offset: 3px;
  }
</style>
