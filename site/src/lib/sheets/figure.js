/**
 * One published figure, ready to go: its number, whose it is, its period and the
 * page it opens. A card of `/kalendar/` hands over what it prints, and so does a
 * section elsewhere whose every number is its publisher's own.
 */
import { COPY } from "../content.js";
import { REUSE, mayOffer } from "../reuse.js";
import { dateLong } from "../format.js";
import { sendable } from "../view/sheet.js";

/** The publisher's key in `reuse.js`, by the name the page prints. */
const keyOf = (who) =>
  Object.keys(REUSE).find((key) => REUSE[key].name.bg === who.bg || REUSE[key].name.en === who.en);

/**
 * @typedef {{bg: string, en: string}} Pair
 * @param {{href: string, name: Pair, value: Pair, what: Pair, when: Pair,
 *          from: {who: Pair}, mark?: Pair|null, since?: string|null, told?: Pair|null,
 *          note?: Pair|null, ours?: boolean}} card
 *   a card of `view/calendar.js#board`, or a section in the same words; `ours`
 *   says the number is our sum over the publisher's
 * @param {"bg"|"en"} lang
 */
export function figureSent(card, lang) {
  const [path, anchor] = card.href.split("#");
  const say = (pair) => pair?.[lang] ?? "";
  const whose = `${say(card.from.who)}${say(card.mark)}`;
  const key = keyOf(card.from.who);
  const ours = Boolean(card.ours);
  const credit = [whose, card.since && dateLong(card.since, lang), ours && say(COPY.mktOurs)];
  return sendable({
    path,
    hash: anchor ? `#${anchor}` : "",
    lang,
    says: `${say(card.name)}, ${say(card.when)}: ${say(card.value)} (${say(card.what)}). ${whose}.`,
    // As far as the publisher's terms let a picture of their numbers go.
    sheet: mayOffer(key ? [key] : [], ours)
      ? {
          title: say(card.name),
          value: say(card.value),
          says: `${say(card.what)}, ${say(card.when)}`,
          note: [say(card.told), say(card.note)].filter(Boolean).join(" "),
          sources: [
            credit.filter(Boolean).join(", "),
            ...(ours && REUSE[key].disclaimer ? [say(REUSE[key].disclaimer)] : []),
          ],
        }
      : null,
  });
}
