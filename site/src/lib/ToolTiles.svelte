<!--
  A set of tools drawn as tiles: icon, name and the live figure `view/nav.js`
  allows it, or the one line it promises where it has none. The calculator's
  «Още във Вярно» and every group on `/vsichko/` are this component, so a tool
  looks the same wherever a reader meets it.

  Everything in a tile is decided by a published payload or by `nav.js`, none of
  it by the reader, so it is prerendered with the rest of the page: a crawler
  and a reader without JavaScript are told what is on the site too.

    tools    `nav.js` entries, in the order to draw them
    figures  `view/nav.js#toolFigures`, or null for none
    rows     the directory's form, promise and figure both, one per line on a
             phone; tiles otherwise, two to a row there
-->
<script>
  import { langHref } from "$lib/stores.js";
  import Icon from "$lib/Icon.svelte";

  const { tools, figures = null, rows = false } = $props();
</script>

<div class="tile-box">
  <ul class="tiles" class:rows>
    {#each tools as tool (tool.id)}
      {@const fig = figures?.[tool.id]}
      <li>
        {#each ["bg", "en"] as l (l)}
          <a class="tile l-{l}" href={langHref(tool.href, l)}>
            <span class="badge"><Icon name={tool.icon} /></span>
            <span class="text">
              <span class="name">{tool.label[l]}</span>
              <!-- One line a tile: the figure says what the tool is about better
                 than a second sentence does, and nine tiles of both are a page. -->
              {#if rows || !fig}<span class="says">{tool.says[l]}</span>{/if}
              {#if fig}
                <span class="fig">
                  <b>{fig.value[l]}</b>
                  {fig.what[l]}
                  {#if fig.assumes}<span class="assumes">{fig.assumes[l]}</span>{/if}
                </span>
                <small>{fig.source[l]}</small>
              {/if}
            </span>
          </a>
        {/each}
      </li>
    {/each}
  </ul>
</div>

<style>
  /**
   * One, two or three to a row by the box the tiles are in, measured in the
   * reader's own text size, so 200% text gives one. The last tile takes what
   * is left of its row at every count: a hole at the end reads as a tile that
   * failed to load. `rows` is a list until there is room for three.
   * `display` on `.tile` alone: it is half of a language pair.
   */
  .tile-box {
    container-type: inline-size;
  }
  .tiles {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  @container (min-width: 20rem) {
    .tiles:not(.rows) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .tiles:not(.rows) li:last-child:nth-child(odd) {
      grid-column: 1 / -1;
    }
  }
  /* Where a tile is wide the name stands beside the icon. */
  @container (min-width: 44rem) {
    .tiles:not(.rows) .tile {
      flex-flow: row wrap;
      align-items: center;
      align-content: flex-start;
      gap: 6px 12px;
    }
    .tiles:not(.rows) .text {
      display: contents;
    }
    .tiles:not(.rows) .name {
      flex: 1 1 calc(100% - 52px);
    }
    .tiles:not(.rows) :is(.says, .fig, small) {
      flex: 1 1 100%;
    }
    .tiles.tiles {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 14px;
    }
    .tiles.tiles li:last-child:nth-child(n) {
      grid-column: auto;
    }
    .tiles.tiles li:last-child:nth-child(3n + 1) {
      grid-column: 1 / -1;
    }
    .tiles.tiles li:last-child:nth-child(3n + 2) {
      grid-column: span 2;
    }
    /* Four are two and two rather than three and a long one. */
    .tiles.tiles:has(> li:last-child:nth-child(4)) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .tiles.tiles li:last-child:nth-child(4) {
      grid-column: auto;
    }
  }
  li {
    display: flex;
  }
  .tile {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-card);
    color: var(--ink);
    text-decoration: none;
  }
  .tile:hover {
    border-color: var(--control-line);
  }
  /* At 200% text on a small phone the words go under the icon rather than
     past the tile's edge. */
  .rows .tile {
    flex-flow: row wrap;
    gap: 14px;
  }
  .rows .text {
    flex: 1 1 10rem;
  }
  .badge {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border-radius: var(--radius-tile);
    background: var(--real-soft);
    color: var(--real-ink);
  }
  .text {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }
  .name {
    font-weight: 600;
    font-size: var(--fs-strong);
    line-height: 1.25;
  }
  .says {
    font-size: var(--fs-meta);
    line-height: 1.4;
    color: var(--ink-2);
  }
  /* The figure is in the ink, not the accent: the accent says "your number is
     the good one" on this site, and a price index rising is nobody's good
     news. */
  .fig {
    margin-top: 6px;
    font-size: var(--fs-small);
    line-height: 1.35;
    color: var(--ink-2);
  }
  .fig b {
    font-family: var(--mono);
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--ink);
  }
  .tiles:not(.rows) .fig b {
    display: block;
    font-size: var(--fs-h3);
    letter-spacing: -0.02em;
    word-spacing: -0.2em;
  }
  /* What a sample figure was priced with, on its own line under it. */
  .assumes {
    display: block;
  }
  small {
    font-size: var(--fs-fine);
    line-height: 1.35;
    color: var(--muted);
  }
</style>
