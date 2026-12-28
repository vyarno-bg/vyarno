<!--
  «Запази сметката»: the reader's own result on one sheet, to save as a picture,
  to print, or to keep on this device beside others.

  THE SHEET MAY CARRY THE READER'S OWN PAY, because it is their file, made in
  their tab at their press. What our code does not give it is a way out: nothing
  here opens a share sheet, a chat or a request, and `Send.svelte`, which does,
  is not imported (`docs/principles.md` P2; `verify_wiring.mjs` holds it).

  Nothing is written to the device until «Дръж я на това устройство» is pressed.
  The page hands in the snapshot it already gives a language switch, so what is
  kept is held to the same checks on its way back.
-->
<script>
  import { onMount, tick } from "svelte";
  import { lang } from "./stores.js";
  import { COPY, t } from "./content.js";
  import { download } from "./download.js";
  import { dateShort } from "./format.js";
  import { pictureOf } from "./photo.js";
  import { dropResult, followSaved, forgetEverything, isOf, saved, saveResult } from "./saved.js";
  import Sheet from "./Sheet.svelte";

  /**
   * @type {{
   *   page: string,
   *   day: string,
   *   sheet: (lang: "bg"|"en") => import("./view/sheet.js").Sheet | null,
   *   figures?: Record<string, unknown> | null,
   *   health?: boolean,
   *   reopen?: (figures: any) => void,
   *   fields?: Record<string, (value: unknown) => boolean>,
   *   served?: boolean,
   * }}
   *   `figures` is what the page would hand a language switch, null while nothing
   *   is typed; `health` says the figures tell something about somebody's
   *   health, and then they are never kept. `served` is `Send.svelte`'s.
   */
  const {
    page,
    day,
    sheet,
    figures = null,
    health = false,
    reopen,
    fields = {},
    served = false,
  } = $props();

  const here = $derived(sheet($lang));
  const uid = $props.id();
  const mine = $derived($saved.filter((one) => one.page === page));

  let shown = $state(false);
  let panel = $state(/** @type {HTMLElement | null} */ (null));
  let paper = $state(/** @type {HTMLElement | null} */ (null));
  let outcome = $state(/** @type {"" | "kept" | "full" | "refused"} */ (""));
  let picture = $state("");
  let thumb = $state(false);

  // A kept result this page could no longer have written is not offered, and not
  // left lying on the device either.
  onMount(() => {
    for (const one of mine) {
      if (!Object.entries(fields).every(([name, ok]) => ok(one.state[name]))) dropResult(one);
    }
    return followSaved();
  });

  const file = () => `vyarno-${page}-${day}`;

  /** Under a thumb the sheet is shown as the picture it saves: held, it goes to
   *  the reader's photos, which no button of a page can reach. */
  $effect(() => {
    picture = "";
    if (!(shown && thumb && here && paper)) return;
    let current = true;
    const wait = setTimeout(async () => {
      const taken = await pictureOf(paper.firstElementChild, file()).catch(() => null);
      if (current) picture = taken?.src ?? "";
    }, 250);
    return () => {
      current = false;
      clearTimeout(wait);
    };
  });

  async function press() {
    shown = !shown;
    outcome = "";
    thumb = matchMedia("(pointer: coarse)").matches;
    await tick();
    if (shown) panel.scrollIntoView({ block: "nearest" });
  }

  async function savePicture() {
    const { file: made } = await pictureOf(paper.firstElementChild, file());
    download(made, made.name);
  }

  /**
   * One sheet on paper and nothing else: a copy of it at the top of the
   * document, which `print.css` prints alone. The copy goes with the reader's
   * next press, and with `afterprint` where a mouse is: a phone says that as
   * its print view opens, and would draw the page in place of the sheet.
   */
  function print() {
    const copy = /** @type {HTMLElement} */ (paper.firstElementChild.cloneNode(true));
    copy.classList.add("on-paper");
    copy.inert = true;
    document.body.append(copy);
    const clear = new AbortController();
    const gone = () => {
      copy.remove();
      clear.abort();
    };
    const once = { capture: true, signal: clear.signal };
    addEventListener("pointerdown", gone, once);
    addEventListener("keydown", gone, once);
    if (!thumb) addEventListener("afterprint", gone, once);
    window.print();
  }

  const both = (read) => ({ bg: read(sheet("bg")), en: read(sheet("en")) });
  function keep() {
    outcome = saveResult({
      page,
      day,
      title: both((s) => s.title),
      label: both((s) => s.label),
      value: both((s) => s.value),
      state: JSON.parse(JSON.stringify(figures)),
    });
  }
  /** Room was made for the result the reader is holding, so it goes in. */
  function drop(one) {
    const waiting = outcome === "full";
    dropResult(one);
    if (waiting) keep();
  }

  let list = $state(/** @type {HTMLElement | null} */ (null));
  async function open(one) {
    reopen(one.state);
    await tick();
    list?.focus();
  }

  const isHere = (one) => !health && isOf(one, page, figures);
  const now = $derived(here && !here.example ? here.value : "");
