/**
 * Entry point for `/kvadrati/`: what a sum buys in every city.
 *
 * Its own entry for the reason `credit-main.js` gives. `card.css` for the one
 * box, `desk.css` for the words beside the map.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/desk.css";
import "./lib/print.js";
import Squares from "./Squares.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { swapIn } from "./lib/swap.js";

startAnalytics();

loadAll("squares").then((payloads) => swapIn(Squares, { payloads }));
