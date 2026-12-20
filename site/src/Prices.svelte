<script>
  /**
   * `/ceni/`, the price list: every item Bulgaria's basket weights, and what
   * its price did since the euro, over twelve months and since 2020.
   *
   * The search box and the list are the page, on the first screen of a phone.
   * Every row is in the served HTML in the default order, so a crawler and a
   * reader without JavaScript get the whole list; the bundle adds the search
   * and the other orders. The wiring is `view/prices.js`.
   */
  import { onMount } from "svelte";
  import { lang, langHref } from "./lib/stores.js";
  import SiteFooter from "./lib/SiteFooter.svelte";
  import SiteHeader from "./lib/SiteHeader.svelte";
  import DataLate from "./components/DataLate.svelte";
  import JumpTo from "./components/JumpTo.svelte";
  import { COPY, t } from "./lib/content.js";
  import { loadAll } from "./lib/data.js";
  import { payloadsFor } from "./lib/payloads.js";
  import { dataAge, dataNotice } from "./lib/view/freshness.js";
  import { statusLettersUsed } from "./lib/view/market.js";
  import {
    MOVER_MIN_WEIGHT_PCT,
    WINDOWS,
    barLength,
    barScale,
    headlineMovers,
    priceList,
    queryTerms,
    rowId,
    rowMatches,
    rowParts,
    rowUrl,
    sortedRows,
    startSort,
  } from "./lib/view/prices.js";
  import { httpUrl, integer, monthShort, number, percentSigned } from "./lib/format.js";

  const { payloads = null, servedLang = null, fragment = "" } = $props();

  if (servedLang) lang.set(servedLang);

  let data = $state(payloads ?? {});
  let notice = $state(null);

  onMount(async () => {
    if (!payloads) data = await loadAll("prices");
    notice = dataNotice({ age: dataAge(data, payloadsFor("prices")), ready: true });
  });

  const list = $derived(priceList(data));
  const total = $derived(list.splits.total);
  // The window and the order are the reader's; the page opens on the first
  // and on whatever a link to a group asked for (`view/prices.js#startSort`).
  let win = $state("euro");
  let sort = $state(startSort(priceList(payloads ?? {}).rows, fragment));
  let priceQuery = $state("");
  let field = $state();
  // The row a link named. `:target` alone cannot say it: the browser fixed
  // its target in the served HTML, and the mount replaced that row.
  let mark = $state(fragment.toLowerCase());

  const ordered = $derived(sortedRows(list.rows, sort, win));
  const parts = $derived(rowParts(ordered, sort));
  const windows = $derived(WINDOWS.filter((w) => list.windows[w]));
  const terms = $derived(queryTerms(priceQuery));
  const shown = $derived(new Set(list.rows.filter((r) => rowMatches(r, terms)).map((r) => r.code)));
  const top = $derived(headlineMovers(list.rows, win));
  const scale = $derived(barScale(list.rows, win));
  const flags = $derived(statusLettersUsed(list.rows.map((r) => ({ f: r.flags.join("") }))));
  const law = $derived(httpUrl(list.law));
  const weightYear = $derived(String(list.weightYear ?? ""));

  const pct = (x) => percentSigned(x, 1, $lang);
  const share = (w) => `${number(w, w < 0.1 ? 3 : 2, $lang)}%`;
  const month = (m) => monthShort(m, $lang);
  const line = $derived(share(MOVER_MIN_WEIGHT_PCT));

  const WINDOW_NAME = { euro: COPY.prcWinEuro, y1: COPY.prcWinY1, long: COPY.prcWinLong };
  const SORT_NAME = {
    rise: COPY.prcSortRise,
    fall: COPY.prcSortFall,
    weight: COPY.prcSortWeight,
    tree: COPY.prcSortTree,
  };
  const PART_HEAD = {
    movers: COPY.prcPartMovers,
    small: COPY.prcPartSmall,
    groups: COPY.prcPartGroups,
  };
  const TOP_LEAD = { euro: COPY.prcTopEuro, y1: COPY.prcTopY1, long: COPY.prcTopLong };
  const FLAG = { b: COPY.mktFlagB, e: COPY.mktFlagE, p: COPY.mktFlagP, d: COPY.mktFlagD };

  const windowName = (w) => t(WINDOW_NAME[w], $lang, { y: list.windows.long?.year ?? "" });
  const span = (w) => {
    const at = list.windows[w];
    return { from: at?.from ? month(at.from) : "", to: at?.to ? month(at.to) : "" };
  };

  /** What a change cell prints, and what it prints where there is no change. */
  function cell(row, w) {
    const v = row.change[w];
    if (Number.isFinite(v)) return pct(v);
    if (w === "y1") return t(COPY.prcNoRate, $lang);
    return row.firstDecember ? t(COPY.prcStartsLate, $lang, { m: month(row.firstDecember) }) : "—";
  }
  const tone = (v) => (!Number.isFinite(v) ? "gap" : v > 0 ? "up" : v < 0 ? "down" : "");
  const bar = (row, w) =>
    w === win ? (barLength(row.change[w], scale)?.toFixed(3) ?? null) : null;
