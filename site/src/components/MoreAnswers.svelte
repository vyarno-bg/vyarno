<script>
  /**
   * The rest of what the page can answer, one card a question, each holding the
   * box it needs and the answer that box moves.
   *
   * Beside its own answer an optional box explains itself. Collected into one
   * form they are a wall of fields under the page's one question, with the rows
   * they fill standing empty a screen away.
   *
   * Two columns that each keep their own height (`.m-more` in `card.css`), dealt
   * so the two end together with nothing typed, and read in DOM order on a phone.
   */
  import { COPY, t } from "../lib/content.js";
  import { yearText } from "../lib/format.js";
  import { SAVINGS_BASE_YEAR } from "../lib/view/results.js";
  import AmountField from "./AmountField.svelte";
  import HomeFields from "./HomeFields.svelte";
  import HomeRow from "./HomeRow.svelte";
  import LeftoverRow from "./LeftoverRow.svelte";
  import PercentileRow from "./PercentileRow.svelte";
  import PocketRow from "./PocketRow.svelte";
  import RaiseFields from "./RaiseFields.svelte";
  import RentRow from "./RentRow.svelte";
  import SavingsRow from "./SavingsRow.svelte";
  import TaxWedgeRow from "./TaxWedgeRow.svelte";

  /**
   * @type {{
   *   calc: import("../lib/calculator.svelte.js").Calculator,
   *   regionChoices?: Array<{code: string, name: string, coverage: string}>,
   *   cityPriceDated?: string,
   * }}
   */
  const { calc, regionChoices = [], cityPriceDated = "" } = $props();

  // The box says how long the money has lain there, or a sum saved last month
  // is told that a third of it is gone.
  const cashLabel = {
    bg: t(COPY.cash, "bg", { y: yearText(SAVINGS_BASE_YEAR) }),
    en: t(COPY.cash, "en", { y: yearText(SAVINGS_BASE_YEAR) }),
  };
</script>

{#snippet head(copy, id)}
  <h3 {id}>
    <span class="l-bg">{copy.bg}</span>
    <span class="l-en">{copy.en}</span>
  </h3>
{/snippet}

<section class="more-answers" aria-labelledby="ask-more-h">
  <div class="intro">
    <h2 id="ask-more-h">
      <span class="l-bg">{COPY.moreAnswersHead.bg}</span>
      <span class="l-en">{COPY.moreAnswersHead.en}</span>
    </h2>
    <p>
      <span class="l-bg">{COPY.moreAnswersLead.bg}</span>
      <span class="l-en">{COPY.moreAnswersLead.en}</span>
    </p>
  </div>

  <div class="m-more">
    <div class="m-stack">
      <section class="m-card q-raise" aria-labelledby="q-raise-h">
        {@render head(COPY.qRaise, "q-raise-h")}
        <RaiseFields {calc} />
        <PocketRow {calc} />
      </section>

      <section class="m-card q-place" aria-labelledby="q-place-h">
        {@render head(COPY.qPlace, "q-place-h")}
        <PercentileRow {calc} {regionChoices} />
      </section>

      <section class="m-card q-cash" aria-labelledby="q-cash-h">
        {@render head(COPY.qCash, "q-cash-h")}
        <AmountField {calc} field="cash" id="inCash" label={cashLabel} />
        <SavingsRow {calc} />
      </section>
    </div>

    <div class="m-stack">
      <section class="m-card q-wedge" aria-labelledby="q-wedge-h">
        {@render head(COPY.qWedge, "q-wedge-h")}
        <TaxWedgeRow {calc} />
      </section>

      <section class="m-card q-rent" aria-labelledby="q-rent-h">
        {@render head(COPY.qRent, "q-rent-h")}
        <AmountField {calc} field="rent" id="inRent" label={COPY.rent} />
        <RentRow {calc} />
      </section>

      <section class="m-card q-home" aria-labelledby="q-home-h">
        {@render head(COPY.qHome, "q-home-h")}
        <label class="homeTog tap">
          <input type="checkbox" bind:checked={calc.homeOn} />
          <span class="l-bg">{COPY.homeToggle.bg}</span>
          <span class="l-en">{COPY.homeToggle.en}</span>
        </label>
        {#if calc.homeOn}
          <HomeFields {calc} />
        {/if}
        <HomeRow
          homeOn={calc.homeOn}
          payTyped={calc.earnersDirty}
          householdNet={calc.householdNet}
          rate={calc.rate}
          term={calc.term}
          termMissing={calc.homeTermMissing}
          downPayPct={calc.downPayPct}
          m2={calc.m2}
          homePrice={calc.homePrice}
          monthlyMort={calc.monthlyMort}
          mortShare={calc.mortShare}
          mortCapEur={calc.mortCapEur}
          mortCapGap={calc.mortCapGap}
          capVerdict={calc.mortVerdict}
          homeYearsVal={calc.homeYearsVal}
          cityNameBg={calc.cityNameBg}
          cityNameEn={calc.cityNameEn}
          maxAffordPrice={calc.maxAffordPrice}
          maxAffordM2={calc.maxAffordM2}
          limits={calc.limits}
          limitsAhead={calc.limitsAhead}
          cityNDistricts={calc.cityNDistricts}
          cityPriceIsLive={calc.cityPriceIsLive}
          priceIsSourced={calc.homePriceIsSourced}
          basisEurPerM2={calc.homeBasis.eurPerM2}
          basisIsOwn={calc.homeBasis.isOwn}
          {cityPriceDated}
        />
      </section>

      {#if calc.earnersDirty && (calc.budget.hasLeftover || calc.budget.over > 0)}
        <section class="m-card q-left" aria-labelledby="q-left-h">
          {@render head(COPY.leftK, "q-left-h")}
          <LeftoverRow {calc} />
        </section>
      {/if}
    </div>
  </div>
</section>

<style>
  .more-answers {
    margin-top: 34px;
  }
  .intro {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 16px;
    margin-bottom: 14px;
  }
  .intro h2 {
    margin: 0;
    font-family: var(--serif);
    font-size: var(--fs-h2);
    font-weight: 700;
    line-height: 1.2;
  }
  .intro p {
    margin: 0;
    font-size: var(--fs-body);
    color: var(--ink-2);
  }
</style>
