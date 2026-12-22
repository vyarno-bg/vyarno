/**
 * Entry point for `/evropa/`: Bulgaria among the 27 on six of Eurostat's
 * figures.
 *
 * Its own Vite entry for the reason `credit-main.js` gives, and it empties
 * `#app` before mounting for the same reason: the prerendered rankings are
 * already in it, and `mount()` appends.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/fig-table.css";
import "./lib/chart.css";
import "./lib/desk.css";
import "./lib/print.js";
import "./lib/keep-served.js";
import { mount } from "svelte";
import Europe from "./Europe.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { landOnFragment } from "./lib/fragment.js";

const target = document.getElementById("app");

startAnalytics();

// The prerendered page stays until the payloads are in hand: `main.js` says why.
loadAll("europe").then((payloads) => {
  target.replaceChildren();
  mount(Europe, { target, props: { payloads } });
  target.dataset.live = "";
  landOnFragment();
});
