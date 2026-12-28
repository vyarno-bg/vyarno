/**
 * The live page drawn in place of the served one, with what the reader did to
 * the served one done again.
 *
 * Every page arrives whole and works for a second or two, on a slow phone,
 * before its script does. `mount()` appends, so the served copy has to go
 * first, and with it would go the note a reader had opened, the city they had
 * picked and the place the keyboard or a screen reader had reached.
 */
import { flushSync, mount } from "svelte";
import { arriving } from "./arriving.svelte.js";
import { landOnFragment } from "./fragment.js";
import { payloadsFor } from "./payloads.js";

/**
 * Draws a page over its served copy once its files are here, or all it cannot do
 * without: one that stalls is drawn when it comes (`data.js#loadSoon`). Without
 * a file it is about (`payloads.js`, `essential`) that copy stays, whole and
 * dated, where ours would have holes for figures, and the files are asked for
 * again when the line is back. What it holds for that case alone,
 * `[data-unloaded]`, is shown.
 *
 * @param {string} page  the route `loadSoon` takes
 * @param {import("svelte").Component<any>} Component
 * @param {() => {props?: Record<string, unknown>, land?: () => void}} [arrive]
 *   what else the page is drawn with, read while the served copy still stands
 */
export async function showPage(page, Component, arrive = () => ({})) {
  const needed = payloadsFor(page).filter(({ essential }) => essential?.includes(page));
  let payloads = await arriving(page);
  while (needed.some(({ key }) => !payloads[key])) {
    for (const note of document.querySelectorAll("[data-unloaded]")) note.hidden = false;
    await new Promise((back) => addEventListener("online", back, { once: true }));
    payloads = await arriving(page);
  }
  const { props, land } = arrive();
  swapIn(Component, { payloads, ...props }, land);
}

/**
 * Mounts `Component` where the served page was, in one task, so nothing is
 * painted in between. `land` puts the reader on the section their link names,
 * and runs last: what they had open decides where that is.
 *
 * @param {import("svelte").Component<any>} Component
 * @param {Record<string, unknown>} [props]
 * @param {() => void} [land]
 */
export function swapIn(Component, props = {}, land = landOnFragment) {
  const target = document.getElementById("app");
  const served = [...target.childNodes];
  const redo = remember(target);
  target.replaceChildren();
  try {
    mount(Component, { target, props });
    // `render-harness.mjs` waits for it: the served copy looks the same.
    target.dataset.live = "";
    // What a section lands under measures itself in an effect.
    flushSync();
  } catch (cause) {
    // A browser that lacks one method the page calls draws nothing at all, in
    // place of a page that was there, whole and dated.
    if (!target.textContent.trim()) target.replaceChildren(...served);
    throw cause;
  }
  redo();
  land();
}

/**
 * What a closed fold holds. Nobody has read or scrolled it, and one question
 * about where it stands makes the browser lay out all of it.
 */
const SHUT = "details:not([open]) > :not(summary)";

const PRESSED = '.seg [aria-pressed="true"]';

/**
 * What the reader has done to the served page, as one function that does it to
 * the live one: notes opened, a control moved, a table scrolled sideways, the
 * focus, which may be inside any of them, and last the line they were reading,
 * which a taller calculator above it would push off the screen.
 */
function remember(target) {
  const acts = [];
  const note = (el, act) => acts.push([finder(target, el), act]);

  for (const fold of target.querySelectorAll("details[open]")) {
    note(fold, (live) => {
      live.open = true;
      // The browser says so a task later, after the reader's place is measured,
      // and a fold filled when it opens is not its full height until then.
      live.dispatchEvent(new Event("toggle"));
    });
  }
  for (const control of target.querySelectorAll("input, select, textarea")) {
    if (!moved(control)) continue;
    const { value, checked } = control;
    // Under the half of the switch it was typed under: a pay kept from another
    // page may have opened this one on the other.
    for (const half of control.closest(".m-card")?.querySelectorAll(PRESSED) ?? []) {
      note(half, (live) => live.matches(PRESSED) || live.click());
    }
    note(control, (live) => {
      if (ticks(live)) live.checked = checked;
      else live.value = value;
      // Both, since one component listens for one and the next for the other.
      for (const type of ["input", "change"])
        live.dispatchEvent(new Event(type, { bubbles: true }));
    });
  }
  for (const box of target.querySelectorAll('[tabindex="0"]')) {
    if (box.closest(SHUT)) continue;
    const { scrollLeft } = box;
    if (scrollLeft) note(box, (live) => (live.scrollLeft = scrollLeft));
  }
  const focused = document.activeElement;
  if (target.contains(focused)) note(focused, (live) => live.focus({ preventScroll: true }));
  const reading = nearTheEye(target, focused);
  if (reading) {
    const { top } = reading.getBoundingClientRect();
    note(reading, (live) => {
      if (live.getClientRects().length) scrollBy(0, live.getBoundingClientRect().top - top);
    });
  }

  return () => {
    for (const [find, act] of acts) {
      const live = find();
      if (!live) continue;
      act(live);
      flushSync();
    }
  };
}

/**
 * What the reader is looking at: what they have the focus on, or a screen or
 * more down the page, the last landmark by a third of the window. Nearer the
 * start they stay where they are and see the calculator arrive above the rest.
 * The bars keep their place whatever the page does, so none of theirs.
 */
function nearTheEye(target, focused) {
  const box = (el) => {
    if (el.closest(`header, nav, ${SHUT}`) || !el.getClientRects().length) return null;
    return el.getBoundingClientRect();
  };
  const held = target.contains(focused) && box(focused);
  if (held && held.top >= 0 && held.top < innerHeight) return focused;
  if (scrollY < innerHeight) return null;
  let [nearest, best] = [null, -Infinity];
  for (const el of target.querySelectorAll("[id], h2, h3, summary")) {
    const top = box(el)?.top ?? Infinity;
    if (top > best && top <= innerHeight / 3) [nearest, best] = [el, top];
  }
  return nearest;
}

const ticks = (control) => control.type === "checkbox" || control.type === "radio";

/** Whether a control says anything but what it was served saying. */
function moved(control) {
  if (control.localName === "select") {
    const served = [...control.options].findIndex((option) => option.defaultSelected);
    return control.selectedIndex !== Math.max(0, served);
  }
  // A box with no value of its own answers "on" for it, touched or not.
  if (ticks(control)) return control.checked !== control.defaultChecked;
  return control.value !== control.defaultValue;
}

/**
 * Finds the live page's own copy of `el`: by its id, or by being the nth of its
 * kind that says the same words and leads to the same place. Never by position
 * alone, since the live page has parts the served one leaves out.
 */
function finder(target, el) {
  if (el.id) return () => document.getElementById(el.id);
  const says = (one) =>
    [
      one.getAttribute("href"),
      one.getAttribute("aria-label"),
      (one.querySelector(":scope > summary") ?? one).innerText,
    ].join("\n");
  const same = says(el);
  const all = () => [...target.querySelectorAll(el.localName)].filter((one) => says(one) === same);
  const nth = all().indexOf(el);
  return () => all()[nth];
}
