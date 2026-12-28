#!/usr/bin/env node
/**
 * Plot geometry — the arithmetic behind every chart on `/market/`.
 *
 * **A tick VALUE is a number a reader reads off the screen.** The axis labels
 * beside every plot are digits, `niceTicks` decides them, and while that lived
 * inside a component the only thing that could go red for it was a browser
 * suite reading a rendered label — which is to say, nothing checked the
 * arithmetic and everything checked one instance of its output.
 *
 * So this file exercises the module, and the cases are the failures the code
 * itself names. Each would ship a chart that renders, looks plausible and is
 * wrong:
 *
 *   - a tick carrying more precision than its own step, so a label reads
 *     «0,6000000000000001 %» on an axis whose whole purpose is round numbers;
 *   - a bound rounded inward, cropping a scale the page promises never to crop;
 *   - zero missing from the values, so the rule at the foot of a positive chart
 *     and through the middle of a signed one goes unlabelled;
 *   - a year axis counted forward from the oldest reading, which drops the
 *     newest year — the end every figure on the page is about;
 *   - a mark placed against the box it was not drawn in, which is what the tall
 *     chart's height parameter exists to prevent;
 *   - a period that coerces to a number without being one, which puts the year
 *     0 on the axis, and a year labelled twice because an unreadable period sat
 *     between two of its readings;
 *   - a readout (`readout.js`) naming a point other than the one whose mark is
 *     under the pointer.
 *
 * `verify_render_market.mjs` still reads the rendered axis, and it is a
 * different question: that the labels this module returns are the ones the page
 * puts on the screen. Neither covers the other.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  span,
  plotY,
  plotX,
  columnX,
  columnW,
  hitX,
  hitW,
  tickAt,
  niceTicks,
  yearTicks,
  spreadLabels,
  pathOf,
  pathParts,
  naturalCuts,
  shadeOf,
  withLevel,
} from "../src/lib/plot.js";
import { bandsOf, nearest, pick, placeOf } from "../src/lib/readout.js";
import { near } from "./near.mjs";

/** A series of `values` on consecutive quarters from `startYear`. */
const quarterly = (values, startYear = 2020) => ({
  points: values.map((value, i) => ({
    period: `${startYear + Math.floor(i / 4)}-Q${(i % 4) + 1}`,
    value,
  })),
  min: Math.min(0, ...values),
  max: Math.max(0, ...values),
});

// ---------------------------------------------------------------------------
// The y mapping
// ---------------------------------------------------------------------------

test("a value's y is measured from the top, and the scale's floor sits on the floor", () => {
  const scale = { min: 0, max: 100 };
  assert.equal(plotY(100, scale, 240), 0, "the ceiling is not at the top of the box");
  assert.equal(plotY(0, scale, 240), 240, "the floor is not at the bottom of the box");
  assert.equal(plotY(50, scale, 240), 120);
});

test("every mark is placed in the box it is drawn in, never in the default one", () => {
  // The tall chart is the case. A `plotY` carrying a height of its own would put
  // this page's two-line index plot in the top three quarters of its own frame,
  // with the zero rule floating above the bottom — which reads as a chart whose
  // axis has been cropped, on the page that refuses to crop one.
  const scale = { min: -10, max: 30 };
  assert.equal(plotY(-10, scale, 240), 240);
  assert.equal(plotY(-10, scale, 320), 320, "the tall box's floor is not at its own bottom");
  assert.equal(plotY(30, scale, 320), 0);
  // …and the same value is at a different y in the two boxes, which is the
  // whole reason the height is an argument.
  assert.notEqual(plotY(0, scale, 240), plotY(0, scale, 320));
});

