<!--
  How much of the pay never reaches the person, in euro first: what is on the
  contract, what is left of it in hand, and the two things the rest goes on.

  The shape of the law (the share PEAKS at the insurance ceiling and falls above
  it) is one tap down with its picture, `$lib/WedgeChart.svelte`, which `/how/`
  draws too. The claim is "computable from the official data and nobody has
  computed it for you", never "they hide it" (docs/principles.md P11).
-->
<script>
  import { lang, langHref } from "$lib/stores.js";
  import { COPY, t } from "$lib/content.js";
  import { euro, number, integer, label, periodMonths, spaced } from "$lib/format.js";
  import WedgeChart from "$lib/WedgeChart.svelte";
  import LabourCostChart from "$lib/LabourCostChart.svelte";
  import PayrollNote from "$lib/PayrollNote.svelte";
  import PayslipTable from "./PayslipTable.svelte";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator }} */
  const { calc } = $props();

  const fmt = (x, d = 1) => number(x, d, $lang);
  const fmt0 = (x) => integer(x, $lang);
  const money = (x, d = 0) => euro(x, $lang, d);

  const wedge = $derived(calc.wedge);
  const cost = $derived(calc.employerCost);
  const split = $derived(calc.paySplit);
  const sectorNames = $derived({ bg: calc.sector?.bgName ?? "", en: calc.sector?.enName ?? "" });
  const PARTS = [
    { id: "net", copy: COPY.wedgePartNet },
    { id: "insurance", copy: COPY.wedgePartInsurance },
    { id: "tax", copy: COPY.wedgePartTax },
  ];

  /** The one employer-side earner. */
  const costOnly = $derived(cost?.earners.length === 1 ? cost.earners[0] : null);
  // Which of the four employer sentences the disclosure states, decided once:
  // the branch that would go wrong prints the single-rate sentence for a sector
  // spanning four rates, which is the ordinary case and not the edge one.
  const costCase = $derived(
    !costOnly
      ? "household"
      : !cost.workAccident.known
        ? "noSector"
        : cost.ambiguous
          ? "range"
          : "one"
  );
</script>

