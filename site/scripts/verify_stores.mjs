#!/usr/bin/env node
/**
 * Behaviour verification for `src/lib/stores.js` — the three preferences, the
 * figures a reader can ask this device to keep, their fallbacks, and what
 * happens when localStorage refuses.
 *
 * Two claims run through the whole file and both are shipped sentences rather
 * than taste. **Nothing is written before the visitor asks** — ЗЕТ чл. 4а,
 * ал. 4, т. 2 exempts storage for a service «изрично поискана», and the privacy
 * notice says «само ако ги смениш». And **what is stored is exactly the keys the
 * notice names**, which `verify_legal.mjs` holds from the other end by reading
 * them out of `stores.js` itself.
 *
 * `stores.js` reads localStorage at module-evaluation time, so each case
 * installs its own fake `localStorage` / `document` / `navigator` /
 * `matchMedia` and then imports the module under a unique query string to
 * defeat the ESM module cache. Break `readPreference` on purpose — return the
 * raw value without validating it, or skip the write-through — and watch these
 * go red.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { get } from "svelte/store";
import { EURO_BASE_YEAR, officialBasketWeights, restoredBasket } from "../src/lib/view/basket.js";
import { published } from "./published-payload.mjs";

// --------------------------------------------------------------------------
// Harness
// --------------------------------------------------------------------------

/** A localStorage stand-in. `throwing: true` models private mode / quota. */
function fakeStorage(initial = {}, { throwing = false } = {}) {
  const map = new Map(Object.entries(initial));
  const boom = () => {
    throw new Error("QuotaExceededError");
  };
  return {
    map,
    getItem: throwing ? boom : (k) => (map.has(k) ? map.get(k) : null),
    setItem: throwing
      ? boom
      : (k, v) => {
          map.set(k, String(v));
        },
    removeItem: throwing
      ? boom
      : (k) => {
          map.delete(k);
        },
  };
}

let caseId = 0;

/**
 * Install the browser globals `stores.js` reads, import a fresh copy of it,
 * and hand back the module plus the storage it wrote through.
 */
async function loadStores({
  storage,
  language = "bg-BG",
  prefersDark = false,
  declared = "bg",
  path = "/",
  search = "",
}) {
  globalThis.localStorage = storage;
  globalThis.matchMedia = (q) => ({ matches: prefersDark && q.includes("dark") });
  Object.defineProperty(globalThis, "navigator", {
    value: { language },
    configurable: true,
    writable: true,
  });
  // The subscribers only run when a `document` exists, and they are the half
  // of the module that writes the key back, so the fake has to be present.
  //
  // `dataset.lang` and `location.pathname` are the two facts about the DOCUMENT
  // the module now reads: which language this entry declares, and whether the
  // address is the site root. The defaults model the Bulgarian calculator at
  // `/`, which is what every case that says nothing about either is about.
  const element = (own = {}) => ({
    ...own,
    attrs: {},
    setAttribute(k, v) {
      this.attrs[k] = v;
    },
  });
  const docEl = element({ dataset: { lang: declared } });
  const bar = element();
  globalThis.document = {
    documentElement: docEl,
    querySelector: (selector) => (selector.includes("theme-color") ? bar : null),
  };
  // The page's paper in each theme, as `tokens.css` answers for the attribute.
  globalThis.getComputedStyle = ({ attrs }) => ({
    getPropertyValue: () => (attrs["data-theme"] === "dark" ? " #10140f" : " #eceee8"),
  });
  Object.defineProperty(globalThis, "location", {
    value: { pathname: path, search },
    configurable: true,
    writable: true,
  });
  const mod = await import(`../src/lib/stores.js?case=${++caseId}`);
  return { mod, storage, docEl, bar };
}

const read = (s, k) => (s.map.has(k) ? s.map.get(k) : null);

/**
 * A snapshot in the shape `Calculator#snapshot` writes — every field, because
 * every field is required and the point of several cases below is what happens
 * when one of them is not what it says it is.
 *
 * Two divisions rather than thirteen: `stores.js` validates the shape and never
 * the sizes, so the number here says nothing and a shorter fixture is a shorter
 * diff to read. The size check lives in `Calculator#restore`, against the
 * divisions actually published.
 */
const SAVED = {
  earners: [{ amount: 1500, raiseText: "3,5" }],
  earnersDirty: true,
  raiseDirty: true,
  raiseUnit: "pct",
  payBasis: "net",
  anchor: "y1",
  rent: 600,
  cash: 4000,
  homeOn: true,
  m2: 65,
  rate: 2.75,
  rateTouched: true,
  term: 25,
  priceMode: "manual",
  manualPrice: 180000,
  weights: [40, 60],
  splits: [null, [30, 30]],
  activePreset: null,
  spendMode: "eur",
  spendSharePct: 80,
  sectorKey: "Information and communication",
};

