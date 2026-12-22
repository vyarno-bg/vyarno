<!--
  The kept pay in a box that asks what comes in on hand, on `/credit/` and
  `/sdelka/`. It fills the box, says whose the figure is, and writes nothing:
  a couple tries their joint income here, and kept as one pay it would be the
  salary every other page opens on. Two kept pays are added up, as the
  calculator's own home row does.
-->
<script>
  import { onMount } from "svelte";
  import { keptPay, lang, whenInputsChange } from "$lib/stores.js";
  import { COPY, t } from "$lib/content.js";
  import { loadAll } from "$lib/data.js";
  import { amountText } from "$lib/format.js";
  import { keptIncome } from "$lib/view/payroll.js";
  import { sofiaDay } from "$lib/view/freshness.js";

  /** @type {{ text: string, fill: (text: string) => void }} */
  const { text, fill } = $props();

  // How many pays the record holds, and what this page was filled with.
  let pays = $state(0);
  let filled = $state("");

  /** Only a kept gross needs the payroll table, so only then is it fetched. */
  async function recall(kept) {
    pays = kept?.amounts.filter((n) => n > 0).length ?? 0;
    const before = text;
    if (!kept) filled = "";
    // What the reader typed here is theirs to change.
    if (!kept || (before.trim() && before !== filled)) return;
    const { payroll = null } = kept.basis === "gross" ? await loadAll("pay") : {};
    const income = keptIncome(kept, payroll, sofiaDay(Date.now()));
    if (income && text === before) fill((filled = amountText(income, $lang)));
  }
  onMount(() => {
    recall(keptPay());
    return whenInputsChange((saved) => recall(keptPay(saved)));
  });
</script>

{#if filled && text === filled}
  <p class="hint">{t(pays > 1 ? COPY.keptSum : COPY.keptOne, $lang)}</p>
{/if}

<style>
  .hint {
    margin: 8px 0 0;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  /* More boxes can follow it in the card. */
  .hint:not(:last-child) {
    margin-bottom: 18px;
  }
</style>
