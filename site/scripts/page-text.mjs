/**
 * Every page as the sentences a reader gets, for any payloads and any day, and
 * the words the build writes beside the pages: heads, the feed, `llms.txt`.
 *
 * The site's own server render, without a browser. All pages are compiled once,
 * through one entry that re-exports them, because a build each is a minute and
 * a page rendered from what is already built is milliseconds.
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "vite";
import { render } from "svelte/server";
import { CITY_LOADS, CITY_SOURCE, PRERENDERED, dropOtherLanguages } from "./prerender.mjs";
import { cityHead, cityPage } from "../src/lib/view/city.js";
import { newestOf } from "../src/lib/view/calendar.js";
import { atomFeed } from "../src/lib/view/feed.js";
import { marketAverageDeal, newestHousing } from "../src/lib/view/market.js";
import { releaseRows } from "../src/lib/view/releases.js";
import { figuresBlock } from "./gen-llms.mjs";
import { WINDOWS } from "./release-rows.mjs";

const SITE = resolve(import.meta.dirname, "..");
const windows = JSON.parse(readFileSync(WINDOWS, "utf8"));
const ENTRY = "virtual:pages";
const CALCULATOR = "virtual:typed-calculator";

/** What `vite.config.js` fills from the committed files, open to a test's own. */
const OPEN = {
  "virtual:release-rows": "export let rows = []; export const setRows = (x) => (rows = x);",
  "virtual:newest": "export let newest = []; export const setNewest = (x) => (newest = x);",
  "virtual:loan-example": "export let home = null; export const setHome = (x) => (home = x);",
  // The calculator puts a reader's figures back in an effect, which no server
  // render runs, so the test is handed each one as it is made.
  [CALCULATOR]: `
    import { Calculator as Ours } from "/src/lib/calculator.svelte.js";
    export * from "/src/lib/calculator.svelte.js";
    let type = null;
    export const setTyping = (fn) => (type = fn);
    export class Calculator extends Ours {
      constructor(payloads) { super(payloads); type?.(this); }
    }`,
};

