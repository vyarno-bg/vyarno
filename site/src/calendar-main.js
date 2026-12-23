/**
 * Entry point for `/kalendar/`, when each figure was refreshed and is next due.
 *
 * Fetches nothing: the rows are in the bundle (`virtual:release-rows`), so the
 * page is ready as soon as this runs.
 */
import "./lib/tokens.css";
import "./lib/disclosure.css";
import "./lib/desk.css";
import "./lib/print.js";
import Calendar from "./Calendar.svelte";
import { startAnalytics } from "./lib/analytics.js";
import { swapIn } from "./lib/swap.js";

startAnalytics();

swapIn(Calendar);
