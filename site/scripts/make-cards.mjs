#!/usr/bin/env node
/**
 * Draws every picture a stranger meets the site through: the card each page
 * unfurls as in a chat, the two README mastheads and the Facebook cover.
 *
 *     node scripts/make-cards.mjs        from `site/`
 *
 * Each is an HTML page in the site's own `tokens.css`, fonts, mark and icons,
 * photographed by the Chromium the render suite uses, so a card looks like the
 * page it opens. The pictures are committed and the build never draws them. Run
 * it after a page's `<h1>`, a colour in `tokens.css` or an icon changes: it
 * writes each entry's `og:image:alt` as well, and the same tree and the same
 * Chromium write the same bytes.
 *
 * **NO FIGURE AND NO YEAR ON ANY OF THEM.** Every platform keeps a preview for
 * months, and a rate drawn here would still be served after it moved: our
 * credibility rather than the publisher's (docs/principles.md P4).
 *
 * **Judge a card at 300 px wide.** That is how it arrives in Viber, and why
 * there is nothing on it but whose it is, what the page answers, and a picture.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { crc32 } from "node:zlib";
import { format, resolveConfig } from "prettier";
import { parse } from "svelte/compiler";
import { COPY } from "../src/lib/content.js";
import { launchChromium } from "./find-chromium.mjs";
import { PRERENDERED } from "./prerender.mjs";

const SITE = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (...path) => readFileSync(join(SITE, ...path), "utf8");

export const LANGS = Object.freeze(["bg", "en"]);

/** What parses to the words of a heading in `lang`, and to nothing else. */
function said(node, lang) {
  const inside = (next) => said(next, lang);
  switch (node.type) {
    case "Text":
      return node.data;
    case "Literal":
      return String(node.value);
    case "Fragment":
      return node.nodes.map(inside).join("");
    case "RegularElement": {
      const of = node.attributes.find(({ name }) => name === "class")?.value[0]?.data ?? "";
      return LANGS.some((l) => l !== lang && of === `l-${l}`) ? "" : inside(node.fragment);
    }
    case "ExpressionTag":
    case "RenderTag":
      return inside(node.expression);
    case "CallExpression": {
      const pair = node.arguments.filter(({ type }) => type === "Literal");
      return inside(pair.length === 2 ? pair[LANGS.indexOf(lang)] : node.arguments[0]);
    }
    case "ObjectExpression":
      return inside(node.properties.find(({ key }) => key.name === lang).value);
    case "MemberExpression":
      if (node.object.name === "COPY") return COPY[node.property.name][lang];
      return node.object.object?.name === "COPY" ? inside(node.object) : "";
    default:
      return "";
  }
}

/** The first `<h1>` under `node`. */
function firstHeading(node) {
  if (!node || typeof node !== "object") return null;
  if (node.type === "RegularElement" && node.name === "h1") return node;
  for (const next of Object.values(node)) {
    const found = firstHeading(next);
    if (found) return found;
  }
  return null;
}

/**
 * What a page's card says: its own `<h1>`, read out of the component, so the
 * two cannot part. A year the page fills in is left out, and a heading that
 * goes on to explain itself after a colon gives the part before it.
 */
export function headline(source, lang) {
  const words = said(firstHeading(parse(source, { modern: true }).fragment), lang)
    .replace(/\s+/g, " ")
    .replace(/[\s,]+$/, "")
    .trim();
  if (!words) throw new Error(`make-cards: no <h1> to read in ${lang}`);
  return words.endsWith("?") ? words : words.split(": ")[0];
}

/** The component that draws `page`, from the build's own list of pages. */
const drawnBy = (page) =>
  PRERENDERED.find(({ pages }) =>
    pages.some((path) => `/${path.join("/")}` === `${page}index.html`)
  ).source;

/**
 * A card per page and language: its picture's file and its icon. The artwork is
 * pixels, so an English title over the Bulgarian card is Cyrillic sent to
 * somebody who cannot read it. `verify_static_assets.mjs` holds the list to the
 * pages, and each title to the picture and to the `og:image:alt` a chat reads
 * aloud.
 */
