<!--
  The sentence under a box whose contents the page cannot use. The element is
  always in the DOM and only its sentence comes and goes: a live region
  announces what changes INSIDE it, so one inserted with its text is silent in
  most screen readers. Polite, because an assertive region talks over the echo
  of the reader's own keys.
-->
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
