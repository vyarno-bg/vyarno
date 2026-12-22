<!--
  One raise per income, in per cent over the window the answer card is set to.

  A household's rise is not a number people share: +10% for one and nothing for
  the other is not "+5% between us", and the combined figure is weighted by what
  each was paid BEFORE (`mirror.js#householdNetRaisePct`). The boxes open empty:
  nobody publishes what one person was given (P7).
-->
<script>
  import { lang } from "../lib/stores.js";
  import { parsePercent, unreadable } from "../lib/format.js";
  import { COPY, t } from "../lib/content.js";
  import FieldNote from "./FieldNote.svelte";
  import { raiseFieldId } from "./JumpTo.svelte";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator }} */
  const { calc } = $props();

  // −100% and below parses and is still treated as unsaid, so it owes a
  // sentence of its own.
  const raiseNote = (earner) =>
    unreadable(earner.raiseText, parsePercent)
      ? COPY.fieldNotPercent
      : earner.raise <= -100
        ? COPY.fieldRaiseFloor
        : null;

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
</script>

{#each calc.earners as earner, i (i)}
  {@const id = raiseFieldId(i)}
  {@const note = raiseNote(earner)}
  <div class="field">
    <label for={id}>
      <span class="l-bg">{raiseLabel("bg", i)}</span>
      <span class="l-en">{raiseLabel("en", i)}</span>
    </label>
    <span class="unit" data-u="%">
      <input
        {id}
        type="text"
        inputmode="decimal"
        autocomplete="off"
        value={earner.raiseText}
        oninput={(e) => calc.onRaiseInput(i, e)}
        aria-label={raiseLabel($lang, i)}
        aria-invalid={note ? "true" : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
      />
    </span>
    <FieldNote id="{id}-note" copy={note} />
  </div>
{/each}
