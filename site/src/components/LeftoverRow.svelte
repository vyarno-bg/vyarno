<script>
  /** The money the basket was never told about — see the note in the markup. */
  import { lang } from "../lib/stores.js";
  import { euro, number, integer } from "../lib/format.js";
  import { COPY, t } from "../lib/content.js";
  import { divisionRateState } from "../lib/view/basket.js";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator }} */
  const { calc } = $props();

  const fmt = (x, d = 1) => number(x, d, $lang);
  const fmt0 = (x) => integer(x, $lang);
  const money = (x, d = 0) => euro(x, $lang, d);

  // The denominator of `leftoverPct` is `spendable` = take-home − housing,
  // and `housingCost` is the carve-out that produced it. When it's non-zero,
  // the row names the amount so the percentage is legible: «X% от … след
  // €Y за жилище». When it's zero, "what's left of your take-home" is the
  // honest phrasing. There are two variants of each sentence (one with
  // housing named, one without) and verify_copy.mjs pins both rules. The
  // ternary sits INSIDE `t(...)` so the template-safety scanner sees two
  // rooted `COPY.<key>.<lang>` leaves; dynamic-key access (`COPY[leadKey]`)
  // fails that static check.
  const hasHousing = $derived(calc.housingCost > 0);

  // What a year of prices does to cash, and the rate can fall as well as rise:
  // `divisionRateState` decides which sentence is said, inside the dead band
  // the printed precision draws, and an unknown rate says none.
  const CASH_K = { up: COPY.leftCash, down: COPY.leftCashDown, flat: COPY.leftCashFlat };
  const cashState = $derived(divisionRateState(calc.leftoverCash.ratePct));
</script>

<!-- NOT PLACED: money the basket was never told about. A basket that rescales
     up to the whole budget asserts, silently, that every euro of take-home
     belongs to one of thirteen groups, and this card is what withdraws that.

     It says a size and what prices do to it held as cash, and stops: "save it"
     is advice (docs/principles.md P6). -->
{#if calc.budget.hasLeftover}
  <div class="r-row">
    <div class="rr-top">
      <span class="rr-k">
        <span class="l-bg">{COPY.leftK.bg}</span><span class="l-en">{COPY.leftK.en}</span>
      </span>
      <span class="rr-v">
        {money(calc.budget.leftover)}<small>
          /<span class="l-bg">мес</span><span class="l-en">mo</span>
        </small>
      </span>
    </div>
    <div class="rr-t">
      <span class="l-bg">
        {@html t(hasHousing ? COPY.leftLeadWithHousing : COPY.leftLeadNoHousing, "bg", {
          m: fmt0(calc.budget.leftover),
          p: fmt0(calc.budget.leftoverPct),
          h: fmt0(calc.housingCost),
        })}
      </span>
      <span class="l-en">
        {@html t(hasHousing ? COPY.leftLeadWithHousing : COPY.leftLeadNoHousing, "en", {
          m: fmt0(calc.budget.leftover),
          p: fmt0(calc.budget.leftoverPct),
          h: fmt0(calc.housingCost),
        })}
      </span>
    </div>
    <!-- A projection run forward off the amount above, folded with its
         assumption: P5 binds the two, and behind one summary neither is met
         without the other. -->
    <details class="rr-more">
      <summary class="disclose">
        <span class="dc-caret" aria-hidden="true">›</span>
        <span class="l-bg">{COPY.discloseLeftYear.bg}</span>
        <span class="l-en">{COPY.discloseLeftYear.en}</span>
      </summary>
      <div class="rr-more-body">
        <div class="rr-t">
          <span class="l-bg">
            {@html t(COPY.leftYear, "bg", { y: fmt0(calc.budget.leftoverPerYear) })}
            {#if cashState !== "unsaid"}{@html t(CASH_K[cashState], "bg", {
                i: fmt(Math.abs(calc.leftoverCash.ratePct)),
                e: fmt0(Math.abs(calc.leftoverCash.eaten)),
              })}{/if}
          </span>
          <span class="l-en">
            {@html t(COPY.leftYear, "en", { y: fmt0(calc.budget.leftoverPerYear) })}
            {#if cashState !== "unsaid"}{@html t(CASH_K[cashState], "en", {
                i: fmt(Math.abs(calc.leftoverCash.ratePct)),
                e: fmt0(Math.abs(calc.leftoverCash.eaten)),
              })}{/if}
          </span>
        </div>
        {#if cashState !== "unsaid"}
          <div class="rr-note">
            <span class="l-bg">{COPY.leftAssume.bg}</span>
            <span class="l-en">{COPY.leftAssume.en}</span>
          </div>
        {/if}
      </div>
    </details>
  </div>
{:else if calc.budget.over > 0}
  <div class="r-row">
    <div class="rr-top">
      <span class="rr-k">
        <span class="l-bg">{COPY.leftK.bg}</span><span class="l-en">{COPY.leftK.en}</span>
      </span>
      <span class="rr-v" style="color: var(--erode)">
        +{money(calc.budget.over)}<small>
          /<span class="l-bg">мес</span><span class="l-en">mo</span>
        </small>
      </span>
    </div>
    <div class="rr-t">
      <span class="l-bg">
        {@html t(hasHousing ? COPY.leftOverWithHousing : COPY.leftOverNoHousing, "bg", {
          m: fmt0(calc.budget.over),
          h: fmt0(calc.housingCost),
        })}
      </span>
      <span class="l-en">
        {@html t(hasHousing ? COPY.leftOverWithHousing : COPY.leftOverNoHousing, "en", {
          m: fmt0(calc.budget.over),
          h: fmt0(calc.housingCost),
        })}
      </span>
    </div>
  </div>
{/if}
