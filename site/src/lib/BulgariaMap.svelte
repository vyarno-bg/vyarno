<script>
  /**
   * The country in 28 области, one figure on each: `/market/`, `/kvadrati/` and
   * `/salary/` paint their own on it.
   *
   * It says where a figure is before it says how much, which is the one thing a
   * list of cities cannot do. The outlines are in the served HTML, every област
   * with a page of its own is a real link, and the figure is printed on it, so
   * the map is whole with no script. What a script adds is the line over the map,
   * which names the област under the pointer, and the arrow keys. A finger has no
   * rest over a place to read its name first, and a phone's map prints none, so
   * its first tap fills the line and the way on stands in it.
   *
   * The names and figures are HTML over the drawing (`plot.js` §"What the box
   * may contain" is why), and each sits on its own shade, so a figure wider than
   * a small област is still ink on the shade it was measured against.
   *
   * Every sentence comes from the page: only it knows whether a figure is a
   * town's or a whole област's.
   */
  import { onMount } from "svelte";
  import { MAP_BOX, OUTLINES } from "./bulgaria.js";
  import { LABEL_AT, TOWN_AT, percentAt, stepFrom } from "./map.js";
  import { lang, langHref } from "./stores.js";

  const {
    /** `view/map.js#MapRow[]`, plus whatever `say` reads off a row. */
    rows,
    /** What the drawing is, for a reader who hears it. */
    label,
    /** The line over the map while nothing is under the pointer. */
    hint,
    /** An област's figure in words, unit and all: `(row) => string`. */
    say,
    /** The same figure as short as the map prints it: `(row) => string`. */
    short,
    /** The key: what the shades are of, and the figures they change at. */
    of,
    cuts = [],
    cut = (/** @type {number} */ x) => String(x),
    /** The two ends of the key in words, where the shades have no round cuts. */
    ends = null,
    /** Why an област has no figure, where one has none: `(row) => string`. */
    none = (/** @type {object} */ _row) => "",
    /** Whether a figure is a town's: each is then drawn as a dot. */
    towns = false,
    /** One област to keep outlined. */
    marked = "",
    /** Set by a page whose own answer follows the press, so its sum stays where
     *  it was typed: `(code) => void`. The page behind the link is in the line. */
    pick = null,
  } = $props();

  const nameOf = (row) => ($lang === "en" ? row.enName : row.bgName);
  // An English "1,382" is wider than Перник on a phone and lost its last digit
  // under София's figure. Four digits read without the comma, as in Bulgarian.
  const bare = (/** @type {string} */ text) => text.replace(/(\d),(?=\d{3})/g, "$1");
  const at = (point) => {
    const p = percentAt(point);
    return `left:${p.left.toFixed(1)}%;top:${p.top.toFixed(1)}%`;
  };

  // София is the one outline a thumb can miss, and the област round it opens
  // nothing on the price map, so its link reaches over that one: drawn right
  // after it and before every other neighbour, whose own ground stays theirs.
  const CAPITAL = "sofiya";
  const FIRST = ["sofia-oblast", CAPITAL];
  const drawn = $derived(
    [...FIRST.map((code) => rows.find((row) => row.code === code)), ...rows].filter(
      (row, i, all) => row && all.indexOf(row) === i
    )
  );
  const open = $derived(rows.filter((row) => row.href).map((row) => row.code));

  // One Tab stop for the country and the arrows inside it, once there is a
  // script to move the focus; until then every link is its own stop.
  let live = $state(false);
  onMount(() => {
    live = true;
  });
  let stop = $state("");
  const tabStop = $derived(open.includes(stop) ? stop : (open[0] ?? ""));

  let under = $state("");
  let keys = $state(false);
  // The last one pressed and still here, and whether it was a finger.
  let pressed = $state("");
  let finger = $state(false);
  const shown = $derived(rows.find((row) => row.code === (under || pressed)) ?? null);

  /** @type {SVGSVGElement} */
  let svg;
  const onkeydown = (event) => {
    const from = event.target.closest("a")?.dataset.code;
    const to = from ? stepFrom(from, event.key, open) : null;
    if (!to) return;
    event.preventDefault();
    stop = to;
    svg.querySelector(`a[data-code="${to}"]`)?.focus();
  };
  const onfocusin = (event) => {
    const code = event.target.closest("a")?.dataset.code;
    if (!code) return;
    under = stop = code;
    keys = event.target.matches(":focus-visible");
  };
  const onfocusout = () => {
    under = "";
    keys = false;
  };
  const onpointerdown = (event) => {
    finger = event.pointerType === "touch";
  };
  const onclick = (event) => {
    const code = event.target.closest("[data-code]")?.dataset.code;
    if (!code || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // Pressed again, it opens: the line has said what it is.
    if (!pick && (!finger || pressed === code)) return;
    event.preventDefault();
    pressed = code;
    if (open.includes(code)) pick?.(code);
  };
  // What a finger is on is `pressed`'s to say.
  const onpointerover = (event) => {
    if (event.pointerType === "touch") return;
    under = event.target.closest("[data-code]")?.dataset.code ?? "";
  };
</script>

{#snippet land(row)}
  <path class="land {row.shade === null ? 'none' : `s${row.shade + 1}`}" d={OUTLINES[row.code]} />
{/snippet}

<div class="country">
  <!-- Aloud for a press alone: an област with the focus or the pointer has said
       the same as its link's name. -->
  <p class="now" aria-live={pressed || finger ? "polite" : undefined}>
    {#if shown}
      <b>{nameOf(shown)}</b>
      <span class="says">{shown.value === null ? none(shown) : say(shown)}</span>
      {#if keys}
        <span class="how">
          {#if pick}
            {$lang === "en"
              ? "Arrow keys move, Enter picks."
              : "Със стрелките местиш, с Enter избираш."}
          {:else}
            {$lang === "en"
              ? "Arrow keys move, Enter opens."
              : "Със стрелките местиш, с Enter отваряш."}
          {/if}
        </span>
      {/if}
      {#if shown.code === pressed && shown.href}
        <a class="tap" href={langHref(shown.href, $lang)}>
          {$lang === "en" ? "See more →" : "Виж още →"}
        </a>
      {/if}
    {:else}
      {hint}
    {/if}
  </p>

  <div class="field">
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <!-- The listeners are on the group and not on 28 links: each link is a link
         without them, and what they add is one line of text. -->
    <svg
      bind:this={svg}
      viewBox="0 0 {MAP_BOX.w} {MAP_BOX.h}"
      role="group"
      aria-label={label}
      {onkeydown}
      {onfocusin}
      {onfocusout}
      {onpointerdown}
      {onclick}
      {onpointerover}
      onpointerleave={() => (under = "")}
    >
      {#each drawn as row (row.code)}
        {#if row.href}
          <a
            href={langHref(row.href, $lang)}
            data-code={row.code}
            aria-label="{nameOf(row)}: {say(row)}"
            tabindex={live && row.code !== tabStop ? -1 : 0}
          >
            {@render land(row)}
            {#if row.code === CAPITAL}<path class="reach" d={OUTLINES[row.code]} />{/if}
          </a>
        {:else if row.value === null}
          <!-- Said in the key under the map, and it holds no figure to read out. -->
          <g data-code={row.code} aria-hidden="true">{@render land(row)}</g>
        {:else}
          <g data-code={row.code} role="img" aria-label="{nameOf(row)}: {say(row)}">
            {@render land(row)}
          </g>
        {/if}
      {/each}
      {#if towns}
        {#each rows.filter((row) => row.value !== null && TOWN_AT[row.code]) as row (row.code)}
          <circle
            class="town s{row.shade + 1}"
            cx={TOWN_AT[row.code].x}
            cy={TOWN_AT[row.code].y}
            r="5"
          />
        {/each}
      {/if}
      {#each [marked, under || pressed].filter(Boolean) as code, i (i)}
        <path class="ring" d={OUTLINES[code]} />
      {/each}
    </svg>

    <!-- Each figure is in its link's own name and in the page's table, so this
         layer is for the eye alone. -->
    <div class="figures" aria-hidden="true">
      {#each rows as row (row.code)}
        <span
          class="figure {row.shade === null ? 'none' : `s${row.shade + 1}`}"
          class:around={row.code === "sofia-oblast"}
          style={at(LABEL_AT[row.code])}
        >
          <span class="who">{nameOf(row)}</span>
          {#if row.value !== null}<span class="mono">{bare(short(row))}</span>{/if}
        </span>
      {/each}
    </div>
  </div>

  <div class="key">
    <p>{of}</p>
    <div class="ramp" aria-hidden="true">
      {#each { length: cuts.length + 1 }, i (i)}
        <span class="step">
          <i class="s{i + 1}"></i>
          {#if !ends && i < cuts.length}<b class="mono">{bare(cut(cuts[i]))}</b>{/if}
        </span>
      {/each}
      {#if ends}<span class="end">{ends[0]}</span><span class="end last">{ends[1]}</span>{/if}
    </div>
    {#each rows.filter((row) => row.value === null && nameOf(row)) as row (row.code)}
      <p class="blank">{nameOf(row)}: {none(row)}</p>
    {/each}
  </div>
</div>

<style>
  .country {
    /* The figures are sized by the drawing, which is a column on a desk and the
       whole screen on a phone, so the queries below ask the box. */
    container-type: inline-size;
    margin: 0;
    /* Paper drops backgrounds, and white figures need theirs. */
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .now {
    margin: 0 0 10px;
    /* Two lines, held, so naming an област never moves the map from under the
       pointer that named it. */
    min-height: 3em;
    font-size: var(--fs-meta);
    line-height: 1.5;
    color: var(--ink-2);
  }
  .now b {
    margin-right: 0.35em;
    color: var(--ink);
  }
  .now .how {
    color: var(--muted);
  }
  .now a {
    color: var(--real-ink);
    white-space: nowrap;
  }

  .field {
    position: relative;
  }
  svg {
    display: block;
    width: 100%;
    height: auto;
    /* The coast and the borders: the palest shade is close to the page, and
       this is what ends the country against it. */
    filter: drop-shadow(0 0 0.7px var(--control-line)) drop-shadow(0 0 0.7px var(--control-line));
  }
  .land {
    stroke: var(--paper);
    stroke-width: 1.25;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }
  .land.none {
    fill: var(--paper-2);
  }
  .s1 {
    --shade: var(--map-1);
    --on: var(--ink);
  }
  .s2 {
    --shade: var(--map-2);
    --on: var(--ink);
  }
  .s3 {
    --shade: var(--map-3);
    --on: var(--ink);
  }
  .s4 {
    --shade: var(--map-4);
    --on: var(--paper);
  }
  .s5 {
    --shade: var(--map-5);
    --on: var(--paper);
  }
  .land:not(.none) {
    fill: var(--shade);
  }
  svg a {
    cursor: pointer;
  }
  .ring {
    fill: none;
    stroke: var(--ink);
    stroke-width: 2.5;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
    pointer-events: none;
  }
  /* A thumb's worth of ground round the capital; `drawn` says over whose. */
  .reach {
    fill: none;
    stroke: transparent;
    stroke-width: 0;
    vector-effect: non-scaling-stroke;
    pointer-events: stroke;
  }
  @media (pointer: coarse) {
    .reach {
      stroke-width: 22;
    }
  }
  .town {
    fill: var(--on);
    stroke: var(--shade);
    stroke-width: 1.5;
    vector-effect: non-scaling-stroke;
    pointer-events: none;
    display: none;
  }

  .figures {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .figure {
    position: absolute;
    display: grid;
    justify-items: center;
    transform: translate(-50%, -50%);
    font-size: var(--fs-micro);
    line-height: 1.15;
    white-space: nowrap;
    color: var(--on, var(--ink-2));
    /* Its own shade behind it, so where a figure is wider than its област the
       part outside is on the shade it was measured against too. */
    background: var(--shade, transparent);
  }
  .figure.none {
    --on: var(--ink-2);
    white-space: normal;
    width: min-content;
    text-align: center;
  }
  .who {
    display: none;
  }
  /* Too little room for eleven-pixel figures side by side, which is a small
     phone or a raised text size: the drawing keeps its shades and links, and
     the figures are in the table and in each link's name. */
  @container (max-width: 18.99rem) {
    .figure {
      display: none;
    }
  }
  @container (min-width: 32.5rem) {
    .figure .mono {
      font-weight: 600;
    }
    .who {
      display: block;
      font-size: var(--fs-micro);
    }
  }
  /* Names of two words take two lines where one line runs into the next
     област, and Софийска област always, since София is in the middle of it. */
  @container (min-width: 32.5rem) and (max-width: 34.99rem) {
    .who {
      width: min-content;
      text-align: center;
      white-space: normal;
    }
  }
  .around .who {
    width: min-content;
    text-align: center;
    white-space: normal;
  }
  @container (min-width: 35rem) {
    .figure {
      font-size: var(--fs-small);
    }
    .town {
      display: block;
    }
  }
  /* The line over the map holds one line where one line is what it needs. */
  @container (min-width: 41rem) {
    .now {
      min-height: 1.5em;
    }
  }
  @container (min-width: 46rem) {
    .figure {
      font-size: var(--fs-body);
    }
    .who {
      font-size: var(--fs-fine);
    }
  }

  .key {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px 20px;
    margin-top: 12px;
    font-size: var(--fs-small);
    color: var(--ink-2);
  }
  .key p {
    margin: 0;
  }
  .ramp {
    position: relative;
    flex: 1 1 15rem;
    max-width: 24rem;
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    padding-bottom: 1.35em;
  }
  .step {
    position: relative;
  }
  .step i {
    display: block;
    height: 12px;
    background: var(--shade);
  }
  /* Under the join of two shades, which is the figure they change at. */
  .step b {
    position: absolute;
    top: 100%;
    right: 0;
    transform: translateX(50%);
    font-size: var(--fs-micro);
    font-weight: 400;
    line-height: 1.5;
    white-space: nowrap;
  }
  .end {
    position: absolute;
    bottom: 0;
    left: 0;
    font-size: var(--fs-fine);
    line-height: 1.5;
  }
  .end.last {
    left: auto;
    right: 0;
  }
</style>
