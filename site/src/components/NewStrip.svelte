<!--
  The way from the calculator to `/kalendar/`: the newest figures, in one line
  that is one link. The rows are worked out with the page
  (`scripts/newest.mjs`), so it is in the served copy and fetches nothing.
-->
<script>
  import { newest } from "virtual:newest";
  import { COPY } from "$lib/content.js";
  import { langHref } from "$lib/stores.js";

  const LANGS = ["bg", "en"];
</script>

{#if newest.length}
  {#each LANGS as l (l)}
    <a class="fresh l-{l}" href={langHref("/kalendar/", l)}>
      <b class="tag">{COPY.navCalendar[l]}</b>
      {#each newest as figure (figure.id)}
        <span class="one">
          {figure.name[l]} <b>{figure.value[l]}</b>
          <span class="when">{figure.what[l]}, {figure.when[l]}{figure.mark?.[l] ?? ""}</span>
        </span>
      {/each}
      <span class="go" aria-hidden="true">→</span>
    </a>
  {/each}
{/if}

<style>
  /* `display` here is on a half of a language pair, and the pair's hiding rule
     outranks a single class. */
  .fresh {
    display: grid;
    /* Each figure as wide as its own words: one says its data is preliminary
       and the two beside it do not. */
    grid-template-columns: max-content repeat(3, auto) max-content;
    gap: 8px 22px;
    align-items: center;
    margin-bottom: 8px;
    padding: 8px 14px;
    background: var(--surface);
    border: 1px solid var(--control-line);
    border-radius: 6px;
    font-size: var(--fs-small);
    line-height: 1.35;
    color: var(--ink);
    text-decoration: none;
  }
  .fresh:hover {
    border-color: var(--real);
  }
  .tag {
    padding: 2px 8px;
    border-radius: var(--radius);
    background: var(--real-soft);
    color: var(--real-ink);
  }
  .one > b {
    margin-left: 4px;
    font-size: var(--fs-lead);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .when {
    display: block;
    font-size: var(--fs-fine);
    color: var(--ink-2);
  }
  .go {
    font-size: var(--fs-lead);
    color: var(--real-ink);
  }
  /* Under the answer on a phone, upright or on its side (`App.svelte`): a list,
     its figures down the right. */
  @media (max-width: 820px) or (max-height: 500px) {
    .fresh {
      grid-template-columns: minmax(0, 1fr) auto;
      margin-bottom: 0;
      padding: 12px 14px;
    }
    .tag {
      justify-self: start;
    }
    .go {
      grid-area: 1 / 2;
    }
    .one {
      grid-column: 1 / -1;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 0 12px;
      align-items: baseline;
    }
    .when {
      grid-column: 1 / -1;
    }
  }
</style>
