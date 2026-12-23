<!--
  The payroll year, said beside the sums it governs, when it is not simply the
  calendar's (`view/payroll.js#payrollNotice`): the sums run on an earlier
  year's law, or on a printed one whose first day has not come. The build has no
  reader's date and goes by its own day (`view/freshness.js#lawDay`).

  The day a law starts is one sentence a page, beside its answer. The lag goes
  under every payroll figure, so a row hands over `{ lag }` alone.
-->
<script>
  import { COPY, t } from "$lib/content.js";
  import { dateLong, yearText } from "$lib/format.js";

  const {
    /** From `view/payroll.js#payrollNotice`, whole or the half a row owes. */
    note = { lag: null, ahead: null },
    /** The page's one full statement of a lag, or the short line under a row. */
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

{#if note?.ahead}
  <p class="payroll-note ahead" class:full={announce}>
    <span class="l-bg">{t(COPY.lawFrom, "bg", { from: dateLong(note.ahead.from, "bg") })}</span>
    <span class="l-en">{t(COPY.lawFrom, "en", { from: dateLong(note.ahead.from, "en") })}</span>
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
