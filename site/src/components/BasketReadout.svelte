<!--
  The answer, stuck to the top of a phone while the basket is under it: on one
  column the sliders are screens below the figure they move. Beside the answer
  card there is nothing to repeat, because the card itself stays in view
  (`card.css`), so a wide screen draws no strip. Prints the card's own euro and
  its two rates with the card's formatters. Not a live region, because the
  card's own already announces the change and two would read every drag twice.
-->
<script>
  import { lang } from "$lib/stores.js";
  import { euro, number, yearText } from "$lib/format.js";
  import { COPY, t } from "$lib/content.js";
  import { costLine } from "$lib/view/results.js";

  /**
   * @type {{
   *   calc: import("../lib/calculator.svelte.js").Calculator,
   *   children: import("svelte").Snippet,
   * }}
   */
  const { calc, children } = $props();

  const fmt = (x) => number(x, 1, $lang);
  // The window's name, by `view/basket.js#anchorKind`: a phrase over the strip
  // in full, the select's own words on its one line.
  const when = $derived(
    { y1: COPY.readoutY1, euro: COPY.readoutEuro, year: COPY.readoutSince }[calc.anchorKind]
  );
  const whenShort = $derived(
    { y1: COPY.anchorY1, euro: COPY.sinceEuro, year: COPY.readoutLineSince }[calc.anchorKind]
  );
  const cost = $derived(
    calc.householdNet > 0 ? costLine({ ratePct: calc.pi, extraEur: calc.extra }) : null
  );
  const mineInk = $derived(
    calc.nearOfficial ? "var(--ink)" : calc.dpi > 0 ? "var(--erode)" : "var(--real-ink)"
  );
  // The average bar's name, cut to a cell as the strip's other names are: past
  // a January re-weighting it is today's weights (`view/results.js#averageBasketSince`).
  const today = $derived(Boolean(calc.averageSince?.reweighted));
  const averageName = $derived(today ? COPY.readoutAverageToday : COPY.readoutAverage);
  const averageLine = $derived(today ? COPY.readoutAverageToday : COPY.readoutLineAverage);

  let zone = $state();
  let strip = $state();

  // What only a measurement knows. A strip over a fifth of the window (200%
  // text, a phone on its side) covers what it is there for, which is the
  // masthead's own rule: it drops to one line, and failing that it does not
  // stick. And whether it is stuck: `SiteHeader.svelte` stays off a phone
  // while it is. Read off the boxes on every scroll, because the line it sticks
  // to moves with the masthead.
  $effect(() => {
    const el = zone;
    const bar = strip;
    if (!el || !bar || typeof ResizeObserver === "undefined") return;
    const root = document.documentElement;
    const tall = () => bar.getBoundingClientRect().height;
    const fits = () => tall() <= innerHeight / 5;
    let clear = "";
    const place = () => {
      // Drawn on no wide screen, where the masthead is all there is to clear.
      if (tall() === 0) {
        el.style.removeProperty("--readout-clear");
        root.removeAttribute("data-pinned");
        clear = "";
        return;
      }
      const line = parseFloat(getComputedStyle(bar).top) || 0;
      const h = bar.dataset.fit === "loose" ? 0 : tall();
      const { top, bottom } = el.getBoundingClientRect();
      // The pixel's grace is for a jump to the heading, which lands rounded.
      const stuck = h > 0 && top < line + 1 && bottom > line;
      // Where a control or the basket's heading has to land to be seen.
      const now = `${Math.ceil(line + h)}px`;
      if (clear !== now) el.style.setProperty("--readout-clear", (clear = now));
      root.toggleAttribute("data-pinned", stuck);
    };
    const measure = () => {
      bar.dataset.fit = "full";
      if (!fits()) bar.dataset.fit = "line";
      if (!fits()) bar.dataset.fit = "loose";
      place();
    };
    const sizes = new ResizeObserver(measure);
    const moves = new ResizeObserver(place);
    sizes.observe(bar);
    moves.observe(el);
    addEventListener("resize", measure);
    addEventListener("scroll", place, { passive: true });
    return () => {
      sizes.disconnect();
      moves.disconnect();
      removeEventListener("resize", measure);
      removeEventListener("scroll", place);
      root.removeAttribute("data-pinned");
    };
  });
</script>