/** `SAVED` as it sits on the device, version stamp and all. */
const storedInputs = (over = {}) => ({
  vyarno_inputs: JSON.stringify({ ...SAVED, v: 1, ...over }),
});

// --------------------------------------------------------------------------
// A saved preference wins over the browser
// --------------------------------------------------------------------------

test("a saved preference beats the browser's guess", async () => {
  // Someone who chose EN + light under a dark OS must get EN + light back.
  const storage = fakeStorage({ vyarno_lang: "en", vyarno_theme: "light" });
  const { mod } = await loadStores({ storage, language: "bg-BG", prefersDark: true });

  assert.equal(get(mod.lang), "en", "the saved language was ignored");
  assert.equal(get(mod.theme), "light", "the saved theme was ignored");
});

test("the keys are the ones the privacy notice names", async () => {
  const storage = fakeStorage({});
  const { mod } = await loadStores({ storage });

  assert.equal(mod.LANG_KEY, "vyarno_lang");
  assert.equal(mod.THEME_KEY, "vyarno_theme");
});

test("a junk stored value is discarded, not adopted", async () => {
  // Only "bg"/"en" and "light"/"dark" are preferences; anything else falls
  // through to the defaults.
  const storage = fakeStorage({ vyarno_lang: "fr", vyarno_theme: "sepia" });
  const { mod } = await loadStores({ storage, language: "en-GB", prefersDark: true });

  assert.equal(get(mod.lang), "bg", "the default should decide here");
  assert.equal(get(mod.theme), "dark", "prefers-color-scheme should decide here");
});

// --------------------------------------------------------------------------
// The defaults a first-time visitor gets
// --------------------------------------------------------------------------

test("a first-time visitor gets BG whatever their browser's language is", async () => {
  // This is the whole point of not reading navigator.language: the product is
  // BG-first, and a Bulgarian on an English-language phone is the common case,
  // not the exception. Point this back at the browser and watch it go red.
  const storage = fakeStorage({});
  const { mod } = await loadStores({ storage, language: "en-GB", prefersDark: true });

  assert.equal(get(mod.lang), "bg");
  assert.equal(mod.DEFAULT_LANG, "bg");
  // The theme, by contrast, DOES follow the OS — a dark-mode preference is a
  // statement about this device, not a guess about who the reader is.
  assert.equal(get(mod.theme), "dark");
  // ...and NEITHER default is persisted. The tempting argument for writing
  // them is that it makes the next visit stable. It does not: the next visit
  // reaches the same defaults by the same route — BG because `DEFAULT_LANG` is
  // BG, dark because the OS still says dark — so the write buys nothing and
  // costs the two claims in the module header. See the "arriving at the page
  // writes nothing at all" case.
  assert.equal(read(storage, mod.LANG_KEY), null);
  assert.equal(read(storage, mod.THEME_KEY), null);
});

test("no navigator at all is not an error, and still yields BG", async () => {
  const storage = fakeStorage({});
  const { mod } = await loadStores({ storage, language: undefined, prefersDark: false });
  assert.equal(get(mod.lang), "bg");
  assert.equal(get(mod.theme), "light");
});

test("a visitor who chose EN keeps EN, browser language notwithstanding", async () => {
  // The default must never overwrite a choice: it applies only when nothing
  // is stored. A returning EN reader on a bg-BG browser still gets EN.
  const storage = fakeStorage({ vyarno_lang: "en" });
  const { mod } = await loadStores({ storage, language: "bg-BG" });
  assert.equal(get(mod.lang), "en");
});

test("a localStorage that throws does not break the page", async () => {
  // Private mode, quota exhausted, storage disabled by policy: every accessor
  // throws. The stores must still resolve and the controls must still work —
  // and for the language that means the navigation happens and nothing is
  // recorded, which is the right side of the trade.
  const storage = fakeStorage({}, { throwing: true });
  const { mod } = await loadStores({ storage, language: "en-GB", prefersDark: true });

  assert.equal(get(mod.lang), "bg");
  assert.equal(get(mod.theme), "dark");
  assert.doesNotThrow(() => mod.chooseLang("en"));
  assert.doesNotThrow(() => mod.toggleTheme());
});

// --------------------------------------------------------------------------
// The URL decides the language; the root's default is what is stored
// --------------------------------------------------------------------------

