<!--
  The figure as a file and as a line to cite it by, at the end of the source line
  it belongs to (`reuse.js` decides which figures may go, and `tableFile`
  there builds the file and the line from the page's description of its table).
  The citation shows once asked for and stays on the page, since a refused
  clipboard leaves the reader nothing to paste; it is a live region, so the copy
  is announced.

  In `lib/` because `/market/` and `/how/` both offer Eurostat's figures this
  way, and one pair of buttons is what a reader learns once.
-->
<script>
  import { lang } from "./stores.js";
  import { COPY } from "./content.js";
  import { downloadCsv } from "./reuse.js";

  /**
   * @type {{file: string, csv: (lang: string) => string|null,
   *   cite: (lang: string) => string, only?: {bg: string, en: string}|null}}
   *   `only` says what the file holds, where the line it is in cites more.
   */
  const { file, csv, cite, only = null } = $props();

  // Remembered by the file's name rather than as a flag: a table whose file
  // changes with a switch above it is a different figure, cited afresh.
  let cited = $state("");
  let copied = $state("");
  const save = () => {
    const text = csv($lang);
    if (text) downloadCsv(file, text);
  };
  const copy = async () => {
    cited = file;
    try {
      await navigator.clipboard.writeText(cite($lang));
      copied = file;
    } catch {
      // No clipboard here, an insecure origin or a refused permission: the
      // line is on the page, where a reader can select it.
    }
  };
</script>

<span class="takeaway">
  {#if only}
    <span class="only">
      <span class="l-bg">{only.bg}</span>
      <span class="l-en">{only.en}</span>
    </span>
  {/if}
  <span class="takes">
    <button type="button" class="act tap" onclick={save}>
      <span class="l-bg">{COPY.takeTable.bg}</span>
      <span class="l-en">{COPY.takeTable.en}</span>
    </button>
    <button type="button" class="act tap" onclick={copy}>
      {#if copied === file}
        <span class="l-bg">{COPY.mktCited.bg}</span>
        <span class="l-en">{COPY.mktCited.en}</span>
      {:else}
        <span class="l-bg">{COPY.mktCite.bg}</span>
        <span class="l-en">{COPY.mktCite.en}</span>
      {/if}
    </button>
  </span>
  <span class="cited" aria-live="polite">{cited === file ? cite($lang) : ""}</span>
</span>

<style>
  /* In the line it belongs to rather than in a row under it: a source, a file
     and a citation are one quiet line under a figure. */
  .takes {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0 14px;
  }
  /* An em off the source, as one wide space: at a wrap it is dropped, where a
     margin, or an em space that no longer fits on the line above, indents the
     buttons. The zero-width space keeps it from joining the one before it. */
  .takeaway::before {
    content: "\200b" " ";
    word-spacing: 0.7em;
  }
  /* What the buttons' thumb-sized areas reach over is a source's link on the
     line above, and on `/how/` a table's disclosure right under. */
  @media (pointer: coarse) {
    .takes {
      margin-block: 8px 14px;
    }
  }
  /* One tap selects the whole line, and its address breaks anywhere rather
     than pushing a phone sideways. */
  .cited {
    display: block;
    color: var(--ink-2);
    user-select: all;
    overflow-wrap: anywhere;
  }
  @media print {
    .takeaway {
      display: none;
    }
  }
</style>
