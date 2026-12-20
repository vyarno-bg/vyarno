<!--
  P1 in one line, drawn where a reader is about to type a salary: under the
  heading of the card that asks for it. One component because two places draw
  it — the pay card, and the placeholder the build serves in that card's place
  — and the second has to land exactly where the first will.
-->
<script>
  import { COPY } from "$lib/content.js";
</script>

<p class="keeps">
  <span class="l-bg">{COPY.privacy.bg}</span>
  <span class="l-en">{COPY.privacy.en}</span>
</p>

<style>
  .keeps {
    display: flex;
    align-items: baseline;
    gap: 8px;
    /* A row of its own under the heading row it follows. */
    flex: 1 0 100%;
    margin: 10px 0 14px;
    font-size: var(--fs-small);
    line-height: 1.45;
    color: var(--ink-2);
  }
  /* The square is the mark the masthead's own «real» bar is drawn in: it says
     the sentence is a property of the product, where an icon of a lock would
     claim a security feature nothing here implements. */
  .keeps::before {
    content: "";
    flex: none;
    width: 7px;
    height: 7px;
    background: var(--real);
    border-radius: 2px;
  }
</style>