test("a scale with no range still divides", () => {
  // A series of one reading, or of a value that never moved. `span` returning 0
  // would make every y `NaN` and the chart would render as nothing at all.
  assert.equal(span({ min: 5, max: 5 }), 1);
  assert.ok(Number.isFinite(plotY(5, { min: 5, max: 5 }, 240)));
  // `tickAt` divides by the same range and is the third caller. It reaches the
  // page through a different route — the HTML gutter beside the box rather than
  // the SVG — so a NaN here empties the axis labels of a chart whose marks are
  // still drawn, which reads as a picture with no scale rather than as a blank.
  assert.equal(tickAt(5, { min: 5, max: 5 }), 100);
});

// ---------------------------------------------------------------------------
// The x mapping
// ---------------------------------------------------------------------------

test("points span the box edge to edge, and a lone point is centred", () => {
  assert.equal(plotX(0, 5, 600), 0);
  assert.equal(plotX(4, 5, 600), 600, "the last point does not reach the right edge");
  assert.equal(plotX(2, 5, 600), 300);
  // A line of one has no direction to run in, so it goes in the middle rather
  // than dividing by zero and drawing at NaN.
  assert.equal(plotX(0, 1, 600), 300);
});

test("a column takes its own slot and never disappears", () => {
  assert.equal(columnX(0, 4, 600), 18);
  assert.ok(near(columnX(1, 4, 600), 168));
  assert.equal(columnW(4, 600), 114);
  // Eighty-four quarterly readings across 600 units is a slot under a unit
  // wide. Without the floor the columns round away and the chart is empty.
  assert.equal(columnW(2000, 600), 0.8);
  assert.ok(columnW(2000, 600) > 0);
});

test("hit targets tile the plot, so a pointer between two points lands on one", () => {
  // The defect this pair exists for: a fixed-width target stops tiling once the
  // points are closer together than the width, and SVG then hands the pointer
  // whichever box was drawn LAST — a neighbour's reading under this month's
  // name, on a chart where nothing else is wrong.
  for (const n of [2, 12, 85, 318, 1200]) {
    const w = hitW(n, 600);
    assert.ok(w > 0, `${n} points produced a target ${w} wide`);
    for (let i = 1; i < n; i++) {
      // Each band starts exactly where the one before it ended: no overlap for
      // the last-drawn box to win, and no gap for the pointer to fall into.
      assert.ok(
        near(hitX(i, n, 600), hitX(i - 1, n, 600) + w, 1e-9),
        `at ${n} points, band ${i} does not meet band ${i - 1}`
      );
    }
  }
});

test("a hit target is centred on the point it names", () => {
  // Off-centre by half a band and every tooltip is its neighbour's over half
  // the plot — the numbers stay right and every one of them is mislabelled.
  for (const n of [2, 7, 318]) {
    for (const i of [0, 1, n - 1]) {
      assert.ok(
        near(hitX(i, n, 600) + hitW(n, 600) / 2, plotX(i, n, 600), 1e-9),
        `${i} of ${n} is not the middle of its own target`
      );
    }
  }
  // A lone point is centred in the box by `plotX`, and its target follows it
  // rather than sitting at the left edge.
  assert.ok(near(hitX(0, 1, 600) + hitW(1, 600) / 2, 300, 1e-9));
});

// ---------------------------------------------------------------------------
// The y axis
// ---------------------------------------------------------------------------

test("an axis only ever moves outward, so no scale is cropped", () => {
  // Over every range the precision case below covers, because rounding a tick
  // onto its own decimal grid is exactly the operation that could pull a bound
  // inward — and a bound pulled inward crops a scale, which is the one thing
  // the page's charts may never do.
  for (const [lo, hi, want] of [
    [0, 65.7, 5],
    [-19.8, 30.4, 5],
    [0, 1, 5],
    [0, 0.4, 5],
    [-0.3, 0.5, 4],
    [-0.02, 0.11, 5],
    [0, 29130, 5],
    [0, 0.07, 5],
    [0, 3, 5],
    [-1, 1, 4],
  ]) {
    const axis = niceTicks(lo, hi, want);
    assert.ok(axis.min <= lo, `niceTicks(${lo}, ${hi}, ${want}) floor rose to ${axis.min}`);
    assert.ok(axis.max >= hi, `niceTicks(${lo}, ${hi}, ${want}) ceiling fell to ${axis.max}`);
  }
});