async function compile() {
  const outDir = mkdtempSync(join(SITE, "node_modules", ".pages-"));
  OPEN[ENTRY] = [
    ...PAGES.map(({ name, source }) => `export { default as ${name} } from "/${source}";`),
    'export { setRows } from "virtual:release-rows";',
    'export { setNewest } from "virtual:newest";',
    'export { setHome } from "virtual:loan-example";',
    `export { setTyping } from "${CALCULATOR}";`,
    'export * as stores from "/src/lib/stores.js";',
  ].join("\n");
  const plugin = {
    name: "open-pages",
    enforce: "pre",
    resolveId(id, importer) {
      const calculator = /calculator\.svelte\.js$/.test(id) && /App\.svelte$/.test(importer);
      const open = calculator ? CALCULATOR : id;
      return open in OPEN ? `\0open:${open}` : null;
    },
    load: (id) => (id.startsWith("\0open:") ? OPEN[id.slice(6)] : null),
  };
  try {
    await build({
      root: SITE,
      configFile: join(SITE, "vite.config.js"),
      logLevel: "error",
      publicDir: false,
      plugins: [plugin],
      build: {
        ssr: true,
        outDir,
        emptyOutDir: true,
        minify: false,
        // A string: an object is merged with the browser entries of the config.
        rollupOptions: { input: ENTRY, output: { entryFileNames: "pages.js" } },
      },
      ssr: { external: ["svelte"] },
    });
    return await import(pathToFileURL(join(outDir, "pages.js")).href);
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
}

const BLOCK =
  "address|article|aside|blockquote|br|button|caption|dd|details|div|dl|dt|fieldset|figcaption|" +
  "figure|footer|form|h[1-6]|header|hr|label|legend|li|main|nav|ol|option|p|section|select|" +
  "summary|svg|table|tbody|td|text|tfoot|th|thead|title|tr|ul";
const SPOKEN = /\s(?:aria-label|aria-valuetext|title|placeholder|alt|content)="([^"]+)"/g;
const ENTITY = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
const plain = (s) =>
  s
    .replace(/&(?:amp|lt|gt|quot|#39);/g, (e) => ENTITY[e])
    .replace(/[\u00a0\u202f\s]+/g, " ")
    .trim();

/** `s` without `what`, or whatever taking it out has put together. */
export function cut(s, what) {
  for (let was; was !== s;) [was, s] = [s, s.replace(what, "")];
  return s;
}

/** What stands before the heading of a table that came out with no rows under it. */
export const NO_ROWS = "[a table with no rows]";

/** Its visible text, a line to a block, then the text only a screen reader gets. */
export function blocksOf(html) {
  const body = cut(html, /<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/g)
    .replace(
      /<table\b(?:(?!<td\b|<\/table>)[\s\S])*<\/table>/g,
      (table) => `<p>${NO_ROWS} ${table.replace(/<[^>]*>/g, " ")}</p>`
    )
    .replace(/\s+/g, " ");
  const seen = cut(body.replace(new RegExp(`</?(?:${BLOCK})\\b[^>]*>`, "g"), "\n"), /<[^>]*>/g);
  const said = [...body.matchAll(SPOKEN)].map((m) => m[1]);
  return [...seen.split("\n"), ...said].map(plain).filter(Boolean);
}

/** «г.», «чл.», «млн.» and an initial end no sentence. */
const SHORT =
  /(?:^|[\s(„])(?:г|чл|ал|т|бр|обн|изм|доп|вр|хил|млн|млрд|кв|бул|ул|art|para|no|p|am|трим)\.$/iu;
export function sentencesOf(blocks) {
  return blocks.flatMap((block) => {
    const out = [];
    for (const part of block.split(/(?<=[.?!])\s+(?=[\p{Lu}„«"\d])/u)) {
      if (out.length && SHORT.test(out.at(-1))) out[out.length - 1] += ` ${part}`;
      else out.push(part);
    }
    return out;
  });
}

let compiled;
export const PAGES = [...PRERENDERED, { name: "city", source: CITY_SOURCE, loads: CITY_LOADS }];

/** This tab's storage, for as long as one page is drawn. */
function storage() {
  const kept = new Map();
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => kept.set(key, value),
    removeItem: (key) => kept.delete(key),
  };
}

/**
 * One page's sentences.
 * @param {{name: string, payloads: object, lang: "bg"|"en", day?: string, props?: object,
 *   typed?: object}} ask  `day` is the reader's own; without one it is the page
 *   as it is served. `typed` is what the page would hand to a language switch,
 *   so the page puts it back through its own checks, with a city chosen.
 */
export async function pageText({ name, payloads, lang, day = null, props = {}, typed = null }) {
  compiled ??= compile();
  const { stores, ...pages } = await compiled;
  const rows = payloads.hicpHeadline ? releaseRows(payloads, windows) : [];
  pages.setRows(rows);
  pages.setNewest(newestOf(rows));
  const { avg, period } = marketAverageDeal(
    newestHousing(payloads.houseMarket ?? null, payloads.nsiHousing ?? null)
  );
  pages.setHome({ price: avg?.value ?? null, period });
  const { now } = Date;
  const had = ["location", "sessionStorage"].map((key) => [key, globalThis[key]]);
  globalThis.location ??= { hash: "", pathname: "/", search: "", href: "https://vyarno.bg/" };
  globalThis.sessionStorage = storage();
  if (day) Date.now = () => Date.parse(`${day}T09:00:00Z`);
  if (typed) {
    stores.region.set("varna");
    if (name === "app") {
      pages.setTyping((calc) => calc.restore({ ...calc.snapshot(), ...typed }));
    } else {
      stores.offerToLanguageSwitch(() => typed, name);
      stores.carryAcrossLanguage();
    }
  }
  try {
    const { body } = render(pages[name], {
      props: { prerender: !day, payloads, servedLang: lang, ...props },
    });
    return sentencesOf(blocksOf(dropOtherLanguages(body, lang)));
  } finally {
    Date.now = now;
    for (const [key, was] of had) globalThis[key] = was;
    stores.region.set("");
    pages.setTyping(null);
  }
}

/** A city's page as a search result has it, off `city-pages.mjs`' own source. */
export const cityHeadText = (payloads, code, lang) =>
  sentencesOf(Object.values(cityHead(cityPage(payloads, code, ""), lang)));

/** The feed as a feed reader shows it: titles and summaries. */
export const feedText = (payloads, lang) =>
  sentencesOf(
    blocksOf(atomFeed(releaseRows(payloads, windows), lang).replaceAll("summary>", "p>"))
  );

/** The figures `llms.txt` is filled with, a line each. */
export const figuresText = (payloads) => figuresBlock(payloads).split("\n").filter(Boolean);
