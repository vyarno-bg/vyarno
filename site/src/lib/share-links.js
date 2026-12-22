/**
 * The chat addresses the share card opens.
 *
 * Each is followed with the share sentence in it, and the sentence carries the
 * reader's own rate. So these are links a reader follows and nothing else: «a
 * click event on an outgoing share» is on the closed list in
 * docs/principles.md, and the visit counter is told of no click at all.
 */
export const CHAT_ADDRESS = Object.freeze({
  viber: "viber://forward?",
  telegram: "https://t.me/share/url?",
  whatsapp: "https://wa.me/?",
});
