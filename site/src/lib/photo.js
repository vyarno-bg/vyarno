/**
 * A part of the page as a picture, drawn in the reader's own tab.
 *
 * A canvas takes no HTML. An SVG shown as an image resolves no `@font-face`, and
 * a `foreignObject` closes the canvas for reading in Safari. So the marks of a
 * drawing go through a `data:` image with their computed styles written in, and
 * every letter is drawn where the browser has already set it, in the page's own
 * faces. What comes out is what was on the screen, colours and theme included,
 * with no second description of it to fall behind.
 *
 * `img-src 'self' data:` refuses a blob, so what an `<img>` shows is a data URL.
 */

/** What a mark is drawn with, once it has left the stylesheet behind. */
const MARK = [
  "display",
  "visibility",
  "opacity",
  "r",
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-dasharray",
  "stroke-linecap",
  "stroke-linejoin",
  "vector-effect",
  "paint-order",
];

const isShown = (el) =>
  el.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) ??
  el.getClientRects().length > 0;

/** Words for a screen reader, which the page clips to nothing and a canvas would draw. */
const isAloud = (el, within) => {
  for (let at = el; at && at !== within; at = at.parentElement) {
    if (getComputedStyle(at).clipPath !== "none") return true;
  }
  return false;
};

const isClear = (colour) => /^transparent$|[,/] ?0\)$/.test(colour);

/** What a drawing's last dot may stand out of its box by, in the page's pixels. */
const OVER = 12;

/**
 * The drawing's marks as an image, and the box it takes on the page. Its words
 * are drawn apart, in our faces. Drawn at the size it will have, since a stroke
 * the page holds to one width is held to it here too, and has to grow with the
 * rest.
 */
async function marksOf(svg, scale) {
  const copy = svg.cloneNode(true);
  const drawn = copy.querySelectorAll("*");
  const grown = (lengths) => lengths.replace(/[\d.]+/g, (n) => n * scale);
  svg.querySelectorAll("*").forEach((el, i) => {
    const css = getComputedStyle(el);
    const holds = css.vectorEffect === "non-scaling-stroke";
    const value = (p) =>
      holds && /^stroke-(width|dasharray)$/.test(p)
        ? grown(css.getPropertyValue(p))
        : css.getPropertyValue(p);
    drawn[i].setAttribute("style", MARK.map((p) => `${p}:${value(p)}`).join(";"));
  });
  for (const el of copy.querySelectorAll("text, title, desc")) el.remove();
  const css = getComputedStyle(svg);
  const over = css.overflowX === "visible" ? OVER : 0;
  const { left, top, width, height } = svg.getBoundingClientRect();
  const box = {
    left: left - over,
    top: top - over,
    width: width + 2 * over,
    height: height + 2 * over,
  };
  // The page's own scale, so that the wider box keeps every mark where it is.
  const { a, d, e, f } = svg.getScreenCTM();
  copy.setAttribute(
    "viewBox",
    [(box.left - e) / a, (box.top - f) / d, box.width / a, box.height / d].join(" ")
  );
  copy.setAttribute("preserveAspectRatio", "none");
  copy.setAttribute("width", box.width * scale);
  copy.setAttribute("height", box.height * scale);
  copy.style.filter = css.filter;
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await image.decode();
  return { image, box };
}

/** A line from one corner to another, whole, dashed or dotted as the page's is. */
function rule(ctx, [x1, y1, x2, y2], { width, style, colour }) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.setLineDash(
    style === "dotted" ? [width, width] : style === "dashed" ? [2 * width, width] : []
  );
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);
}

/**
 * The stripes a line's key and a hatched ground are painted with: a gradient of
 * one colour and nothing, said by the page as an angle and two lengths. Without
 * them two lines told apart by their dash alone have one name.
 */
