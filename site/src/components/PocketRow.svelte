<script>
  /**
   * Did the raise beat the prices? Seven states, seven sentences, chosen once
   * in `pocketVerdict`.
   */
  import { lang } from "../lib/stores.js";
  import { integer, number, percentSigned } from "../lib/format.js";
  import { COPY, t } from "../lib/content.js";
  import { divisionRateState } from "../lib/view/basket.js";
  import { pocketVerdictState } from "../lib/view/results.js";
  import PayrollNote from "$lib/PayrollNote.svelte";
  import JumpTo, { raiseFieldId } from "./JumpTo.svelte";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator, aloud?: boolean }} */
  const { calc, aloud = false } = $props();

  const fmt = (x, d = 1) => number(x, d, $lang);
  const fmt0 = (x) => integer(x, $lang);
  const signedPct = (x, d = 1) => percentSigned(x, d, $lang);

  // `calc.raise` is what reaches the pocket, so in gross mode above the
  // insurable ceiling a typed +5% prints as +5,5%. The contract's own figure
  // goes beside it wherever the two print differently, or the reader is left
  // with a number they did not type. One income only: several are listed below.
  const contractRaise = $derived(
    calc.payBasis === "gross" &&
      !calc.hasHousehold &&
      Number.isFinite(calc.raisePcts[0]) &&
      percentSigned(calc.raisePcts[0], 1, "en") !== percentSigned(calc.raise, 1, "en")
      ? calc.raisePcts[0]
      : null
  );
  const contractNote = (l) =>
    contractRaise === null
      ? ""
      : ` (${t(COPY.pocketContract, l)} ${percentSigned(contractRaise, 1, l)})`;

  // Which incomes still owe a raise, as one sentence. One name reads better
  // than a list of one, and the plural form takes the numbers joined — the
  // alternative, a sentence per missing income, turns a prompt into a column.
  function missingSentence(l) {
    const names = calc.missingRaises.map((m) => m.ordinal);
    return names.length === 1
      ? t(COPY.pocketMissingOne, l, { n: names[0] })
      : t(COPY.pocketMissingMany, l, { n: names.join(", ") });
  }

  // Each income's own raise, so the combined figure above can be checked.
  function parts(l) {
    return calc.raisePcts
      .map((pct, i) =>
        t(COPY.pocketRaiseParts, l, {
          n: i + 1,
          r: Number.isFinite(pct) ? signedPct(pct) : "—",
        })
      )
      .join(" · ");
  }

  // The STATE is decided in `view/results.js`, where a unit test reaches it;
  // the words are picked here. The three insides of the ±1 pp dead zone get a
  // sentence each: one verdict calling all three «точно» is false precision
  // beside a signed figure. The table holds the COPY entries and not their
  // names, because `verify_copy.mjs` finds a rendered sentence by `COPY.<key>`.
  const VERDICT = {
    ahead: COPY.pocketOk,
    behind: COPY.pocketBad,
    level: COPY.pocketZero,
    nearUp: COPY.pocketNearUp,
    nearDn: COPY.pocketNearDn,
    none: COPY.pocketNone,
    cut: COPY.pocketCut,
    // No raise entered. The row prompts for one instead of rendering a
    // verdict, so there is no eighth sentence — only the absence of one.
    unsaid: null,
  };
  const pocketVerdict = $derived(VERDICT[pocketVerdictState(calc.raise, calc.pocket)]);

  // A euro amount here is about the reader's own pay, so it waits for one (P7);
  // the per cent stands on the raise alone.
  // Under half a euro it would be «≈ 0 €» beside a direction.
  const money = $derived(calc.earnersDirty && Math.round(calc.pocketEur) !== 0);

  // The ask speaks only when all three hold: there is a pay of theirs, they
  // said what they were given, and the shortfall rounds to at least a euro on
  // the contract: «€0 повече» is noise on every pay packet that keeps up.
  const standStillAsk = $derived(
    calc.earnersDirty && !calc.onPension && calc.raiseDirty && (calc.standStill?.grossGap ?? 0) >= 1
  );
  const standStillArgs = $derived({
    n: fmt0(calc.standStill?.netGap ?? 0),
    g: fmt0(calc.standStill?.grossNeeded ?? 0),
    now: fmt0(calc.standStill?.grossNow ?? 0),
    d: fmt0(calc.standStill?.grossGap ?? 0),
  });
</script>

<!-- Nothing typed is not nothing to say: the raise that would have kept up is
     the reader's own rate, and it is what a raise gets compared with. No label
     and no «—» over it, since there is no figure of theirs yet. -->
