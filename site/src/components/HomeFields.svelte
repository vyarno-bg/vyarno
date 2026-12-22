<!--
  The home a reader is looking at: where its price comes from, its size, the
  rate and the term. Everything it moves is in `HomeRow.svelte` under it.
-->
<script>
  import { lang } from "../lib/stores.js";
  import {
    number,
    integer,
    periodLong,
    decimalText,
    parsePercent,
    unreadable,
  } from "../lib/format.js";
  import { COPY, HOME, t } from "../lib/content.js";
  import LimitsNote from "$lib/LimitsNote.svelte";
  import AmountField from "./AmountField.svelte";
  import FieldNote from "./FieldNote.svelte";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator }} */
  const { calc } = $props();

  const fmt = (x, d = 1) => number(x, d, $lang);
  const fmt0 = (x) => integer(x, $lang);

  /**
   * What the rate box SHOWS, which is not always what the model holds.
   * Re-deriving it from the parsed number rewrites it under the caret, so «2,»
   * would normalise to «2» before «2,75» is finished. The draft is assigned
   * only from the published figure, and stops once `rateTouched` flips.
   */
  let rateDraft = $state(decimalText(HOME.rateDefaultPct, $lang));
  $effect(() => {
    if (!calc.rateTouched) rateDraft = decimalText(calc.rate, $lang);
  });

  // The rate's parser is `onRateInput`'s own test: a number above zero.
  const rateNote = $derived(
    unreadable(rateDraft, (text) => (parsePercent(text) > 0 ? 1 : null)) ? COPY.fieldRateKept : null
  );

  // Which tier of the fallback chain the rate came from, in words.
  function rateSourceLabel(l) {
    const labels = {
      new_business: { bg: "ЕЦБ · нови жилищни кредити", en: "ECB · new home loans" },
      // Only reached if the new-business tier is missing. It answers a
      // different question, so it says so rather than passing for "the rate".
      outstanding_stock: {
        bg: "БНБ · средно по изплащаните кредити",
        en: "BNB · loans already being repaid",
      },
      // A reader-facing label, so it says what the number is rather than what
      // the code calls the constant: «сенза» is not a Bulgarian word, and
      // "sentinel" is internal vocabulary either way. Same wording as
      // COPY.rateDefaultOffline, which describes the same fallback.
      offline_sentinel: { bg: "резервна стойност", en: "fallback value" },
    };
    return (
      (labels[calc.mortgageRateData.label] ?? labels.offline_sentinel)[l] ??
      labels.offline_sentinel.en
    );
  }
</script>

