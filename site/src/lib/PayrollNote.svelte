<!--
  The payroll year, said beside the sums it governs, when it is not simply the
  calendar's (`view/payroll.js#payrollNotice`): the sums run on an earlier
  year's law, or on a printed one whose first day has not come. The build has no
  reader's date and can only be ahead, by the payload's own.

  In `lib/` because `/`, `/how/` and `/salary/` all print payroll figures and
  owe the same sentence under them.
-->
<script>
  import { COPY, t } from "$lib/content.js";
  import { dateLong, yearText } from "$lib/format.js";

  const {
    /** The whole verdict from `view/payroll.js#payrollNotice`. */
    note = { lag: null, ahead: null },
    /**
     * The page's one full statement, or the short line under a result row.
     * The lag belongs under every payroll figure, because each one is wrong in
     * the same way; what follows from it is said once per page.
     */
    announce = false,
  } = $props();
</script>

{#snippet said(lang)}
  {t(announce ? COPY.payrollLag : COPY.payrollLagShort, lang, {
    year: yearText(note.lag.year),
    now: yearText(note.lag.currentYear),
  })}
  {#if announce && note.lag.minWageCurrent}
    {t(COPY.payrollLagMinWage, lang, { now: yearText(note.lag.currentYear) })}
  {/if}
{/snippet}

{#snippet from(lang)}
  {t(announce ? COPY.payrollAhead : COPY.payrollAheadShort, lang, {
    from: dateLong(note.ahead.from, lang),
  })}
{/snippet}

{#if note?.ahead}
  <p class="payroll-note ahead" class:full={announce}>
    <span class="l-bg">{@render from("bg")}</span>
    <span class="l-en">{@render from("en")}</span>
  </p>
{/if}
{#if note?.lag}
  <p class="payroll-note lag" class:full={announce}>
    <span class="l-bg">{@render said("bg")}</span>
    <span class="l-en">{@render said("en")}</span>
  </p>
{/if}

<style>
  .payroll-note {
    margin: 8px 0 0;
    font-size: var(--fs-fine);
    line-height: 1.5;
    color: var(--muted);
  }
  /* The full statement qualifies every figure on the page, so it is read in
     body ink. Not the stale band's red: that band is already up over the
     same fact, and three red paragraphs make a caveat look like a fault. */
  .payroll-note.full {
    color: var(--ink);
  }
</style>