export const CARDS = Object.freeze(
  [
    ["/", "og-image", "calc"],
    ["/how/", "og-how", "bars"],
    ["/market/", "og-market", "house"],
    ["/credit/", "og-credit", "percent"],
    ["/salary/", "og-salary", "payslip"],
    ["/obezshteteniya/", "og-benefits", "umbrella"],
    ["/sdelka/", "og-deal", "key"],
    ["/naem-ili-pokupka/", "og-rent-or-buy", "fork"],
    ["/kvadrati/", "og-squares", "square"],
    ["/za-decata/", "og-taxback", "child"],
    ["/honorar/", "og-contracts", "contract"],
    ["/ceni/", "og-ceni", "tag"],
    ["/evropa/", "og-evropa", "eu"],
    ["/inflacia/", "og-inflacia", "past"],
  ].map(([page, file, icon]) => {
    const source = read(drawnBy(page));
    const title = Object.fromEntries(LANGS.map((lang) => [lang, headline(source, lang)]));
    return { page, file, icon, title };
  })
);

/** A card's file under `public/`. */
export const cardFile = ({ file }, lang) => `${file}${lang === "en" ? ".en" : ""}.png`;

/** The name the masthead draws in each language, and what it says under it. */
const NAME = { bg: "Вярно", en: "Vyarno" };
const STRAPLINE = { bg: "Икономиката, честно", en: "The economy, honestly" };

/**
 * The name and the address, side by side and never one word. «Вярно.bg» read as
 * an address is a Cyrillic domain nobody here registered.
 */
const lockup = (lang) =>
  `<div class="lockup">${read("public", "favicon.svg")}` +
  `<b>${NAME[lang]}</b><span>vyarno.bg</span></div>`;

/** `Icon.svelte`'s drawings, from the file that has them. */
const icons = async () => {
  const [, module] = /<script module>([\s\S]*?)<\/script>/.exec(read("src", "lib", "Icon.svelte"));
  return (await import(`data:text/javascript,${encodeURIComponent(module)}`)).ICONS;
};

/** One of them. The ring of dots is drawn heavier, or a chat shows no ring. */
const icon = (drawn, name) =>
  `<svg class="icon ${name}" viewBox="0 0 24 24">` +
  `${drawn[name].map((d) => `<path d="${d}"/>`).join("")}</svg>`;

/** A title's size, the largest it fits three lines at. The last is 18 px in a chat. */
const SIZES = [98, 88, 80, 72];

/** A line never ends on «и», «в», «с» or their like, in either language. */
const words = (title) => title.replace(/(?<=(^|\s)\p{L}{1,2}) /gu, "\u00a0");

const STYLE = `
  body { margin: 0; box-sizing: border-box; background: var(--paper); color: var(--ink); }
  .lockup { display: flex; align-items: center; gap: 0.28em; font: 700 58px/1 var(--sans); }
  .lockup svg { width: 1.2em; height: 1.2em; margin-left: -0.16em; }
  .lockup span { margin-left: 0.18em; font-size: 0.74em; font-weight: 400; color: var(--muted); }
  h1 { margin: 0; font: 700 1px/1.05 var(--serif); letter-spacing: -0.02em; text-wrap: balance; }
  .icon { fill: none; stroke: currentColor; stroke-width: 1.35; stroke-linecap: round;
    stroke-linejoin: round; }

  .card { display: grid; grid-template-columns: 1fr 290px; height: 100vh; }
  .card > div { min-width: 0; display: flex; flex-direction: column; justify-content: space-between;
    padding: 58px 30px 60px 62px; }
  .card > .icon { align-self: stretch; box-sizing: border-box; width: 290px; height: 100%;
    padding: 0 37px; background: var(--real); color: var(--paper); }

  .icon.eu { stroke-width: 2.5; }

  .banner { display: grid; place-content: center; gap: 22px; height: 100vh; }
  .banner .lockup { font-size: 104px; }
  .banner p { margin: 0; font: 400 46px/1 var(--serif); color: var(--ink-2); }

  .cover { display: grid; place-content: center; justify-items: center; gap: 40px; height: 100vh; }
  .cover .lockup { font-size: 76px; }
  .cover div:last-child { display: flex; gap: 56px; color: var(--real); }
  .cover .icon { width: 92px; }
`;

/**
 * The Facebook cover. A phone cuts 180 px off each side of it and a desktop
 * lays the page's own picture over the bottom left corner, so everything on it
 * stands in the middle.
 */
const cover = (drawn) => ({
  out: join("..", "docs", "img", "facebook-cover.png"),
  size: [1640, 624],
  title: STRAPLINE.bg,
  lang: "bg",
  body:
    `<main class="cover">${lockup("bg")}<h1>${STRAPLINE.bg}</h1><div>` +
    `${["tag", "payslip", "umbrella", "house", "key", "percent"].map((name) => icon(drawn, name)).join("")}` +
    "</div></main>",
});