test("an axis is not left a third empty for want of two gridlines", () => {
  // «Безработицата по години» peaked at 20.1% and was drawn under 30%. A finer
  // step costs a line or two, so what stays under-filled is only what would need
  // three more, or a decimal the page is not printing: 2.05 against 2.5.
  for (const [lo, hi, want, ceiling] of [
    [0, 20.1, 4, 25],
    [0, 10.73, 4, 12],
    [0, 110305.78, 4, 125000],
    [-24.6, 24.9, 4, 30],
  ]) {
    assert.equal(niceTicks(lo, hi, want).max, ceiling, `the axis over ${hi}`);
  }
  for (const want of [3, 4, 5, 6]) {
    for (let high = 1; high < 1e6; high *= 1.013) {
      const { max, values } = niceTicks(0, high, want);
      const said = `${high} over ${want} runs to ${max}`;
      assert.ok(1 - high / max < 1 / 3 + 1e-9, said);
      assert.ok(values.length - 1 <= want + 2, `${said} in ${values.length - 1} steps`);
      if (high > 5) assert.ok(1 - high / max <= 1 / 4 || want === 3, said);
    }
  }
});

test("zero is a tick on every axis, positive or signed", () => {
  // The rule at the foot of a positive chart and through the middle of a signed
  // one is the one a reader reads everything else against. An axis that steps
  // past it labels every gridline but that one.
  for (const [lo, hi] of [
    [0, 100],
    [0, 65.7],
    [-19.8, 30.4],
    [-3, 3],
    [0, 0.4],
    [0, 29130],
    [-0.02, 0.11],
  ]) {
    const axis = niceTicks(lo, hi);
    assert.ok(
      axis.values.some((v) => v === 0),
      `niceTicks(${lo}, ${hi}) labels no zero: ${axis.values.join(", ")}`
    );
  }
});

test("a tick value carries no more precision than its own step", () => {
  // The failure is a LABEL: an axis whose entire purpose is round numbers
  // printing «12 500,000000001 €» or «0,6000000000000001 %». Binary floating
  // point holds neither 0.1 nor 2.5, so it is reachable at any fractional step
  // however the values are reached — multiplying stops the error growing with
  // the index, it does not remove it.
  //
  // A tick is a whole number of steps, so its exact value needs exactly as many
  // decimals as the step does. Anything past that is drift.
  const decimalsOf = (x) => {
    const written = String(x);
    if (written.includes("e")) return 100;
    return written.includes(".") ? written.split(".")[1].length : 0;
  };
  for (const [lo, hi, want] of [
    [0, 12500, 5],
    [0, 29130, 5],
    [0, 25000, 4],
    [-20, 40, 5],
    [0, 100, 5],
    [0, 1, 5],
    [0, 0.4, 5],
    [-0.3, 0.5, 4],
    [0, 7, 5],
    [-0.02, 0.11, 5],
    [0, 65.7, 5],
    [-19.8, 30.4, 5],
    [0, 0.07, 5],
    [-1, 1, 4],
    [0, 3, 5],
  ]) {
    const { values, min, max } = niceTicks(lo, hi, want);
    const step = values[1] - values[0];
    const allowed = decimalsOf(step);
    for (const v of [min, max, ...values]) {
      assert.ok(
        decimalsOf(v) <= allowed,
        `niceTicks(${lo}, ${hi}, ${want}) returned ${v} against a step of ${step}`
      );
    }
  }
});

