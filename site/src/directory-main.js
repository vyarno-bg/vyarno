/**
 * Entry point for `/vsichko/`, the page that lists every tool.
 *
 * Its own entry so the list has an address the tab bar's «Всичко» can be, and
 * so a person who came for the list does not download the calculator. The
 * prerendered page is emptied before the mount, as on every entry, because
 * `mount()` appends.
 */
import "./lib/tokens.css";
import "./lib/print.js";
import "./lib/keep-served.js";
import { mount } from "svelte";
import Directory from "./Directory.svelte";
import { loadAll } from "./lib/data.js";
import { startAnalytics } from "./lib/analytics.js";
import { landOnFragment } from "./lib/fragment.js";

const target = document.getElementById("app");

startAnalytics();

loadAll("directory").then((payloads) => {
  target.replaceChildren();
  mount(Directory, { target, props: { payloads } });
  target.dataset.live = "";
  landOnFragment();
});
