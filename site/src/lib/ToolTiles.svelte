<!--
  A set of tools drawn as tiles: icon, name, the one line it promises, and the
  live figure `view/nav.js` allows it. The calculator's «Още във Вярно» and every
  group on `/vsichko/` are this component, so a tool looks the same wherever a
  reader meets it.

  Everything in a tile is decided by a published payload or by `nav.js`, none of
  it by the reader, so it is prerendered with the rest of the page: a crawler
  and a reader without JavaScript are told what is on the site too.

    tools    `nav.js` entries, in the order to draw them
    figures  `view/nav.js#toolFigures`, or null for none
    rows     the directory's form, icon beside the words, one per line on a
             phone; tiles otherwise, two to a row there
-->
<script>
  import { langHref } from "$lib/stores.js";
  import Icon from "$lib/Icon.svelte";

  const { tools, figures = null, rows = false } = $props();
</script>

<ul class="tiles" class:rows>
  {#each tools as tool (tool.id)}
    {@const fig = figures?.[tool.id]}
    <li>
      {#each ["bg", "en"] as l (l)}
        <a class="tile l-{l}" href={langHref(tool.href, l)}>
          <span class="badge"><Icon name={tool.icon} /></span>
          <span class="text">
            <span class="name">{tool.label[l]}</span>
            <span class="says">{tool.says[l]}</span>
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

<style>
  /**
   * Two to a row on a phone, four on a desktop, one at 200% text: the track is
   * in `rem` so it follows the reader's text size. `rows` is a list on a phone
   * and the same grid of four on a desktop, so `/vsichko/`'s groups line up.
   * `display` on `.tile` alone: it is half of a language pair.
   */
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 9.5rem), 1fr));
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .rows {
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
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
  /* What a sample figure was priced with, on its own line under it. */
  .assumes {
    display: block;
  }
  small {
    font-size: var(--fs-fine);
    line-height: 1.35;
    color: var(--muted);
  }
  @media (min-width: 900px) {
    .tiles {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .rows .tile {
      flex-direction: column;
      gap: 12px;
    }
    .rows .text {
      flex: none;
    }
  }
</style>
