<!--
  What `/inflacia/` lets a reader send: a picture of the year they are looking
  at, for a round 100 €, and the line that goes with it. Both are drawn in full
  before anything is pressed, so a reader sees the whole of what leaves, and
  neither can hold their own sum (`view/oldmoney.js#oldMoneyShare`). Nothing
  counts a press (docs/principles.md, the closed list).
-->
<script>
  import { lang, theme } from "../lib/stores.js";
  import { COPY, t } from "../lib/content.js";
  import { integer, yearText } from "../lib/format.js";
  import { SHARE_CARD, readPalette } from "../lib/share-card.js";
  import { drawOldMoneyCard } from "../lib/oldmoney-card.js";
  import { oldMoneyMessage } from "../lib/view/oldmoney.js";

  /** @type {{share: object, remembered: object, prerender?: boolean}} */
  const { share, remembered, prerender = false } = $props();

  let canvas = $state();
  let copied = $state("");
  const canSend = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const message = $derived(oldMoneyMessage({ share, remembered, lang: $lang }));
  const file = $derived(`vyarno-${yearText(share.year)}.png`);

  // The palette is read off the page, so the theme is named here for the redraw.
  $effect(() => {
    const drawn = { share, lang: $lang, theme: $theme };
    if (!canvas) return;
    let live = true;
    // The canvas is lettered with whatever faces have arrived when it draws.
    document.fonts?.ready.then(() => {
      if (live) drawOldMoneyCard(canvas, { ...drawn, palette: readPalette(canvas) });
    });
    return () => (live = false);
  });

  const toPng = () => new Promise((done) => canvas.toBlob(done, "image/png"));

  async function send() {
    const blob = await toPng();
    const withFile = { text: message, files: [new File([blob], file, { type: "image/png" })] };
    try {
      await navigator.share(navigator.canShare?.(withFile) ? withFile : { text: message });
    } catch {
      // Closing the sheet lands here, and it is not a failure.
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      copied = message;
    } catch {
      // No clipboard, or a refused permission: the line above can be selected.
    }
  }
  async function download() {
    const href = URL.createObjectURL(await toPng());
    Object.assign(document.createElement("a"), { href, download: file }).click();
    URL.revokeObjectURL(href);
  }
</script>

<section id="send" aria-labelledby="omShare">
  <h2 id="omShare">{t(COPY.omShareK, $lang)}</h2>
  <div class="row">
    <div
      class="card"
      role="img"
      aria-label={t(COPY.omCardAlt, $lang, {
        sum: share.sum,
        y: yearText(share.year),
        now: integer(share.now, $lang),
      })}
    >
      <canvas
        bind:this={canvas}
        width={SHARE_CARD.width}
        height={SHARE_CARD.height}
        aria-hidden="true"
      ></canvas>
    </div>
    <div>
      <p class="msg">{message}</p>
      <div class="acts">
        {#if !prerender}
          {#if canSend}
            <button type="button" class="go" onclick={send}>{t(COPY.shareSend, $lang)}</button>
          {/if}
          <button type="button" onclick={copy}>
            {t(copied === message ? COPY.shareCopied : COPY.shareCopy, $lang)}
          </button>
          <button type="button" onclick={download}>{t(COPY.shareDownload, $lang)}</button>
        {/if}
      </div>
      <p class="note">{t(COPY.omShareNote, $lang)}</p>
    </div>
  </div>
</section>

<style>
  section {
    margin-top: 40px;
    scroll-margin-top: calc(var(--masthead-h, 0px) + 0.75rem);
  }
  h2 {
    font-family: var(--serif);
    font-size: var(--fs-h2);
    line-height: 1.2;
    letter-spacing: -0.012em;
    margin: 0 0 14px;
    color: var(--ink);
  }
  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 16px 28px;
    align-items: start;
  }
  @media screen and (min-width: 48em) {
    .row {
      grid-template-columns: minmax(0, 30rem) minmax(0, 1fr);
    }
  }
  .card {
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  canvas {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 1200 / 630;
  }
  .msg {
    max-width: var(--measure);
    margin: 0;
    line-height: 1.55;
    overflow-wrap: anywhere;
    color: var(--ink);
  }
  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    min-height: 34px;
    margin: 14px 0 12px;
  }
  button {
    font: inherit;
    font-size: var(--fs-meta);
    min-height: 34px;
    padding: 6px 14px;
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
    cursor: pointer;
  }
  button:hover {
    border-color: var(--ink);
  }
  .go {
    color: var(--surface);
    background: var(--real-ink);
    border-color: var(--real-ink);
  }
  @media (pointer: coarse) {
    .acts,
    button {
      min-height: 44px;
    }
  }
  .note {
    margin: 0;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  /* Drawn and pressed by script, so without one there is only the line to copy. */
  @media (scripting: none) {
    .card,
    .acts,
    .note {
      display: none;
    }
  }
  @media print {
    section {
      display: none;
    }
  }
</style>