test("the document a reader was served decides the language, not this device", async () => {
  // The rule the `/en/` tree rests on. Every page is served at two addresses
  // and each entry hardcodes the language it declares, so a reader who reached
  // `/en/legal/` from a search result has been handed an English document —
  // told so by its `lang`, its canonical and its `hreflang` set. Rendering it
  // in Bulgarian because this device once stored `bg` makes the page contradict
  // the document it arrived as, and leaves the English text in the DOM where
  // only the stylesheet can reach it.
  //
  // Both directions, because a check in one is satisfied by a module that
  // ignored the preference outright.
  for (const [declared, saved] of [
    ["en", "bg"],
    ["bg", "en"],
  ]) {
    const storage = fakeStorage({ vyarno_lang: saved });
    const { mod, docEl } = await loadStores({ storage, declared, path: "/how/" });
    assert.equal(
      get(mod.lang),
      declared,
      `a stored ${saved} overrode a document that declares ${declared}`
    );
    // ...and the attribute `tokens.css` hides a language by agrees with it, or
    // the page is in one language and styled for the other.
    assert.equal(docEl.attrs["data-lang"], declared);
  }
});

test("the root is where a stored choice still decides", async () => {
  // `/` is the one address that names no language: it is what a person types,
  // what a bookmark holds and what a link to «vyarno.bg» resolves to. Its entry
  // declares `bg` because a document has to declare something, and that is the
  // one declaration a reader's own earlier choice is allowed to answer instead.
  //
  // Drop the root exception and this goes red while every case above stays
  // green — which is why it is separate: `vyarno_lang` would then be a key this
  // module writes and never reads, and the privacy notice's «избраният език»
  // would be describing nothing.
  for (const path of ["/", "/index.html"]) {
    const storage = fakeStorage({ vyarno_lang: "en" });
    const { mod, docEl } = await loadStores({ storage, declared: "bg", path });
    assert.equal(get(mod.lang), "en", `a stored choice was ignored at ${path}`);
    assert.equal(docEl.attrs["data-lang"], "en");
  }
});

test("the English tree is a path away, and the Bulgarian one is the bare path", async () => {
  // Where the header's two anchors point. Pure, so the pair in five different
  // headers cannot each invent its own prefix — and so the counterpart of a
  // page is decided in one place rather than written out per template, which is
  // how `/en/how/` becomes `/en/how` on one page and nowhere else.
  const storage = fakeStorage({});
  const { mod } = await loadStores({ storage });
  for (const page of ["/", "/how/", "/legal/", "/support/"]) {
    assert.equal(mod.langHref(page, "bg"), page);
    assert.equal(mod.langHref(page, "en"), `/en${page}`);
  }
  assert.equal(mod.EN_PREFIX, "/en");
});

test("choosing a language records it; being served one does not", async () => {
  // Navigating IS choosing, so the control that navigates may write — the
  // module header's ЗЕТ чл. 4а argument turns on storage being «изрично
  // поискана», and pressing the language link is that act. Arriving at an
  // English document is not: a reader who followed a search result asked a
  // search engine for something, not this site.
  const storage = fakeStorage({});
  const { mod } = await loadStores({ storage, declared: "en", path: "/en/how/" });
  assert.equal(get(mod.lang), "en");
  assert.deepEqual([...storage.map.keys()], [], "being served English persisted a choice");

  mod.chooseLang("bg");
  assert.equal(read(storage, mod.LANG_KEY), "bg");

  // And the store is deliberately left alone: the counterpart document declares
  // its own language and this one is being navigated away from. Repainting it
  // would put the page into a language its `<html lang>` no longer matches for
  // as long as the next document takes to load.
  assert.equal(get(mod.lang), "en", "choosing repainted the page a reader is leaving");

  // A value that is not a language is refused rather than stored: the key is
  // read back through `readPreference`, so junk here would simply be dropped on
  // the next load — but it would still be on the device, which is a preference
  // this site invented.
  mod.chooseLang("de");
  assert.equal(read(storage, mod.LANG_KEY), "bg");
});

// --------------------------------------------------------------------------
// The toggles
// --------------------------------------------------------------------------

test("the toggles write through to storage and to the DOM attributes", async () => {
  const storage = fakeStorage({});
  const { mod, docEl, bar } = await loadStores({ storage, language: "bg-BG" });
  assert.equal(bar.attrs.content, "#eceee8");

  mod.chooseLang("en");
  mod.toggleTheme();
  assert.equal(read(storage, mod.LANG_KEY), "en");
  assert.equal(read(storage, mod.THEME_KEY), "dark");
  // The theme is applied to the attribute `tokens.css` switches on, because it
  // changes this page. The language does not, because it changes which page:
  // the control is a link and the counterpart document declares its own.
  assert.equal(docEl.attrs["data-lang"], "bg");
  assert.equal(docEl.attrs["data-theme"], "dark");
  // And the bar a phone draws over the page goes with it.
  assert.equal(bar.attrs.content, "#10140f");
});

