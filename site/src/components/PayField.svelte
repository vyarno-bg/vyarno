<script>
  /**
   * The one question the page asks: what the reader takes home.
   *
   * A card of its own because of WHERE it has to be: on one column the order is
   * ask, answer, refine, and this is what stands before the answer
   * (`card.css`).
   *
   * **The box stays empty until it is answered** (P7). What the page shows in
   * the meantime is worked out on НСИ's average wage and says so beside the
   * figure (`view/payroll.js#payOrExample`), so nothing in this card is a
   * statement about somebody who has typed nothing.
   *
   * It holds a LIST of incomes and starts with one. Each is entered on its own
   * because the insurance ceiling is per contract: `mirror.js#bgHouseholdPayroll`
   * says what summing first costs.
   */
  import { lang, rememberInputs } from "../lib/stores.js";
  import { integer, amountText, parseAmount } from "../lib/format.js";
  import { COPY, t } from "../lib/content.js";
  import { typing } from "../lib/typing.js";
  import EarnerBoxes from "./EarnerBoxes.svelte";
  import PrivacyLine from "./PrivacyLine.svelte";
  import RememberInputs from "./RememberInputs.svelte";
  import WayBack from "./WayBack.svelte";
  import PayrollNote from "$lib/PayrollNote.svelte";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator }} */
  const { calc } = $props();

  const fmt0 = (x) => integer(x, $lang);

  /**
   * Put the reader's own notation back in the box whenever the AMOUNT moved
   * without them typing: a restore off this device, and the net/gross flip.
   *
   * Gated on the box no longer parsing to its own amount, which keeps it off
   * the keystroke path: while somebody is typing, the amount IS the parse of
   * what is in the box, so «1200,» is left alone under the cursor.
   */
  $effect(() => {
    for (const earner of calc.earners) {
      if (parseAmount(earner.amountText) !== earner.amount) {
        earner.amountText = amountText(earner.amount, $lang);
      }
    }
  });

  // The question follows the switch. A box holding a gross under «на ръка» is
  // a right number with a wrong name on it.
  const payLabel = $derived(calc.payBasis === "gross" ? COPY.grossPay : COPY.netPay);
  const both = $derived(calc.hasHousehold ? COPY.payBothHousehold : COPY.payBothNet);
  const bothArgs = $derived({ n: fmt0(calc.payslip?.net), g: fmt0(calc.payslip?.gross) });
</script>

{#snippet question()}
  <span class="l-bg">{payLabel.bg}</span>
  <span class="l-en">{payLabel.en}</span>
{/snippet}

<div class="m-card m-pay" use:typing>
  <!-- The heading is the question and the question is the box's label, so the
       card asks once. With a second income each box is named for its own. -->
  <h2>
    {#if calc.hasHousehold}
      {@render question()}
    {:else}
      <label for="inSalary">{@render question()}</label>
    {/if}
  </h2>

  <!-- Which figure the box carries. The amounts convert in place, so the number
       in the box changes and nothing worked out from it does.
       Without the law there is no converting, and no switch. -->
  {#if calc.payroll}
    <div class="seg basis" role="group" aria-label={t(COPY.basisGroup, $lang)}>
      <button
        class="segbtn"
        aria-pressed={calc.payBasis === "net"}
        onclick={() => calc.setPayBasis("net")}
      >
        <span class="l-bg">{COPY.basisNet.bg}</span><span class="l-en">{COPY.basisNet.en}</span>
      </button>
      <button
        class="segbtn"
        aria-pressed={calc.payBasis === "gross"}
        onclick={() => calc.setPayBasis("gross")}
      >
        <span class="l-bg">{COPY.basisGross.bg}</span><span class="l-en">{COPY.basisGross.en}</span>
      </button>
    </div>
  {/if}

  <div class="field">
    <EarnerBoxes {calc} label={payLabel}>
      <!-- What a gross leaves in hand. A pay typed as take-home is not told
           what it is on paper: nothing the page answers with uses it, and the
           boxes take a pension too, which has no gross. -->
      {#if calc.earnersDirty && calc.payslip && !calc.onPension}
        {#if calc.payBasis === "gross"}
          <p class="pair">
            <span class="l-bg">{t(both, "bg", bothArgs)}</span>
            <span class="l-en">{t(both, "en", bothArgs)}</span>
          </p>
          <PayrollNote note={calc.payrollNote} announce />
        {:else if calc.hasHousehold}
          <p class="pair">
            <span class="l-bg">{t(COPY.payTotal, "bg", bothArgs)}</span>
            <span class="l-en">{t(COPY.payTotal, "en", bothArgs)}</span>
          </p>
        {/if}
      {/if}
    </EarnerBoxes>
    <WayBack from="inSalary" />
  </div>
  <!-- One line until there is something to keep, and then the switch that
       keeps it: where the pay is, because that is what the other pages ask for. -->
  {#if calc.earnersDirty || calc.basketIsOwn || $rememberInputs}
    <RememberInputs />
  {:else}
    <PrivacyLine />
  {/if}
</div>

<style>
  .pair {
    margin: 8px 0 0;
    font-size: var(--fs-body);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    text-align: right;
    color: var(--ink);
  }
</style>
