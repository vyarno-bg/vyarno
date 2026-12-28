<!--
  A plot and the line over it that reads one of its points: the period, each
  line's figure with the stroke it is drawn in, and the year before.

  The line is text in the page, between the chart's title and the plot, so the
  served page and a page without script say the newest point. A pointer, a
  finger or an arrow key puts another point in it (`readout.js`). Each part
  keeps room for the longest it will hold, so its neighbours stand still, the
  row breaks where it broke and nothing under it moves.

  A page passes the plot's own parts as children, the axis, the `svg.pane` and
  the years, and `read(i)`, most often `view/reading.js#readingAt`:
  `{ when, values: [{ text, name, cls, y }], aside }`. `start` is the point it
  rests on where that is not the newest one.

  With `what`, a `{bg, en}` pair naming what is drawn, the line is the block's own
  big figure (`Reading.svelte`), and `told` is the sentence under it. `bare` is a
  plot in a picture, which nobody reads point by point.
-->
<script>
  import { COPY, t } from "./content.js";
  import Reading from "./Reading.svelte";
  import { placeOf, readout } from "./readout.js";
  import { lang } from "./stores.js";

  const {
    n,
    kind = "line",
    start = n - 1,
    read,
    class: cls = "",
    what,
    told,
    bare = false,
    children,
  } = $props();

  /** The point the reader is on, and -1 while they are on none. */
  let at = $state(-1);
  const now = $derived(Math.min(at < 0 ? start : at, n - 1));
  const all = $derived(Array.from({ length: n }, (_, i) => read(i)));
  const said = $derived(all[now]);
  /** Each part's longest text at any point, which is the room it keeps. */
  const longest = (part) =>
    all.reduce((most, reading) => {
      const text = part(reading) ?? "";
      return text.length > most.length ? text : most;
    }, "");
  const room = $derived({
    when: longest((r) => r.when),
    values: Array.from({ length: Math.max(...all.map((r) => r.values.length)) }, (_, j) => ({
      name: longest((r) => r.values[j]?.name),
      text: longest((r) => r.values[j]?.text),
    })),
    aside: longest((r) => r.aside),
  });
  /** What a screen reader hears when the reader moves, in one breath. */
  const aloud = $derived(
    [said.when, ...said.values.map((v) => `${v.name ?? ""} ${v.text}`.trim()), said.aside]
      .filter(Boolean)
      .join(", ")
  );
</script>

<div class="plotted">
  {#if bare}
    <!-- The sheet it stands on has said the number (`Sheet.svelte`). -->
  {:else if what}
    <Reading {said} {room} {what} {told} moved={at >= 0} />
  {:else}
    <p class="reads">
      <span class="when hold" data-room={room.when}>{said.when}</span>
      {#each room.values as slot, j (j)}
        {@const v = said.values[j]}
        <span class="val">
          {#if v?.name && v.cls != null}<i class="stroke {v.cls}" aria-hidden="true"></i>{/if}
          {#if slot.name}<span class="hold" data-room={slot.name}>{v?.name ?? ""}</span>{/if}
          <b class="hold" data-room={slot.text}>{v?.text ?? ""}</b>
        </span>
      {/each}
      {#if room.aside}
        <span class="aside hold" data-room={room.aside}>{said.aside ?? ""}</span>
      {/if}
    </p>
  {/if}
  <!-- Filled only by a move: a page that opens says nothing of its own accord. -->
  <p class="aloud" aria-live="polite">{at < 0 ? "" : aloud}</p>
  <div
    class="plot {cls}"
    class:moved={at >= 0}
    use:readout={{ n, kind, start, show: (i) => (at = i), hint: t(COPY.readoutHint, $lang) }}
  >
    {@render children()}
    {#if at >= 0 || now !== n - 1}
      <div class="reading" aria-hidden="true">
        <span class="rule" style="left:{(placeOf(now, n, kind) * 100).toFixed(2)}%"></span>
        {#each kind === "line" ? said.values : [] as v, i (i)}
          {#if v.y != null}
            <span
              class="dot {v.cls ?? ''}"
              class:hollow={v.hollow}
              style="left:{(placeOf(now, n, kind) * 100).toFixed(2)}%;top:{v.y.toFixed(2)}%"
            ></span>
          {/if}
        {/each}
      </div>
    {/if}
  </div>
</div>
