/**
 * Entry point for `/za-decata/`: what a parent gets back for their children.
 *
 * Its own Vite entry for the reason `/salary/` has one. `card.css` is here for
 * its field and its two-way switch.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/fig-table.css";
import "./lib/desk.css";
import "./lib/disclosure.css";
import "./lib/print.js";
import Taxback from "./Taxback.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { swapIn } from "./lib/swap.js";

startAnalytics();

// The prerendered page stays until the payloads are in hand: `main.js` says why.
loadAll("taxback").then((payloads) => swapIn(Taxback, { payloads }));
