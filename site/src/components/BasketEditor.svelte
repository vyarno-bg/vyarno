<script>
  /**
   * The basket: which of the thirteen ECOICOP divisions the user's money goes
   * to, and optionally how it splits inside one of them.
   *
   * Every number rendered here — a division's name, its rate, its verify link,
   * its sub-groups — comes out of `hicp_categories.json`. Nothing about the
   * classification is written down in this file, so an upstream reclassification
   * reaches the page through a pipeline run rather than an edit here. That is
   * the invariant `verify_wiring.mjs` §"the basket iterates the published
   * categories, not a literal list" exists to hold.
   */
  import { flushSync } from "svelte";
  import { lang, langHref } from "../lib/stores.js";
  import { euro, integer, percentSigned } from "../lib/format.js";
  import { COPY } from "../lib/content.js";
  import { rateFor } from "../lib/mirror.js";
  import { groupQuery } from "../lib/view/prices.js";
  import { t } from "../lib/content.js";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator }} */
  const { calc } = $props();

  // Four we made up, then the one Eurostat publish: `presetsHint` counts them.
  const PRESET_CHIPS = [
    ["driver", COPY.presetDriver],
    ["noCar", COPY.presetNoCar],
    ["family", COPY.presetFamily],
    ["pensioner", COPY.presetPensioner],
    ["official", COPY.presetOfficial],
  ];

  const fmt0 = (x) => integer(x, $lang);
  const money = (x, d = 0) => euro(x, $lang, d);
  // The rate beside a row's code, in the same hand as every other signed
  // percentage on the page. Both rows here used to write the sign inline —
  // `{rate < 0 ? "" : "+"}{fmt(rate)}` — which reads as equivalent and is not:
  // it prints «+0,0%» over a rate of zero, and it takes its minus from
  // `toLocaleString`, which is U+002D where the whole page is U+2212.
  const signedPct = (x) => percentSigned(x, 1, $lang);

  // On a phone the ready-made baskets are the whole question and the rows wait
  // behind one button: thirteen rails in a row is where a reader who has never
  // thought about their spending gives up, and one tap on a chip has already
  // moved the answer. They open by themselves for a basket that only they can
  // show. `null` until the reader has said either way.
  let asked = $state(null);
  const onlyRowsShowIt = $derived(
    calc.activePreset === null || calc.spendMode === "eur" || calc.spendSharePct !== 100
  );
  const open = $derived(asked ?? onlyRowsShowIt);

  // Somebody was sent to a row (`fragment.js#unfold`). At once, because the
  // sender scrolls to it on its next line.
  function unfold() {
    asked = true;
    flushSync();
  }

  // Which spend-share sentence is true of this reader. `spendable` is the
  // household's net pay minus whatever rent or mortgage they entered, so the
  // variant that names only the net pay is exact at zero housing and overstates
  // the base by the housing payment above it. Same gate, same reason, as
  // LeftoverRow.
  const hasHousing = $derived(calc.housingCost > 0);

  // Every figure the carve-out sentence can name, formatted once. Each of the
  // three strings takes the slots it needs and bolds the one it is about, so a
  // shared set cannot hand a sentence a figure formatted a different way from
  // its neighbour's. `housingCost` is view/spend.js#housingCarveOut's — the amount
  // the € column is genuinely carved out of, and the same total the leftover
  // row states one control further down.
  const carvedArgs = $derived({
    rent: fmt0(calc.rent),
    mort: fmt0(calc.monthlyMort),
    total: fmt0(calc.housingCost),
  });

  // What a rail says out loud, for the reader who has only the announcement.
  // A range input reports its raw `value` and nothing else, so the unit lives
  // entirely in the column beside it: a division at 22 and a group at 22 are
  // read out the same, and the %/€ toggle switches a thing that was never
  // spoken. Both helpers take their figures from `fmt0` — the formatter that
  // column already uses — because a rail announcing "22.0" over a row printing
  // «22» gives the reader who cannot see the row a figure they cannot check
  // against the one everybody else is quoting.
  //
  // The € clause drops out where the household has no net pay to carve, which
  // is the same condition that empties the `<small>`: an announcement naming a
  // euro figure the page is not showing is a second answer to a question the
  // page declined to answer.
  const divisionAnnounced = (i) =>
    t(calc.householdNet > 0 ? COPY.divisionValue : COPY.divisionValueNoEuro, $lang, {
      p: fmt0(calc.divisionSharePct(i)),
      e: fmt0(calc.divisionEur(i)),
    });
  const groupAnnounced = (division, sharePct, eur) =>
    t(eur === null ? COPY.groupValueNoEuro : COPY.groupValue, $lang, {
      p: fmt0(sharePct),
      e: fmt0(eur),
      d: $lang === "bg" ? division.bg_name : division.en_name,
    });
</script>

<!-- The target of the answer card's «Нагласи я по себе си», on the HEADING
     rather than on the rows: what says what the thirteen rows are is this line.
     `scroll-margin-top` lands it under whatever is stuck over the basket on
     arrival, read off `--readout-clear` and before that off `--masthead-h`. -->