test("the step is one a reader adds in their head", () => {
  // 2.5 is the one allowed multiple that is not a whole number of its own
  // magnitude, so it is the one whose ticks need a decimal the exponent does not
  // account for. A range of 12 over five intervals picks it: rounded onto the
  // grid the exponent alone gives, the axis reads 0, 3, 5, 8, 10, 13 — gaps that
  // alternate between two and three on a scale whose whole purpose is that a
  // reader can count along it. 1.2 is the same multiple an order of magnitude
  // down, where the decimal the exponent asks for and the one the multiple asks
  // for add.
  for (const [lo, hi] of [
    [0, 100],
    [0, 65.7],
    [0, 29130],
    [-19.8, 30.4],
    [0, 7],
    [0, 12],
    [0, 1.2],
  ]) {
    const { values } = niceTicks(lo, hi);
    const step = values[1] - values[0];
    const magnitude = 10 ** Math.floor(Math.log10(step));
    const normalised = step / magnitude;
    assert.ok(
      [1, 2, 2.5, 5, 10].some((allowed) => near(normalised, allowed)),
      `step ${step} normalises to ${normalised}, which is not 1, 2, 2.5, 5 or 10`
    );
    // Evenly spaced, all the way along. A single uneven gap is a gridline that
    // means something different from the ones either side of it.
    for (let i = 1; i < values.length; i += 1) {
      assert.ok(
        near(values[i] - values[i - 1], step),
        `gap ${i} is ${values[i] - values[i - 1]}, not ${step}`
      );
    }
  }
});

test("the axis reaches its own ends and stops", () => {
  // The loop's bound carries a thousandth of a step in slack, and only a
  // fractional axis can show why. `-0.1 + 4 × 0.1` is 0.30000000000000004, so an
  // axis whose ceiling IS 0.3 stops a tick short of it without the slack: the
  // top gridline goes unlabelled while the columns are still drawn to it, on a
  // chart nothing else calls wrong. 29130 is the other end of the same
  // question — integer arithmetic that cannot drift, so it says the slack never
  // adds a tick PAST the ceiling.
  for (const [lo, hi] of [
    [0, 29130],
    [-0.1, 0.3],
    [0, 0.4],
    [-0.02, 0.11],
    [-1, 1],
  ]) {
    const axis = niceTicks(lo, hi);
    assert.equal(axis.values[0], axis.min, `niceTicks(${lo}, ${hi}) starts above its own floor`);
    assert.equal(
      axis.values[axis.values.length - 1],
      axis.max,
      `niceTicks(${lo}, ${hi}) ends at ${axis.values.at(-1)}, not at its own ceiling ${axis.max}`
    );
  }
});

test("a tick's height is a percentage, so the box cancels", () => {
  // `tickAt` is the join between the SVG and the HTML gutter beside it. It has
  // no height parameter BECAUSE the height cancels — which is what makes it the
  // one helper a caller cannot hand the wrong box.
  const scale = { min: 0, max: 100 };
  assert.equal(tickAt(100, scale), 0, "the ceiling is not at the top of the gutter");
  assert.equal(tickAt(0, scale), 100, "the floor is not at the bottom of the gutter");
  assert.equal(tickAt(25, scale), 75);
  // The same reading, in both of the page's boxes, as a fraction of each.
  for (const h of [240, 320]) {
    assert.ok(near(tickAt(25, scale), (plotY(25, scale, h) / h) * 100));
  }
});

test("a reader's own figure stretches the scale, and never past the run it is read on", () => {
  const extent = { min: 0, max: 100 };
  assert.deepEqual(withLevel(extent, 60), { min: 0, max: 100, level: 60 });
  assert.deepEqual(withLevel(extent, 250), { min: 0, max: 250, level: 250 });
  // Ten times the average would leave the average a line along the floor.
  for (const left of [1000, 0, -5, null, undefined, NaN]) {
    assert.deepEqual(withLevel(extent, left), { min: 0, max: 100, level: null }, String(left));
  }
});

// ---------------------------------------------------------------------------
// The time axis
// ---------------------------------------------------------------------------