<div class="r-row">
  <div aria-live={aloud ? "polite" : "off"}>
    {#if !Number.isFinite(calc.raise)}
      <div class="rr-t">
        {#if divisionRateState(calc.pi) === "up"}
          <span class="l-bg">{@html t(COPY.pocketNeed, "bg", { r: fmt(calc.pi) })}</span>
          <span class="l-en">{@html t(COPY.pocketNeed, "en", { r: fmt(calc.pi) })}</span>
        {:else}
          <span class="l-bg">{COPY.pocketNoNeed.bg}</span>
          <span class="l-en">{COPY.pocketNoNeed.en}</span>
        {/if}
        <!-- With several incomes the row says WHOSE raise is still missing: a
           figure over the earners who happen to have answered is about part of
           a household and reads as all of it. -->
        {#if calc.hasHousehold && calc.missingRaises.length && calc.raiseDirty}
          <JumpTo to={raiseFieldId(calc.missingRaises[0].index)}>
            <span class="l-bg">{missingSentence("bg")}</span>
            <span class="l-en">{missingSentence("en")}</span>
          </JumpTo>
        {:else if !calc.earnersDirty && calc.raiseUnit === "eur" && Number.isFinite(calc.earners[0].raise)}
          <JumpTo to="inSalary">
            <span class="l-bg">{COPY.raiseNoSalary.bg}</span>
            <span class="l-en">{COPY.raiseNoSalary.en}</span>
          </JumpTo>
        {/if}
      </div>
    {:else}
      <div class="rr-top">
        <span class="rr-k">
          <span class="l-bg">{COPY.pocket.bg}</span><span class="l-en">{COPY.pocket.en}</span>
        </span>
        <span
          class="rr-v"
          style="color: {calc.pocket >= 1
            ? 'var(--real-ink)'
            : calc.pocket <= -1
              ? 'var(--erode)'
              : 'var(--ink)'}"
        >
          {signedPct(calc.pocket)}
        </span>
      </div>
      <div class="rr-t">
        <span class="l-bg">
          {pocketVerdict.bg}{#if money}&nbsp;{@html t(
              calc.pocketEur > 0 ? COPY.pocketMoneyUp : COPY.pocketMoneyDn,
              "bg",
              { m: fmt0(Math.abs(calc.pocketEur)) }
            )}{/if}
        </span>
        <span class="l-en">
          {pocketVerdict.en}{#if money}&nbsp;{@html t(
              calc.pocketEur > 0 ? COPY.pocketMoneyUp : COPY.pocketMoneyDn,
              "en",
              { m: fmt0(Math.abs(calc.pocketEur)) }
            )}{/if}
        </span>
      </div>
      <div class="rr-t">
        <span class="l-bg">
          {COPY.pocketTakeHome.bg}{calc.hasHousehold ? ` (${COPY.pocketCombined.bg})` : ""}:
          <span class="b">{signedPct(calc.raise)}</span>{contractNote("bg")} · {COPY.pocketPrices
            .bg}:
          <span class="b">{signedPct(calc.pi)}</span>
        </span>
        <span class="l-en">
          {COPY.pocketTakeHome.en}{calc.hasHousehold ? ` (${COPY.pocketCombined.en})` : ""}:
          <span class="b">{signedPct(calc.raise)}</span>{contractNote("en")} · {COPY.pocketPrices
            .en}:
          <span class="b">{signedPct(calc.pi)}</span>
        </span>
      </div>
    {/if}
  </div>
  <!-- The combined figure is weighted by what each earner was paid BEFORE, so
       it is not the average of the boxes. The parts are what make it
       checkable, so they stay where the figure is. -->
  {#if calc.hasHousehold && Number.isFinite(calc.raise)}
    <div class="rr-note">
      <span class="l-bg">{parts("bg")}</span>
      <span class="l-en">{parts("en")}</span>
    </div>
  {/if}
  {#if standStillAsk}
    <!-- What closing the shortfall costs on the CONTRACT, folded: a reader asks
         it after the verdict and not instead of it. -->
    <details class="rr-more">
      <summary class="disclose">
        <span class="dc-caret" aria-hidden="true">›</span>
        <span class="l-bg">{COPY.standStillK.bg}</span>
        <span class="l-en">{COPY.standStillK.en}</span>
      </summary>
      <div class="rr-more-body">
        <div class="rr-t">
          <!-- The ternary sits INSIDE `t(...)`: `verify_template_safety.mjs`
               needs a rooted `COPY.<key>.<lang>` leaf per rendered sentence,
               and a key held in a variable reads to it as markup from nowhere.
               BasketEditor spells its housing variants the same way. -->
          <span class="l-bg">
            {@html t(
              calc.hasHousehold ? COPY.standStillTxtHousehold : COPY.standStillTxt,
              "bg",
              standStillArgs
            )}
          </span>
          <span class="l-en">
            {@html t(
              calc.hasHousehold ? COPY.standStillTxtHousehold : COPY.standStillTxt,
              "en",
              standStillArgs
            )}
          </span>
        </div>
        <PayrollNote note={{ lag: calc.payrollNote.lag }} />
      </div>
    </details>
  {/if}
</div>
