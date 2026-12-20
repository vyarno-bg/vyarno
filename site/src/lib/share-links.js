/**
 * The chat addresses the share card opens, and the test the counter applies to
 * every click before it sends one.
 *
 * Each address carries the share sentence, and the sentence carries the
 * reader's own rate. The counter records a followed link WITH its address, so
 * a click on one of these would post that rate to plausible.io: the one route
 * off the device P1 leaves open, and «a click event on an outgoing share» is on
 * the closed list in docs/principles.md. One list for both readers, so a chat
 * app added to the card is dropped by the counter the day it is added.
 */
export const CHAT_ADDRESS = Object.freeze({
  viber: "viber://forward?",
  telegram: "https://t.me/share/url?",
  whatsapp: "https://wa.me/?",
});

/** Whether a URL is one the share card built, by the address it opens. */
export function isChatShare(url) {
  return typeof url === "string" && Object.values(CHAT_ADDRESS).some((a) => url.startsWith(a));
}
