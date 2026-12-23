<!--
  Where an answer leads: the two questions a reader has next, drawn as the
  calculator draws its own list. Which two is `nav.js`'s to say, and on an answer
  inside a page they are that answer's.
-->
<script>
  import { COPY, t } from "./content.js";
  import { nextFrom } from "./nav.js";
  import { fragment } from "./fragment.js";
  import { lang } from "./stores.js";
  import AskLinks from "./AskLinks.svelte";

  /** `from`: the page's own id in `nav.js#TOOLS`. */
  const { from } = $props();
</script>

<nav class="onward" aria-labelledby="next-h">
  <h2 id="next-h">{t(COPY.othersHead, $lang)}</h2>
  <AskLinks tools={nextFrom(from, $fragment)} />
</nav>

<style>
  .onward {
    margin: 32px 0 0;
  }
  h2 {
    margin: 0 0 6px;
    font-family: var(--serif);
    font-size: var(--fs-h3);
    font-weight: 700;
    line-height: 1.25;
  }
  /* A way to another page is nothing on a sheet of paper. */
  @media print {
    .onward {
      display: none;
    }
  }
</style>
