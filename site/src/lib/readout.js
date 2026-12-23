/**
 * A chart that answers when touched: `use:readout` on a `.plot`.
 *
 * A `<title>` per mark is the browser's tooltip and nothing else, unreachable
 * by touch and by keyboard. This puts the point under the pointer, the finger
 * or the arrow keys into one line over the plot (period, value, unit) and
 * announces it, so the same figure reaches all three.
 *
 * **Nothing here is in the served HTML, and nothing has to be.** The box is
 * made at mount and drawn over the plot rather than in the flow, so the page
 * does not move when it arrives (`verify_render_layout.mjs` §"moves under the reader");
 * every figure it can show is already text in the numbers table under the
 * chart, which is what a crawler and a reader without script get.
 *
 * The text comes from the caller as `text(i)`, which is where the period is
 * written the way the page writes it and the value in its own unit. The index
 * is `pick()` below, the same arithmetic `plot.js` places the marks with, or
 * `nearest()` over the places a chart with its own scale passes, so a readout
 * cannot name a point the pointer is not over.
 */

/**
 * Which point a position across the plot is nearest, as an index.
 *
 * A line has its first and last point ON the two edges (`plot.js#plotX`), so
 * the nearest point is a rounding over n−1 gaps. Columns divide the box into n
 * equal slots (`plot.js#columnX`), so a position falls in one slot or the next.
 * Rows are columns turned on their side: n slots down the box, `frac` measured
 * from its top.
 *
 * @param {number} frac  position across the plot box, 0 at the left edge (top for rows)
 * @param {number} n     how many points
 * @param {"line"|"column"|"row"} kind
 * @returns {number}
 */
export function pick(frac, n, kind = "line") {
  if (!(n > 0)) return -1;
  const f = Math.min(1, Math.max(0, Number.isFinite(frac) ? frac : 0));
  const i = kind === "line" ? Math.round(f * (n - 1)) : Math.floor(f * n);
  return Math.min(n - 1, Math.max(0, i));
}

/**
 * Where point `i` sits across the box (down it, for rows), as a fraction, by
 * the same rules.
 *
 * @param {number} i
 * @param {number} n
 * @param {"line"|"column"|"row"} kind
 */
export function placeOf(i, n, kind = "line") {
  if (!(n > 0)) return 0;
  if (kind !== "line") return (i + 0.5) / n;
  return n > 1 ? i / (n - 1) : 0.5;
}

/**
 * Which point is nearest a position, where the points are placed by the chart's
 * own scale rather than evenly: a curve sampled in euros, whose first point is
 * not at the box's edge and whose ceiling may fall between two samples.
 *
 * @param {number} frac
 * @param {number[]} places  each point's position across the box, as a fraction
 */
export function nearest(frac, places) {
  let best = -1;
  for (let i = 0; i < places.length; i++) {
    if (best < 0 || Math.abs(places[i] - frac) < Math.abs(places[best] - frac)) best = i;
  }
  return best;
}

/**
 * The band each point owns, out to halfway to its neighbours, as `[from, to]`
 * fractions of the box: a hit mark drawn on it is the point `nearest` reads.
 *
 * @param {number[]} places  ascending
 */
export function bandsOf(places) {
  const n = places.length;
  const edge = (i) => {
    if (n < 2) return i <= 0 ? 0 : 1;
    if (i <= 0) return places[0] - (places[1] - places[0]) / 2;
    if (i >= n) return places[n - 1] + (places[n - 1] - places[n - 2]) / 2;
    return (places[i - 1] + places[i]) / 2;
  };
  return places.map((_, i) => [edge(i), edge(i + 1)]);
}

let made = 0;

/**
 * The action.
 *
 * A ranking's rows are read down the box, the box sits under the row, and
 * focus opens on `start`, the row the page is about, where a series opens on
 * its newest point.
 *
 * @param {HTMLElement} node  the `.plot`; its `svg.pane` is what is touched
 * @param {{n: number, text: (i: number) => string, kind?: "line"|"column"|"row",
 *          hint?: string, start?: number, places?: number[]}} params
 *   `places`, for a series placed by its own scale: see `nearest`.
 */
