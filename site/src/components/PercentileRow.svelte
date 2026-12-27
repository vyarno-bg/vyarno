<script>
  /**
   * Where the reader's pay stands: among everybody's, then against the average
   * for their own област and their own sector.
   *
   * **Neither average is painted.** `--real` and `--erode` say a figure beat or
   * lost to a reference, and a distance from an average has no good end: with a
   * few high salaries pulling it up, most people are under it (P6).
   */
  import { lang } from "../lib/stores.js";
  import {
    integer,
    label,
    period,
    periodMonths,
    httpUrl,
    safeText,
    spaced,
  } from "../lib/format.js";
  import { COPY, t } from "../lib/content.js";
  import PayrollNote from "../lib/PayrollNote.svelte";
  import JumpTo from "./JumpTo.svelte";
  import RegionPicker from "./RegionPicker.svelte";

  /**
   * @type {{
   *   calc: import("../lib/calculator.svelte.js").Calculator,
   *   regionChoices?: Array<{code: string, name: string, coverage: string}>,
   *   aloud?: boolean,
   * }}
   */
  const { calc, regionChoices = [], aloud = false } = $props();

  const fmt0 = (x) => integer(x, $lang);

  // «Пред 34 от 100» is a ranking OF THE READER, in the second
  // person, so it waits for a pay of theirs (P7) and says the country's middle
  // in the meantime. One position per earner: the rungs are individual
  // earnings, and a household total read off them ranks nobody.
  // The ladder is of people in work, so a pension has no place on it.
  const ranked = $derived(calc.earnersDirty && !calc.onPension);
  const answered = $derived(ranked && calc.ranks.length > 0);
  // A RANGE where there are several incomes, because no single figure is true of
  // all of them.
  const cornerText = $derived.by(() => {
    if (!answered) return "—";
    const { low, high } = calc.rankRange;
    return t(COPY.pctCorner, $lang, { r: low === high ? low : `${low}–${high}` });
  });

  const topOne = $derived(answered && calc.rankRange.high === 1);

  const GAP = { above: COPY.gapAbove, below: COPY.gapBelow, equal: COPY.gapEqual };
</script>

