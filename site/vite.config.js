import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import { existsSync, readFileSync, statSync, createReadStream } from "node:fs";
import { execSync } from "node:child_process";
import { Readable } from "node:stream";
import { copyPerModule } from "./scripts/copy-per-module.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(__dirname, "../data/published");

// Build stamp — short git SHA + build date, rendered small in the footer so a
// support conversation can start with "which build are you on". Falls back to
// 'local' where git is unavailable (a tarball, a container without .git):
// a missing stamp must never fail a build.
function buildId() {
  const date = new Date().toISOString().slice(0, 10);
  try {
    const sha = execSync("git rev-parse --short=7 HEAD", {
      cwd: __dirname,
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
    return `${sha} · ${date}`;
  } catch {
    return `local · ${date}`;
  }
}

// Serve /data/published/* from ../data/published/* in dev.
// This mirrors production where the same files sit next to the static
// bundle on the CDN. The SPA's fetch('/data/published/foo.json') hits
// this middleware in dev and a CDN in production.
function dataMiddleware() {
  return {
    name: "vyarno-data-published",
    configureServer(server) {
      server.middlewares.use("/data/published", (req, res, next) => {
        // req.url is "/<file>.json" because the mount path strips /data/published
        const filePath = resolve(DATA_DIR, "." + req.url.split("?")[0]);
        // Path-traversal guard: must stay inside DATA_DIR
        if (!filePath.startsWith(DATA_DIR + "/") && filePath !== DATA_DIR) {
          return next();
        }
        if (!existsSync(filePath) || !statSync(filePath).isFile()) {
          return next();
        }
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");
        Readable.toWeb(createReadStream(filePath))
          .pipeTo(
            new WritableStream({
              write(chunk) {
                res.write(chunk);
              },
              close() {
                res.end();
              },
            })
          )
          .catch(() => res.end());
      });
    },
  };
}

/**
 * `/market/<city>/` in development, where no per-city file exists yet: the
 * build writes one per city from the template (scripts/city-pages.mjs), and
 * the dev server serves the template itself, unfilled, at every city's path.
 */
function cityPagesInDev() {
  return {
    name: "vyarno-city-pages",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const found = /^(\/en)?\/market\/[a-z][a-z-]{1,30}\/(?:index\.html)?(\?.*)?$/.exec(req.url);
        if (found) req.url = `${found[1] ?? ""}/market/_city/index.html${found[2] ?? ""}`;
        next();
      });
    },
  };
}

/**
 * A module worked out from the committed data when the page is built, so the
 * page states a figure from a payload it does not fetch. The prerender compiles
 * through this file too, so the build's markup and the bundle that replaces it
 * carry the same one. Each script says why its page fetches none.
 */
function builtData(name, file, exported, build) {
  const id = `virtual:${name}`;
  return {
    name: `vyarno-${name}`,
    resolveId: (source) => (source === id ? `\0${id}` : null),
    async load(resolved) {
      if (resolved !== `\0${id}`) return null;
      const made = await import(pathToFileURL(resolve(__dirname, "scripts", file)).href);
      for (const input of made.INPUTS) this.addWatchFile(input);
      return `export const ${exported} = ${JSON.stringify(await made[build]())};\n`;
    },
  };
}

/**
 * `src/head-first.js` in every page's head, ahead of the stylesheet. A file and
 * not a line of the page, since the CSP admits no inline script; a plain script
 * and not a module, since a module waits until the page has been drawn.
 */
function headFirst() {
  let file;
  return {
    name: "vyarno-head-first",
    apply: "build",
    buildStart() {
      const source = readFileSync(resolve(__dirname, "src/head-first.js"), "utf8");
      file = this.emitFile({ type: "asset", name: "theme.js", source });
    },
    generateBundle() {
      file = this.getFileName(file);
    },
    transformIndexHtml: {
      order: "post",
      handler: () => [{ tag: "script", attrs: { src: `/${file}` }, injectTo: "head-prepend" }],
    },
  };
}

