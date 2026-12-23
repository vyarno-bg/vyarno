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
    // A house with a door: homes.
    house: [
      "M3.5 10.5 12 3.8l8.5 6.7",
      "M5.5 9v10a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9",
      "M10 20.5v-5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5",
    ],
    // A line rising over an axis: prices over time.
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
    // A shopping basket: goods, one by one.
    basket: [
      "M3.5 10h17",
      "M5 10l1.3 8.3a2 2 0 0 0 2 1.7h7.4a2 2 0 0 0 2-1.7L19 10",
      "m8 10 3-6",
      "m16 10-3-6",
      "M10 13.5v3",
      "M14 13.5v3",
    ],
    // The globe: the country among the others.
    globe: [
      ring(12, 12, 8.5),
      "M3.5 12h17",
      "M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.2-3.6-8.5s1.2-6.2 3.6-8.5z",
    ],
    // One coin with the euro on it: the least a wage can be.
    coin: [ring(12, 12, 8.5), "M15 8.9a3.9 3.9 0 1 0 0 6.2", "M7 10.6h5.5", "M7 13.4h5.5"],
    // Steps going up: a raise.
    steps: ["M3.5 19.5h4.25v-4.75H12V10h4.25V5.25h4.25"],
    // Two people: what the others get.
    people: [
      ring(9, 8, 3.25),
      "M3 19.5a6 6 0 0 1 12 0",
      "M15.5 4.9a3.25 3.25 0 0 1 0 6.2",
      "M17.25 13.9a6 6 0 0 1 3.75 5.6",
    ],
    // A briefcase struck out: no work to go to.
    briefcase: [
      "M9 6.5V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v1.5",
      "M10 6.5h9a1.5 1.5 0 0 1 1.5 1.5v9",
      "M17.5 20H5a1.5 1.5 0 0 1-1.5-1.5V8A1.5 1.5 0 0 1 5 6.5",
      "m3.5 3.5 17 17",
    ],
    // The cross over a surgery's door: a sick note.
    cross: [
      "M10 3.5h4a.75.75 0 0 1 .75.75v5h5a.75.75 0 0 1 .75.75v4a.75.75 0 0 1-.75.75h-5v5a.75.75 0 0 1-.75.75h-4a.75.75 0 0 1-.75-.75v-5h-5a.75.75 0 0 1-.75-.75v-4a.75.75 0 0 1 .75-.75h5v-5A.75.75 0 0 1 10 3.5z",
    ],
    // A pram.
    pram: [
      "M2.75 4.5H5l2 6.5",
      "M7 11h13.5a6.5 6.5 0 0 1-6.5 6h-.5A6.5 6.5 0 0 1 7 11z",
      "M13.5 11V3.75A7 7 0 0 1 20.5 11",
      ring(10, 20, 1.25),
      ring(17, 20, 1.25),
    ],
    // A wheelchair and who is in it.
    wheelchair: [
      ring(10.5, 4.5, 1.5),
      "M10.5 8.5V14h5l2.5 5h2",
      "M10.5 11h4",
      "M7.75 11.7a5 5 0 1 0 6.9 6.3",
    ],
    // A wallet: what there is in the pocket for a home.
    wallet: [
      "M18.5 8.5V6A1.5 1.5 0 0 0 17 4.5H5.5a2 2 0 0 0 0 4H19a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H5.5a2 2 0 0 1-2-2v-11",
      dot(16.5, 14),
    ],
    // A door: a place that is somebody else's.
    door: [
      "M4 20.5h16",
      "M6.5 20.5V5A1.5 1.5 0 0 1 8 3.5h8A1.5 1.5 0 0 1 17.5 5v15.5",
      dot(14, 12.5),
    ],
    // A board on a post: for sale.
    sign: ["M5.5 3v18", "M3 6h17.5", "M10 6v3", "M17 6v3", "M8 9h11.5v6.5H8z"],
    // A banknote: what goes to the bank every month.
    note: [
      "M4.5 6.5h15A1.5 1.5 0 0 1 21 8v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16V8a1.5 1.5 0 0 1 1.5-1.5z",
      ring(12, 12, 2.5),
      dot(6.5, 12),
      dot(17.5, 12),
    ],
    // A bank: how much it would lend.
    bank: ["M4 9.5 12 4l8 5.5z", "M6.5 12.5V17", "M12 12.5V17", "M17.5 12.5V17", "M4 20h16"],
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