<h2
  id="basket"
  tabindex="-1"
  style="scroll-margin-top:calc(var(--readout-clear, var(--masthead-h, 0px)) + 14px)"
>
  <span class="l-bg">{COPY.basketHead.bg}</span>
  <span class="l-en">{COPY.basketHead.en}</span>
</h2>

<!-- No "fit to my housing payment" chip: rent and a mortgage are carved out of
     the € figures already, and rescaling hand-tuned percentages on top would
     overwrite what was typed. Nor one combining two of the four: averaging two
     invented baskets yields a third with less basis than either (P3, P7). -->
<div class="presets" role="group" aria-label={t(COPY.presetsAria, $lang)}>
  {#each PRESET_CHIPS as [name, label] (name)}
    {@const chosen = calc.activePreset === name}
    <button
      class="chip tap"
      data-preset={name}
      data-prints={chosen || undefined}
      aria-pressed={chosen}
      onclick={() => calc.applyPreset(name)}
    >
      <span class="l-bg">{label.bg}</span>
      <span class="l-en">{label.en}</span>
    </button>
  {/each}
</div>

<p class="leg hint">
  <span class="l-bg">{COPY.presetsHint.bg}</span>
  <span class="l-en">{COPY.presetsHint.en}</span>
</p>

<button
  type="button"
  class="fit"
  aria-expanded={open}
  aria-controls="fit"
  onclick={() => (asked = !open)}
>
  <span class="l-bg">{open ? COPY.basketFitClose.bg : COPY.basketFit.bg}</span>
  <span class="l-en">{open ? COPY.basketFitClose.en : COPY.basketFit.en}</span>
  <span aria-hidden="true">{open ? "−" : "+"}</span>
</button>

<div id="fit" tabindex="-1" class:shut={!open} data-fold onunfold={unfold}>
  <h3 class="fit-h">
    <span class="l-bg">{COPY.basketFit.bg}</span>
    <span class="l-en">{COPY.basketFit.en}</span>
  </h3>

  <!-- INPUT MODE: percentage shares, or euro a month. Both feed the SAME array
     (`weights`) and the arithmetic normalises either way, so flipping the
     switch cannot move the reader's figure. -->
  <div class="step">
    <p>
      <span class="l-bg">{COPY.basketLegend.bg}</span>
      <span class="l-en">{COPY.basketLegend.en}</span>
    </p>
    <div class="seg" role="group" aria-label={$lang === "bg" ? "Как да въведеш" : "How to enter"}>
      <button
        class="segbtn"
        aria-pressed={calc.spendMode === "pct"}
        onclick={() => calc.setSpendMode("pct")}
      >
        <span class="l-bg">{COPY.modePct.bg}</span><span class="l-en">{COPY.modePct.en}</span>
      </button>
      <button
        class="segbtn"
        aria-pressed={calc.spendMode === "eur"}
        onclick={() => calc.setSpendMode("eur")}
      >
        <span class="l-bg">{COPY.modeEur.bg}</span><span class="l-en">{COPY.modeEur.en}</span>
      </button>
    </div>
  </div>

  <!-- The € tally, and the bar under it. Both read `budget`
     (view/spend.js#basketBudget) rather than subtracting inline: the
     leftover is stated in three places on this page and they have to
     be one number. The bar deliberately does NOT fill to 100% when
     money is unplaced — the empty part IS the point, and a progress
     bar that only looks finished at the full salary instructs the
     reader to assign every euro, which is the instruction the "not
     placed" row exists to withdraw. -->
  {#if calc.spendMode === "eur" && calc.householdNet > 0}
    <div class="budgetbar" aria-hidden="true">
      <div
        class="fill"
        class:over={calc.budget.over > 0}
        style="width:{calc.spendable > 0
          ? Math.min(100, (100 * calc.budget.entered) / calc.spendable)
          : 0}%"
      ></div>
    </div>
    <p class="leg tally">
      <span class="l-bg">
        {@html t(COPY.modeEurTally, "bg", {
          a: fmt0(calc.budget.entered),
          s: fmt0(calc.spendable),
        })}
        · {@html calc.budget.over > 0
          ? t(COPY.modeEurOver, "bg", { r: fmt0(calc.budget.over) })
          : t(COPY.modeEurLeft, "bg", { r: fmt0(calc.budget.leftover) })}
      </span>
      <span class="l-en">
        {@html t(COPY.modeEurTally, "en", {
          a: fmt0(calc.budget.entered),
          s: fmt0(calc.spendable),
        })}
        · {@html calc.budget.over > 0
          ? t(COPY.modeEurOver, "en", { r: fmt0(calc.budget.over) })
          : t(COPY.modeEurLeft, "en", { r: fmt0(calc.budget.leftover) })}
      </span>
    </p>
  {/if}

  <!-- With a rent or a home entered, the € column is what is left after it. ONE
     sentence whichever of the two are on: two, each claiming the figures are
     what is left after its own payment, leave the reader unable to tell which
     base is true. -->
  {#if calc.homeOn && calc.monthlyMort > 0 && calc.rent > 0}
    <p class="leg carved">
      <span class="l-bg">{@html t(COPY.housingCarved, "bg", carvedArgs)}</span>
      <span class="l-en">{@html t(COPY.housingCarved, "en", carvedArgs)}</span>
    </p>
  {:else if calc.rent > 0}
    <p class="leg carved">
      <span class="l-bg">{@html t(COPY.rentCarved, "bg", carvedArgs)}</span>
      <span class="l-en">{@html t(COPY.rentCarved, "en", carvedArgs)}</span>
    </p>
  {:else if calc.homeOn && calc.monthlyMort > 0}
    <p class="leg carved">
      <span class="l-bg">{@html t(COPY.basketCarved, "bg", carvedArgs)}</span>
      <span class="l-en">{@html t(COPY.basketCarved, "en", carvedArgs)}</span>
    </p>
  {/if}

  <div id="sliders">
    {#each calc.categories as c, i (c.cp_code)}
      {@const drilled = calc.openDivisions.has(i)}
      {@const edited = calc.splits[i] != null}
      <!-- The id is where a ranked row on the results card sends the reader:
         `RankedContributions.svelte#toRow` says why the receipt is the
         navigation. `cp_code` because it is published, unique and already this
         block's key. -->
      <div class="cat" id="cat-{c.cp_code}" class:open={drilled}>
        <div class="top">
          <span class="nm">
            {#if c.groups?.length}
              <button
                class="disc tap tap-up"
                aria-expanded={drilled}
                aria-label={t(COPY.detailGroupsK, $lang, {
                  d: $lang === "bg" ? c.bg_name : c.en_name,
                })}
                onclick={() => calc.toggleDivision(i)}
                title={$lang === "bg"
                  ? `${drilled ? COPY.detailClose.bg : COPY.detailOpen.bg} · ${c.groups.length} подгрупи`
                  : `${drilled ? COPY.detailClose.en : COPY.detailOpen.en} · ${c.groups.length} sub-groups`}
              >
                {drilled ? "−" : "+"}
              </button>
            {/if}
            <span class="l-bg">{c.bg_name}</span>
            <span class="l-en">{c.en_name}</span>
            <span class="yo mono">{signedPct(calc.rateForDivision(i))}</span>
            {#if edited}
              <button
                class="miniundo tap"
                onclick={() => calc.resetSplit(i)}
                title={$lang === "bg" ? COPY.detailReset.bg : COPY.detailReset.en}
              >
                <span class="l-bg">{COPY.detailEdited.bg} ↺</span>
                <span class="l-en">{COPY.detailEdited.en} ↺</span>
              </button>
            {/if}
          </span>
          <span class="pc mono">
            <span>{fmt0(calc.divisionSharePct(i))}%</span>
            <!-- €/mo per group, carved out of (salary − housing). The
               carve-out shrinks this column whenever housing eats
               more of the pay; the percentages don't move. We show
               the SHARE (not the rate-inclusive cost) so the column
               reads as "how much of your take-home goes here" —
               the natural budget reading. -->
            <small>{calc.householdNet > 0 ? `≈ ${money(calc.divisionEur(i))}` : ""}</small>
          </span>
          <!-- Up only (`.tap-up`): the rail is directly under this line. -->
          <a
            class="vlink tap tap-up"
            href={calc.estatCatUrl(c)}
            target="_blank"
            rel="noopener"
            aria-label={t(COPY.detailEstatK, $lang, {
              d: $lang === "bg" ? c.bg_name : c.en_name,
            })}
            title={$lang === "bg"
              ? `${c.eurostat_label ? c.eurostat_label + ": " : ""}официалните данни на Евростат за точно това число`
              : `${c.eurostat_label ? c.eurostat_label + ": " : ""}Eurostat's own data for exactly this figure`}
          >
            <span class="src-mark"></span>
          </a>
        </div>
        {#if calc.spendMode === "eur"}
          <span class="eurin">
            <span class="cur">€</span>
            <!-- The unit stays in the NAME here, where the sliders carry it in an
               `aria-valuetext`, and the asymmetry is the point: this is a field
               the reader types into, and a valuetext replaces the value a
               screen reader echoes back — so the digits somebody is halfway
               through entering come back as a sentence about the previous
               number. A name is fixed while a value is not, which is what makes
               it the safe half of the control to put «евро на месец» in. -->
            <input
              type="number"
              inputmode="numeric"
              min="0"
              step="5"
              value={calc.weights[i]}
              oninput={(e) => calc.onSliderInput(i, e.currentTarget.value)}
              aria-label={$lang === "bg"
                ? `${c.bg_name}, евро на месец`
                : `${c.en_name}, euros per month`}
            />
          </span>
        {:else}
          <input
            type="range"
            min="0"
            max="45"
            step="1"
            value={calc.weights[i]}
            oninput={(e) => calc.onSliderInput(i, e.currentTarget.value)}
            style="--f:{(100 * calc.weights[i]) / 45}%"
            aria-label={$lang === "bg" ? c.bg_name : c.en_name}
            aria-valuetext={divisionAnnounced(i)}
          />
        {/if}

        <!-- DRILL-DOWN: ECOICOP level 2, pipeline-published. Every
           number here (name, rate, default share, verify link)
           comes from hicp_categories.json → categories[].groups[];
           nothing about the sub-level is hardcoded in the SPA. -->
        {#if drilled && c.groups?.length}
          {@const sp = calc.splitFor(i)}
          {@const spTotal = sp.reduce((s, x) => s + (x > 0 ? x : 0), 0)}
          <!-- Hundredths of the division's amount, so one weighing 1 still has a rail. -->
          {@const railMax = Math.max(1, calc.weights[i])}
          <div class="subs">
            {#each c.groups as g, gi (g.cp_code)}
              <!-- The two figures this row states, worked out once. The column
                 and the announcement have to be the same number, and two
                 copies of the expression are two numbers that agree until
                 somebody edits one of them. -->
              {@const share = spTotal > 0 ? (100 * Math.max(0, sp[gi])) / spTotal : 0}
              {@const eur =
                calc.householdNet > 0 && spTotal > 0
                  ? (calc.divisionEur(i) * Math.max(0, sp[gi])) / spTotal
                  : null}
              {@const railAt = Math.min(Math.max(0, sp[gi]), railMax)}
              <div class="sub">
                <div class="top">
                  <span class="nm">
                    <span class="l-bg">{g.bg_name}</span>
                    <span class="l-en">{g.en_name}</span>
                    <span class="yo mono">{signedPct(rateFor(g, calc.anchor))}</span>
                  </span>
                  <span class="pc mono">
                    <span>{fmt0(share)}%</span>
                    <small>{eur === null ? "" : `≈ ${money(eur)}`}</small>
                  </span>
                  <a
                    class="vlink tap tap-up"
                    href={calc.estatCatUrl(g)}
                    target="_blank"
                    rel="noopener"
                    aria-label={t(COPY.detailEstatK, $lang, {
                      d: $lang === "bg" ? g.bg_name : g.en_name,
                    })}
                    title={g.eurostat_label}
                  >
                    <span class="src-mark"></span>
                  </a>
                </div>
                <input
                  type="range"
                  min="0"
                  max={railMax}
                  step={railMax / 100}
                  value={railAt}
                  oninput={(e) => calc.onGroupInput(i, gi, e.currentTarget.value)}
                  style="--f:{(100 * railAt) / railMax}%"
                  aria-label={$lang === "bg" ? g.bg_name : g.en_name}
                  aria-valuetext={groupAnnounced(c, share, eur)}
                />
              </div>
            {/each}
            <!-- The level below these rows is on /ceni/, narrowed to this group
               and in Eurostat's order (`view/prices.js#startGroup`). -->
            <p class="toitems">
              <a class="l-bg" href={langHref(`/ceni/${groupQuery(c.cp_code)}`, "bg")}>
                {COPY.prcFromBasket.bg} →
              </a>
              <a class="l-en" href={langHref(`/ceni/${groupQuery(c.cp_code)}`, "en")}>
                {COPY.prcFromBasket.en} →
              </a>
            </p>
          </div>
        {/if}
      </div>
    {/each}
  </div>

  <!-- HOW MUCH OF THE PAY IS SPENT AT ALL. Share mode only, and that is the
     decision this control turns on rather than an omission: the two modes
     answer the same question with different authority. In € mode the
     remainder is MEASURED — thirteen amounts the reader typed, tallied
     against their pay — and a stated claim beside a measured one gives the
     page two answers that can disagree while both are on screen. So the €
     tally keeps speaking for itself and this appears only where nothing else
     can supply the size of the pot.

     It renders at 100% too, unmoved, because that is the whole point: the
     assumption was being made either way, and a reader who never opens this
     card's other mode had no way to see it, let alone disagree. Stating it as
     a first-person claim with a handle on it is what turns a hidden default
     into an answerable question. -->
  {#if calc.spendMode !== "eur"}
    <div class="spendshare">
      <!-- Same two-variant split, and the same ternary form, as LeftoverRow:
         the base is `spendable`, so naming the net pay alone overstates it by
         the whole housing payment for a reader who entered one. The ternary
         sits INSIDE `t(...)` because the template-safety scanner needs two
         rooted `COPY.<key>.<lang>` leaves — `COPY[key]` fails that check. -->
      <p class="ss-lab">
        <span class="l-bg">
          {@html t(
            hasHousing ? COPY.spendShareLeadWithHousing : COPY.spendShareLeadNoHousing,
            "bg",
            {
              p: fmt0(calc.spendSharePct),
              h: fmt0(calc.housingCost),
            }
          )}
        </span>
        <span class="l-en">
          {@html t(
            hasHousing ? COPY.spendShareLeadWithHousing : COPY.spendShareLeadNoHousing,
            "en",
            {
              p: fmt0(calc.spendSharePct),
              h: fmt0(calc.housingCost),
            }
          )}
        </span>
      </p>
      <input
        type="range"
        min="0"
        max="100"
        step="5"
        value={calc.spendSharePct}
        oninput={(e) => calc.onSpendShareInput(e.currentTarget.value)}
        style="--f:{calc.spendSharePct}%"
        aria-label={t(COPY.spendShareAria, $lang)}
        aria-valuetext={t(
          hasHousing ? COPY.spendShareValueWithHousing : COPY.spendShareValueNoHousing,
          $lang,
          { p: fmt0(calc.spendSharePct), h: fmt0(calc.housingCost) }
        )}
      />
    </div>
  {/if}
</div>

<style>
  /* The button is the phone's and the heading the wide screen's: one string,
     over the rows in both. */
  .fit {
    display: none;
  }
  .fit-h {
    padding-top: 14px;
    border-top: 1px solid var(--line-2);
  }
  /* On a screen alone: a sheet is narrower than this too, and what is folded
     on one is lost. */
  @media screen and (max-width: 820px) {
    .fit {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      width: 100%;
      min-height: 48px;
      padding: 8px 14px;
      font-family: var(--sans);
      font-size: var(--fs-body);
      font-weight: 600;
      text-align: left;
      color: var(--real-ink);
      background: none;
      border: 1px solid var(--real);
      border-radius: var(--radius);
      cursor: pointer;
    }
    .fit-h,
    .shut {
      display: none;
    }
    #fit {
      padding-top: 16px;
    }
  }
  .step {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 10px;
    margin: 0 0 9px;
  }
  .step p {
    flex: 1 1 16rem;
    margin: 0;
    font-size: var(--fs-body);
    line-height: 1.4;
    color: var(--ink);
  }
  .presets {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin: 0 0 12px;
  }
  /* Each chip takes taps over 44px (`.tap`), so two rows of them need that
     much pitch or the lower chip answers for the upper one's bottom edge. */
  @media (pointer: coarse) {
    .presets {
      row-gap: 15px;
    }
  }
  /* On a phone they are the card's whole question, so they take its width: two
     and two, with the published basket on a row of its own. */
  @media (max-width: 820px) {
    .presets {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(7rem, 100%), 1fr));
      gap: 8px;
    }
    .presets .chip {
      min-height: 48px;
      padding-inline: 8px;
      font-size: var(--fs-body);
    }
    .presets .chip:last-child {
      grid-column: 1 / -1;
    }
  }
  /* Paper keeps the chosen chip alone (`print.css`), so the line that counts
     five has nothing to count. */
  @media print {
    .hint {
      display: none;
    }
  }
  .chip {
    font-family: var(--sans);
    font-size: var(--fs-meta);
    border: 1px solid var(--control-line);
    background: var(--paper-2);
    color: var(--ink);
    padding: 7px 12px;
    border-radius: var(--radius);
    cursor: pointer;
  }
  .chip:hover {
    border-color: var(--real);
    color: var(--real-ink);
  }
  /* Marked, not crowned. A solid `--ink` fill is the strongest "this is the
     answer" signal the app has, and on a chip that only seeded the sliders it
     says the reader has finished — the loaded basket is a starting position,
     and the thirteen rows above are what settles the number. The accent-soft
     treatment says which one is loaded without outranking them. */
  .chip[aria-pressed="true"] {
    background: var(--real-soft);
    color: var(--real-ink);
    border-color: var(--real);
  }
  .leg {
    margin: 0 0 10px;
    font-size: var(--fs-small);
    color: var(--muted);
    line-height: 1.5;
  }
  .leg.carved {
    color: var(--ink-2);
  }
  .leg.tally {
    color: var(--ink-2);
    margin-top: 6px;
  }
  /* Boxed, unlike the thirteen rows below it, because it is not one of them:
     it sets the size of the pot they divide. Sharing their rail — see the
     range rules at the foot of this file — is deliberate and does the
     opposite work, saying it is the same kind of thing to grab; the panel is
     what stops it reading as a fourteenth division. */
  .spendshare {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--paper-2);
    padding: 8px 10px 4px;
    margin: 14px 0 0;
  }
  .ss-lab {
    margin: 0 0 2px;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  /* How much of the spendable amount the basket accounts for. Not a progress
     bar and styled so it cannot be read as one: the unfilled part is the money
     the reader chose not to place, which is a legitimate resting state, so
     there is no target colour, no 100% reward and no "complete" mark. It turns
     the loss colour only when the entered total exceeds what there is. */
  .budgetbar {
    height: 5px;
    border-radius: 3px;
    background: var(--track);
    overflow: hidden;
    margin: 8px 0 0;
  }
  .budgetbar .fill {
    height: 100%;
    background: var(--real);
    border-radius: 3px;
    transition: width 0.25s;
  }
  .budgetbar .fill.over {
    background: var(--erode);
  }

  /* Ledger "green-bar" paper: the basket rows read as one continuous
     accounting printout — full-bleed to the card edge, alternating faint
     green bands, hairline rules between. The subject's own material. */
  #sliders {
    margin: 2px -20px 0;
    border-top: 1px solid var(--line-2);
  }
  /* Where somebody sent to the rows, or to one of them, has to land. */
  :is(#fit, #sliders, .cat) {
    scroll-margin-top: calc(var(--readout-clear, var(--masthead-h, 0px)) + 14px);
  }
  #fit:focus {
    outline: none;
  }
  .cat {
    margin: 0;
    padding: 8px 20px 10px;
    border-bottom: 1px solid var(--rule);
  }
  /* The ledger band, and it is `--rule` rather than `--gain-band`. The stripe
     says nothing about the row it falls on — it is there so the eye keeps its
     place down thirteen near-identical lines — and `--gain-band` is the green
     this app spends on «your number is the good one», so every second division
     was tinted with a verdict nobody made. `--rule` is the neutral ledger tint
     and `.cat.open` keeps `--paper-2`, so an opened row is still told from a
     banded one. */
  .cat:nth-child(even) {
    background: var(--rule);
  }
  .cat.open {
    background: var(--paper-2);
  }
  /* Focus is marked on the ROW, not only on the 6px rail inside it. A keyboard
     reader arrowing down the basket is otherwise tracking a two-pixel outline
     against thirteen near-identical lines, and the row's name — the only thing
     that says which division they are about to change — is at the other end of
     it. Last of the three background rules, so it wins over the ledger banding
     and the opened-division tint at equal specificity. */
  .cat:focus-within {
    background: var(--real-soft);
    box-shadow: inset 3px 0 0 var(--real);
  }

  /* Disclosure control for the ECOICOP level-2 drill-down. A plain +/− in
     the mono face — the row is already dense, and an icon would read as
     another number. The box in `em`, 16px at the row's size, or larger text
     draws the sign across its edge. */
  .disc {
    font-family: var(--mono);
    font-size: var(--fs-meta);
    line-height: 1;
    width: calc(16em / 14);
    height: calc(16em / 14);
    padding: 0;
    position: absolute;
    left: 0;
    top: 0.12em;
    border: 1px solid var(--control-line);
    border-radius: 3px;
    background: var(--surface);
    color: var(--ink-2);
    cursor: pointer;
  }
  .disc:hover {
    border-color: var(--real);
    color: var(--real-ink);
  }
  /* "your own split ↺" — appears only once a division has been hand-split,
     and clicking it restores Eurostat's own rate for that division. */
  .miniundo {
    font-family: var(--mono);
    font-size: var(--fs-micro);
    margin-left: 5px;
    padding: 1px 5px;
    border: 1px solid var(--control-line);
    border-radius: 3px;
    background: var(--surface);
    color: var(--muted);
    cursor: pointer;
  }
  .miniundo:hover {
    border-color: var(--real);
    color: var(--real-ink);
  }

  /* €/month input, used in place of the slider in "€ per month" mode. This is
     the field most people actually type their own life into, so it carries the
     same 16px floor as the salary box — see `.field input` above for why. */
  .eurin {
    position: relative;
    display: block;
  }
  .eurin .cur {
    position: absolute;
    left: 9px;
    top: 50%;
    transform: translateY(-50%);
    font-family: var(--mono);
    font-size: var(--fs-body);
    color: var(--muted);
    pointer-events: none;
  }
  .eurin input {
    width: 100%;
    padding: 6px 8px 6px 24px;
    font-family: var(--mono);
    font-size: var(--fs-lead);
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
  }
  .eurin input:focus-visible {
    outline: 2px solid var(--real);
    outline-offset: 1px;
  }

  /* Sub-group rows: indented, quieter, same anatomy as their parent so the
     hierarchy reads without a legend. */
  .subs {
    margin: 6px 0 2px;
    padding-left: 14px;
    border-left: 2px solid var(--line-2);
  }
  .sub {
    padding: 4px 0 6px;
  }
  /* Room for a thumb around one line of link. No `display` on the links:
     they are .l-bg/.l-en, and a scoped display outranks the toggle that
     hides one in tokens.css. */
  .toitems {
    margin: 0;
    padding: 12px 0 14px;
    font-size: var(--fs-small);
  }
  .sub .top {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    font-size: var(--fs-small);
    margin-bottom: 2px;
  }
  .sub .top .nm {
    padding-left: 0;
    color: var(--muted);
  }
  .sub .top .pc {
    font-family: var(--mono);
    font-size: var(--fs-small);
    color: var(--ink-2);
    white-space: nowrap;
  }
  .sub .top .pc small {
    color: var(--muted);
  }
  .sub .top .yo {
    font-family: var(--mono);
    font-size: var(--fs-micro);
    color: var(--muted);
  }
  /* The sub-group rail carries the same groove and handle as its parent, one
     step quieter. A sub-row that reads as a chart while the division above it
     reads as a control teaches the hierarchy wrong: the drill-down is where
     the decisions people actually make live (car vs tickets, rent vs
     electricity), and it is worth nothing if a reader takes it for a
     breakdown. */
  .sub input[type="range"] {
    width: 100%;
    height: 20px;
    margin: 0;
    appearance: none;
    -webkit-appearance: none;
    background: transparent;
    cursor: pointer;
  }
  .sub input[type="range"]::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 2px;
    background: linear-gradient(
      to right,
      var(--real) 0 var(--f, 50%),
      var(--track) var(--f, 50%) 100%
    );
    box-shadow: inset 0 0 0 1px var(--line);
  }
  .sub input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    box-sizing: border-box;
    width: 14px;
    height: 14px;
    margin-top: -5px;
    border-radius: 100px;
    background:
      linear-gradient(var(--real) 0 0) 40% 50% / 1px 5px no-repeat,
      linear-gradient(var(--real) 0 0) 60% 50% / 1px 5px no-repeat,
      var(--surface);
    border: 2px solid var(--real);
  }
  .sub input[type="range"]::-moz-range-track {
    height: 4px;
    border-radius: 2px;
    background: var(--track);
    box-shadow: inset 0 0 0 1px var(--line);
  }
  .sub input[type="range"]::-moz-range-progress {
    height: 4px;
    border-radius: 2px;
    background: var(--real);
  }
  .sub input[type="range"]::-moz-range-thumb {
    box-sizing: border-box;
    width: 14px;
    height: 14px;
    border-radius: 100px;
    background:
      linear-gradient(var(--real) 0 0) 40% 50% / 1px 5px no-repeat,
      linear-gradient(var(--real) 0 0) 60% 50% / 1px 5px no-repeat,
      var(--surface);
    border: 2px solid var(--real);
  }
  .sub input[type="range"]:focus-visible {
    outline: 2px solid var(--real);
    outline-offset: 2px;
  }
  .cat .top {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    font-size: var(--fs-meta);
    margin-bottom: 3px;
    gap: 8px;
  }
  .cat .top .nm {
    position: relative;
    /* A name that wraps hangs under itself, not under the «+». */
    padding-left: 24px;
    color: var(--ink);
    /* The NAME gives way, never the figures. `.pc` below is two `ch` tracks and
       `nowrap` — 201px at 200% text — and a flex item's minimum is its
       min-content, so a long division name held the row open and pushed the
       figures past the card, scrolling the document. Zeroed, the name wraps in
       its own half; below 8em of it the figures take a line of their own,
       since a 50px half broke «лекарства» into «лека / рств / а». */
    flex: 1 1 8em;
    min-width: 0;
  }
  /* **Two columns, so the thirteen rows read DOWN as well as across.** The
     share and the euro amount were two inline runs right-aligned as one blob,
     so «22% ≈ €201» over «6% ≈ €53» put the per-cent sign and the euro sign in
     different places on every row — and a reader comparing what two divisions
     cost them is reading a column, which is the whole reason the figures are in
     the mono with tabular figures. Tracks in `ch` off the row's own face: 4 for
     «100%», 7 for «≈ €1234», which `small` draws a size down. Every pixel
     here is one the name loses beside the source-link column. */
  .cat .top .pc {
    /* At the right edge on a line of its own too: the column is the point. */
    margin-left: auto;
    display: inline-grid;
    grid-template-columns: 4ch 7ch;
    justify-items: end;
    column-gap: 4px;
    font-family: var(--mono);
    font-size: var(--fs-meta);
    color: var(--ink);
    font-weight: 500;
    white-space: nowrap;
  }
  .cat .top .pc small {
    color: var(--muted);
    font-weight: 400;
  }
  .cat .top .yo {
    font-family: var(--mono);
    font-size: var(--fs-fine);
    color: var(--muted);
  }
  .top .yo {
    white-space: nowrap;
  }
  /* **One line a row where there is room for one**: the name, the rail and the
     figures side by side, so thirteen groups are a list a window holds and the
     answer beside them is the only other thing in it. In `em`: at enlarged text
     the names and figures take the row, and in `px` the rail got what is left,
     which was nothing. */
  @media (min-width: 64em) {
    .cat {
      display: grid;
      grid-template-columns: minmax(0, 15rem) minmax(0, 1fr) auto auto;
      align-items: center;
      column-gap: 14px;
      padding: 5px 12px 5px 20px;
    }
    .cat > .top {
      display: contents;
    }
    .cat > .top > .nm {
      grid-area: 1 / 1;
    }
    .cat > :is(input[type="range"], .eurin) {
      grid-area: 1 / 2;
      margin: 0;
    }
    .cat > .top > .pc {
      grid-area: 1 / 3;
    }
    .cat > .top > .vlink {
      grid-area: 1 / 4;
    }
    .cat > .subs {
      grid-column: 1 / -1;
    }
  }
  /* `.vlink` is in $lib/card.css — both cards draw it, and the copy that
     lived here did not reach the ranked list next door. */
  /* Flush with the figures: its glyph sits in the middle of 44px, so the
     gap is already inside it. */
  .top .vlink {
    flex: none;
    margin-left: -8px;
  }
  /* Up from the foot of its line and no further down: under a thumb the rail's
     box starts there, and drawn later it would take the bottom of the area. */
  .top .vlink.tap-up::after {
    top: min(0px, 100% - 44px);
    bottom: 0;
  }
  /* One line a row, so a hit area taller than the row is the row above's: it
     is as tall as the pitch, and the pitch is a thumb's under a thumb. */
  @media (min-width: 64em) {
    .cat {
      --pitch: 34px;
      min-height: var(--pitch);
    }
    .cat > .top :is(.disc, .vlink).tap-up::after {
      top: calc(50% - var(--pitch) / 2);
      bottom: calc(50% - var(--pitch) / 2);
    }
  }
  @media (min-width: 64em) and (pointer: coarse) {
    .cat {
      --pitch: 44px;
    }
  }

  /* A basket row has to be legible as something the reader may seize, and it
     is competing with the app's own bar charts: `.rank .track` in the results
     card is the same rounded 5px rail with a coloured fill, under the same
     name · code · rate · value line. Two things separate them, and neither is
     motion — `tokens.css` kills every transition under
     `prefers-reduced-motion`, so an affordance that animates does not exist
     for those readers:

       - the track is a GROOVE. The inset hairline reads as something cut into
         the row; a chart's bar sits on top of it and never carries one.
       - the thumb is a HANDLE, 18px with a grip. A chart has no handle at all,
         and 18px on a 24px input is a tap target rather than a decoration —
         the 360px phone this has to work on has no hover to fall back on.

     The spend-share control takes the same rail for the same reasons, and one
     more: it is drawn at 100% by default, where a rail with no groove and no
     handle is a full green bar reading as a score. */
  .cat input[type="range"],
  .spendshare input[type="range"] {
    width: 100%;
    height: 24px;
    margin: 0;
    appearance: none;
    -webkit-appearance: none;
    background: transparent;
    cursor: pointer;
  }
  .cat input[type="range"]::-webkit-slider-runnable-track,
  .spendshare input[type="range"]::-webkit-slider-runnable-track {
    height: 6px;
    border-radius: 3px;
    background: linear-gradient(
      to right,
      var(--real) 0 var(--f, 50%),
      var(--track) var(--f, 50%) 100%
    );
    box-shadow: inset 0 0 0 1px var(--line);
  }
  .cat input[type="range"]::-webkit-slider-thumb,
  .spendshare input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    box-sizing: border-box;
    width: 18px;
    height: 18px;
    margin-top: -6px;
    border-radius: 100px;
    background:
      linear-gradient(var(--real) 0 0) 40% 50% / 1px 7px no-repeat,
      linear-gradient(var(--real) 0 0) 60% 50% / 1px 7px no-repeat,
      var(--surface);
    border: 2px solid var(--real);
  }
  .cat input[type="range"]::-moz-range-track,
  .spendshare input[type="range"]::-moz-range-track {
    height: 6px;
    border-radius: 3px;
    background: var(--track);
    box-shadow: inset 0 0 0 1px var(--line);
  }
  .cat input[type="range"]::-moz-range-progress,
  .spendshare input[type="range"]::-moz-range-progress {
    height: 6px;
    border-radius: 3px;
    background: var(--real);
  }
  .cat input[type="range"]::-moz-range-thumb,
  .spendshare input[type="range"]::-moz-range-thumb {
    box-sizing: border-box;
    width: 18px;
    height: 18px;
    border-radius: 100px;
    background:
      linear-gradient(var(--real) 0 0) 40% 50% / 1px 7px no-repeat,
      linear-gradient(var(--real) 0 0) 60% 50% / 1px 7px no-repeat,
      var(--surface);
    border: 2px solid var(--real);
  }
  .cat input[type="range"]:focus-visible,
  .spendshare input[type="range"]:focus-visible {
    outline: 2px solid var(--real);
    outline-offset: 2px;
  }
  /* Under a thumb every rail is a 44px box from the foot of the line above it,
     and its padding puts the track back where 24px drew it, so the groove, the
     handle and the row's height do not move. It stops at that line because the
     line holds the source link; positioned, it keeps the blank top of
     whatever follows. */
  @media (pointer: coarse) {
    .cat input[type="range"],
    .spendshare input[type="range"] {
      position: relative;
      display: block;
      box-sizing: border-box;
      height: 44px;
      margin: -3px 0 -10px;
      padding-bottom: 14px;
    }
    .spendshare input[type="range"] {
      margin: -2px 0 -11px;
      padding-bottom: 16px;
    }
  }
</style>