/**
 * The build stamp, on `<html>` and in the markup the prerender writes, and in
 * no script: there it would rename the chunk every page shares, and with it
 * every file that imports that one, so a deploy that changed no code would cost
 * each returning reader all of them again.
 */
function buildStamp() {
  const stamp = buildId();
  return {
    name: "vyarno-build-stamp",
    config: (_, { isSsrBuild }) =>
      isSsrBuild ? { define: { __BUILD_ID__: JSON.stringify(stamp) } } : null,
    transformIndexHtml: (html) => html.replace("<html", `<html data-build="${stamp}"`),
  };
}

/** A built file's name, without an extension or a word blockers look for. */
const unblocked = (name) =>
  /analytic|visit|track|count/i.test(name) ? "part" : name.replace(/\.\w+$/, "");

export default defineConfig({
  plugins: [
    svelte(),
    copyPerModule(),
    headFirst(),
    buildStamp(),
    dataMiddleware(),
    cityPagesInDev(),
    // `/kalendar/`'s rows, the home `/credit/`'s worked example buys, and the
    // towns `/salary/`'s map may link to.
    builtData("release-rows", "release-rows.mjs", "rows", "buildReleaseRows"),
    builtData("newest", "newest.mjs", "newest", "buildNewest"),
    builtData("loan-example", "loan-example.mjs", "home", "buildExampleHome"),
    builtData("priced-towns", "priced-towns.mjs", "towns", "buildPricedTowns"),
  ],
  root: ".",
  publicDir: "public",
  resolve: {
    alias: {
      $lib: resolve(__dirname, "src/lib"),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    // Bind 0.0.0.0 (not 127.0.0.1) so the dev server is LAN-reachable
    // by default — phones/tablets/second laptops on the same Wi-Fi
    // can hit http://<laptop-lan-ip>:5173/ without any startup flag.
    // The Vite banner shows the actual LAN URL on startup (Network: …).
    // Same default as `npm run dev` (which runs `vite --host`).
    host: true,
    fs: {
      // Allow serving files from the parent's data/ folder.
      allow: [resolve(__dirname, "..")],
    },
  },
  build: {
    target: "es2022",
    outDir: "dist",
    emptyOutDir: true,
    // One entry per URL, each real on a static host with no rewrite rules.
    // `input` below is the list: every Bulgarian entry with its English
    // counterpart under `en/`, and `404.html`, which every static host serves
    // by name for an unmatched path. What each route is for is docs/site.md
    // §"Layout", and verify_docs_map.mjs holds that table to this list.
    //
    // Each is a separate entry rather than a route inside the SPA so it
    // resolves without a client-side router or a host rewrite, and so someone
    // who came to read the terms — or to find out who pays for this — does not
    // download the calculator to do it. `/how/` is also the entry that has to
    // be separate for a second reason: one page ranks for one cluster of
    // queries, and the calculator is answering a different one (docs/seo.md).
    //
    // **The `en/` entries are that same argument applied to language.** A page
    // that ranks does so as a DOCUMENT, and the document a crawler is served
    // carries one language: `prerender.mjs` writes the language its entry
    // declares and drops the other, so a single URL answering in two languages
    // put only one of them in front of a search engine. Two URLs is also what
    // makes the pair expressible at all — an `hreflang` alternate needs
    // somewhere to point, and the English half had no address of its own.
    //
    // They cost no second Svelte build and no second component: each entry
    // names the same bootstrap as its Bulgarian counterpart, and the difference
    // between the pair is the `data-lang` on `<html>`, the head tags, and which
    // half of every string survives the prerender.
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        how: resolve(__dirname, "how/index.html"),
        market: resolve(__dirname, "market/index.html"),
        marketCity: resolve(__dirname, "market/_city/index.html"),
        credit: resolve(__dirname, "credit/index.html"),
        salary: resolve(__dirname, "salary/index.html"),
        benefits: resolve(__dirname, "obezshteteniya/index.html"),
        deal: resolve(__dirname, "sdelka/index.html"),
        rentBuy: resolve(__dirname, "naem-ili-pokupka/index.html"),
        squares: resolve(__dirname, "kvadrati/index.html"),
        prices: resolve(__dirname, "ceni/index.html"),
        europe: resolve(__dirname, "evropa/index.html"),
        oldMoney: resolve(__dirname, "inflacia/index.html"),
        taxback: resolve(__dirname, "za-decata/index.html"),
        contracts: resolve(__dirname, "honorar/index.html"),
        legal: resolve(__dirname, "legal/index.html"),
        support: resolve(__dirname, "support/index.html"),
        directory: resolve(__dirname, "vsichko/index.html"),
        calendar: resolve(__dirname, "kalendar/index.html"),
        visits: resolve(__dirname, "posetiteli/index.html"),
        enMain: resolve(__dirname, "en/index.html"),
        enHow: resolve(__dirname, "en/how/index.html"),
        enMarket: resolve(__dirname, "en/market/index.html"),
        enMarketCity: resolve(__dirname, "en/market/_city/index.html"),
        enCredit: resolve(__dirname, "en/credit/index.html"),
        enSalary: resolve(__dirname, "en/salary/index.html"),
        enBenefits: resolve(__dirname, "en/obezshteteniya/index.html"),
        enDeal: resolve(__dirname, "en/sdelka/index.html"),
        enRentBuy: resolve(__dirname, "en/naem-ili-pokupka/index.html"),
        enSquares: resolve(__dirname, "en/kvadrati/index.html"),
        enPrices: resolve(__dirname, "en/ceni/index.html"),
        enEurope: resolve(__dirname, "en/evropa/index.html"),
        enOldMoney: resolve(__dirname, "en/inflacia/index.html"),
        enTaxback: resolve(__dirname, "en/za-decata/index.html"),
        enContracts: resolve(__dirname, "en/honorar/index.html"),
        enLegal: resolve(__dirname, "en/legal/index.html"),
        enSupport: resolve(__dirname, "en/support/index.html"),
        enDirectory: resolve(__dirname, "en/vsichko/index.html"),
        enCalendar: resolve(__dirname, "en/kalendar/index.html"),
        enVisits: resolve(__dirname, "en/posetiteli/index.html"),
        notFound: resolve(__dirname, "404.html"),
      },
      // An ad blocker goes by a file's name, and the chunk every page shares is
      // named after whichever module comes first in it. «analytics» there is one
      // blocked file and a site that opens blank.
      output: {
        entryFileNames: ({ name }) => `assets/${unblocked(name)}-[hash].js`,
        chunkFileNames: ({ name }) => `assets/${unblocked(name)}-[hash].js`,
        assetFileNames: ({ names }) => `assets/${unblocked(names[0] ?? "")}-[hash][extname]`,
      },
    },
    // 'hidden', not `true` and not `false`, and the reason is payload size
    // rather than secrecy — the source is public on GitHub under Apache-2.0,
    // so hiding it from devtools would be theatre.
    //
    // `true` emits dist/assets/*.js.map plus a //# sourceMappingURL= comment:
    // hundreds of kilobytes of `sourcesContent` inside the deploy artefact
    // that no visitor's browser asks for, served from a small self-managed
    // box to an audience largely on mobile data.
    //
    // `false` would leave production stack traces unreadable forever — a
    // minified frame with no function name and no line number.
    //
    // 'hidden' writes the maps and omits the comment;
    // scripts/strip-sourcemaps.mjs then moves them into site/.sourcemaps/,
    // where they stay available for an error-reporting service. Serving them
    // is a legitimate call to make later: a deploy-size trade, not a licence
    // question.
    sourcemap: "hidden",
  },
});