export function readout(node, params) {
  let { n, text, kind = "line", hint = "", start = -1, places = null } = params ?? {};
  const indexAt = (frac) => (places ? nearest(frac, places) : pick(frac, n, kind));
  const placeAt = (i) => (places ? places[i] : placeOf(i, n, kind));
  const pane = node.querySelector("svg.pane");
  if (!pane) return {};

  const box = document.createElement("p");
  box.className = "readout";
  box.setAttribute("aria-live", "polite");
  box.hidden = true;
  const rule = document.createElement("span");
  rule.className = "readout-rule";
  rule.setAttribute("aria-hidden", "true");
  rule.hidden = true;
  node.append(rule, box);

  // The pane is the stop, because its name already describes the whole chart;
  // the hint, read after the name, says the arrows read it point by point.
  // `hidden`, because a description is read from a hidden node all the same,
  // and an id with a box is a place the language control carries a reader to
  // (SiteHeader.svelte#nearestSectionId).
  const said = document.createElement("span");
  said.id = `readout-${++made}`;
  said.hidden = true;
  said.textContent = hint;
  node.append(said);
  pane.setAttribute("tabindex", "0");
  pane.setAttribute("aria-describedby", said.id);

  let at = -1;
  let pinned = false;

  const marks = () => pane.querySelectorAll(kind === "line" ? ".plot-hit" : ".plot-bar");
  const opening = () => (start >= 0 && start < n ? start : n - 1);

  function show(i) {
    if (!(n > 0)) return hide();
    at = Math.min(n - 1, Math.max(0, i));
    box.textContent = text(at);
    box.hidden = false;
    rule.hidden = false;
    // Placed in the plot's own box, measured now: the gutter is `auto`, so the
    // pane's left edge moves with the widest tick.
    const p = pane.getBoundingClientRect();
    const o = node.getBoundingClientRect();
    const w = box.offsetWidth;
    if (kind === "row") {
      // Under the row, from the box's left edge; the bar itself is the mark,
      // so no rule is drawn through it.
      const slot = p.height / n;
      rule.hidden = true;
      box.style.top = `${p.top - o.top + (at + 1) * slot + 2}px`;
      box.style.left = `${Math.min(Math.max(0, p.left - o.left), Math.max(0, o.width - w))}px`;
    } else {
      const x = p.left - o.left + placeAt(at) * p.width;
      rule.style.left = `${x}px`;
      rule.style.top = `${p.top - o.top}px`;
      rule.style.height = `${p.height}px`;
      // Clamped inside the plot, so a point at either edge does not push the
      // box off a phone's screen.
      box.style.left = `${Math.min(Math.max(0, x - w / 2), Math.max(0, o.width - w))}px`;
    }
    marks().forEach((m, j) => m.classList.toggle("is-read", j === at));
  }

  function hide() {
    at = -1;
    box.hidden = true;
    rule.hidden = true;
    marks().forEach((m) => m.classList.remove("is-read"));
  }

  const fracOf = (e) => {
    const p = pane.getBoundingClientRect();
    if (kind === "row") return p.height > 0 ? (e.clientY - p.top) / p.height : 0;
    return p.width > 0 ? (e.clientX - p.left) / p.width : 0;
  };

  const onMove = (e) => {
    if (e.pointerType === "mouse" || pinned) show(indexAt(fracOf(e)));
  };
  // A tap pins the point, so a finger lifting off the glass leaves it read.
  const onDown = (e) => {
    pinned = true;
    show(indexAt(fracOf(e)));
  };
  const onLeave = (e) => {
    if (e.pointerType === "mouse" && document.activeElement !== pane) hide();
  };
  // Up is later on a series and earlier on a ranking, which reads top down.
  const STEPS = {
    row: { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 },
    series: { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 },
  };
  const onKey = (e) => {
    const step = STEPS[kind === "row" ? "row" : "series"][e.key];
    if (step) show((at < 0 ? opening() : at) + step);
    else if (e.key === "Home") show(0);
    else if (e.key === "End") show(n - 1);
    else if (e.key === "Escape") return hide();
    else return;
    e.preventDefault();
  };
  // Focus opens on the newest point, which is the one every page quotes.
  const onFocus = () => {
    if (at < 0) show(opening());
  };
  const onBlur = () => {
    pinned = false;
    hide();
  };
  // A tap anywhere else lets go of a pinned point.
  const onOutside = (e) => {
    if (pinned && !node.contains(/** @type {Node} */ (e.target))) {
      pinned = false;
      hide();
    }
  };

  pane.addEventListener("pointermove", onMove);
  pane.addEventListener("pointerdown", onDown);
  pane.addEventListener("pointerleave", onLeave);
  pane.addEventListener("keydown", onKey);
  pane.addEventListener("focus", onFocus);
  pane.addEventListener("blur", onBlur);
  document.addEventListener("pointerdown", onOutside);

  return {
    update(next) {
      ({ n, text, kind = "line", hint = "", start = -1, places = null } = next ?? {});
      said.textContent = hint;
      if (at >= 0) show(Math.min(at, n - 1));
    },
    destroy() {
      pane.removeEventListener("pointermove", onMove);
      pane.removeEventListener("pointerdown", onDown);
      pane.removeEventListener("pointerleave", onLeave);
      pane.removeEventListener("keydown", onKey);
      pane.removeEventListener("focus", onFocus);
      pane.removeEventListener("blur", onBlur);
      document.removeEventListener("pointerdown", onOutside);
      box.remove();
      rule.remove();
      said.remove();
    },
  };
}
