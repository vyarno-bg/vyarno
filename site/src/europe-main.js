/**
 * Entry point for `/evropa/`: Bulgaria among the 27 on six of Eurostat's
 * figures. Its own Vite entry for the reason `credit-main.js` gives.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/fig-table.css";
import "./lib/disclosure.css";
import "./lib/chart.css";
import "./lib/desk.css";
import "./lib/print.js";
import Europe from "./Europe.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { swapIn } from "./lib/swap.js";

startAnalytics();

// The prerendered page stays until the payloads are in hand: `main.js` says why.
loadAll("europe").then((payloads) => swapIn(Europe, { payloads }));
