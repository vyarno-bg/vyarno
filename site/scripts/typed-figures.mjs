/**
 * Every figure a person typed into a sentence, as opposed to one a payload put
 * there, with the sentence around it.
 *
 * Read off the syntax tree, so a branch that is not on any page today is here
 * too, and a figure in a comment, a path or a class name is not. A slot or an
 * expression in the sentence is «{}». The heads, `llms.txt` and a year held in
 * a constant are here with the rest: a sentence can be wrong from those too.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { parse } from "svelte/compiler";
import { blocksOf, cut } from "./page-text.mjs";

const SITE = resolve(import.meta.dirname, "..");
const SRC = join(SITE, "src");
const files = (dir, kind) =>
  readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((f) => f.isFile() && kind.test(f.name) && !/node_modules|dist/.test(f.parentPath))
    .map((f) => join(f.parentPath, f.name));

const INLINE = new Set(
  "a abbr b bdi code em i mark small span strong sub sup".split(" ") // no line of their own
);
const SAID = new Set(["alt", "aria-label", "aria-valuetext", "placeholder", "title"]);
const ABBR = /(?<!\p{L})(?:чл|ал|т|бр|г|кв|изм|обн|art|arts|para|items?|No)\.\s/giu;
const sentences = (text) =>
  cut(text, /<[^>]+>/g)
    .replace(/\{\w+\}/g, "{}")
    .replace(/[\s\u2060]+/g, " ")
    .replace(ABBR, (m) => `${m.slice(0, -1)}\u0001`)
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replaceAll("\u0001", " ").trim());

/** Two words of a person's language, which a path, a key or a selector is not. */
const PROSE = /[а-я]{2}|[A-Za-z]{2,}[,.:]? [a-z]{2,}/iu;
const isYear = (node) =>
  node?.type === "Literal" &&
  Number.isInteger(node.value) &&
  node.value > 1990 &&
  node.value < 2100;

const isSum = (node) => node?.type === "BinaryExpression" && node.operator === "+";
/** A string literal, whole where it is cut over several lines with `+`. */
function joined(node) {
  if (isSum(node)) return joined(node.left) + joined(node.right);
  if (node.type === "TemplateLiteral") return node.quasis.map((q) => q.value.cooked).join("{}");
  return node.type === "Literal" ? String(node.value) : "{}";
}

/** Every sentence and every year of one source file, to `keep`. */
function readSource(file, keep) {
  const written = readFileSync(file, "utf8");
  const source = file.endsWith(".js") ? `<script>\n${written}\n</script>` : written;
  const flat = (nodes) =>
    nodes
      .map((n) => {
        if (n.type === "Text") return n.data;
        if (n.type === "ExpressionTag" || n.type === "HtmlTag") return "{}";
        if (n.type === "RegularElement" && INLINE.has(n.name)) return flat(n.fragment.nodes);
        return n.type === "Comment" ? "" : "\n";
      })
      .join("");
  const visit = (node, above) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach((n) => visit(n, above));
    if (/^(?:Import|Export(?:All|Named))/.test(node.type) && node.source) return;
    if (node.type === "Attribute" && !SAID.has(node.name) && !/^on/.test(node.name)) {
      // Only an object handed to a component or an action can hold a sentence.
      if (![node.value].flat().some((v) => v?.type === "ExpressionTag")) return;
    }
    const inline = above?.type === "RegularElement" && INLINE.has(above.name);
    if (node.type === "Fragment" && !inline) flat(node.nodes).split("\n\n").forEach(keep);
    if (node.type === "Text" && above?.type === "Attribute") keep(node.data);
    const text = isSum(node) || node.type === "TemplateLiteral" || typeof node.value === "string";
    if (text && /Expression|Literal/.test(node.type) && !isSum(above)) keep(joined(node));
    if (node.type === "VariableDeclarator" && isYear(node.init)) {
      keep(`the year in ${node.id.name} is ${node.init.value}`);
    }
    if (node.type === "Property" && isYear(node.key)) keep(`a table row for ${node.key.value}`);
    for (const [key, child] of Object.entries(node)) {
      if (key !== "css" && key !== "metadata" && child && typeof child === "object") {
        visit(child, node.type === "Fragment" ? above : node);
      }
    }
  };
  const { fragment, instance, module } = parse(source, { modern: true, filename: file });
  visit([fragment, instance, module], null);
}

/** What a search result, a chat preview and a crawler are told in `html`. */
function readEntry(html, keep) {
  blocksOf(html.replace(/<meta name="(?:viewport|robots)"[^>]*>/g, "")).forEach(keep);
  // Its strings and not its tree: a city's is a slot until the build fills it.
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)) {
    for (const [said] of json.matchAll(/"(?:[^"\\]|\\.)*"/g)) keep(JSON.parse(said));
  }
}

/** Every text the site is written from, a sentence at a time, with the files it is in. */
function everySentence() {
  const once = new Map();
  const from = (file) => {
    const at = relative(SITE, file).split(sep).join("/");
    return (said) => {
      for (const s of sentences(said)) once.set(s, new Set([...(once.get(s) ?? []), at]));
    };
  };
  for (const file of files(SRC, /\.(?:svelte|js)$/)) readSource(file, from(file));
  for (const file of files(SITE, /\.html$/)) readEntry(readFileSync(file, "utf8"), from(file));
  const llms = join(SITE, "public", "llms.txt");
  readFileSync(llms, "utf8")
    .split(/\n(?=\n|- |#)/)
    .forEach(from(llms));
  return [...once].map(([s, at]) => ({ s, at: [...at] }));
}

export const SENTENCES = everySentence();
export const typedFigures = () =>
  SENTENCES.filter(({ s }) => /\d/.test(s) && PROSE.test(s) && !/^https?:\S+$/.test(s));
