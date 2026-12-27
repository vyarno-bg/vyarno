<!--
  One raise per income, over the window the answer card is set to, in euros a
  month or in per cent.

  A household's rise is not a number people share: +10% for one and nothing for
  the other is not "+5% between us", and the combined figure is weighted by what
  each was paid BEFORE (`mirror.js#householdNetRaisePct`). The boxes open empty:
  nobody publishes what one person was given (P7).
-->
<script>
  import { lang } from "../lib/stores.js";
  import { amountText, parseDecimal, parsePercent, unreadable } from "../lib/format.js";
  import { COPY, t } from "../lib/content.js";
  import FieldNote from "./FieldNote.svelte";
  import { raiseFieldId } from "./JumpTo.svelte";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator }} */
  const { calc } = $props();

  const inEuro = $derived(calc.raiseUnit === "eur");
  const parse = $derived(inEuro ? parseDecimal : parsePercent);

  // The pay's switch converts a raise in euros with it (`setPayBasis`), and the
  // figure goes back in the reader's own notation, as in `PayField.svelte`.
  $effect(() => {
    for (const earner of calc.earners) {
      if (Number.isFinite(earner.raise) && parse(earner.raiseText) !== earner.raise) {
        earner.raiseText = amountText(earner.raise, $lang);
      }
    }
  });

  // −100% and below parses and is still treated as unsaid, as a raise is that
  // comes to the whole pay, so each owes a sentence of its own.
  function raiseNote(earner) {
    if (unreadable(earner.raiseText, parse)) {
      return inEuro ? COPY.fieldNotRaise : COPY.fieldNotPercent;
    }
    if (inEuro)
      return earner.amount > 0 && earner.raise >= earner.amount ? COPY.fieldRaiseAll : null;
    return earner.raise <= -100 ? COPY.fieldRaiseFloor : null;
  }

  const UNITS = [
    ["eur", "€", COPY.raiseInEur],
    ["pct", "%", COPY.raiseInPct],
  ];

  // The label names the window and, with more than one income, whose it is.
  function raiseLabel(l, i) {
    const many = calc.earners.length > 1;
    if (calc.anchor === "y1") {
      return many ? t(COPY.raiseLabelEarner, l, { n: i + 1 }) : t(COPY.raiseLabel, l);
    }
    if (calc.anchorKind === "euro") {
      return many ? t(COPY.raiseSinceEuroEarner, l, { n: i + 1 }) : t(COPY.raiseSinceEuro, l);
    }
    return many
      ? t(COPY.raiseSinceEarner, l, { y: calc.anchor, n: i + 1 })
      : t(COPY.raiseSince, l, { y: calc.anchor });
  }
  const basis = $derived(calc.payBasis === "gross" ? COPY.basisGross : COPY.basisNet);
</script>

{#each calc.earners as earner, i (i)}
  {@const id = raiseFieldId(i)}
  {@const note = raiseNote(earner)}
  <div class="field">
    <label for={id}>
      <span class="l-bg">{raiseLabel("bg", i)}</span>
      <span class="l-en">{raiseLabel("en", i)}</span>
      <!-- 40 € on a contract are 31 € in hand, so the box says which it takes. -->
      {#if inEuro}<span class="hint">{t(basis, $lang)}</span>{/if}
    </label>
    <div class="in">
      <span class="unit" data-u={inEuro ? "€" : "%"}>
        <input
          {id}
          type="text"
          inputmode="decimal"
          autocomplete="off"
          value={earner.raiseText}
          oninput={(e) => calc.onRaiseInput(i, e)}
          aria-label="{raiseLabel($lang, i)}{inEuro ? ` ${t(basis, $lang)}` : ''}"
          aria-invalid={note ? "true" : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
        />
      </span>
      {#if i === 0}
        <div class="seg" role="group" aria-label={t(COPY.raiseUnitGroup, $lang)}>
          {#each UNITS as [unit, sign, name] (unit)}
            <button
              type="button"
              class="segbtn"
              aria-pressed={calc.raiseUnit === unit}
              aria-label={t(name, $lang)}
              onclick={() => calc.setRaiseUnit(unit)}
            >
              {sign}
            </button>
          {/each}
        </div>
      {/if}
    </div>
    <FieldNote id="{id}-note" copy={note} />
  </div>
{/each}

<style>
  .in {
    display: flex;
    gap: 8px;
  }
  .in .unit {
    flex: 1;
  }
  .seg {
    flex: none;
  }
</style>