test("the newest year is always labelled", () => {
  // Counted forward from the oldest, a step that does not divide the span drops
  // the last year — the end every figure on this page is about. Nine years at a
  // two-year step is the case: forward gives 2016, 2018, 2020, 2022, 2024 and
  // leaves 2025 off.
  for (const years of [3, 7, 9, 11, 13, 21, 40]) {
    const series = quarterly(
      Array.from({ length: years * 4 }, (_, i) => i),
      2005
    );
    const ticks = yearTicks(series, 600);
    const newest = String(2005 + years - 1);
    assert.ok(
      ticks.some((t) => t.year === newest),
      `${years} years: the axis ends at ${ticks[ticks.length - 1]?.year}, not ${newest}`
    );
  }
});

test("a year is placed at its own first reading, not at an even fraction", () => {
  // The two are the same thing only while every year carries a full set of
  // periods. A series starting mid-year labels the wrong columns otherwise,
  // while the picture stays correct — which is a chart nobody can see is wrong.
  const series = {
    points: [
      { period: "2020-Q3", value: 1 },
      { period: "2020-Q4", value: 2 },
      { period: "2021-Q1", value: 3 },
      { period: "2021-Q2", value: 4 },
      { period: "2021-Q3", value: 5 },
    ],
    min: 0,
    max: 5,
  };
  // 2021's first reading is the third of five, so it belongs halfway along. As
  // the second of two years it would sit at the right-hand end, against the last
  // column of the chart — a rule three columns from the one it names.
  const ticks = yearTicks(series, 600);
  assert.deepEqual(
    ticks.map((t) => t.year),
    ["2020", "2021"]
  );
  assert.deepEqual(
    ticks.map((t) => t.at),
    [0, 50]
  );
});

test("a year rule is divided back out of the box the columns were placed in", () => {
  // `yearTicks` answers in a percentage and takes the width anyway, which looks
  // redundant. It is not: `Market.svelte` draws the rule at `(at / 100) * 600`
  // and the reading it names at `plotX(i, n, 600)`, and those are the same
  // double only while the percentage came back out through that same `plotX`.
  //
  // Eight quarters from mid-2020 put 2021's first reading at the fourth of them.
  // Three sevenths of the axis is 42.85714285714286 divided back out of the box
  // and 42.857142857142854 computed from the index alone — one bit, and it
  // reaches the markup as a rule drawn a hairline off its own column. Written
  // out rather than computed, because an expectation reached the way the
  // function reaches it agrees with the function however the function is
  // written.
  const w = 600;
  const points = [
    "2020-Q2",
    "2020-Q3",
    "2020-Q4",
    "2021-Q1",
    "2021-Q2",
    "2021-Q3",
    "2021-Q4",
    "2022-Q1",
  ].map((period, i) => ({ period, value: i }));
  const ticks = yearTicks({ points }, w);
  assert.deepEqual(
    ticks.map((t) => t.year),
    ["2020", "2021", "2022"]
  );
  assert.deepEqual(
    ticks.map((t) => t.at),
    [0, 42.85714285714286, 100]
  );
  // And the consequence on this series, in the markup's own arithmetic: every
  // rule lands on the exact coordinate its column was drawn at.
  for (const [k, i] of [
    [0, 0],
    [1, 3],
    [2, 7],
  ]) {
    assert.equal(
      (ticks[k].at / 100) * w,
      plotX(i, points.length, w),
      `${ticks[k].year}'s rule is at ${(ticks[k].at / 100) * w}, its column at ${plotX(i, points.length, w)}`
    );
  }
});

