/**
 * One new figure of `/kalendar/`, ready to go: its number, whose it is, the day
 * it came and the page it opens. The picture's chart is the card's own.
 */
import { REUSE, mayOffer } from "../reuse.js";
import { dateLong } from "../format.js";
import { sendable } from "../view/sheet.js";

/** The publisher's key in `reuse.js`, by the name the card prints. */
const keyOf = (who) =>
  Object.keys(REUSE).find((key) => REUSE[key].name.bg === who.bg || REUSE[key].name.en === who.en);

/**
 * @param {object} card  a card of `view/calendar.js#board`
 * @param {"bg"|"en"} lang
 */
export function figureSent(card, lang) {
  const [path, anchor] = card.href.split("#");
  const say = (pair) => pair?.[lang] ?? "";
  const whose = `${say(card.from.who)}${say(card.mark)}`;
  const mine = [keyOf(card.from.who)].filter(Boolean);
  return sendable({
    path,
    hash: anchor ? `#${anchor}` : "",
    lang,
    says: `${say(card.name)}, ${say(card.when)}: ${say(card.value)} (${say(card.what)}). ${whose}.`,
    // The publisher's own numbers as they printed them, or no picture.
    sheet: mayOffer(mine, false)
      ? {
          title: say(card.name),
          value: say(card.value),
          says: `${say(card.what)}, ${say(card.when)}`,
          note: [say(card.told), say(card.note)].filter(Boolean).join(" "),
          sources: [`${whose}, ${dateLong(card.since, lang)}`],
        }
      : null,
  });
}
