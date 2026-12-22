/**
 * The picture of the country for one round sum, drawn in the reader's browser.
 *
 * It is the same picture for everybody: the sum is `view/squares.js`'s example
 * and nothing here takes another, so what a reader typed has no way onto it.
 * `share-card.js` argues the canvas and the colours, and this file keeps both
 * rules: every colour is read off `tokens.css`, and every word is `COPY`'s.
 *
 * Square, where the calculator's card is 1200×630. A chat draws a picture about
 * 400 pixels wide whatever its shape, and 27 figures on a map are legible there
 * only when the map has the whole width.
 */
import { MAP_BOX, OUTLINES } from "./bulgaria.js";
import { COPY, t } from "./content.js";
import { bgIn, dateShort, euro, integer } from "./format.js";
import { LABEL_AT } from "./map.js";
import { drawWordmark } from "./share-card.js";
import { SHARE_DOMAIN } from "./view/share.js";
import { printedM2 } from "./view/squares.js";

export const SQUARES_CARD = Object.freeze({ width: 1200, height: 1200 });

const PAD = 60;
const WIDE = SQUARES_CARD.width - PAD * 2;
const SCALE = WIDE / MAP_BOX.w;
const MAP_TOP = 300;

/** The custom properties the picture is drawn with, read off a live element. */
export function squaresPalette(el) {
  const style = getComputedStyle(el ?? document.documentElement);
  const read = (name) => style.getPropertyValue(name).trim();
  return {
    paper: read("--surface"),
    blank: read("--paper-2"),
    ink: read("--ink"),
    ink2: read("--ink-2"),
    muted: read("--muted"),
    line: read("--line"),
    coast: read("--control-line"),
    real: read("--real"),
    // Which ink each shade carries is `BulgariaMap.svelte`'s pairing, held to
    // its contrast by `verify_contrast.mjs`.
    shades: [1, 2, 3, 4, 5].map((i) => read(`--map-${i}`)),
    onShade: [1, 2, 3, 4, 5].map((i) => read(i < 4 ? "--ink" : "--paper")),
    serif: read("--serif"),
    sans: read("--sans"),
    mono: read("--mono"),
  };
}

/**
 * Every word on the picture, apart from the drawing so it is testable without a
 * browser. The sum is printed in words of the picture itself: a map of figures
 * that travelled without saying what they are for would be read as prices.
 *
 * @param {ReturnType<typeof import("./view/squares.js").pictureRows>} picture
 * @param {"bg"|"en"} lang
 */
export function squaresCardText(picture, lang) {
  const name = (row) => (lang === "en" ? row.enName : row.bgName);
  const towns = picture.rows.filter((row) => row.value !== null);
  const by = [...towns].sort((a, b) => a.value - b.value);
  const end = (row) => ({
    in: lang === "en" ? `in ${name(row)}` : `${bgIn(name(row))} ${name(row)}`,
    m: integer(printedM2(row.value), lang),
  });
  const [least, most] = [end(by[0]), end(by.at(-1))];
  return {
    title: t(COPY.sqrCardTitle, lang),
    sum: euro(picture.amount, lang),
    says: t(COPY.sqrCardSays, lang),
    ends: t(COPY.sqrCardEnds, lang, {
      least: least.in,
      a: least.m,
      most: most.in,
      b: most.m,
    }),
    source: t(COPY.sqrCardSource, lang, { d: dateShort(picture.asOf, lang) }),
    way: `${SHARE_DOMAIN}${lang === "en" ? "/en" : ""}/kvadrati/`,
    figures: towns.map((row) => ({
      code: row.code,
      shade: row.shade,
      text: integer(printedM2(row.value), lang),
    })),
  };
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {object} args
 * @param {ReturnType<typeof import("./view/squares.js").pictureRows>} args.picture
 * @param {"bg"|"en"} args.lang
 * @param {ReturnType<typeof squaresPalette>} args.palette
 */
export function drawSquaresCard(canvas, { picture, lang, palette }) {
  canvas.width = SQUARES_CARD.width;
  canvas.height = SQUARES_CARD.height;
  const ctx = canvas.getContext("2d");
  const text = squaresCardText(picture, lang);
  const right = SQUARES_CARD.width - PAD;

  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, SQUARES_CARD.width, SQUARES_CARD.height);
  ctx.textBaseline = "alphabetic";
  drawWordmark(ctx, palette, { domain: SHARE_DOMAIN, pad: PAD, baseline: 78 });

  ctx.fillStyle = palette.ink;
  ctx.font = `700 58px ${palette.serif}`;
  ctx.fillText(text.title, PAD, 176);
  ctx.fillStyle = palette.real;
  ctx.fillText(text.sum, PAD, 244);
  const sum = ctx.measureText(text.sum).width;
  ctx.fillStyle = palette.ink2;
  ctx.font = `400 26px ${palette.sans}`;
  ctx.fillText(text.says, PAD + sum + 24, 242);

  ctx.save();
  ctx.translate(PAD, MAP_TOP);
  ctx.scale(SCALE, SCALE);
  ctx.lineJoin = "round";
  const lands = picture.rows.map((row) => ({ row, path: new Path2D(OUTLINES[row.code]) }));
  // The coast first and wider, so what is left of it is the line round the
  // country and not one inside it.
  ctx.strokeStyle = palette.coast;
  ctx.lineWidth = 6 / SCALE;
  for (const { path } of lands) ctx.stroke(path);
  ctx.strokeStyle = palette.paper;
  ctx.lineWidth = 2.5 / SCALE;
  for (const { row, path } of lands) {
    ctx.fillStyle = row.shade === null ? palette.blank : palette.shades[row.shade];
    ctx.fill(path);
    ctx.stroke(path);
  }
  ctx.restore();

  ctx.textAlign = "center";
  ctx.font = `600 34px ${palette.mono}`;
  for (const { code, shade, text: figure } of text.figures) {
    ctx.fillStyle = palette.onShade[shade];
    ctx.fillText(figure, PAD + LABEL_AT[code].x * SCALE, MAP_TOP + LABEL_AT[code].y * SCALE + 12);
  }

  ctx.textAlign = "left";
  ctx.fillStyle = palette.ink;
  ctx.font = `600 32px ${palette.sans}`;
  ctx.fillText(text.ends, PAD, 1070);
  ctx.fillStyle = palette.line;
  ctx.fillRect(PAD, 1104, WIDE, 1);
  ctx.fillStyle = palette.muted;
  ctx.font = `400 24px ${palette.sans}`;
  ctx.fillText(text.source, PAD, 1150);
  ctx.textAlign = "right";
  ctx.font = `600 24px ${palette.mono}`;
  ctx.fillStyle = palette.ink;
  ctx.fillText(text.way, right, 1150);
}
