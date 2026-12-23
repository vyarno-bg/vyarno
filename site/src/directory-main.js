/**
 * Entry point for `/vsichko/`, the page that lists every tool.
 *
 * Its own entry so the list has an address the tab bar's «Всичко» can be, and
 * so a person who came for the list does not download the calculator.
 */
import "./lib/tokens.css";
import "./lib/print.js";
import Directory from "./Directory.svelte";
import { startAnalytics } from "./lib/analytics.js";
import { showPage } from "./lib/swap.js";

startAnalytics();

showPage("directory", Directory);
