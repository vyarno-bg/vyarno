<!--
  Yesterday's visitors, one quiet line at the very end of every footer.
  Last, because it arrives after the page has loaded: below everything, there
  is nothing for it to push. Where there is no number it draws nothing at all,
  but on `/vsichko/`, which names every page and so names that one.
  `/posetiteli/` itself has the same number in its largest type.
-->
<script>
  import { lastDay } from "./analytics.js";
  import { COPY } from "./content.js";
  import { langHref } from "./stores.js";
  import { footerLine } from "./view/visits.js";

  /** @type {{page: string}} the footer's own `page` */
  const { page } = $props();

  const says = (l) => footerLine($lastDay, l) ?? (page === "all" ? COPY.visitsH1[l] : null);
</script>

{#if page !== "visits" && says("bg")}
  <p class="wrap visits">
    {#each ["bg", "en"] as l (l)}
      <a class="tap l-{l}" href={langHref("/posetiteli/", l)}>{says(l)}</a>
    {/each}
  </p>
{/if}

<style>
  .visits {
    margin-block: 0;
    padding-bottom: 26px;
    font-size: var(--fs-fine);
    line-height: 1.6;
  }
  a {
    color: var(--ink-2);
    text-decoration: none;
    border-bottom: 1px solid var(--line);
  }
  a:hover {
    color: var(--real-ink);
    border-bottom-color: var(--real);
  }
</style>