/** Every picture: where it goes, its size, its title, and what is drawn. */
async function pictures() {
  const drawn = await icons();
  const cards = CARDS.flatMap((card) =>
    LANGS.map((lang) => ({
      out: join("public", cardFile(card, lang)),
      size: [1200, 630],
      title: card.title[lang],
      lang,
      body: `<main class="card"><div>${lockup(lang)}<h1>${words(card.title[lang])}</h1></div>${icon(drawn, card.icon)}</main>`,
    }))
  );
  const banners = LANGS.map((lang) => ({
    out: join("..", "docs", "img", `banner.${lang}.png`),
    size: [1200, 348],
    title: STRAPLINE[lang],
    lang,
    body: `<main class="banner">${lockup(lang)}<p>${STRAPLINE[lang]}</p></main>`,
  }));
  return [...cards, ...banners, cover(drawn)];
}

const KEYWORD = "Title";
const SIGNATURE = 8;

/** A PNG with `title` in it, as the text chunk the format has for one. */
function titled(png, title) {
  const body = Buffer.concat([
    Buffer.from(`iTXt${KEYWORD}\0\0\0\0\0`, "latin1"),
    Buffer.from(title, "utf8"),
  ]);
  const [length, crc] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(body.length - 4);
  crc.writeUInt32BE(crc32(body));
  // Straight after the header, whose thirteen bytes sit in a chunk of twelve more.
  const at = SIGNATURE + 25;
  return Buffer.concat([png.subarray(0, at), length, body, crc, png.subarray(at)]);
}

/** The title a picture was drawn with, or null in one that carries none. */
export function titleOf(png) {
  for (let at = SIGNATURE; at < png.length; at += 12 + png.readUInt32BE(at)) {
    const data = png.subarray(at + 8, at + 8 + png.readUInt32BE(at));
    if (png.toString("latin1", at + 4, at + 8) !== "iTXt") continue;
    const head = `${KEYWORD}\0\0\0\0\0`;
    if (data.toString("latin1", 0, head.length) === head) return data.toString("utf8", head.length);
  }
  return null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const found = await launchChromium();
  if (!found) throw new Error("make-cards: no Chromium. `npx playwright install chromium`.");
  const page = await found.browser.newPage();
  // An origin of its own, since `tokens.css` asks for its fonts from the root.
  // `optional` is right for a reader and a coin toss for a photograph.
  const origin = "http://cards";
  const css = read("src", "lib", "tokens.css").replace(/font-display: \w+/g, "font-display: block");
  let html = "";
  await page.route(`${origin}/**`, (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/")
      return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    if (pathname === "/tokens.css") return route.fulfill({ contentType: "text/css", body: css });
    return route.fulfill({ body: readFileSync(join(SITE, "public", pathname)) });
  });
  for (const { out, size, title, lang, body } of await pictures()) {
    const [width, height] = size;
    html =
      `<!doctype html><html lang="${lang}" data-lang="${lang}" data-theme="light">` +
      `<link rel="stylesheet" href="/tokens.css"><style>${STYLE}</style><body>${body}</body></html>`;
    await page.setViewportSize({ width, height });
    await page.goto(`${origin}/`);
    await page.evaluate(() => document.fonts.ready);
    const wrong = await page.evaluate((sizes) => {
      const said = [];
      for (const font of document.fonts) if (font.status === "error") said.push(font.family);
      const h1 = document.querySelector("h1");
      if (!h1) return said;
      const fits = sizes.some((size) => {
        h1.style.fontSize = `${size}px`;
        const lines = Math.round(h1.offsetHeight / parseFloat(getComputedStyle(h1).lineHeight));
        return lines <= 3 && h1.scrollWidth <= h1.clientWidth;
      });
      if (!fits) said.push(`«${h1.textContent}» is more than three lines`);
      return said;
    }, SIZES);
    if (wrong.length) throw new Error(`make-cards: ${out}: ${wrong.join("; ")}`);
    const png = titled(await page.screenshot(), title);
    writeFileSync(join(SITE, out), png);
    console.log(`${relative(SITE, join(SITE, out))}  ${png.length} bytes  ${title}`);
  }
  await found.browser.close();
  for (const { page: path, title } of CARDS) {
    for (const lang of LANGS) {
      const file = join(SITE, lang === "en" ? "en" : "", path, "index.html");
      const alt = `${NAME[lang]} · vyarno.bg: ${title[lang]}`;
      const html = readFileSync(file, "utf8").replace(
        /(property="og:image:alt"\s+content=")[^"]*/,
        (_, tag) => tag + alt
      );
      const style = { ...(await resolveConfig(file)), filepath: file };
      writeFileSync(file, await format(html, style));
    }
  }
}
