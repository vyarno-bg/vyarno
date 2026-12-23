<!--
  The home a reader is looking at: where its price comes from, its size, the
  rate and the term. Everything it moves is in `HomeRow.svelte` under it.
-->
<script>
  import { untrack } from "svelte";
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
  import { rateIsUsable } from "../lib/view/loan.js";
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
   * would normalise to «2» before «2,75» is finished. It opens on the model's
   * own rate, because these fields come back with the reader's in it: after the
   * home is ticked off and on, after a restore, in the other language.
   */
  let rateDraft = $state(
    decimalText(
      untrack(() => calc.rate),
      $lang
    )
  );
  $effect(() => {
    if (!calc.rateTouched) rateDraft = decimalText(calc.rate, $lang);
  });

  // `onRateInput`'s own test, the one `/credit/` puts to a typed rate.
  const rateNote = $derived(
    unreadable(rateDraft, (text) => (rateIsUsable(parsePercent(text)) ? 1 : null))
      ? COPY.fieldRateKept
      : null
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
  <div class="modes">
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
  <!-- First, under the choice that brought it: a price typed into the size box
       is «120000 м²». The price in brackets names the city it is a median OF,
       and it is drawn only when there is one. -->
  {#if calc.priceMode === "manual"}
    <div class="own">
      <AmountField {calc} field="manualPrice" id="inManualPrice" label={COPY.manualPriceLabel} />
      {#if calc.manualEurPerM2 > 0}
        <div class="hint">
          <span class="l-bg">
            при {calc.area} м² ≈ <b>{fmt0(calc.manualEurPerM2)} €/м²</b>
            {calc.cityPriceIsLive
              ? t(COPY.manualVsMedian, "bg", {
                  city: calc.cityNameBg,
                  pm2: fmt0(calc.cityEurPerM2),
                })
              : ""}
          </span>
          <span class="l-en">
            at {calc.area} m² ≈ <b>€{fmt0(calc.manualEurPerM2)}/m²</b>
            {calc.cityPriceIsLive
              ? t(COPY.manualVsMedian, "en", {
                  city: calc.cityNameEn,
                  pm2: fmt0(calc.cityEurPerM2),
                })
              : ""}
          </span>
        </div>
      {/if}
    </div>
  {/if}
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
  .modes {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    margin-bottom: 8px;
  }
  .own {
    margin-bottom: 12px;
  }
  .own .hint {
    margin-top: 4px;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  /* Price-source radio, for someone who already found a home. Same flex
     treatment as homeTog above; the two labels sit on one row and whichever
     is checked drives the homePrice derived value. */
  .priceModeTog {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: var(--fs-small);
    color: var(--ink-2);
    cursor: pointer;
    user-select: none;
  }
  /* The label takes the height: a hit area drawn past it would overlap the
     other one's where the two wrap. */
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
