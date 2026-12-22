/**
 * SPA bootstrap — mount the App component into #app.
 */
import "./lib/tokens.css";
import "./lib/disclosure.css";
import "./lib/card.css";
import "./lib/result-row.css";
import "./lib/print.js";
import "./lib/keep-served.js";
import { flushSync, mount } from "svelte";
import App from "./App.svelte";
import { fetchPayloads } from "./lib/calculator.svelte.js";
import { landOnFragment } from "./lib/fragment.js";
import { startAnalytics } from "./lib/analytics.js";

const target = document.getElementById("app");

startAnalytics();

// `prerender.mjs` writes the page into #app, and the swap waits for the
// payloads so nothing moves twice (CLS 0.89 on a phone otherwise). #app is
// emptied because `mount()` appends, and marked live because the frozen copy
// looks the same. The cards mount taller than the room `CalcWait.svelte` held,
// so a reader already past it keeps their distance from the END of the page.
fetchPayloads().then((payloads) => {
  const page = document.documentElement;
  const held = target.querySelector(".wait");
  const past = held && held.getBoundingClientRect().bottom < 0;
  const fromEnd = page.scrollHeight - scrollY;
  target.replaceChildren();
  mount(App, { target, props: { payloads } });
  target.dataset.live = "";
  if (past) scrollTo(0, page.scrollHeight - fromEnd);
  // What a section lands under measures itself in an effect.
  flushSync();
  landOnFragment();
});
