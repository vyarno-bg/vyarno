<!--
  A БНБ decision that is announced and not yet in force.

  Drawn where the limits in force are stated, so the figure a reader is saving
  towards and the one that will bind on the day they sign are on the same
  screen. `view/home.js#lendingLimitsAhead` decides it from the reader's date
  in Sofia; null, which is every ordinary day, draws nothing. With a price it
  says the own money that home takes too. `brief` is one line, for under today's
  limits, which it names in the same order and does not repeat.

  In `lib/` because `/` and `/credit/` both state the limits.
-->
<script>
  import { COPY, t } from "$lib/content.js";
  import { bnbRelease, dateLong, euro, httpUrl, integer } from "$lib/format.js";
  import { downPaymentAhead } from "$lib/view/home.js";

  const {
    /** @type {ReturnType<typeof import("./view/home.js").lendingLimitsAhead>} */
    ahead = null,
    /** @type {number|null} the home on the screen, in euro */
    price = null,
    brief = false,
  } = $props();

  const own = $derived(downPaymentAhead(price, ahead));

  const KEY = {
    down: COPY.limitsAheadDown,
    dsti: COPY.limitsAheadDsti,
    term: COPY.limitsAheadTerm,
  };
  const BRIEF = {
    down: COPY.limitsBriefDown,
    dsti: COPY.limitsBriefDsti,
    term: COPY.limitsBriefTerm,
  };
  /** Every change in one breath: «кредит до 80%, всички вноски до 45%.» */
  const inBrief = (l) => {
    const said = ahead.changes.map((c) =>
      t(BRIEF[c.limit], l, { v: integer(shown(c, c.next), l) })
    );
    const line = said.join(", ").replace(/\.?$/, ".");
    return own
      ? `${line} ${t(COPY.limitsBriefOwn, l, { own: euro(own.eur, l), d: integer(own.pct, l) })}`
      : line;
  };
  // The down payment is said as the loan it leaves, which is what БНБ cap.
  const shown = (c, v) => (c.limit === "down" ? 100 - v : v);
</script>

{#snippet said(lang)}
  {@const date = dateLong(ahead.effectiveFrom, lang)}
  {#if brief}
    <b>{t(COPY.limitsBriefLead, lang, { date })}</b>
    {inBrief(lang)}
  {:else}
    <b>{t(COPY.limitsAheadLead, lang, { date })}</b>
    {#each ahead.changes as c (c.limit)}
      <!-- Said outright: the gap between two iterations is not kept, and
           without it two sentences are set as one. -->
      {` ${t(KEY[c.limit], lang, {
        v: integer(shown(c, c.next), lang),
        now: integer(shown(c, c.now), lang),
      })}`}
      {#if own && c.limit === "down"}
        {t(COPY.limitsAheadOwn, lang, {
          price: euro(price, lang),
          v: euro(own.eur, lang),
          now: euro(own.nowEur, lang),
        })}
      {/if}
    {/each}
  {/if}
  {#if ahead.sourceUrl}
    <a href={httpUrl(bnbRelease(ahead.sourceUrl, lang))} target="_blank" rel="noopener noreferrer">
      {t(COPY.crdWhoseBnb, lang)}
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
