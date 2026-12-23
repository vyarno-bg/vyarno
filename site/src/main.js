/**
 * SPA bootstrap — draw the App component in #app.
 */
import "./lib/tokens.css";
import "./lib/card.css";
import "./lib/result-row.css";
import "./lib/print.js";
import App from "./App.svelte";
import { fetchPayloads } from "./lib/calculator.svelte.js";
import { startAnalytics } from "./lib/analytics.js";
import { swapIn } from "./lib/swap.js";

startAnalytics();

// The served page stays until the payloads are in hand, so nothing moves twice
// (CLS 0.89 on a phone otherwise).
fetchPayloads().then((payloads) => swapIn(App, { payloads }));
