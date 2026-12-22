/**
 * Where things sit on `BulgariaMap.svelte`: the towns, the labels, and the way
 * from one област to the next.
 *
 * The outlines are generated and these are placed by hand, so they are held to
 * the outlines by `verify_map.mjs`: a town sits inside its own област, and so
 * does the label that names it.
 */
import { MAP_BOX, PROJECTION } from "./bulgaria.js";

/**
 * The town each област is named after, as [latitude, longitude].
 *
 * Софийска област has none: it is governed from the capital, which is an област
 * of its own, so a price for its town does not exist and nothing is drawn.
 */
const TOWNS = {
  blagoevgrad: [42.0209, 23.0943],
  burgas: [42.5048, 27.4626],
  varna: [43.2141, 27.9147],
  "veliko-tarnovo": [43.0757, 25.6172],
  vidin: [43.9962, 22.8679],
  vratsa: [43.2102, 23.5529],
  gabrovo: [42.8742, 25.3187],
  dobrich: [43.5726, 27.8273],
  kardzhali: [41.6338, 25.3777],
  kyustendil: [42.2839, 22.6911],
  lovech: [43.137, 24.7142],
  montana: [43.4085, 23.2257],
  pazardzhik: [42.1928, 24.3336],
  pernik: [42.6052, 23.0378],
  pleven: [43.417, 24.6067],
  plovdiv: [42.1354, 24.7453],
  razgrad: [43.5333, 26.5167],
  ruse: [43.8356, 25.9657],
  silistra: [44.1171, 27.2606],
  sliven: [42.6816, 26.3292],
  smolyan: [41.5774, 24.7011],
  sofiya: [42.6977, 23.3219],
  "stara-zagora": [42.4258, 25.6345],
  targovishte: [43.2467, 26.5725],
  haskovo: [41.9344, 25.5556],
  shumen: [43.2706, 26.9229],
  yambol: [42.4842, 26.5035],
};

/** @typedef {{x: number, y: number}} Point */

/** @type {Record<string, Point>} */
export const TOWN_AT = Object.freeze(
  Object.fromEntries(
    Object.entries(TOWNS).map(([code, [lat, lon]]) => [
      code,
      {
        x: Math.round((lon - PROJECTION.lon0) * PROJECTION.kx),
        y: Math.round((PROJECTION.lat1 - lat) * PROJECTION.ky),
      },
    ])
  )
);

/**
 * The middle of each област's label, in the outlines' box: a roomy spot that is
 * clear of the town's dot, or square on it where the област is too small.
 *
 * @type {Record<string, Point>}
 */
export const LABEL_AT = Object.freeze({
  blagoevgrad: { x: 182, y: 555 },
  burgas: { x: 772, y: 340 },
  varna: { x: 837, y: 226 },
  "veliko-tarnovo": { x: 522, y: 214 },
  vidin: { x: 54, y: 96 },
  vratsa: { x: 234, y: 176 },
  gabrovo: { x: 470, y: 292 },
  dobrich: { x: 870, y: 112 },
  kardzhali: { x: 512, y: 600 },
  kyustendil: { x: 118, y: 432 },
  lovech: { x: 339, y: 258 },
  montana: { x: 150, y: 126 },
  pazardzhik: { x: 283, y: 482 },
  pernik: { x: 74, y: 336 },
  pleven: { x: 364, y: 140 },
  plovdiv: { x: 394, y: 420 },
  razgrad: { x: 679, y: 114 },
  ruse: { x: 580, y: 126 },
  silistra: { x: 736, y: 56 },
  sliven: { x: 593, y: 345 },
  smolyan: { x: 362, y: 541 },
  "sofia-oblast": { x: 252, y: 335 },
  sofiya: { x: 160, y: 330 },
  "stara-zagora": { x: 518, y: 423 },
  targovishte: { x: 650, y: 216 },
  haskovo: { x: 566, y: 512 },
  shumen: { x: 744, y: 172 },
  yambol: { x: 680, y: 425 },
});

/** A point of the box as percentages of it, for HTML laid over the outlines. */
export const percentAt = (point) => ({
  left: (point.x / MAP_BOX.w) * 100,
  top: (point.y / MAP_BOX.h) * 100,
});

const WAYS = {
  ArrowRight: { x: 1, y: 0 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowDown: { x: 0, y: 1 },
  ArrowUp: { x: 0, y: -1 },
};

/**
 * The област an arrow key goes to: the nearest that way on the map, counting a
 * step sideways as twice a step ahead. At the edge the key stays where it is.
 *
 * @param {string} from
 * @param {string} key  the event's own `key`
 * @param {string[]} [among]  the области that open something
 * @returns {string|null}  null for a key that is not an arrow
 */
export const stepFrom = (from, key, among = Object.keys(LABEL_AT)) => {
  const way = WAYS[key];
  const here = LABEL_AT[from];
  if (!way || !here) return null;
  let found = from;
  let shortest = Infinity;
  for (const code of among) {
    const there = LABEL_AT[code];
    const dx = there.x - here.x;
    const dy = there.y - here.y;
    const ahead = dx * way.x + dy * way.y;
    const aside = Math.abs(dx * way.y) + Math.abs(dy * way.x);
    if (ahead <= 0 || aside > ahead * 2) continue;
    const distance = ahead + 2 * aside;
    if (distance < shortest) {
      shortest = distance;
      found = code;
    }
  }
  return found;
};
