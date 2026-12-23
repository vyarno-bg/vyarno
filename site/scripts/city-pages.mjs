/**
 * One page per city in `city_price.json`, from one template per language.
 *
 * The build makes `market/_city/index.html` (and its `/en/` twin) like any
 * other entry: hashed bundle, fonts, a head with `__CITY_*__` slots in it.
 * `prerender.mjs` then writes a copy per city with the slots filled and the
 * page rendered into `#app`, and removes the template, which is not a page.
 * So a city the payload gains is a page on the next build, with no edit here.
 *
 * Pure apart from the paths: `verify_static_assets.mjs` fills the real
 * templates against the real payload without a build.
 */
import { COPY } from "../src/lib/content.js";
import { cityHead, cityHref, cityPage, cityRoster } from "../src/lib/view/city.js";

/** The template entries, as `join()` segments under `dist/` and under `site/`. */
export const CITY_TEMPLATES = Object.freeze({
  bg: Object.freeze(["market", "_city", "index.html"]),
  en: Object.freeze(["en", "market", "_city", "index.html"]),
});

const ORIGIN = "https://vyarno.bg";

/**
 * Every city page the payload makes, both languages, as `join()` segments.
 *
 * @param {object|null} cityPrice
 * @returns {Array<{code: string, lang: "bg"|"en", page: string[]}>}
 */
export function cityPagePaths(cityPrice) {
  return cityRoster(cityPrice).rows.flatMap(({ code }) => [
    { code, lang: "bg", page: ["market", code, "index.html"] },
    { code, lang: "en", page: ["en", "market", code, "index.html"] },
  ]);
}

const attr = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

/**
 * The template's slots, filled for one city in one language.
 *
 * `__DATA_LASTMOD__` is left for `gen-jsonld.mjs`, which dates every page.
 *
 * @param {string} html  the built template
 * @param {Record<string, any>} payloads  keyed like `loadAll("city")`
 * @param {string} code
 * @param {"bg"|"en"} lang
 */
export function fillCityHead(html, payloads, code, lang) {
  const page = cityPage(payloads, code, "");
  if (!page) throw new Error(`city-pages: ${code} has no price, so it has no page`);
  const head = cityHead(page, lang);
  const path = cityHref(code);
  const root = lang === "en" ? `${ORIGIN}/en` : ORIGIN;
  const url = `${root}${path}`;
  const node = (value) => JSON.stringify(value, null, 2).replaceAll("<", "\\u003c");
  const crumb = (position, name, item) => ({ "@type": "ListItem", position, name, item });
  const slots = {
    __CITY_TITLE__: attr(head.title),
    __CITY_DESCRIPTION__: attr(head.description),
    __CITY_SUMMARY__: attr(head.summary),
    __CITY_URL__: url,
    __CITY_URL_BG__: `${ORIGIN}${path}`,
    __CITY_URL_EN__: `${ORIGIN}/en${path}`,
    __CITY_JSONLD__: node({
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: head.heading,
      url,
      inLanguage: lang,
      dateModified: "__DATA_LASTMOD__",
      // The licence on the application and never on the page: the market
      // entry's head says why, and `verify_legal.mjs` holds every page to it.
      isPartOf: {
        "@type": "WebApplication",
        name: "Вярно",
        url: `${ORIGIN}/`,
        license: "https://www.apache.org/licenses/LICENSE-2.0",
      },
      description: head.summary,
    }),
    // A result then reads «Имоти › Варна» where it would show the address.
    __CITY_CRUMBS__: node({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        crumb(1, COPY.navHomes[lang], `${root}/market/`),
        crumb(2, lang === "en" ? page.enName : page.bgName, url),
      ],
    }),
  };
  let out = html;
  for (const [slot, value] of Object.entries(slots)) {
    if (!out.includes(slot)) {
      throw new Error(`city-pages: the template has no ${slot}, so every city page would lack it`);
    }
    out = out.replaceAll(slot, () => value);
  }
  const left = /__CITY_[A-Z_]+__/.exec(out);
  if (left) throw new Error(`city-pages: ${left[0]} is in the template and nothing fills it`);
  return out;
}
