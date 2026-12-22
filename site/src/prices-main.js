/**
 * Entry point for `/ceni/`, the price list. Its own Vite entry for the reason
 * `credit-main.js` gives, and it empties `#app` before mounting for the same
 * reason: the prerendered list is already in it.
 *
 * The fragment is handed in rather than left to `landOnFragment` alone: a link
 * to a group (`#cp07`) opens the list in Eurostat's order, so the row the
 * browser scrolled to in the served HTML is somewhere else once the bundle
 * mounts, and the reader is put back on it unless they had scrolled away. The
 * division the list is narrowed to is `?g=`, which the served page cannot
 * read: every division's address serves the same static file.
 */
import "./lib/tokens.css";
import "./lib/fig-table.css";
import "./lib/desk.css";
import "./lib/disclosure.css";
import "./lib/print.js";
import "./lib/keep-served.js";
import { mount } from "svelte";
import Prices from "./Prices.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";

const target = document.getElementById("app");

startAnalytics();

loadAll("prices").then((payloads) => {
  const fragment = location.hash.slice(1);
  const served = fragment ? document.getElementById(fragment.toLowerCase()) : null;
  // The browser's own jump rests the row under the bars, whatever their height.
  const rest = served ? parseFloat(getComputedStyle(served).scrollMarginTop) : 0;
  const unmoved =
    scrollY === 0 || (served && Math.abs(served.getBoundingClientRect().top - rest) < 120);
  target.replaceChildren();
  const group = new URLSearchParams(location.search).get("g") ?? "";
  mount(Prices, { target, props: { payloads, fragment, group } });
  target.dataset.live = "";
  if (fragment && unmoved) document.getElementById(fragment.toLowerCase())?.scrollIntoView();
});
