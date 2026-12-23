/**
 * Entry point for `/posetiteli/`, how many people use the site.
 *
 * Mounted once the counter has answered or been given up on, so the page is
 * drawn a single time and nothing on it moves: until then the prerendered copy
 * stands, with the room the numbers take kept empty.
 */
import "./lib/tokens.css";
import "./lib/fig-table.css";
import "./lib/disclosure.css";
import "./lib/chart.css";
import "./lib/desk.css";
import "./lib/print.js";
import Visits from "./Visits.svelte";
import { readNumbers, startAnalytics } from "./lib/analytics.js";
import { swapIn } from "./lib/swap.js";

startAnalytics();

readNumbers().then((answer) => swapIn(Visits, { answer }));
