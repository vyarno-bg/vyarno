<!--
  What share of a Bulgarian gross salary is deducted, drawn across the income
  range: the system's own curve, with nobody standing on it. A personal
  effective rate inverts to the salary above the ceiling (P2).

  The finding is the shape — the effective rate PEAKS at the social-insurance
  ceiling and falls above it — so this is inline SVG with no chart library and
  no third-party request, and the CSP the privacy notice depends on is
  untouched. Every number arrives decided: `mirror.js#bgTaxWedge` samples the
  curve and this only maps those numbers onto a plot box.
-->
<script>
  import { lang } from "$lib/stores.js";
  import { COPY, t } from "$lib/content.js";
  import { euro, number, integer } from "$lib/format.js";
  import { bandsOf, readout } from "$lib/readout.js";

  const {
    /** `points`, `capGross`, `peakEffectivePct`, `marginalAbovePct` — the
        curve as `mirror.js#bgTaxWedge` returns it. */
    wedge,
    /** The readout's hint, from a page that prints the curve's numbers as a
        table under it, which `readout.js` promises of every figure it shows. */
    read = "",
  } = $props();

  const fmt = (x, d = 1) => number(x, d, $lang);
  const fmt0 = (x) => integer(x, $lang);
  const money = (x, d = 0) => euro(x, $lang, d);

  // SVG geometry for the curve. Pure presentation: the numbers are already
  // decided by `wedge`, this only maps them onto the plot box.
  //
  // The two series are the SAME measure on two bases, and below the ceiling
  // they are the same number — so drawn as two lines the marginal one is
  // invisible for a third of the chart, hidden under the effective one, and
  // its key looked like an empty swatch. The marginal rate is therefore an
  // AREA (a wash under its step) and the effective rate a line on top of it:
  // where they coincide the line IS the top of the wash, and above the
  // ceiling a gap opens between them, which is the whole finding.
  const WEDGE_W = 320,
    WEDGE_H = 132;
  const WEDGE_PAD_X = 7,
    WEDGE_PAD_T = 16,
    WEDGE_PAD_B = 22;
  const WEDGE_BASE = WEDGE_H - WEDGE_PAD_B;
  const wedgeMaxGross = $derived(wedge.points.at(-1)?.gross || 1);
  function wedgeX(gross) {
    return WEDGE_PAD_X + (gross / wedgeMaxGross) * (WEDGE_W - 2 * WEDGE_PAD_X);
  }
  // The highest rate drawn, with a tenth of the plot over it for its own label.
  // Read off the points, so rates that rise are drawn and never cut at the top.
  const wedgeTop = $derived(
    1.1 * Math.max(0, ...wedge.points.flatMap((p) => [p.effectivePct, p.marginalPct])) || 1
  );
  function wedgeY(pct) {
    return WEDGE_BASE - (pct / wedgeTop) * (WEDGE_BASE - WEDGE_PAD_T);
  }
  const wedgePath = $derived(
    wedge.points
      .map(
        (p, i) =>
          `${i ? "L" : "M"}${wedgeX(p.gross).toFixed(1)},${wedgeY(p.effectivePct).toFixed(1)}`
      )
      .join(" ")
  );
  // The line's value where the frame cuts it. The curve is still falling
  // there, so without this number the eye finishes the curve on the nearest
  // one below it, the wash's, and reads a landing the line never makes.
  const wedgeEndEffectivePct = $derived(wedge.points.at(-1)?.effectivePct ?? 0);
  // Closed back down to the baseline, so the marginal step reads as a filled
  // band rather than a line that spends a third of the plot underneath the
  // effective one. A rate holds until the next one starts, so the fall at the
  // ceiling is upright: joined point to point it began a sample too early.
  const wedgeMarginalArea = $derived.by(() => {
    if (!wedge.points.length) return "";
    const at = (gross) => wedgeX(gross).toFixed(1);
    const steps = wedge.points.map(
      (p, i) =>
        `H${at(p.gross)} V${wedgeY(p.marginalPct).toFixed(1)}` +
        (i === wedge.points.length - 1 ? ` V${WEDGE_BASE} Z` : "")
    );
    return `M${at(wedge.points[0].gross)},${WEDGE_BASE} ${steps.join(" ")}`;
  });

  // One sampled pay at a time, for the readout and for a pointer's tooltip.
  const places = $derived(wedge.points.map((p) => wedgeX(p.gross) / WEDGE_W));
  const figures = (p) =>
    `${t(COPY.howColEffective, $lang)} ${fmt(p.effectivePct)}% · ` +
    `${t(COPY.howColMarginal, $lang)} ${fmt(p.marginalPct)}%`;
  const reads = $derived({
    n: wedge.points.length,
    places,
    hint: read,
    text: (i) => `${money(wedge.points[i].gross)} · ${figures(wedge.points[i])}`,
  });
  const readable = (node, params) => (read ? readout(node, params) : {});