test("a long series is thinned rather than smeared", () => {
  // Six labels is what a 360px plot holds without them touching, and the step
  // is chosen from the number of years rather than from the viewport — so the
  // phone and the desk get one picture instead of two layouts.
  //
  // Thirteen years is here because it is the only span under thirty where
  // counting LABELS and counting INTERVALS disagree: at a two-year step that
  // series has six intervals and seven labels, so a rule reading the intervals
  // admits a step the axis has no room for. Every other span in the sweep is
  // thinned identically either way, which is what makes this one the case.
  for (const years of [1, 6, 7, 12, 13, 21, 40, 200]) {
    const series = quarterly(
      Array.from({ length: years * 4 }, (_, i) => i),
      1900
    );
    const ticks = yearTicks(series, 600);
    assert.ok(ticks.length <= 6 || years > 150, `${years} years drew ${ticks.length} labels`);
    assert.ok(ticks.length >= 1, `${years} years drew no label at all`);
    // A chart in a desk's column of words is narrower than a phone's plot, and
    // still ends on the newest year.
    const few = yearTicks(series, 600, 3);
    assert.ok(few.length <= 3 || years > 60, `${years} years drew ${few.length} labels of 3`);
    assert.deepEqual(few.at(-1), ticks.at(-1));
  }
});

test("the labels at the ends of two close lines are moved apart, in the lines' order", () => {
  // Two lines that finish together are what these charts are drawn to show, and
  // their labels at their own heights are one smear. Reversed instead of moved,
  // each figure would stand at the end of the other line.
  const at = (labels) => labels.map((l) => l.at);
  const far = [
    { name: "low", at: 80 },
    { name: "high", at: 10 },
  ];
  assert.deepEqual(
    spreadLabels(far, 15).map((l) => l.name),
    ["high", "low"]
  );
  assert.deepEqual(at(spreadLabels(far, 15)), [10, 80], "labels with room were moved");
  assert.deepEqual(at(spreadLabels([{ at: 42 }, { at: 40 }], 15)), [40, 55]);
  // Near the foot there is no room below, so the stack moves up instead.
  assert.deepEqual(at(spreadLabels([{ at: 97 }, { at: 95 }, { at: 96 }], 15)), [70, 85, 100]);
  assert.equal(far[0].at, 80, "the caller's own labels were moved");
});

test("a series with no readable period gets no axis rather than a wrong one", () => {
  // A period is `2026`, `2026-Q1` or `2026-01` in every payload here, so the
  // axis wants exactly a four-digit head — not anything that merely coerces
  // like one. `Number("")` is 0, and read as a year it puts «0» on the axis of
  // a chart that is otherwise correct: a label a reader cannot account for and
  // no other test could see.
  assert.deepEqual(yearTicks({ points: [] }, 600), []);
  assert.deepEqual(yearTicks({ points: [{ period: null }, { period: undefined }] }, 600), []);
  assert.deepEqual(yearTicks({ points: [{ period: "not-a-year" }] }, 600), []);
  assert.deepEqual(yearTicks({ points: [{ period: "" }] }, 600), []);
  assert.deepEqual(yearTicks({ points: [{ period: " 12" }, { period: "2e30" }] }, 600), []);
  // …and a period that IS one still works, written as a number or a string.
  assert.deepEqual(yearTicks({ points: [{ period: 2026 }] }, 600), [{ year: "2026", at: 50 }]);
});

test("a year is labelled once, whatever sits between its readings", () => {
  // The parse and the dedupe are two passes for this. Merged, the dedupe
  // compares against the previous MAPPED point rather than the previous
  // surviving one, so an unreadable period between two readings of the same
  // year lets the second through and the axis carries that year twice — two
  // rules through one column, on a chart nothing else would call wrong.
  const ticks = yearTicks(
    {
      points: [{ period: "2024-Q1" }, { period: "" }, { period: "2024-Q3" }, { period: "2025-Q1" }],
    },
    600
  );
  assert.deepEqual(
    ticks.map((t) => t.year),
    ["2024", "2025"]
  );
});

// ---------------------------------------------------------------------------
// The path
// ---------------------------------------------------------------------------

test("a path runs M to the first point and L to the rest, on this box", () => {
  const series = { points: [{ value: 0 }, { value: 50 }, { value: 100 }], min: 0, max: 100 };
  assert.equal(pathOf(series, 600, 240), "M0.00 240.00 L300.00 120.00 L600.00 0.00");
});

