<!--
  The navigation's pictures, and the only place one is drawn.

  Drawn here on a 24px grid rather than taken from a set: a set's paths are its
  licence's, and its weight is somebody else's decision. ONE WEIGHT: every
  shape is a 1.75px stroke with round ends and corners, nothing is filled, and
  a dot is a zero-length stroke, so a calculator's keys weigh what a pin's head
  does. `currentColor`, so an icon is the colour of the word beside it in both
  themes and in the current state, and no colour here can skip the contrast
  check a token gets.

  Always beside its word, never instead of it: `aria-hidden`, because the word
  is the name. A control with only an icon is a control a reader has to guess.
-->
<script module>
  /** A circle as a path, so every shape below is one element type. */
  const ring = (cx, cy, r) =>
    `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  const dot = (x, y) => `M${x} ${y}h.01`;

  export const ICONS = Object.freeze({
    // Calculator: a body, a display, six keys.
    calc: [
      "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",
      "M8.5 6.5h7v3h-7z",
      dot(9, 13.5),
      dot(12, 13.5),
      dot(15, 13.5),
      dot(9, 17),
      dot(12, 17),
      dot(15, 17),
    ],
    // A price tag, hole and all.
    tag: [
      "M3.5 11.6V5a1.5 1.5 0 0 1 1.5-1.5h6.6a1.5 1.5 0 0 1 1.06.44l7.9 7.9a1.5 1.5 0 0 1 0 2.12l-6.6 6.6a1.5 1.5 0 0 1-2.12 0l-7.9-7.9a1.5 1.5 0 0 1-.44-1.06z",
      dot(8, 8),
    ],
    // A clock going back: money from an earlier year.
    past: ["M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.3", "M3.5 3.8v4.5H8", "M12 7.5V12l3 2"],
    // A payslip: a sheet with a total ruled off at the foot.
    payslip: [
      "M6.5 3h11a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z",
      "M8.5 7.5h4",
      "M8.5 11h7",
      "M8.5 14h7",
      "M8.5 17.5h3",
      "M14 17.5h1.5",
    ],
    // A sheet and the pen that signs it: one kind of contract or another.
    contract: [
      "M11 21H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h9.5a1 1 0 0 1 1 1v6",
      "M8 7.5h5.5",
      "M8 11h4",
      "m13.5 20.5.8-3.3 5-5 2.5 2.5-5 5z",
    ],
    // A parent and a child.
    child: [
      ring(8.5, 6.5, 2.75),
      "M3 20v-3.5a5.5 5.5 0 0 1 8.2-4.8",
      ring(16.5, 12.5, 2),
      "M12.5 20v-.5a4 4 0 0 1 8 0v.5",
    ],
    // An umbrella: what is paid when the pay stops.
    umbrella: ["M3.5 12.5a8.5 8.5 0 0 1 17 0z", "M12 4V2.75", "M12 12.5v6a2.25 2.25 0 0 0 4.5 0"],
    // A house with a door, for the housing pages together.
    house: [
      "M3.5 10.5 12 3.8l8.5 6.7",
      "M5.5 9v10a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9",
      "M10 20.5v-5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5",
    ],
    // A line rising over an axis: the market's prices over time.
    trend: ["M4 4v15a1 1 0 0 0 1 1h15", "m7.5 15 3.5-4 3 2.5 5-6", "M15.5 7.5H19V11"],
    // A map pin.
    pin: ["M12 21s-6.5-5.4-6.5-11a6.5 6.5 0 0 1 13 0c0 5.6-6.5 11-6.5 11z", ring(12, 10, 2.25)],
    // One road parting in two: renting or buying.
    fork: [
      "M12 21v-4.5C12 12 5.5 12.5 5.5 7V4",
      "M12 16.5c0-4.5 6.5-4 6.5-9.5V4",
      "M3 6.5 5.5 4 8 6.5",
      "M16 6.5 18.5 4 21 6.5",
    ],
    // A square with its two sides measured: what a sum buys.
    square: [
      "M9 4h11v11H9z",
      "M4.5 4v11",
      "M3 4h3",
      "M3 15h3",
      "M9 19.5h11",
      "M9 18v3",
      "M20 18v3",
    ],
    // A key: the deal that hands a home over. Not a receipt, which beside the
    // payslip read as the same sheet of paper.
    key: [ring(8, 16, 4.25), "M11 13 20 4", "m17 7 2.5 2.5", "m14.5 9.5 2 2"],
    // The rate a loan is priced at.
    percent: ["M18.5 5.5l-13 13", ring(7.5, 7.5, 2.25), ring(16.5, 16.5, 2.25)],
    // Bars on a baseline: the country's figures.
    bars: ["M4 20h16", "M7 16.5v-4", "M11 16.5V6.5", "M15 16.5v-7", "M19 16.5V10"],
    // Twelve points on a ring, as on the Union's flag: Bulgaria among the 27.
    eu: Array.from({ length: 12 }, (_, i) =>
      dot(
        Math.round((12 + 7.5 * Math.sin((i * Math.PI) / 6)) * 100) / 100,
        Math.round((12 - 7.5 * Math.cos((i * Math.PI) / 6)) * 100) / 100
      )
    ),
    // A wall calendar: two rings, the month's bar, four days.
    calendar: [
      "M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z",
      "M8.5 3v4",
      "M15.5 3v4",
      "M4 10h16",
      dot(8.5, 14),
      dot(12, 14),
      dot(15.5, 14),
      dot(8.5, 17),
    ],
    // Four tiles: everything on one page.
    grid: [
      "M5.5 4h3a1.5 1.5 0 0 1 1.5 1.5v3A1.5 1.5 0 0 1 8.5 10h-3A1.5 1.5 0 0 1 4 8.5v-3A1.5 1.5 0 0 1 5.5 4z",
      "M15.5 4h3A1.5 1.5 0 0 1 20 5.5v3a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 14 8.5v-3A1.5 1.5 0 0 1 15.5 4z",
      "M5.5 14h3a1.5 1.5 0 0 1 1.5 1.5v3A1.5 1.5 0 0 1 8.5 20h-3A1.5 1.5 0 0 1 4 18.5v-3A1.5 1.5 0 0 1 5.5 14z",
      "M15.5 14h3a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-3a1.5 1.5 0 0 1-1.5-1.5v-3a1.5 1.5 0 0 1 1.5-1.5z",
    ],
    // The theme switch: the sun is shown in the dark theme, where it is the
    // way back to the light one, and the moon in the light.
    sun: [
      ring(12, 12, 4),
      "M12 2.5v2",
      "M12 19.5v2",
      "M2.5 12h2",
      "M19.5 12h2",
      "m5.3 5.3 1.4 1.4",
      "m17.3 17.3 1.4 1.4",
      "m5.3 18.7 1.4-1.4",
      "m17.3 6.7 1.4-1.4",
    ],
    moon: ["M19.5 14.6A7.5 7.5 0 0 1 9.4 4.5a7.5 7.5 0 1 0 10.1 10.1z"],
    chevron: ["m7 10 5 5 5-5"],
  });
</script>

<script>
  /** @type {{ name: keyof typeof ICONS, size?: number }} */
  const { name, size = 24 } = $props();
</script>

<svg
  class="icon"
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.75"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  {#each ICONS[name] as d (d)}
    <path {d} />
  {/each}
</svg>

<style>
  .icon {
    display: block;
    flex: none;
  }
</style>
