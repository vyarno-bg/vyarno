<!--
  What the payment on a home is worked out with: the published rate the box
  opened on, what the same loan costs with its charges, and БНБ's limits. Under
  the answer, since read before it they were a phone's screen of rules between
  the boxes and what they come to.
-->
<script>
  import { integer, number, periodLong } from "../lib/format.js";
  import { COPY, t } from "../lib/content.js";
  import { bankOf } from "../lib/view/lending.js";
  import LimitsNote from "$lib/LimitsNote.svelte";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator }} */
  const { calc } = $props();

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
  const aprcArgs = (l) => ({
    pct: number(calc.mortgageAprcData.pct, 2, l),
    p: periodLong(calc.mortgageAprcData.refPeriod, l),
  });
  const limitArgs = (l) => ({
    ltv: integer(100 - calc.downPayPct, l),
    d: integer(calc.downPayPct, l),
    ty: integer(calc.limits.maturityMaxYears, l),
  });
</script>

<div class="terms">
  {#if calc.mortgageRateData.pct !== null}
    <p>
      <span class="l-bg">{@html t(COPY.rateDefaultLive, "bg", rateArgs("bg"))}</span>
      <span class="l-en">{@html t(COPY.rateDefaultLive, "en", rateArgs("en"))}</span>
    </p>
  {/if}
  {#if calc.mortgageAprcData}
    <p>
      <span class="l-bg">{@html t(COPY.rateAprc, "bg", aprcArgs("bg"))}</span>
      <span class="l-en">{@html t(COPY.rateAprc, "en", aprcArgs("en"))}</span>
    </p>
  {/if}
  <p>
    <span class="l-bg">{@html t(COPY.limitsNote, "bg", limitArgs("bg"))}</span>
    <span class="l-en">{@html t(COPY.limitsNote, "en", limitArgs("en"))}</span>
  </p>
  <LimitsNote ahead={calc.limitsAhead} />
</div>

<style>
  .terms {
    margin-top: 12px;
    font-size: var(--fs-small);
    line-height: 1.5;
    color: var(--muted);
  }
  p {
    margin: 4px 0 0;
  }
</style>
