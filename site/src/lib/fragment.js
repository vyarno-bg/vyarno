/**
 * An entry that waits for its payloads swaps the prerendered markup after the
 * browser resolved the URL's fragment against it, and that can leave the reader
 * at the top with `#pay` still in the address bar. A reader who is still at the
 * top is put back on the section; one who scrolled in the meantime is not moved.
 *
 * A fragment that names a disclosure, or something folded inside one, opens it:
 * a link to a method note that lands on a closed `<details>` shows the reader
 * one line and none of what they were sent for. The same holds for a fragment
 * followed later on the page, so the address bar and the open note agree.
 */
export function landOnFragment() {
  const target = reveal(location.hash.slice(1));
  if (target && scrollY === 0) target.scrollIntoView();
  // The browser's own jump was made against the prerender, before the bars
  // that stay stuck had measured themselves, so it can leave the target under
  // them. Re-seated once they have, and only then: a reader who scrolled away
  // has the target somewhere else.
  if (target) requestAnimationFrame(() => underBars(target) && target.scrollIntoView());
  if (!listening) {
    listening = true;
    addEventListener("hashchange", () => {
      // The browser has scrolled already, onto a closed disclosure's one line;
      // opened, the note is taller and the reader is put back on its start.
      const opened = reveal(location.hash.slice(1), true);
      opened?.scrollIntoView();
    });
  }
}

let listening = false;

/** Whether the top of `el` is in the window but covered by the stuck bars. */
function underBars(el) {
  const root = getComputedStyle(document.documentElement);
  const bars = ["--masthead-h", "--move-h"]
    .map((name) => parseFloat(root.getPropertyValue(name)) || 0)
    .reduce((a, b) => a + b);
  const top = el.getBoundingClientRect().top;
  return top > -1 && top < bars;
}

/**
 * The element a fragment names, with every closed `<details>` it is or sits in
 * opened. With `onlyIfOpened`, null unless one had to be.
 *
 * @param {string} fragment  `location.hash` without its `#`
 * @param {boolean} [onlyIfOpened]
 * @returns {HTMLElement|null}
 */
function reveal(fragment, onlyIfOpened = false) {
  const id = sectionId(fragment);
  const target = id ? document.getElementById(id) : null;
  if (!target) return null;
  const opened = unfold(target);
  return opened || !onlyIfOpened ? target : null;
}

/**
 * Open whatever an element is folded inside, so that sending a reader to it
 * lands them on something they can see. A `[data-fold]` is a component's own
 * fold, closed only on some widths: it hears `unfold` and opens itself.
 *
 * @param {Element} target
 * @returns {boolean} whether anything had to open
 */
export function unfold(target) {
  let opened = false;
  for (let fold = target.closest("details"); fold; fold = fold.parentElement?.closest("details")) {
    if (!fold.open) {
      fold.open = true;
      opened = true;
    }
  }
  const own = target.closest("[data-fold]");
  if (own && own.getClientRects().length === 0) {
    own.dispatchEvent(new Event("unfold"));
    opened = true;
  }
  return opened;
}

/**
 * A fragment as an id. A stray «%» makes `decodeURIComponent` throw, and the
 * link that carried it was not ours to fix.
 */
function sectionId(fragment) {
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
}