</script>

<!-- The † on a Bulgarian name that is our translation (`prcOurs` says what it means). -->
{#snippet named(row)}{row.name[$lang]}{#if row.ours && $lang === "bg"}<sup>†</sup>{/if}{/snippet}

<svelte:window onhashchange={() => (mark = location.hash.slice(1).toLowerCase())} />

<SiteHeader page="/ceni/" tagline={COPY.prcTagline} />

<main id="main" class="prices wrap">
  <h1>{t(COPY.prcH1, $lang)}</h1>

  <DataLate {notice} inset />

  {#if top.riser || top.faller}
    <div class="top">
      <p>{t(TOP_LEAD[win], $lang, { ...span(win), w: line })}</p>
      <ul>
        {#each [top.riser, top.faller].filter(Boolean) as row (row.code)}
          <li>
            <a
              class="mover {tone(row.change[win])}"
              href="#{rowId(row.code)}"
              onclick={() => shown.has(row.code) || (priceQuery = "")}
            >
              <span class="sr">
                {t(row.change[win] > 0 ? COPY.prcRose : COPY.prcFell, $lang)}
              </span>
              <b class="mono">{pct(row.change[win])}</b>
              <span class="nm">{row.name[$lang]}</span>
            </a>
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  <!-- `blank` takes the box off paper: an empty one prints its hint, which
       is a prompt and not what the sheet was filtered by. -->
  <div class="finder" class:blank={!terms.length}>
    <label for="prc-q">{t(COPY.prcSearchLabel, $lang)}</label>
    <span class="box">
      <input
        id="prc-q"
        type="search"
        bind:this={field}
        bind:value={priceQuery}
        placeholder={t(COPY.prcSearchHint, $lang)}
        autocomplete="off"
        spellcheck="false"
        enterkeyhint="search"
      />
      <!-- Ours rather than the browser's: that «×» is a few pixels wide and
           a screen reader is given no name for it. -->
      {#if terms.length}
        <button
          type="button"
          class="clear"
          aria-label={t(COPY.prcClear, $lang)}
          onclick={() => ((priceQuery = ""), field.focus())}
        >
          ×
        </button>
      {/if}
    </span>
  </div>
  <div class="bar">
    <p class="count" aria-live="polite">
      {#if !terms.length}
        {t(COPY.prcCountAll, $lang, { n: integer(list.rows.length, $lang) })}
      {:else if shown.size}
        {t(COPY.prcCount, $lang, {
          k: integer(shown.size, $lang),
          n: integer(list.rows.length, $lang),
        })}
      {:else}
        {t(COPY.prcNone, $lang)}
        <JumpTo to="prc-q">{t(COPY.prcNoneTry, $lang)}</JumpTo>
      {/if}
    </p>
    <!-- A list rather than four buttons: the order is one choice of four, and
         on a phone four buttons are a row of the first screen the list needs. -->
    <label class="sorter">
      {t(COPY.prcSortLabel, $lang)}
      <select bind:value={sort}>
        {#each Object.keys(SORT_NAME) as s (s)}
          <option value={s}>{t(SORT_NAME[s], $lang)}</option>
        {/each}
      </select>
    </label>
    <div class="seg" role="group" aria-label={t(COPY.prcWinLabel, $lang)}>
      {#each windows as w (w)}
        <button type="button" aria-pressed={win === w} onclick={() => (win = w)}>
          {windowName(w)}
        </button>
      {/each}
    </div>
  </div>

  {#if list.rows.length}
    <table class="fig-table figs plist" data-w={win} data-sort={sort}>
      <caption>
        {t(COPY.prcCaption, $lang, { to: month(list.refPeriod) })}
      </caption>
      <thead>
        <tr>
          <th scope="col">{t(COPY.prcColItem, $lang)}</th>
          {#each windows as w (w)}
            <th
              scope="col"
              class="num"
              data-w={w}
              aria-sort={w === win && sort === "rise"
                ? "descending"
                : w === win && sort === "fall"
                  ? "ascending"
                  : undefined}
            >
              {windowName(w)}
            </th>
          {/each}
          <th scope="col" class="lnk"><span class="sr">{t(COPY.prcColCheck, $lang)}</span></th>
        </tr>
      </thead>
      {#if total}
        <tbody class="ref">
          <tr id="cp00" class:mark={mark === "cp00"}>
            <th scope="row">
              <span class="nm">{@render named(total)}</span>
              <span class="meta">{t(COPY.prcTotalMeta, $lang)}</span>
            </th>
            {#each windows as w (w)}
              <td class="num {tone(total.change[w])}" data-w={w}>{pct(total.change[w])}</td>
            {/each}
            <td class="lnk">
              <a
                class="tap"
                href={rowUrl(total, win)}
                rel="noopener"
                aria-label={t(COPY.prcCheck, $lang)}
              >
                ↗
              </a>
            </td>
          </tr>
        </tbody>
      {/if}
      {#each parts as part (part.key)}
        <tbody>
          {#if part.key !== "tree"}
            <tr class="part" hidden={!part.rows.some((r) => shown.has(r.code))}>
              <th colspan={windows.length + 2} scope="colgroup">
                {t(PART_HEAD[part.key], $lang, { w: line })}
              </th>
            </tr>
          {/if}
          {#each part.rows as row (row.code)}
            <tr
              id={rowId(row.code)}
              hidden={!shown.has(row.code)}
              class:mark={row.ids.includes(mark)}
              style:--d={sort === "tree" ? row.depth : null}
            >
              <th scope="row">
                {#each row.ids.filter((id) => id !== rowId(row.code)) as id (id)}<span {id}
                  ></span>{/each}<span class="nm">{@render named(row)}</span>
                <span class="meta">
                  {row.within[$lang]
                    ? t(COPY.prcShareIn, $lang, { w: share(row.weight), g: row.within[$lang] })
                    : t(COPY.prcShare, $lang, { w: share(row.weight) })}
                </span>
              </th>
              {#each windows as w (w)}
                <td class="num {tone(row.change[w])}" data-w={w} style:--m={bar(row, w)}>
                  {cell(row, w)}{#if row.flags.length && w === win}<sup class="flag">
                      {row.flags.join("")}
                    </sup>{/if}
                </td>
              {/each}
              <td class="lnk">
                <a
                  class="tap"
                  href={rowUrl(row, win) ?? rowUrl(row, "euro")}
                  rel="noopener"
                  aria-label={t(COPY.prcCheck, $lang)}
                >
                  ↗
                </a>
              </td>
            </tr>
          {/each}
        </tbody>
      {/each}
    </table>
    {#if $lang === "bg" && [total, ...list.rows].some((r) => r?.ours)}
      <p class="note">{t(COPY.prcOurs, $lang)}</p>
    {/if}
    {#if flags.length}
      <p class="note">
        {t(COPY.mktFlagsLead, $lang)}
        {flags.map((letter) => t(FLAG[letter], $lang)).join("; ")}.
      </p>
    {/if}
  {/if}

  {#if list.splits.pairs.length}
    <section id="split">
      <h2>{t(COPY.prcSplitHead, $lang)}</h2>
      <p>{t(COPY.prcSplitLede, $lang)} {t(COPY.prcSplitAp, $lang)}</p>
      <table class="fig-table figs split" data-w={win}>
        <caption>{t(COPY.prcSplitCaption, $lang, { to: month(list.refPeriod) })}</caption>
        <thead>
          <tr>
            <th scope="col">{t(COPY.prcSplitColPart, $lang)}</th>
            {#each windows as w (w)}
              <th scope="col" class="num" data-w={w}>{windowName(w)}</th>
            {/each}
            <th scope="col" class="lnk"><span class="sr">{t(COPY.prcColCheck, $lang)}</span></th>
          </tr>
        </thead>
        {#each list.splits.pairs as pair (pair.left.code)}
          <tbody>
            {#each [pair.left, pair.right] as half (half.code)}
              <tr>
                <th scope="row">
                  <span class="nm">{@render named(half)}</span>
                  <span class="meta">{t(COPY.prcShare, $lang, { w: share(half.weight) })}</span>
                </th>
                {#each windows as w (w)}
                  <td class="num {tone(half.change[w])}" data-w={w}>{cell(half, w)}</td>
                {/each}
                <td class="lnk">
                  <a
                    class="tap"
                    href={rowUrl(half, win)}
                    rel="noopener"
                    aria-label={t(COPY.prcCheck, $lang)}
                  >
                    ↗
                  </a>
                </td>
              </tr>
            {/each}
          </tbody>
        {/each}
      </table>
      {#if $lang === "bg" && list.splits.pairs.some((p) => p.left.ours || p.right.ours)}
        <p class="note">{t(COPY.prcOurs, $lang)}</p>
      {/if}
    </section>
  {/if}

  <p class="to-calc">
    {t(COPY.prcToCalc, $lang)}
    <a href={langHref("/", $lang)}>{t(COPY.prcToCalcLink, $lang)}</a>
  </p>

  <details class="how" id="method">
    <summary class="tap">
      {t(COPY.prcHowHead, $lang)}<span class="plus" aria-hidden="true">+</span>
    </summary>
    <ol>
      {#if list.windows.euro}
        <li>{t(COPY.prcHowEuro, $lang, span("euro"))}</li>
      {/if}
      <li>{t(COPY.prcHowY1, $lang, span("y1"))}</li>
      {#if list.windows.long}
        <li>{t(COPY.prcHowLong, $lang, { ...span("long"), y: list.windows.long.year })}</li>
      {/if}
      <li>{t(COPY.prcHowWeight, $lang, { wy: weightYear })}</li>
      <li>{t(COPY.prcHowAverage, $lang)}</li>
      <li>{t(COPY.prcHowOne, $lang)}</li>
      <li>
        {t(COPY.prcHowNames, $lang)}
        {#if law}<a href={law} rel="noopener">{t(COPY.prcHowLaw, $lang)}</a>{/if}
      </li>
      <li>{t(COPY.prcHowSource, $lang)}</li>
    </ol>
  </details>
</main>

<SiteFooter page="prices" />

<style>
  .top p {
    margin: 0 0 6px;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .top ul {
    list-style: none;
    margin: 0 0 12px;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  /* Side by side while each is nine of its own letters wide, one under the
     other past that: at 200% text a phone's half is narrower than
     «Пътнически», and a clamped name cut that word in two. */
  .top li {
    flex: 1 1 9em;
    min-width: 0;
  }
  .mover {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 44px;
    box-sizing: border-box;
    padding: 8px 12px;
    border-radius: var(--radius);
    text-decoration: none;
    color: var(--ink);
    font-size: var(--fs-small);
    line-height: 1.3;
  }
  .mover b {
    font-size: var(--fs-lead);
    line-height: 1.2;
  }
  /* Two lines of the name at most: the tile is a way into the row, which
     carries the whole of it. */
  .mover .nm {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .mover.up {
    background: var(--erode-soft);
  }
  .mover.down {
    background: var(--real-soft);
  }
  .mover.up b {
    color: var(--erode-ink);
  }
  .mover.down b {
    color: var(--real-ink);
  }
  .finder {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .finder label {
    font-weight: 600;
  }
  .finder .box {
    position: relative;
    display: flex;
    flex: 1;
    min-width: 0;
  }
  .finder input {
    flex: 1;
    min-width: 0;
    min-height: 44px;
    box-sizing: border-box;
    padding: 8px 44px 8px 12px;
    font: inherit;
    font-size: var(--fs-lead);
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
  }
  .finder input::-webkit-search-cancel-button {
    appearance: none;
  }
  .clear {
    position: absolute;
    inset: 0 0 0 auto;
    width: 44px;
    padding: 0;
    font: inherit;
    font-size: var(--fs-lead);
    line-height: 1;
    color: var(--muted);
    background: transparent;
    border: 0;
    cursor: pointer;
  }
  .clear:hover {
    color: var(--ink);
  }
  /* A phone reads the count and the order on one row and the windows on the
     next; a wide screen puts all three on one. A row that does not fit, as at
     200% text, wraps rather than widen the page. */
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    margin: 6px 0;
  }
  .bar .count {
    flex: 1 1 8em;
  }
  .bar .seg {
    order: 1;
    flex-basis: 100%;
  }
  @media (min-width: 640px) {
    .bar .seg {
      order: 0;
      flex-basis: auto;
    }
    .bar .sorter {
      order: 1;
    }
  }
  .count {
    margin: 0;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .sorter {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    font-size: var(--fs-small);
    color: var(--muted);
  }
  .sorter select {
    min-height: 44px;
    padding: 0 8px;
    font: inherit;
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
  }
  .seg {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .seg button {
    min-height: 44px;
    padding: 0 10px;
    font: inherit;
    font-size: var(--fs-small);
    color: var(--ink-2);
    background: transparent;
    border: 1px solid var(--control-line);
    border-radius: var(--radius);
    cursor: pointer;
  }
  .seg button[aria-pressed="true"] {
    color: var(--real-ink);
    background: var(--real-soft);
    border-color: var(--real);
    font-weight: 600;
  }
  .plist {
    margin-top: 12px;
    font-variant-numeric: tabular-nums;
  }
  /* Row cells are styled from the table down rather than by class: 300 rows
     carrying a scoping class each is a fifth of the page's HTML. */
  .plist :global(tbody th) {
    padding-left: calc(var(--d, 0) * 14px);
  }
  .figs :global(.nm) {
    display: block;
  }
  /* A word longer than its column breaks rather than push the figure off a
     phone at 200% text: the figure is what the row is for. */
  .figs :global(.nm),
  .figs :global(.meta) {
    hyphens: auto;
    overflow-wrap: anywhere;
  }
  .figs :global(.meta) {
    display: block;
    font-size: var(--fs-fine);
    font-weight: 400;
    color: var(--muted);
  }
  .figs :global(td.up) {
    color: var(--erode-ink);
  }
  .figs :global(td.down) {
    color: var(--real-ink);
  }
  .plist :global(td.gap) {
    color: var(--muted);
    font-size: var(--fs-fine);
  }
  /* The chosen window's change as a band behind its figure, grown from the
     right where the digits sit: the -ink colour on its -soft band is the pair
     tokens.css holds to AA. */
  .plist :global(td[style]) {
    padding-left: 8px;
    background: linear-gradient(
      to left,
      var(--bar) calc(var(--m) * 100%),
      transparent calc(var(--m) * 100%)
    );
  }
  .plist :global(td.up) {
    --bar: var(--erode-soft);
  }
  .plist :global(td.down) {
    --bar: var(--real-soft);
  }
  @media screen and (min-width: 640px) {
    .plist :global(td[style]) {
      width: 9rem;
    }
  }
  .plist :global(tr.part th) {
    padding-top: 12px;
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--muted);
  }
  .plist :global(tbody.ref tr:not(.mark) > *) {
    background: var(--paper-2);
  }
  /* `tr.mark` is fig-table.css's tint; these carry it to a reader with no
     JavaScript, whose rows the browser's own jump does name. */
  .plist :global(tr:target),
  .plist :global(tr:has(:target)) {
    background: var(--real-soft);
  }
  /* The skip link's target and every row a link names clear the sticky
     masthead, as it measures itself. Until it has, and with no JavaScript,
     as if it were a phone's two rows: low on a desktop, never under the bar. */
  main.prices,
  .plist :global(tr),
  .plist :global(th > span[id]) {
    scroll-margin-top: calc(var(--masthead-h, 100px) + 8px);
  }
  /* A column's name may take two lines and break inside a long word: held
     whole, «кошницата» or a window's name is what widens the split table
     past a phone at 200% text. */
  .figs :global(thead th) {
    white-space: normal;
    hyphens: auto;
    overflow-wrap: anywhere;
  }
  /* In the middle of its row, so the hit area a thumb gets stays inside it. */
  .figs :global(.lnk) {
    width: 44px;
    text-align: center;
    vertical-align: middle;
    padding-right: 0;
  }
  /* A thumb wide in its own right, so the column cannot be squeezed under it
     at 200% text and leave the hit area hanging past the page's edge. */
  .figs :global(.lnk a) {
    display: block;
    width: 44px;
    text-decoration: none;
    color: var(--real);
  }
  .plist :global(sup.flag) {
    margin-left: 2px;
    color: var(--muted);
  }
  /* A phone shows the chosen window and nothing else; every window's figure is
     still in the cell, for a crawler and for the wider screens. So does paper,
     where the one address a row prints is the chosen window's. */
  @media (max-width: 639.98px), print {
    .figs[data-w="euro"] :global([data-w]:not([data-w="euro"])),
    .figs[data-w="y1"] :global([data-w]:not([data-w="y1"])),
    .figs[data-w="long"] :global([data-w]:not([data-w="long"])) {
      display: none;
    }
  }
  @media (max-width: 639.98px) {
    /* One column of figures, named by the pressed button right above it; the
       header row stays for a screen reader. */
    .plist :global(thead) {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .note {
    font-size: var(--fs-fine);
    color: var(--muted);
  }
  #split {
    margin-top: 36px;
  }
  .to-calc {
    margin-top: 28px;
  }

  /* On paper the list is the one the reader left: the rows the search kept,
     in the order and the window chosen. A row's address goes on a line of its
     own under it, because its «↗» column is a thumb wide and an address set
     there is a ribbon over the rows below. A row the search hid keeps
     `hidden`, which a `display` here would undo. */
  @media print {
    .finder.blank {
      display: none;
    }
    .figs,
    .figs :global(caption),
    .figs :global(thead),
    .figs :global(tbody) {
      display: block;
    }
    .figs :global(tr:not([hidden])) {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 7rem;
      align-items: baseline;
      border-bottom: 1px solid var(--rule);
    }
    .figs :global(th),
    .figs :global(td) {
      width: auto;
      border-bottom: 0;
    }
    .figs :global(tr.part th),
    .figs :global(td.lnk) {
      grid-column: 1 / -1;
    }
    .figs :global(td.lnk) {
      width: auto;
      padding: 0 0 6px;
      text-align: left;
    }
    .figs :global(th.lnk) {
      display: none;
    }
    .figs :global(.lnk a) {
      width: auto;
      font-size: 0;
    }
    .figs :global(.lnk a::after) {
      position: static;
      z-index: auto;
    }
  }
</style>
