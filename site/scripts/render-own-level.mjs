/**
 * The reader's own figure on a chart of everybody's, as the browser drew it.
 * `/salary/` lays their gross over the average and `/credit/` their rate over
 * the country's, off one `plot.js#withLevel`.
 */

/** Where the reader's own level stands on its chart, read off the axis beside it. */
export const levelDrawn = (page, chart) =>
  page.locator(chart).evaluate((root) => {
    const middle = (el) => {
      const box = el.getBoundingClientRect();
      return box.top + box.height / 2;
    };
    const ticks = [...root.querySelectorAll(".yaxis .plot-tick")].map((el) => ({
      y: middle(el),
      text: el.textContent,
    }));
    const line = root.querySelector(".plot-own");
    return {
      ticks,
      y: line && middle(line),
      name: root.querySelector(".own-name")?.textContent.trim() ?? null,
      aria: root.querySelector("svg.pane").getAttribute("aria-label"),
    };
  });

/** The figure the axis gives that height, between its lowest tick and its highest. */
export function readOffAxis({ ticks, y }, figure) {
  const [low, high] = [ticks[0], ticks.at(-1)];
  const share = (low.y - y) / (low.y - high.y);
  return figure(low.text) + share * (figure(high.text) - figure(low.text));
}
