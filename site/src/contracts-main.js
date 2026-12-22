/**
 * Entry point for `/honorar/`: one amount under three contracts.
 *
 * Its own Vite entry for the reason `/salary/` has one, and the same
 * `replaceChildren()` before `mount()`: the served example is already inside
 * `#app`, and `mount()` appends. `card.css` is here for its field.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/fig-table.css";
import "./lib/desk.css";
import "./lib/print.js";
import "./lib/keep-served.js";
import { mount } from "svelte";
import Contracts from "./Contracts.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { landOnFragment } from "./lib/fragment.js";

const target = document.getElementById("app");

startAnalytics();

// The prerendered page stays until the payloads are in hand: `main.js` says why.
loadAll("contracts").then((payloads) => {
  target.replaceChildren();
  mount(Contracts, { target, props: { payloads } });
  target.dataset.live = "";
  landOnFragment();
});
