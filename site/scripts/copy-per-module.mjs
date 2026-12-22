/**
 * Each module gets the words it uses, in place of the words of every page.
 *
 * `content.js#COPY` is one object, which is what the copy checks and a
 * translator want, and one object cannot be split by a bundler: every page
 * waited for the text of all the others, some 100 KB compressed, before its
 * box answered. Here `COPY.name` is read off the compiled module and the import
 * becomes one of those names alone.
 *
 * A use this cannot read stops the build. A name it missed would be a blank
 * line on the page, which nothing else on the way there would notice.
 */
import { fileURLToPath } from "node:url";
import { COPY } from "../src/lib/content.js";
import { SHARE_CARD_COPY_KEYS } from "../src/lib/share-card.js";
import { SHARE_COPY_KEYS } from "../src/lib/view/share.js";

// Vite names a module with forward slashes on every system, and a path that
// never matches one is a build that splits nothing and says so nowhere.
const SRC = `${fileURLToPath(new URL("../src", import.meta.url)).replaceAll("\\", "/")}/`;
const CONTENT = `${SRC}lib/content.js`;

/** The modules that hand the object on whole, and every name it is asked for there. */
const WHOLE = {
  "components/ShareCard.svelte": [...SHARE_COPY_KEYS, ...SHARE_CARD_COPY_KEYS],
  "lib/view/europe.js": Object.keys(COPY).filter((key) => key.startsWith("geo")),
};

/**
 * The names a parsed module takes off `local`, and whether it does anything
 * else with it.
 */
export function namesUsed(ast, local) {
  const names = new Set();
  let whole = false;
  const visit = (node, parent) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach((child) => visit(child, parent));
    if (node.type === "ImportDeclaration") return;
    if (node.type === "Identifier" && node.name === local) {
      const key = parent?.type === "MemberExpression" && parent.object === node;
      if (key && !parent.computed) names.add(parent.property.name);
      else if (parent?.type !== "MemberExpression" || key || parent.computed) whole = true;
      return;
    }
    for (const value of Object.values(node)) visit(value, node);
  };
  visit(ast.body, null);
  return { names, whole };
}

export function copyPerModule() {
  const words = new Map();
  return {
    name: "vyarno-copy-per-module",
    apply: "build",
    resolveId: (id) => (words.has(`\0${id}`) ? `\0${id}` : null),
    load: (id) => words.get(id) ?? null,
    async transform(code, id) {
      if (!id.startsWith(SRC) || id === CONTENT || !/\.(js|svelte)$/.test(id)) return null;
      if (!code.includes("COPY")) return null;
      const ast = this.parse(code);
      const from = [];
      for (const node of ast.body) {
        if (node.type !== "ImportDeclaration") continue;
        const spec = node.specifiers.find((one) => one.imported?.name === "COPY");
        if (!spec) continue;
        const source = await this.resolve(node.source.value, id);
        if (source?.id === CONTENT) from.push({ node, spec });
      }
      if (!from.length) return null;
      const [{ node, spec }] = from;
      const file = id.slice(SRC.length);
      const { names, whole } = namesUsed(ast, spec.local.name);
      if (whole && !WHOLE[file]) {
        this.error(`${file} uses COPY other than as COPY.name: name it in copy-per-module.mjs`);
      }
      const keys = [...new Set([...names, ...(WHOLE[file] ?? [])])].sort();
      const missing = keys.filter((key) => !(key in COPY));
      if (missing.length) this.error(`${file} asks COPY for ${missing.join(", ")}`);
      const own = `virtual:copy/${file.replace(/\W/g, "-")}`;
      const picked = Object.fromEntries(keys.map((key) => [key, COPY[key]]));
      words.set(`\0${own}`, `export const COPY = ${JSON.stringify(picked)};\n`);
      const rest = node.specifiers
        .filter((one) => one !== spec)
        .map((one) => `${one.imported.name} as ${one.local.name}`);
      const kept = rest.length ? `import { ${rest.join(", ")} } from "${node.source.value}";` : "";
      const taken = `import { COPY as ${spec.local.name} } from "${own}";`;
      // One line for one line, so the maps under it stay true.
      return { code: code.slice(0, node.start) + taken + kept + code.slice(node.end), map: null };
    },
  };
}
