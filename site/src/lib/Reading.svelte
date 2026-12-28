<!--
  The number a block is about: as big as its page prints one, what it counts,
  the period it is for and one sentence about it.

  Over a chart it is the chart's own newest point (`Plot.svelte` with `what`), so
  the page says the number once and a finger along the picture moves it. The
  sentence is about the newest, so while another point is read its place says
  what that one was a year before, and nothing under it moves.

  `said` and `room` are `Plot.svelte`'s: the reading, and each part's longest
  text at any point. Alone it takes a `said` of one value, or of several with a
  name each, which need no `what`. `what` and `told` are `{bg, en}` pairs.
-->
<script>
  const { said, room = said, what = null, told = null, moved = false } = $props();
</script>

{#snippet both(pair)}<span class="l-bg">{pair.bg}</span><span class="l-en">
    {pair.en}
  </span>{/snippet}

<p class="reads figure" class:several={room.values.length > 1}>
  <span class="vals">
    {#each room.values as slot, i (i)}
      {@const v = said.values[i]}
      <span class="val">
        {#if slot.name}
          <span class="who">
            {#if v?.cls != null}<i class="stroke {v.cls}" aria-hidden="true"></i>{/if}<span
              class="hold"
              data-room={slot.name}
            >
              {v?.name ?? ""}
            </span>
          </span>
        {/if}
        <b class="hold" data-room={slot.text}>{v?.text ?? ""}</b>
      </span>
    {/each}
  </span>
  {#if what}
    <span class="dated">
      <span class="what">{@render both(what)}</span>
      {#if room.when}<span class="when hold" data-room={room.when}>{said.when}</span>{/if}
    </span>
  {/if}
  {#if told || room.aside}
    <span class="told" class:moved>
      {#if told}<span class="sentence">{@render both(told)}</span>{/if}
      {#if room.aside}<span class="aside">{said.aside ? `${said.aside}.` : ""}</span>{/if}
    </span>
  {/if}
</p>

<style>
  .figure {
    display: flex;
    flex-direction: column;
    flex-wrap: nowrap;
    gap: 2px;
    align-items: start;
    max-width: var(--measure);
    margin: 6px 0 14px;
    font-size: var(--fs-small);
    line-height: 1.4;
    color: var(--ink-2);
  }
  .vals {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 24px;
  }
  .who {
    display: block;
  }
  /* Named by its parent, or `chart.css#.reads b` wins on the pages whose
     stylesheets arrive in the other order, and the figure is as small as text. */
  .figure b {
    font-size: var(--fs-figure);
    font-weight: 600;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.01em;
    white-space: nowrap;
    color: var(--ink);
  }
  .dated {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 10px;
  }
  .dated .when {
    flex: 0 1 auto;
    font-weight: 600;
    color: var(--ink);
  }
  .told {
    display: grid;
    min-height: 1.4em;
  }
  .told > * {
    grid-area: 1 / 1;
  }
  .moved .sentence,
  .told:not(.moved) .sentence ~ .aside {
    visibility: hidden;
  }
  .aside::first-letter {
    text-transform: uppercase;
  }
</style>
