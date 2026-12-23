<script>
  /**
   * The way between the city pages, and between the sections of the page it
   * sits on: every city folded under one button, the sections as a row of
   * links. `/market/` and every `/market/<city>/` draw it, and `/how/` draws the
   * section row alone (no `pick`), so a reader learns it once; it works without
   * a script: a `<details>` and plain links.
   *
   * Every entry takes its taps over 44px (`docs/design.md` §"A thumb gets
   * 44px"), and under a coarse pointer the rows are pitched apart so no two of
   * those areas overlap.
   */
  import { lang, langHref } from "./stores.js";
  import { euro } from "./format.js";

  /**
   * @type {{label: string, pick?: string, rows?: Array<{code: string, href: string,
   *   bgName: string, enName: string, eurPerM2: number}>, current?: string|null,
   *   links?: Array<{href: string, label: string, opens?: string}>}}
   */
  const { label, pick = "", rows = [], current = null, links = [] } = $props();

  // A folded section opens as well as being scrolled to, or the link lands on
  // a closed disclosure and says nothing.
  const opener = (id) => (id ? () => document.getElementById(id)?.setAttribute("open", "") : null);

  /**
   * The row stays under the masthead while the page scrolls, by the masthead's
   * own rule (`SiteHeader.svelte`): only if the two together take no more than
   * a fifth of the window. Only on the masthead's wide screen, too: on a phone
   * an open city list would be stuck over the page it was opened on. Measured
   * closed, so an open list scrolls in its own box rather than letting the row
   * go. `--move-h` is what it covers, for the landing margins it serves.
   */
  let nav = $state();
  let stuck = $state(false);
  /** The masthead's breakpoint for its own wide bar. */
  const WIDE = "(min-width: 960px)";
  /** The strip `.stuck::after` draws under the row: 8px of paper and a rule. */
  const STRIP = 9;
  $effect(() => {
    const el = nav;
    if (!el) return;
    const root = document.documentElement;
    const list = el.querySelector("details");
    const open = () => Boolean(list?.open);
    const wide = matchMedia(WIDE);
    const measure = () => {
      // The row plus the strip drawn under it, which takes no room of its own.
      const covers = el.offsetHeight + STRIP;
      if (!open()) {
        const above = parseFloat(getComputedStyle(root).getPropertyValue("--masthead-h")) || 0;
        stuck = wide.matches && above + covers <= innerHeight / 5;
      }
      const value = `${stuck && !open() ? covers : 0}px`;
      // Written only when it changes: the write is itself a change to the
      // root's style, which is what the observer below listens for.
      if (root.style.getPropertyValue("--move-h") !== value) {
        root.style.setProperty("--move-h", value);
      }
    };
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(el);
    // The masthead writes its height onto the root's style when it changes.
    const masthead = new MutationObserver(measure);
    masthead.observe(root, { attributes: true, attributeFilter: ["style"] });
    list?.addEventListener("toggle", measure);
    addEventListener("resize", measure);
    wide.addEventListener("change", measure);
    return () => {
      sizes.disconnect();
      masthead.disconnect();
      list?.removeEventListener("toggle", measure);
      removeEventListener("resize", measure);
      wide.removeEventListener("change", measure);
      root.style.removeProperty("--move-h");
    };
  });
</script>

<nav class="move" class:stuck aria-label={label} bind:this={nav}>
  {#if pick}
    <details class="switch">
      <summary class="disclose">
        <span class="dc-caret" aria-hidden="true">›</span>
        {pick}
      </summary>
      <!-- Said once over the list and not on each row, which at 200% text has
           no room for a unit: a bare «1993 €» beside a city reads as the
           price of a home there. -->
      <p class="unit">{$lang === "en" ? "Asking price per m²" : "Обявена цена на кв. м"}</p>
      <ul class="all">
        {#each rows as row (row.code)}
          <li>
            <a
              href={langHref(row.href, $lang)}
              aria-current={row.code === current ? "page" : undefined}
              class:here={row.code === current}
            >
              <span>{$lang === "en" ? row.enName : row.bgName}</span>
              <span>{euro(row.eurPerM2, $lang)}</span>
            </a>
          </li>
        {/each}
      </ul>
    </details>
  {/if}
  {#each links as link (link.href)}
    <a class="tap" href={link.href} onclick={opener(link.opens)}>{link.label}</a>
  {/each}
</nav>

<style>
  .move {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 8px;
    margin-top: 14px;
  }
  /* Under the masthead's stuck height, on the paper's own ground so the page
     scrolls under it rather than through it. The strip under the chips is
     drawn outside the box: a box that grew as it stuck would be measured
     taller, and could let go and catch again on every resize. */
  .move.stuck {
    position: sticky;
    top: var(--masthead-h, 0px);
    z-index: 40;
    background: var(--paper);
  }
  .move.stuck::after {
    content: "";
    position: absolute;
    inset: 100% 0 auto;
    height: 8px;
    background: var(--paper);
    border-bottom: 1px solid var(--line);
    /* Paint only: a tap there belongs to the chip whose hit area it covers. */
    pointer-events: none;
  }
  .move.stuck .all {
    max-height: calc(60vh - var(--masthead-h, 0px));
    overflow-y: auto;
  }
  /* Links go nowhere on a sheet, and `print.css` opens every fold: the city list
     would take the first one from the figure. */
  @media print {
    .move {
      display: none;
    }
  }
  /* Closed, the city list is the first chip of the row; open, it takes the
     row, so the names are laid out at the page's width. */
  .switch {
    flex: 0 0 auto;
  }
  .switch[open] {
    flex-basis: 100%;
  }
  /* Small enough that ten of them take three rows on a phone, under the
     sentence and above the first tiles. */
  .move > a {
    display: inline-block;
    font-size: var(--fs-meta);
    padding: 5px 11px;
    border: 1px solid var(--control-line);
    border-radius: var(--radius-pill);
    color: var(--ink);
    text-decoration: none;
    cursor: pointer;
  }
  @media (hover: hover) {
    .move > a:hover {
      background: var(--wash);
    }
  }
  .all {
    list-style: none;
    margin: 10px 0 0;
    padding: 0;
    display: grid;
    /* `min()`, or at 200% text one column is wider than a 320px page. */
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 10.5rem), 1fr));
    gap: 2px 16px;
  }
  .unit {
    margin: 10px 0 0;
    font-size: var(--fs-meta);
    color: var(--muted);
  }
  .unit + .all {
    margin-top: 4px;
  }
  .all a {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 4px;
    border-bottom: 1px solid var(--rule);
    color: var(--ink);
    text-decoration: none;
    font-size: var(--fs-meta);
  }
  .all a:hover {
    color: var(--real-ink);
  }
  .all a.here {
    font-weight: 600;
    color: var(--real-ink);
  }
  .all span + span {
    font-variant-numeric: tabular-nums;
    color: var(--muted);
  }
  /* A chip is just under 34px tall and its hit area 44px, so rows of chips 8px apart
     would hand part of each one's area to the row under it; and a city in the
     list is a 30px row in a column of them. Both are pitched apart for a
     finger, and a desk keeps the density. */
  @media (pointer: coarse) {
    .move {
      row-gap: 11px;
    }
    .all {
      row-gap: 0;
    }
    .all a {
      min-height: 44px;
      align-items: center;
      padding-block: 0;
    }
  }
</style>
