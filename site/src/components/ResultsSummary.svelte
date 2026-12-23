<script>
  /**
   * The answer: what the same life costs a month more, the rate behind it, and
   * whose basket and whose pay the two stand on.
   *
   * **The euro leads and the per cent follows.** A reader can hold «63 € на
   * месец»; «6,0%» is what it is worked out from. Each is said once.
   *
   * **The comparison is gated on `calc.basketIsOwn`, and the arithmetic is
   * why.** Every visitor arrives on the official basket, so until a row moves
   * `pi` and `average` are one number: two bars of identical width and a verdict
   * over them would be claims about a comparison nobody has made.
   *
   * `aria-live` is scoped to the amount and NOT to the card: announcing every
   * number in it on every slider tick makes the calculator unusable with a
   * screen reader.
   */
  import { lang } from "../lib/stores.js";
  import {
    euro,
    httpUrl,
    number,
    integer,
    periodLong,
    periodMonths,
    yearText,
  } from "../lib/format.js";
  import { COPY, t } from "../lib/content.js";
  import { barCeiling } from "../lib/view/share.js";
  import { costLine, ratesPrintApart } from "../lib/view/results.js";
  import { EURO_BASE_YEAR } from "../lib/view/basket.js";
  import { jumpTo } from "./JumpTo.svelte";

  /** @type {{ calc: import("../lib/calculator.svelte.js").Calculator }} */
  const { calc } = $props();

  // The value both bars are drawn against, from `view/share.js` and not written
  // into the two `style=` expressions: the share image draws the same pair, and
  // a scale computed in a template is a scale no test can reach.
  const ceiling = $derived(
    barCeiling({ piPct: calc.pi, officialPct: calc.average.pct, anchor: calc.anchor })
  );

  const fmt = (x, d = 1) => number(x, d, $lang);
  const fmt0 = (x) => integer(x, $lang);

  const cost = $derived(
    calc.householdNet > 0 ? costLine({ ratePct: calc.pi, extraEur: calc.extra }) : null
  );
  const COST_WORDS = { up: COPY.costUp, down: COPY.costDown, flat: COPY.costFlat };

  // The two months the figure lies between, off the payload in every window: a
  // reader who screenshots the figure takes them with it (P3).
  const windowEnds = $derived(
    calc.anchor === "y1"
      ? { from: calc.basketPrevPeriod, to: calc.basketRefPeriod }
      : calc.anchorKind === "euro" && calc.euroWindow
        ? calc.euroWindow
        : { from: `${calc.anchor}-12`, to: calc.idxLatestYearLabel }
  );

  // The colour follows the basket-vs-average GAP, not the level: a high but
  // typical basket is not painted as a loss. The bar's fill takes the same.
  const VERDICT = {
    dearer: { words: COPY.verdictDearer, ink: "var(--erode)", fill: "var(--erode)" },
    cheaper: { words: COPY.verdictCheaper, ink: "var(--real-ink)", fill: "var(--real)" },
    close: { words: COPY.verdictSame, ink: "var(--ink)", fill: "var(--real)" },
  };
  const verdict = $derived(VERDICT[calc.verdict]);

  // The four non-official chips are hand-made illustrations, not survey data,
  // and a derived figure inherits the obligation to name its source where the
  // NUMBER is read (docs/principles.md P3).
  const PRESET_LABEL = {
    driver: COPY.presetDriver,
    family: COPY.presetFamily,
    noCar: COPY.presetNoCar,
    pensioner: COPY.presetPensioner,
  };
  const presetLabel = $derived(PRESET_LABEL[calc.activePreset] ?? null);

  // The route from the average basket's rate to the paragraph saying why the
  // strip up top is at another month. Two steps, because the destination is inside a
  // closed `<details>` and not every browser opens one for a fragment. No
  // focus(): this takes the reader somewhere to read, not to answer.
  function openReconciliation() {
    const band = document.querySelector(".explain-band details.explain");
    if (band) band.open = true;
    document.getElementById("official-figure")?.scrollIntoView({ block: "center" });
  }
</script>

