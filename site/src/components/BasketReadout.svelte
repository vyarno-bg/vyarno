<!--
  The headline's two rates, stuck to the top of a one-column screen while the
  basket is under it: there the sliders are five screens below the figure they
  move. Prints `calc.pi` and `calc.off` with the headline's formatter and
  colour rule. Not a live region, because the headline's own already announces
  the change and two would read every drag twice.
-->
<script>
  import { lang } from "$lib/stores.js";
  import { number, yearText } from "$lib/format.js";
  import { COPY, t } from "$lib/content.js";

  /**
   * @type {{
   *   calc: import("../lib/calculator.svelte.js").Calculator,
   *   children: import("svelte").Snippet,
   * }}
   */
  const { calc, children } = $props();

  const fmt = (x) => number(x, 1, $lang);
  // The window's name, by `view/basket.js#anchorKind`.
  const when = $derived(
    { y1: COPY.readoutY1, euro: COPY.readoutEuro, year: COPY.readoutSince }[calc.anchorKind]
  );

  let zone = $state();
  let strip = $state();
  let loose = $state(false);

  // Two things only a measurement knows. A strip over a fifth of the window
  // (200% text, a phone on its side) must not stick, which is the masthead's
  // own rule. And while it IS stuck, `SiteHeader.svelte` reads the attribute
  // and stays away. A zero-height root at the top edge intersects exactly
  // while the basket spans that edge.
  $effect(() => {
    const el = zone;
    const bar = strip;
    if (!el || !bar || typeof IntersectionObserver === "undefined") return;
    const oneColumn = matchMedia("(max-width: 820px)");
    const root = document.documentElement;
    let spans = false;
    let tall = false;
    const mark = () => root.toggleAttribute("data-pinned", spans && !tall && oneColumn.matches);
    const measure = () => {
      tall = bar.offsetHeight > innerHeight / 5;
      loose = tall;
      mark();
    };
    const seen = new IntersectionObserver(
      ([entry]) => {
        spans = entry.isIntersecting;
        mark();
      },
      { rootMargin: "0px 0px -100% 0px" }
    );
    const sizes = new ResizeObserver(measure);
    seen.observe(el);
    sizes.observe(bar);
    addEventListener("resize", measure);
    return () => {
      seen.disconnect();
      sizes.disconnect();
      removeEventListener("resize", measure);
      root.removeAttribute("data-pinned");
    };
  });
</script>

<div class="pinzone" bind:this={zone}>
  <div class="readout" class:solo={!calc.basketIsOwn} class:loose bind:this={strip}>
    <span class="when">
      <span class="l-bg">
        {t(when, "bg", {
          y: yearText(calc.anchor),
        })}
      </span>
      <span class="l-en">
        {t(when, "en", {
          y: yearText(calc.anchor),
        })}
      </span>
    </span>
    {#if calc.basketIsOwn}
      <span class="cell">
        <span class="lab">
          <span class="l-bg">{COPY.yourBasket.bg}</span>
          <span class="l-en">{COPY.yourBasket.en}</span>
        </span>
        <span
          class="fig mine mono"
          style="color: {calc.nearOfficial
            ? 'var(--ink)'
            : calc.dpi > 0
              ? 'var(--erode)'
              : 'var(--real-ink)'}"
        >
          {fmt(calc.pi)}%
        </span>
      </span>
      <span class="cell">
        <span class="lab">
          <span class="l-bg">{COPY.readoutAverage.bg}</span>
          <span class="l-en">{COPY.readoutAverage.en}</span>
        </span>
        <span class="fig average mono">{fmt(calc.off)}%</span>
      </span>
    {:else}
      <!-- Before the first row moves the headline IS the average basket's, so
           one figure, under the name the headline gives it. -->
      <span class="fig mine mono">{fmt(calc.pi)}%</span>
      <span class="cell">
        <span class="lab">
          <span class="l-bg">{COPY.averageBasket.bg}</span>
          <span class="l-en">{COPY.averageBasket.en}</span>
        </span>
        <span class="lab">
          <span class="l-bg">{COPY.readoutNudge.bg}</span>
          <span class="l-en">{COPY.readoutNudge.en}</span>
        </span>
      </span>
    {/if}
  </div>
  {@render children()}
</div>

<style>
  .readout {
    display: none;
  }
  @media (max-width: 820px) {
    /* Bled to the card's edges so that stuck it reads as the card's own top
       rather than a box floating in it. `--control-line` underneath for the
       masthead's reason: rows slide under this edge. Below the masthead in the
       stack, so a bar brought back by keyboard focus is drawn over it. */
    .readout {
      position: sticky;
      top: 0;
      z-index: 40;
      display: grid;
      grid-template-columns: auto auto;
      justify-content: start;
      column-gap: 20px;
      align-items: center;
      margin: 18px -20px 0;
      padding: 6px 20px 7px;
      background: var(--surface);
      border-top: 1px solid var(--line);
      border-bottom: 1px solid var(--control-line);
    }
    .when {
      grid-column: 1 / -1;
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
      font-size: var(--fs-small);
      line-height: 1.3;
      color: var(--ink-2);
    }
    .fig {
      font-size: var(--fs-h3);
      font-weight: 600;
      line-height: 1.25;
      color: var(--ink);
    }
    .solo {
      column-gap: 14px;
    }
    /* «средностатистическата» is one word and 150px of a 288px strip at the
       hint size; a step down keeps both labels on a line at 360px. */
    .readout:not(.solo) .lab {
      font-size: var(--fs-fine);
    }
    /* A control tabbed to under the strip is in the window as far as the
       browser can tell, and it would stay there, unseen. */
    .pinzone :global(:is(input, button, select, summary, a)) {
      scroll-margin-top: 5.25rem;
    }
  }
  .readout.loose {
    position: static;
  }
</style>
