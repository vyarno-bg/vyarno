/**
 * The picture `/inflacia/` sends: a round 100 € of one year in today's money,
 * over every other year's.
 *
 * A canvas in the page's own colours and faces, for the reasons `share-card.js`
 * gives. What may be on it is `view/oldmoney.js#oldMoneyShare`'s decision, and
 * no reader's sum is in what that returns.
 */
import { euro, periodLong, yearText } from "./format.js";
import { COPY, t } from "./content.js";
import { columnW, columnX, plotY } from "./plot.js";
import { SHARE_CARD, drawWordmark, ellipsize } from "./share-card.js";
import { SHARE_DOMAIN } from "./view/share.js";

const PAD = 64;
const WIDTH = SHARE_CARD.width - PAD * 2;
/** Fixed baselines, so the card is one picture whatever year is on it. */
const Y = Object.freeze({ head: 66, rule: 104, kicker: 162, figure: 276, now: 276, foot: 600 });
const BARS = Object.freeze({ top: 326, height: 190, years: 548 });

/** Every string on the card, apart from the drawing so a test can read it. */
export function oldMoneyCardText({ share, lang }) {
  return {
    kicker: t(COPY.omCardKicker, lang, { sum: share.sum, y: yearText(share.year) }),
    figure: euro(share.now, lang),
    now: t(COPY.omCardNow, lang),
    source: t(COPY.omCardSource, lang, { m: periodLong(share.month, lang) }),
    address: `${SHARE_DOMAIN}${lang === "en" ? "/en" : ""}/inflacia`,
  };
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{share: object, lang: "bg"|"en",
 *          palette: Record<string,string>}} args
 */
export function drawOldMoneyCard(canvas, { share, lang, palette }) {
  canvas.width = SHARE_CARD.width;
  canvas.height = SHARE_CARD.height;
  const ctx = canvas.getContext("2d");
  const text = oldMoneyCardText({ share, lang });

  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, SHARE_CARD.width, SHARE_CARD.height);
  ctx.textBaseline = "alphabetic";
  drawWordmark(ctx, palette, { domain: SHARE_DOMAIN, pad: PAD, baseline: Y.head });
  ctx.fillStyle = palette.line;
  ctx.fillRect(PAD, Y.rule, WIDTH, 1);

  ctx.textAlign = "left";
  ctx.fillStyle = palette.ink2;
  ctx.font = `400 34px ${palette.sans}`;
  ctx.fillText(text.kicker, PAD, Y.kicker);
  ctx.fillStyle = palette.ink;
  ctx.font = `700 124px ${palette.sans}`;
  ctx.letterSpacing = "-3.7px";
  ctx.fillText(text.figure, PAD, Y.figure);
  const width = ctx.measureText(text.figure).width;
  ctx.letterSpacing = "0px";
  ctx.fillStyle = palette.ink2;
  ctx.font = `400 34px ${palette.sans}`;
  ctx.fillText(text.now, PAD + width + 28, Y.now);

  const n = share.path.length;
  const scale = { min: 0, max: Math.max(...share.path.map((p) => p.value)) };
  share.path.forEach((p, i) => {
    const y = plotY(p.value, scale, BARS.height);
    const x = PAD + columnX(i, n, WIDTH);
    const mine = p.year === share.year;
    ctx.fillStyle = mine ? palette.ink : palette.muted;
    ctx.globalAlpha = mine ? 1 : 0.4;
    ctx.fillRect(x, BARS.top + y, columnW(n, WIDTH), BARS.height - y);
    ctx.globalAlpha = 1;
    if (!mine && i !== 0 && i !== n - 1) return;
    ctx.textAlign = "center";
    ctx.fillStyle = mine ? palette.ink : palette.muted;
    ctx.font = `${mine ? 600 : 400} 26px ${palette.mono}`;
    // A chosen year next to an end takes the end's place.
    if (mine || Math.abs(share.path.findIndex((q) => q.year === share.year) - i) > 1) {
      ctx.fillText(yearText(p.year), x + columnW(n, WIDTH) / 2, BARS.years);
    }
  });

  ctx.fillStyle = palette.muted;
  ctx.font = `400 26px ${palette.sans}`;
  ctx.textAlign = "right";
  ctx.fillText(text.address, SHARE_CARD.width - PAD, Y.foot);
  const room = WIDTH - ctx.measureText(text.address).width - 24;
  ctx.textAlign = "left";
  ctx.fillText(ellipsize(ctx, text.source, room), PAD, Y.foot);
}
