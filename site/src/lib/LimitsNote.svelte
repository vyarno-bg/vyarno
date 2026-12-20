<!--
  A БНБ decision that is announced and not yet in force.

  Drawn where the limits in force are stated, so the figure a reader is saving
  towards and the one that will bind on the day they sign are on the same
  screen. `view/home.js#lendingLimitsAhead` decides it from the reader's date
  in Sofia; null, which is every ordinary day, draws nothing.

  In `lib/` because `/` and `/credit/` both state the limits.
-->
<script>
  import { COPY, t } from "$lib/content.js";
  import { dateShort, httpUrl, integer } from "$lib/format.js";

  const {
    /** @type {ReturnType<typeof import("./view/home.js").lendingLimitsAhead>} */
    ahead = null,
  } = $props();

  const KEY = {
    down: COPY.limitsAheadDown,
    dsti: COPY.limitsAheadDsti,
    term: COPY.limitsAheadTerm,
  };
</script>

{#snippet said(lang)}
  {t(COPY.limitsAheadLead, lang, { date: dateShort(ahead.effectiveFrom, lang) })}
  {#each ahead.changes as c (c.limit)}
    <!-- Said outright: the gap between two iterations is not kept, and
         without it two sentences are set as one. -->
    {` ${t(KEY[c.limit], lang, { v: integer(c.next, lang), now: integer(c.now, lang) })}`}
  {/each}
  {#if ahead.sourceUrl}
    <a href={httpUrl(ahead.sourceUrl)} target="_blank" rel="noopener noreferrer">
      {t(COPY.crdWhoseBnb, lang)} ↗
    </a>
  {/if}
{/snippet}

{#if ahead}
  <p class="limits-note">
    <span class="l-bg">{@render said("bg")}</span>
    <span class="l-en">{@render said("en")}</span>
  </p>
{/if}

<style>
  .limits-note {
    margin: 8px 0 0;
    font-size: var(--fs-fine);
    line-height: 1.5;
    color: var(--muted);
  }
  .limits-note a {
    color: inherit;
  }
</style>
