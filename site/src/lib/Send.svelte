<!--
  «Сподели»: the page's example as a picture and a sentence, in one tap.

  THE ONLY CALLER OF THE SHARE SHEET, AND THE ONLY FILE WITH A CHAT'S ADDRESS.
  What it is handed is a `…Sent` of `lib/sheets/`, which takes nothing a reader
  typed (`view/sheet.js`), so there is no figure of theirs here to leak. The way a
  reader keeps their own result is `Keep.svelte`, which has no route to here.

  Under a thumb the tap opens the phone's own sheet, which shows what goes. With
  a mouse, and where there is no such sheet, it opens a panel with the picture,
  the words and every way to send them. Which of the two is asked of the pointer
  and not of `navigator.share`: Chrome, Edge and Safari have that on a desk too,
  where it is a list of almost nothing.

  NOTHING HERE REPORTS BACK. No count, no click event, no parameter on the
  address: what a reader sends is not ours to know (`docs/principles.md`, the
  closed list). A chat link carries text and no file, so its line says so.
-->
<script>
  import { tick, untrack } from "svelte";
  import { lang } from "./stores.js";
  import { COPY, t } from "./content.js";
  import { download } from "./download.js";
  import { pictureOf } from "./photo.js";
  import Sheet from "./Sheet.svelte";

  /**
   * @type {{
   *   sent: (lang: "bg"|"en") => ReturnType<typeof import("./view/sheet.js").sendable> | null,
   *   mine?: boolean,
   *   note?: {bg: string, en: string},
   *   art?: import("svelte").Snippet | null,
   *   served?: boolean,
   *   line?: boolean,
   * }}
   *   `mine` says the reader's own figures are on the page, which is when `note`
   *   is news: over an example the card already says so. `served` draws the button before the page can press it, so that nothing
   *   under it moves when it can. `line` is a figure's own foot, where the button
   *   is one word: whose figures go is already said beside it, and the panel is
   *   over the page, since a card has no room for it and its row would stretch.
   */
  const {
    sent,
    mine = false,
    note = COPY.sendNote,
    art = null,
    served = false,
    line = false,
  } = $props();

  const what = $derived(sent($lang));
  const uid = $props.id();

  let shown = $state(false);
  let picture = $state(/** @type {{file: File, src: string} | null} */ (null));
  // The sheet the picture is taken of is on the page only while it is taken.
  let posing = $state(false);
  let poser = $state(/** @type {HTMLElement | null} */ (null));
  let panel = $state(/** @type {HTMLElement | null} */ (null));
  let done = $state("");

  /** A press outside a popover shuts it, and that press may be on the button. */
  let shutting = false;

  /** Begun as the finger lands, so that the tap it becomes can open the sheet. */
  let taking = /** @type {Promise<typeof picture> | null} */ (null);
  const take = () => (taking ??= shoot().catch(() => null));
  async function shoot() {
    if (!what.sheet) return null;
    posing = true;
    await tick();
    try {
      return await pictureOf(poser.firstElementChild, what.file);
    } finally {
      posing = false;
    }
  }

  async function press() {
    if (shown || shutting) return void (shown = shutting = false);
    picture = await take();
    taking = null;
    done = "";
    if (matchMedia("(pointer: coarse)").matches && (await opened())) return;
    shown = true;
    await tick();
    // A browser without popovers has it in its place, like the others.
    if (line && panel.showPopover) panel.showPopover();
    else panel.scrollIntoView({ block: "nearest" });
  }

  // A year or a basket picked with the panel open changes the words in it, so
  // the picture beside them is taken again, and again if it moved meanwhile.
  const whole = $derived(JSON.stringify(what));
  $effect(() => {
    void whole;
    if (!untrack(() => shown)) return;
    const wait = setTimeout(async () => {
      let of;
      do {
        of = whole;
        const taken = await take();
        taking = null;
        if (of === whole) picture = taken;
      } while (of !== whole);
    }, 250);
    return () => clearTimeout(wait);
  });

  function close() {
    panel.hidePopover?.();
    shown = false;
  }

  /** Whether the phone's own sheet took it. A reader who closed it has answered. */
  async function opened() {
    if (typeof navigator.share !== "function") return false;
    const both = { files: [picture?.file], text: what.message };
    try {
      await navigator.share(picture && navigator.canShare?.(both) ? both : { text: what.message });
      return true;
    } catch (refused) {
      return refused.name === "AbortError";
    }
  }

  const save = () => download(picture.file, picture.file.name);
  async function copyPicture() {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": picture.file })]);
      done = "picture";
    } catch {
      save();
    }
  }
  let words = $state(/** @type {HTMLElement | null} */ (null));
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(what.url);
      done = "link";
    } catch {
      // No clipboard here: the words are chosen, for the reader's own copying.
      getSelection().selectAllChildren(words);
    }
  }

  const alt = $derived(
    what?.sheet && `${what.sheet.title}: ${what.sheet.value} ${what.sheet.says}`
  );
  const encoded = $derived(encodeURIComponent(what?.message ?? ""));
  const address = $derived(encodeURIComponent(what?.url ?? ""));
  // Telegram puts the address over the words itself, so it is not in them twice.
  // Facebook takes the address alone and builds its own card from the page.
  const chats = $derived([
    [COPY.sendViber, `viber://forward?text=${encoded}`],
    [COPY.sendFacebook, `https://www.facebook.com/sharer/sharer.php?u=${address}`],
    [COPY.sendWhatsApp, `https://wa.me/?text=${encoded}`],
    [
      COPY.sendTelegram,
      `https://t.me/share/url?url=${address}&text=${encodeURIComponent(what?.says ?? "")}`,
    ],
  ]);
