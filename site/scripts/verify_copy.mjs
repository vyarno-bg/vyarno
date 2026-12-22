/**
 * Invariants over the UI copy — checked against the real `COPY` object.
 *
 * **These rules are asserted against the imported module, never against
 * `content.js` read as text.** Regexing `key: { bg: "…", en: "…" }` out of a
 * JavaScript file and unescaping the matches by hand works until a string
 * contains a brace, a nested quote or a template literal, and even then it can
 * only check the keys somebody remembered to name. Importing `COPY` checks
 * every key there is, and checks the values the app actually renders.
 *
 * Two kinds of rule live here:
 *
 * 1. Structural — every entry ships both languages, every key is rendered,
 *    every rendered key exists. These are general: they cover keys added
 *    tomorrow without anyone adding a test.
 *
 * 2. Editorial — the handful of sentences where the wording is a commitment
 *    rather than a preference: the calculator describes and never advises,
 *    and it never presents a figure as more official than it is.
 *
 * What is NOT here: anything about where a string appears in the layout. That
 * is the `verify_render_*.mjs` suites, which load the page.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";

import { blankComments, readSources } from "./live-copy.mjs";

import * as contentModule from "../src/lib/content.js";
import * as legalModule from "../src/lib/legal.js";
import * as supportModule from "../src/lib/support.js";
import { COPY } from "../src/lib/content.js";
import { PAYLOADS } from "../src/lib/payloads.js";
import { PRICE_NAMES } from "../src/lib/price-names.js";
import { regionRow, cityRow, SOFIA_CITY_CODE } from "../src/lib/view/region.js";
import { SHARE_COPY_KEYS, SHARE_DOMAIN, SHARE_ORIGIN } from "../src/lib/view/share.js";
import { EURO_BASE_YEAR } from "../src/lib/view/basket.js";
import { shareCardText, SHARE_CARD_COPY_KEYS } from "../src/lib/share-card.js";
import { published } from "./published-payload.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, "..", "src");

/**
 * Every .svelte and .js source under src/, comments blanked, concatenated.
 *
 * Read once: nothing here mutates the tree, and several tests scan it.
 *
 * **This surface is `src/` and nothing else**, which is a boundary rather than
 * an oversight but is also narrower than a reader of these tests expects. The
 * static entry shells under `site/` and `site/en/` carry `og:description` and
 * `twitter:description` — reader-facing sentences no component renders — and
 * every rule reading THIS constant is blind to them. §"No em-dash in anything a
 * reader sees" opens the shells itself for that reason, and
 * `verify_payload_prose.mjs` is the other suite whose subject spans them.
 */
const LIVE_SOURCES = readSources(SRC);

/** The `{ bg, en }` entries of COPY, as [key, value] pairs. */
function bilingualEntries() {
  return Object.entries(COPY).filter(
    ([, v]) => v && typeof v === "object" && ("bg" in v || "en" in v)
  );
}

test("every COPY entry ships both languages, non-empty", () => {
  const offenders = [];
  for (const [key, value] of bilingualEntries()) {
    for (const lang of ["bg", "en"]) {
      if (typeof value[lang] !== "string" || value[lang].trim() === "") {
        offenders.push(`COPY.${key}.${lang}`);
      }
    }
  }
  assert.deepEqual(
    offenders,
    [],
    "a row rendered in one language only is a blank line for half the " +
      `audience: ${offenders.join(", ")}`
  );
});

const CYRILLIC = /[а-яА-Я]/;

/** A string with its `{slot}` and `{{slot}}` placeholders taken out. */
const withoutSlots = (text) => text.replace(/\{\{?[^}]*\}\}?/g, " ");

/** A string with its markup taken out. A tag name is not prose a reader sees. */
const withoutTags = (text) => text.replace(/<[^>]*>/g, " ");

/**
 * A Latin run in Bulgarian copy that is not somebody's name.
 *
 * The alphabet rule below catches a Bulgarian string written wholly in Latin.
 * The likelier defect is a MIXED one — an untranslated fragment left in place,
 * which renders half a heading in each language to every Bulgarian reader while
 * the string still reads as Cyrillic to a test asking only whether any Cyrillic
 * is present.
 *
 * Fourteen Bulgarian values legitimately carry Latin, and every one is a name:
 * GitHub, Viber, Telegram, WhatsApp, Apache, the ЕЦБ's MIR, Евростат's HICP,
 * and имот.bg. They are told apart by SHAPE rather than by a list of them — a
 * name is capitalised or an acronym, and a domain carries a dot, so what is
 * left is an all-lowercase undotted run, which is what an English word dropped
 * into a Bulgarian sentence looks like and what no name here does. Handle a
 * genuine exception the same way: state the shape the rule does not reach.
 */
const LATIN_FRAGMENT = /(?<![A-Za-z.])[a-z]{2,}(?![A-Za-z.])/;

/**
 * The alphabet offences in one bilingual pair, named.
 *
 * The rule is that a Bulgarian string is written in Cyrillic and an English one
 * is not, and it is worth stating as a rule because Latin script reaching a
 * Bulgarian reader is easy to introduce and invisible to every other test:
 * a render suite will happily draw an English dataset name on a Bulgarian
 * page, and every arithmetic assertion behind it stays green.
 *
 * Slots come out before the Bulgarian side is judged, because a string that is
 * nothing but slots — `{s} · {p}` — has no words to write in either alphabet.
 * That is a property of the string rather than a name on a list, which is what
 * makes this a rule over every entry instead of over the ones somebody typed
 * out. Handle a genuine exception the same way if one turns up: state what the
 * string is that the rule does not reach.
 *
 * The English side takes no such carve-out. НСИ and БНБ have settled English
 * spellings the rest of the copy already uses (NSI, BNB), and a Cyrillic
 * acronym dropped into an English sentence is how that slips through.
 */
function alphabetOffences(label, bg, en) {
  const out = [];
  const bgWords = typeof bg === "string" ? withoutTags(withoutSlots(bg)) : "";
  if (/\p{L}/u.test(bgWords) && !CYRILLIC.test(bgWords)) {
    out.push(`${label}.bg is not in Bulgarian: ${bg}`);
  }
  const fragment = LATIN_FRAGMENT.exec(bgWords);
  if (fragment && CYRILLIC.test(bgWords)) {
    out.push(`${label}.bg leaves "${fragment[0]}" untranslated: ${bg}`);
  }
  if (typeof en === "string" && CYRILLIC.test(en)) {
    out.push(`${label}.en carries Cyrillic: ${en}`);
  }
  return out;
}

test("every COPY string is written in its own alphabet", () => {
  const offenders = bilingualEntries().flatMap(([key, value]) =>
    alphabetOffences(`COPY.${key}`, value.bg, value.en)
  );
  assert.deepEqual(offenders, [], offenders.join("; "));
});

/**
 * The keys a component reaches by name rather than by `COPY.key`.
 *
 * Two of the three sets are imported as values, so a key added to the share
 * text or the share card joins this automatically. The third is the Sofia
 * comparator's direction map in `PayField.svelte`, which is a component-local
 * const and cannot be imported — those three are written out, and the cost of
 * forgetting is a key reported dead rather than a key silently unguarded.
 *
 * Everything NOT here has to appear as `COPY.key`. Accepting a bare `"key"`
 * string for every key is what let a name mentioned in passing count as a
 * render site, and it is why three sections kept their own stricter copy of
 * this check.
 */
const REACHED_BY_NAME = new Set([
  ...SHARE_COPY_KEYS,
  ...SHARE_CARD_COPY_KEYS,
  "statRegionAbove",
  "statRegionBelow",
  "statRegionEqual",
]);

test("no COPY key is dead, and no rendered key is missing", () => {
  const sources = LIVE_SOURCES;
  const declared = new Set(Object.keys(COPY));

  // A key with no render site is dead weight that reads as shipped. This is
  // the only check on that for any key in the file — the sections that carry
  // editorial rules below assert their own rules and leave this one here.
  const unused = [...declared].filter((key) =>
    REACHED_BY_NAME.has(key)
      ? !new RegExp(`["']${key}["']`).test(sources)
      : !new RegExp(`COPY\\.${key}\\b`).test(sources)
  );
  assert.deepEqual(
    unused,
    [],
    `COPY keys nothing renders — wire them or delete them: ${unused.join(", ")}`
  );

  // …and the reverse: a typo'd reference renders "undefined" silently.
  const referenced = new Set([...sources.matchAll(/\bCOPY\.([A-Za-z_$][\w$]*)/g)].map((m) => m[1]));
  const missing = [...referenced].filter((key) => !declared.has(key));
  assert.deepEqual(missing, [], `rendered COPY keys that do not exist: ${missing.join(", ")}`);
});

test("no string with a slot in it reaches the page unsubstituted", () => {
  // A key carrying `{year}` or `{gross}` is a template, and reading it as a
  // plain property renders the braces. That is what the results card did: it
  // took `COPY.footerNote.bg` directly while the page footer took the same key
  // through `t()`, so one of the two printed «Вярно {year}» — on the upstream
  // attribution line, which is a licence condition and the product's own
  // credibility claim.
  //
  // Nothing above catches it. The dead-key scan passes because the key IS
  // rendered; every-entry-has-both-languages passes because the string is
  // fine. The defect is entirely in HOW the render site reached it, which is
  // the one thing only a source check can see.
  //
  // Two ways to substitute are legitimate and both are accepted: `t(COPY.key,
  // …)`, which never matches `COPY.key.bg` at all, and the `.replace("{m}", …)`
  // chains the home row uses where several slots are filled from different
  // formatters. So the rule is not "must use `t()`" — it is that a direct
  // `COPY.key.bg` read of a template must be followed by a substitution.
  const offenders = [];
  for (const [key, value] of bilingualEntries()) {
    const hasSlot = ["bg", "en"].some((l) => /\{[A-Za-z_]/.test(value[l] ?? ""));
    if (!hasSlot) continue;
    for (const lang of ["bg", "en"]) {
      // LIVE_SOURCES is whitespace-normalised, so a `.replace(` Prettier put on
      // the next line is one space away here rather than across a newline.
      const read = new RegExp(`COPY\\.${key}\\.${lang}\\b\\s*(\\.replace\\()?`, "g");
      for (const m of LIVE_SOURCES.matchAll(read)) {
        if (!m[1]) offenders.push(`COPY.${key}.${lang}`);
      }
    }
  }
  assert.deepEqual(
    offenders,
    [],
    `templates rendered without filling their slots — reach them through t() or .replace(): ${offenders.join(", ")}`
  );
});

test("the payload manifest's reader-facing strings follow the COPY rules too", () => {
  // `payloads.js` carries a `name` and a `feeds` sentence per payload, and the
  // data panel renders both. They are copy, and they live outside `COPY` on
  // purpose — a row's label belongs beside the row's cadence and accessor, not
  // in a separate file keyed by payload — so none of the structural rules above
  // reach them. This applies the same three: both languages, non-empty, and the
  // right alphabet in each, through the same helper, so the alphabet rule cannot
  // be tightened for COPY and left behind here.
  const offenders = [];
  for (const entry of PAYLOADS) {
    for (const field of ["name", "feeds"]) {
      const label = `${entry.file}.${field}`;
      const value = entry[field];
      for (const lang of ["bg", "en"]) {
        const text = value?.[lang];
        if (typeof text !== "string" || text.trim() === "")
          offenders.push(`${label}.${lang} is empty`);
      }
      offenders.push(...alphabetOffences(label, value?.bg, value?.en));
    }
  }
  assert.deepEqual(offenders, [], offenders.join("; "));
});

test("every placeholder in a COPY string is substituted somewhere", () => {
  // `t(COPY.x, lang, { … })` fills `{name}` placeholders. One left unfilled
  // renders the literal braces to the reader.
  const sources = LIVE_SOURCES;
  const offenders = [];
  for (const [key, value] of bilingualEntries()) {
    for (const lang of ["bg", "en"]) {
      // Both spellings are in use: `{name}` for `t()` substitution and
      // `{{name}}` for the `.replace()` chains.
      for (const [, name] of (value[lang] ?? "").matchAll(/\{\{?([a-zA-Z_]\w*)\}\}?/g)) {
        // Either `t(COPY.key, lang, { name: … })` or a `.replace("{name}", …)`
        // chain hanging off the key. Dynamic access counts too: `COPY[key]`
        // where the key appears as a string literal nearby — LeftoverRow does
        // this for the housing variants, ResultsSummary for preset labels.
        // The first branch is the simpler direct form: anywhere in the source,
        // either `name:` in an object literal or a `replace("{name}", …)`.
        const directForm = new RegExp(`(\\b${name}\\s*:|replace\\( ?["']\\{{1,2}${name}\\})`);
        // The second branch is the dynamic form: near `COPY.key` or
        // `COPY["key"]`, a `name:` appears within 400 chars. 400 chars is
        // enough for a single Svelte template; longer than that and the
        // substitution would have moved out of the render call.
        const dynamicForm = new RegExp(
          `(COPY\\.${key}\\b|COPY\\[\\s*["']${key}["']\\s*\\]).{0,400}?\\b${name}\\s*:`,
          "s"
        );
        if (!directForm.test(sources) && !dynamicForm.test(sources)) {
          offenders.push(`COPY.${key}.${lang} → {${name}}`);
        }
      }
    }
  }
  assert.deepEqual(offenders, [], `placeholders never substituted: ${offenders.join(", ")}`);
});

// ---------------------------------------------------------------------------
// No caption fixes a direction the data is free to reverse
// ---------------------------------------------------------------------------

/**
 * Verbs and comparatives that assert which way a series moved.
 *
 * The defect: a sentence with slots for the numbers and a FIXED word between
 * them. «жилищните кредити растат от {hFrom} до {hTo}» reads as dynamic and
 * passes review, and then a refresh lands, the figures update and the verb does
 * not. Templating is what hides these — every digit stays correct while the
 * sentence stops being true.
 *
 * `\b` is ASCII-only in JS, so the Cyrillic alternatives use a `(?!\p{L})`
 * lookahead, the device `legal.js#commercialSignals` uses for the same reason.
 * It is what keeps «поскъпването» — the deflator's NAME, a noun — from reading
 * as a claim that something rose.
 *
 * **Pure quantifiers are deliberately out of scope**: «повече», «по-малко»,
 * «вече», "more than", "now". Each appears in far more legitimate copy than
 * false claims — the reader's own over-allocation, a carve-out, a stand-still
 * ask — and including them put thirty entries on the allowlist below, which is
 * an allowlist nobody reads. The cost is real and worth naming: this rule would
 * NOT have caught «толкова пъти повече се плаща за жилище днес» over a multiple
 * that can fall below 1. Verbs are what it reaches, and a quantifier beside a
 * slot is a review note.
 */
const DIRECTION_WORD = new RegExp(
  [
    "раст(е|ат)(?!\\p{L})",
    "спада(т|л)?(?!\\p{L})",
    "(?<!се )пада(т|л)?(?!\\p{L})",
    "намалява(т)?(?!\\p{L})",
    "увеличава(т)?(?!\\p{L})",
    "поскъпва(т)?(?!\\p{L})",
    "поскъпна(ха)?(?!\\p{L})",
    "поевтиня(ва(т)?)?(?!\\p{L})",
    "изпреварва(ш|т)?(?!\\p{L})",
    "изостава(т)?(?!\\p{L})",
    "върна(?!\\p{L})",
    "рекорд",
    "за пръв път",
    "по-скъп",
    "по-евтин",
    "по-висок",
    "по-нисък",
    "\\b(grows?|falls?|rises?|rose|drops?|climbs?|shrinks?)\\b",
    "\\b(dearer|cheaper|higher|lower|outpaces|lags)\\b",
    "\\b(record|went (up|back))\\b",
  ].join("|"),
  "iu"
);

/**
 * Keys allowed to fix a direction, each with the reason it may.
 *
 * **A key goes on here only with a sentence saying why**, and the test asserts
 * the reason is non-empty so the requirement is mechanical rather than a
 * convention. Two reasons are admissible and no third has come up:
 *
 *   "state"      — a `view/` function decides the direction and this is one of
 *                  the sentences it picks between. The word is a figure.
 *   "structural" — the direction follows from law or from arithmetic, so no
 *                  refresh can reverse it without a legislative change that
 *                  moves a payload field.
 */
const DIRECTION_ALLOWED = {
  // state — view/basket.js#divisionRateState
  rankRow: "state: divisionRateState picks up/down/flat for the row's own rate",
  rankRowDown: "state: the down branch of the same",
  rankRowNoPay: "state: the same, on the no-salary variant",
  rankRowNoPayDown: "state: the down branch of the no-salary variant",
  // state — view/results.js#pocketVerdictState and #answerLine
  answerPayAhead: "state: pocketVerdictState, and the ±1 pp band decides the wording",
  answerPayBehind: "state: the behind branch of the same",
  answerMoverUp: "state: answerLine returns `up` only where the rate is above zero",
  answerMoverDown: "state: answerLine returns `down` only where the rate is below zero",
  // state — view/results.js#costLine, which also carries a flat third state
  payAnswerY1: "state: costLine's up branch over the 12-month window",
  payAnswerY1Down: "state: the down branch of the same",
  payAnswerSince: "state: costLine's up branch since a year's end",
  payAnswerSinceDown: "state: the down branch of the same",
  payAnswerEuro: "state: costLine's up branch since the euro",
  payAnswerEuroDown: "state: the down branch of the same",
  // state — view/share.js#sharePayload verdict, which carries a `close` third state
  shareLineDearer: "state: sharePayload's verdict, dearer/cheaper/close",
  shareLineCheaper: "state: the cheaper branch of the same",
  // state — read off the two figures the sentence compares
  statMedianVsMean: "state: rendered only where the published mean sits a euro above the median",
  // structural — the ceiling is in ЗБДОО, not in a series
  wedgeOver:
    "structural: above the insurable-income ceiling the share falls by arithmetic, not by a figure that moved",
  wedgeNone: "structural: the same claim, stated without a salary entered",
  wedgeWhy: "structural: the same, and `the wedge copy says the rate FALLS` asserts this direction",
  // structural — a percentile is a share of the population and cannot invert
  pctTopTxt: "structural: «изпреварваш {r}%» is true at every r a percentile can take",
  pctEarnerLine: "structural: the same, per earner",
  // state — view/basket.js#divisionRateState, on the rate a year of cash is held at
  leftCash:
    "state: divisionRateState's up branch, and «пак изостават» sits inside its own condition",
  leftCashDown: "state: the down branch of the same",
  // state — the two /kalendar/ rows that quote a rise, each only where it is one
  calFigFastest: "state: view/releases.js shows it only where divisionRateState is up",
  calFigRiser: "state: headlineMovers' riser, which is null unless its change is above zero",
};

test("no COPY string fixes a direction the data is free to reverse", () => {
  // The guard against the class, rather than against the instances: a caption
  // added tomorrow is checked without anybody adding a test. What it cannot see
  // is prose inlined in a component — `docs/writing-style.md` argues that case
  // for leaving a regex over prose to review, and the same reasoning holds here.
  const offenders = [];
  for (const [key, value] of bilingualEntries()) {
    if (key in DIRECTION_ALLOWED) continue;
    for (const lang of ["bg", "en"]) {
      const text = value[lang] ?? "";
      if (!/\{\{?[a-zA-Z_]\w*\}\}?/.test(text)) continue;
      // Slots come out before the words are judged: `{now}` and `{lowAt}` are
      // placeholder NAMES, and a rule that read them would report the caption
      // that interpolates a period as one asserting a direction.
      const found = DIRECTION_WORD.exec(withoutTags(withoutSlots(text)));
      if (found) offenders.push(`COPY.${key}.${lang} fixes "${found[0]}": ${text}`);
    }
  }
  assert.deepEqual(
    offenders,
    [],
    "a slot for the number and a fixed word for its direction is the sentence " +
      "that goes false on a refresh with every digit in it still correct. Decide " +
      "the direction in a `view/` function, give the component one sentence per " +
      "state, or drop the word — a neutral «{from} → {to}» is right in every " +
      `future. If it genuinely cannot reverse, add the key to DIRECTION_ALLOWED ` +
      `with the reason:\n  ${offenders.join("\n  ")}`
  );
});

test("every allowlisted direction states why it is allowed", () => {
  // The allowlist is the review surface, and an entry with no reason is one
  // nobody can check. Asserting the reason exists is what makes "say why" a
  // rule rather than a habit.
  for (const [key, reason] of Object.entries(DIRECTION_ALLOWED)) {
    assert.ok(
      COPY[key],
      `DIRECTION_ALLOWED names COPY.${key}, which is gone from content.js — ` +
        "an allowlist entry outliving its string is an exemption nobody meant to keep"
    );
    assert.match(
      reason,
      /^(state|structural): \S/,
      `DIRECTION_ALLOWED.${key} must say why, starting "state:" or "structural:"`
    );
  }
});

// ---------------------------------------------------------------------------
// No em-dash in anything a reader sees
// ---------------------------------------------------------------------------

/** The site's root, one level above `src/`: the entry shells live here. */
const SITE = join(HERE, "..");

/**
 * Every string reachable from a module's exports, with the path that reached it.
 *
 * `legal.js#copyStrings` walks the same shape and JOINS the result, which is
 * what `commercialSignals` wants and the opposite of what this rule needs: the
 * failure has to hand back the offending sentence and where it lives, or the
 * next person fixing one goes hunting through four thousand lines of copy.
 */
function* reachableStrings(root, path) {
  if (typeof root === "string") {
    yield [path, root];
    return;
  }
  if (root === null || typeof root !== "object") return;
  for (const [key, value] of Object.entries(root)) yield* reachableStrings(value, `${path}.${key}`);
}

/** Every `.svelte` file under `src/`, as [repo-relative path, contents]. */
function svelteFiles(dir = SRC) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...svelteFiles(path));
    else if (entry.name.endsWith(".svelte"))
      out.push([relative(SITE, path), readFileSync(path, "utf8")]);
  }
  return out;
}