</script>

{#snippet kept(all)}
  <ul>
    {#each all as one (JSON.stringify([one.page, one.state]))}
      {@const then = one.value[$lang]}
      <li>
        <span class="what">
          <span class="when">{dateShort(one.day, $lang)}</span>
          {one.page === page ? "" : `${one.title[$lang]}, `}{one.label[$lang]}
        </span>
        <b>{then}</b>
        {#if isHere(one) && now && now !== then}
          <span class="moved">{t(COPY.keptMoved, $lang, { then, now })}</span>
        {/if}
        <span class="does">
          {#if one.page === page}
            <button type="button" class="act tap" onclick={() => open(one)}>
              {t(COPY.keptOpen, $lang)}
            </button>
          {/if}
          <button type="button" class="act tap" onclick={() => drop(one)}>
            {t(COPY.keptDrop, $lang)}
          </button>
        </span>
      </li>
    {/each}
  </ul>
{/snippet}

{#snippet asPicture(first)}
  <button type="button" class="btn" class:go={first} onclick={savePicture}>
    {t(COPY.savePicture, $lang)}
  </button>
{/snippet}
{#snippet asPaper(first)}
  <button type="button" class="btn" class:go={first} onclick={print}>
    {t(COPY.keepPrint, $lang)}
  </button>
{/snippet}

{#if here}
  <button
    type="button"
    class="btn keep"
    disabled={served}
    aria-expanded={shown}
    aria-controls="keep-{uid}"
    onclick={press}
  >
    <span class="l-bg">{COPY.keep.bg}</span>
    <span class="l-en">{COPY.keep.en}</span>
  </button>
  <section
    class="panel"
    id="keep-{uid}"
    hidden={!shown}
    aria-label={t(COPY.keepK, $lang)}
    bind:this={panel}
  >
    {#if shown}
      <div class="paper" bind:this={paper}>
        <Sheet sheet={here} {day} />
        {#if picture}<img src={picture} alt="" />{/if}
      </div>
      <div class="ways">
        {#if thumb}
          {#if picture}<p class="hint">{t(COPY.keepHold, $lang)}</p>{/if}
          <div class="row">{@render asPicture(true)}{@render asPaper(false)}</div>
        {:else}
          <div class="row">{@render asPaper(true)}{@render asPicture(false)}</div>
        {/if}
        {#if health}
          <p class="hint">{t(COPY.keepHealth, $lang)}</p>
        {:else if figures && !here.example && !mine.some(isHere)}
          <button type="button" class="btn" onclick={keep}>{t(COPY.keepHere, $lang)}</button>
          <p class="hint">{t(COPY.keepHereHint, $lang)}</p>
        {/if}
        <div aria-live="polite">
          {#if outcome === "kept"}<p class="hint">{t(COPY.keptDone, $lang)}</p>{/if}
          {#if outcome === "refused"}<p class="hint">{t(COPY.keptRefused, $lang)}</p>{/if}
          {#if outcome === "full"}<p class="hint">
              {t(COPY.keptFull, $lang, { n: String($saved.length) })}
            </p>{/if}
        </div>
        {#if outcome === "full"}{@render kept($saved)}{/if}
      </div>
    {/if}
  </section>
{/if}
{#if mine.length && outcome !== "full"}
  <section class="held" aria-labelledby="held-{uid}">
    <h3 class="sub" id="held-{uid}" tabindex="-1" bind:this={list}>{t(COPY.keptK, $lang)}</h3>
    {@render kept(mine)}
    <button type="button" class="act tap" onclick={forgetEverything}>
      {t(COPY.rememberForget, $lang)}
    </button>
  </section>
{/if}

<style>
  .paper {
    position: relative;
    flex: 0 1 27rem;
    min-width: 0;
    border: 1px solid var(--line);
  }
  /* Over the sheet it was taken of, line on line, so a held finger finds a
     picture and a screen reader still has the words under it. */
  .paper img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .held {
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  ul {
    list-style: none;
    margin: 0 0 8px;
    padding: 0;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 2px 14px;
    padding: 8px 0;
    font-size: var(--fs-meta);
    border-bottom: 1px solid var(--line-2);
  }
  .what {
    flex: 1 1 15rem;
    color: var(--ink-2);
  }
  .when {
    margin-right: 6px;
    color: var(--muted);
    white-space: nowrap;
  }
  li b {
    font-variant-numeric: tabular-nums;
  }
  .moved {
    flex: 1 0 100%;
  }
  .does {
    flex: 1 0 100%;
    display: flex;
    gap: 18px;
  }
  @media (pointer: coarse) {
    .does {
      margin-block: 10px;
      gap: 28px;
    }
  }
  /* The copy `print` puts at the end of the document is for the printer. */
  :global(.on-paper) {
    display: none;
  }
</style>
