/**
 * Entry point for `/obezshteteniya/`: sick leave, maternity and unemployment.
 *
 * Its own entry for the reason `credit-main.js` gives: a real URL on a static
 * host, linkable from a search result.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/print.js";
import Benefits from "./Benefits.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { swapIn } from "./lib/swap.js";

startAnalytics();

// `"benefits"` is the route `Benefits.svelte` dates its payloads against.
loadAll("benefits").then((payloads) => swapIn(Benefits, { payloads }));