</script>

{#if what}
  <button
    type="button"
    class={line ? "act tap send" : "btn send"}
    disabled={served}
    aria-haspopup={line ? "dialog" : undefined}
    aria-expanded={shown}
    aria-controls="send-{uid}"
    onpointerdown={() => (shown ? (shutting = line) : take())}
    onclick={press}
  >
    <span class="l-bg">{COPY.send.bg}</span>
    <span class="l-en">{COPY.send.en}</span>
  </button>
  {#if mine}
    <p class="sends">
      <span class="l-bg">{note.bg}</span>
      <span class="l-en">{note.en}</span>
    </p>
  {/if}
  <!-- A span, so that a source line, which is a paragraph, can hold it. -->
  <span
    class="panel"
    class:line
    id="send-{uid}"
    popover={line ? "auto" : undefined}
    role={line ? "dialog" : undefined}
    aria-label={line ? t(COPY.send, $lang) : undefined}
    ontoggle={(e) => (shown = e.newState !== "closed")}
    hidden={!shown}
    bind:this={panel}
  >
    {#if shown}
      {#if line}
        <p class="top">
          <b>{t(COPY.send, $lang)}</b>
          <button type="button" class="act" onclick={close}>{t(COPY.sendClose, $lang)}</button>
        </p>
      {/if}
      {#if picture}<img src={picture.src} {alt} />{/if}
      <div class="ways">
        <p class="words" bind:this={words}>{what.message}</p>
        <div class="row">
          {#if picture}
            <button type="button" class="btn" onclick={copyPicture}>
              {t(done === "picture" ? COPY.sendCopied : COPY.sendCopyPicture, $lang)}
            </button>
          {/if}
          <button type="button" class="btn" onclick={copyLink}>
            {t(done === "link" ? COPY.sendCopied : COPY.sendCopyLink, $lang)}
          </button>
          {#if picture}
            <button type="button" class="btn" onclick={save}>
              {t(COPY.savePicture, $lang)}
            </button>
          {/if}
        </div>
        <p class="only">{t(picture ? COPY.sendChats : COPY.sendChatsBare, $lang)}</p>
        <div class="row chats">
          {#each chats as [name, href] (href)}
            <a class="btn" {href} target="_blank" rel="noopener">{t(name, $lang)}</a>
          {/each}
        </div>
      </div>
    {/if}
  </span>
  {#if posing}
    <div class="pose" bind:this={poser} inert><Sheet sheet={what.sheet} {art} /></div>
  {/if}
{/if}

<style>
  /* It answers nothing without a script. */
  @media (scripting: none) {
    .send {
      display: none;
    }
  }
  .panel {
    order: 1;
  }
  .line:not([hidden]) {
    display: flex;
    flex-wrap: wrap;
    gap: 14px 22px;
    box-sizing: border-box;
    width: min(46rem, 100vw - 32px);
    max-height: calc(100dvh - 24px);
    padding: 8px 20px 20px;
    overflow: auto;
    font-size: var(--fs-body);
    line-height: 1.45;
    text-align: start;
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  /* Shut by another card's before this one has heard of it. */
  @supports selector(:popover-open) {
    .line:not(:popover-open) {
      display: none;
    }
  }
  /* Words alone take the width of their buttons. */
  .line:not([hidden], :has(img)) {
    width: min(27rem + 42px, 100vw - 32px);
  }
  /* The page steps back in its own ground, light or dark. */
  .line::backdrop {
    background: color-mix(in srgb, var(--paper) 72%, transparent);
  }
  @media print {
    .panel {
      display: none !important;
    }
  }
  .panel img {
    display: block;
    width: 100%;
    max-width: 20rem;
    border: 1px solid var(--line);
  }
  /* Its name and the way out stay in reach where large text makes it scroll. */
  .top {
    position: sticky;
    top: 0;
    display: flex;
    flex: 1 0 100%;
    align-items: center;
    justify-content: space-between;
    margin: 0 0 -12px;
    background: var(--surface);
  }
  .top button {
    min-width: 44px;
    min-height: 44px;
    margin: 0;
    text-align: end;
  }
  /* What is sent is shown whole and as large as the buttons leave room for:
     beside them on a wide screen, over them on a phone. */
  .line img {
    align-self: flex-start;
    width: auto;
    max-width: min(100%, 20rem);
    max-height: max(7rem, 100dvh - 7rem);
  }
  @media (max-width: 40rem) {
    .line img {
      max-height: max(7rem, 100dvh - 30rem);
    }
  }
  .words {
    margin: 0 0 12px;
    max-width: 46ch;
    font-size: var(--fs-small);
    color: var(--ink-2);
    overflow-wrap: anywhere;
  }
  .only {
    margin: 14px 0 6px;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  /* Laid out at one width whatever the screen's, so that every reader of a page
     sends one picture, and out of sight. */
  .pose {
    position: absolute;
    top: 0;
    left: -100rem;
    width: 25rem;
  }
</style>
