/**
 * Keeps the answer in sight of whoever is typing on a phone: one box goes to
 * the top of the window as it is entered, and where several stand before the
 * answer Enter brings it. `docs/design.md` §"An answer stays over the keyboard"
 * argues it. Only under a finger: a desk has no keyboard on its screen.
 *
 * A finger drawn over the page anywhere else is a reader who has typed what
 * they came to type, so the box lets go: while it has the focus the keyboard is
 * over the answer and the tab bar is out of its way (`SiteHeader.svelte`).
 *
 * @param {HTMLElement} node  holds the boxes, and the answer where it is named
 * @param {string} [answer]  the answer's selector, where several boxes ask
 */
export function typing(node, answer) {
  if (!matchMedia("(pointer: coarse)").matches) return {};
  const typedInto = (el) => el.matches("input[inputmode]");

  const enter = ({ target }) => {
    if (!typedInto(target)) return;
    target.enterKeyHint = "done";
    if (answer) return;
    // A frame later, so the tap that opened the box ends where it began.
    requestAnimationFrame(() => target.closest(".earner, .field").scrollIntoView());
  };
  const press = ({ key, target }) => {
    if (key !== "Enter" || !typedInto(target)) return;
    target.blur();
    if (answer) node.querySelector(answer).scrollIntoView();
  };
  const drag = ({ target }) => {
    const box = document.activeElement;
    if (node.contains(box) && typedInto(box) && target !== box) box.blur();
  };
  node.addEventListener("focusin", enter);
  node.addEventListener("keydown", press);
  document.addEventListener("touchmove", drag, { passive: true });
  return {
    destroy() {
      node.removeEventListener("focusin", enter);
      node.removeEventListener("keydown", press);
      document.removeEventListener("touchmove", drag);
    },
  };
}
