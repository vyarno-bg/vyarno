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
// (CLS 0.89 on a phone otherwise). Not through `showPage`: the build serves no
// calculator (`CalcWait.svelte`), so a reader whose prices did not come is owed
// the card that says so and its retry.
fetchPayloads().then((payloads) => swapIn(App, { payloads }));