/** Every static entry shell, as [repo-relative path, contents]. */
function entryShells() {
  const shells = ["404.html", "index.html", "en/index.html"];
  for (const route of [
    "how",
    "market",
    "credit",
    "salary",
    "obezshteteniya",
    "sdelka",
    "naem-ili-pokupka",
    "ceni",
    "evropa",
    "legal",
    "support",
    "vsichko",
    "kalendar",
    "posetiteli",
  ])
    shells.push(`${route}/index.html`, `en/${route}/index.html`);
  return shells.map((path) => [path, readFileSync(join(SITE, path), "utf8")]);
}

/**
 * `src` with everything that is not shipped to a reader taken out.
 *
 * Comments first (`blankComments` does markup, block and whole-line `//`), then
 * `<script>` and `<style>`. Dropping the script block is what makes the rule
 * safe to run over a file rather than over a value: a trailing `//` comment
 * survives `blankComments` by design — `live-copy.mjs` says why — and a
 * `// 92 days — the old anchor` inside a component would fail a rule about
 * copy. Nothing is lost by it, because `site/AGENTS.md` §Copy already puts
 * every string JavaScript selects in `content.js`, where the walk above reaches
 * it; what is left in a component's script is code and imports.
 *
 * **Case-insensitive, and `\b` so `<scripted>` is not a `<script>`.** HTML tag
 * names are, whatever this tree happens to spell them today: a `<SCRIPT>` this
 * missed would leave a block of code in the text being scanned, which is a
 * rule reporting offences nobody wrote.
 */
function readerFacing(src) {
  return blankComments(src).replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, " ");
}

/**
 * The lone `—` is a NULL SENTINEL and not prose, so it survives this rule.
 *
 * `format.js` returns the bare string from eleven places when there is no
 * number to show, and it renders as a whole cell: `<span class="mono">—</span>`
 * in a table, `placeholder="—"` on an empty field. Six reach the page in each
 * language today. `verify_render_market.mjs` matches on `—` to recognise
 * one, so replacing it with a word is a change to that suite and not a
 * punctuation edit.
 *
 * The shape is what tells the two apart rather than a list of the places it
 * appears: a sentinel is the WHOLE of its text node or the WHOLE of its
 * attribute, and prose never is.
 */
