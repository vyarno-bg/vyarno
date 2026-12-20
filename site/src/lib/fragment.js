/**
 * An entry that waits for its payloads swaps the prerendered markup after the
 * browser resolved the URL's fragment against it, and that can leave the reader
 * at the top with `#pay` still in the address bar. A reader who is still at the
 * top is put back on the section; one who scrolled in the meantime is not moved.
 */
export function landOnFragment() {
  const id = sectionId(location.hash.slice(1));
  if (!id || scrollY > 0) return;
  document.getElementById(id)?.scrollIntoView();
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