<div class="r-row wedge-row">
  {#if split}
    <p class="lead-money">
      <b class="mono">{money(split.taken)}</b>
      <span class="l-bg">
        {t(calc.hasHousehold ? COPY.wedgeOfHousehold : COPY.wedgeOf, "bg", {
          g: fmt0(split.gross),
        })}
      </span>
      <span class="l-en">
        {t(calc.hasHousehold ? COPY.wedgeOfHousehold : COPY.wedgeOf, "en", {
          g: fmt0(split.gross),
        })}
      </span>
    </p>
    {#if !calc.earnersDirty}
      <p class="rr-note">
        <span class="l-bg">
          {t(COPY.wedgeExample, "bg", { p: periodMonths(calc.salaryAnchorPeriod, "bg") })}
        </span>
        <span class="l-en">
          {t(COPY.wedgeExample, "en", { p: periodMonths(calc.salaryAnchorPeriod, "en") })}
        </span>
      </p>
    {/if}
    <PayrollNote note={calc.payrollNote} />

    <!-- One pay as one bar, cut in three. The words and the sums under it are
         the picture's own key, so the bar itself says nothing to a screen
         reader they do not. -->
    <div class="split" aria-hidden="true">
      {#each PARTS as part (part.id)}
        <span class={part.id} style="flex-grow:{split[part.id]}"></span>
      {/each}
    </div>
    <ul class="split-key">
      {#each PARTS as part (part.id)}
        <li>
          <i class={part.id} aria-hidden="true"></i>
          <span class="l-bg">{part.copy.bg}</span>
          <span class="l-en">{part.copy.en}</span>
          <b class="mono">{money(split[part.id])}</b>
        </li>
      {/each}
    </ul>
    {#if split.keepPer100 !== null}
      <div class="rr-t">
        <span class="l-bg">
          {@html t(COPY.wedgeNext, "bg", { k: fmt0(split.keepPer100) })}
        </span>
        <span class="l-en">
          {@html t(COPY.wedgeNext, "en", { k: fmt0(split.keepPer100) })}
        </span>
      </div>
    {/if}

    <!-- A payslip is a document one person gets, so nobody's is itemised for
         the average wage the example runs on. -->
    {#each calc.earnersDirty ? calc.payslip.earners : [] as earner (earner.index)}
      {#if calc.payslip.earners.length > 1}
        <div class="earner-head mono">
          <span class="l-bg">
            {t(COPY.earnerPayslipHead, "bg", { n: fmt0(earner.ordinal), s: fmt0(earner.net) })}
          </span>
          <span class="l-en">
            {t(COPY.earnerPayslipHead, "en", { n: fmt0(earner.ordinal), s: fmt0(earner.net) })}
          </span>
        </div>
      {/if}
      <PayslipTable payslip={earner} />
    {/each}
  {/if}

  <!-- The curve and why it bends, together and closed: a line that rises to a
       ceiling and falls answers a question few readers arrive with. -->
  <details class="rr-more">
    <summary class="disclose">
      <span class="dc-caret" aria-hidden="true">›</span>
      <span class="l-bg">{COPY.discloseWedgeWhy.bg}</span>
      <span class="l-en">{COPY.discloseWedgeWhy.en}</span>
    </summary>
    <div class="rr-more-body">
      <div class="rr-t">
        <span class="l-bg">
          {@html t(COPY.wedgeWhy, "bg", {
            peak: fmt(wedge.peakEffectivePct),
            cap: fmt0(wedge.capGross),
          })}
        </span>
        <span class="l-en">
          {@html t(COPY.wedgeWhy, "en", {
            peak: fmt(wedge.peakEffectivePct),
            cap: fmt0(wedge.capGross),
          })}
        </span>
      </div>
      <WedgeChart {wedge} markers={wedge.earners} />
      {#if wedge.earners.length > 1}
        <ul class="wedge-earners rr-t">
          {#each wedge.earners as e (e.index)}
            <li>
              <span class="l-bg">
                {@html t(COPY.wedgeEarnerLine, "bg", {
                  n: fmt0(e.ordinal),
                  gross: fmt0(e.gross),
                  eff: fmt(e.effectivePct),
                  cap: e.overCap ? COPY.wedgeEarnerOverCap.bg : "",
                })}
              </span>
              <span class="l-en">
                {@html t(COPY.wedgeEarnerLine, "en", {
                  n: fmt0(e.ordinal),
                  gross: fmt0(e.gross),
                  eff: fmt(e.effectivePct),
                  cap: e.overCap ? COPY.wedgeEarnerOverCap.en : "",
                })}
              </span>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  </details>

  <!-- The employer's side, closed. Inside is the OTHER denominator, and every
       sentence in it names its base: docs/math.md §"The labour tax wedge, and
       the denominator that is the whole point". -->
  {#if cost && cost.earners.length}
    <!-- Every figure the sentences below draw on, formatted once. `{@const}`
         and not `$derived`, and each pair written `name: xTxt` rather than in
         shorthand, because two suites read this template as text:
         `verify_template_safety.mjs` has to see a formatter behind each value
         and `verify_copy.mjs` a literal `name:` per placeholder. -->
    {@const headTxt = money(costOnly ? costOnly.labourCostLow : cost.householdLabourCost)}
    {@const netTxt = fmt0(costOnly ? costOnly.net : cost.householdNet)}
    {@const wedgeTxt = fmt(costOnly ? costOnly.wedgePctLow : cost.householdWedgePct)}
    {@const capTxt = fmt0(cost.capGross)}
    {@const costHighTxt = fmt0(costOnly?.labourCostHigh)}
    {@const wedgeLowTxt = fmt(costOnly?.wedgePctLow)}
    {@const wedgeHighTxt = fmt(costOnly?.wedgePctHigh)}
    {@const zLowTxt = fmt(cost.workAccidentMinPct)}
    {@const zHighTxt = fmt(cost.workAccidentMaxPct)}
    <details class="rr-more">
      <summary class="disclose">
        <span class="dc-caret" aria-hidden="true">›</span>
        <span class="l-bg">{COPY.discloseEmployerCost.bg}</span>
        <span class="l-en">{COPY.discloseEmployerCost.en}</span>
      </summary>
      <div class="rr-note rr-more-body">
        <!-- The number the employer opened this for, in the row's own value
             type. Everything under it explains this figure; nothing under it
             states it again. -->
        <div class="cost-head">
          <span class="cost-head-v mono">{headTxt}</span>
          <span class="cost-head-k">
            <span class="l-bg">{COPY.employerCostHeadK.bg}</span>
            <span class="l-en">{COPY.employerCostHeadK.en}</span>
          </span>
        </div>
        {#if costCase === "one"}
          <span class="l-bg">
            {@html t(COPY.employerCostOne, "bg", { net: netTxt, wedge: wedgeTxt })}
          </span>
          <span class="l-en">
            {@html t(COPY.employerCostOne, "en", { net: netTxt, wedge: wedgeTxt })}
          </span>
        {:else if costOnly}
          <span class="l-bg">
            {@html t(
              costCase === "range" ? COPY.employerCostRange : COPY.employerCostNoSector,
              "bg",
              {
                net: netTxt,
                wedgeLow: wedgeLowTxt,
                wedgeHigh: wedgeHighTxt,
                zLow: zLowTxt,
                zHigh: zHighTxt,
                costHigh: costHighTxt,
                sector: label(spaced(sectorNames.bg)),
              }
            )}
          </span>
          <span class="l-en">
            {@html t(
              costCase === "range" ? COPY.employerCostRange : COPY.employerCostNoSector,
              "en",
              {
                net: netTxt,
                wedgeLow: wedgeLowTxt,
                wedgeHigh: wedgeHighTxt,
                zLow: zLowTxt,
                zHigh: zHighTxt,
                costHigh: costHighTxt,
                sector: label(spaced(sectorNames.en)),
              }
            )}
          </span>
        {:else}
          <span class="l-bg">
            {@html t(COPY.employerCostHousehold, "bg", {
              net: netTxt,
              wedge: wedgeTxt,
              cap: capTxt,
            })}
          </span>
          <span class="l-en">
            {@html t(COPY.employerCostHousehold, "en", {
              net: netTxt,
              wedge: wedgeTxt,
              cap: capTxt,
            })}
          </span>
          <ul class="cost-earners">
            {#each cost.earners as e (e.index)}
              <li>
                <span class="l-bg">
                  {@html t(COPY.employerCostEarnerLine, "bg", {
                    n: fmt0(e.ordinal),
                    cost: fmt0(e.labourCostLow),
                    net: fmt0(e.net),
                    wedge: fmt(e.wedgePctLow),
                    cap: e.overCap ? COPY.wedgeEarnerOverCap.bg : "",
                  })}
                </span>
                <span class="l-en">
                  {@html t(COPY.employerCostEarnerLine, "en", {
                    n: fmt0(e.ordinal),
                    cost: fmt0(e.labourCostLow),
                    net: fmt0(e.net),
                    wedge: fmt(e.wedgePctLow),
                    cap: e.overCap ? COPY.wedgeEarnerOverCap.en : "",
                  })}
                </span>
              </li>
            {/each}
          </ul>
        {/if}

        <!-- The partition, drawn. `$lib/LabourCostChart.svelte` and never
             `WedgeChart` with another series — the two may mark the same ceiling
             and may not share an axis, for the reason that component states. -->
        <LabourCostChart {cost} markers={cost.earners} />

        <p class="cost-assumes">
          <span class="l-bg">{COPY.employerCostAssumes.bg}</span>
          <span class="l-en">{COPY.employerCostAssumes.en}</span>
        </p>
      </div>
    </details>
  {/if}

  <p class="more-link">
    <a class="l-bg" href={langHref("/salary/", "bg")}>{COPY.salFromCalcK.bg} →</a>
    <a class="l-en" href={langHref("/salary/", "en")}>{COPY.salFromCalcK.en} →</a>
  </p>
</div>

<style>
  /* Closed, the ways to open something sit side by side; open, each has the
     whole row. */
  .wedge-row :global(> details:not([open])) {
    display: inline-block;
    margin-right: 8px;
  }
  .split {
    display: flex;
    gap: 2px;
    height: 22px;
    margin-top: 12px;
    border-radius: 4px;
    overflow: hidden;
  }
  .split > span {
    flex: 1 1 0;
    min-width: 3px;
  }
  .split .net,
  .split-key .net {
    background: var(--real);
  }
  .split .insurance,
  .split-key .insurance {
    background: var(--muted);
  }
  .split .tax,
  .split-key .tax {
    background: var(--line);
  }
  .split-key {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 18px;
    margin: 8px 0 12px;
    padding: 0;
    list-style: none;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .split-key li {
    white-space: nowrap;
  }
  .split-key i {
    display: inline-block;
    width: 9px;
    height: 9px;
    margin-right: 3px;
    border-radius: 2px;
  }
  .split-key b {
    font-weight: 600;
    color: var(--ink);
  }
  .earner-head {
    margin-top: 10px;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  /* No `display` on the links: they are .l-bg/.l-en. */
  .more-link {
    margin: 12px 0 0;
    font-size: var(--fs-small);
  }
  /* One line an income, unbulleted: the parts of a total, not findings. */
  .wedge-earners,
  .cost-earners {
    margin: 7px 0 0;
    padding: 0 0 0 10px;
    border-left: 1px solid var(--line-2);
    list-style: none;
  }
  /* The two assumptions the payslip drawer already states, restated where the
     employer's figures are because they bind that block identically and a
     reader who opened only this one has not seen them. */
  .cost-assumes {
    margin: 8px 0 0;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  /* The cost, set like the row's own headline rather than like body copy —
     baseline-aligned with its caption so the euro figure reads as the answer
     and the caption as its unit. */
  .cost-head {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 4px 8px;
    margin-bottom: 6px;
  }
  /* One step below the row's own 22,4% and in the same face: this is the
     answer inside a disclosure, not a second headline competing with the
     card's. */
  .cost-head-v {
    font-size: var(--fs-strong);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.01em;
    color: var(--ink);
  }
  .cost-head-k {
    font-size: var(--fs-small);
    color: var(--muted);
  }
</style>
