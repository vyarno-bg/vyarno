<!--
  The home row: the monthly payment, how much of take-home it takes, the side of
  our 30%-of-net line that falls on, and then the home and what else the pay
  reaches. Every figure arrives computed. The limits and the sources are
  `HomeTerms.svelte`'s, under it.
-->
<script>
  import { lang } from "$lib/stores.js";
  import { COPY, t } from "$lib/content.js";
  import { bgIn, dateLong, euro, metres, number, integer, safeText } from "$lib/format.js";
  import { downPaymentAhead } from "$lib/view/home.js";
  import JumpTo from "./JumpTo.svelte";
  import PayGauge from "./PayGauge.svelte";

  const {
    /** Whether the reader is in this card, and so hears its answer change. */
    aloud = false,
    /** The row renders only when the home block is switched on. */
    homeOn = false,
    /** Whether a pay is the reader's own. Years of somebody's pay and a share
        of it are about them, so the row asks for one before it says either. */
    payTyped = false,
    /** Monthly take-home for the WHOLE household, the denominator for every
     * share below. A joint application is assessed on the incomes that service
     * the loan, and the 30% line is drawn against the money that arrives. */
    householdNet = 0,
    /** Annual interest rate (%) and term in years, as entered. */
    rate = null,
    term = 0,
    /** True where no rate was published or typed, and while the term is empty
        or under a year: nothing that depends on either is quoted
        (`view/home.js#mortgagePanel`). */
    rateMissing = false,
    termMissing = false,
    /** Deposit share (%), so the loan is (100 − downPayPct)% of the price. */
    downPayPct = 0,
    /** Size in m² and the resulting price. */
    m2 = 0,
    homePrice = 0,
    /** The annuity payment and its share of take-home. */
    monthlyMort = 0,
    mortShare = 0,
    /** The 30%-of-net line in euro, and the signed distance to it. */
    mortCapEur = 0,
    mortCapGap = 0,
    /** The share as printed and its side of the line, one decision
        (`view/home.js#mortgagePanel`); `at` reads as not within. */
    capVerdict = { shown: 0, side: "under", gapDigits: 0, onLine: false },
    /** Years of whole take-home the price amounts to. */
    homeYearsVal = 0,
    /** The reverse reading: the most this income could carry. */
    maxAffordPrice = 0,
    maxAffordM2 = 0,
    /** The limits of the day (`view/home.js#lendingLimitsOn`), our own line with them. */
    limits = {},
    /** The БНБ decision ahead of its day (`view/home.js#lendingLimitsAhead`). */
    limitsAhead = null,
    /** The chosen град, by имот.bg's own name for it. */
    cityNameBg = "",
    cityNameEn = "",
    /** Whether the price has a source: имот.bg's median for the reader's own
        град, or one they typed. There is no third answer — see
        `view/home.js#homePriceFor`. */
    priceIsSourced = false,
    /** The €/m² the price above is built from, and whether it is the reader's
        own — `view/home.js#homePriceBasis`, so the bracket and the total cannot end
        up describing different prices. */
    basisEurPerM2 = 0,
    basisIsOwn = false,
  } = $props();

  const fmt = (x, d = 1) => number(x, d, $lang);
  const fmt0 = (x) => integer(x, $lang);
  const ownOf = (price) => (price * downPayPct) / 100;
  const money = (x, d = 0) => euro(x, $lang, d);
  const priced = $derived(!rateMissing && !termMissing);
  const sideArgs = $derived({
    gap: fmt(Math.abs(mortCapGap), capVerdict.gapDigits),
    cap: fmt0(limits.prudentDstiPct),
  });

  // The €/m² in the bracket is the one the total beside it is built from, and
  // the basis word says whose it is. In manual mode both are the reader's own;
  // captioning their price with имот.bg's median stated that a number they
  // invented came off имот.bg's districts, and the two differed — €200 000 over
  // 70 m² is €2857, not the €2501 it printed.
</script>

