<script>
  /**
   * The country for one round sum, as a picture to send.
   *
   * Drawn on the page before anything can be sent, for the reason
   * `ShareCard.svelte` gives: the reader sees the whole of what leaves. The sum
   * they typed is not on it, and it could not be, because `picture` is
   * `view/squares.js#pictureRows`, which takes none.
   */
  import { lang, langHref, theme } from "../lib/stores.js";
  import { COPY, t } from "../lib/content.js";
  import { euro } from "../lib/format.js";
  import { SHARE_ORIGIN } from "../lib/view/share.js";
  import { SQUARES_CARD, drawSquaresCard, squaresPalette } from "../lib/squares-card.js";

  /** @type {{ picture: ReturnType<typeof import("../lib/view/squares.js").pictureRows> }} */
  const { picture } = $props();

  /** @type {HTMLCanvasElement|undefined} */
  let canvas = $state();
  const canSend = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const sum = $derived(euro(picture.amount, $lang));
  const message = $derived(
    t(COPY.sqrShareText, $lang, { e: sum, u: `${SHARE_ORIGIN}${langHref("/kvadrati/", $lang)}` })
  );

  $effect(() => {
    // The theme is read because the palette comes off the page, which this
    // effect has no other way of seeing change.
    const drawn = { picture, lang: $lang, theme: $theme };
    const to = canvas;
    if (!to) return;
    let off = false;
    // A canvas paints in the faces loaded at that instant, so it waits for them.
    (document.fonts?.ready ?? Promise.resolve()).then(() => {
      if (!off) drawSquaresCard(to, { ...drawn, palette: squaresPalette(to) });
    });
    return () => (off = true);
  });

  const toFile = () =>
    new Promise((done) => {
      if (!canvas) return done(null);
      canvas.toBlob(
        (blob) => done(blob && new File([blob], "vyarno-kvadrati.png", { type: "image/png" })),
        "image/png"
      );
    });

  async function download() {
    const file = await toFile();
    if (!file) return;
    const href = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = href;
    link.download = file.name;
    link.click();
    URL.revokeObjectURL(href);
  }

  async function send() {
    const file = await toFile();
    const whole = { text: message, files: file ? [file] : [] };
    try {
      await navigator.share(file && navigator.canShare?.(whole) ? whole : { text: message });
    } catch {
      // What closing the sheet looks like, and there is nothing to say about it.
    }
  }
</script>

<div class="picture">
  <canvas
    bind:this={canvas}
    width={SQUARES_CARD.width}
    height={SQUARES_CARD.height}
    role="img"
    aria-label={t(
      {
        bg: "Картинка: карта на България, на която пише за колко кв. м стигат {e} във всеки областен град",
        en: "Picture: a map of Bulgaria with the square metres {e} buys in each main city",
      },
      $lang,
      { e: sum }
    )}
  ></canvas>
  <div class="acts">
    {#if canSend}
      <button type="button" class="go" onclick={send}>
        {t({ bg: "Изпрати картата", en: "Send the map" }, $lang)}
      </button>
    {/if}
    <button type="button" class:go={!canSend} onclick={download}>
      {t({ bg: "Свали картинката", en: "Download the picture" }, $lang)}
    </button>
  </div>
</div>

<style>
  .picture {
    max-width: 34rem;
  }
  canvas {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 1;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 12px;
  }
  button {
    font-family: inherit;
    font-size: var(--fs-body);
    font-weight: 600;
    min-height: 44px;
    padding: 9px 18px;
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
    cursor: pointer;
  }
  .go {
    color: var(--surface);
    background: var(--real);
    border-color: var(--real);
  }
</style>
