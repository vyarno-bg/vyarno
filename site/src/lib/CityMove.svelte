<script>
  /**
   * The way between the city pages, and between the sections of the page it
   * sits on: every city folded under one button, the sections as a row of
   * links. `/market/` and every `/market/<city>/` draw it, so a reader learns it
   * once, and it works without a script: a `<details>` and plain links.
   *
   * Every entry takes its taps over 44px (`docs/design.md` §"A thumb gets
   * 44px"), and under a coarse pointer the rows are pitched apart so no two of
   * those areas overlap.
   */
  import { lang, langHref } from "./stores.js";
  import { euro } from "./format.js";

  /**
   * @type {{label: string, pick: string, rows?: Array<{code: string, href: string,
   *   bgName: string, enName: string, eurPerM2: number}>, current?: string|null,
   *   links?: Array<{href: string, label: string, opens?: string}>}}
   */
  const { label, pick, rows = [], current = null, links = [] } = $props();

  // A folded section opens as well as being scrolled to, or the link lands on
  // a closed disclosure and says nothing.
  const opener = (id) => (id ? () => document.getElementById(id)?.setAttribute("open", "") : null);
</script>

<nav class="move" aria-label={label}>
  <details class="switch">
    <summary class="tap">{pick}</summary>
    <ul class="all">
      {#each rows as row (row.code)}
        <li>
          <a
            href={langHref(row.href, $lang)}
            aria-current={row.code === current ? "page" : undefined}
            class:here={row.code === current}
          >
            <span>{$lang === "en" ? row.enName : row.bgName}</span>
            <span class="mono">{euro(row.eurPerM2, $lang)}</span>
          </a>
        </li>
      {/each}
    </ul>
  </details>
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
  .switch > summary,
  .move > a {
    display: inline-block;
    font-size: var(--fs-small);
    line-height: 1.4;
    padding: 4px 11px;
    border: 1px solid var(--line-2);
    border-radius: 999px;
    color: var(--ink);
    text-decoration: none;
    cursor: pointer;
  }
  .switch > summary {
    border-color: var(--real);
    color: var(--real-ink);
    font-weight: 600;
  }
  .switch[open] > summary {
    background: var(--real-soft);
  }
  .all {
    list-style: none;
    margin: 10px 0 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(10.5rem, 1fr));
    gap: 2px 16px;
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
  .all .mono {
    color: var(--muted);
  }
  /* A chip is 28px tall and its hit area 44px, so rows of chips 8px apart
     would hand part of each one's area to the row under it; and a city in the
     list is a 30px row in a column of them. Both are pitched apart for a
     finger, and a desk keeps the density. */
  @media (pointer: coarse) {
    .move {
      row-gap: 16px;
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
