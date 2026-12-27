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
   *
   * The menus link to the five headings by id. The build serves them with
   * `served`, over the outline of a card: an answer worked out for nobody is
   * not for a crawler to index (`docs/seo.md` §"The rule"), and a link opened
   * before the scripts run has to find its section.
   */
  import { COPY, t } from "../lib/content.js";
  import { yearText } from "../lib/format.js";
  import { langHref } from "../lib/stores.js";
  import { typing } from "../lib/typing.js";
  import { SAVINGS_BASE_YEAR } from "../lib/view/results.js";
  import AmountField from "./AmountField.svelte";
  import EarnerBoxes from "./EarnerBoxes.svelte";
  import HomeFields from "./HomeFields.svelte";
  import HomeRow from "./HomeRow.svelte";
  import HomeTerms from "./HomeTerms.svelte";
  import LeftoverRow from "./LeftoverRow.svelte";
  import PercentileRow from "./PercentileRow.svelte";
  import PocketRow from "./PocketRow.svelte";
  import RaiseFields from "./RaiseFields.svelte";
  import RegionPicker from "./RegionPicker.svelte";
  import RentRow from "./RentRow.svelte";
  import SavingsRow from "./SavingsRow.svelte";

  /**
   * @type {{
   *   calc: import("../lib/calculator.svelte.js").Calculator,
   *   regionChoices?: Array<{code: string, name: string, coverage: string}>,
   *   cityPriceDated?: string,
   *   served?: boolean,
   * }}
   */
  const { calc, regionChoices = [], cityPriceDated = "", served = false } = $props();

  // Which card the reader is in, and only its answer is read aloud. A digit of
  // pay moves every row here, and a screen reader's user hears the rent and the
  // home of somebody who has filled in neither before the answer they asked
  // for. `input` as well as focus: Safari gives a clicked checkbox none.
  let askedIn = $state("");
  const entered = ({ target }) => {
    askedIn = target.closest("[data-card]")?.dataset.card ?? "";
  };

  // A pay is asked for here too while there is none: a link from a city's page
  // or the menu lands on this card, three thousand pixels under the pay card.
  // Once it has been typed in here it stays, or the first digit takes the box
  // away from under the second.
  let paidHere = $state(false);
  const homePay = $derived({
    bg: t(COPY.homePayK, "bg", {
      b: (calc.payBasis === "gross" ? COPY.basisGross : COPY.basisNet).bg,
    }),
    en: t(COPY.homePayK, "en", {
      b: (calc.payBasis === "gross" ? COPY.basisGross : COPY.basisNet).en,
    }),
  });

  // The box says how long the money has lain there, or a sum saved last month
  // is told that a third of it is gone.
  const cashLabel = {
    bg: t(COPY.cash, "bg", { y: yearText(SAVINGS_BASE_YEAR) }),
    en: t(COPY.cash, "en", { y: yearText(SAVINGS_BASE_YEAR) }),
  };
</script>

<svelte:document onfocusin={entered} oninput={entered} />