test("arriving at the page writes nothing at all", async () => {
  // The load-bearing one. A Svelte `writable` calls a new subscriber
  // synchronously with the current value, so a subscriber that persists on
  // every value writes both keys on first paint — with defaults, for a visitor
  // who has chosen nothing.
  //
  // Two shipped sentences ride on this. The privacy notice says «избраният
  // език» / "your chosen language", and ЗЕТ чл. 4а, ал. 4, т. 2 exempts only
  // storage necessary for a service «изрично поискана» by the recipient. A
  // default nobody asked for is neither.
  //
  // Delete the `first` guard in `persistOnChange` and this goes red while
  // every other case in this file stays green — which is the point of having
  // it separately from the write-through case below.
  const storage = fakeStorage({});
  const { docEl } = await loadStores({ storage, language: "en-GB", prefersDark: true });

  assert.deepEqual(
    [...storage.map.keys()],
    [],
    "loading the page persisted a preference the visitor never expressed"
  );
  // The DOM side still has to be applied on load, or the page renders in the
  // wrong theme until the first toggle.
  assert.equal(docEl.attrs["data-lang"], "bg");
  assert.equal(docEl.attrs["data-theme"], "dark");
});

test("a stored preference is not rewritten just by being read", async () => {
  // The same guard, from the other side: a returning visitor's existing keys
  // must survive untouched rather than be re-written with the same value.
  const storage = fakeStorage({ vyarno_lang: "en", vyarno_theme: "light" });
  const seen = [];
  const original = storage.setItem;
  storage.setItem = (k, v) => {
    seen.push(k);
    original(k, v);
  };
  await loadStores({ storage, language: "bg-BG" });
  assert.deepEqual(seen, [], `loading rewrote ${seen.join(", ")}`);
});

test("nothing but the documented keys is ever written", async () => {
  // The privacy notice names the keys one by one, so a key written here and
  // absent there makes a shipped sentence untrue. The set is the guard, and it
  // widens only alongside the notice — `verify_legal.mjs` §"the privacy notice
  // states what is stored and what the host sees" reads the names straight out
  // of `stores.js` and fails on a key the notice does not carry, in either
  // language, on the commit that adds it.
  const storage = fakeStorage({});
  const { mod } = await loadStores({ storage, language: "bg-BG" });
  mod.chooseLang("en");
  mod.toggleTheme();
  mod.region.set("varna");
  mod.setRememberInputs(true);
  mod.writeInputs(SAVED);

  assert.deepEqual(
    [...storage.map.keys()].sort(),
    [mod.LANG_KEY, mod.THEME_KEY, mod.REGION_KEY, mod.INPUTS_KEY].sort()
  );
});

test("the region is not written until the reader picks one", async () => {
  // The same ЗЕТ чл. 4а argument as lang and theme, and the one the notice's
  // «само ако ги смениш» turns on: a preference persisted on arrival is a
  // preference the visitor never asked for. `persistOnChange` swallows the
  // synchronous first call Svelte makes when the subscriber registers, so
  // merely loading the page writes nothing.
  const storage = fakeStorage({});
  const { mod } = await loadStores({ storage, language: "bg-BG" });
  assert.equal(read(storage, mod.REGION_KEY), null);
  assert.equal(mod.REGION_KEY, "vyarno_region");

  // And there is no default: a reader who has chosen nothing gets no област,
  // rather than the largest one wearing the appearance of a choice (P7).
  let current = null;
  mod.region.subscribe((v) => (current = v))();
  assert.equal(current, "");
});

// --------------------------------------------------------------------------
// The reader's own figures
// --------------------------------------------------------------------------

test("a device nobody has opted in on holds no figures", async () => {
  // The load-bearing one for this feature, and the same argument as «arriving
  // at the page writes nothing at all» one screen up: ЗЕТ чл. 4а, ал. 4, т. 2
  // exempts storage for a service «изрично поискана», and a salary kept because
  // the site felt like keeping it is not that. The switch is what the reader
  // asks with, so it starts off and the module writes nothing on the way past.
  //
  // Default `rememberInputs` to `true` and this goes red on its first line;
  // write the snapshot from the module rather than from the effect that reads
  // the switch and it goes red on the second.
  const storage = fakeStorage({});
  const { mod } = await loadStores({ storage, language: "bg-BG" });

  assert.equal(get(mod.rememberInputs), false, "this device is remembering by default");
  assert.deepEqual([...storage.map.keys()], [], "loading the page wrote something");
  assert.equal(mod.readInputs(), null);
});

test("the figures come back exactly as they went in", async () => {
  const storage = fakeStorage({});
  const { mod } = await loadStores({ storage, language: "bg-BG" });

  mod.setRememberInputs(true);
  mod.writeInputs(SAVED);

  assert.equal(get(mod.rememberInputs), true);
  assert.deepEqual(mod.readInputs(), SAVED, "what came back is not what was saved");
});