test("a path is written to two decimals, not to seventeen", () => {
  const series = {
    points: Array.from({ length: 7 }, (_, i) => ({ value: i })),
    min: 0,
    max: 6,
  };
  for (const n of pathOf(series, 600, 240).matchAll(/[\d.]+/g)) {
    const decimals = n[0].includes(".") ? n[0].split(".")[1].length : 0;
    assert.equal(decimals, 2, `${n[0]} is not written to two decimals`);
  }
});

test("a shorter line placed on a longer one's axis lands on its own years", () => {
  // Two lines drawn together are drawn so a reader can carry one onto the
  // other, and the second record here starts five years into the first. At its
  // own indices it is stretched across the whole box: its first reading sits
  // above the first line's first year and every point after it is under a year
  // it does not describe, on a picture whose every digit is published.
  const late = { points: [{ value: 0 }, { value: 60 }, { value: 120 }], min: 0, max: 120 };
  // Three points of an eleven-point axis, starting at index 8: the last lands
  // on the right edge, the first eight tenths of the way along it.
  assert.equal(
    pathOf(late, 600, 240, { n: 11, offset: 8 }),
    "M480.00 240.00 L540.00 120.00 L600.00 0.00"
  );
  // Left alone it is the single-series case, which is what every other chart
  // on the site calls and must not have moved.
  assert.equal(pathOf(late, 600, 240), "M0.00 240.00 L300.00 120.00 L600.00 0.00");
});

test("a carried quarter is a path of its own, joined to the last one printed", () => {
  // Dotted along its whole length the line would say every quarter is ours, and
  // begun at its own point it would leave a hole the width of a quarter.
  const series = { ...quarterly([0, 50, 100, 80]), min: 0, max: 100 };
  const [, , last, newest] = series.points.map((p) => p.period);
  const parts = pathParts({ ...series, carried: { after: last } }, 600, 240);
  assert.equal(parts.printed, "M0.00 240.00 L200.00 120.00 L400.00 0.00");
  assert.equal(parts.carried, "M400.00 0.00 L600.00 48.00");
  // All printed, the line is one path and there is nothing to dot.
  for (const carried of [null, { after: newest }]) {
    assert.deepEqual(pathParts({ ...series, carried }, 600, 240), {
      printed: pathOf(series, 600, 240),
      carried: null,
    });
  }
});

// ---------------------------------------------------------------------------
// The readout: which point a pointer, a finger or an arrow key is on
// ---------------------------------------------------------------------------

test("the readout names the point the mark under the pointer is drawn for", () => {
  // `readout.js` decides the point from a position across the box and places
  // its rule back on it. Both have to be this module's own geometry, or the box
  // names one quarter while the rule stands on the next one's mark.
  const W = 600;
  for (const n of [1, 2, 7, 85, 318]) {
    for (let i = 0; i < n; i++) {
      assert.ok(near(placeOf(i, n, "line") * W, plotX(i, n, W)), `line point ${i} of ${n}`);
      if ((W / n) * 0.76 > 0.8) {
        assert.ok(
          near(placeOf(i, n, "column") * W, columnX(i, n, W) + columnW(n, W) / 2),
          `column ${i} of ${n}`
        );
      }
      for (const kind of ["line", "column", "row"]) {
        assert.equal(pick(placeOf(i, n, kind), n, kind), i, `${kind} ${i} of ${n} reads back`);
      }
    }
  }
});