<!-- One card: its question, what it needs and answers, and the page that says
     more about the same thing. -->
{#snippet card(name, copy, body, links = [])}
  <section class="m-card q-{name}" data-card={name} aria-labelledby="q-{name}-h">
    <h3 id="q-{name}-h">
      <span class="l-bg">{copy.bg}</span>
      <span class="l-en">{copy.en}</span>
    </h3>
    {#if served}
      <div class="outline" aria-hidden="true"><i></i><i></i><i></i></div>
    {:else}
      {@render body()}
    {/if}
    {#each links as { href, says } (href)}
      <p class="onward">
        <a class="l-bg" href={langHref(href, "bg")}>{says.bg} →</a>
        <a class="l-en" href={langHref(href, "en")}>{says.en} →</a>
      </p>
    {/each}
  </section>
{/snippet}

{#snippet raise()}
  <RaiseFields {calc} />
  <PocketRow {calc} aloud={askedIn === "raise"} />
{/snippet}

{#snippet place()}
  <PercentileRow {calc} {regionChoices} aloud={askedIn === "place"} />
{/snippet}

{#snippet cash()}
  <AmountField {calc} field="cash" id="inCash" label={cashLabel} />
  <SavingsRow {calc} aloud={askedIn === "cash"} />
{/snippet}

{#snippet rent()}
  <AmountField {calc} field="rent" id="inRent" label={COPY.rent} />
  <RentRow {calc} aloud={askedIn === "rent"} />
{/snippet}

{#snippet home()}
  {#if paidHere || !calc.earnersDirty}
    <div class="field" use:typing onfocusin={() => (paidHere = true)}>
      {#if !calc.hasHousehold}
        <label for="homeSalary">
          <span class="l-bg">{homePay.bg}</span>
          <span class="l-en">{homePay.en}</span>
        </label>
      {/if}
      <EarnerBoxes {calc} at="home" label={homePay} />
    </div>
  {/if}
  {#if regionChoices.length > 0}
    <div class="field">
      <RegionPicker options={regionChoices} id="homeCity" label={COPY.homeCityK} />
    </div>
  {/if}
  <label class="homeTog tap">
    <input type="checkbox" bind:checked={calc.homeOn} />
    <span class="l-bg">{COPY.homeToggle.bg}</span>
    <span class="l-en">{COPY.homeToggle.en}</span>
  </label>
  {#if calc.homeOn}
    <HomeFields {calc} />
  {/if}
  <HomeRow
    aloud={askedIn === "home"}
    homeOn={calc.homeOn}
    payTyped={calc.earnersDirty}
    householdNet={calc.householdNet}
    rate={calc.homeRate.pct}
    term={calc.term}
    rateMissing={calc.homeRateMissing}
    termMissing={calc.homeTermMissing}
    downPayPct={calc.downPayPct}
    m2={calc.area}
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
    priceIsSourced={calc.homePriceIsSourced}
    basisEurPerM2={calc.homeBasis.eurPerM2}
    basisIsOwn={calc.homeBasis.isOwn}
    {cityPriceDated}
  />
  {#if calc.homeOn}
    <HomeTerms {calc} />
  {/if}
{/snippet}

{#snippet left()}
  <LeftoverRow {calc} />
{/snippet}

<section class="more-answers" class:served aria-labelledby="ask-more-h">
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
      {@render card("raise", COPY.qRaise, raise, [
        { href: "/salary/#min-wage", says: COPY.minWageFromCalcK },
      ])}
      {@render card("place", COPY.qPlace, place, [{ href: "/salary/", says: COPY.salFromCalcK }])}
      {@render card("cash", COPY.qCash, cash)}
    </div>

    <div class="m-stack">
      {@render card("rent", COPY.qRent, rent, [
        { href: "/naem-ili-pokupka/", says: COPY.rentBuyFromCalcK },
      ])}
      {@render card("home", COPY.qHome, home, [
        { href: "/sdelka/", says: COPY.dealMoreK },
        { href: "/market/", says: COPY.marketMoreK },
      ])}
      {#if !served && calc.earnersDirty && (calc.budget.hasLeftover || calc.budget.over > 0)}
        {@render card("left", COPY.leftK, left)}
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
  /* Where a link from the menu, and the way back from a box, land: the card's
     own edge under whatever is stuck to the top of the window. */
  .m-card {
    scroll-margin-top: calc(var(--masthead-h, 0px) + 12px);
  }
  h3 {
    scroll-margin-top: calc(var(--masthead-h, 0px) + 33px);
  }
  .onward {
    margin: 12px 0 0;
  }
  .onward + .onward {
    margin-top: 6px;
  }
  /* Under a thumb each link brings 11px of its own above and below. */
  @media (pointer: coarse) {
    .onward {
      margin-top: 4px;
    }
    .onward + .onward {
      margin-top: 0;
    }
    .onward:last-child {
      margin-bottom: -10px;
    }
  }
  .outline {
    display: grid;
    gap: 10px;
  }
  .outline i {
    height: 0.75rem;
    border-radius: 3px;
    background: var(--line);
  }
  .outline i:first-child {
    height: 2.5rem;
  }
  .outline i:last-child {
    width: 60%;
  }
  /* `CalcWait.svelte`'s reason: with no scripts the cards never fill. */
  @media (scripting: none), print {
    .served {
      display: none;
    }
  }
</style>