test("a stored blob is what says this device is remembering", async () => {
  // There is no second «is it on» flag: the switch reads the presence of the
  // key. Give it its own flag and this stays green while the two can disagree —
  // which is the state where the switch says off over a stored salary.
  const storage = fakeStorage(storedInputs());
  const { mod } = await loadStores({ storage, language: "bg-BG" });
  assert.equal(get(mod.rememberInputs), true);
});

test("switching off deletes the figures, it does not merely stop writing", async () => {
  // A switch that stops writing and leaves yesterday's salary on the disk is
  // the worst state this feature has: the reader has been told it is off, and
  // the next person to open the browser is looking at their pay.
  for (const stop of ["setRememberInputs", "forgetInputs"]) {
    const storage = fakeStorage(storedInputs());
    const { mod } = await loadStores({ storage, language: "bg-BG" });
    assert.equal(get(mod.rememberInputs), true);

    if (stop === "forgetInputs") mod.forgetInputs();
    else mod.setRememberInputs(false);

    assert.equal(read(storage, mod.INPUTS_KEY), null, `${stop} left the figures on the device`);
    assert.equal(get(mod.rememberInputs), false, `${stop} left the switch on`);
  }
});

test("a pay typed on another page goes into the one record, and only while asked", async () => {
  const halve = ({ amounts }) => amounts.map((n) => n / 2);
  const typed = { basis: "gross", amount: 2000 };

  // Off is off on every page: the pay pages have no switch of their own.
  const off = fakeStorage({});
  const { mod: stores } = await loadStores({ storage: off });
  stores.keepPay(typed, halve);
  assert.deepEqual([...off.map.keys()], [], "a pay was kept with the switch off");
  assert.equal(stores.keptPay(), null);

  // Ticked on a pay page, the record holds the pay and claims nothing else.
  stores.setRememberInputs(true);
  stores.keepPay(typed, halve);
  assert.deepEqual(stores.keptPay(), { basis: "gross", amounts: [2000] });
  assert.deepEqual(Object.keys(stores.readInputs()).sort(), [
    "earners",
    "earnersDirty",
    "only",
    "payBasis",
  ]);
  stores.setRememberInputs(false);
  assert.deepEqual([...off.map.keys()], [], "the pay outlived the switch");

  // Over the calculator's own record it moves the reader's pay and no other
  // field, and a second income follows to the side of the payslip typed on.
  const earners = [
    { amount: 1500, raiseText: "3,5" },
    { amount: 1000, raiseText: "" },
  ];
  const storage = fakeStorage(storedInputs({ earners }));
  const { mod } = await loadStores({ storage });
  assert.deepEqual(mod.keptPay(), { basis: "net", amounts: [1500, 1000] });
  mod.keepPay(typed, halve);
  assert.deepEqual(mod.readInputs(), {
    ...SAVED,
    payBasis: "gross",
    earners: [
      { amount: 2000, raiseText: "3,5" },
      { amount: 500, raiseText: "" },
    ],
  });
  // A raise in euros was of the side it was typed on: 40 in hand is not 40 on
  // the contract, and the record has nothing to convert it by.
  mod.writeInputs({ ...SAVED, raiseUnit: "eur" });
  mod.keepPay({ basis: "net", amount: 1600 }, halve);
  assert.equal(mod.readInputs().earners[0].raiseText, "3,5", "a raise went with its own pay");
  mod.keepPay(typed, halve);
  assert.equal(mod.readInputs().earners[0].raiseText, "", "a raise in hand was read as a gross");
  mod.writeInputs({
    ...SAVED,
    payBasis: "gross",
    earners: [
      { amount: 2000, raiseText: "3,5" },
      { amount: 500, raiseText: "" },
    ],
  });

  // With no law on the page to convert it by, the second income stays as it
  // was rather than being written back empty.
  mod.keepPay({ basis: "net", amount: 900 }, () => [null]);
  assert.deepEqual(mod.keptPay(), { basis: "gross", amounts: [2000, 500] });
  // An emptied box is an answer taken back, not the last one kept.
  mod.keepPay({ basis: "gross", amount: null }, halve);
  assert.equal(mod.keptPay(), null);
});

