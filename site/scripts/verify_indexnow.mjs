#!/usr/bin/env node
/**
 * What `indexnow.mjs` sends, and what it makes of the answer.
 *
 * Every request here goes to a server this file starts on this machine. The
 * real endpoint takes addresses from anybody holding the key, and the key is
 * public, so a test that reached it would announce pages nobody changed.
 */
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { ORIGIN, sitemapXml } from "./gen-sitemap.mjs";
import { answered, changedAddresses, keyIn, liveHead, PUBLIC, send, wordsOf } from "./indexnow.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const KEY = "0123456789abcdef";
const scratch = mkdtempSync(join(tmpdir(), "vyarno-indexnow-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

/** A `dist/` whose pages are `{route: body}` and whose sitemap lists `listed`. */
function built(name, pages, listed = Object.keys(pages)) {
  const dist = join(scratch, name);
  for (const [route, body] of Object.entries(pages)) {
    mkdirSync(join(dist, route), { recursive: true });
    writeFileSync(join(dist, route, "index.html"), body);
  }
  writeFileSync(join(dist, "sitemap.xml"), sitemapXml(listed.map((loc) => ({ loc }))));
  return dist;
}

/** The site and IndexNow, both on this machine. */
async function standIn({ status = 200, key = KEY, commits = [] } = {}) {
  const posts = [];
  const server = createServer(async (req, res) => {
    if (req.url === "/version.json")
      return res.end(JSON.stringify({ commit: commits.length > 1 ? commits.shift() : commits[0] }));
    if (req.url === `/${KEY}.txt`) return res.end(key);
    let body = "";
    for await (const chunk of req) body += chunk;
    posts.push({ url: req.url, type: req.headers["content-type"], ...JSON.parse(body) });
    res.statusCode = status;
    res.end();
  });
  await new Promise((up) => server.listen(0, "127.0.0.1", up));
  after(() => server.close());
  const origin = `http://127.0.0.1:${server.address().port}`;
  return { posts, origin, endpoint: `${origin}/indexnow`, key: KEY };
}

/** Run `job` with the console and the step's outputs caught. */
async function said(job) {
  const lines = [];
  const log = console.log;
  const outputs = join(scratch, `out-${Math.random()}`);
  writeFileSync(outputs, "");
  const had = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = outputs;
  console.log = (line) => lines.push(line);
  try {
    return { code: await job(), text: lines.join("\n"), told: readFileSync(outputs, "utf8") };
  } finally {
    console.log = log;
    if (had === undefined) delete process.env.GITHUB_OUTPUT;
    else process.env.GITHUB_OUTPUT = had;
  }
}

const BEFORE = built("before", {
  "/": "<p>цени 3,1%</p>",
  "/how/": "<p>как</p>",
  "/old/": "<p>x</p>",
});
const AFTER = built(
  "after",
  { "/": "<p>цени 3,4%</p>", "/how/": "<p>как</p>", "/new/": "<p>ново</p>", "/off/": "<p>y</p>" },
  ["/", "/how/", "/new/"]
);

test("only the sitemap's pages whose words moved are sent", async () => {
  const { posts, ...where } = await standIn();
  const run = await said(() => send(BEFORE, AFTER, where));
  assert.equal(run.code, 0);
  assert.equal(run.told, "told=yes\n");
  assert.deepEqual(posts, [
    {
      url: "/indexnow",
      type: "application/json; charset=utf-8",
      host: "vyarno.bg",
      key: KEY,
      // `/off/` is built and not listed: a page we ask nobody to index.
      urlList: [`${ORIGIN}/`, `${ORIGIN}/new/`],
    },
  ]);
});

test("a deploy that changed no words sends nothing and is done with", async () => {
  const { posts, ...where } = await standIn();
  const run = await said(() => send(AFTER, AFTER, where));
  assert.equal(run.code, 0);
  assert.equal(run.told, "told=yes\n");
  assert.deepEqual(posts, []);
});

test("markup, structured data and the build stamp are not words", () => {
  const page = (bundle, build, date) =>
    `<title>Заплати</title><meta name="description" content="Колко взимат">` +
    `<script type="module" src="/assets/${bundle}.js"></script>` +
    `<script type="application/ld+json">{"dateModified":"${date}"}</script>` +
    `<!--${bundle}--><p class="${bundle}">1 200 €</p>` +
    SiteFooterStamp.replace("{BUILD_ID}", build);
  const words = wordsOf(page("a1", "f07bd46 · 2026-12-17", "2026-12-09"));
  assert.equal(words, wordsOf(page("b2", "66b62ed · 2026-12-17", "2026-12-17")));
  for (const word of ["Заплати", "Колко взимат", "1 200 €"]) assert.ok(words.includes(word), word);
});

// The component's own line, so a renamed class is seen here and not as every
// page announced on every deploy.
const SiteFooterStamp = readFileSync(join(HERE, "..", "src", "lib", "SiteFooter.svelte"), "utf8")
  .split("\n")
  .find((line) => line.includes("{BUILD_ID}</"));

test("a refusal somebody has to mend is red, and a busy endpoint is not", async () => {
  // The statuses https://www.indexnow.org/documentation lists, read 2026-12-22.
  const codes = { 200: 0, 202: 0, 400: 1, 403: 1, 422: 1, 429: 0, 503: 0 };
  for (const [status, code] of Object.entries(codes)) {
    const where = await standIn({ status: Number(status) });
    const run = await said(() => send(BEFORE, AFTER, where));
    assert.equal(run.code, code, `HTTP ${status}`);
    // Not remembered as announced, so the next run sends the same pages.
    assert.equal(run.told, Number(status) < 300 ? "told=yes\n" : "", `HTTP ${status}`);
    assert.ok(run.text.includes(answered(Number(status)).said), `HTTP ${status} is not explained`);
  }
});

test("an endpoint that is down is a warning and is tried again", async () => {
  const where = await standIn();
  const run = await said(() => send(BEFORE, AFTER, { ...where, endpoint: "http://127.0.0.1:1/" }));
  assert.equal(run.code, 0);
  assert.equal(run.told, "");
  assert.match(run.text, /::warning::2 changed: nobody answered/);
});

test("a site that does not serve the key is told so before anybody is asked", async () => {
  const { posts, ...where } = await standIn({ key: "<!doctype html>" });
  const run = await said(() => send(BEFORE, AFTER, where));
  assert.equal(run.code, 1);
  assert.match(run.text, /::error::.*does not serve its key/);
  assert.deepEqual(posts, []);
});

test("the site is waited for until it serves where main is by then", async () => {
  const { origin } = await standIn({ commits: ["aaaaaaa", "aaaaaaa", "ccccccc"] });
  const main = ["b".repeat(40), "c".repeat(40)];
  const head = () => (main.length > 1 ? main.shift() : main[0]);
  const run = await said(() => liveHead({ head, origin, every: 1 }));
  assert.equal(run.code, "c".repeat(40));
  assert.match(run.text, /the site serves aaaaaaa, main is at bbbbbbb/);

  const never = await said(() =>
    liveHead({ head, origin: "http://127.0.0.1:1", looks: 2, every: 1 })
  );
  assert.equal(never.code, null);
});

test("public/ holds one key, in a file named after it", () => {
  const key = keyIn(PUBLIC);
  assert.match(key, /^[a-zA-Z0-9-]{8,128}$/);
  assert.equal(readFileSync(join(PUBLIC, `${key}.txt`), "utf8"), key);
  // Another long-named text file is not a key; a second key, or none, stops the
  // run instead of guessing.
  const dir = mkdtempSync(join(scratch, "public-"));
  assert.throws(() => keyIn(dir), /holds 0 IndexNow keys/);
  writeFileSync(join(dir, `${KEY}.txt`), KEY);
  writeFileSync(join(dir, "terms-of-use.txt"), "words");
  assert.equal(keyIn(dir), KEY);
  writeFileSync(join(dir, `${KEY}2.txt`), `${KEY}2`);
  assert.throws(() => keyIn(dir), /holds 2 IndexNow keys/);
});

test("a build that lost a listed page is a fault, not an unchanged page", () => {
  const holed = built("holed", { "/": "<p>цени</p>" }, ["/", "/gone/"]);
  assert.throws(() => changedAddresses(BEFORE, holed), /gone/);
  const unlisted = built("unlisted", { "/": "<p>цени</p>" }, []);
  assert.throws(() => changedAddresses(BEFORE, unlisted), /lists no page/);
});
