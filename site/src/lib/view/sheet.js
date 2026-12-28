/**
 * One result on one sheet, and what a page may send of it.
 *
 * A sheet is what the reader saves, prints or keeps (`Keep.svelte`), and what
 * the picture a page sends is taken of (`Send.svelte`). Each calculator builds
 * its own in `lib/sheets/`, a file a page so that no page loads another's words,
 * and the name of the function says whose figures are on it:
 *
 *   - `…Sheet` is the reader's result. It carries whatever they typed, because it
 *     is their file, and nothing in our code gives it a way off the device;
 *   - `…Sent` is the page's own example, worked out from published figures. It
 *     takes payloads, a day, a tab and a language, and **no figure a reader
 *     typed**, so a pay, a loan or a rent has no way onto what is sent
 *     (`docs/principles.md` P2). The one that does send something of the
 *     reader's is the calculator's, and its list is closed in `view/share.js`.
 *
 * `scripts/verify_view_sheet.mjs` reads the parameters of every `…Sent`.
 */
import { langHref } from "../stores.js";

/** Where a share surface sends a stranger. Checked against the sitemap's own. */
export const SHARE_ORIGIN = "https://vyarno.bg";

/** The same address as a reader says it, for a surface that cannot carry a link. */
export const SHARE_DOMAIN = "vyarno.bg";

/** Viber cuts a message sent by a link here, and the address stands last in it. */
export const MESSAGE_MAX = 200;

/**
 * A line of the sheet: what it is, its figure, and whether it is a sum.
 * @typedef {[label: string, value: string, sum?: boolean]} Row
 *
 * @typedef {{
 *   title: string,
 *   value: string,
 *   says: string,
 *   asked?: Row[],
 *   lines?: Row[],
 *   note?: string,
 *   sources: string[],
 *   address: string,
 *   label?: string,
 *   example?: boolean,
 * }} Sheet
 *   `asked` is what the sum was worked out with and the lines do not already
 *   say, defaults included; `note` is what the sum takes for granted; `label` is the same in one line, for the list of
 *   kept results.
 */

/** Drops what a page left out: a line it has no figure for is not a line. */
export const linesOf = (...rows) => rows.filter(Boolean);

/** A page's address as it is printed and read out, in the reader's own language. */
const addressOf = (path, lang) => `${SHARE_DOMAIN}${langHref(path, lang).replace(/^\/$/, "")}`;

/**
 * A page's own sheet, with its address on its face.
 *
 * @param {{path: string, lang: "bg"|"en"} & Omit<Sheet, "address">} sheet
 *   `path` is the page's Bulgarian one
 * @returns {Sheet}
 */
export const sheetOf = ({ path, lang, ...sheet }) => ({ ...sheet, address: addressOf(path, lang) });

/**
 * One example, ready to go: the sheet its picture is taken of, and the message.
 *
 * @param {object} what
 * @param {string} what.path   the page's Bulgarian path
 * @param {string} [what.hash]  the section it opens on, where one says more
 * @param {"bg"|"en"} what.lang
 * @param {string} what.says   the sentence, without the address
 * @param {Omit<Sheet, "address"> | null} what.sheet  what is on the picture, null
 *   where a publisher's terms let none go (`reuse.js#mayOffer`)
 */
export function sendable({ path, hash = "", lang, says, sheet }) {
  const url = `https://${addressOf(path, lang)}${hash}`;
  return {
    file: `vyarno${path === "/" ? "" : `-${path.replaceAll("/", "")}`}`,
    sheet: sheet && sheetOf({ path, lang, ...sheet }),
    says,
    url,
    message: `${says} ${url}`,
  };
}
