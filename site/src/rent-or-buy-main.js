/**
 * Entry point for `/naem-ili-pokupka/` — renting and buying side by side.
 *
 * Its own entry for the reason `credit-main.js` gives: a real URL on a static
 * host, linkable from a search result. The prerendered page is emptied before
 * the mount for the same reason as there, because `mount()` appends.
 */
import "./lib/tokens.css";
import "./lib/disclosure.css";
import "./lib/card.css";
import "./lib/fig-table.css";
import "./lib/chart.css";
import "./lib/desk.css";
import "./lib/print.js";
import "./lib/keep-served.js";
import { mount } from "svelte";
import RentOrBuy from "./RentOrBuy.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { landOnFragment } from "./lib/fragment.js";

const target = document.getElementById("app");

startAnalytics();

// `"rentbuy"` is the route `RentOrBuy.svelte` dates its payloads against.
loadAll("rentbuy").then((payloads) => {
  target.replaceChildren();
  mount(RentOrBuy, { target, props: { payloads } });
  target.dataset.live = "";
  landOnFragment();
});
