<!--
  The boxes a household's pay is typed in, one an income: in the pay card, and
  in the card that prices a home while nobody has typed one. The same figures in
  both, so what is typed in either is typed (`PayField.svelte` says why each
  income is entered on its own).
-->
<script>
  import { tick } from "svelte";
  import { lang } from "../lib/stores.js";
  import { COPY, t } from "../lib/content.js";
  import FieldNote, { amountNote } from "./FieldNote.svelte";

  /**
   * `at` keeps the ids of the two places apart: `inSalary` is what every
   * «Напиши заплатата си» on the page focuses (`JumpTo.svelte`).
   *
   * @type {{
   *   calc: import("../lib/calculator.svelte.js").Calculator,
   *   at?: "in" | "home",
   *   label: {bg: string, en: string},
   *   children?: import("svelte").Snippet,
   * }}
   */
  const { calc, at = "in", label, children } = $props();

  let addButton = $state();

  // The button pressed is gone with its row, and the focus with it; the one
  // that adds is always there after a removal and raises no keyboard.
  async function remove(i) {
    calc.removeEarner(i);
    await tick();
    addButton?.focus();
  }

  // Which sentence a pay box owes, if any. Zero has its own because it parses:
  // every row then asks for a salary while one is sitting in the field.
  const payNote = (earner) =>
    earner.amount === 0 ? COPY.fieldPayZero : amountNote(earner.amountText);
  const firstNote = $derived(payNote(calc.earners[0]));
</script>

{#if calc.hasHousehold}
  <label for="{at}Salary">
    <span class="l-bg">{t(COPY.earnerLabel, "bg", { n: 1 })}</span>
    <span class="l-en">{t(COPY.earnerLabel, "en", { n: 1 })}</span>
  </label>
{/if}
<span class="unit first" data-u="€">
  <input
    id="{at}Salary"
    type="text"
    inputmode="decimal"
    autocomplete="off"
    value={calc.earners[0].amountText}
    oninput={(e) => calc.onEarnerInput(0, e)}
    aria-label={calc.hasHousehold ? t(COPY.earnerLabel, $lang, { n: 1 }) : t(label, $lang)}
    aria-invalid={firstNote ? "true" : undefined}
    aria-describedby={firstNote ? `${at}Salary-note` : undefined}
  />
</span>
<FieldNote id="{at}Salary-note" copy={firstNote} />

<!-- The further incomes. Keyed by index rather than by value: two people
     earning the same amount are two rows. -->
{#each calc.earners.slice(1) as _, k (k)}
  {@const i = k + 1}
  {@const note = payNote(calc.earners[i])}
  <div class="earner">
    <label for="{at}Earner{i}">
      <span class="l-bg">{t(COPY.earnerLabel, "bg", { n: i + 1 })}</span>
      <span class="l-en">{t(COPY.earnerLabel, "en", { n: i + 1 })}</span>
    </label>
    <div class="earner-in">
      <span class="unit" data-u="€">
        <input
          id="{at}Earner{i}"
          type="text"
          inputmode="decimal"
          autocomplete="off"
          value={calc.earners[i].amountText}
          oninput={(e) => calc.onEarnerInput(i, e)}
          aria-label={t(COPY.earnerLabel, $lang, { n: i + 1 })}
          aria-invalid={note ? "true" : undefined}
          aria-describedby={note ? `${at}Earner${i}-note` : undefined}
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
    <FieldNote id="{at}Earner{i}-note" copy={note} />
  </div>
{/each}

{@render children?.()}

<!-- Gone at the limit, rather than the next income being accepted and
     dropped (Calculator#MAX_EARNERS). -->
{#if calc.canAddEarner}
  <button type="button" class="earner-add act tap" bind:this={addButton} onclick={calc.addEarner}>
    <span class="l-bg">{COPY.earnerAdd.bg}</span>
    <span class="l-en">{COPY.earnerAdd.en}</span>
  </button>
{/if}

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
</style>