const NULL_SENTINEL = /(>\s*—\s*<)|(["'`]\s*—\s*["'`])/g;

/** The offending sentence, whitespace collapsed, with room either side. */
function quote(text, at) {
  return text
    .slice(Math.max(0, at - 60), at + 60)
    .replace(/\s+/g, " ")
    .trim();
}

test("no em-dash reaches a reader, in either language", () => {
  // `AGENTS.md` §Writing: a dash attaching a reason to a claim reads as
  // machine-written, and the fix is the punctuation the sentence actually
  // wants. The rule had no test and 293 shipped lines had drifted past it.
  //
  // Three surfaces, because the copy is in three places and a rule over one of
  // them is a rule a new string walks around:
  //
  // 1. **The copy modules, walked as VALUES.** Everything JavaScript selects,
  //    interpolates or passes as an attribute (`site/AGENTS.md` §Copy), which
  //    is `COPY`, `SECTOR_HINTS`, the legal documents, the identity rows, the
  //    upstream licence reads and the funding sentences. A key added next month
  //    is covered without anyone touching this file, and a comment cannot
  //    satisfy it because a comment is not a value.
  // 2. **Every `.svelte` template under `src/`.** Long bilingual prose is
  //    inlined in its component as `.l-bg`/`.l-en` spans and is in no module's
  //    exports. A component added next month is walked because the directory
  //    is, rather than because somebody listed it.
  // 3. **The static entry shells.** `<title>`, the meta description and the
  //    Open Graph and Twitter copy are sentences no component renders and no
  //    `COPY` rule reaches — which is exactly how they kept an em-dash through
  //    a sweep of `src/`. This rule's subject is what a reader sees, and an
  //    unfurled link is a reader seeing it.
  const offenders = [];
  const check = (label, text) => {
    const live = text.replace(NULL_SENTINEL, " ");
    for (const m of live.matchAll(/—/g)) offenders.push(`${label}: …${quote(live, m.index)}…`);
  };

  for (const [name, module] of [
    ["content.js", contentModule],
    ["legal.js", legalModule],
    ["support.js", supportModule],
    ["price-names.js", { PRICE_NAMES }],
    ["payloads.js", { PAYLOADS }],
  ]) {
    for (const [path, value] of reachableStrings(module, name)) {
      if (value.trim() === "—") continue;
      if (value.includes("—")) offenders.push(`${path}: ${value}`);
    }
  }
  for (const [path, src] of svelteFiles()) check(path, readerFacing(src));
  for (const [path, src] of entryShells()) check(path, readerFacing(src));

  assert.deepEqual(
    offenders,
    [],
    "an em-dash reached shipped copy. Use the full stop, colon or comma the " +
      "sentence wants; where none fits it is two sentences (AGENTS.md §Writing). " +
      "The lone «—» null sentinel is allowed and is not what these are:\n  " +
      offenders.join("\n  ")
  );
});

// ---------------------------------------------------------------------------
// The Bulgarian is the original, not a translation of the English
// ---------------------------------------------------------------------------

/** Every module whose values a reader is served, as the em-dash rule walks them. */
const COPY_MODULES = [
  ["content.js", contentModule],
  ["legal.js", legalModule],
  ["support.js", supportModule],
  ["price-names.js", { PRICE_NAMES }],
  ["payloads.js", { PAYLOADS }],
];

test("neither language quotes with guillemets, nor with a straight quote in prose", () => {
  // Bulgarian quotes with „…“ and English with “…”. Guillemets belong to
  // neither, and seventeen reader-facing lines carried them — six inside the
  // privacy notice, which quoted a switch as «Помни числата ми» in one
  // paragraph and a promise as „не събираме нищо“ in the next. Nothing renders
  // wrong, which is how it lasted: a reader does not report mixed quotes, they
  // read the page as translated and trust the figures on it less.
  //
  // **`«` is the whole rule for the templates**, because it appears in no
  // Svelte expression and in no attribute, so a match there is prose. The
  // straight `"` is judged on the module values alone, where the string IS the
  // prose: a `.svelte` file carries `"bg"` in every second expression, and a
  // rule reporting those is one a contributor silences rather than reads.
  const offenders = [];
  for (const [name, module] of COPY_MODULES) {
    for (const [path, value] of reachableStrings(module, name)) {
      if (/[«»]/.test(value)) offenders.push(`${path}: ${value}`);
      // `HOME` is the module's CONFIG export — offline sentinels, defaults, and
      // notes on where a fallback figure was copied from — and no sentence in
      // it reaches a reader. Its one quoted run names an НСИ spreadsheet sheet
      // («"{year}trimes" sheets»), which is a token somebody types to find the
      // file rather than a phrase, and curling it would break the search.
      if (path.startsWith("content.js.HOME.")) continue;
      // Tags first: `href="…"` is markup, and the rule is about sentences.
      if (withoutTags(value).includes('"')) offenders.push(`${path}: ${value}`);
    }
  }
  const check = (label, text) => {
    for (const m of text.matchAll(/[«»]/g)) offenders.push(`${label}: …${quote(text, m.index)}…`);
  };
  for (const [path, src] of svelteFiles()) check(path, readerFacing(src));
  for (const [path, src] of entryShells()) check(path, readerFacing(src));

  assert.deepEqual(
    offenders,
    [],
    "shipped copy quoted with the wrong marks. Bulgarian takes „…“ and English " +
      "“…” (docs/writing-style.md §The Bulgarian tells). Guillemets are the " +
      "convention for quoting a Bulgarian string inside an English COMMENT, and " +
      "they stay there:\n  " +
      offenders.join("\n  ")
  );
});

/**
 * Words that are an English one wearing Cyrillic, and what this copy says instead.
 *
 * **Every entry is a word with a plain Bulgarian equivalent the copy already
 * uses**, which is what keeps the list short enough to stay switched on. A
 * denylist that argues with the writer gets deleted, so the bar for adding one
 * is not "an anglicism" but "always wrong HERE, with the replacement obvious" —
 * `дефинира`, `интегрира` and `специфичен` are ordinary Bulgarian and are
 * deliberately absent, and so is `се случва`, which `/market/` uses correctly
 * in «точно сега се случва нещо» while «сметката се случва в браузъра ти» would
 * be the calque. That one is a review note and reading aloud is what catches it.
 *
 * **No language detection is needed and none is done.** Every pattern is
 * Cyrillic, so an English string cannot match one, and the rule runs over all
 * reader-facing text without having to decide which side it is looking at.
 */
const CALQUES = [
  [/базиран/iu, "въз основа на, според"],
  [/адресира/iu, "решава, отговаря на"],
  [/имплементира/iu, "въвежда, прилага"],
  [/(?<!\p{L})опци[яи](?!\p{L})/iu, "възможност"],
  [/(?<!\p{L})локаци[яи](?!\p{L})/iu, "място"],
  [/релевант/iu, "съществен, подходящ"],
  [/консистент/iu, "последователен"],
  [/апликаци/iu, "приложение"],
  [/дедикира/iu, "отделен, специален"],
  [/таргет/iu, "цел"],
  [/мониторира/iu, "следи"],
  [/ъп(дейт|грейд)/iu, "обновяване, подобрение"],
  [/(Важно|Струва си|Следва|Заслужава)\s+(е\s+)?да\s+се\s+отбележи/iu, "the sentence itself"],
];

test("no Bulgarian string reaches a reader through English", () => {
  const offenders = [];
  const check = (label, text) => {
    for (const [pattern, instead] of CALQUES) {
      const hit = pattern.exec(text);
      if (hit) offenders.push(`${label}: «${hit[0]}» → ${instead}`);
    }
  };
  for (const [name, module] of COPY_MODULES)
    for (const [path, value] of reachableStrings(module, name)) check(path, value);
  for (const [path, src] of svelteFiles()) check(path, readerFacing(src));
  for (const [path, src] of entryShells()) check(path, readerFacing(src));

  assert.deepEqual(
    offenders,
    [],
    "a calque reached shipped copy. The Bulgarian is the original rather than a " +
      "translation of the English (docs/writing-style.md §The Bulgarian tells), " +
      "and each of these has a plain word this copy already uses:\n  " +
      offenders.join("\n  ")
  );
});

test("a short preposition takes its long form before its own consonant", () => {
  // «със земята», «във Варна»: the vowel is orthography rather than style, so
  // unlike the calques above it has no exception to argue over. «заедно с
  // земята» reads as a typo to every Bulgarian reader, and no other suite reads
  // the words of a sentence, only its punctuation and its figures.
  const SHORT = /(?<!\p{L})(?:[сС]\s+[сзСЗ]|[вВ]\s+[вфВФ])\p{L}*/gu;
  const offenders = [];
  const check = (label, text) => {
    for (const m of text.matchAll(SHORT))
      offenders.push(`${label}: «${m[0].replace(/\s+/g, " ")}»`);
  };
  for (const [name, module] of COPY_MODULES)
    for (const [path, value] of reachableStrings(module, name)) check(path, value);
  for (const [path, src] of svelteFiles()) check(path, readerFacing(src));
  for (const [path, src] of entryShells()) check(path, readerFacing(src));

  assert.deepEqual(
    offenders,
    [],
    "«с» and «в» take a vowel before a word that opens with their own consonant " +
      "(«със», «във»):\n  " +
      offenders.join("\n  ")
  );
});

test("no sentence gives the reader a gender", () => {
  // «си въвел», «Стигнал си», «си сигурен» agree with a man the app was never
  // told it is talking to. «си» beside an -л participle is the second person
  // in every Bulgarian sentence, which is what lets this run over all copy with
  // no exception list. «сам» is left to review: «сайтът го казва сам» is fine.
  const MASCULINE = new RegExp(
    "(?<!\\p{L})(?:си\\s+(?:не\\s+)?\\p{L}+л|\\p{L}+л\\s+си|" +
      "си\\s+(?:не\\s+)?(?:сигурен|готов|доволен|убеден|съгласен|длъжен))(?!\\p{L})",
    "giu"
  );
  const offenders = [];
  const check = (label, text) => {
    for (const m of text.matchAll(MASCULINE))
      offenders.push(`${label}: «${m[0].replace(/\s+/g, " ")}»`);
  };
  for (const [name, module] of COPY_MODULES)
    for (const [path, value] of reachableStrings(module, name)) check(path, value);
  for (const [path, src] of svelteFiles()) check(path, readerFacing(src));
  for (const [path, src] of entryShells()) check(path, readerFacing(src));

  assert.deepEqual(
    offenders,
    [],
    "a past participle or adjective that agrees with a male reader. Use a form " +
      "with no gender: the aorist with «ти» («ти въведе»), the present («въвеждаш»), " +
      "a passive («въведените числа») or a noun (docs/writing-style.md §Pro-drop):\n  " +
      offenders.join("\n  ")
  );
});

// ---------------------------------------------------------------------------
// Editorial rules: sentences that are commitments, not preferences
// ---------------------------------------------------------------------------

test("no COPY string frames a figure as concealed rather than uncomputed", () => {
  // docs/principles.md P11. "They intentionally don't show it" is a claim we
  // cannot source, and it is the difference between a civic tool and a
  // grievance.
  //
  // Over every bilingual entry rather than over the cards that happen to
  // discuss a missing figure today. A rule this one is scoped by hand covers
  // the keys somebody remembered: a string added to a card no list names is
  // guarded by none of them, and that failure does not go red, it goes ABSENT.
  // The tax wedge and the sector card are the two surfaces the wording is
  // likeliest to reach, and they are the two a hand list would have held.
  const banned =
    /(скрива|укрива|не искат да|нарочно не|deliberately (?:hides?|omits?)|do(?:es)? not want you to|intentionally (?:hides?|does not show))/i;
  const offenders = [];
  for (const [key, value] of bilingualEntries()) {
    for (const lang of ["bg", "en"]) {
      if (banned.test(value[lang] ?? "")) {
        offenders.push(`COPY.${key}.${lang}: ${value[lang]}`);
      }
    }
  }
  assert.deepEqual(
    offenders,
    [],
    `a figure is framed as suppression:\n  ${offenders.join("\n  ")}\n` +
      "docs/principles.md P11 — computable and uncomputed, or unpublished; never hidden."
  );
});

test("the unplaced-money copy describes and never advises", () => {
  // The row names what is left over, so that the basket is not asserting that
  // every euro of take-home belongs to one of thirteen groups. It does not tell
  // anyone what to do with the remainder: this is a calculator, not financial
  // advice, and the line between the two is the imperative mood.
  //
  // The control that states the share covers the same ground from the other
  // end — «харча ≈ 70%» and «30% остават извън кошницата» are one sentence cut
  // in half — so it is held to the same rule. A slider is where the pull is
  // strongest: an interface that watches a reader set money aside is one
  // sentence away from having an opinion about it.
  const ADVICE = [
    /\bспести\b/i,
    /\bинвестирай\b/i,
    /\bвложи\b/i,
    /\bshould (save|invest|put)\b/i,
    /\byou could invest\b/i,
    /\bconsider (saving|investing)\b/i,
  ];
  for (const key of [
    "leftK",
    "leftLeadNoHousing",
    "leftLeadWithHousing",
    "leftYear",
    "leftOverNoHousing",
    "leftOverWithHousing",
    "leftCash",
    "spendShareLeadNoHousing",
    "spendShareLeadWithHousing",
    "spendShareAria",
  ]) {
    const entry = COPY[key];
    assert.ok(entry, `COPY.${key} is gone — the unplaced-money row lost a line`);
    for (const lang of ["bg", "en"]) {
      for (const pattern of ADVICE) {
        assert.ok(
          !pattern.test(entry[lang]),
          `COPY.${key}.${lang} tells the reader what to do with their money: ` + `${entry[lang]}`
        );
      }
    }
  }
});

test("the no-housing unplaced-money copy never mentions housing by name", () => {
  // The leftover is `leftover / spendable`, and `spendable` is take-home
  // minus committed housing. A reader who never opted into housing sees
  // these two sentences — the «after housing» phrasing read as a lie to
  // them, so neither language may name housing here. The *WithHousing
  // variants render when `housingCost > 0` and are allowed (required, in
  // fact) to mention housing — that is the whole point of the split.
  // The Cyrillic regex uses an explicit non-letter lookbehind because
  // JavaScript's `\b` is ASCII-only — `\bжилищ` doesn't fire against
  // « за жилище».
  const cyrHousing = /(?<![а-яё])жилищ[а-яё]*/i;
  for (const key of ["leftLeadNoHousing", "leftOverNoHousing", "spendShareLeadNoHousing"]) {
    const entry = COPY[key];
    assert.ok(entry, `COPY.${key} is gone — the unplaced-money row lost a line`);
    assert.ok(!cyrHousing.test(entry.bg), `COPY.${key}.bg mentions housing: ${entry.bg}`);
    assert.ok(!/\bhous(e|ing)\b/i.test(entry.en), `COPY.${key}.en mentions housing: ${entry.en}`);
  }
});

test("the with-housing unplaced-money copy names the housing amount", () => {
  // The split exists so that, when `housingCost > 0`, the denominator is
  // spelled out instead of hidden. The two *WithHousing variants must use
  // the `{h}` placeholder that LeftoverRow fills with `calc.housingCost`,
  // and they must mention housing in both languages — the no-housing rule
  // above is silent about them on purpose.
  const cyrHousing = /(?<![а-яё])жилищ[а-яё]*/i;
  for (const key of ["leftLeadWithHousing", "leftOverWithHousing", "spendShareLeadWithHousing"]) {
    const entry = COPY[key];
    assert.ok(entry, `COPY.${key} is gone — the unplaced-money row lost a line`);
    assert.ok(
      entry.bg.includes("{h}") && entry.en.includes("{h}"),
      `COPY.${key} lost its {h} placeholder — LeftoverRow fills it with the housing amount`
    );
    assert.ok(
      cyrHousing.test(entry.bg),
      `COPY.${key}.bg must name housing when housing is in the base: ${entry.bg}`
    );
    assert.ok(
      /\bhous(e|ing)\b/i.test(entry.en),
      `COPY.${key}.en must name housing when housing is in the base: ${entry.en}`
    );
  }
});

test("LeftoverRow picks the housing variant by `calc.housingCost`", () => {
  // The component is the only place that decides which copy renders, and a
  // reader who has typed a mortgage or rent (housingCost > 0) must NOT see
  // the no-housing variant — that is the bug this whole branch exists to
  // prevent. The template-safety scanner accepts the ternary form
  // (`cond ? COPY.a : COPY.b`) but rejects dynamic-key access
  // (`COPY[cond ? "a" : "b"]`); the test pins every `{@html}` substitution
  // call individually so a single regression on either BG or EN trips it.
  // It reads the component file directly — searching SOURCES would match
  // this test's own regex string and pass trivially.
  const componentSrc = readFileSync(join(SRC, "components", "LeftoverRow.svelte"), "utf8");
  // Each `{@html t(...)}` invocation in the component that touches a
  // housing-variant key must use the ternary form. Four such lines exist
  // today: BG lead, EN lead, BG over, EN over.
  const lines = componentSrc
    .split("\n")
    .filter(
      (line) => line.includes("{@html") && (line.includes("leftLead") || line.includes("leftOver"))
    );
  assert.equal(
    lines.length,
    4,
    `LeftoverRow must have exactly 4 {@html} substitution lines for the housing variants, found ${lines.length}`
  );
  for (const line of lines) {
    assert.match(
      line,
      /\?\s*COPY\.(leftLeadWithHousing|leftOverWithHousing)\s*:\s*COPY\.(leftLeadNoHousing|leftOverNoHousing)/,
      `LeftoverRow housing-variant line must use the template-safety-approved ternary form, not \`COPY[key]\`: ${line.trim()}`
    );
  }
  assert.ok(
    /housingCost\s*>\s*0/.test(componentSrc),
    "LeftoverRow does not gate the variant on calc.housingCost > 0"
  );
});

test("LeftoverRow picks the cash sentence by the direction of the rate", () => {
  // «губят стойност» and «с €{e} по-малко» are true only while prices rise,
  // and the rate is a published figure free to go below zero. The sentence is
  // picked from a table by `divisionRateState`, the same dead band the strip's
  // fastest-group caption uses; a template reaching for COPY.leftCash by name
  // is the fixed direction coming back.
  const src = readFileSync(join(SRC, "components", "LeftoverRow.svelte"), "utf8");
  assert.match(
    src,
    /CASH_K\s*=\s*\{\s*up:\s*COPY\.leftCash,\s*down:\s*COPY\.leftCashDown,\s*flat:\s*COPY\.leftCashFlat\s*\}/,
    "LeftoverRow no longer maps the three rate states to their three sentences"
  );
  assert.match(
    src,
    /cashState\s*=\s*\$derived\(divisionRateState\(calc\.leftoverCash\.ratePct\)\)/
  );
  assert.doesNotMatch(
    src,
    /t\(COPY\.leftCash\b/,
    "a template names the rising-prices sentence directly"
  );
});

test("BasketEditor picks the spend-share variant by `calc.housingCost`", () => {
  // The same rule as the row above, one card earlier and one number wider: the
  // control's label is the reader's own claim about a base the app chose, and
  // `spendable` is their net pay MINUS any rent or mortgage. Show the
  // no-housing wording to someone paying €450 of rent and the sentence claims
  // they spend a share of €1,500 while every figure under it is carved out of
  // €1,050 — a false sentence over correct arithmetic, which no other suite in
  // this repository can see. Read off the component rather than SOURCES, which
  // would match this test's own regex and pass on nothing.
  const src = readFileSync(join(SRC, "components", "BasketEditor.svelte"), "utf8");
  const lines = src.split("\n").filter((line) => line.includes("spendShareLead"));
  assert.equal(
    lines.length,
    2,
    `BasketEditor must pick the spend-share variant on exactly 2 lines (BG and EN), found ${lines.length}`
  );
  for (const line of lines) {
    assert.match(
      line,
      /\?\s*COPY\.spendShareLeadWithHousing\s*:\s*COPY\.spendShareLeadNoHousing/,
      `the spend-share label must use the template-safety-approved ternary form: ${line.trim()}`
    );
  }
  assert.ok(
    /hasHousing = \$derived\(calc\.housingCost > 0\)/.test(src),
    "BasketEditor does not gate the spend-share variant on calc.housingCost > 0"
  );
});

test("the euro tally states what was entered, it does not ask for more", () => {
  // In € mode the tally is a statement of what the reader placed against what
  // they have. An earlier wording read as an instruction to fill the basket,
  // which turned a description into a task.
  for (const lang of ["bg", "en"]) {
    const tally = COPY.modeEurTally[lang];
    assert.ok(
      tally.includes("{a}") && tally.includes("{s}"),
      `COPY.modeEurTally.${lang} lost a figure`
    );
    for (const imperative of [
      /\bразпредели\b/i,
      /\bдобави\b/i,
      /\ballocate the rest\b/i,
      /\bfill in\b/i,
    ]) {
      assert.ok(!imperative.test(tally), `COPY.modeEurTally.${lang} instructs: ${tally}`);
    }
  }
});

test("the salary default is never called a median", () => {
  // The prefilled salary is an illustrative round number. Calling it a median
  // — or an average — would attach a statistical claim to a placeholder, and
  // the page has a real median beside it on the comparator card.
  for (const key of ["salaryK", "salaryHint"]) {
    const entry = COPY[key];
    if (!entry) continue;
    for (const lang of ["bg", "en"]) {
      for (const claim of [/\bмедиан/i, /\bmedian\b/i]) {
        assert.ok(
          !claim.test(entry[lang]),
          `COPY.${key}.${lang} describes the default salary as a median: ${entry[lang]}`
        );
      }
    }
  }
});

test("every euro amount in the carve-out copy carries its unit", () => {
  // The EN carve-out lines once read "a {mort}/mo mortgage" — a bare number on
  // a page where every other figure carries its currency, while the BG side
  // said «{mort} €/мес».
  for (const key of ["basketCarved", "rentCarved", "housingCarved"]) {
    const entry = COPY[key];
    assert.ok(entry, `COPY.${key} is gone`);
    for (const lang of ["bg", "en"]) {
      for (const [, placeholder] of entry[lang].matchAll(/\{(mort|rent|total)\}/g)) {
        const around = entry[lang].slice(
          Math.max(0, entry[lang].indexOf(`{${placeholder}}`) - 6),
          entry[lang].indexOf(`{${placeholder}}`) + placeholder.length + 12
        );
        assert.ok(
          around.includes("€"),
          `COPY.${key}.${lang} prints {${placeholder}} without a currency ` +
            `beside it: …${around}…`
        );
      }
    }
  }
});

test("the both-housing carve-out names the combined figure", () => {
  // Rent and a mortgage payment can be live at once — somebody renting while
  // pricing a home is who the home block is for. Two sentences there each say
  // the € column is the remainder after their own payment and neither names
  // the other, so the reader is left choosing between three bases and only the
  // sum is right. This is what makes the sum expressible in the sentence.
  for (const lang of ["bg", "en"]) {
    const line = COPY.housingCarved[lang];
    for (const slot of ["{rent}", "{mort}", "{total}"]) {
      assert.ok(line.includes(slot), `COPY.housingCarved.${lang} has no ${slot} slot: ${line}`);
    }
    // The two components say the € column is what is left after BOTH of them,
    // in one clause. A sentence that keeps the singular has kept the ambiguity
    // and only added a number to it.
    assert.ok(
      /(след тях|after them)/.test(line),
      `COPY.housingCarved.${lang} still names one payment's remainder: ${line}`
    );
  }
});

// ---------------------------------------------------------------------------
// Everything below asserts on a SENTENCE. A formula can be perfectly correct
// while the words around it are false, and no behaviour test can see that —
// which is why these are worth keeping at all. They read `COPY` as an object
// rather than regexing `key: { bg: "…" }` out of a JavaScript file, so a
// string carrying a brace, a nested quote or a template literal cannot defeat
// them.
//
// Where a rule is really "this claim must not appear", it is a regex over the
// imported string. Where it is "this claim must appear", it names the key.
// ---------------------------------------------------------------------------

/** The explainer band on its own — it is one component, so no slicing. */
const EXPLAINER = blankComments(
  readFileSync(join(SRC, "components", "ExplainerBand.svelte"), "utf8")
);

/** The BG and EN strings of a COPY key, asserting both exist. */
function pair(key) {
  const entry = COPY[key];
  assert.ok(entry, `COPY.${key} is gone from content.js`);
  assert.ok(entry.bg && entry.en, `COPY.${key} is empty in one language`);
  return [entry.bg, entry.en];
}

// --- the tax wedge ---------------------------------------------------------

const WEDGE_KEYS = [
  "wedgeK",
  "wedgeUnder",
  "wedgeOver",
  "wedgeNone",
  "wedgeWhy",
  "wedgeAxisEff",
  "wedgeAxisMar",
  "wedgeAxisCap",
];

test("the wedge copy says the rate FALLS at the ceiling", () => {
  // The claim is directional, and inverting it needs no number to change.
  // Above the insurance ceiling the marginal rate drops from 22.402% to 10%:
  // "the rate on your next euro falls above the ceiling" is the entire point of
  // the figure, and a copy edit could reverse it with every arithmetic test
  // still green.
  const [bgWhy, enWhy] = pair("wedgeWhy");
  assert.ok(
    bgWhy.includes("пада"),
    "the BG explainer no longer says the rate FALLS above the ceiling — that direction IS the finding"
  );
  assert.match(
    enWhy,
    /\bfalls\b/,
    "the EN explainer no longer says the rate FALLS above the ceiling"
  );
  for (const text of [bgWhy, enWhy]) {
    assert.ok(
      !/\b(расте|rises|increases)\b/.test(text),
      `the wedge explainer says the rate RISES above the ceiling: ${text}`
    );
  }
});

test("the only percentage hardcoded in the wedge copy is the published flat rate", () => {
  // Every other figure the card shows is computed from payroll.json. A literal
  // that is not the flat tax rate is a number the next legislative change moves
  // while the sentence keeps asserting it.
  const payroll = published("payroll");
  if (!payroll) return;
  const rate = payroll.income_tax_rate * 100;
  const allowed = new Set([String(rate), rate.toFixed(0), rate.toFixed(1)]);

  let seenAnywhere = false;
  for (const key of WEDGE_KEYS) {
    for (const text of pair(key)) {
      for (const [, literal] of text.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)) {
        const normalised = literal.replace(",", ".");
        assert.ok(
          allowed.has(normalised) || allowed.has(String(Number(normalised))),
          `COPY.${key} hardcodes ${literal}% — payroll.json publishes ${rate}%, and ` +
            "the flat rate is the only percentage that may be written into this copy. " +
            "Everything else follows the payload."
        );
        seenAnywhere = true;
      }
    }
  }
  assert.ok(
    seenAnywhere,
    "no wedge sentence quotes the flat rate at all any more — the contrast between " +
      "the flat tax and the non-flat burden is the whole figure"
  );
});

// --- the pocket row and the stand-still target -----------------------------

test("only the exactly-cancelling pocket verdict claims to be exact", () => {
  // «точно» / "exactly" is reserved for `pocket === 0`. The near-miss verdicts
  // are shown for a RANGE of values, so claiming exactness there is false for
  // almost every reader who sees it.
  for (const key of ["pocketNearUp", "pocketNearDn"]) {
    const [bg, en] = pair(key);
    for (const [text, word] of [
      [bg.toLowerCase(), "точно"],
      [en.toLowerCase(), "exactly"],
    ]) {
      assert.ok(
        !text.includes(word),
        `COPY.${key} claims to be "${word}", but it is shown for a range of ` +
          "values rather than for a cancelling one"
      );
    }
  }
});

test("the stand-still ask answers in euro, and repeats no figure above it", () => {
  // The row already prints «Нето: +3,0% · цените ти: +5,6%» two lines up.
  // A target of «+5,6%, точно колкото се вдигнаха цените ти» under it is π
  // written out again: nothing a reader learns, and nothing they can act on,
  // because a raise is asked for in bruto and nobody negotiates a percentage
  // of their own basket. So this sentence carries euro slots and no rate slot.
  //
  // It also names no rise, which is what lets ONE sentence serve a falling
  // basket: several published groups have negative annual rates, and a reader
  // whose pay was cut by more than their prices fell is behind with π ≤ 0.
  for (const key of ["standStillTxt", "standStillTxtHousehold"]) {
    const [bg, en] = pair(key);
    for (const [text, lang] of [
      [bg, "bg"],
      [en, "en"],
    ]) {
      assert.ok(
        !/\{(r|rr|pct|pi)\}/.test(text),
        `COPY.${key}.${lang} carries a percentage slot: the row above it already ` +
          "prints both rates, and a target restating one is not a second finding"
      );
      assert.ok(
        /€\{n\}/.test(text) && /€\{g\}/.test(text) && /€\{d\}/.test(text),
        `COPY.${key}.${lang} no longer states the ask in euro, in hand and on the contract`
      );
      assert.ok(
        !text.includes("%"),
        `COPY.${key}.${lang} states a percentage, which is what this row stopped doing`
      );
    }
    assert.ok(
      !bg.includes("вдигнаха"),
      `COPY.${key}.bg says prices rose, and the row renders for a falling basket too`
    );
  }
});

// --- claims about our own numbers ------------------------------------------

test("the one-year projection names itself an assumption", () => {
  // docs/principles.md P5 — a projection may not wear a measurement's voice. `leftCash`
  // runs the last twelve months' rate forward over the next twelve, and it is
  // rendered in the same card as figures taken verbatim from Eurostat.
  const [bg, en] = pair("leftAssume");
  assert.ok(bg.includes("допускане"), "the BG caveat does not name itself an assumption");
  assert.ok(/assumption/i.test(en), "the EN caveat does not name itself an assumption");
});

test("a hand-made preset says so where its number is read", () => {
  // The four illustrative baskets yield headline figures (4.0%–6.3%) in the
  // same voice as the Eurostat ones. The hint by the chips is 400px from the
  // result, and a derived figure inherits the obligation to name its source
  // (docs/principles.md P3). The "official" basket is real published data and must NOT
  // be labelled as one of our illustrations.
  pair("presetActive");

  const map = /PRESET_LABEL_KEY = \{([\s\S]*?)\};/.exec(LIVE_SOURCES);
  assert.ok(map, "PRESET_LABEL_KEY is gone");
  assert.ok(
    !map[1].includes("official"),
    "the official basket is published Eurostat data and must not be labelled as one of our illustrations"
  );
  for (const preset of ["driver", "family", "noCar", "pensioner"]) {
    assert.ok(map[1].includes(preset), `${preset} is no longer caveated`);
  }
});

test("a ready-made basket names a basket, never the reader", () => {
  // Five mutually-cancelling buttons phrased in the first person — «карам кола
  // всеки ден», «пенсионер съм» — are a persona picker, and a persona picker
  // asks which one of these five people you are. A reader answering that
  // question concludes the calculator cannot hold a man who drives to work AND
  // feeds a family, because his row only lets one of them be true: the app
  // then looks like it holds five lives, none of them his. The thirteen
  // sliders are where a mixed life is described, so a chip may name a basket
  // and may not make a claim about the person reading it.
  // `\b` is ASCII-only in JavaScript — a Cyrillic letter is a non-word
  // character to it, so `/\bкарам\b/` matches nothing at all and the rule
  // would pass on every string it exists to catch. The BG side delimits with
  // lookarounds over the alphabet instead.
  const FIRST_PERSON = {
    bg: /(?<![а-яА-Я])(съм|карам|храня|нямам|имам|живея)(?![а-яА-Я])/i,
    en: /\b(I|I'm|my|me)\b/,
  };
  for (const key of [
    "presetOfficial",
    "presetDriver",
    "presetFamily",
    "presetNoCar",
    "presetPensioner",
  ]) {
    const [bg, en] = pair(key);
    assert.ok(!FIRST_PERSON.bg.test(bg), `COPY.${key}.bg speaks as the reader: "${bg}"`);
    assert.ok(!FIRST_PERSON.en.test(en), `COPY.${key}.en speaks as the reader: "${en}"`);
  }

  // The row's own line carries the provenance, because four of the five
  // baskets are invented and the number they produce is read in the same voice
  // as a Eurostat figure (docs/principles.md P3, P7). It has to say which one
  // is not ours by naming who published it.
  const [hintBg, hintEn] = pair("presetsHint");
  assert.match(
    hintBg,
    /Евростат/,
    "the BG line by the chips does not say whose the real basket is"
  );
  assert.match(
    hintEn,
    /Eurostat/,
    "the EN line by the chips does not say whose the real basket is"
  );
});

test("the over-budget line describes rather than advises", () => {
  // docs/principles.md P6 — we state the gap; the reader draws the conclusion. The
  // `maxAffordPrice` line directly below already says the honest version, with
  // a number in it.
  for (const advice of ["нужен е по-малък дом", "you need a smaller home"]) {
    assert.ok(
      !LIVE_SOURCES.includes(advice),
      `prescriptive copy is back on a live template line: ${advice}`
    );
  }
});

test("no surface says Eurostat build Bulgaria's index, and the explainer credits НСИ with the prices", () => {
  // Two halves of one chain, and the rule used to cover only the first. НСИ
  // collect the prices AND compile the Bulgarian index; Eurostat set the
  // method, check it was followed, produce the European aggregates and
  // disseminate. `prc_hicp_esms`, read 2026-08-13: "National HICPs are produced
  // by National Statistical Institutes (NSIs), while European aggregates (EU,
  // EA and EEA) are produced by Eurostat."
  //
  // Asserting only the collecting half left «Евростат ги сглобява» standing on
  // two surfaces — /how/ §инфлацията and the explainer band — because a page
  // can credit НСИ with the prices in one clause and hand Eurostat the
  // compilation in the next, which is exactly what both did. So the second
  // assertion bans the construction rather than requiring a phrasing: a verb
  // putting Eurostat in charge of assembling, computing or compiling the index.
  // Naming the phrasings that make the claim needs no exception list, where a
  // co-occurrence rule over «Евростат» and «индекс» would fire on every honest
  // sentence about who publishes what.
  assert.ok(
    LIVE_SOURCES.includes("ги събира всеки месец НСИ"),
    "the BG explainer no longer says НСИ collects the prices"
  );
  assert.ok(
    LIVE_SOURCES.includes("collected every month by NSI"),
    "the EN explainer no longer says NSI collects the prices"
  );
  const compiledByEurostat = [
    "Евростат ги сглобява",
    "Евростат го сглобява",
    "който ги сглобява",
    "Евростат ги изчислява",
    "Eurostat assembles them",
    "Eurostat compiles",
    "which assembles them",
  ];
  for (const claim of compiledByEurostat) {
    assert.ok(
      !LIVE_SOURCES.includes(claim),
      `a live surface hands Eurostat the compilation of Bulgaria's own index: ${claim}`
    );
  }
});

test("the €/m² caption says which date it is showing", () => {
  // имот.bg stamps its own page with a publication date, and the payload
  // carries the date we fetched it. They are different facts, and printing
  // whichever one happens to exist — unqualified — tells the reader a precision
  // the figure does not have.
  assert.ok(
    !LIVE_SOURCES.includes("cityPricePageDate || cityPriceAsOf"),
    "the €/m² caption prints whichever date it has, unqualified"
  );
  assert.ok(LIVE_SOURCES.includes("cityPriceDated"), "the qualified date derivation is gone");
});

test("the modelled pay band says it is modelled", () => {
  // The middle-60% band is interpolated from the ladder; the median beside it
  // is surveyed. Presenting them in one voice makes an interpolation look like
  // a measurement.
  const [bg, en] = pair("statMedianSubModelled");
  assert.ok(bg.length > 3 && en.length > 3, "the modelled caveat is empty");
});

test("no strip source caption is pinned to English", () => {
  // Three strip cards rendered `COPY.srcEurostat.en`, so a Bulgarian reader got
  // an English agency name in the middle of a Bulgarian page.
  const withoutFallback = LIVE_SOURCES.replaceAll("?? COPY.srcEurostat.en}", "");
  assert.ok(
    !withoutFallback.includes("COPY.srcEurostat.en}"),
    "a strip caption still hardcodes the English agency name"
  );
});

// --- the explainer band and the savings drawer -----------------------------

/** The results drawer's markup, comments blanked. */
function drawerBlock() {
  const src = readFileSync(join(SRC, "components", "MethodDrawer.svelte"), "utf8");
  return src.slice(src.indexOf("</script>")).replace(/<!--[\s\S]*?-->/g, " ");
}

/** The `Спестеното.` item of the drawer — the savings explanation. */
function savingsItem() {
  const m = /<b>Спестеното\.<\/b>[\s\S]*?<\/li>/.exec(drawerBlock());
  assert.ok(m, "the savings drawer item is gone");
  return m[0];
}

test("the explainer names both HICP and the national CPI, and says why they differ", () => {
  // vyarno.bg shows Eurostat's harmonised HICP; НСИ publishes a national CPI
  // (ИПЦ) computed slightly differently, and for the same month the two differ
  // by a decimal or two. A reader who saw НСИ's number in the press would
  // otherwise conclude one of them is lying.
  const band = EXPLAINER;
  assert.ok(band.includes("explain-band"), "the explain-band section is gone");

  assert.ok(
    band.includes("HICP") && band.includes("CPI"),
    "the English explainer no longer names both HICP and the national CPI"
  );
  assert.ok(
    band.includes("ХИПЦ") && band.includes("ИПЦ"),
    "the Bulgarian explainer no longer names both ХИПЦ (harmonised) and ИПЦ (national)"
  );
  assert.ok(
    band.includes("harmonised") && band.includes("national"),
    "the note drops the acronyms without explaining that the difference is " +
      "method (EU-harmonised vs national), not error"
  );
});

test("the explainer writes no live figure into its prose", () => {
  // A headline-vs-basket section titled «А защо 5,2% и 5,4% не са едно и също
  // число?», quoting both figures in the body, is right on the day it is typed
  // and wrong a month later: the strip says one thing, the paragraph
  // explaining the strip says another, and the reader cannot tell which is
  // stale. Nothing recomputes prose, so this is the check.
  //
  // Scoped to the CURRENTLY published headline: banning every percentage would
  // ban the section's worked examples ("food rose 8%"), which carry no
  // freshness claim and are what make it readable.
  const headline = published("hicp_headline");
  if (!headline) return;
  const rate = headline.headline_rate_pct;
  const band = EXPLAINER;
  assert.ok(band.includes("explain-band"), "the explain-band section is gone");

  for (const literal of [`${rate}%`, `${rate}%`.replace(".", ",")]) {
    assert.ok(
      !band.includes(literal),
      `the explainer writes ${literal} into its prose. That is today's published ` +
        "all-items rate, and the copy will keep asserting it after the next " +
        "refresh moves it. Point at where the figure is rendered instead of " +
        "restating it."
    );
  }
});

test("the explainer accounts for the headline-versus-basket gap", () => {
  // Σ(w·r) over the published divisions runs about 0.16 pp above Eurostat's
  // all-items headline, because HICP re-weights the basket every January and a
  // 12-month window crosses that link. The explainer must not state the
  // opposite — "the only difference is the basket, not the time" — which reads
  // as an arithmetic error on the one page whose whole promise is that the
  // maths adds up (docs/README.md §"Who this is for", property 3: where two
  // numbers differ, show
  // both AND why).
  const band = EXPLAINER.toLowerCase();
  assert.ok(
    !band.includes("разликата е само кошницата"),
    "the explainer still claims the basket is the ONLY difference between the " +
      "headline and the sum of the divisions — it is not"
  );
  for (const needle of ["януари", "тегл", "january", "weight"]) {
    assert.ok(
      band.includes(needle),
      `the explainer never mentions "${needle}" — the annual re-weighting is the ` +
        "reason the two figures differ, and a non-economist cannot be expected " +
        "to infer it"
    );
  }
});

test("the explainer's 'same month' reassurance follows the months it is about", () => {
  // The paragraph answering "why is my number different from the official one"
  // closes by telling the reader the two are at least comparable, and what
  // makes them comparable is being the same month. Eurostat's flash publishes
  // the all-items rate about two weeks ahead of the per-group figures, so for
  // that fortnight they are not — and a flat "both are for the same latest
  // month" is then false in the one paragraph a doubting reader opened to
  // check. Static copy cannot be right in both states, so the claim branches.
  const band = EXPLAINER;
  assert.ok(band.includes("explain-band"), "the explain-band section is gone");
  for (const claim of ["explainSameMonth", "explainSplitMonth"]) {
    assert.ok(band.includes(claim), `the explainer no longer renders COPY.${claim}`);
  }
  assert.equal(
    band.split("monthsSplit").length - 1 >= 3,
    true,
    "the months claim must branch in BOTH language spans, not just one — a hardcoded " +
      "sentence in the other renders the wrong month for every reader of that language"
  );
  for (const hardcoded of [
    "И двете са за един и същ най-нов месец",
    "Both are for the same latest month",
  ]) {
    assert.ok(
      !band.includes(hardcoded),
      `"${hardcoded}" is written into the explainer as a literal — it is a claim about ` +
        "two months that can be false, so it belongs behind the branch"
    );
  }
});

/**
 * The published-method block, per language, from `</summary>` onwards.
 *
 * The summary carries an `.l-bg`/`.l-en` pair of its own, so the split has to
 * start after it or the Bulgarian half is the label and nothing else. Nothing
 * inside either span is a `<span>`, which is what makes splitting on the class
 * enough.
 */
function methodSpans() {
  const at = EXPLAINER.indexOf('<details class="fx">');
  assert.ok(at > 0, "the published-method block is gone from the explainer");
  const body = EXPLAINER.slice(at);
  const fx = body.slice(body.indexOf("</summary>"), body.indexOf("</details>"));
  const bg = fx.indexOf('class="l-bg"');
  const en = fx.indexOf('class="l-en"');
  assert.ok(bg > 0 && en > bg, "the method block no longer ships both languages");
  return { bg: fx.slice(bg, en), en: fx.slice(en) };
}

test("every formula in the published method is read out loud first, in both languages", () => {
  // docs/principles.md §"Publish the method" is met by publishing the algebra;
  // it is not met by publishing algebra a reader cannot enter. The block is
  // for whoever wants to re-derive a figure by hand, and that is a wider set of
  // people than those who read Σ notation fluently — dropped straight into
  // `π = Σ (wᵢ ÷ Σw) × rᵢ`, someone who could have followed "each group's rise,
  // weighted by your share, added up" leaves instead, and the method is
  // published at them rather than to them.
  //
  // So: every `<b>` label in either language span is followed by prose before
  // its first `<code>`. Counted per span, because a gloss written in one
  // language is a blank promise in the other — `.l-bg`/`.l-en` are both in the
  // DOM and one of them is what the reader sees.
  const spans = methodSpans();
  for (const [lang, span] of Object.entries(spans)) {
    // `<b\s*>` rather than `<b>`: Prettier breaks a long line between the tag
    // name and its `>`, and a test that goes red on a formatter run teaches
    // contributors to edit the test.
    const labels = [...span.matchAll(/<b\s*>([\s\S]*?)<\/b\s*>([\s\S]*?)(?=<code|<b\s*>|$)/g)];
    assert.equal(
      labels.length,
      4,
      `the ${lang} method block labels ${labels.length} figures, expected 4 — ` +
        "one per figure on the results card"
    );
    for (const [, label, gloss] of labels) {
      const prose = gloss
        .replace(/<[^>]*>/g, " ")
        .replace(/\{[^}]*\}/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      assert.ok(
        prose.length >= 40,
        `"${label.trim()}" in the ${lang} method block carries ${prose.length} ` +
          "characters between its heading and its formula. A figure whose algebra " +
          "is the first thing under its name is published to the readers who " +
          "needed it least; say what the formula does, then show it."
      );
    }
  }
});

test("the savings copy does not call our reconstruction the official figure", () => {
  // The savings card deflates by Σw·(Iᵢ(now)/Iᵢ(2020) − 1) at Eurostat's current
  // weights — about 41.8% today. Eurostat's own chain-linked all-items index
  // over the same span is about 39.9%. Describing ours as «общото официално
  // поскъпване за страната» claims the second while computing the first: it is
  // built from official figures but it is not an official figure, and the page
  // already has an honest name for exactly this construction. docs/site.md
  // §"A correct formula fed the wrong number" rule 4 — the arithmetic can be
  // right while the sentence around it is false.
  const block = savingsItem();
  for (const banned of [
    "общото официално поскъпване за страната",
    "the country's overall official price rise",
    "official rise since 2020",
    "официално поскъпване от 2020",
  ]) {
    assert.ok(
      !block.includes(banned),
      `the savings copy calls our weighted reconstruction "${banned}". It is ` +
        "~1.9 pp from Eurostat's published all-items cumulative; name it for what it is."
    );
  }
  for (const required of ["средната кошница за България", "the average Bulgarian basket"]) {
    assert.ok(
      block.replace(/\s+/g, " ").includes(required),
      `the savings copy no longer says which basket it deflates by ("${required}" missing)`
    );
  }
});

test("the savings copy follows the basis it actually used", () => {
  // `savingsSince2020` returns `basis`, and the fallback — rebuilding from the
  // divisions — is a legitimate but different number. Static copy would
  // reintroduce exactly the mislabelling above, silently, and only for the
  // readers whose fetch failed.
  const block = savingsItem();
  const branches = block.split('cashEroded.basis === "all_items"').length - 1;
  assert.ok(branches >= 2, "the savings prose must branch on the basis used, in both languages");
  for (const claim of ["общия ценови индекс на Евростат", "Eurostat's all-items price index"]) {
    assert.ok(block.includes(claim), `"${claim}" is gone from the savings copy`);
  }
  for (const hedge of ["не се зареди", "didn't load"]) {
    assert.ok(block.includes(hedge), `the fallback branch does not say it is one ("${hedge}")`);
  }
});

test("the payslip names every row in both languages", () => {
  // A half-translated breakdown is a breakdown nobody can check: the whole
  // point of opening it is to read it against a payslip, and a Bulgarian
  // payslip is read in Bulgarian. Every arithmetic test in
  // verify_net_salary.mjs stays green with an untranslated row on screen.
  const keys = [
    "payslipOpen",
    "payslipGross",
    "payslipBase",
    "payslipCap",
    "payslipPension",
    "payslipPension2",
    "payslipSickness",
    "payslipUnemp",
    "payslipHealth",
    "payslipInsurance",
    "payslipTaxable",
    "payslipTax",
    "payslipDeduct",
    "payslipNet",
    "payslipSource",
  ];
  for (const key of keys) pair(key);
  // The ceiling row and the provenance line are substitution strings. A missing
  // placeholder renders the literal; a render site that stopped going through
  // `t()` would ship the braces verbatim.
  for (const [key, token] of [
    ["payslipCap", "{cap}"],
    ["payslipSource", "{year}"],
  ]) {
    const [bg, en] = pair(key);
    assert.ok(
      bg.includes(token) && en.includes(token),
      `COPY.${key} lost its ${token} placeholder`
    );
  }
});

test("the percentile sentence is phrased from the bottom, never as a top rank", () => {
  // `percentile()` returns a position FROM THE BOTTOM. "Top 63%" for a
  // below-median income reads as an achievement and is false — and the
  // arithmetic can be perfectly correct while the words invert it. The marker's
  // wiring is held in verify_wiring.mjs; this is the sentence.
  const [bg, en] = pair("pctTopTxt");
  assert.ok(
    bg.toLowerCase().includes("изпреварваш"),
    `COPY.pctTopTxt.bg must phrase the rank from the bottom; got: ${bg}`
  );
  assert.ok(
    en.toLowerCase().includes("ahead of"),
    `COPY.pctTopTxt.en must phrase the rank from the bottom; got: ${en}`
  );
  assert.ok(
    !bg.toLowerCase().includes("топ"),
    `COPY.pctTopTxt.bg uses the inverted framing: ${bg}`
  );
  assert.ok(
    !en.toLowerCase().includes("top "),
    `COPY.pctTopTxt.en uses the inverted framing: ${en}`
  );
});

test("the percentile caveat says the rank is the country's, not the reader's област", () => {
  // Both halves of this ladder are national — Eurostat's spread and НСИ's
  // all-activities average — and the card sits three cards below a picker that
  // moves other figures by област. A reader who has just said where they live
  // reads every rank on the page as local unless told otherwise, and in
  // Благоевград, whose average is half София's, that reading is out by tens of
  // percentile points.
  //
  // Two halves, and the second is the one that costs something. Saying the
  // survey is national was always here; saying the RANK does not follow the
  // reader's област is what the setting made necessary, and it cannot be
  // fixed by wording — nobody publishes a pay distribution below the national
  // level for Bulgaria at any vintage, so the limit is named rather than
  // hidden (P11).
  //
  // And it may not name София, which is the shape the mistake takes: a
  // sentence about the capital was true while the level was the capital's and
  // is now wrong for everybody.
  const [bg, en] = pair("pctCaveat");
  assert.ok(
    /цялата страна|за страната|национал/i.test(bg),
    `COPY.pctCaveat.bg does not say the comparison covers the whole country: ${bg}`
  );
  assert.ok(
    /whole country|for the country|national/i.test(en),
    `COPY.pctCaveat.en does not say the comparison covers the whole country: ${en}`
  );
  assert.ok(
    /област/i.test(bg),
    `COPY.pctCaveat.bg does not say the rank ignores the reader's област: ${bg}`
  );
  assert.ok(
    /oblast/i.test(en),
    `COPY.pctCaveat.en does not say the rank ignores the reader's oblast: ${en}`
  );
  for (const [lang, text] of [
    ["bg", bg],
    ["en", en],
  ]) {
    assert.ok(
      !/(София|Sofia)/.test(text),
      `COPY.pctCaveat.${lang} names София, but the ladder is anchored on НСИ's ` +
        `national average and ranks a reader anywhere in the country: ${text}`
    );
  }
});

// ---------------------------------------------------------------------------
// The share surfaces — docs/principles.md P2 and P9
// ---------------------------------------------------------------------------

/**
 * A currency on a share surface, and nothing that merely contains one.
 *
 * The lookarounds are load-bearing rather than fussy. `\b` in JavaScript is
 * defined over `[A-Za-z0-9_]`, so it does nothing useful either side of
 * Cyrillic — and a plain substring test flags «Евростат» for containing
 * «евро» and "Eurostat" for containing "Eur". Both belong on the card: P9
 * requires the publisher's name on a format that cannot carry a link, so a
 * check that forbids naming the source would push the card into breaking the
 * principle beside the one it enforces.
 */
const CURRENCY = /€|(?<!\p{L})(EUR|евро|лв)(?!\p{L})/iu;

/**
 * Second person, in either language — «твоята кошница» addressed to a stranger.
 *
 * `\p{L}*` and not `\w*` for the stem endings. `\w` is `[A-Za-z0-9_]` even
 * under the `u` flag, so `тво\w*` matches «тво» and then refuses «твоята»,
 * which is the one form the copy would actually be written in. A pronoun check
 * that cannot see an inflected pronoun passes everything it exists to catch.
 */
const SECOND_PERSON =
  /(?<!\p{L})(тво\p{L}*|теб\p{L}*|ти|ви|вие|ваш\p{L}*|you|your|yours)(?!\p{L})/iu;

/** Enough of a payload to draw a card, at every kind of anchor and every verdict. */
function shareCases() {
  const base = {
    piPct: 7.24,
    officialPct: 5.2,
    anchor: "y1",
    windowFrom: "",
    windowTo: "",
    ownBasket: true,
    refPeriod: "2026-06",
    topBgName: "Транспорт",
    topEnName: "Transport",
    topPp: 1.62,
    domain: SHARE_DOMAIN,
    url: SHARE_ORIGIN,
  };
  const cases = [];
  // The since-the-euro anchor carries its two months, as `sharePayload` sets them.
  const euro = { anchor: EURO_BASE_YEAR, windowFrom: `${EURO_BASE_YEAR}-12`, windowTo: "2026-06" };
  for (const window of [{ anchor: "y1" }, { anchor: 2020 }, euro]) {
    const at = { ...base, ...window };
    for (const verdict of ["dearer", "cheaper", "close"]) {
      cases.push({ ...at, verdict });
      // A basket weighted onto the falling groups, which the noun-phrase
      // wording has to survive: «поскъпна с −1,2%» contradicts its own number.
      cases.push({ ...at, verdict, piPct: -1.2, topPp: -0.4 });
      // No division leads, so there is no biggest bite to name.
      cases.push({ ...at, verdict, topBgName: "", topEnName: "", topPp: NaN });
    }
    // The basket every visitor arrives on. `verdict` is still whatever the two
    // rates compare to — they are the same number here, so it is "close" — and
    // the card is drawn from `ownBasket` instead, which is the point: a picture
    // that read the verdict would put a comparison on a surface where only one
    // basket has been described.
    cases.push({ ...at, verdict: "close", ownBasket: false, piPct: 5.2 });
  }
  return cases;
}

/** Which slots a case is allowed to leave blank, and why each one is allowed. */
const CARD_MAY_BE_BLANK = (share, slot) =>
  // `detail` — an empty basket has no leading division, and a dangling
  // «Най-тежко удря:» with nothing after it is worse than the silence.
  (slot === "detail" && !Number.isFinite(share.topPp)) ||
  // The reader's own bar — with no basket described it is the average bar
  // again, at the same width, under a label calling it the sender's.
  (!share.ownBasket && (slot === "mineLabel" || slot === "mineValue"));

test("every line on the share card is filled in, in both languages", () => {
  const offenders = [];
  for (const share of shareCases()) {
    for (const lang of ["bg", "en"]) {
      const text = shareCardText({ share, copy: COPY, lang });
      for (const [slot, value] of Object.entries(text)) {
        if (CARD_MAY_BE_BLANK(share, slot)) continue;
        if (!value || !String(value).trim()) {
          offenders.push(`${lang} ${share.verdict}@${share.anchor}: ${slot} is blank`);
        }
        if (/[{}]/.test(String(value))) {
          offenders.push(`${lang} ${share.verdict}@${share.anchor}: ${slot} = ${value}`);
        }
        // An em dash is what `format.js` returns for a value it cannot render,
        // and a picture already in somebody's chat is the wrong place to find
        // out that the period was unparseable.
        if (String(value).includes("—")) {
          offenders.push(`${lang} ${share.verdict}@${share.anchor}: ${slot} = ${value}`);
        }
      }
    }
  }
  assert.deepEqual(offenders, [], offenders.join("; "));
});

test("no share surface prints a currency", () => {
  // P2: `mirror.js#extraPerMonth` is salary × r/(100+r) and inverts exactly,
  // so a euro figure beside the rate it came from publishes the sender's pay
  // to everyone the picture reaches. The closed list in principles.md names
  // this case in as many words.
  const offenders = [];
  for (const share of shareCases()) {
    for (const lang of ["bg", "en"]) {
      for (const [slot, value] of Object.entries(shareCardText({ share, copy: COPY, lang }))) {
        if (CURRENCY.test(String(value))) offenders.push(`${lang} ${slot}: ${value}`);
      }
    }
  }
  assert.deepEqual(offenders, [], offenders.join("; "));
});

test("the share card carries its source, its period and the domain", () => {
  // P9: verifiability scales down, not away. A picture cannot carry a link, so
  // it carries the publisher's name, the period the figures are from and the
  // address a stranger can type. A shared number with no provenance is the
  // thing this project exists not to be.
  for (const lang of ["bg", "en"]) {
    const text = shareCardText({ share: shareCases()[0], copy: COPY, lang });
    assert.match(text.source, lang === "bg" ? /Евростат/ : /Eurostat/, text.source);
    assert.match(text.source, /2026/, text.source);
    assert.ok(text.cta.includes(SHARE_DOMAIN), text.cta);
  }
});

test("the copy that leaves the device speaks in the first person", () => {
  // Every other sentence in the app says «ти» because it is talking to the
  // reader. These are spoken BY the reader to somebody who has never opened
  // the site, and «твоята кошница» arriving in a stranger's chat addresses the
  // wrong person entirely.
  //
  // The set is the two key lists the share surfaces are actually assembled
  // from, not every key beginning "share": `shareHead` and `shareNote` are the
  // app talking to the reader about what is about to leave, and are correctly
  // in the second person. A heuristic over key names would need an exception
  // list that grows silently; these lists are the code's own.
  // The exception is the invitation, and it is the point rather than an
  // oversight: «Сметни своята» / "Work out yours" is the one clause the sender
  // aims at whoever is reading, and it is what turns a statement into a reason
  // to open the site. So the split is CLAIM in the first person, INVITATION in
  // the second — and the invitation is checked for doing its own job below
  // rather than merely excused from this one.
  const invitations = ["shareCta", "shareCardCta"];
  const spoken = [...SHARE_COPY_KEYS, ...SHARE_CARD_COPY_KEYS].filter(
    (key) => !invitations.includes(key)
  );
  assert.ok(spoken.length > 0, "no share copy found — did the keys get renamed?");
  const offenders = [];
  for (const key of spoken) {
    for (const lang of ["bg", "en"]) {
      if (SECOND_PERSON.test(COPY[key][lang])) offenders.push(`COPY.${key}.${lang}`);
    }
  }
  assert.deepEqual(offenders, [], `share copy addressing the recipient: ${offenders.join(", ")}`);

  // A recipient with no way back has been sent a statistic and no product.
  for (const key of invitations) {
    for (const lang of ["bg", "en"]) {
      assert.ok(COPY[key][lang].includes("{u}"), `COPY.${key}.${lang} names no address`);
    }
  }
});

test("the share surfaces call the comparison figure a basket", () => {
  // The second number on every share surface is `mirror.js#officialInflation` —
  // Σ(weight × rate) over the thirteen published divisions — and it is NOT the
  // all-items rate Eurostat publishes. The two differ by the December chain
  // link, and by a whole month while the flash is ahead of the divisions: 5,4%
  // against 4,1% when this was written.
  //
  // «Средната за България» / "the national average" named the second thing and
  // carried the first, to a stranger, on the only surface with no link to check
  // it against. The results card has already been through this: the same figure
  // used to be «официалната кошница» and is «средната кошница за България»
  // because readers took it for the headline — and the share strings
  // then reached for a name that reads as the headline harder than the one that
  // was rejected.
  //
  // So the rule is the noun rather than a particular phrase, which leaves the
  // wording free and pins what it has to say. Bulgarian «кошница» inflects, so
  // the stem is what is matched.
  const basket = { bg: /кошниц/i, en: /basket/i };
  const offenders = [];
  for (const key of ["shareLineDearer", "shareLineCheaper", "shareLineClose", "shareCardAverage"]) {
    for (const lang of ["bg", "en"]) {
      if (!basket[lang].test(COPY[key][lang])) offenders.push(`COPY.${key}.${lang}`);
    }
  }
  assert.deepEqual(
    offenders,
    [],
    `a share surface names the comparison figure without saying it is a basket, ` +
      `so it reads as Eurostat's published all-items rate: ${offenders.join(", ")}`
  );
});

test("the chat links say the picture stays behind", () => {
  // The block's claim is that it shows the whole of what leaves the device.
  // A `viber://`, `t.me` or `wa.me` address carries text and cannot attach a
  // file, so the picture rendered right above the row does NOT go with it —
  // and the row sits one line under the buttons that send both. The line
  // between them is the only thing telling those two apart, which is why the
  // wording is a commitment here rather than a preference.
  //
  // Matched on the two nouns rather than on a phrase: what has to be said is
  // which of the two things on the block travels, and the sentence is free
  // otherwise. Bulgarian inflects, so the stems are what is matched.
  //
  // Not checked here: that both languages exist and are non-empty. The loop
  // over every COPY entry at the top of this file already fails on that, for
  // these keys and for every key added after them.
  const travels = { bg: /изречени/i, en: /sentence/i };
  const stays = { bg: /картинк/i, en: /picture|image/i };
  for (const lang of ["bg", "en"]) {
    const note = COPY.shareChatNote[lang];
    assert.match(note, travels[lang], `the chat note does not say what is sent: ${note}`);
    assert.match(note, stays[lang], `the chat note does not say what stays behind: ${note}`);
  }

  // And the labels name their destination, so a reader can tell the three
  // apart before pressing one. A brand name is the same word in both
  // languages, which is what makes this one list rather than two.
  for (const [key, app] of [
    ["shareChatViber", "Viber"],
    ["shareChatTelegram", "Telegram"],
    ["shareChatWhatsApp", "WhatsApp"],
  ]) {
    for (const lang of ["bg", "en"]) {
      assert.ok(
        COPY[key][lang].includes(app),
        `COPY.${key}.${lang} names no app: ${COPY[key][lang]}`
      );
    }
  }
});

test("the share note states the boundary rather than advertising it", () => {
  // The line under the preview is the one place the app claims something about
  // its own privacy, so it has to be a description of what is on the picture —
  // checkable by looking at it — and not a badge. It names what is absent.
  for (const lang of ["bg", "en"]) {
    const note = COPY.shareNote[lang];
    const named =
      lang === "bg" ? ["Заплата", "наем", "спестявания"] : ["Salary", "rent", "savings"];
    for (const word of named) assert.ok(note.includes(word), `${lang}: ${note}`);
    assert.doesNotMatch(note, /100%|напълно|гарантирано|completely|fully guaranteed/i, note);
  }
});

// --- /how/, the country's figures on a page of their own -------------------
//
// The page is mostly prose wrapped around published numbers, which makes it
// the likeliest surface in the repository to freeze today's headline into a
// sentence. Everything below is about that risk and about the rules the prose
// still has to satisfy — both languages, no advice (P6), a derivation
// disclosed (Eurostat's terms), and nothing said about НСИ's figures that
// their licence forbids.

/**
 * The `/how/` page on its own — one component, so no slicing.
 *
 * Whitespace-collapsed, because these assertions are about which sentence the
 * page says and Prettier decides where it breaks. A claim checked against the
 * source verbatim goes red on a formatter run, which teaches people to edit
 * the test rather than read it.
 */
const HOW = blankComments(readFileSync(join(SRC, "How.svelte"), "utf-8")).replace(/\s+/g, " ");
const CREDIT = blankComments(readFileSync(join(SRC, "Credit.svelte"), "utf-8")).replace(
  /\s+/g,
  " "
);

/** The `{bg, en}` COPY keys the page owns. */
const HOW_KEYS = Object.keys(COPY).filter((k) => k.startsWith("how"));

/** The other two surfaces that carry prose around a published figure. */
const DRAWER = blankComments(
  readFileSync(join(SRC, "components", "MethodDrawer.svelte"), "utf-8")
).replace(/\s+/g, " ");
const COPY_SRC = blankComments(readFileSync(join(SRC, "lib", "content.js"), "utf-8")).replace(
  /\s+/g,
  " "
);

test("the country page still has its copy at all", () => {
  // The alphabet and both-languages rules reach these through the loops at the
  // top of the file. What no rule over COPY can see is the page's copy being
  // deleted WHOLESALE: a key removed together with its render site is not a
  // dead key and not a missing one, so every structural check stays green while
  // /how/ renders as headings over nothing.
  assert.ok(
    HOW_KEYS.length > 10,
    `only ${HOW_KEYS.length} how* COPY keys — the page lost its copy`
  );
  for (const key of HOW_KEYS) pair(key);
});

test("no page writes a live figure into its prose", () => {
  // The rule the explainer already keeps, applied to the page most exposed to
  // breaking it. A section headed «инфлацията е 4,1%» is right on the day it
  // is typed and wrong a month later: the figure beside it moves and the
  // sentence explaining it does not, and the reader cannot tell which is
  // stale. Nothing recomputes prose, so this is the check.
  //
  // Scoped to the CURRENTLY published values rather than to every percentage,
  // because a worked example carries no freshness claim and is what makes an
  // explanation readable.
  const headline = published("hicp_headline");
  const price = cityRow(published("city_price"), SOFIA_CITY_CODE);
  const wage = regionRow(published("region_salary"), SOFIA_CITY_CODE);
  if (!headline || !price || !wage) return;

  const live = [
    ["the all-items rate", `${headline.headline_rate_pct}%`],
    ["the Sofia €/m² median", String(price.eur_per_m2_median)],
    ["the Sofia average wage", String(wage.value_eur)],
  ];
  // Down to the stylesheet, which says no sentence: a rate that lands on a whole
  // number is «6%», and so is the end of `width: 36%`.
  const said = HOW.slice(0, HOW.indexOf("<style>"));
  for (const [what, literal] of live) {
    for (const form of [literal, literal.replace(".", ",")]) {
      assert.ok(
        !said.includes(form),
        `How.svelte writes ${form} into its markup — that is ${what} as ` +
          "published today, and the copy will keep asserting it after the next " +
          "refresh moves it. Render the figure beside the prose instead."
      );
    }
  }
});

test("the staleness banner has a sentence for the count it is about to print", () => {
  // One late payload out of eight is the commonest way this banner fires, and
  // the plural sentence does not survive it in either language: «1 от числата
  // СА закъснели» needs the participle in the singular, and "1 of the figures
  // are overdue" needs "is". So the singular is its own string rather than the
  // plural with a number substituted, and neither may carry the other's verb.
  const [oneBg, oneEn] = pair("dataStaleOne");
  const [manyBg, manyEn] = pair("dataStale");

  assert.ok(!oneBg.includes("{n}"), "the singular staleness line still interpolates a count");
  assert.ok(!oneEn.includes("{n}"), "the English singular staleness line still counts");
  assert.ok(manyBg.includes("{n}") && manyEn.includes("{n}"), "the plural line lost its count");

  assert.match(oneBg, /закъсняло/, "the Bulgarian singular does not agree with one figure");
  assert.match(manyBg, /закъснели/, "the Bulgarian plural does not agree with several");
  assert.match(oneEn, /\bis\b/, "the English singular says «are» about one figure");
  assert.match(manyEn, /\bare\b/, "the English plural says «is» about several");

  // And the banner has to choose between them, or the pair is decoration.
  const banner = readFileSync(join(SRC, "components", "DataBanner.svelte"), "utf8").replace(
    /\s+/g,
    " "
  );
  assert.match(
    banner,
    /late\.length === 1 \? COPY\.dataStaleOne : COPY\.dataStale/,
    "DataBanner renders one staleness sentence for every count"
  );

  // The same rule for the OTHER way a figure goes wrong. A payload that never
  // arrived gets its own sentence, and its hint carries a pronoun back to the
  // count — «Един … не се зареди. Числата от ТЯХ липсват» refers a plural
  // pronoun to a singular subject, and "One dataset did not load. THEIR
  // figures" does the same. Both halves are a pair and both are chosen here.
  const [goneOneBg, goneOneEn] = pair("dataGoneBannerOne");
  const [goneManyBg, goneManyEn] = pair("dataGoneBanner");
  assert.ok(
    !goneOneBg.includes("{n}"),
    "the singular missing-data line still interpolates a count"
  );
  assert.ok(!goneOneEn.includes("{n}"), "the English singular missing-data line still counts");
  assert.ok(
    goneManyBg.includes("{n}") && goneManyEn.includes("{n}"),
    "the plural missing-data line lost its count"
  );
  // The negative lookahead is the whole assertion: «заредиха» CONTAINS
  // «зареди», and `\b` cannot separate them — JS word boundaries are ASCII, so
  // there is none between a Cyrillic letter and the space after it.
  assert.match(
    goneOneBg,
    /не се зареди(?!ха)/,
    "the Bulgarian singular does not agree with one payload"
  );
  assert.match(goneManyBg, /не се заредиха/, "the Bulgarian plural does not agree with several");

  const [hintOneBg, hintOneEn] = pair("dataGoneHintOne");
  const [hintManyBg, hintManyEn] = pair("dataGoneHint");
  assert.match(hintOneBg, /от него/, "the Bulgarian singular hint refers to several payloads");
  assert.match(hintManyBg, /от тях/, "the Bulgarian plural hint refers to one payload");
  assert.match(hintOneEn, /\bIts\b/, "the English singular hint says «their» about one payload");
  assert.match(hintManyEn, /\bTheir\b/, "the English plural hint says «its» about several");

  for (const chooser of [
    /gone\.length === 1 \? COPY\.dataGoneBannerOne : COPY\.dataGoneBanner/,
    /gone\.length === 1 \? COPY\.dataGoneHintOne : COPY\.dataGoneHint/,
  ]) {
    assert.match(banner, chooser, "DataBanner does not choose the missing-data pair by its count");
  }

  // `DataLate` carries the same pair on the three pages with no panel, where it
  // NAMES the payloads instead of counting them.
  const late = readFileSync(join(SRC, "components", "DataLate.svelte"), "utf8").replace(
    /\s+/g,
    " "
  );
  for (const chooser of [
    /gone\.length === 1 \? COPY\.dataGoneOne : COPY\.dataGoneSome/,
    /gone\.length === 1 \? COPY\.dataGoneHintOne : COPY\.dataGoneHint/,
  ]) {
    assert.match(late, chooser, "DataLate does not choose the missing-data pair by its count");
  }
});

test("no prose freezes a date or a count the payloads already carry", () => {
  // The sibling of the rule above, and the one that survives longer before
  // anybody notices. A frozen RATE is caught by the figure beside it moving; a
  // frozen date or count just keeps being asserted — «медианата на 143-те
  // софийски квартала» after имот.bg merges two of them, «изследване на
  // Евростат от 2022 г.» after the four-yearly survey publishes its next round,
  // «Вярно 2026» for the whole of 2027. Each of the three was true when typed
  // and each is a claim the payload beside it contradicts.
  //
  // Checked against the CURRENTLY published values, like the live-figure rule:
  // a worked example that happens to contain a year («индексът в края на
  // 2020 г. е 115») carries no freshness claim and is what makes the
  // explanation readable.
  const price = cityRow(published("city_price"), SOFIA_CITY_CODE);
  const dist = published("salary_dist");

  const frozen = [
    [
      "the имот.bg district count",
      String(price?.n_districts ?? ""),
      [
        ["How.svelte", HOW],
        ["MethodDrawer.svelte", DRAWER],
      ],
    ],
    ["the SES survey year", String(dist?.shape?.ref_year ?? ""), [["content.js", COPY_SRC]]],
    // The two levels the sector calibration prints. They are the case the rule
    // above is weakest against: the paragraph reads as prose, so a euro figure
    // typed into it looks like part of the sentence rather than like a stale
    // payload cell, and Eurostat re-level the whole SES shape on their own
    // schedule. Both are already slots — this is what keeps them slots.
    [
      "Eurostat's SES mean",
      String(dist?.shape?.ses_gross_eur?.mean ?? ""),
      [["content.js", COPY_SRC]],
    ],
    [
      "Eurostat's SES median",
      String(dist?.shape?.ses_gross_eur?.median ?? ""),
      [["content.js", COPY_SRC]],
    ],
  ];
  for (const [what, literal, sources] of frozen) {
    if (!literal) continue;
    for (const [name, src] of sources) {
      assert.ok(
        !src.includes(literal),
        `${name} writes ${literal} into its markup — that is ${what} as ` +
          "published today, and the sentence will keep asserting it after the " +
          "next refresh moves it. Read it off the payload instead."
      );
    }
  }

  // The ДВ citation is the same shape and the payload it has to track is
  // `payroll.json`. Both halves are slots, and no digit may sit beside them:
  // «бр. 68 от 28.07.2026» is true of the act in force and false of the next
  // ЗБДОО, which will move both — and this string captions five figures.
  for (const lang of ["bg", "en"]) {
    const line = COPY.howSrcDvIssue[lang];
    assert.ok(line.includes("{issue}"), `the ${lang} ДВ citation has no {issue} slot`);
    assert.ok(line.includes("{date}"), `the ${lang} ДВ citation has no {date} slot`);
    assert.ok(!/\d/.test(line), `the ${lang} ДВ citation writes a figure into the copy: ${line}`);
  }

  // The footer's year is the third case and it has no payload to compare
  // against — it is the reader's own clock, so the check is that the slot is
  // there and no year was typed beside it.
  for (const lang of ["bg", "en"]) {
    const line = COPY.footerNote[lang];
    assert.ok(line.includes("{year}"), `the ${lang} attribution line has no {year} slot`);
    assert.ok(
      !/\b(19|20)\d{2}\b/.test(line.replace("Apache-2.0", "")),
      `the ${lang} attribution line writes a year into the copy: ${line}`
    );
  }
});

test("the country page discloses which of its figures are ours", () => {
  // Eurostat permits derivation on condition it is disclosed. Three figures on
  // this page are ours rather than a publisher's — Σ over the thirteen
  // divisions, the modelled pay ladder, and the Sofia €/m² median across
  // имот.bg's districts with the change since that city's baseline built on it
  // — and the disclosure travels with each rather than being stated once at
  // the foot. The sum is the one that most needs it: it stands beside
  // Eurostat's own all-items rate, so a caption naming them makes our figure
  // read as a second Eurostat number that disagrees with the first.
  const [bg, en] = pair("oursNote");
  assert.ok(HOW.includes("COPY.oursNote.bg") && HOW.includes("COPY.oursNote.en"));
  assert.ok(
    (HOW.match(/\{@render ours\(/g) ?? []).length >= 3,
    "the derivation disclosure is rendered fewer than three times — the sum " +
      "over the divisions, the modelled ladder and the €/m² median each need " +
      "it beside them, not once at the foot"
  );
  // And the sum's own caption says so, because the disclosure sits under a row
  // of two cards and only one of them is ours. Named «Евростат» in the slot
  // every other card puts a publisher in, it is their figure by attribution
  // whatever the paragraph underneath adds.
  assert.ok(
    HOW.includes("COPY.howSrcOurSum"),
    "the sum over the divisions is captioned with a publisher's name rather " + "than with ours"
  );
  for (const [langKey, side] of [
    ["bg", "наша сметка"],
    ["en", "our sum"],
  ]) {
    assert.ok(
      COPY.howSrcOurSum[langKey].includes(side),
      `COPY.howSrcOurSum.${langKey} no longer says the figure is ours: ${COPY.howSrcOurSum[langKey]}`
    );
  }
  assert.ok(
    HOW.includes('href="/legal/#sources"'),
    "the disclosure no longer routes to the sources document, which carries " +
      "the Eurostat non-responsibility wording it is half of"
  );
  assert.ok(en.length > 20 && bg.length > 20, "the disclosure has been shortened to a label");
});

test("the country page says the НСИ series is selected, never averaged", () => {
  // НСИ's licence forbids distributing производни и сборни произведения, and
  // the architecture that answers it is: select from published cells, never
  // compute over them. The quarterly wage table is the one place on the site
  // that prints a whole НСИ series, so the page says out loud which of the two
  // it is doing — and `view/country.js#seriesCells` is what makes the sentence true.
  for (const claim of [
    "избираме клетка, не смятаме средни",
    "a cell is selected, never averaged",
  ]) {
    assert.ok(
      HOW.includes(claim),
      `the country page no longer states «${claim}» beside НСИ's own series`
    );
  }
});

test("the country page accounts for the headline-versus-basket gap", () => {
  // Σ(w·r) over the published divisions runs about 0.16 pp above Eurostat's
  // all-items headline, because HICP re-weights the basket every January and a
  // 12-month window crosses that link. This page prints both figures side by
  // side — which is exactly where a reader stops and asks — so it may not
  // claim the basket is the only difference, and it has to name the cause.
  const body = HOW.toLowerCase();
  assert.ok(
    !body.includes("разликата е само кошницата"),
    "the country page claims the basket is the ONLY difference between the " +
      "headline and the sum of the divisions — it is not"
  );
  for (const needle of ["януари", "тегл", "january", "weight"]) {
    assert.ok(
      body.includes(needle),
      `the country page never mentions "${needle}", so a reader meeting the two ` +
        "figures beside each other is left to infer the annual re-weighting"
    );
  }
});

test("the country page's gap paragraph branches on the two months", () => {
  // The same claim the explainer branches, on the page that prints the two
  // figures side by side rather than one of them. `explainSameMonth` /
  // `explainSplitMonth` are shared deliberately: one sentence about one pair of
  // published months, so a correction to it cannot land on one surface and miss
  // the other.
  for (const claim of ["explainSameMonth", "explainSplitMonth"]) {
    assert.ok(HOW.includes(claim), `the country page no longer renders COPY.${claim}`);
  }
  assert.ok(
    (HOW.match(/monthsSplit/g) ?? []).length >= 3,
    "the months claim must branch in BOTH language spans — a hardcoded sentence " +
      "in the other renders the wrong reason for every reader of that language"
  );
  for (const hardcoded of [
    "И двете са за един и същ най-нов месец",
    "Both are for the same latest month",
    "различни месеци",
    "different months",
  ]) {
    assert.ok(
      !HOW.includes(hardcoded),
      `"${hardcoded}" is written into the country page as a literal. Which of the ` +
        "two is true changes with Eurostat's release calendar, so it belongs behind " +
        "the branch."
    );
  }
});

test("the country page describes and never advises", () => {
  // P6. A reference page is where "you should" arrives most naturally, because
  // every section ends in a figure somebody could act on.
  for (const advice of [
    "трябва да",
    "препоръчваме",
    "по-добре е да",
    "you should",
    "we recommend",
    "consider ",
  ]) {
    assert.ok(
      !HOW.toLowerCase().includes(advice),
      `prescriptive copy on the country page: "${advice}". The strongest ` +
        "honest form is a comparison plus a number (P6)."
    );
  }
});

test("the country page frames the wedge curve as uncomputed, never as concealed", () => {
  // P11. The tax wedge is the shipped example of a figure an agency could have
  // published and did not, and the framing is "this is computable from the
  // official data and nobody has computed it for you" — never "they do not
  // want you to see it".
  for (const conspiracy of ["крие", "скрива", "не иска да", "they don't want", "hidden from"]) {
    assert.ok(
      !HOW.toLowerCase().includes(conspiracy),
      `the wedge section imputes a motive ("${conspiracy}"). P11: where an ` +
        "agency has a reason, give it; where we cannot tell, say so in one line."
    );
  }
  assert.ok(
    HOW.includes("никой не е длъжен") && HOW.includes("nobody is obliged"),
    "the wedge section no longer says why the curve is unpublished, which is " +
      "the sentence that keeps 'nobody publishes it' from reading as an accusation"
  );
});

test("the borrowing page keeps the 30% line where P7 put it", () => {
  // The affordability line is deliberately stricter than the 50% БНБ permits
  // and than the ~38.5% BG borrowers carry. A page explaining both ceilings is
  // where somebody reasonably concludes ours should match one of them, so the
  // paragraph states that it does not move — and that page is now `/credit/`,
  // which is where the three БНБ limits are rendered.
  for (const claim of ["по-строго", "stricter"]) {
    assert.ok(CREDIT.includes(claim), `the 30% line no longer says it is ${claim} the regulator's`);
  }
  assert.ok(
    CREDIT.includes("не се мести") && CREDIT.includes("does not move"),
    "the paragraph no longer says the affordability line stays where it is"
  );
});

test("the mortgage figure says the bank's own monthly number is the bigger one", () => {
  // A Bulgarian buyer's comparison is with what a bank quoted them across a
  // desk, and that quote is the whole monthly outlay: the annuity, the
  // property insurance a mortgaged home must carry, usually life cover, and
  // the fee on the account it is collected from. The €662 on this row is the
  // annuity alone, and the 30% affordability line is drawn against it — so the
  // caveat has to say which way the difference runs, on the row where somebody
  // is deciding whether they can carry a house.
  //
  // **And it may carry no figure of its own.** Nobody publishes what the
  // extras add for a Bulgarian mortgage, so any number here is one this
  // project invented (docs/principles.md P7). A digit in this string is that
  // failure, whatever the sentence around it says.
  //
  // `/credit/` and `/sdelka/` say it shorter, and are held to the same three.
  for (const [text, lang] of [
    [pair("homeMortExcludes")[0], "bg"],
    [pair("homeMortExcludes")[1], "en"],
    [pair("crdBankMore")[0], "bg on /credit/ and /sdelka/"],
    [pair("crdBankMore")[1], "en on /credit/ and /sdelka/"],
  ]) {
    assert.ok(
      /(банк|bank)/i.test(text),
      `the caveat in ${lang} does not name the bank's own monthly figure, ` +
        `which is the number the reader is comparing this one against: ${text}`
    );
    assert.ok(
      /(най-малкото|по-голяма|the least|bigger)/i.test(text),
      `the caveat in ${lang} does not say which way the difference runs, ` +
        `so the share above reads as the whole cost: ${text}`
    );
    assert.ok(
      !/\d/.test(text),
      `the caveat in ${lang} states a figure for charges nobody publishes: ${text}`
    );
  }
});

// ---------------------------------------------------------------------------
// The sector card — a comparison to an average, said out loud
// ---------------------------------------------------------------------------

test("the sector copy says plainly that no distribution by sector is published", () => {
  // The load-bearing sentence. НСИ publish an average by economic activity and
  // nobody publishes a distribution by one, so a reader shown a gap will read a
  // rank into it unless told otherwise. Both languages have to carry it, and
  // both have to name the two things a reader would otherwise assume: that
  // somebody publishes the spread, and that this is a position in it.
  for (const text of pair("sectorNoRank")) {
    assert.ok(
      /(разпредел|distribut|spread)/i.test(text),
      `sectorNoRank does not say a distribution is what is missing: ${text}`
    );
    assert.ok(
      /(класиране|rank)/i.test(text),
      `sectorNoRank does not say this is not a rank: ${text}`
    );
  }
});

test("the sector comparison never calls itself a middle, a median or a rank", () => {
  // The whole failure this card is designed against: an average described in
  // the vocabulary of a distribution. "Средната" is the figure itself and is
  // allowed; "медиана"/"median" and "процентил"/"percentile" are claims about a
  // spread nobody publishes by sector.
  //
  // `sectorAverageFlatters` is the exception and states the rule: it carries
  // both words about the COUNTRY's distribution, which is published, in order
  // to say the sector's is not.
  const banned = /(медиан|median|процентил|percentile|класира|ranked?|top \d)/i;
  for (const key of ["sectorDiff", "sectorDiffEarner", "sectorSrc", "sectorLabel"]) {
    for (const text of pair(key)) {
      assert.ok(
        !banned.test(text),
        `COPY.${key} describes an average in the vocabulary of a distribution: ${text}`
      );
    }
  }
});

test("the sector coverage line says who the series leaves out", () => {
  // НСИ count employees under a labour contract. The ЕООД and freelance
  // contractors who make up a large share of the best-paid work in several of
  // these sections are outside the series by construction, and they skew high —
  // so the published average understates what those markets pay. A reader
  // comparing themselves against it is owed that.
  for (const text of pair("sectorCoverage")) {
    assert.ok(
      /(трудово|labour contract)/i.test(text),
      `sectorCoverage does not say the series counts employees under a labour contract: ${text}`
    );
    assert.ok(
      /(свободна практика|собствена фирма|freelanc|own company)/i.test(text),
      `sectorCoverage does not say who is outside the series: ${text}`
    );
  }
});

test("the calibration states the skew in words and puts no level on screen", () => {
  // **The one string on the site that may not print a euro figure.** It draws
  // on Eurostat's SES, which runs four-yearly against an НСИ table that moves
  // every quarter, so its levels are between one and five years behind the
  // figures on the rest of this card and never level with them. Everywhere
  // else the shape is re-levelled to the current anchor before a reader sees a
  // euro (`mirror.js#composeLadder`); here there is nothing to re-level
  // against, because the sentence is about the whole country while the card's
  // anchors are Sofia's and the sector's.
  //
  // So an SES mean rendered here lands three lines under НСИ's national
  // all-activities figure for the current quarter and well below it. Dating it
  // does not help: the reader is not deciding which figure is fresher, they are
  // deciding which one is wrong. The claim survives without the levels — the
  // skew is what the sentence is about — and the levels do not survive the
  // neighbours.
  for (const text of pair("sectorAverageFlatters")) {
    assert.ok(
      /\{shapeYear\}/.test(text),
      `sectorAverageFlatters cites a survey without dating it: ${text}`
    );
    assert.ok(
      /(Евростат|Eurostat)/.test(text),
      `sectorAverageFlatters does not name whose survey this is: ${text}`
    );
    // The basis, though no level is shown: the credit line three rows up ends
    // in a net, and «средната заплата» with no basis reads as whichever one the
    // reader last saw.
    assert.ok(
      /(брутна|GROSS)/.test(text),
      `sectorAverageFlatters names an average without naming its basis: ${text}\n` +
        "The credit line above it ends in a net figure, so an unlabelled average invites the comparison."
    );
    for (const slot of ["{mean}", "{median}", "{cut}", "{medianPct}"]) {
      assert.ok(
        !text.includes(slot),
        `sectorAverageFlatters renders ${slot}: ${text}\n` +
          "SES levels are the survey's own and sit years behind the НСИ quarter on the same card, " +
          "and {cut}/{medianPct} are figures of ours needing more disclaimer than the sentence can " +
          "carry. State the skew in words — mirror.js#meanRungPosition gates it on the published pair."
      );
    }
    assert.ok(
      !/\d/.test(text.replace(/\{[a-zA-Z]+\}/g, "")),
      `sectorAverageFlatters writes a digit into prose that shows no figures: ${text}`
    );
  }

  // The sentence asserts a skew and shows nothing that evidences it, so the
  // gate is the evidence. Rendered on `calc.averageFlatters` alone it would
  // keep asserting the skew through a survey round that stopped carrying one.
  const src = readFileSync(join(SRC, "components", "PayField.svelte"), "utf8");
  assert.match(
    src.replace(/\s+/g, " "),
    /\{#if calc\.averageFlatters\?\.meanAboveMedian\}/,
    "the flattery caveat renders without checking that the published median is below the published mean"
  );
});

test("an НСИ credit never spans a net figure they did not publish", () => {
  // НСИ publish GROSS wages and nothing else — by activity, by region, every
  // table. Every net beside their name on this site is our payroll conversion,
  // so a source line carrying one has to carry their own cell too and say which
  // step is ours. Otherwise the «НСИ ·» credit spans a number they never
  // printed, and the reader who follows the link has no figure to match against
  // — which is the whole point of the link.
  //
  // **Written over every credit rather than over one key.** Two cards make this
  // claim from the same two payloads, and a check naming one of them leaves the
  // other free to carry a net-only line under the same credit with the suite
  // green — the failure a rule over the collection catches and a named key
  // never does. A third card inherits it without anyone remembering to.
  const credited = bilingualEntries().filter(([, v]) =>
    [v.bg, v.en].some((s) => /(^|[\s·])(НСИ|NSI)[\s·]/.test(s ?? ""))
  );
  assert.ok(
    credited.length >= 2,
    `only ${credited.length} COPY entries carry an НСИ credit — the scan stopped matching`
  );

  for (const [key, entry] of credited) {
    for (const text of [entry.bg, entry.en]) {
      if (!/\{net\}/.test(text)) continue;
      assert.ok(
        /\{gross\}/.test(text),
        `COPY.${key} shows a net under an НСИ credit without their published gross: ${text}`
      );
      assert.ok(
        /(по наша сметка|our conversion)/i.test(text),
        `COPY.${key} credits our gross-to-net conversion to НСИ: ${text}`
      );
    }
  }

  // Both known carriers name a net, so neither can satisfy the loop above by
  // dropping the slot the rule is about.
  for (const key of ["sectorSrc", "statRegionSrc"]) {
    for (const text of pair(key)) {
      assert.ok(/\{net\}/.test(text), `COPY.${key} no longer shows the net: ${text}`);
    }
  }
});

test("the sector figure says which geography it covers", () => {
  // НСИ's by-activity table is the COUNTRY's, and the card compares the reader
  // with their own област three lines above it. The two scopes differ in every
  // област and by a lot in some — София pay is structurally higher — so two
  // gaps stacked with no scope on either read as one scale, and the sector one
  // absorbs the place. A София builder is shown «144% над средната за
  // „Строителство“» when most of that distance is where they work, not what
  // they do, and it flatters in nearly every section (docs/principles.md P7).
  //
  // Two places carry it and both are required: the scope belongs ON the figure,
  // for a reader who takes in the number and its credit and nothing else, and
  // the consequence needs a sentence of its own.
  for (const text of pair("sectorSrc")) {
    assert.ok(
      /(в страната|nationwide)/i.test(text),
      `sectorSrc gives no geography for a country-wide figure sitting under a Sofia comparison: ${text}`
    );
  }
  for (const text of pair("sectorNationwide")) {
    assert.ok(
      /(цялата страна|whole country)/i.test(text),
      `sectorNationwide does not say the activity figure is national: ${text}`
    );
    // **The other scope by what it IS, not by naming one област.** The
    // comparison above is the reader's own now, so a sentence naming София
    // would be right for one reader in twenty-eight and quietly wrong for the
    // rest — which is the failure the whole setting exists to end. What the
    // line has to carry is that the two figures cover different areas.
    assert.ok(
      /(твоята област|your oblast)/i.test(text),
      `sectorNationwide does not name the comparison whose scope differs: ${text}`
    );
    assert.ok(
      !/(София|Sofia)/.test(text),
      `sectorNationwide names София, but the comparison above it is the reader's ` +
        `own област — the sentence is true for one reader in 28: ${text}`
    );
    // **And no euro level in it.** The claim is that two scopes are stacked and
    // the sentence makes it in words; a third euro figure on a card already
    // carrying the sector gross, our net of it and the reader's own pay
    // invites a comparison this line cannot settle — "is my industry well
    // paid" is a different question from "how much of my gap is the city".
    // A slot rather than a literal would be no better: a figure is a figure to
    // the reader whichever end it was typed at.
    assert.ok(
      !/\{country\}|\d/.test(text),
      `sectorNationwide carries a euro level, and the sentence it belongs to ` +
        `already states the scope in words: ${text}`
    );
  }
});

test("every НСИ credit line marks a preliminary quarter as preliminary", () => {
  // НСИ mark a whole year preliminary until they finalise it, and 2026 is one.
  // A figure they will revise, shown as settled, tells the reader more
  // certainty than exists (P4). The slot is empty for a final quarter, so this
  // holds the slot rather than the word.
  //
  // **Both carriers, because they are one publisher's two cuts of one release.**
  // `Labour_1.1.2.1` by activity and `1.1.2.2` by region come off the same
  // quarterly publication under the same star, and they render three rows
  // apart. Holding the rule over the sector line alone is how the Sofia line
  // showed 1915 as settled beside a sector average marked provisional — a
  // reader with no way to tell the two claims are the same claim.
  for (const key of ["sectorSrc", "statRegionSrc"]) {
    for (const text of pair(key)) {
      assert.ok(
        /\{prelim\}/.test(text),
        `COPY.${key} has no slot for the preliminary marker: ${text}`
      );
    }
  }
  for (const text of pair("srcPrelim")) {
    assert.ok(
      /(предварител|preliminary)/i.test(text),
      `srcPrelim does not say the figure is preliminary: ${text}`
    );
  }
  // Eurostat's flash gets its own marker, and the reason it is a second string
  // rather than a second use of the first is that both can be on screen at
  // once — the banner over the calculator and the Sofia credit inside it. Two
  // markers reading alike tell a reader the two figures are provisional in the
  // same way, when one is an estimate about to be replaced and the other a
  // published quarter waiting to be finalised.
  for (const text of pair("srcFlash")) {
    assert.ok(
      /(първа оценка|first estimate)/i.test(text),
      `srcFlash does not say the figure is an early estimate: ${text}`
    );
    assert.ok(
      !/(предварител|preliminary)/i.test(text),
      `srcFlash reads as НСИ's provisional-quarter marker: ${text}`
    );
  }
  // The marker's slot used to be a `{flash}` placeholder inside
  // `COPY.headlineRate`, and that is the behaviour that moved: the strip's
  // sentence is now three copy keys with the payload's three figures between
  // them, so the marker is appended to the rendered period instead of
  // substituted into a string. What has to hold is unchanged — the strip can
  // still say the month is a flash — so the assertion follows it to the
  // component. The split is why the sentence was taken apart at all: the
  // period is a payload's figure and the words around it are copy, and the
  // two are checked by different things.
  const banner = readFileSync(join(SRC, "components", "DataBanner.svelte"), "utf8");
  assert.match(
    banner,
    /headlineIsFlash\s*\n?\s*\?\s*t\(COPY\.srcFlash, "bg"\)/,
    "the strip no longer prints the flash marker in Bulgarian"
  );
  assert.match(
    banner,
    /headlineIsFlash\s*\n?\s*\?\s*t\(COPY\.srcFlash, "en"\)/,
    "the strip no longer prints the flash marker in English"
  );
});

// ---------------------------------------------------------------------------
// The market page takes no side
// ---------------------------------------------------------------------------

/**
 * `/market/`'s prose, comments stripped.
 *
 * Read as source rather than through `COPY`, because that page's paragraphs are
 * inlined `.l-bg` / `.l-en` pairs the way `How.svelte` writes its own. Comments
 * go first for the reason every source-reading rule here strips them: a comment
 * explaining which words are banned must not be the thing that fails the check.
 */
const MARKET_SRC = readFileSync(join(HERE, "..", "src", "Market.svelte"), "utf8")
  // The stylesheet goes first, and not for tidiness: `border-collapse: collapse`
  // is two matches for the verdict pattern's «collapse», in a declaration that
  // says nothing about the property market. A style gate that is wrong even
  // occasionally teaches a contributor to argue with the tooling rather than
  // read the guidance (docs/writing-style.md), and the rule is about prose.
  .replace(/<style>[\s\S]*?<\/style>/g, "")
  .replace(/<!--[\s\S]*?-->/g, "")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .split("\n")
  .map((line) => {
    const t = line.trimStart();
    return t.startsWith("*") || t.startsWith("//") ? "" : line;
  })
  .join("\n");

/** The same, as one line — wrapped prose is read by sentence, never by line. */
const MARKET_FLAT = MARKET_SRC.replace(/\s*\n\s*/g, " ");

test("the market page describes the market and does not judge it", () => {
  // P6, on the page most exposed to losing it. Every figure there is one
  // somebody has an argument about, and a page of official statistics that
  // calls a market overheated has stopped being a page of official statistics:
  // it has taken a position using the credibility the statistics lent it.
  //
  // A vocabulary rule rather than a proofread, because this is not lost in a
  // paragraph anybody would notice. It goes one adjective at a time, in an edit
  // that improves the sentence — "prices rose 14.8%" becomes "prices surged
  // 14.8%" — and nothing about that edit looks like a change of position.
  //
  // **`\b` is useless on the Bulgarian half and that is not a detail.** In
  // JavaScript `\w` is `[A-Za-z0-9_]` whatever flags are set, so no Cyrillic
  // letter is a word character and `\b` never finds a boundary between a space
  // and a «б» — `/\bбалон/u` matches nothing, in a rule whose whole job is to
  // fire. The BG patterns use `\p{L}` lookbehind, which the `u` flag does
  // understand; the EN ones keep `\b`, where it works.
  const bg = (alts) => new RegExp(`(?<!\\p{L})(?:${alts})\\p{L}*`, "giu");
  const VERDICT = [
    /\b(?:crash|collapse|collapsing|plummet|plunge|soar|surge|skyrocket)\w*/gi,
    /\b(?:bubble|overheat\w*|overvalued|undervalued|unsustainable)\b/gi,
    /\b(?:cheap|expensive|affordable|unaffordable)\b/gi,
    /\b(?:should|ought to|good time to|bad time to|worth buying)\b/gi,
    bg("срив|сгромолясв|рухв|бум|балон"),
    bg("прегрят|надцене|подцене|неустойчив"),
    bg("евтин|изгодн|подходящ момент"),
  ];

  // Scanned by SENTENCE. This file wraps at 100 columns and Prettier breaks a
  // `.l-bg` span wherever it must, so «не че са евтини» lands with the negation
  // on one line and the word on the next — a line-at-a-time scan reads the
  // second half as a bare verdict. `verify_docs_map.mjs`'s payload-count rule
  // hit the same thing and solved it the same way.
  const offenders = [];
  for (const sentence of MARKET_FLAT.split(/(?<=[.!?])\s+/)) {
    // Three exemptions, each for a sentence using the word in order NOT to make
    // the claim:
    //
    //   a question the page then declines to answer, the form a heading takes
    //   when the section under it gives a measurement and stops;
    //
    //   an explicit refusal — "cheaper than it has over its own history, not
    //   that it is cheap" is the one place the page says out loud what it is
    //   NOT claiming, and banning the word there deletes the disclaimer;
    //
    //   a comparative against a named baseline — «по-евтино, отколкото средно
    //   за собствената им история» is a measurement with its yardstick stated,
    //   which is the opposite of a verdict.
    // `\b` is ASCII-only whatever the flags, the trap the comment above
    // documents for the patterns: no Cyrillic letter is a word character, so
    // `/\bли\b/u` finds no boundary between a space and a «л». The
    // lookarounds are what make «ли» a word here.
    if (/[?？]|(?<!\p{L})ли(?!\p{L})/u.test(sentence)) continue;
    if (/(?:not that|nor that|не че|нито че)/iu.test(sentence)) continue;
    for (const re of VERDICT) {
      for (const m of sentence.matchAll(re)) {
        if (/по-$/u.test(sentence.slice(0, m.index))) continue;
        offenders.push(`${m[0]} — ${sentence.trim().slice(0, 90)}`);
      }
    }
  }
  assert.deepEqual(
    offenders,
    [],
    `the market page uses verdict vocabulary:\n  ${offenders.join("\n  ")}\n\n` +
      "State the measurement and let the reader draw the conclusion. A page " +
      "telling them what to think about the property market has spent the " +
      "credibility the official figures lent it (docs/principles.md P6)."
  );
});

test("the market page writes no live figure into its own prose", () => {
  // The rule `/how/` keeps, held over the page that carries the most of them.
  // «защото «×2,7» е изречение, а «272,63» не е» was a good sentence and both
  // of its numbers were this quarter's — right when typed, and by the next
  // refresh a caption naming a level the table beside it no longer shows, on
  // the page whose entire argument is that a reader can check it.
  //
  // Scoped to the CURRENTLY published values rather than to every number, for
  // the reason the sibling rules are: 100 is what an index writes its base as,
  // 40% is the threshold inside an indicator's definition and 120 000 is НСИ's
  // own population cut for the city set. None of those moves when a workflow
  // fires. Every figure below does.
  const market = published("house_market");
  const structure = published("house_market_structure");
  const nsi = published("nsi_housing");
  if (!market || !structure || !nsi) return; // no refresh in this checkout

  const at = market.ref_period;
  const index = market.price_index.series_by_period[market.price_index.rate_ref_period]?.total;
  const live = [
    ["the dwelling count", market.deals.series_by_period[at]?.total],
    ["the average deal", market.avg_deal_eur.series_by_period[at]?.total],
    ["the published index level", index],
    ["the index as a multiple", index == null ? null : (index / 100).toFixed(1)],
    ["the deflated index level", market.price_index_real.series_by_period[at]],
    ["the annual price change", market.price_index.annual_rate_pct[at]?.total],
    ["НСИ's own annual change", nsi.national_price_index_yoy.value_pct?.total],
    ["the overburden share", structure.housing_cost_overburden.value_pct],
    ["the owner-occupier share", structure.tenure.owner_pct],
  ];

  const offenders = [];
  for (const [what, value] of live) {
    if (value == null) continue;
    // Both notations, because the page is written in a language that uses the
    // comma and reviewed by people who type the point.
    for (const form of [String(value), String(value).replace(".", ",")]) {
      // A figure of one or two digits is not evidence of anything — 1.7 and 6.9
      // occur in ordinary prose and in every other number on the page.
      if (form.replace(/\D/g, "").length < 3) continue;
      if (MARKET_SRC.includes(form)) offenders.push(`${form} — ${what}`);
    }
  }
  assert.deepEqual(
    offenders,
    [],
    `the market page writes a currently-published figure into its own words:\n  ` +
      `${offenders.join("\n  ")}\n\nEvery one of them moves when its workflow fires and the ` +
      "sentence around it does not. Render the figure into the sentence instead."
  );
});

test("the market page writes no year and no quarter into its own prose", () => {
  // The general form of the rule two sections up, held over the one page where
  // it can be held absolutely: **every figure on `/market/` is live**, so it
  // has no worked examples and a year in its prose is always a claim some
  // payload can go on to contradict.
  //
  // The failure this was written for is the base year. «100 = нивото през
  // 2015 г.» captioned the index chart and «при 100 за 2015 г.» was in its text
  // alternative, both as literals, while `price_index.base_year` sat in the
  // payload — and Eurostat rebase: `I25_Q` is the same measurement putting
  // today at 109 instead of 273. The caption would have stayed on the page,
  // beside a chart whose every digit was still correct, saying the wrong year.
  //
  // Quarters are here for the same reason and are the likelier slip of the two,
  // because a sentence introducing a figure wants to say which quarter it is
  // about — and that quarter moves four times a year.
  const prose = [
    ["Market.svelte", MARKET_SRC],
    // The mkt* copy is the other half: a label is prose that happens to be
    // passed as an argument, and the base-year caption lived there.
    [
      "content.js (mkt*)",
      Object.entries(COPY)
        .filter(([key]) => key.startsWith("mkt"))
        .map(([key, pair]) => `${key}: ${pair.bg} ${pair.en}`)
        .join("\n"),
    ],
  ];
  const offenders = [];
  for (const [name, src] of prose) {
    for (const line of src.split("\n")) {
      for (const re of [/\b(?:19|20)\d{2}\b/g, /\bQ[1-4][\s-]\d{4}\b/g, /\b\d{4}-Q[1-4]\b/g]) {
        for (const m of line.matchAll(re)) offenders.push(`${name}: ${m[0]} — ${line.trim()}`);
      }
    }
  }
  assert.deepEqual(
    offenders,
    [],
    `the market page freezes a period into its own words:\n  ${offenders.join("\n  ")}\n\n` +
      "Every figure on that page is read out of a payload and every period is " +
      "in one too — house_market.price_index.base_year, each block's ref_period, " +
      "and a series' own from/to. Write the slot and fill it at render."
  );
});

test("the six-city sentence names as many cities as the payload carries", () => {
  // «шестте града с над 120 000 жители» is a count in prose, and the rule two
  // sections up is that a count the payload carries does not get written into a
  // sentence. This one is an exception with a reason: it is НСИ's own
  // definition of the series rather than a reading of it, and «градовете с над
  // 120 000 жители» loses the thing a reader wants from the sentence, which is
  // how many rows are about to follow.
  //
  // So the number stays and this is what stops it going stale. НСИ publish the
  // city set from their own population threshold; a seventh city crossing it
  // leaves every figure in the table correct and the sentence introducing it
  // wrong, and `validate_nsi_housing` asserts nothing about how many there are.
  const nsi = published("nsi_housing");
  if (!nsi) return; // no refresh in this checkout

  const cities = nsi.city_price_index_yoy?.cities?.length ?? 0;
  assert.equal(
    cities,
    6,
    `nsi_housing carries ${cities} cities and Market.svelte says «шестте града» / ` +
      `"the six cities". Update both halves of that sentence, and check ` +
      `HOUSING_CITIES in transform.py against НСИ's own footnote while you are there.`
  );
  for (const [lang, re] of [
    ["BG", /шестте града/u],
    ["EN", /six cities/i],
  ]) {
    assert.match(MARKET_FLAT, re, `the ${lang} copy no longer introduces the city table`);
  }
});

test("the market page never lets a register count read as a housing count", () => {
  // The single mistake on this subject that would cost the project its
  // credibility. The property register records every sale deed — land,
  // garages, shops, offices — and runs more than twice as high as the dwelling
  // count for the same quarter. Put the two side by side without the sentence
  // between them and the page reads as self-contradicting; quote the register's
  // figure as a housing volume and it is simply wrong.
  //
  // The register is not a source on this page yet. What this holds is the
  // qualification that has to survive it arriving.
  assert.match(
    MARKET_FLAT,
    /регист|regist/iu,
    "the market page never mentions the property register, so a reader " +
      "comparing its deal count against the register's own finds no " +
      "explanation of why the two differ by more than a factor of two"
  );
  assert.match(
    MARKET_FLAT,
    /домакинства/u,
    "the BG copy does not say the counts are dwellings bought by HOUSEHOLDS, " +
      "which is the scope that separates them from the register's"
  );
  assert.match(
    MARKET_FLAT,
    /households/i,
    "the EN copy does not say the counts are dwellings bought by households"
  );
});

test("the market page states that no per-city transaction price exists", () => {
  // P11: uncomputed, not concealed. Every НСИ city series is an index or a
  // percentage and their лв./кв.м survey was discontinued, so a transaction
  // price per square metre for a Bulgarian city cannot be built from anything.
  // The calculator carries имот.bg's ASKING prices per city; a reader who takes
  // those for the missing half of this page has been misled by omission.
  //
  // The claim has to be about a per-city price, so this looks for a sentence
  // carrying all three halves rather than for the word "nobody" anywhere on the
  // page — the average-deal section says "a figure nobody publishes ready-made"
  // two sections earlier, and a looser rule would go on passing with this
  // sentence deleted.
  const statesIt = MARKET_FLAT.split(/(?<=[.!?])\s+/).some(
    (line) =>
      /никой|nobody|no publisher/iu.test(line) &&
      /кв\. м|квадрат|square metre|square meter|per m²/iu.test(line) &&
      /град|city/iu.test(line)
  );
  assert.ok(
    statesIt,
    "no sentence on the market page says that nobody publishes a transaction " +
      "price per square metre for a Bulgarian city. Without it the имот.bg " +
      "asking prices in the calculator read as the missing half of this page."
  );
  for (const asking of [/обявен/iu, /asking/i]) {
    assert.match(
      MARKET_FLAT,
      asking,
      "the market page does not distinguish an asking price from a paid price"
    );
  }
});

test("the index's base year is never called the start of the series", () => {
  // **`base_year` and a series' `from` are two different payload fields, and
  // the page conflated them.** Eurostat set the index to 100 at the base year
  // and publish it from a decade before that, so a sentence calling the base
  // "the year taken as the starting point" contradicts the chart beside it:
  // the line runs ten years to the left of the year the words call the
  // beginning, and its early quarters are drawn UNDER the €100 rule. Every digit
  // stays correct while the page tells a reader it has no data before the base
  // and gives them no way to read a point below the reference line.
  //
  // Nothing else here could catch it. The "no prose freezes a period" rule
  // passes, because the year renders from `reading.baseYear` and the slot is
  // right; the render suite checks that figures carry sources, and they do.
  // What is missing is any comparison between a claim about a series and the
  // series — and both halves are in the payload, which is what makes this
  // checkable where a sentence-length ceiling is not
  // (docs/writing-style.md §"Sentence length is a review note").
  //
  // Two assertions, and neither needs the exemption list the verdict rule
  // above carries. The ban is on the CONSTRUCTIONS that make the claim, so the
  // sentence explaining that the base is not the start does not trip it; the
  // requirement is on the clarification itself, which is the half a later
  // editor is most likely to cut as redundant.
  const CLAIMS_IT = [
    [
      /взе(?:л|та|ло|ли)\s+за\s+начало/iu,
      "«взел за начало» — the base is not where the record starts",
    ],
    [
      /годината,\s*от\s*която\s*се\s*брои/iu,
      "«годината, от която се брои» reads as the first year",
    ],
    [/tak(?:e|en|es)\s+as\s+the\s+starting\s+point/i, '"taken as the starting point"'],
    [/took\s+as\s+the\s+starting\s+point/i, '"took as the starting point"'],
  ];
  const offenders = [];
  for (const [re, why] of CLAIMS_IT) {
    for (const m of MARKET_FLAT.matchAll(new RegExp(re.source, re.flags + "g"))) {
      offenders.push(`${m[0]} — ${why}`);
    }
  }
  assert.deepEqual(
    offenders,
    [],
    `the market page calls the index's base year the start of the record:\n  ` +
      `${offenders.join("\n  ")}\n\nIt is the year Eurostat SET TO 100. The series is ` +
      "published from long before it and its early quarters are below €100, which is what " +
      "the sentence has to leave a reader able to read."
  );

  // And the two clarifications the chart cannot do without, in both languages.
  //
  // The first is the page-level one — the base is a yardstick, not a beginning.
  // It is asserted loosely, over the whole page, because more than one section
  // says it and any of them serves a reader who lands there.
  //
  // The SECOND has a single home and is the one worth pinning: why points sit
  // below the €100 rule. It reads as spare prose next to a chart that looks
  // self-explanatory, so it is the sentence an editor cuts — and cutting it
  // leaves the left third of the plot unreadable, because a reading under the
  // reference line means nothing to somebody who thinks the line is the origin.
  for (const [lang, says] of [
    ["BG", /мерилото,?\s*а\s*не\s*начало/iu],
    ["EN", /yardstick\s+(?:rather\s+than|and\s+not|not)\s+the\s+(?:start|beginning)/i],
  ]) {
    assert.match(
      MARKET_FLAT,
      says,
      `the ${lang} copy no longer says the base year is the yardstick rather than the ` +
        "start of the series. Without it a reader takes the base for the first year the " +
        "data exists."
    );
  }

  const explainsBelow = MARKET_FLAT.split(/(?<=[.!?])\s+/).filter(
    (line) => /под\s*100\s*€|below\s*€100/iu.test(line) && /струвал|cost less|по-малко/iu.test(line)
  );
  assert.equal(
    explainsBelow.length >= 2,
    true,
    "the page draws quarters below the €100 rule and does not say in both languages why " +
      `they are there (found ${explainsBelow.length} such sentences). A point under the ` +
      "reference line reads as an error to anybody who takes that line for the start of " +
      "the record — which is exactly what the base year invites them to think."
  );
});
