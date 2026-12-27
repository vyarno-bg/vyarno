<!--
  A sentence that asks for a figure, made the way to the box that takes it. On
  a phone the calculator's rows are a few screens from their fields, so
  «въведи колко ти вдигнаха» with no route leaves the reader to find the field;
  on `/salary/` the box is near, and the route still raises the keyboard.
  A link and not a button: it goes somewhere on the page, and it wraps with the
  sentence it is.
-->
<script module>
  import { writable } from "svelte/store";
  import { unfold } from "../lib/fragment.js";

  /** The card a reader left for a box in another, for `WayBack.svelte`: `null`
      or `{ box, card }`, the box's id and the card's element. */
  export const cameFrom = writable(null);

  /**
   * Take the reader to the control a sentence named, ready to answer it.
   *
   * Focus first with the scroll suppressed, then scroll deliberately: the
   * other order scrolls twice, the browser's own way undoing this one. Focus
   * is the point on a phone, since it raises the keyboard. `center` clears
   * the masthead and the basket's strip: each is a fifth of the window at most
   * or it stops sticking, so stacked on a wide screen they end above the
   * middle. A heading that sets its own `scroll-margin-top` asks for `start`,
   * to land with what it heads.
   * Instant, because a smooth flight across 3,000px is a long time to watch.
   *
   * @param {string} id
   * @param {ScrollLogicalPosition} [block]
   */
  export function jumpTo(id, block = "center") {
    const target = document.getElementById(id);
    if (!target) return;
    unfold(target);
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block });
  }

  /** The raise box of income `index`, as `RaiseFields.svelte` numbers them. */
  export const raiseFieldId = (index) => (index === 0 ? "inRaise" : `inRaise${index}`);
</script>

<script>
  /** @type {{ to: string, children: import("svelte").Snippet }} */
  const { to, children } = $props();

  function go(event) {
    event.preventDefault();
    jumpTo(to);
    comeBack(document.getElementById(to), event.currentTarget.closest(".m-card"));
  }

  /**
   * The answer is in the card that asked, screens from the box: Enter in the
   * box, or a choice in a list, puts the reader back on it. Until they leave
   * the box, once. A phone's number keys may have no Enter, and a second pay is
   * a second box, so the card with the box shows the way as well.
   */
  function comeBack(box, card) {
    if (!box || !card || card.contains(box)) return;
    cameFrom.set({ box: box.id, card });
    const given = box instanceof HTMLSelectElement ? "change" : "keydown";
    const back = (e) => {
      if (e.type === "keydown" && e.key !== "Enter") return;
      requestAnimationFrame(() => card.scrollIntoView());
    };
    box.addEventListener(given, back);
    box.addEventListener("blur", () => box.removeEventListener(given, back), { once: true });
  }
</script>

<a class="jump" href="#{to}" data-jump={to} onclick={go}>{@render children()}</a>

<style>
  .jump {
    color: var(--real-ink);
    text-decoration: underline;
    text-decoration-color: var(--real);
    text-underline-offset: 3px;
  }
  .jump:hover {
    color: var(--ink);
    text-decoration-color: var(--ink);
  }
</style>
