/**
 * Entry point for `/sdelka/` — what a property deal costs each side.
 *
 * Its own entry for the reason `credit-main.js` gives: a real URL on a static
 * host, linkable from a search result. The prerendered page is emptied before
 * the mount for the same reason as there, because `mount()` appends.
 * `card.css` and `disclosure.css` because the page is a calculator: its fields,
 * toggles and the «Как е сметнато» drawer are the calculator's anatomy.
 */
import "./lib/tokens.css";
import "./lib/disclosure.css";
import "./lib/card.css";
import "./lib/fig-table.css";
import "./lib/print.js";
import "./lib/keep-served.js";
import { mount } from "svelte";
import Deal from "./Deal.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { landOnFragment } from "./lib/fragment.js";

const target = document.getElementById("app");

startAnalytics();

// `"deal"` is the route `Deal.svelte` dates its payloads against.
loadAll("deal").then((payloads) => {
  target.replaceChildren();
  mount(Deal, { target, props: { payloads } });
  target.dataset.live = "";
  landOnFragment();
});
