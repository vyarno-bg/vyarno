<!--
  One result on one sheet, whoever it goes to: `Keep.svelte` prints and saves the
  reader's own, `Send.svelte` photographs a page's example. One component for
  both, so what a reader keeps and what they send are read the same way: whose
  site, what is asked, the figure, how it was got, whose figures those are, and
  the address, which on paper and in a picture has to be readable, not a link.
-->
<script>
  import Mark from "./Mark.svelte";
  import { lang } from "./stores.js";
  import { COPY, t } from "./content.js";
  import { dateLong } from "./format.js";
  import { SHARE_DOMAIN } from "./view/sheet.js";

  /**
   * @type {{
   *   sheet: import("./view/sheet.js").Sheet,
   *   day?: string,
   *   art?: import("svelte").Snippet | null,
   * }}
   *   `day` is the day it was worked out on, `YYYY-MM-DD`; `art` is a drawing
   *   the page's own figure needs beside it, as a map.
   */
  const { sheet, day = "", art = null } = $props();

  /** A page's label may be the end of a sentence there, and here it is a line. */
  const line = (label) => label.charAt(0).toUpperCase() + label.slice(1);
</script>

{#snippet rows(list)}
  <div class:two={list.length > 16}>
    {#each list as [label, value, sum], i (i)}
      <p class="r" class:sum><span>{line(label)}</span> <span class="v">{value}</span></p>
    {/each}
  </div>
{/snippet}

<div class="sheet">
  <p class="hd">
    <b><Mark size={18} />{SHARE_DOMAIN}</b>
    <span>{day ? dateLong(day, $lang) : ""}</span>
  </p>
  <p class="q">{sheet.title}{sheet.example ? ` (${t(COPY.sheetExample, $lang)})` : ""}</p>
  <p class="a">{sheet.value}</p>
  <p class="k">{sheet.says}</p>
  {@render art?.()}
  {#if sheet.asked?.length}
    <p class="h">{t(COPY.sheetAsked, $lang)}</p>
    {@render rows(sheet.asked)}
  {/if}
  {#if sheet.lines?.length}
    <p class="h">{t(COPY.sheetLines, $lang)}</p>
    {@render rows(sheet.lines)}
  {/if}
  {#if sheet.note}<p class="n">{sheet.note}</p>{/if}
  <div class="ft">
    <p class="h">{t(COPY.sheetSources, $lang)}</p>
    {#each sheet.sources as source, i (i)}<p>{source}</p>{/each}
    <p class="at">{sheet.address}</p>
  </div>
</div>

<style>
  .sheet {
    box-sizing: border-box;
    width: 100%;
    max-width: 27rem;
    padding: 16px 18px 14px;
    font-size: var(--fs-body);
    line-height: 1.4;
    color: var(--ink);
    background: var(--surface);
  }
  p {
    margin: 0;
  }
  .hd {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 14px;
    padding-bottom: 7px;
    margin-bottom: 11px;
    border-bottom: 1px solid var(--line);
  }
  .hd b {
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }
  .hd span,
  .h,
  .ft {
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .q {
    font-family: var(--serif);
    font-size: var(--fs-h3);
    font-weight: 700;
    line-height: 1.25;
  }
  .a {
    margin-top: 4px;
    font-size: var(--fs-figure);
    font-weight: 700;
    line-height: 1.15;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
  }
  .k {
    color: var(--ink-2);
  }
  .h {
    margin: 12px 0 1px;
    font-weight: 600;
  }
  .n {
    margin-top: 10px;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  /* A figure stays on one line. A value in words folds where the longest word of
     its label needs the room, which on a 320 px phone it does. */
  .r {
    display: grid;
    grid-template-columns: minmax(min-content, 1fr) fit-content(60%);
    align-items: baseline;
    gap: 14px;
    padding: 4px 0;
    border-bottom: 1px solid var(--line-2);
  }
  .r .v {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  /* More lines than a sheet is tall, and each a name and a figure. The width is
     the longest name's with its figure: a narrower phone has one column. */
  .two {
    columns: 8.5rem 2;
    column-gap: 22px;
  }
  .two .r {
    gap: 8px;
    font-size: var(--fs-small);
    break-inside: avoid;
  }
  .sum {
    font-weight: 700;
  }
  .ft {
    line-height: 1.45;
  }
  .ft .at {
    margin-top: 6px;
    color: var(--ink);
  }
</style>