<!-- Whose pay it is, before its figure, as every other calculator says it. -->
{#if cost && !calc.earnersDirty}
  <p class="r-eg">
    <span class="l-bg">{t(COPY.costEg, "bg", { s: fmt0(calc.householdNet) })}</span>
    <span class="l-en">{t(COPY.costEg, "en", { s: fmt0(calc.householdNet) })}</span>
  </p>
{/if}
<div class="r-cost" aria-live="polite" aria-atomic="true">
  {#if cost}
    {#if cost.dir !== "flat"}
      <b class="r-eur">≈ {euro(cost.eur, $lang)}</b>
    {/if}
    <p class="r-said" class:alone={cost.dir === "flat"}>
      <span class="l-bg">{COST_WORDS[cost.dir].bg}</span>
      <span class="l-en">{COST_WORDS[cost.dir].en}</span>
    </p>
  {/if}
</div>
{#if cost && calc.earnersDirty}
  <p class="r-pay">
    <span class="l-bg">{t(COPY.costOnPay, "bg", { s: fmt0(calc.householdNet) })}</span>
    <span class="l-en">{t(COPY.costOnPay, "en", { s: fmt0(calc.householdNet) })}</span>
  </p>
{:else}
  {@const words = cost ? COPY.costExample : COPY.costNoPay}
  {@const args = (l) => ({
    s: fmt0(calc.householdNet),
    p: periodMonths(calc.salaryAnchorPeriod, l),
  })}
  <p class="r-pay example">
    <span class="l-bg">{t(words, "bg", args("bg"))}</span>
    <span class="l-en">{t(words, "en", args("en"))}</span>
    <button type="button" class="tap" data-jump="inSalary" onclick={() => jumpTo("inSalary")}>
      <span class="l-bg">{COPY.startingSalaryCta.bg}</span>
      <span class="l-en">{COPY.startingSalaryCta.en}</span>
    </button>
  </p>
{/if}

<!-- **The window stays beside the figure it governs**, and closes its sentence:
     every figure on this card is a different number under a different one. After
     the euro and not before it, because on a phone a control the reader has not
     asked for yet stood between their pay and the answer to it. -->
<div class="m-window">
  <!-- The option text is the visible label, so the accessible name is the
       question it answers. -->
  <select
    id="inAnchor"
    aria-label={t(COPY.anchor, $lang)}
    value={calc.anchor === "y1" ? "y1" : String(calc.anchor)}
    onchange={calc.onAnchorChange}
  >
    <option value="y1">{t(COPY.winY1, $lang)}</option>
    <!-- Second: it is the window a reader arrives asking about. -->
    {#if calc.euroWindow}
      <option value={String(EURO_BASE_YEAR)}>{t(COPY.winEuro, $lang)}</option>
    {/if}
    {#each calc.anchorYears as y (y)}
      <option value={String(y)}>{t(COPY.winYear, $lang, { y: yearText(y) })}</option>
    {/each}
  </select>
  <p class="when">
    <span class="l-bg">
      {periodLong(windowEnds.from, "bg")} – {periodLong(windowEnds.to, "bg")}
    </span>
    <span class="l-en">
      {periodLong(windowEnds.from, "en")} – {periodLong(windowEnds.to, "en")}
    </span>
  </p>
</div>

<div class="r-rate">
  <h2>
    <span class="l-bg">{COPY.rateCap.bg}</span>
    <span class="l-en">{COPY.rateCap.en}</span>
  </h2>
  <div class="vbars">
    {#if calc.basketIsOwn}
      <div>
        <div class="gm">
          <span class="lab r-lbl">
            <span class="l-bg">{COPY.yourBasket.bg}</span>
            <span class="l-en">{COPY.yourBasket.en}</span>
          </span>
          <span class="val" class:beside={calc.average.url}>
            <span class="num r-big mono" style="color: {verdict.ink}">{fmt(calc.pi)}%</span>
          </span>
        </div>
        <div class="track">
          <div
            class="fill"
            style="width:{Math.max(2, (100 * calc.pi) / ceiling)}%;background: {verdict.fill}"
          ></div>
        </div>
      </div>
    {/if}
    <div>
      <div class="gm">
        <span class="lab" class:r-lbl={!calc.basketIsOwn}>
          <span class="l-bg">{COPY.averageBasket.bg}</span>
          <span class="l-en">{COPY.averageBasket.en}</span>
        </span>
        <span class="val">
          <span class="num mono" class:r-big={!calc.basketIsOwn}>{fmt(calc.average.pct)}%</span>
          {#if calc.average.url}
            <a
              class="vlink tap"
              href={httpUrl(calc.average.url)}
              target="_blank"
              rel="noopener"
              aria-label={t(COPY.detailEstatK, $lang, { d: COPY.averageBasket[$lang] })}
            >
              <span class="src-mark"></span>
            </a>
          {/if}
        </span>
      </div>
      <!-- One bar alone is a length with nothing to compare it to. -->
      {#if calc.basketIsOwn}
        <div class="track">
          <div
            class="fill"
            style="width:{(100 * calc.average.pct) / ceiling}%;background: var(--muted)"
          ></div>
        </div>
      {/if}
    </div>
  </div>
  <!-- What the bars cannot say: which is bigger, and whether the gap is worth
       calling one. No figure in it, since both are a line above. -->
  {#if calc.basketIsOwn}
    <p class="m-verdict">
      <span class="l-bg">{verdict.words.bg}</span>
      <span class="l-en">{verdict.words.en}</span>
    </p>
  {/if}
  {#if presetLabel || !calc.basketIsOwn}
    <p class="m-preset-note">
      {#if presetLabel}
        <span class="l-bg">{t(COPY.presetActive, "bg", { p: presetLabel.bg })}</span>
        <span class="l-en">{t(COPY.presetActive, "en", { p: presetLabel.en })}</span>
      {:else}
        <span class="l-bg">{COPY.officialBasketActive.bg}</span>
        <span class="l-en">{COPY.officialBasketActive.en}</span>
      {/if}
      <!-- From the average basket to the ready-made ones, and from one of those
           to the rows it filled in. -->
      <button
        type="button"
        class="tap"
        data-jump={presetLabel ? "fit" : "basket"}
        onclick={() => jumpTo(presetLabel ? "fit" : "basket", "start")}
      >
        <span class="l-bg">{COPY.officialBasketCta.bg}</span>
        <span class="l-en">{COPY.officialBasketCta.en}</span>
      </button>
    </p>
  {/if}

  <!-- What the index cannot say, beside the figure it would be read into. -->
  {#if calc.anchorKind === "euro"}
    <p class="m-gap-note">
      <span class="l-bg">{COPY.anchorEuroHint.bg}</span>
      <span class="l-en">{COPY.anchorEuroHint.en}</span>
    </p>
  {:else if calc.anchor === "y1" && ratesPrintApart(calc.headline, calc.average.pct)}
    <p class="m-gap-route">
      <button type="button" class="tap" onclick={openReconciliation}>
        <span class="l-bg">{COPY.explainGapRoute.bg}</span>
        <span class="l-en">{COPY.explainGapRoute.en}</span>
      </button>
    </p>
  {/if}
</div>

<style>
  /* `card.css` draws the control; here it is the last words of the answer, so
     it is the card's own line and not a field in a form. */
  .m-window {
    margin-top: 14px;
  }
  .m-window select {
    font-family: var(--sans);
    font-weight: 600;
  }
  .when {
    margin: 5px 0 0;
    font-size: var(--fs-small);
    color: var(--muted);
  }

  /* The loudest thing on the page, at both sizes. */
  .r-eur {
    display: block;
    font-size: var(--fs-hero);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
    line-height: 1;
    color: var(--ink);
    white-space: nowrap;
  }
  .r-said {
    margin: 6px 0 0;
    font-size: var(--fs-h3);
    line-height: 1.25;
    color: var(--ink);
  }
  .r-said.alone {
    font-family: var(--serif);
    font-size: var(--fs-h2);
    font-weight: 700;
  }
  .r-eg {
    margin: 0;
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }
  .r-pay {
    margin: 8px 0 0;
    font-size: var(--fs-small);
    line-height: 1.45;
    color: var(--ink-2);
  }

  .r-rate {
    margin-top: 16px;
    padding-top: 14px;
    border-top: 1px solid var(--line);
  }
  .r-rate h2 {
    margin: 0 0 8px;
  }
  .vbars {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .vbars .gm {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    column-gap: 8px;
  }
  .vbars .lab {
    font-size: var(--fs-body);
    color: var(--ink-2);
    /* Below this much of the name the figure takes a line of its own, where at
       200% text a name beside it broke inside its words. */
    flex: 1 1 7em;
    min-width: 0;
  }
  .vbars .val {
    margin-left: auto;
    display: flex;
    align-items: baseline;
  }
  /* The reader's own rate has no table to open, and keeps the column of the one
     under it that has. */
  .vbars .beside {
    padding-right: 44px;
  }
  .vbars .num {
    font-weight: 600;
    letter-spacing: -0.02em;
  }
  .vbars .r-big {
    font-size: var(--fs-h2);
    line-height: 1.1;
  }
  .vbars .track {
    position: relative;
    height: 8px;
    background: var(--track);
    border-radius: 2px;
    margin-top: 5px;
  }
  .vbars .fill {
    position: absolute;
    left: 0;
    top: 0;
    height: 100%;
    border-radius: 2px;
    transition: width 0.25s;
  }
  .m-verdict {
    margin: 10px 0 0;
    font-size: var(--fs-lead);
    font-weight: 600;
    line-height: 1.35;
  }
  .m-preset-note,
  .m-gap-route,
  .m-gap-note {
    margin: 8px 0 0;
    font-size: var(--fs-small);
    line-height: 1.45;
    color: var(--ink-2);
  }
  /* The routes read as links in the sentence and not as calls to action: a
     filled button here would out-shout the figure above it. */
  .m-preset-note button,
  .m-gap-route button,
  .r-pay button {
    display: inline;
    margin: 0;
    padding: 0;
    font: inherit;
    color: var(--real-ink);
    background: none;
    border: 0;
    border-bottom: 1px solid var(--real);
    cursor: pointer;
  }
  .m-preset-note button:hover,
  .m-gap-route button:hover,
  .r-pay button:hover {
    color: var(--ink);
    border-bottom-color: var(--ink);
  }
</style>
