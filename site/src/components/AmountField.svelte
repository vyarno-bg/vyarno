<!--
  One optional sum of money: its label, its box, and the sentence it owes when
  the page cannot read it. The box's characters live on the calculator beside
  the number they parse to (`calculator.svelte.js`, the `*Text` fields).
-->
<script>
  import { lang } from "../lib/stores.js";
  import { amountText, decimalText, integer, parseAmount } from "../lib/format.js";
  import { COPY, t } from "../lib/content.js";
  import { MAX_HOME_M2 } from "../lib/view/home.js";
  import FieldNote, { amountNote } from "./FieldNote.svelte";

  /**
   * @type {{
   *   calc: import("../lib/calculator.svelte.js").Calculator,
   *   field: "rent" | "cash" | "m2" | "manualPrice",
   *   id: string,
   *   label: {bg: string, en: string},
   *   unit?: string,
   * }}
   */
  const { calc, field, id, label, unit = "€" } = $props();

  // Re-seeded only where the box no longer parses to its own amount: true after
  // a restore off this device, never on a keystroke, since typing is what put
  // the amount there. That leaves «1200,» alone until the reader finishes it,
  // and an empty box empty: a «0» nobody typed is an answer nobody gave.
  $effect(() => {
    if ((parseAmount(calc[`${field}Text`]) ?? 0) !== (calc[field] ?? 0)) {
      // Square metres are not money, and «65,50 кв. м» claims a precision.
      const text = field === "m2" ? decimalText : amountText;
      calc[`${field}Text`] = text(calc[field], $lang);
    }
  });

  const note = $derived.by(() => {
    const wrong = amountNote(calc[`${field}Text`]);
    if (field !== "m2") return wrong;
    if (wrong === COPY.fieldTooBig || calc.m2 > MAX_HOME_M2) return COPY.fieldAreaTooBig;
    return wrong && COPY.fieldNotArea;
  });
</script>

<div class="field">
  <label for={id}>
    <span class="l-bg">{label.bg}</span>
    <span class="l-en">{label.en}</span>
  </label>
  <span class="unit" class:long={unit.length > 2} data-u={unit}>
    <input
      {id}
      type="text"
      inputmode="decimal"
      autocomplete="off"
      value={calc[`${field}Text`]}
      oninput={(e) => calc.onAmountInput(field, e)}
      aria-label={t(label, $lang)}
      aria-invalid={note ? "true" : undefined}
      aria-describedby={note ? `${id}-note` : undefined}
    />
  </span>
  <FieldNote id="{id}-note" copy={note} args={{ n: integer(MAX_HOME_M2, $lang) }} />
</div>