function stripesOf(ctx, { backgroundImage: said }, [x, y, w, h], scale) {
  const [, angle, colour] = /repeating-linear-gradient\((\d+)deg, (.+?) 0px/.exec(said) ?? [];
  if (!colour) return;
  const [on, every] = [...new Set(said.match(/[\d.]+(?=px)/g).map(Number))].filter(Boolean);
  const turn = (angle * Math.PI) / 180;
  const [dx, dy] = [Math.sin(turn), -Math.cos(turn)];
  const long = Math.abs(w * dx) + Math.abs(h * dy);
  const far = w + h;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let at = (on * scale) / 2; at < long + on * scale; at += every * scale) {
    const [cx, cy] = [x + w / 2 + (at - long / 2) * dx, y + h / 2 + (at - long / 2) * dy];
    const ends = [cx - dy * far, cy + dx * far, cx + dy * far, cy - dx * far];
    rule(ctx, ends, { width: on * scale, style: "solid", colour });
  }
  ctx.restore();
}

/** A dot, or a box with round corners: its ground and the ring round it. */
function roundOf(ctx, css, [x, y, w, h], radius, scale) {
  const width = parseFloat(css.borderTopWidth) * scale;
  ctx.beginPath();
  ctx.roundRect(x + width / 2, y + width / 2, w - width, h - width, radius - width / 2);
  ctx.fillStyle = css.backgroundColor;
  ctx.fill();
  if (!width) return;
  ctx.strokeStyle = css.borderTopColor;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** A box's ground and its rules: `css` is its own or its `::before`'s. */
function boxOf(ctx, css, box, scale) {
  const [x, y, w, h] = box;
  ctx.globalAlpha = parseFloat(css.opacity);
  const corner = css.borderTopLeftRadius;
  const radius = corner.endsWith("%")
    ? (parseFloat(corner) / 100) * Math.min(w, h)
    : Math.min(parseFloat(corner) * scale, w / 2, h / 2);
  if (radius && ctx.roundRect) roundOf(ctx, css, box, radius, scale);
  else {
    if (!isClear(css.backgroundColor)) {
      ctx.fillStyle = css.backgroundColor;
      ctx.fillRect(x, y, w, h);
    }
    stripesOf(ctx, css, box, scale);
    const sides = {
      Top: (half) => [x, y + half, x + w, y + half],
      Bottom: (half) => [x, y + h - half, x + w, y + h - half],
      Left: (half) => [x + half, y, x + half, y + h],
      Right: (half) => [x + w - half, y, x + w - half, y + h],
    };
    for (const [side, ends] of Object.entries(sides)) {
      const width = parseFloat(css[`border${side}Width`]) * scale;
      const colour = css[`border${side}Color`];
      const style = css[`border${side}Style`];
      if (width > 0 && style !== "none" && !isClear(colour)) {
        rule(ctx, ends(width / 2), { width, style, colour });
      }
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * The swatch a legend's word opens on, which a page draws as a `::before` with no
 * words in it. It has no box of its own to ask for, so it is set at the head of
 * its word's first line, as the inline block it is.
 */
function swatchOf(ctx, el, at, scale) {
  const css = getComputedStyle(el, "::before");
  if (css.content !== '""' || css.display === "none") return;
  const outer = (size, ...borders) =>
    (parseFloat(css[size]) || 0) +
    (css.boxSizing === "border-box"
      ? 0
      : borders.reduce((sum, side) => sum + parseFloat(css[`border${side}Width`]), 0));
  const [width, height] = [outer("width", "Left", "Right"), outer("height", "Top", "Bottom")];
  if (!(width > 0 && width < 40)) return;
  const line = el.getClientRects()[0];
  const top = line.top + (line.height - height) / 2;
  boxOf(ctx, css, at({ left: line.left, top, width, height }), scale);
}

/**
 * The words of one text node, each where the page has it. A figure goes digit by
 * digit: the page sets digits to one width, so that sums line up under each
 * other, and a canvas has no way to ask for that.
 */
function wordsOf(ctx, node, at, scale) {
  const host = node.parentElement;
  const css = getComputedStyle(host);
  const inDrawing = host.ownerSVGElement;
  const size = parseFloat(css.fontSize) * (inDrawing ? host.getScreenCTM().a : 1) * scale;
  ctx.font = `${css.fontStyle} ${css.fontWeight} ${size}px ${css.fontFamily}`;
  ctx.fillStyle = inDrawing ? css.fill : css.color;
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ctx.measureText("x");
  const range = document.createRange();
  for (const { 0: word, index } of node.data.matchAll(/\p{L}+|\S/gu)) {
    range.setStart(node, index);
    range.setEnd(node, index + word.length);
    const box = range.getClientRects()[0];
    if (!box?.width) continue;
    const [x, y, , h] = at(box);
    ctx.fillText(word, x, y + (h - up - down) / 2 + up);
  }
}

/**
 * Draw `el` onto a canvas, `width` pixels wide from `x`, `y`.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {Element} el  laid out on the page, on the screen or off it
 * @param {{x: number, y: number, width: number}} to
 */
export async function photograph(ctx, el, { x, y, width }) {
  const from = el.getBoundingClientRect();
  const scale = width / from.width;
  const at = (r) => [
    x + (r.left - from.left) * scale,
    y + (r.top - from.top) * scale,
    r.width * scale,
    r.height * scale,
  ];
  for (const each of [el, ...el.querySelectorAll("*")]) {
    if (each.ownerSVGElement || !isShown(each)) continue;
    const box = each.getBoundingClientRect();
    if (each.localName === "svg") {
      const marks = await marksOf(each, scale);
      ctx.drawImage(marks.image, ...at(marks.box));
    } else if (box.width && box.height) boxOf(ctx, getComputedStyle(each), at(box), scale);
    if (each.localName !== "svg") swatchOf(ctx, each, at, scale);
  }
  const words = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (words.nextNode()) {
    const host = words.currentNode.parentElement;
    if (!words.currentNode.data.trim() || host.closest("title, desc, button")) continue;
    if (isShown(host) && !isAloud(host, el)) wordsOf(ctx, words.currentNode, at, scale);
  }
}

/** How wide a picture of ours is: what a chat scales down and never up. */
export const PICTURE_WIDTH = 1200;

/**
 * `el` as a picture: the file to hand over and what an `<img>` shows.
 *
 * None of a chart with the reader's own figure across it (`plot.js#withLevel`):
 * without the line, the axis stretched to hold it still says how large it is. Hand
 * in a chart drawn from the published run alone.
 *
 * @param {Element} el
 * @param {string} name  the file's, without its extension
 * @returns {Promise<{file: File, src: string}>}
 */
export async function pictureOf(el, name) {
  if (el.querySelector(".plot-own, .own-name")) throw new Error("the reader's figure is on it");
  // Laid out before it is waited for: a face first used here is asked for then.
  el.getBoundingClientRect();
  await document.fonts.ready;
  const box = el.getBoundingClientRect();
  const canvas = document.createElement("canvas");
  // The page's own letterforms: Bulgarian «т» and «к» are not the Russian ones.
  canvas.lang = document.documentElement.lang;
  canvas.width = PICTURE_WIDTH;
  canvas.height = Math.round((box.height * PICTURE_WIDTH) / box.width);
  await photograph(canvas.getContext("2d"), el, { x: 0, y: 0, width: PICTURE_WIDTH });
  // Not `toBlob`: Chromium encodes that in its idle time, seconds later on a busy
  // page, and a tap lets the share sheet open only while it is fresh.
  const src = canvas.toDataURL("image/png");
  const bytes = Uint8Array.from(atob(src.slice(src.indexOf(",") + 1)), (c) => c.charCodeAt(0));
  return { file: new File([bytes], `${name}.png`, { type: "image/png" }), src };
}
