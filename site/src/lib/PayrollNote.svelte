<!--
  The payroll year, said beside the sums it governs.

  Two states and the ordinary one is neither: nothing is drawn while the
  payload's year is the calendar's and no change is dated ahead. `lag` is the
  sums running on last year's law; the rest is what is already known to change
  and on which day. `view/payroll.js#payrollNotice` decides both from the
  reader's date in Sofia, so the build, which has no reader, renders nothing.

  In `lib/` because `/` and `/how/` both print payroll figures and owe the same
  sentence under them.
-->
<script>
  import { COPY, t } from "$lib/content.js";
  import { dateShort, euro, httpUrl, integer, yearText } from "$lib/format.js";

  const {
    /** The whole verdict from `view/payroll.js#payrollNotice`. */
    note = { lag: null, nextSet: null, upcoming: [] },
    /**
     * The page's one full statement, or the short line under a result row.
     *
     * The lag belongs under every payroll figure, because each one is wrong in
     * the same way; what follows from it, and a change that has not happened
     * yet, are said once per page, under the payslip.
     */
    announce = false,
  } = $props();

  const KEY = {
    min_wage_gross: COPY.payrollNextMinWage,
    max_insurable_income: COPY.payrollNextCeiling,
  };
  // Cents where the figure has them: a minimum wage of 620,20 € printed as
  // 620 € is a figure in no decree.
  const money = (x, lang) => euro(x, lang, Number.isInteger(x) ? 0 : 2);
  const rows = $derived(announce ? (note?.upcoming ?? []).filter((r) => KEY[r.field]) : []);
  const nextSet = $derived(announce ? note?.nextSet : null);
</script>

{#snippet said(lang)}
  {#if note?.lag}
    {t(announce ? COPY.payrollLag : COPY.payrollLagShort, lang, {
      year: yearText(note.lag.year),
      now: yearText(note.lag.currentYear),
    })}
    {#if announce && note.lag.minWageCurrent}
      {t(COPY.payrollLagMinWage, lang, { now: yearText(note.lag.currentYear) })}
    {/if}
  {/if}
  {#if nextSet}
    {t(COPY.payrollNextSet, lang, {
      date: dateShort(nextSet.effectiveFrom, lang),
      year: yearText(nextSet.year),
    })}
  {/if}
  {#each rows as row (row.field)}
    <!-- Said outright: the gap between two iterations is not kept, and
         without it two sentences are set as one. -->
    {` ${t(KEY[row.field], lang, {
      date: dateShort(row.effectiveFrom, lang),
      value: money(row.valueEur, lang),
      now: money(row.nowEur, lang),
    })}`}
    {#if row.gazetteIssue}
      {#if row.sourceUrl}
        <a href={httpUrl(row.sourceUrl)} target="_blank" rel="noopener noreferrer">
          {t(COPY.howSrcDv, lang)},
          {t(COPY.howSrcDvIssue, lang, {
            issue: integer(row.gazetteIssue, lang),
            date: dateShort(row.gazetteDate, lang),
          })} ↗
        </a>
      {:else}
        ({t(COPY.howSrcDv, lang)},
        {t(COPY.howSrcDvIssue, lang, {
          issue: integer(row.gazetteIssue, lang),
          date: dateShort(row.gazetteDate, lang),
        })})
      {/if}
    {/if}
  {/each}
{/snippet}

{#if note?.lag || nextSet || rows.length}
  <p class="payroll-note" class:lag={Boolean(note?.lag)} class:full={announce}>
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
  /* The full lag statement qualifies every figure on the page, so it is read
     in body ink. Not the stale band's red: that band is already up over the
     same fact, and three red paragraphs make a caveat look like a fault. */
  .payroll-note.lag.full {
    color: var(--ink);
  }
  .payroll-note a {
    color: inherit;
  }
</style>