test("between two points the readout takes the nearer, and never leaves the series", () => {
  // A line's points sit on the box's two edges, so halfway between two is a
  // rounding over n−1 gaps; a column owns its whole slot. Past either edge the
  // pointer is still over the plot's furniture and reads the end point.
  assert.equal(pick(0.24, 5, "line"), 1);
  assert.equal(pick(0.26, 5, "line"), 1);
  assert.equal(pick(0.36, 5, "line"), 1);
  assert.equal(pick(0.38, 5, "line"), 2);
  assert.equal(pick(0.39, 5, "column"), 1);
  assert.equal(pick(0.41, 5, "column"), 2);
  assert.equal(pick(1, 5, "column"), 4);
  // A ranking's rows own their slots the way columns do, counted from the top.
  assert.equal(pick(0.19, 5, "row"), 0);
  assert.equal(pick(0.21, 5, "row"), 1);
  assert.equal(placeOf(0, 27, "row"), 0.5 / 27);
  for (const kind of ["line", "column", "row"]) {
    assert.equal(pick(-0.2, 5, kind), 0);
    assert.equal(pick(1.4, 5, kind), 4);
    assert.equal(pick(Number.NaN, 5, kind), 0);
    assert.equal(pick(0.5, 0, kind), -1);
  }
});

test("a curve placed by its own scale reads the point whose band the pointer is in", () => {
  // The pay curves are sampled every €100 with the ceiling slotted in between
  // two samples, and start a padding in from the edge, so neither rule above
  // places them. A hit band's middle has to read back its own point, or the
  // tooltip under the pointer and the readout name two different salaries.
  const places = [0.04, 0.1, 0.16, 0.19, 0.22, 0.28, 0.96];
  const bands = bandsOf(places);
  for (const [i, [from, to]] of bands.entries()) {
    assert.ok(from < places[i] && places[i] < to, `point ${i} is outside its band`);
    assert.equal(nearest((from + to) / 2, places), i, `band ${i} reads back`);
    if (i) assert.equal(from, bands[i - 1][1], `bands ${i - 1} and ${i} leave a gap`);
  }
  assert.equal(nearest(0, places), 0);
  assert.equal(nearest(1, places), places.length - 1);
  assert.equal(nearest(0.5, []), -1);
});

test("a map's shades change in the gaps, on round numbers, and split no equal pair", () => {
  // Three clumps and one city far above them: equal steps would put the three
  // clumps in one shade, and equal counts would cut a clump in half.
  const clumps = [985, 999, 999.5, 1046, 1319, 1324, 1329, 1493, 1518, 2505];
  const cuts = naturalCuts(clumps, 4);
  assert.deepEqual(cuts, [1200, 1400, 2000]);
  assert.deepEqual(
    clumps.map((v) => shadeOf(v, cuts)),
    [0, 0, 0, 0, 1, 1, 1, 2, 2, 3]
  );
  // On a cut is above it, and nothing published has no shade at all.
  assert.equal(shadeOf(1400, cuts), 2);
  assert.equal(shadeOf(null, cuts), null);

  // Whatever arrives, every cut lies between two groups and every group holds
  // something: an empty shade in the key is a claim about a city nobody has.
  for (const values of [
    [1, 1, 1, 2, 3],
    [0.12, 0.13, 0.9, 0.95],
    Array.from({ length: 28 }, (_, i) => 1000 + ((i * 7919) % 613)),
    [5, 5, 5],
    [7],
    [],
    [null, 3, undefined, 9],
  ]) {
    const real = values.filter(Number.isFinite);
    for (const groups of [2, 4, 5]) {
      const at = naturalCuts(values, groups);
      assert.equal(at.length, Math.max(0, Math.min(groups, new Set(real).size) - 1));
      const used = new Set(real.map((v) => shadeOf(v, at)));
      if (real.length) assert.equal(used.size, at.length + 1, `${values} into ${groups}`);
      assert.deepEqual(
        at,
        [...at].sort((a, b) => a - b)
      );
    }
  }
});

test("a cut is the roundest number its gap holds", () => {
  assert.deepEqual(naturalCuts([1131, 1185], 2), [1150]);
  assert.deepEqual(naturalCuts([1998, 2002], 2), [2000]);
  assert.deepEqual(naturalCuts([0.61, 0.68], 2), [0.65]);
});