<!-- The share of their own money a reader is saving towards has a day it
     changes on, so the new one stands beside today's until then. -->
{#snippet ownAhead(price)}
  {@const soon = downPaymentAhead(price, limitsAhead)}
  {#if soon}
    {@const said = (l) =>
      t(COPY.homeOwnAhead, l, {
        date: dateLong(soon.from, l),
        d: fmt0(soon.pct),
        own: fmt0(soon.eur),
      })}
    <div class="rr-note own-ahead">
      <span class="l-bg">{said("bg")}</span>
      <span class="l-en">{said("en")}</span>
    </div>
  {/if}
{/snippet}

<!-- What a payment on our 30% line pays for, run back to a price. On the example
     wage the sentence says whose pay it is (P7). -->
{#snippet reach()}
  {@const args = {
    s: fmt0(householdNet),
    c: fmt0(mortCapEur),
    p: fmt0(maxAffordPrice),
  }}
  {@const m = metres(maxAffordM2, $lang)}
  <div class="rr-t">
    <span class="l-bg">
      {payTyped ? "" : COPY.payIsExample.bg}
      {@html t(payTyped && !homeOn ? COPY.homeReachTyped : COPY.homeReach, "bg", args)}
      {#if maxAffordM2 > 0}{@html t(COPY.homeReachM2, "bg", { city: safeText(cityNameBg), m })}{/if}
    </span>
    <span class="l-en">
      {payTyped ? "" : COPY.payIsExample.en}
      {@html t(payTyped && !homeOn ? COPY.homeReachTyped : COPY.homeReach, "en", args)}
      {#if maxAffordM2 > 0}{@html t(COPY.homeReachM2, "en", { city: safeText(cityNameEn), m })}{/if}
    </span>
  </div>
{/snippet}

<!-- Which side of our line the payment is on, as `lineVerdict` decided it. -->
{#snippet side(l)}
  {#if capVerdict.side === "over"}
    {@html t(COPY.homeSideOver, l, sideArgs)}
  {:else if capVerdict.side === "under"}
    {@html t(COPY.homeSideUnder, l, sideArgs)}
  {:else if capVerdict.onLine}
    {@html t(COPY.homeSideOn, l, sideArgs)}
  {:else}
    {@html t(mortCapGap > 0 ? COPY.homeSideAtOver : COPY.homeSideAtUnder, l, sideArgs)}
  {/if}
{/snippet}

<!-- One live row whatever it says, since a region that arrives with its text is
     not read out; the 30% bar and its working are for the eye. -->
<div class="r-row" aria-live={aloud ? "polite" : "off"}>
  {#if !homeOn && householdNet > 0 && maxAffordPrice > 0}
    <!-- What a pay reaches, before a home is named: the payment on our 30% line
       run back to a price, at the rate, term and deposit the fields open on.
       On the example wage the sentence says whose pay it is (P7). -->
    {#if payTyped}
      <div class="rr-top">
        <span class="rr-k">
          <span class="l-bg">{COPY.homeUpTo.bg}</span><span class="l-en">{COPY.homeUpTo.en}</span>
        </span>
        <span class="rr-v">{money(maxAffordPrice)}</span>
      </div>
    {/if}
    {@render reach()}
    <div class="rr-note">
      <span class="l-bg">
        {t(COPY.homeReachTerms, "bg", {
          r: number(rate, 2, "bg"),
          t: fmt0(term),
          d: fmt0(downPayPct),
          own: fmt0(ownOf(maxAffordPrice)),
        })}
      </span>
      <span class="l-en">
        {t(COPY.homeReachTerms, "en", {
          r: number(rate, 2, "en"),
          t: fmt0(term),
          d: fmt0(downPayPct),
          own: fmt0(ownOf(maxAffordPrice)),
        })}
      </span>
    </div>
    {@render ownAhead(maxAffordPrice)}
  {:else if homeOn && !payTyped}
    <div class="rr-t">
      <JumpTo to="homeSalary">
        <span class="l-bg">{COPY.homeNoSalary.bg}</span>
        <span class="l-en">{COPY.homeNoSalary.en}</span>
      </JumpTo>
    </div>
  {:else if homeOn && householdNet > 0 && !priceIsSourced}
    <!-- Nothing is priced until a €/m² comes from somewhere. One sentence for
       every way to get here: which one it is belongs to the housing card in
       the strip. -->
    <div class="rr-t">
      <JumpTo to="homeCity">
        <span class="l-bg">{COPY.homeNoPrice.bg}</span>
        <span class="l-en">{COPY.homeNoPrice.en}</span>
      </JumpTo>
    </div>
  {:else if homeOn && householdNet > 0 && !(homePrice > 0)}
    <div class="rr-t">
      <JumpTo to="inM2">
        <span class="l-bg">{COPY.homeNoArea.bg}</span>
        <span class="l-en">{COPY.homeNoArea.en}</span>
      </JumpTo>
    </div>
  {:else if homeOn && householdNet > 0}
    <!-- The payment and whether it is within the line, which is what the card's
         heading asked. Neither is said while the rate or the term is missing. -->
    {#if priced}
      <p class="lead-money">
        <b>{money(monthlyMort)}</b>
        <span class="l-bg">{t(COPY.homeMort, "bg", { s: fmt0(capVerdict.shown) })}</span>
        <span class="l-en">{t(COPY.homeMort, "en", { s: fmt0(capVerdict.shown) })}</span>
      </p>
      <p class="verdict" class:within={capVerdict.side === "under"}>
        <span class="l-bg">{@render side("bg")}</span>
        <span class="l-en">{@render side("en")}</span>
      </p>
      <PayGauge
        share={mortShare}
        within={capVerdict.side === "under"}
        line={limits.prudentDstiPct}
      />
    {/if}
    <!-- Through `t()` with the sentence chosen in front of it, because both the
         SENTENCE and the basis word are choices. A reader who typed their own
         price without picking an област told the page what a home costs and not
         where it is, and the with-a-city form renders «70 кв. м в  ≈ €200 000»,
         a dangling preposition round an empty <b>.

         The €/m² in the bracket is the one the total beside it is built from,
         and the basis word says whose it is. Captioning a price the reader
         typed with имот.bg's median stated that a number they invented came off
         имот.bg's districts, and the two differed: €200 000 over 70 m² is
         €2857, not the €2501 it printed. -->
    {@const own = { own: fmt0(ownOf(homePrice)), d: fmt0(downPayPct) }}
    {#if m2 > 0}
      <div class="rr-t">
        <span class="l-bg">
          {@html t(cityNameBg ? COPY.homeYears : COPY.homeYearsNoCity, "bg", {
            v: bgIn(cityNameBg),
            city: safeText(cityNameBg),
            m: fmt(m2, m2 % 1 ? 1 : 0),
            p: fmt0(homePrice),
            pm2: fmt0(basisEurPerM2),
            basis: basisIsOwn ? COPY.homeBasisOwn.bg : COPY.homeBasisMedian.bg,
            y: fmt(homeYearsVal),
          })}
          {@html t(COPY.homeOwn, "bg", own)}
        </span>
        <span class="l-en">
          {@html t(cityNameBg ? COPY.homeYears : COPY.homeYearsNoCity, "en", {
            city: safeText(cityNameEn),
            m: fmt(m2, m2 % 1 ? 1 : 0),
            p: fmt0(homePrice),
            pm2: fmt0(basisEurPerM2),
            basis: basisIsOwn ? COPY.homeBasisOwn.en : COPY.homeBasisMedian.en,
            y: fmt(homeYearsVal),
          })}
          {@html t(COPY.homeOwn, "en", own)}
        </span>
      </div>
    {:else}
      <div class="rr-t">
        <span class="l-bg">
          {@html t(COPY.homeYearsNoArea, "bg", { p: fmt0(homePrice), y: fmt(homeYearsVal) })}
          {@html t(COPY.homeOwn, "bg", own)}
        </span>
        <span class="l-en">
          {@html t(COPY.homeYearsNoArea, "en", { p: fmt0(homePrice), y: fmt(homeYearsVal) })}
          {@html t(COPY.homeOwn, "en", own)}
        </span>
      </div>
    {/if}
    {#if rateMissing}
      <div class="rr-note">
        <JumpTo to="inRate">
          <span class="l-bg">{COPY.crdRateNone.bg}</span>
          <span class="l-en">{COPY.crdRateNone.en}</span>
        </JumpTo>
      </div>
    {:else if termMissing}
      <div class="rr-note">
        <JumpTo to="inTerm">
          <span class="l-bg">{COPY.homeNoTerm.bg}</span>
          <span class="l-en">{COPY.homeNoTerm.en}</span>
        </JumpTo>
      </div>
    {:else}
      <!-- The other question in the same place: this home, and then which one. -->
      {@render reach()}
      <!-- Beside the verdict it qualifies: the line is drawn against the loan
           alone, and a bank's own figure is the bigger one. -->
      <div class="rr-note">
        <span class="l-bg">{COPY.homeMortExcludes.bg}</span>
        <span class="l-en">{COPY.homeMortExcludes.en}</span>
      </div>
    {/if}
  {/if}
</div>

<style>
  .verdict {
    margin: 2px 0 0;
    font-size: var(--fs-body);
    color: var(--ink-2);
  }
  .verdict :global(b) {
    font-weight: 600;
    color: var(--erode-ink);
  }
  .verdict.within :global(b) {
    color: var(--real-ink);
  }
</style>
