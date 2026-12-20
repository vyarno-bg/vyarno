<!--
  The calculator's place, served by the build, which has no reader to compute
  for (`App.svelte`, the `prerender` prop). Without it the country strip sat
  under the heading on first paint and the mount put screens of cards above it.
  A window tall, so what follows starts below the first screen either way; its
  first card opens as the pay card does, so the promise is already in place.
-->
<script>
  import { COPY } from "$lib/content.js";
  import PrivacyLine from "./PrivacyLine.svelte";

  /** @type {{ waiting?: boolean }} */
  const { waiting = false } = $props();
</script>

<div class="m-grid wait">
  <div class="m-card ask">
    <span class="shape head" aria-hidden="true"></span>
    <PrivacyLine />
    <span class="shape label" aria-hidden="true"></span>
    <span class="shape box" aria-hidden="true"></span>
    <!-- Without scripts this page is the heading, this card and the country's
         figures, and the reader is owed the reason at the place the calculator
         is missing from, not under the footer. -->
    <noscript>
      <p class="nojs">
        <span class="l-bg">{COPY.noScript.bg}</span>
        <span class="l-en">{COPY.noScript.en}</span>
      </p>
    </noscript>
  </div>
  <div class="m-card answer" aria-hidden="true">
    <span class="shape figure"></span>
    <span class="shape line"></span>
    <span class="shape line short"></span>
  </div>
  {#if waiting}
    <p class="status mono" role="status">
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
    align-items: stretch;
  }
  /* The pay card's own row rhythm (`PayField.svelte`), so the promise lands on
     the line it will be drawn on once the card is real. */
  .ask {
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
    align-items: center;
  }
  .shape {
    display: block;
    border-radius: 3px;
    background: var(--line);
  }
  .head {
    width: 7.5rem;
    height: 0.75rem;
    /* The net/gross switch sets the real row's height. */
    margin: 12px calc(100% - 7.5rem) 12px 0;
  }
  .label {
    width: 9rem;
    height: 0.75rem;
    margin: 4px calc(100% - 9rem) 10px 0;
  }
  .box {
    flex: 1 0 100%;
    height: 42px;
    background: none;
    border: 1px solid var(--line);
    border-radius: var(--radius);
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
    margin: 16px 0 0;
    font-size: var(--fs-body);
    line-height: 1.5;
    color: var(--ink);
  }
  .status {
    grid-column: 1 / -1;
    margin: 0;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  @media (max-width: 820px) {
    .wait {
      grid-template-rows: auto 1fr;
    }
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
    .shape,
    .answer {
      display: none;
    }
  }
</style>
