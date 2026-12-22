/**
 * Entry point for `/kvadrati/`: what a sum buys in every city.
 *
 * Its own entry for the reason `credit-main.js` gives. `card.css` for the one
 * box, `desk.css` for the words beside the map.
 *
 * The served page already has the box, so a reader on a slow line can be typing
 * in it before this runs. What they typed goes into the page that replaces it,
 * and so does the focus.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/desk.css";
import "./lib/disclosure.css";
import "./lib/print.js";
import "./lib/keep-served.js";
import { mount } from "svelte";
import Squares from "./Squares.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { landOnFragment } from "./lib/fragment.js";

const target = document.getElementById("app");
const box = () => /** @type {HTMLInputElement|null} */ (document.getElementById("sqrSum"));

startAnalytics();

loadAll("squares").then((payloads) => {
  const typed = box()?.value ?? "";
  const typing = document.activeElement === box();
  target.replaceChildren();
  mount(Squares, { target, props: { payloads, typed } });
  target.dataset.live = "";
  if (typing) box()?.focus();
  landOnFragment();
});