test("a page kept alive hears that the record was changed or deleted", async () => {
  const heard = {};
  globalThis.addEventListener = (kind, run) => (heard[kind] = run);
  globalThis.removeEventListener = (kind) => delete heard[kind];
  try {
    const storage = fakeStorage(storedInputs());
    const { mod } = await loadStores({ storage });
    const seen = [];
    const stop = mod.whenInputsChange((saved) => seen.push(mod.keptPay(saved)?.amounts[0] ?? null));

    heard.storage({ key: "vyarno_lang" });
    heard.pageshow({ persisted: false });
    assert.deepEqual(seen, [], "it woke for a record nobody touched");

    // Unticked elsewhere: this page must stop writing, or its next keystroke
    // puts the salary back on the device.
    storage.removeItem(mod.INPUTS_KEY);
    heard.pageshow({ persisted: true });
    assert.equal(get(mod.rememberInputs), false, "the page went on remembering");

    storage.setItem(mod.INPUTS_KEY, storedInputs({ earnersDirty: true }).vyarno_inputs);
    heard.storage({ key: mod.INPUTS_KEY });
    assert.equal(get(mod.rememberInputs), true);
    assert.deepEqual(seen, [null, 1500]);
    stop();
    assert.deepEqual(heard, {}, "it went on listening");
  } finally {
    delete globalThis.addEventListener;
    delete globalThis.removeEventListener;
  }
});

test("a language switch carries the figures once, and only when nothing keeps them", async () => {
  // The other language is another document, so with remember off the figures
  // ride across in this tab's sessionStorage. Three ways this goes wrong, each
  // a line below: a copy written while remember is on (a second place the
  // figures live), a copy read and left (a reload days later puts them back),
  // and a copy written with no calculator mounted (nothing to carry).
  const storage = fakeStorage({});
  const session = fakeStorage({});
  globalThis.sessionStorage = session;
  try {
    const { mod } = await loadStores({ storage, language: "bg-BG" });

    mod.carryAcrossLanguage();
    assert.equal(read(session, mod.CARRY_KEY), null, "carried with no calculator on the page");

    const withdraw = mod.offerToLanguageSwitch(() => SAVED);
    mod.carryAcrossLanguage();
    assert.deepEqual([...storage.map.keys()], [], "the carry reached localStorage");
    assert.deepEqual(mod.takeCarriedInputs(), SAVED, "what arrived is not what was carried");
    assert.equal(read(session, mod.CARRY_KEY), null, "the carried copy outlived its reading");
    assert.equal(mod.takeCarriedInputs(), null, "the carried copy was read twice");

    mod.setRememberInputs(true);
    mod.carryAcrossLanguage();
    assert.equal(read(session, mod.CARRY_KEY), null, "carried what the device already keeps");

    mod.setRememberInputs(false);
    withdraw();
    mod.carryAcrossLanguage();
    assert.equal(read(session, mod.CARRY_KEY), null, "carried after the calculator withdrew");

    session.setItem(mod.CARRY_KEY, "{not json");
    assert.equal(mod.takeCarriedInputs(), null);
    assert.equal(read(session, mod.CARRY_KEY), null, "an unreadable carry was left in the tab");

    // `/salary/` keeps its amount nowhere else, so remember does not gate it,
    // and each page reads only what was offered for it.
    mod.setRememberInputs(true);
    const pay = { basis: "net", amount: 1234.5, months: 12 };
    const leave = mod.offerToLanguageSwitch(() => pay, "salary");
    mod.carryAcrossLanguage();
    assert.equal(mod.takeCarriedInputs(), null, "the calculator read the salary page's amount");
    mod.carryAcrossLanguage();
    assert.deepEqual(mod.takeCarriedPay(), pay, "the salary page's amount did not cross");
    leave();
    mod.setRememberInputs(false);
    mod.offerToLanguageSwitch(() => SAVED);
    mod.carryAcrossLanguage();
    assert.equal(mod.takeCarriedPay(), null, "the salary page read the calculator's figures");
  } finally {
    delete globalThis.sessionStorage;
  }
});

test("a snapshot from another shape is dropped, and not left lying there", async () => {
  // A basket saved against thirteen divisions and read back against fourteen is
  // a wrong personal inflation wearing the appearance of the reader's own
  // choice, so a version this build cannot read is refused whole — and the key
  // goes with it, because it holds the reader's figures whether or not anything
  // here can still use them.
  for (const raw of [
    JSON.stringify({ ...SAVED, v: 2 }),
    JSON.stringify({ ...SAVED }),
    JSON.stringify([SAVED]),
    "null",
    "{",
    "",
  ]) {
    const storage = fakeStorage({ vyarno_inputs: raw });
    const { mod } = await loadStores({ storage, language: "bg-BG" });
    assert.equal(mod.readInputs(), null, `${raw.slice(0, 24)} was accepted`);
    assert.equal(read(storage, mod.INPUTS_KEY), null, `${raw.slice(0, 24)} survived on the device`);
    assert.equal(get(mod.rememberInputs), false);
  }
});