<div id="homeInputs">
  <div class="f-row" style="margin-bottom:6px">
    <!-- Price source radio. Default = "from market" — price
       is imot.bg median × m² (the typical-buyer case).
       Manual = user typed the asking price for a home
       they already found. The m² field below is always
       shown (needed to compute years-to-buy at the
       user's salary) but is decoupled from price when
       manual is selected. -->
    <label class="priceModeTog">
      <input
        type="radio"
        name="priceMode"
        value="auto"
        checked={calc.priceMode === "auto"}
        onchange={calc.useMarketPrice}
      />
      <span class="l-bg">{COPY.priceModeAuto.bg}</span>
      <span class="l-en">{COPY.priceModeAuto.en}</span>
    </label>
    <label class="priceModeTog">
      <input
        type="radio"
        name="priceMode"
        value="manual"
        checked={calc.priceMode === "manual"}
        onchange={calc.useManualPrice}
      />
      <span class="l-bg">{COPY.priceModeManual.bg}</span>
      <span class="l-en">{COPY.priceModeManual.en}</span>
    </label>
  </div>
  <div class="f-row">
    <AmountField
      {calc}
      field="m2"
      id="inM2"
      label={COPY.m2Label}
      unit={$lang === "bg" ? "м²" : "m²"}
    />
    <div class="field">
      <label for="inRate">
        <span class="l-bg">{COPY.rateLabel.bg}</span>
        <span class="l-en">{COPY.rateLabel.en}</span>
      </label>
      <span class="unit" data-u="%">
        <input
          id="inRate"
          type="text"
          inputmode="decimal"
          autocomplete="off"
          bind:value={rateDraft}
          oninput={(e) => calc.onRateInput(e)}
          aria-label={t(COPY.rateLabel, $lang)}
          aria-invalid={rateNote ? "true" : undefined}
          aria-describedby={rateNote ? "inRate-note" : undefined}
        />
      </span>
      <FieldNote id="inRate-note" copy={rateNote} args={{ rate: fmt(calc.rate, 2) }} />
      <div class="hint" style="margin-top:4px">
        {#if calc.dataReady && calc.data.mortgage && calc.mortgageRateData.label !== "offline_sentinel"}
          <span class="l-bg">
            {@html t(COPY.rateDefaultLive, $lang, {
              src: rateSourceLabel($lang),
              pct: fmt(calc.mortgageRateData.pct, 2),
              p: periodLong(calc.mortgageRateData.refPeriod, $lang),
            })}
          </span>
          <span class="l-en">
            {@html t(COPY.rateDefaultLive, $lang, {
              src: rateSourceLabel($lang),
              pct: fmt(calc.mortgageRateData.pct, 2),
              p: periodLong(calc.mortgageRateData.refPeriod, $lang),
            })}
          </span>
        {:else}
          <span class="l-bg">
            {@html t(COPY.rateDefaultOffline, $lang, {
              src: HOME.rateDefaultSource,
              pct: fmt(HOME.rateDefaultPct, 2),
            })}
          </span>
          <span class="l-en">
            {@html t(COPY.rateDefaultOffline, $lang, {
              src: HOME.rateDefaultSource,
              pct: fmt(HOME.rateDefaultPct, 2),
            })}
          </span>
        {/if}
      </div>
      <!-- The total cost of the same credit: APRC (ГПР), the
         charges the bank requires in order to lend included. An
         official monthly ЕЦБ figure rather than an advertised
         promotional from-rate, and the cost of the CREDIT rather
         than of the purchase — the directives defining it exclude
         notarial costs and the transfer-registration fee. Shown as
         a sub-caption so the cheaper headline rate is never the
         only number on screen. -->
      {#if calc.mortgageAprcData}
        <div class="hint" style="margin-top:2px">
          <span class="l-bg">
            {@html t(COPY.rateAprc, $lang, {
              pct: fmt(calc.mortgageAprcData.pct, 2),
              p: periodLong(calc.mortgageAprcData.refPeriod, $lang),
            })}
          </span>
          <span class="l-en">
            {@html t(COPY.rateAprc, $lang, {
              pct: fmt(calc.mortgageAprcData.pct, 2),
              p: periodLong(calc.mortgageAprcData.refPeriod, $lang),
            })}
          </span>
        </div>
      {/if}
    </div>
  </div>
  <div class="f-row">
    <!-- Manual price input. Shown only when priceMode === "manual".
       The homePrice derived uses this when set, so the
       mortgage math immediately reflects the asking price.
       Hint below shows the implied €/m² next to the median for
       the reader's own град, and only when there is one. -->
    {#if calc.priceMode === "manual"}
      <div class="field wide">
        <AmountField {calc} field="manualPrice" id="inManualPrice" label={COPY.manualPriceLabel} />
        <!-- The comparison in brackets names the city it is a median OF,
             and it is drawn only when there IS one: this is where somebody
             checks their own asking price against имот.bg's. -->
        <div class="hint" style="margin-top:4px">
          <span class="l-bg">
            при {calc.m2} м² ≈ <b>{fmt0(calc.manualEurPerM2)} €/м²</b>
            {calc.manualEurPerM2 > 0 && calc.cityPriceIsLive
              ? t(COPY.manualVsMedian, "bg", {
                  city: calc.cityNameBg,
                  pm2: fmt0(calc.cityEurPerM2),
                })
              : ""}.
          </span>
          <span class="l-en">
            at {calc.m2} m² ≈ <b>€{fmt0(calc.manualEurPerM2)}/m²</b>
            {calc.manualEurPerM2 > 0 && calc.cityPriceIsLive
              ? t(COPY.manualVsMedian, "en", {
                  city: calc.cityNameEn,
                  pm2: fmt0(calc.cityEurPerM2),
                })
              : ""}.
          </span>
        </div>
      </div>
    {/if}
    <div class="field wide">
      <label for="inTerm">
        <span class="l-bg">{COPY.termLabel.bg}</span>
        <span class="l-en">{COPY.termLabel.en}</span>
      </label>
      <!-- Capped at the BNB maturity limit (30y). A longer term
         would quote a payment no BG bank can legally offer. -->
      <span class="unit" data-u={$lang === "bg" ? "г." : "yrs"}>
        <input
          id="inTerm"
          type="number"
          inputmode="numeric"
          min="5"
          max={calc.limits.maturityMaxYears}
          step="1"
          bind:value={calc.term}
          aria-label={t(COPY.termLabel, $lang)}
        />
      </span>
      <div class="hint" style="margin-top:4px">
        <span class="l-bg">
          {@html t(COPY.limitsNote, $lang, {
            ltv: fmt0(100 - calc.downPayPct),
            d: fmt0(calc.downPayPct),
            ty: fmt0(calc.limits.maturityMaxYears),
          })}
        </span>
        <span class="l-en">
          {@html t(COPY.limitsNote, $lang, {
            ltv: fmt0(100 - calc.downPayPct),
            d: fmt0(calc.downPayPct),
            ty: fmt0(calc.limits.maturityMaxYears),
          })}
        </span>
      </div>
      <LimitsNote ahead={calc.limitsAhead} />
    </div>
  </div>
</div>

<style>
  #homeInputs {
    margin-top: 12px;
  }
  .wide {
    grid-column: 1 / -1;
  }
  /* Price-source radio, for someone who already found a home. Same flex
     treatment as homeTog above; the two labels sit on one row and whichever
     is checked drives the homePrice derived value. */
  .priceModeTog {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-family: var(--mono);
    font-size: var(--fs-small);
    color: var(--ink-2);
    cursor: pointer;
    user-select: none;
    margin-right: 14px;
  }
  /* Two rows on a phone, 35px apart, so a hit area would overlap its
     neighbour's; the row takes the height instead. */
  @media (pointer: coarse) {
    .priceModeTog {
      min-height: 44px;
    }
  }
  .priceModeTog input {
    accent-color: var(--real);
    width: 14px;
    height: 14px;
    margin: 0;
    cursor: pointer;
  }
</style>
