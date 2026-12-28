<!--
  What the payment on a home is worked out with, under the answer: БНБ's limits
  today and what changes them, where the price and the rate come from, and the
  working folded. Before the answer they are a phone's screen of rules between
  the boxes and what they come to.
-->
<script>
  import { integer, number, periodLong, periodMonths } from "../lib/format.js";
  import { COPY, t } from "../lib/content.js";
  import { bankOf } from "../lib/view/lending.js";
  import LimitsNote from "$lib/LimitsNote.svelte";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator, cityPriceDated?: string }} */
  const { calc, cityPriceDated = "" } = $props();

  // Which published rate the box opened on, in words.
  const RATE_SOURCE = {
    new_business: { bg: "нови жилищни кредити", en: "new home loans" },
    // Only reached if the new-business tier is missing. It answers a
    // different question, so it says so rather than passing for "the rate".
    outstanding_stock: {
      bg: "средно по изплащаните кредити",
      en: "loans already being repaid",
    },
  };
  const rateArgs = (l) => ({
    src: `${bankOf(calc.mortgageRateData.source)[l]} · ${RATE_SOURCE[calc.mortgageRateData.label][l]}`,
    pct: number(calc.mortgageRateData.pct, 2, l),
    p: periodLong(calc.mortgageRateData.refPeriod, l),
  });
  // The APRC (ГПР): an official monthly ЕЦБ figure rather than an advertised
  // from-rate, so the cheaper headline is never the only number on screen.
  // Its month only where it is not the rate's.
  const aprcArgs = (l) => {
    const { pct, refPeriod } = calc.mortgageAprcData;
    const same = refPeriod === calc.mortgageRateData.refPeriod;
    return { pct: number(pct, 2, l), p: same ? "" : ` · ${periodLong(refPeriod, l)}` };
  };
  const priceArgs = (l) => ({ n: integer(calc.cityNDistricts, l), dated: cityPriceDated });
  const limitArgs = (l) => ({
    ltv: integer(100 - calc.downPayPct, l),
    dsti: integer(calc.limits.dstiMaxPct, l),
    ty: integer(calc.limits.maturityMaxYears, l),
  });
  /** Whether the row above prices a payment, and so has a working. */
  const priced = $derived(
    calc.earnersDirty &&
      calc.householdNet > 0 &&
      calc.homePrice > 0 &&
      !calc.homeRateMissing &&
      !calc.homeTermMissing
  );
  const howArgs = (l) => ({
    t: integer(calc.term, l),
    r: number(calc.homeRate.pct, 2, l),
    cap: integer(calc.limits.prudentDstiPct, l),
    dsti: integer(calc.limits.dstiMaxPct, l),
  });
  const seen = $derived(calc.limits.observedDstiPct && calc.limits.observedDstiPeriod);
  const seenArgs = (l) => ({
    p: periodMonths(calc.limits.observedDstiPeriod, l),
    x: integer(calc.limits.observedDstiPct, l),
  });
</script>

<div class="terms">
  <p>
    <span class="l-bg">
      {@html t(COPY.limitsNote, "bg", limitArgs("bg"))}
    </span>
    <span class="l-en">
      {@html t(COPY.limitsNote, "en", limitArgs("en"))}
    </span>
  </p>
  <LimitsNote ahead={calc.limitsAhead} price={calc.homePrice || null} brief />

  <!-- Where the price and the rate come from. In the open, and the rate with the
       loan's charges beside it, so the cheaper of the two never stands alone. -->
  <p>
    {#if calc.homePrice > 0 && !calc.homeBasis.isOwn && calc.cityNDistricts}
      <span class="l-bg">{@html t(COPY.homeYearsSrc, "bg", priceArgs("bg"))}</span>
      <span class="l-en">{@html t(COPY.homeYearsSrc, "en", priceArgs("en"))}</span>
    {/if}
    {#if calc.mortgageRateData.pct !== null}
      <span class="l-bg">{@html t(COPY.rateDefaultLive, "bg", rateArgs("bg"))}</span>
      <span class="l-en">{@html t(COPY.rateDefaultLive, "en", rateArgs("en"))}</span>
    {/if}
    {#if calc.mortgageAprcData}
      <span class="l-bg">{@html t(COPY.rateAprc, "bg", aprcArgs("bg"))}</span>
      <span class="l-en">{@html t(COPY.rateAprc, "en", aprcArgs("en"))}</span>
    {/if}
  </p>
  {#if priced}
    <details>
      <summary class="disclose">
        <span class="dc-caret" aria-hidden="true">›</span>
        <span class="l-bg">{COPY.discloseRankWhy.bg}</span>
        <span class="l-en">{COPY.discloseRankWhy.en}</span>
      </summary>
      <p>
        <span class="l-bg">
          {t(COPY.homeHow, "bg", howArgs("bg"))}
          {#if seen}{t(COPY.homeSeen, "bg", seenArgs("bg"))}{/if}
        </span>
        <span class="l-en">
          {t(COPY.homeHow, "en", howArgs("en"))}
          {#if seen}{t(COPY.homeSeen, "en", seenArgs("en"))}{/if}
        </span>
      </p>
    </details>
  {/if}
</div>

<style>
  .terms {
    margin-top: 5px;
    font-size: var(--fs-fine);
    line-height: 1.4;
    color: var(--muted);
  }
  p,
  .terms :global(.limits-note) {
    margin: 5px 0 0;
  }
  details {
    margin-top: 10px;
  }
</style>
