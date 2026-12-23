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
  import { tick } from "svelte";
  import { lang } from "../lib/stores.js";
  import { integer, amountText, parseAmount, unreadable } from "../lib/format.js";
  import { COPY, t } from "../lib/content.js";
  import { typing } from "../lib/typing.js";
  import FieldNote from "./FieldNote.svelte";
  import PrivacyLine from "./PrivacyLine.svelte";
  import PayrollNote from "$lib/PayrollNote.svelte";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator }} */
  const { calc } = $props();

  const fmt0 = (x) => integer(x, $lang);

  let addButton = $state();

  // The button pressed is gone with its row, and the focus with it; the one
  // that adds is always there after a removal and raises no keyboard.
  async function remove(i) {
    calc.removeEarner(i);
    await tick();
    addButton?.focus();
  }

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

  // Which sentence a pay box owes, if any. Zero has its own because it parses:
  // every row then asks for a salary while one is sitting in the field.
  const payNote = (earner) =>
    unreadable(earner.amountText, parseAmount)
      ? COPY.fieldNotNumber
      : earner.amount === 0
        ? COPY.fieldPayZero
        : null;
  const firstNote = $derived(payNote(calc.earners[0]));

  // The question follows the switch. A box holding a gross under «на ръка» is
  // a right number with a wrong name on it.
  const payLabel = $derived(calc.payBasis === "gross" ? COPY.grossPay : COPY.netPay);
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
       in the box changes and nothing worked out from it does. -->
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

  <div class="field">
    <!-- `inSalary` is what every «Напиши заплатата си» on the page focuses by
         id across the component boundary (`JumpTo.svelte`). -->
    {#if calc.hasHousehold}
      <label for="inSalary">
        <span class="l-bg">{t(COPY.earnerLabel, "bg", { n: 1 })}</span>
        <span class="l-en">{t(COPY.earnerLabel, "en", { n: 1 })}</span>
      </label>
    {/if}
    <span class="unit first" data-u="€">
      <input
        id="inSalary"
        type="text"
        inputmode="decimal"
        autocomplete="off"
        value={calc.earners[0].amountText}
        oninput={(e) => calc.onEarnerInput(0, e)}
        aria-label={calc.hasHousehold ? t(COPY.earnerLabel, $lang, { n: 1 }) : t(payLabel, $lang)}
        aria-invalid={firstNote ? "true" : undefined}
        aria-describedby={firstNote ? "inSalary-note" : undefined}
      />
    </span>
    <FieldNote id="inSalary-note" copy={firstNote} />

    <!-- The further incomes. Keyed by index rather than by value: two people
         earning the same amount are two rows. -->
    {#each calc.earners.slice(1) as _, k (k)}
      {@const i = k + 1}
      {@const note = payNote(calc.earners[i])}
      <div class="earner">
        <label for="inEarner{i}">
          <span class="l-bg">{t(COPY.earnerLabel, "bg", { n: i + 1 })}</span>
          <span class="l-en">{t(COPY.earnerLabel, "en", { n: i + 1 })}</span>
        </label>
        <div class="earner-in">
          <span class="unit" data-u="€">
            <input
              id="inEarner{i}"
              type="text"
              inputmode="decimal"
              autocomplete="off"
              value={calc.earners[i].amountText}
              oninput={(e) => calc.onEarnerInput(i, e)}
              aria-label={t(COPY.earnerLabel, $lang, { n: i + 1 })}
              aria-invalid={note ? "true" : undefined}
              aria-describedby={note ? `inEarner${i}-note` : undefined}
            />
          </span>
          <button
            type="button"
            class="earner-rm"
            onclick={() => remove(i)}
            aria-label={t(COPY.earnerRemove, $lang, { n: i + 1 })}
            title={t(COPY.earnerRemove, $lang, { n: i + 1 })}
          >
            ×
          </button>
        </div>
        <FieldNote id="inEarner{i}-note" copy={note} />
      </div>
    {/each}

    <!-- Both readings side by side: the switch changes which one is typed, and
         showing only the other half leaves the reader working out which basis
         the page is in. A pension has no gross to show. -->
    {#if calc.earnersDirty && calc.payslip && !calc.onPension}
      <p class="pair mono">
        <span class="l-bg">
          {t(calc.hasHousehold ? COPY.payBothHousehold : COPY.payBothNet, "bg", {
            n: fmt0(calc.payslip.net),
            g: fmt0(calc.payslip.gross),
          })}
        </span>
        <span class="l-en">
          {t(calc.hasHousehold ? COPY.payBothHousehold : COPY.payBothNet, "en", {
            n: fmt0(calc.payslip.net),
            g: fmt0(calc.payslip.gross),
          })}
        </span>
      </p>
      <PayrollNote note={calc.payrollNote} announce />
    {/if}

    <!-- Gone at the limit, rather than the next income being accepted and
         dropped (Calculator#MAX_EARNERS). -->
    {#if calc.canAddEarner}
      <button type="button" class="earner-add tap" bind:this={addButton} onclick={calc.addEarner}>
        <span class="l-bg">{COPY.earnerAdd.bg}</span>
        <span class="l-en">{COPY.earnerAdd.en}</span>
      </button>
    {/if}
  </div>
  <PrivacyLine />
</div>

<style>
  .earner {
    margin-top: 10px;
  }
  .earner-in {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .earner-in .unit {
    flex: 1;
  }
  /* A quiet × rather than a labelled button: it sits on every row after the
     first, and a column of them would read as what the card is for. The
     accessible name is the full sentence. */
  .earner-rm {
    flex: none;
    width: 30px;
    height: 30px;
    padding: 0;
    font-family: var(--sans);
    font-size: 1.1rem;
    line-height: 1;
    color: var(--muted);
    background: none;
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
    cursor: pointer;
  }
  @media (pointer: coarse) {
    .earner-rm {
      width: 44px;
      height: 44px;
    }
  }
  .earner-rm:hover {
    color: var(--erode);
    border-color: var(--erode);
  }
  .earner-add {
    font-family: var(--sans);
    color: var(--real-ink);
    background: none;
    cursor: pointer;
  }
  .earner-add:hover {
    color: var(--ink);
    border-bottom-color: var(--ink);
  }
  .pair {
    margin: 8px 0 0;
    font-size: var(--fs-body);
    font-weight: 600;
    text-align: right;
    color: var(--ink);
  }
</style>