test("every kind of window the selector offers survives a save", async () => {
  // The since-the-euro option is stored as the year whose December it divides
  // by, so the validator needs no value of its own for it and a snapshot on a
  // reader's device never needs migrating. A validator narrowed to "y1" drops
  // every other window with the rest of the snapshot, salary included.
  for (const anchor of ["y1", 2020, EURO_BASE_YEAR]) {
    const { mod } = await loadStores({
      storage: fakeStorage(storedInputs({ anchor })),
      language: "bg-BG",
    });
    assert.equal(mod.readInputs()?.anchor, anchor, `a saved ${anchor} window did not restore`);
  }
});

test("a saved official basket reads back as the preset, and restores as today's", async () => {
  // The device holds the weights the official basket had on the day it was
  // saved. What makes them follow Eurostat's next reweighting is the preset
  // name surviving the validator beside them, so `Calculator#restore` can hand
  // both to `view/basket.js#restoredBasket`. Narrow `activePreset` to null and
  // the whole snapshot is refused; drop the name and a stale basket is the
  // official one forever.
  const cats = published("hicp_categories").categories;
  const live = officialBasketWeights(cats);
  const stale = live.map((w, i) => (i === 0 ? w + 5 : w - 5 / (live.length - 1)));
  const nulls = live.map(() => null);
  const over = { weights: stale, splits: nulls, activePreset: "official", spendMode: "pct" };
  const { mod } = await loadStores({ storage: fakeStorage(storedInputs(over)), language: "bg-BG" });
  const saved = mod.readInputs();
  assert.equal(saved?.activePreset, "official", "the official preset did not survive a save");
  assert.deepEqual(restoredBasket(saved, cats).weights, live);
});

test("a record that names no unit for its raise holds a per cent", async () => {
  const { raiseUnit, ...older } = SAVED;
  assert.equal(raiseUnit, "pct");
  const raw = JSON.stringify({ ...older, v: 1 });
  const { mod } = await loadStores({ storage: fakeStorage({ vyarno_inputs: raw }) });
  assert.deepEqual(mod.readInputs(), SAVED);
});

test("one junk field is enough to refuse the whole snapshot", async () => {
  // Field by field would leave a page half describing the reader with nothing
  // saying which half — so every field is checked and any failure drops all of
  // them. The loop covers whatever `INPUT_FIELDS` holds today: drop a field
  // from the validator and its case here stops being refused.
  const junk = {
    earners: [{ amount: "1500", raiseText: "3" }],
    earnersDirty: "yes",
    raiseDirty: 1,
    raiseUnit: "лв",
    payBasis: "brutto",
    anchor: 1999,
    rent: "600",
    // Not `NaN`: `JSON.stringify` writes it as `null`, which is a legitimate
    // value for a field the reader can empty, so the fixture would be testing
    // that an empty savings box is accepted.
    cash: true,
    homeOn: "true",
    m2: [],
    rate: null,
    rateTouched: null,
    term: {},
    priceMode: "market",
    manualPrice: "180000",
    weights: [40, "60"],
    splits: [null, [30, null]],
    activePreset: 3,
    spendMode: "percent",
    spendSharePct: 140,
    sectorKey: 7,
  };
  assert.deepEqual(
    Object.keys(junk).sort(),
    Object.keys(SAVED).sort(),
    "the junk table and the snapshot describe different shapes"
  );

  for (const [field, bad] of Object.entries(junk)) {
    const storage = fakeStorage(storedInputs({ [field]: bad }));
    const { mod } = await loadStores({ storage, language: "bg-BG" });
    assert.equal(mod.readInputs(), null, `a junk ${field} was accepted`);
  }
});

test("a browser that refuses to store costs the memory, never the page", async () => {
  // Private mode, quota exhausted, storage disabled by policy. Every accessor
  // throws, and the switch, the write and the wipe all have to be no-ops rather
  // than an error in an event handler.
  const storage = fakeStorage({}, { throwing: true });
  const { mod } = await loadStores({ storage, language: "bg-BG" });

  assert.equal(get(mod.rememberInputs), false);
  assert.doesNotThrow(() => mod.setRememberInputs(true));
  assert.doesNotThrow(() => mod.writeInputs(SAVED));
  assert.doesNotThrow(() => mod.forgetInputs());
  assert.equal(mod.readInputs(), null);
});

test("a city's page opens the calculator on its city, and nothing is kept", async () => {
  // The link is the page's choice, not the reader's: the first value is never
  // written, so the next visit without the link opens on what they chose.
  const storage = fakeStorage({ vyarno_region: "plovdiv" });
  const { mod } = await loadStores({ storage, search: "?city=varna" });
  let current = null;
  mod.region.subscribe((v) => (current = v))();
  assert.equal(current, "varna");
  assert.equal(read(storage, mod.REGION_KEY), "plovdiv", "following a link rewrote the choice");
  for (const junk of ["?city=../x", "?city=VARNA", "?city=", "?town=varna"]) {
    const { mod: again } = await loadStores({ storage: fakeStorage({}), search: junk });
    again.region.subscribe((v) => (current = v))();
    assert.equal(current, "", `${junk} was taken as a city`);
  }
});

