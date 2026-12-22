/**
 * Entry point for `/inflacia/`: a sum from an earlier year in today's money.
 *
 * Its own Vite entry for the reason `credit-main.js` gives, and it empties
 * `#app` before mounting for the same reason: the prerendered page is already
 * in it, and `mount()` appends.
 */
import "./lib/tokens.css";
import "./lib/disclosure.css";
import "./lib/card.css";
import "./lib/fig-table.css";
import "./lib/chart.css";
import "./lib/print.js";
import "./lib/keep-served.js";
import { mount } from "svelte";
import OldMoney from "./OldMoney.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { landOnFragment } from "./lib/fragment.js";

const target = document.getElementById("app");

startAnalytics();

// The prerendered page stays until the payloads are in hand: `main.js` says why.
loadAll("oldmoney").then((payloads) => {
  target.replaceChildren();
  mount(OldMoney, { target, props: { payloads } });
  target.dataset.live = "";
  landOnFragment();
});
