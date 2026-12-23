/**
 * Entry point for `/naem-ili-pokupka/` — renting and buying side by side.
 *
 * Its own entry for the reason `credit-main.js` gives: a real URL on a static
 * host, linkable from a search result.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/fig-table.css";
import "./lib/chart.css";
import "./lib/desk.css";
import "./lib/fold.css";
import "./lib/print.js";
import RentOrBuy from "./RentOrBuy.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { swapIn } from "./lib/swap.js";

startAnalytics();

// `"rentbuy"` is the route `RentOrBuy.svelte` dates its payloads against.
loadAll("rentbuy").then((payloads) => swapIn(RentOrBuy, { payloads }));
