<!--
  The sentence under a box whose contents the page cannot use. The element is
  always in the DOM and only its sentence comes and goes: a live region
  announces what changes INSIDE it, so one inserted with its text is silent in
  most screen readers. Polite, because an assertive region talks over the echo
  of the reader's own keys.
-->
<script module>
  import { COPY } from "../lib/content.js";
  import { amountTooBig, parseAmount, unreadable } from "../lib/format.js";

  /**
   * What an amount box owes the reader, or `null`. `needed`: the answer is
   * worked from this box, so a zero in it is a page that says nothing, or goes
   * on showing the example, with no word why.
   *
   * @param {string} text
   * @param {boolean} [needed]
   */
  export function amountNote(text, needed = false) {
    if (amountTooBig(text)) return COPY.fieldTooBig;
    if (unreadable(text, parseAmount)) return COPY.fieldNotNumber;
    return needed && parseAmount(text) === 0 ? COPY.fieldZero : null;
  }
</script>

<script>
  import { t } from "../lib/content.js";

  /**
   * @type {{
   *   id: string,
   *   copy?: {bg: string, en: string} | null,
   *   args?: Record<string, string | number>,
   * }}
   */
  const { id, copy = null, args = {} } = $props();
</script>

<div {id} class="field-note" aria-live="polite">
  {#if copy}
    <p>
      <span class="l-bg">{t(copy, "bg", args)}</span>
      <span class="l-en">{t(copy, "en", args)}</span>
    </p>
  {/if}
</div>
