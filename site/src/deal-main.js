/**
 * Entry point for `/sdelka/` — what a property deal costs each side.
 *
 * Its own entry for the reason `credit-main.js` gives: a real URL on a static
 * host, linkable from a search result. `card.css` because the page is a
 * calculator: its fields and its toggles are the calculator's anatomy.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/fig-table.css";
import "./lib/print.js";
import Deal from "./Deal.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { swapIn } from "./lib/swap.js";

startAnalytics();

// `"deal"` is the route `Deal.svelte` dates its payloads against.
loadAll("deal").then((payloads) => swapIn(Deal, { payloads }));
