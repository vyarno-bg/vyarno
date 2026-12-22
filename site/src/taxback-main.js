/**
 * Entry point for `/za-decata/`: what a parent gets back for their children.
 *
 * Its own Vite entry for the reason `/salary/` has one, and the same
 * `replaceChildren()` before `mount()`: the served sums are already inside
 * `#app`, and `mount()` appends. `card.css` is here for its field and its
 * two-way switch.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/fig-table.css";
import "./lib/desk.css";
import "./lib/print.js";
import "./lib/keep-served.js";
import { mount } from "svelte";
import Taxback from "./Taxback.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { landOnFragment } from "./lib/fragment.js";

const target = document.getElementById("app");

startAnalytics();

// The prerendered page stays until the payloads are in hand: `main.js` says why.
loadAll("taxback").then((payloads) => {
  target.replaceChildren();
  mount(Taxback, { target, props: { payloads } });
  target.dataset.live = "";
  landOnFragment();
});
