/**
 * Entry point for `/kalendar/`, the newest figures and when the next are due.
 *
 * Fetches nothing: the rows are in the bundle (`virtual:release-rows`), so the
 * page is ready as soon as this runs.
 */
import "./lib/tokens.css";
import "./lib/desk.css";
import "./lib/chart.css";
import "./lib/panel.css";
import "./lib/print.js";
import Calendar from "./Calendar.svelte";
import { startAnalytics } from "./lib/analytics.js";
import { swapIn } from "./lib/swap.js";

startAnalytics();

swapIn(Calendar);
