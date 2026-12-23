<script>
  /**
   * What prices since the end of 2020 took off money that sat still. A round
   * thousand stands in until the reader types their own: it is the one amount
   * nobody mistakes for a claim about them.
   */
  import { lang } from "../lib/stores.js";
  import { bgWith, euro, integer, yearText } from "../lib/format.js";
  import { COPY, t } from "../lib/content.js";
  import { SAVINGS_BASE_YEAR, SAVINGS_EXAMPLE_EUR } from "../lib/view/results.js";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator }} */
  const { calc } = $props();

  const fmt0 = (x) => integer(x, $lang);
  const money = (x, d = 0) => euro(x, $lang, d);
  const typed = $derived(calc.cash > 0);
  const kept = $derived(typed ? calc.cash : SAVINGS_EXAMPLE_EUR);
  const eroded = $derived(typed ? calc.cashEroded : calc.cashExample);
</script>

<div class="r-row">
  {#if typed}
    <div class="rr-top">
      <span class="rr-k">
        <span class="l-bg">{COPY.cashK.bg}</span><span class="l-en">{COPY.cashK.en}</span>
      </span>
      <span class="rr-v mono" style="color: var(--erode)">{money(-eroded.eaten)}</span>
    </div>
  {/if}
  <div class="rr-t" aria-live="polite">
    <span class="l-bg">
      {@html t(COPY.cashTxt, "bg", {
        y: yearText(SAVINGS_BASE_YEAR),
        sc: bgWith(kept) === "с" ? "С" : "Със",
        st: bgWith(eroded.valueToday),
        c: fmt0(kept),
        t: fmt0(eroded.valueToday),
      })}
    </span>
    <span class="l-en">
      {@html t(COPY.cashTxt, "en", {
        y: yearText(SAVINGS_BASE_YEAR),
        c: fmt0(kept),
        t: fmt0(eroded.valueToday),
      })}
    </span>
  </div>
</div>
