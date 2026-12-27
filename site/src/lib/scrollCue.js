/**
 * The edge fade of a `.scroll` box, for a browser with no scroll timeline.
 *
 * `tokens.css` fades the edge a table hides columns behind with two lengths
 * that a scroll timeline animates from the box's own position. Without one
 * (Firefox, and Safari before 26) the reader got a clipped column and nothing
 * to say it was clipped, so here a listener sets the same two lengths from the
 * same keyframes. Where the timeline exists this does nothing: the animation
 * owns the lengths, and two writers would fight over them.
 *
 * @param {HTMLElement} box
 */
export function scrollCue(box) {
  if (typeof CSS === "undefined" || CSS.supports("animation-timeline: scroll()")) return {};
  // `@keyframes scroll-cue`: each edge reaches 32px a tenth of the way in.
  const FADE = 32;
  const paint = () => {
    const range = box.scrollWidth - box.clientWidth;
    const at = range > 0 ? Math.min(1, Math.abs(box.scrollLeft) / range) : null;
    const length = (share) => (at === null ? "0px" : `${FADE * Math.min(1, share * 10)}px`);
    box.style.setProperty("--more-before", length(at));
    box.style.setProperty("--more-after", length(1 - at));
  };
  // The box's own size and its table's: a payload that lands after mount
  // widens the table and leaves the box as it was. The observer's first call
  // comes before the first paint, after one layout for every box on the page.
  const sizes = new ResizeObserver(paint);
  sizes.observe(box);
  if (box.firstElementChild) sizes.observe(box.firstElementChild);
  box.addEventListener("scroll", paint, { passive: true });
  return {
    destroy() {
      sizes.disconnect();
      box.removeEventListener("scroll", paint);
    },
  };
}