{#snippet gaps(list)}
  {#if ranked}
    {#each list as gap (gap.index)}
      <span class="l-bg">
        {@html t(GAP[gap.direction], "bg", {
          who: calc.hasHousehold ? t(COPY.earnerLabel, "bg", { n: gap.ordinal }) : COPY.gapYours.bg,
          n: fmt0(gap.magnitudePct),
        })}
      </span>
      <span class="l-en">
        {@html t(GAP[gap.direction], "en", {
          who: calc.hasHousehold ? t(COPY.earnerLabel, "en", { n: gap.ordinal }) : COPY.gapYours.en,
          n: fmt0(gap.magnitudePct),
        })}
      </span>
    {/each}
  {/if}
{/snippet}

<div class="r-row">
  <div aria-live={aloud ? "polite" : "off"}>
    {#if answered}
      <p class="lead-money">
        <b>{cornerText}</b>
        <span class="l-bg">{t(topOne ? COPY.pctKOne : COPY.pctK, "bg")}</span>
        <span class="l-en">{t(topOne ? COPY.pctKOne : COPY.pctK, "en")}</span>
      </p>
    {/if}
  </div>
  {#if answered}
    <!-- The rungs are gross figures turned into net ones, so a rank is a
         payroll figure and owes the same line the payslip does. -->
    <!-- The day a law starts is said by the pay card where that shows what a
         gross leaves in hand; everywhere else these are the first sums it moves. -->
    <PayrollNote
      note={calc.payBasis === "gross" ? { lag: calc.payrollNote.lag } : calc.payrollNote}
    />
    {#if calc.hasHousehold}
      <!-- What makes the figure above a range, so it stays with it. -->
      <div class="rr-t">
        <span class="l-bg">{COPY.pctHouseholdNote.bg}</span>
        <span class="l-en">{COPY.pctHouseholdNote.en}</span>
      </div>
      <details class="rr-more">
        <summary class="disclose">
          <span class="dc-caret" aria-hidden="true">›</span>
          <span class="l-bg">{COPY.discloseByEarner.bg}</span>
          <span class="l-en">{COPY.discloseByEarner.en}</span>
        </summary>
        <div class="rr-more-body">
          {#each calc.ranks as r (r.index)}
            <div class="rr-t">
              <span class="l-bg">
                {@html t(COPY.pctEarnerLine, "bg", {
                  n: fmt0(r.ordinal),
                  s: fmt0(r.net),
                  r: fmt0(r.more),
                })}
              </span>
              <span class="l-en">
                {@html t(COPY.pctEarnerLine, "en", {
                  n: fmt0(r.ordinal),
                  s: fmt0(r.net),
                  r: fmt0(r.more),
                })}
              </span>
            </div>
          {/each}
          <div class="rr-t">
            <span class="l-bg">
              {@html t(COPY.pctMedian, "bg", { m: fmt0(calc.ladder[5] ?? 0) })}
            </span>
            <span class="l-en">
              {@html t(COPY.pctMedian, "en", { m: fmt0(calc.ladder[5] ?? 0) })}
            </span>
          </div>
        </div>
      </details>
    {:else}
      <div class="rr-t">
        <span class="l-bg">{@html t(COPY.pctMedian, "bg", { m: fmt0(calc.ladder[5] ?? 0) })}</span>
        <span class="l-en">{@html t(COPY.pctMedian, "en", { m: fmt0(calc.ladder[5] ?? 0) })}</span>
      </div>
    {/if}
    <!-- One marker per earner. Two people at the same rung draw two markers on
         the same spot, which is what the ladder says about them. -->
    <div class="pctbar" aria-hidden="true">
      {#each calc.ranks as r (r.index)}
        <span class="lead" style="width:{r.ahead}%"></span>
      {/each}
      {#each calc.ranks as r (r.index)}
        <span class="me" style="left:{r.ahead}%"></span>
      {/each}
    </div>
    <div class="pctends" aria-hidden="true">
      <span>
        <span class="l-bg">{COPY.pctBarLow.bg}</span><span class="l-en">{COPY.pctBarLow.en}</span>
      </span>
      <span>
        <span class="l-bg">{COPY.pctBarHigh.bg}</span><span class="l-en">{COPY.pctBarHigh.en}</span>
      </span>
    </div>
    <!-- Approximate, and the country's rather than their област's. Both change
         what the number MEANS, so neither folds. -->
    <div class="rr-note">
      <span class="l-bg">{COPY.pctCaveat.bg}</span>
      <span class="l-en">{COPY.pctCaveat.en}</span>
      <span class="l-bg">
        {@html COPY.pctSrc.bg
          .replace("{shapeUrl}", httpUrl(calc.salaryShapeUrl))
          .replace("{shapeYear}", period(calc.salaryShapeYear))
          .replace("{anchorUrl}", httpUrl(calc.salaryAnchorUrl.bg))
          .replace(
            "{anchorPeriod}",
            periodMonths(calc.salaryAnchorPeriod, "bg") +
              (calc.salaryAnchorIsPreliminary ? COPY.srcPrelim.bg : "")
          )}
      </span>
      <span class="l-en">
        {@html COPY.pctSrc.en
          .replace("{shapeUrl}", httpUrl(calc.salaryShapeUrl))
          .replace("{shapeYear}", period(calc.salaryShapeYear))
          .replace("{anchorUrl}", httpUrl(calc.salaryAnchorUrl.en))
          .replace(
            "{anchorPeriod}",
            periodMonths(calc.salaryAnchorPeriod, "en") +
              (calc.salaryAnchorIsPreliminary ? COPY.srcPrelim.en : "")
          )}
      </span>
    </div>
  {:else if calc.ladder.length === 0}
    <!-- No ladder to rank against. Asking for a salary here is a prompt no
         answer satisfies: the reader types one, and is asked again. -->
    <div class="rr-t">
      <span class="l-bg">{COPY.pctNoLadder.bg}</span>
      <span class="l-en">{COPY.pctNoLadder.en}</span>
    </div>
  {:else}
    <div class="rr-t">
      <span class="l-bg">{@html t(COPY.pctMedian, "bg", { m: fmt0(calc.ladder[5] ?? 0) })}</span>
      <span class="l-en">{@html t(COPY.pctMedian, "en", { m: fmt0(calc.ladder[5] ?? 0) })}</span>
      {#if !calc.onPension}
        <JumpTo to="inSalary">
          <span class="l-bg">{COPY.pctNoSalary.bg}</span>
          <span class="l-en">{COPY.pctNoSalary.en}</span>
        </JumpTo>
      {/if}
    </div>
  {/if}
</div>

<!-- Two published averages, each picked by the reader and never by us: a
     preselected област or sector is a claim about somebody who named neither
     (P7). The sentence says how wide each average is, so nobody reads the
     sector's as their own town's. -->
<div class="r-row where">
  <div class="f-row">
    {#if regionChoices.length > 0}
      <div class="field"><RegionPicker options={regionChoices} /></div>
    {/if}
    {#if calc.sectorOptions.length > 0}
      <div class="field sector">
        <label for="sector-pick">
          <span class="l-bg">{COPY.sectorLabel.bg}</span>
          <span class="l-en">{COPY.sectorLabel.en}</span>
        </label>
        <select
          id="sector-pick"
          value={calc.sectorKey}
          onchange={(e) => calc.setSector(e.currentTarget.value)}
        >
          <option value="">{t(COPY.sectorNone, $lang)}</option>
          {#each calc.sectorOptions as opt (opt.key)}
            <option value={opt.key}>{spaced($lang === "bg" ? opt.bg : opt.en)}</option>
          {/each}
        </select>
      </div>
    {/if}
  </div>

  {#if calc.regionChosen && calc.regionNet > 0}
    <p class="gap">
      <span class="l-bg">
        {@html t(COPY.regionAverage, "bg", {
          region: safeText(calc.regionNameBg),
          net: fmt0(calc.regionNet),
        })}
      </span>
      <span class="l-en">
        {@html t(COPY.regionAverage, "en", {
          region: safeText(calc.regionNameEn),
          net: fmt0(calc.regionNet),
        })}
      </span>
      {@render gaps(calc.regionGaps)}
    </p>
    <p class="rr-note src">
      <a class="l-bg" href={httpUrl(calc.regionMeanGrossUrl.bg)} target="_blank" rel="noopener">
        {t(COPY.averageSrc, "bg", {
          gross: fmt0(calc.regionMeanGrossEur),
          period: periodMonths(calc.regionWagePeriod, "bg"),
          prelim: calc.regionWageIsPreliminary ? t(COPY.srcPrelim, "bg") : "",
        })}
      </a>
      <a class="l-en" href={httpUrl(calc.regionMeanGrossUrl.en)} target="_blank" rel="noopener">
        {t(COPY.averageSrc, "en", {
          gross: fmt0(calc.regionMeanGrossEur),
          period: periodMonths(calc.regionWagePeriod, "en"),
          prelim: calc.regionWageIsPreliminary ? t(COPY.srcPrelim, "en") : "",
        })}
      </a>
    </p>
  {/if}

  {#if calc.sector}
    <p class="gap">
      <span class="l-bg">
        {@html t(COPY.sectorAverage, "bg", {
          sector: label(spaced(calc.sector.bgName)),
          net: fmt0(calc.sector.net),
        })}
      </span>
      <span class="l-en">
        {@html t(COPY.sectorAverage, "en", {
          sector: label(spaced(calc.sector.enName)),
          net: fmt0(calc.sector.net),
        })}
      </span>
      {@render gaps(calc.sector.gaps)}
    </p>
    <p class="rr-note src">
      <a class="l-bg" href={httpUrl(calc.sector.sourceUrlBg)} target="_blank" rel="noopener">
        {t(COPY.averageSrc, "bg", {
          gross: fmt0(calc.sector.gross),
          period: periodMonths(calc.sector.refPeriod, "bg"),
          prelim: calc.sector.isPreliminary ? t(COPY.srcPrelim, "bg") : "",
        })}
      </a>
      <a class="l-en" href={httpUrl(calc.sector.sourceUrl)} target="_blank" rel="noopener">
        {t(COPY.averageSrc, "en", {
          gross: fmt0(calc.sector.gross),
          period: periodMonths(calc.sector.refPeriod, "en"),
          prelim: calc.sector.isPreliminary ? t(COPY.srcPrelim, "en") : "",
        })}
      </a>
    </p>
  {/if}

  <!-- What an average is not, once for both, and gated on the skew it asserts:
       `mirror.js#meanRungPosition` reads the published middle under the
       published average, and where a later survey did not carry that this
       renders nothing. -->
  {#if (calc.regionChosen || calc.sector) && calc.averageFlatters?.meanAboveMedian}
    <p class="rr-note caveat">
      <span class="l-bg">{COPY.averageCaveat.bg}</span>
      <span class="l-en">{COPY.averageCaveat.en}</span>
    </p>
  {/if}

  <details class="rr-more">
    <summary class="disclose">
      <span class="dc-caret" aria-hidden="true">›</span>
      <span class="l-bg">{COPY.disclosePctHow.bg}</span>
      <span class="l-en">{COPY.disclosePctHow.en}</span>
    </summary>
    <div class="rr-more-body">
      {#if calc.ladder.length > 0}
        <p class="rr-note">
          <span class="l-bg">
            {t(COPY.pctMethod, "bg", { shapeYear: period(calc.salaryShapeYear) })}
          </span>
          <span class="l-en">
            {t(COPY.pctMethod, "en", { shapeYear: period(calc.salaryShapeYear) })}
          </span>
        </p>
      {/if}
      <p class="rr-note">
        <span class="l-bg">{COPY.sectorNoRank.bg}</span>
        <span class="l-en">{COPY.sectorNoRank.en}</span>
      </p>
      <p class="rr-note">
        <span class="l-bg">{COPY.sectorCoverage.bg}</span>
        <span class="l-en">{COPY.sectorCoverage.en}</span>
      </p>
    </div>
  </details>
</div>

<style>
  .pctbar {
    position: relative;
    height: 8px;
    background: var(--track);
    border-radius: 2px;
    margin-top: 9px;
  }
  .pctbar .lead {
    position: absolute;
    inset: 0 auto 0 0;
    border-radius: 2px;
    background: var(--real);
    opacity: 0.55;
  }
  .pctbar .me {
    position: absolute;
    top: 50%;
    transform: translate(-50%, -50%);
    width: 14px;
    height: 14px;
    border-radius: 100px;
    background: var(--real);
    border: 2.5px solid var(--surface);
    box-shadow: 0 0 0 1px var(--real);
    transition: left 0.25s;
  }
  /* What the two ends of the bar are, in words: a marker on an unnamed line is
     a picture of nothing. */
  .pctends {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    margin-top: 6px;
    font-size: var(--fs-fine);
    color: var(--muted);
  }
  .where .f-row {
    margin-bottom: 0;
  }
  .gap {
    margin: 12px 0 0;
    font-size: var(--fs-body);
    line-height: 1.45;
    color: var(--ink);
  }
  /* `:global`, because a `<b>` that arrived inside a COPY string carries no
     class of this component's. */
  .gap :global(b) {
    font-weight: 600;
  }
  .where .src {
    margin-top: 3px;
  }
  .caveat {
    margin: 10px 0 0;
  }
</style>