{#snippet line(l)}
  {t(whenShort, l, { y: yearText(calc.anchor) })}:
  {#if calc.basketIsOwn}
    <span class="pair">
      {COPY.readoutLineMine[l]}
      <b class="mono" style="color: {mineInk}">{number(calc.pi, 1, l)}%</b> ·
    </span>
    <span class="pair">
      {averageLine[l]} <b class="mono">{number(calc.off, 1, l)}%</b>
    </span>
  {:else}
    <span class="pair">
      {averageLine[l]} <b class="mono">{number(calc.pi, 1, l)}%</b>
    </span>
  {/if}
{/snippet}

<div class="pinzone" bind:this={zone}>
  <div class="readout" bind:this={strip}>
    <span class="when">
      <span class="l-bg">{t(when, "bg", { y: yearText(calc.anchor) })}</span>
      <span class="l-en">{t(when, "en", { y: yearText(calc.anchor) })}</span>
    </span>
    {#if cost && cost.dir !== "flat"}
      <span class="cell">
        <span class="fig eur mono">≈ {euro(cost.eur, $lang)}</span>
        <span class="lab">
          <span class="l-bg">{cost.dir === "up" ? COPY.readoutUp.bg : COPY.readoutDown.bg}</span>
          <span class="l-en">{cost.dir === "up" ? COPY.readoutUp.en : COPY.readoutDown.en}</span>
        </span>
      </span>
    {/if}
    {#if calc.basketIsOwn}
      <span class="cell">
        <span class="fig mine mono" style="color: {mineInk}">{fmt(calc.pi)}%</span>
        <span class="lab">
          <span class="l-bg">{COPY.yourBasket.bg}</span>
          <span class="l-en">{COPY.yourBasket.en}</span>
        </span>
      </span>
      <span class="cell">
        <span class="fig average mono">{fmt(calc.off)}%</span>
        <span class="lab">
          <span class="l-bg">{averageLine.bg}</span>
          <span class="l-en">{averageLine.en}</span>
        </span>
      </span>
    {:else}
      <!-- Before the first row moves the answer IS the average basket's, so
           one rate, under its name. -->
      <span class="cell">
        <span class="fig mine mono">{fmt(calc.pi)}%</span>
        <span class="lab">
          <span class="l-bg">{averageName.bg}</span>
          <span class="l-en">{averageName.en}</span>
        </span>
      </span>
    {/if}
    <!-- The same figures as one line of text, for the text size the strip in
         full is too tall at. -->
    <span class="line">
      <span class="l-bg">{@render line("bg")}</span>
      <span class="l-en">{@render line("en")}</span>
    </span>
  </div>
  {@render children()}
</div>

<style>
  /* Bled to the card's edges so that stuck it reads as the card's own top
     rather than a box floating in it. `--control-line` underneath for the
     masthead's reason: rows slide under this edge. Below the masthead in the
     stack, so a bar brought back by keyboard focus is drawn over it. */
  .readout {
    display: none;
  }
  @media (max-width: 820px) {
    .readout {
      position: sticky;
      top: 0;
      z-index: 40;
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 0 16px;
      margin: -20px -20px 16px;
      padding: 7px 20px 8px;
      background: var(--surface);
      border-bottom: 1px solid var(--control-line);
      border-radius: 6px 6px 0 0;
    }
  }
  .readout:global([data-fit="loose"]) {
    position: static;
  }
  .when {
    flex: 1 0 100%;
    font-size: var(--fs-micro);
    line-height: 1.3;
    color: var(--muted);
  }
  .cell {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .lab {
    font-size: var(--fs-fine);
    line-height: 1.3;
    color: var(--ink-2);
  }
  .fig {
    font-size: var(--fs-h3);
    font-weight: 600;
    line-height: 1.25;
    color: var(--ink);
  }
  .line {
    display: none;
    flex: 1 0 100%;
    font-size: var(--fs-small);
    line-height: 1.35;
    color: var(--ink-2);
  }
  .line b {
    font-weight: 600;
    color: var(--ink);
  }
  /* A name and its figure wrap as one: «твоята» at a line's end and «5,9%»
     at the next one's start read as two separate things. */
  .pair {
    white-space: nowrap;
  }
  .readout:global([data-fit="line"]) > :not(.line) {
    display: none;
  }
  .readout:global([data-fit="line"]) > .line {
    display: block;
  }
  /* A control tabbed to under the strip is in the window as far as the
     browser can tell, and it would stay there, unseen. Every height here is
     `--masthead-h` plus the strip as measured: the bar's is set in one place. */
  .pinzone :global(:is(input, button, select, summary, a)) {
    scroll-margin-top: calc(var(--readout-clear, var(--masthead-h, 0px)) + 0.75rem);
  }
</style>
