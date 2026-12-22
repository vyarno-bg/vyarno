<!--
  The kept pay under a box that asks what comes in on hand, on `/credit/` and
  `/sdelka/`. It fills the box when the page opens and draws the tick under it.
  Two incomes in the record are added up, as the calculator's own home row does,
  and then nothing typed here is kept: a sum cannot be told apart again.
-->
<script>
  import { onMount } from "svelte";
  import { keepPay, keptPay, lang, rememberInputs, whenInputsChange } from "$lib/stores.js";
  import { COPY, t } from "$lib/content.js";
  import { loadAll } from "$lib/data.js";
  import { amountText, parseAmount } from "$lib/format.js";
  import { convertPay, keptIncome } from "$lib/view/payroll.js";
  import { sofiaDay } from "$lib/view/freshness.js";
  import RememberInputs from "./RememberInputs.svelte";

  /** @type {{ text: string, fill: (text: string) => void }} */
  const { text, fill } = $props();

  // How many pays the record holds, and the sum this page was filled with.
  let pays = $state(0);
  let filled = $state("");

  /** Only a kept gross needs the payroll table, so only then is it fetched. */
  async function recall(kept, over = true) {
    pays = kept?.amounts.filter((n) => n > 0).length ?? 0;
    const before = text;
    if (!kept || (before.trim() && !over)) return;
    const { payroll = null } = kept.basis === "gross" ? await loadAll("pay") : {};
    const income = keptIncome(kept, payroll, sofiaDay(Date.now()));
    if (income && text === before) fill((filled = amountText(income, $lang)));
  }
  onMount(() => {
    recall(keptPay(), false);
    return whenInputsChange((saved) => recall(keptPay(saved)));
  });

  /** The page calls this with what was typed, and never with what `fill` put there. */
  export function keep(typed = text) {
    if (pays > 1) return;
    keepPay({ basis: "net", amount: parseAmount(typed) }, (pay) => convertPay(pay, null));
  }
</script>

{#if pays > 1 ? text === filled : text || $rememberInputs}
  <div class="kept">
    {#if pays > 1}
      <p class="hint">{t(COPY.keptSum, $lang)}</p>
    {:else}
      <RememberInputs onkeep={() => keep()} />
    {/if}
  </div>
{/if}

<style>
  /* More boxes can follow it in the card. */
  .kept:not(:last-child) {
    margin-bottom: 18px;
  }
  .hint {
    margin: 8px 0 0;
    font-size: var(--fs-small);
    color: var(--muted);
  }
</style>
