<!--
  The calculator's place, served by the build, which has no reader to compute
  for (`App.svelte`, the `prerender` prop). Without it the country strip sat
  under the heading on first paint and the mount put screens of cards above it.
  A window tall, so what follows starts below the first screen either way.
-->
<script>
  import { COPY } from "$lib/content.js";
  import PrivacyLine from "./PrivacyLine.svelte";

  /** @type {{ waiting?: boolean }} */
  const { waiting = false } = $props();
</script>

<!-- The pay card's own words as grey bars: they wrap where the real ones will
     at every width and text size, so the promise under them does not move.
     Drawn by the stylesheet, because text here is text a crawler indexes. -->
{#snippet bars(copy)}
  <span class="l-bg bars" data-k={copy.bg}></span>
  <span class="l-en bars" data-k={copy.en}></span>
{/snippet}

<div class="m-grid wait">
  <div class="m-card m-pay">
    <p class="ask ghost" aria-hidden="true">{@render bars(COPY.netPay)}</p>
    <div class="seg ghost" aria-hidden="true">
      <span class="segbtn">{@render bars(COPY.basisNet)}</span>
      <span class="segbtn">{@render bars(COPY.basisGross)}</span>
    </div>
    <div class="field ghost" aria-hidden="true">
      <div class="box"></div>
      <span class="earner-add add">{@render bars(COPY.earnerAdd)}</span>
    </div>
    <PrivacyLine />
    <!-- Without scripts this page is the heading, this card and the country's
         figures, and the reader is owed the reason at the place the calculator
         is missing from, not under the footer. -->
    <noscript>
      <p class="nojs">
        <span class="l-bg">{COPY.noScript.bg}</span>
        <span class="l-en">{COPY.noScript.en}</span>
      </p>
    </noscript>
    <!-- Shown by the stylesheet alone, so that it also reaches a reader whose
         script is what never came, and drawn by it for the bars' reason. -->
    {#if !waiting}
      <p class="late">
        <span class="l-bg" data-k={COPY.calcLate.bg}></span>
        <span class="l-en" data-k={COPY.calcLate.en}></span>
      </p>
    {/if}
  </div>
  <div class="m-card answer ghost" aria-hidden="true">
    <span class="shape figure"></span>
    <span class="shape line"></span>
    <span class="shape line short"></span>
  </div>
  {#if waiting}
    <p class="status" role="status">
      <span class="l-bg">{COPY.loadingK.bg}</span>
      <span class="l-en">{COPY.loadingK.en}</span>
    </p>
  {/if}
</div>

<style>
  /* `svh` where it exists: on a phone `vh` is the window with the address bar
     retracted, which is taller than the first paint. */
  .wait {
    min-height: 100vh;
    min-height: 100svh;
    align-content: start;
  }
  .bars::before {
    content: attr(data-k);
    color: transparent;
    background: var(--line);
    border-radius: 3px;
  }
  .seg.ghost {
    border-color: var(--line);
  }
  .box {
    border: 2px solid var(--line);
    border-radius: var(--radius);
  }
  /* `.act` is a link's or a button's look, and this is neither. */
  .add {
    display: inline-block;
    font-size: var(--fs-small);
  }
  .shape {
    display: block;
    border-radius: 3px;
    background: var(--line);
  }
  .answer {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .figure {
    width: 8rem;
    height: 2.75rem;
  }
  .line {
    width: 70%;
    height: 0.75rem;
  }
  .short {
    width: 45%;
  }
  .nojs {
    flex: 1 0 100%;
    margin: 8px 0 0;
    font-size: var(--fs-body);
    line-height: 1.5;
    color: var(--ink);
  }
  /* `!important`, or a reader who asked for less motion is told nothing
     (`tokens.css`): this moves once, and is not there to be watched. */
  .late {
    max-height: 0;
    margin: 0;
    overflow: hidden;
    visibility: hidden;
    font-size: var(--fs-small);
    animation: late 0s 4s forwards !important;
  }
  .late span::before {
    content: attr(data-k);
  }
  @keyframes late {
    to {
      max-height: none;
      margin-top: 10px;
      visibility: visible;
    }
  }
  .status {
    grid-column: 1 / -1;
    margin: 0;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  /* A reader without scripts is not waiting for anything: the outlines of
     cards that will never arrive are a promise, and a window of empty room
     above the figures they can read is the same promise. Paper cannot keep it
     either, and there a window is a sheet: printed while the payloads were on
     their way, the page was a blank sheet of outlines. */
  @media (scripting: none), print {
    .wait {
      min-height: 0;
    }
    .ghost,
    .late {
      display: none;
    }
  }
</style>
