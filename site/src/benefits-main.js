/**
 * Entry point for `/obezshteteniya/`: sick leave, maternity and unemployment.
 *
 * Its own entry for the reason `credit-main.js` gives: a real URL on a static
 * host, linkable from a search result. The prerendered page is emptied before
 * the mount for the same reason as there, because `mount()` appends.
 */
import "./lib/tokens.css";
import "./lib/disclosure.css";
import "./lib/card.css";
import "./lib/print.js";
import "./lib/keep-served.js";
import { mount } from "svelte";
import Benefits from "./Benefits.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { landOnFragment } from "./lib/fragment.js";

const target = document.getElementById("app");

startAnalytics();

// `"benefits"` is the route `Benefits.svelte` dates its payloads against.
loadAll("benefits").then((payloads) => {
  target.replaceChildren();
  mount(Benefits, { target, props: { payloads } });
  target.dataset.live = "";
  landOnFragment();
});
