/**
 * Where an address takes the reader inside a page.
 *
 * A fragment names an answer rather than a place: what it points at may be a
 * section, a note folded in a disclosure, or one half of the page's own switch
 * («Майчинство»), and a menu entry that lands on the page and not on the answer
 * is a menu that lies. So the fold is opened, the switch is pressed, and the
 * reader is kept on it while the page settles.
 *
 * The keeping is the hard half. The browser jumps against the prerendered page;
 * the live one then replaces it, and an answer card two screens taller than the
 * room held for it left `/credit/#glance` 1,700px short on a phone.
 *
 * **A reader who has scrolled by themselves is never moved.** `head-first.js`
 * says so for the time before this module runs, and a hand on the page ends the
 * keeping after it.
 */
import { writable } from "svelte/store";

const browser = typeof window !== "undefined";
const byId = (id) => (id ? document.getElementById(id) : null);

/** The address's fragment, "#" included, for whatever marks where the reader is. */
export const fragment = writable(browser ? location.hash : "");

/**
 * The fragment the reader came by. A press on the page's own switch renames the
 * answer they are on and not the section they are in, so this one stays.
 */
export const arrival = writable(browser ? location.hash : "");

function arrive(hash) {
  fragment.set(hash);
  arrival.set(hash);
}

/** What a reader does to a page that a page never does to itself. */
const HANDS = ["wheel", "touchmove", "pointerdown", "keydown"];

const SWITCH = "button[aria-pressed], input:is([type=checkbox], [type=radio])";

/** Whether a fragment names one half of a switch, which is a state and no place. */
export const isSwitch = (el) => Boolean(el?.matches(SWITCH));

/**
 * To be called once the live page is in. An address with no fragment, or one
 * that names nothing here, changes nothing.
 */
export function landOnFragment() {
  if (location.hash) show(sectionId(location.hash.slice(1)), !movedAlready());
  if (listening) return;
  listening = true;
  addEventListener("hashchange", ({ oldURL }) => {
    const id = sectionId(location.hash.slice(1));
    if (id) show(id, false);
    else release(oldURL);
  });
}

let listening = false;

/**
 * Whether the reader's place is their own already: they put a hand on the page
 * before it was live, or the browser gave them back the place a reload or
 * «Назад» left. That one can be lost at the swap, and then the top is nobody's
 * place.
 */
function movedAlready() {
  if ("hands" in document.documentElement.dataset) return true;
  const [entry] = performance.getEntriesByType("navigation");
  return entry?.type !== "navigate" && scrollY > 0;
}

/**
 * Open and press what `id` names. With `keep`, or where that changed the page
 * under the browser's own jump, put the reader on it and keep them there.
 */
function show(id, keep) {
  const target = byId(id);
  const opened = target && unfold(target);
  const pressed = isSwitch(target) && press(target);
  if (keep || opened || pressed) hold(id);
}

/** Whether a switch had to be pressed. */
function press(el) {
  if (el.matches("[aria-pressed=true], :checked")) return false;
  el.click();
  return true;
}

/** The address no longer names the switch it named: the page opens on its first half. */
function release(from) {
  const was = byId(sectionId(new URL(from).hash.slice(1)));
  if (was?.matches("input:checked")) was.click();
  else if (isSwitch(was)) press(halvesOf(was)[0]);
}

const halvesOf = (button) => [...button.parentElement.querySelectorAll("button[aria-pressed]")];

let letGo = () => {};

/**
 * Keep the reader on `id` until they move: seated again whenever the page
 * changes height, since what grows over a section pushes it away.
 */
function hold(id) {
  letGo();
  const seen = {};
  const seat = () => {
    const el = byId(id);
    if (!el) return;
    // A switch is a state of the page's first screen, so the reader gets that
    // screen, moved only as far as it takes to see which half is pressed. A tick
    // is asked for under the answer it changes, and the answer is what says it.
    if (isSwitch(el)) scrollTo(0, 0);
    if (el.type !== "checkbox") {
      el.scrollIntoView({ block: isSwitch(el) ? "nearest" : "start" });
    }
    Object.assign(seen, layout(el), { y: scrollY });
  };
  // A scrollbar and a find-in-page raise none of the hands, and a page that
  // scrolled without having changed was scrolled by its reader.
  const scrolled = () => {
    const el = byId(id);
    const now = el && layout(el);
    if (now && now.at === seen.at && now.tall === seen.tall && Math.abs(scrollY - seen.y) > 1) {
      letGo();
    }
  };
  const sizes = new ResizeObserver(seat);
  const held = new AbortController();
  letGo = () => {
    sizes.disconnect();
    held.abort();
  };
  for (const hand of HANDS) {
    addEventListener(hand, letGo, { capture: true, passive: true, signal: held.signal });
  }
  addEventListener("scroll", scrolled, { passive: true, signal: held.signal });
  seat();
  sizes.observe(document.body);
}

/** Where `el` stands on the page, wherever the window is. */
const layout = (el) => ({
  at: Math.round(el.getBoundingClientRect().top + scrollY),
  tall: document.documentElement.scrollHeight,
});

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
function sectionId(name) {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

/**
 * A press on the page's own switch, or a link back to the page the reader is
 * on.
 *
 * The switch and the menu name the same answers, so the address follows the
 * switch and the menu's mark follows the address. And a link to this very page
 * is «Моите разходи» over the calculator, tapped to get back to the top of it:
 * the browser would load the page again and throw away what was typed.
 */
function clicked(event) {
  if (event.defaultPrevented) return;
  const half = event.target.closest?.("main button[aria-pressed]");
  if (half) return named(half);
  const link = event.target.closest?.("a[href]");
  const plain = !event.button && !event.metaKey && !event.ctrlKey;
  if (!link || !plain || event.shiftKey || event.altKey || link.target) return;
  if (link.href.includes("#") || link.href !== location.href.split("#")[0]) return;
  if (!("live" in (byId("app")?.dataset ?? {}))) return;
  event.preventDefault();
  const from = location.href;
  if (location.hash) history.pushState(null, "", link.href);
  arrive("");
  release(from);
  letGo();
  scrollTo(0, 0);
}

function named(half) {
  const names = halvesOf(half).map((each) => each.id && `#${each.id}`);
  const to = half.id ? `#${half.id}` : names.includes(location.hash) ? "" : null;
  if (to === null || to === location.hash) return;
  history.replaceState(history.state, "", to || location.pathname + location.search);
  fragment.set(to);
}

if (browser) {
  addEventListener("hashchange", () => arrive(location.hash));
  // On the window, after everything on the page has had the click.
  addEventListener("click", clicked);
}