</script>

<!-- Inline SVG, no chart library and no third-party script: the
     CSP the privacy notice depends on stays intact. -->
<div class="plot" use:readable={reads}>
  <svg
    class="wedge pane"
    viewBox="0 0 {WEDGE_W} {WEDGE_H}"
    role="img"
    aria-label={`${
      $lang === "bg"
        ? `Колко се удържа от цялата заплата и колко от всяко евро увеличение, според брутната заплата; осигуровки се плащат до ${fmt0(wedge.capGross)} евро на месец`
        : `How much is taken from the whole salary and how much from a raise, by gross pay; contributions are paid up to €${fmt0(wedge.capGross)} a month`
    }. ${t(COPY.wedgeChartFigures, $lang, {
      peak: fmt(wedge.peakEffectivePct),
      mar: fmt(wedge.marginalAbovePct),
      end: fmt(wedgeEndEffectivePct),
      max: money(wedgeMaxGross),
    })}`}
  >
    <!-- Marks first, chrome on top of nothing: the wash is the
       marginal rate, the line is the effective rate. -->
    <path class="wedge-marginal" d={wedgeMarginalArea} />
    <line
      class="wedge-base"
      x1={wedgeX(0)}
      y1={WEDGE_BASE}
      x2={wedgeX(wedgeMaxGross)}
      y2={WEDGE_BASE}
    />
    <!-- The ceiling is a threshold, not a gridline, so it is the
       one dashed rule on the plot. -->
    <line
      class="wedge-cap"
      x1={wedgeX(wedge.capGross)}
      y1={WEDGE_PAD_T - 6}
      x2={wedgeX(wedge.capGross)}
      y2={WEDGE_BASE}
    />
    <path class="wedge-effective" d={wedgePath} />
    <!-- P3: a chart axis is a number. Every level, the line's own value at
       the frame edge and the ceiling are labelled from `wedge`, never
       written in.

       WHERE a label sits is what says WHICH series it belongs to. The two
       series share one hue on purpose, so colour cannot do it: a label
       riding above the line belongs to the line, a label inside the wash
       belongs to the wash. **Keep the marginal label inside the wash.** Over
       it, it sits just under the line's right-hand end and reads as the value
       the line falls to, which the line only approaches. -->
    <text class="wedge-lbl" x={WEDGE_PAD_X + 2} y={wedgeY(wedge.peakEffectivePct) - 6}>
      {fmt(wedge.peakEffectivePct)}%
    </text>
    <text
      class="wedge-lbl"
      x={WEDGE_W - WEDGE_PAD_X}
      y={wedgeY(wedgeEndEffectivePct) - 6}
      text-anchor="end"
    >
      {fmt(wedgeEndEffectivePct)}%
    </text>
    <text
      class="wedge-lbl"
      x={WEDGE_W - WEDGE_PAD_X}
      y={(wedgeY(wedge.marginalAbovePct) + WEDGE_BASE) / 2}
      dominant-baseline="middle"
      text-anchor="end"
    >
      {fmt(wedge.marginalAbovePct)}%
    </text>
    <text class="wedge-lbl" x={wedgeX(wedge.capGross) + 5} y={WEDGE_BASE + 13}>
      {money(wedge.capGross)}
    </text>
    <!-- The frame's right edge, so the line's value there reads as "at this
       salary" rather than "in the end". -->
    <text class="wedge-lbl" x={WEDGE_W - WEDGE_PAD_X} y={WEDGE_BASE + 13} text-anchor="end">
      {money(wedgeMaxGross)}
    </text>
    {#if read}
      {#each bandsOf(places) as [from, to], i (wedge.points[i].gross)}
        <rect
          class="plot-hit"
          x={from * WEDGE_W}
          y="0"
          width={(to - from) * WEDGE_W}
          height={WEDGE_H}
        >
          <title>{money(wedge.points[i].gross)}: {figures(wedge.points[i])}</title>
        </rect>
      {/each}
    {/if}
  </svg>
</div>
<div class="wedge-key">
  <span class="wk e">
    <span class="l-bg">{COPY.wedgeAxisEff.bg}</span><span class="l-en">{COPY.wedgeAxisEff.en}</span>
  </span>
  <span class="wk m">
    <span class="l-bg">{COPY.wedgeAxisMar.bg}</span><span class="l-en">{COPY.wedgeAxisMar.en}</span>
  </span>
  <span class="wk c">
    <span class="l-bg">{COPY.wedgeAxisCap.bg}</span><span class="l-en">{COPY.wedgeAxisCap.en}</span>
  </span>
</div>

<style>
  /* The tax-wedge curve. Inline SVG, no chart library and no third-party
     script, so the CSP the privacy notice depends on is untouched. Colours
     come from the token set so both themes work. */
  .wedge {
    display: block;
    width: 100%;
    height: auto;
    margin-top: 10px;
    overflow: visible;
  }
  /* What the readout is placed against, and no grid: the plot has no axis
     column of its own, its labels are drawn inside it. */
  .plot {
    display: block;
    position: relative;
  }
  /* One hue, two forms. Both series measure the same thing — what is
     deducted — so they take the palette's one colour for money leaving you
     (`--erode`, as everywhere else on the page) and are told apart by FORM,
     not by a second hue: a wash for the marginal rate, a line for the
     effective one. That also means the pair survives colour-blindness and
     greyscale, which two hues at this size would not. */
  .wedge path {
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .wedge-effective {
    fill: none;
    stroke: var(--erode);
    stroke-width: 2;
  }
  .wedge-marginal {
    fill: var(--erode-soft);
    stroke: none;
  }
  .wedge-base {
    stroke: var(--line);
    stroke-width: 1;
  }
  .wedge-cap {
    stroke: var(--muted);
    stroke-width: 1;
    stroke-dasharray: 3 3;
  }
  .wedge-lbl {
    font-size: var(--fs-micro);
    fill: var(--muted);
    font-family: var(--mono);
  }
  .wedge-key {
    display: flex;
    flex-wrap: wrap;
    gap: 5px 16px;
    margin-top: 7px;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .wedge-key .wk {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  /* Each swatch is the mark it stands for, at the size it is drawn: a 2px
     line, a filled wash block, a dashed vertical rule. A zero-height element
     carrying a border renders the dashed and hairline ones as blank space,
     and the legend then names a series the reader cannot find. */
  .wedge-key .wk::before {
    content: "";
    flex: none;
    border-radius: 1px;
  }
  .wedge-key .e::before {
    width: 16px;
    height: 2px;
    background: var(--erode);
  }
  .wedge-key .m::before {
    width: 16px;
    height: 10px;
    background: var(--erode-soft);
    box-shadow: inset 0 0 0 1px var(--erode-soft);
  }
  .wedge-key .c::before {
    width: 0;
    height: 12px;
    border-left: 1px dashed var(--muted);
    border-radius: 0;
  }
</style>
