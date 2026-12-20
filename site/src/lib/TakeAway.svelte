<!--
  The figure as a file and as a line to cite it by, inside the source line it
  belongs to (`reuse.js` decides which figures may go, and `eurostatFile` there
  builds the file and the line from the page's description of its table). The citation shows once asked for and stays on the page,
  since a refused clipboard leaves the reader nothing to paste; it is a live
  region, so the copy is announced.

  In `lib/` because `/market/` and `/how/` both offer Eurostat's figures this
  way, and one pair of buttons is what a reader learns once.
-->
<script>
  import { lang } from "./stores.js";
  import { COPY } from "./content.js";
  import { downloadCsv } from "./reuse.js";

  /**
   * @type {{file: string, csv: (lang: string) => string|null,
   *   cite: (lang: string) => string}}
   */
  const { file, csv, cite } = $props();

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
  <button type="button" class="take tap" onclick={save}>
    <span class="l-bg">{COPY.mktCsv.bg}</span>
    <span class="l-en">{COPY.mktCsv.en}</span>
  </button>
  <button type="button" class="take tap" onclick={copy}>
    {#if copied === file}
      <span class="l-bg">{COPY.mktCited.bg}</span>
      <span class="l-en">{COPY.mktCited.en}</span>
    {:else}
      <span class="l-bg">{COPY.mktCite.bg}</span>
      <span class="l-en">{COPY.mktCite.en}</span>
    {/if}
  </button>
  <span class="cited" aria-live="polite">{cited === file ? cite($lang) : ""}</span>
</span>

<style>
  /* A row of its own under the publisher the file came from, styled as the
     numbers' disclosure is, since both take the figure further, and grown to
     a thumb the same way. */
  .takeaway {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: 20px;
    margin-top: 2px;
  }
  .take {
    font: inherit;
    color: var(--real-ink);
    background: none;
    border: 0;
    padding: 2px 0;
    cursor: pointer;
  }
  .take:hover {
    color: var(--ink);
  }
  @media (pointer: coarse) {
    .take {
      min-height: 44px;
    }
  }
  /* One tap selects the whole line, and its address breaks anywhere rather
     than pushing a phone sideways. */
  .cited {
    flex-basis: 100%;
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
