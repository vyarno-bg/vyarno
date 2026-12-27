<!--
  The way from a line that names the day a figure was fetched to `/kalendar/`,
  which says when the next one usually comes. A reader who has just read «свалени
  на 3.12.2026» is asking that next, and the line is where they are asking it.

  Inherits the colour of the line it closes, so it sits on the late band's
  colours as legibly as on a caption's.
-->
<script>
  import { COPY } from "./content.js";
  import { langHref } from "./stores.js";

  /** A line already in one language passes it; without, both halves render. */
  const { lang = null } = $props();
  const langs = $derived(lang ? [lang] : ["bg", "en"]);
</script>

{#each langs as l (l)}
  <a class="when-next {lang ? '' : `l-${l}`}" href={langHref("/kalendar/#cal-next", l)}>
    {COPY.whenNext[l]} →
  </a>
{/each}

<style>
  /* In a caption, for the reason `card.css` gives a field's hint one. */
  .when-next::before {
    content: " ";
  }
  .when-next {
    color: inherit;
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.2em;
  }
</style>
