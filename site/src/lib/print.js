/**
 * What the site becomes on paper: `print.css`, and the one choice a stylesheet
 * cannot make. Every entry imports this where it would import the stylesheet,
 * last (site/AGENTS.md says why last).
 *
 * The choice is which link prints its address. On paper each external link
 * prints the URL behind it, and a page links one source from several places:
 * the calculator sends a division's Eurostat query from its basket row, its
 * ranked row and the method table, three copies of 104 characters. The first
 * the sheet carries prints in full and the rest keep their words, the way a
 * citation is given once. "First" is read off the print layout, which alone
 * says which links are on the sheet and in what order. Without this script the
 * sheet prints every copy, which loses nothing.
 */
import "./print.css";

const paper = matchMedia("print");

paper.addEventListener("change", () => {
  if (!paper.matches) return;
  const shown = [];
  for (const link of document.querySelectorAll('a[href^="http"]')) {
    link.removeAttribute("data-cited");
    const box = link.checkVisibility() && link.getClientRects()[0];
    if (box) shown.push({ link, top: box.top, left: box.left });
  }
  // Dropping an address only moves what is under it, so the order holds.
  shown.sort((a, b) => a.top - b.top || a.left - b.left);
  const seen = new Set();
  for (const { link } of shown) {
    const href = link.getAttribute("href");
    link.toggleAttribute("data-cited", seen.has(href));
    seen.add(href);
  }
});