test("a junk saved region is ignored rather than rendered", async () => {
  // `stores.js` knows nothing about the payloads, so it cannot check that a
  // code is a real област — and must not start fetching them to find out. What
  // it can refuse is a value that could not be a code at all.
  for (const junk of ["../../etc", "<script>", "VARNA", "x".repeat(64), "1"]) {
    const storage = fakeStorage({ vyarno_region: junk });
    const { mod } = await loadStores({ storage, language: "bg-BG" });
    let current = null;
    mod.region.subscribe((v) => (current = v))();
    assert.equal(current, "", `${junk} was accepted as a region code`);
  }
});

// --------------------------------------------------------------------------
// The results a reader asked to keep — `saved.js`
// --------------------------------------------------------------------------

/** One result as `Keep.svelte` hands it over; `n` tells two of them apart. */
const RESULT = (n = 0) => ({
  page: "credit",
  day: "2026-10-05",
  title: { bg: "Колко се плаща по кредита", en: "What the loan costs a month" },
  label: { bg: `кредит ${n}`, en: `loan ${n}` },
  value: { bg: "532,52 €", en: "€532.52" },
  state: { amountText: String(100000 + n), term: 25 },
});

/** `saved.js` over a storage of its own, with `stores.js` under it. */
async function loadSaved(storage) {
  await loadStores({ storage });
  return import(`../src/lib/saved.js?case=${++caseId}`);
}

test("a result is on the device once it is asked for, and opens as it was", async () => {
  const storage = fakeStorage({});
  const mod = await loadSaved(storage);
  assert.equal(storage.map.size, 0, "loading wrote something nobody asked for");
  assert.equal(mod.saveResult(RESULT()), "kept");
  assert.deepEqual([...storage.map.keys()], [mod.SAVED_KEY]);
  assert.deepEqual(mod.readSaved(), [RESULT()]);

  // The same figures again are the same result: today's answer over the old one.
  const later = { ...RESULT(), day: "2027-01-04" };
  assert.equal(mod.saveResult(later), "kept");
  assert.deepEqual(mod.readSaved(), [later]);
});

test("past eight results the page asks, and never drops one by itself", async () => {
  const mod = await loadSaved(fakeStorage({}));
  for (let n = 0; n < mod.SAVED_MAX; n++) assert.equal(mod.saveResult(RESULT(n)), "kept");
  assert.equal(mod.saveResult(RESULT(99)), "full");
  assert.equal(mod.readSaved().length, mod.SAVED_MAX);
  mod.dropResult(RESULT(3));
  assert.equal(mod.saveResult(RESULT(99)), "kept");
  assert.deepEqual(
    mod.readSaved().map((one) => one.label.en),
    [99, 7, 6, 5, 4, 2, 1, 0].map((n) => `loan ${n}`)
  );
});

test("one press deletes every figure of the reader's the site ever kept", async () => {
  const storage = fakeStorage(storedInputs());
  const mod = await loadSaved(storage);
  mod.saveResult(RESULT());
  mod.forgetEverything();
  assert.deepEqual([...storage.map.keys()], []);
  // The last one deleted by hand leaves no empty record either.
  mod.saveResult(RESULT());
  mod.dropResult(RESULT());
  assert.deepEqual([...storage.map.keys()], []);
});

test("a record of results this build cannot read is deleted, not left lying", async () => {
  const record = (kept, v = 1) => JSON.stringify({ v, kept });
  for (const raw of [
    "not json",
    "null",
    record([RESULT()], 2),
    record([{ ...RESULT(), day: "вчера" }]),
    record([{ ...RESULT(), state: null }]),
    record([{ ...RESULT(), label: { bg: "само на български" } }]),
    record(Array.from({ length: 40 }, (_, n) => RESULT(n))),
  ]) {
    const storage = fakeStorage({ vyarno_saved: raw });
    const mod = await loadSaved(storage);
    assert.deepEqual(mod.readSaved(), [], raw.slice(0, 60));
    assert.equal(storage.map.size, 0, `${raw.slice(0, 60)} was left on the device`);
  }
});

test("a browser that stores nothing says so instead of pretending", async () => {
  const mod = await loadSaved(fakeStorage({}, { throwing: true }));
  assert.equal(mod.saveResult(RESULT()), "refused");
  assert.doesNotThrow(() => mod.forgetEverything());
});
