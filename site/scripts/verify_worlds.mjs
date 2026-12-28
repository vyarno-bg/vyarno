/**
 * No sentence goes wrong when the data changes.
 *
 * `verify_copy.mjs` holds what a COPY string may say. This holds what a reader
 * is left with: every page, with the feed, the cities' heads and `llms.txt`,
 * written from figures that are not today's (`worlds.mjs`), in Bulgarian and
 * English, before the reader types anything and after.
 *
 *   1. no figure is missing out of a sentence, whichever file did not arrive;
 *   2. no figure is typed into a sentence, unless it is one that cannot move;
 *   3. no year of ours stays behind when the calendar moves on;
 *   4. no sentence says which way something went, or who is first, and says it
 *      whichever way it goes.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { payloadsFor } from "../src/lib/payloads.js";
import { periodLong } from "../src/lib/format.js";
import { cityRoster } from "../src/lib/view/city.js";
import { NO_ROWS, PAGES, cityHeadText, feedText, figuresText, pageText } from "./page-text.mjs";
import { readPayloads } from "./prerender.mjs";
import { linesOn, sentFrom } from "./sent-examples.mjs";
import { SENTENCES, typedFigures } from "./typed-figures.mjs";
import { aYearOn, firstAtBnb, oneWay, still, without } from "./worlds.mjs";

const published = await readPayloads();
const TODAY = published.cityPrice.as_of;
/** Pages that read no payload, so no release can turn a word on them. */
const COLD = new Set(["legal", "visits", "support", "notfound"]);
const LANGS = ["bg", "en"];
/** The dearest city and the cheapest: one with every figure, one with the fewest. */
const PRICED = cityRoster(published.cityPrice).rows;
const CITIES = [PRICED[0].code, PRICED.at(-1).code];

/**
 * What a reader who takes `pay` home has typed, as each page hands it on. The
 * raise is half of what prices moved by: under them when they rise, and over
 * them when they fall.
 */
const typedOn = (pay, { hicpHeadline }) => ({
  app: [
    {
      earners: [
        { amount: pay, raiseText: (Math.abs(hicpHeadline.headline_rate_pct) / 2).toFixed(1) },
      ],
      earnersDirty: true,
      raiseDirty: true,
      payBasis: "net",
      rent: 400,
      cash: 5000,
      homeOn: true,
      sectorKey: "Education",
    },
  ],
  salary: [{ basis: "net", amount: pay, months: 1 }],
  benefits: [{ basis: "net", typed: String(pay) }],
  taxback: [{ children: 2, disability: true, basis: "net", typed: String(pay), months: 12 }],
  contracts: ["gross", "cost"].map((basis) => ({ basis, typed: String(pay) })),
  squares: [{ sumText: String(80 * pay) }],
  oldmoney: [{ sumText: String(pay), picked: 2010, cityPicked: "varna" }],
  credit: ["pay", "borrow"].map((ask) => ({
    ask,
    amountText: "100000",
    paymentText: "500",
    term: 25,
    rateText: "",
    rateOwn: false,
    netText: String(pay),
    priceText: "125000",
  })),
  rentbuy: [
    {
      rentText: "500",
      priceText: "150000",
      ownText: "40000",
      years: 10,
      rateText: "",
      rateOwn: false,
      term: 25,
      upkeepText: "",
      saveText: "",
      brokerText: "",
      pricePct: 0,
      rentPct: 0,
    },
  ],
  deal: ["buy", "sell"].map((side) => ({
    side,
    priceText: "150000",
    deal: { y: "", m: "", d: "" },
    withLoan: true,
    withBroker: true,
    ownText: "",
    netText: String(pay),
    term: 25,
    valuationText: "",
    transferText: "",
    notaryDrafts: false,
    reliefClaimed: false,
    buyCommissionText: "3",
    how: "bought",
    acquisitionText: "90000",
    acq: { y: "2020", m: "5", d: "15" },
    home: true,
    homesUsed: 0,
    anyUsed: 0,
    sellCommissionText: "3",
  })),
});

/** Every sentence of `pages` under `payloads`, each with where it is. */
async function read(payloads, { day = TODAY, pay = null, served = false, pages = PAGES } = {}) {
  const out = [];
  const keep = (at, sentences) => new Set(sentences).forEach((s) => out.push({ at, s }));
  for (const { name } of pages) {
    for (const lang of LANGS) {
      for (const code of name === "city" ? CITIES : [null]) {
        const page = { name, payloads, lang, props: code ? { code } : {} };
        const at = code ? `${name} ${code}, ${lang}` : `${name}, ${lang}`;
        if (served) keep(`${at}, served`, await pageText(page));
        const opened = await pageText({ ...page, day });
        keep(at, opened);
        for (const [i, typed] of ((pay && typedOn(pay, payloads)[name]) ?? []).entries()) {
          const answered = await pageText({ ...page, day, typed });
          // A page refuses a set of fields it does not know, and opens as it was.
          assert.notDeepEqual(answered, opened, `${name} did not take what \`typedOn\` hands it`);
          keep(`${at}, typed ${i + 1}`, answered);
        }
        keep(`${at}, sent`, sentFrom(name, payloads, day, lang).flatMap(linesOn));
      }
    }
  }
  if (pages !== PAGES) return out;
  for (const lang of LANGS) {
    keep(`the feed, ${lang}`, feedText(payloads, lang));
    for (const code of CITIES) keep(`head of ${code}, ${lang}`, cityHeadText(payloads, code, lang));
  }
  keep("llms.txt, en", figuresText(payloads));
  return out;
}

// A pay over every published one and a pay under them: what a page says of the
// reader's own beside a published figure turns as well.
const UP = read(oneWay(published, 1), { pay: 5000 });
const DOWN = read(oneWay(published, -1), { pay: 150 });
const NOW = read(published, { pay: 1500, served: true });
const LATER = read(aYearOn(published), { day: aYearOn(TODAY), pay: 1500 });
const EARLY = firstAtBnb(published);
const AHEAD = read(EARLY, { pay: 1500 });
const WORLDS = {
  "today's figures": NOW,
  "everything up": UP,
  "everything down": DOWN,
  "nothing moved": read(still(published)),
  "a year on": LATER,
  "a rate БНБ had first": AHEAD,
};
const YEAR = /^(?:19|20)\d\d$/;
/** A sentence with its figures out and its years in: which year was the highest is a claim. */
const wording = (s) =>
  s.replace(/[−+-]?\d{1,3}(?:[ ,]\d{3})+(?!\d)(?:[.,]\d+)?|[−+-]?\d+(?:[.,]\d+)*/g, (n) =>
    YEAR.test(n) ? n : "#"
  );
/** Each sentence once, whatever its figures, with the first place it was found in. */
const lines = (found) =>
  found
    .filter(({ s }, i) => found.findIndex((other) => wording(other.s) === wording(s)) === i)
    .map(({ at, s }) => `\n  ${at}: ${s}`)
    .join("");

// ─── 1 · nothing missing ─────────────────────────────────────────────────────

/**
 * What is left of a sentence when a figure was not there. Prose here has no
 * dash of its own (`verify_copy.mjs` bans it), so a dash among words is one.
 */
const HOLES = [
  /NaN|undefined|(?<!\p{L})null(?!\p{L})|Infinity|\[object|Invalid Date/u,
  /\{[a-z]\w*\}/i,
  /\p{L}{2}[^—]*—|—[^—]*\p{L}{2}/u,
  /(?<!колко|what)(?<=\p{L}|[,:(])\s+(?:%|€(?![\d/]))|\(\s*\)|„\s*“|\s,(?!\d)|\s\.(?=\s|$)/u,
  // A dot between two things with room before it and none after.
  /\s·(?=[\p{L}\d])/u,
  // A year that was not there: «през г.».
  /\p{L}\s+г\.(?!\p{L})/u,
  // A list counted before its file came: «0 стоки и сметки».
  /^0 \p{L}{3}/u,
  // A direction in words and a sign, or a change of nought, say two things. Not
  // so a name and its figure: «от Швеция с −1,6% до България с −7,2%».
  /(?<!\p{L}|\p{Lu}\p{L}* )(?:с(?:ъс)?|by)\s(?:[−-]\d|0(?:[.,]0+)?(?:%|\s€))/u,
  // A unit from the formatter and again from the sentence: «40 от 100 от 100».
  /(от 100|in 100|€|%|г\.)\s+\1/u,
];
const isHole = (s) => s.startsWith(NO_ROWS) || HOLES.some((re) => re.test(s));
const holesIn = (sentences) => sentences.filter(({ s }) => isHole(s));

for (const [world, sentences] of Object.entries(WORLDS)) {
  test(`no sentence has a hole in it: ${world}`, async () => {
    const found = holesIn(await sentences);
    assert.equal(
      found.length,
      0,
      "a figure is missing, its unit is said twice, or its sign contradicts the verb before it. " +
        `Leave the sentence out when the figure is null, and choose the verb from the figure:${lines(found)}`
    );
  });
}

test("a month only БНБ have is never credited to the ЕЦБ", async () => {
  const { ref_period } = EARLY.mortgage.new_business;
  for (const [lang, bank] of [
    ["bg", "ЕЦБ"],
    ["en", "ECB"],
  ]) {
    const month = periodLong(ref_period, lang).replace(/\s/g, " ");
    const dated = (await AHEAD).filter(({ s }) => s.includes(month));
    // A line drawn over both banks' months names each beside its own.
    const wrong = dated.filter(({ s }) => new RegExp(`${bank}\\S*[ ·,]+${month}`).test(s));
    assert.ok(dated.length, `no page has ${month}`);
    assert.equal(wrong.length, 0, `the ЕЦБ have not published ${month}:${lines(wrong)}`);
  }
});

const TABLES_OF_ONE_FILE = new Set(["market", "credit", "prices"]);

test("no sentence has a hole in it when a file did not arrive", async () => {
  const found = [];
  for (const page of PAGES) {
    for (const { key, essential } of page.loads ? payloadsFor(page.loads) : []) {
      // Lists and tables of the one file. No reader gets them without it: the
      // served page stays (`swap.js#showPage`), and a build has it on disk.
      if (essential?.includes(page.loads) && TABLES_OF_ONE_FILE.has(page.name)) continue;
      const left = await read(without(published, key), { pages: [page] });
      found.push(...holesIn(left).map(({ at, s }) => ({ at: `${at}, without ${key}`, s })));
    }
  }
  assert.equal(
    found.length,
    0,
    "a page says this when one of its files does not load. Leave the sentence or the table " +
      "out, or mark the file `essential` in `payloads.js` and the served page stays:" +
      lines(found)
  );
});

test("without the law a sum is worked from, a page prints no such sum", async () => {
  const euro = /\d\s?€|€\s?\d/;
  for (const [name, key, sum] of [
    // The wages НСИ publish are still theirs; a share taken from one is ours.
    ["salary", "payroll", /\d\s?%/],
    ["taxback", "taxRules", euro],
    ["contracts", "payroll", euro],
    ["benefits", "benefits", euro],
  ]) {
    const page = PAGES.filter((p) => p.name === name);
    const worked = (found) => found.filter(({ s }) => sum.test(s));
    assert.ok(worked(await read(published, { pages: page })).length, `${name} works nothing out`);
    const left = worked(await read(without(published, key), { pages: page }));
    assert.equal(left.length, 0, `with no ${key}, and still a sum:${lines(left)}`);
  }
});

// ─── 2 · nothing typed ───────────────────────────────────────────────────────

/**
 * Figures that no release and no refresh can move, and why each cannot. The
 * third of a row is for a count that could, in a head or in `llms.txt`, where
 * no slot reaches: the payload it is held to, so the day it moves is a red run.
 */
const NEVER_MOVES = [
  // what a figure is given on
  [
    /(?<![\d.,])(?:€\s?)?(?:100[ ,]000|1[ ,]?000|100|1)(?![\d.,]*\d)/g,
    "the round sum or the one thing a figure is given on",
  ],
  [/(?<!\d)12[ -](?:месец\p{L}*|месечн\p{L}*|months?)|× 12|12 ×|\/12/gu, "the months in a year"],
  // where a rule is printed
  [
    /(?<!\p{L})(?:чл|ал|т|бр|№|No|art|arts|para|items?|articles?|§§?|issue|Decree|Act|Tariff)\.?,? ?(?:No\. ?)?\$?[\d·][\d.·]*[а-яa-z]?(?:\([\d·]+\))*(?:(?:,| и| до| and| to|–) (?:чл\. |ал\. |т\. |art\. |item )?[\d·][\d.]*[а-яa-z]?(?:\([\d·]+\))*)*(?: от \d+ \p{L}+ \d{4}| (?:от|of|from) (?:\d+ \p{L}+ )?(?:(?:19|20)\d\d|\$\d))?/gu,
    "a citation",
  ],
  [/(?:от )\d+ декември \d{4}|(?:ЕС|EU)\) \d+\/\d+|Labour_[\d.]+/g, "a citation"],
  // who a statistic or a rule is about
  [
    /(?:(?:до|под|на|над|между|от|aged|ages|under|over|to age|age of|between|is|turns?|нямаш|навърши) )?(?:15|25)(?:– ?| до | и | to )(?:34|64|74)|(?:до|под|на|aged|under|over|to age|age of|is|turns?|нямаш|навърши) (?:2|18|30|65)(?=[ -](?:г\.|год|и повече|and over)|\W|$)/gi,
    "the ages a statistic or a rule is defined by",
  ],
  [
    /поне 10 души|по-малко от 10 души|fewer than 10 people|at least 10 people/g,
    "the firms Eurostat's earnings survey covers",
  ],
  [/(?:платените|lowest-paid|highest-paid) 10%/g, "the tenths that survey publishes"],
  [/(?:над|over) 40%/g, "Eurostat's own line for housing costs that are too much"],
  [
    /(?:над|до|over|up to) (?:5|10)(?: (?:до|and up to) (?:5|10))? (?:г|y)\p{L}+/gu,
    "the bands БНБ publish fixed rates in",
  ],
  [
    /с над 120 000 жители|over 120,000 people/g,
    "the cities НСИ publish: verify_copy.mjs counts them",
  ],
  [
    /13-те групи|(?:the|its) 13 (?:spending |COICOP )?(?:groups|divisions)/g,
    "verify_data_contracts.mjs holds the payload to thirteen",
  ],
  [
    /27-те държави|(?:the(?: other)?|among) 27(?: members| EU)?|EU27/g,
    "the EU's members",
    () => published.euCompare.members.length === 27,
  ],
  [/28 области/g, "the oblasts", () => published.regionSalary.regions.length === 28],
  [/(?:ТЕЛК (?:с|от)|disability of) 50%/g, "the disability the relief starts at, by law"],
  [
    /1 (?:дете)|2 деца|2 children|3 или повече деца|3 or more children/g,
    "how many children the reader has",
  ],
  [/преди 1960|before 1960/g, "КСО, чл. 127: who has a second pension"],
  [/10 календарни дни[^.]*6–8|10 calendar days[^.]*6 to 8/g, "arithmetic on a calendar"],
  // days that have been
  [
    /края на 202[05]|(?:end of|since|index from) 2020|December 202[05]|2020 г\.|(?:преди|until|before) 2026|\(2020\)/g,
    "the year the euro came, and the last December before prices took off",
  ],
  [
    /преди 1998|before 1998|5 юли 1999|5 July 1999|от 2002|since 2002|1[.,]95583/g,
    "a day or a rate a law fixed",
  ],
  [/(?:from|от) 2005|2010 or any/g, "the examples /inflacia/ opens on"],
  [
    /от 2000|since 2000/g,
    "the first year of the index",
    () => Object.keys(published.hicpHeadline.index_by_year)[0] === "2000",
  ],
  [/2014-Q2/g, "the survey НСИ ended"],
  [/the year in (?:EURO_BASE|FIRST_ANCHOR|SAVINGS_BASE)_YEAR is \d+/g, "the same two Decembers"],
  [/the year in NSI_REGISTER_YEAR is \d+/g, "when НСИ changed how a city's index is worked out"],
  [/the year in GRACE_MS is \d+/g, "a wait in milliseconds, and no year"],
  [/a table row for 20\d\d/g, "one year's act: `view/salary.js` cites none for a year without one"],
  // ours, and not a reading of anything
  [/30%/g, "our own line for rent and a loan (docs/math.md)"],
  [/(?:последните|last) 30 (?:дни|days)/g, "how far back /posetiteli/ goes"],
  [/(?:след|after) 10 (?:г|y)\p{L}+|5, 10 and 15/gu, "the years /naem-ili-pokupka/ opens on"],
  [/\b0%/g, "the foot of a scale"],
  // worked examples and shapes to type
  [/(?:Пример|Example|например|for example)[^]*/giu, "an example, and said to be one"],
  [
    /^[^]*(?:÷|278|1052|1,052|€75|75 €|7[.,]1%)[^]*$/gu,
    "the rest of an example in the method drawer",
  ],
  [/Apache-2\.0|\b[12](?:st|nd) pillar|grades 5 to 12|(?:от 5|до 12)\./g, "a name"],
];

/** `s` with every figure that cannot move taken out of it. */
const moving = (s) => NEVER_MOVES.reduce((left, [re]) => left.replace(re, "·"), s);

test("a figure in a sentence comes from the data", () => {
  const typed = [];
  for (const { s, at } of typedFigures()) {
    // The legal identity, the regulation's own names, and the counter's code.
    if (at.every((file) => /^src\/(?:lib\/(?:legal|view\/prices)\.js|worker\/)/.test(file)))
      continue;
    if (/\d/.test(moving(s))) typed.push({ at: at[0], s });
  }
  assert.equal(
    typed.length,
    0,
    "typed by hand, so it is still there the day the figure changes. Read it from the " +
      `payload, or say in NEVER_MOVES why it cannot move:${lines(typed)}`
  );
  const moved = NEVER_MOVES.filter(([, , holds]) => holds && !holds()).map(([re]) => String(re));
  assert.deepEqual(moved, [], "the payload no longer gives a count that is typed. Find it with");
});

// ─── 3 · no year left behind ─────────────────────────────────────────────────

/** Digits that say no year of the data: a sum, the day of the build, the day the acts were read. */
const OUR_DAYS =
  /https?:\S+|€\s?\d[\d,.]*|\d[\d\s]*(?:,\d+)?\s€|(?:Вярно|Vyarno) \d{4}|\d{4}-\d\d-\d\d$|(?:прочетохме на|Към|as read on|As of) \d[^,]*20\d\d/g;

test("a year on, no page still says this year's", async () => {
  const [year, later] = [Number(TODAY.slice(0, 4)), await LATER];
  const near = new RegExp(`(?<!\\d)(?:${year - 1}|${year}|${year + 1})(?!\\d)`);
  const same = new Set(later.map(({ at, s }) => `${at}|${s}`));
  const left = [];
  for (const { at, s } of await NOW) {
    // Three words: a sentence, and not a row that the table still has a year on.
    if (COLD.has(at.split(/\W/)[0]) || !/(?:\p{L}{3,}\P{L}.*){2}\p{L}{3}/u.test(s)) continue;
    if (near.test(moving(s.replace(OUR_DAYS, "·"))) && same.has(`${at}|${s}`)) left.push({ at, s });
  }
  assert.equal(
    left.length,
    0,
    "every date in the payloads has moved on by a year and this has not, so the year in it is " +
      `ours. Print the payload's own, or say in NEVER_MOVES why it stands:${lines(left)}`
  );
});

// ─── 4 · nothing frozen ──────────────────────────────────────────────────────

/**
 * Which way it went, which of two is more, and who is first: the words a claim
 * is made in. English gives a thing its name with the same words («price rise»,
 * "a larger share"), so there a comparison needs its second half.
 */
const WAY = {
  bg: /(?<!\p{L})(?:поскъпна(?:ха|л[аои]?)?|поскъпва(?:т|ха)?|поевтиня(?:ха|л[аои]?|ват?)?|вдигна(?:ха|л[аои]?)|(?<!се )пад(?:на|а)(?:ха|т|л[аои]?)?|качи(?:ха|л[аои]?)|нарас(?:на|тна)\p{L}*|порас(?:на|тна)\p{L}*|спад(?:на|ат?)\p{L}*|намаля\p{L}*|увелич(?:и|ава)\p{L}*|раст(?:е|ат)|скочи\p{L}*|изпревар\p{L}*|изостава\p{L}*|рекорд\p{L}*|(?:по|най)-(?:скъп|евтин|висок|нисък|ниск|голям|малък|малк[аи](?!\p{L})|бърз|бавн|бедн|богат)\p{L}*|повечето|(?:първо|последно) място|начело)(?!\p{L})|\d% (?:поскъпван|поевтиняван|ръст|спад)/iu,
  en: /\b(?:rose|risen|fell|fallen|grew|grown|dropped|climbed|jumped|soared|(?:went|gone|go|goes|going) (?:up|down)|(?:in|de)creased|(?:is|are|keep|keeps) (?:rising|falling)|(?:rise|fall)s? (?:by|faster|more|to)|\d% (?:rise|fall|drop|higher|lower|bigger|larger|smaller|dearer|cheaper)|(?:high|low|bigg|small|larg|fast|slow|rich|poor|dear|cheap)er than|(?:high|low|bigg|small|larg|fast|slow|rich|poor|dear|cheap)est|(?:more|most|less|least) (?:expensive|affordable)|records? (?:high|low)|outpaced?|lags?|ahead of|most people|(?:first|last) place)\b/i,
};
/**
 * The same words where they claim nothing: a question, a condition, an example,
 * a hedge, the order of a list, or an extreme with its own figure after it.
 */
const NO_CLAIM = [
  /\?|(?<!\p{L})(?:ако|когато|докато|колко(?:то)?|как(?:во)?|кое|коя|кои|къде|дали|защо)(?!\p{L})/iu,
  /\b(?:if|when|while|how|what|which|where|whether|why)\b/i,
  /(?<!\p{L})(?:пример|например|обикновено|всеки месец|example|usually|every month)(?!\p{L})/iu,
  /половината [^.]*половин|(?:по-високата|по-голямата) от двете|\bhalf\b[^.]*\bhalf\b/iu,
  /(?<!\p{L})от (?:най-)?\p{L}+ (?:до|към) |(?:est|most expensive)(?: \w+)? to (?:the )?\w+est\b/iu,
  /\bmost expensive first\b|est-paid\b/i,
  /най-\p{L}+:? \d|\b(?:high|low)est €?\d/iu,
];

/**
 * Claims that stand whichever way the figures go, and why each does. A row's
 * words are a part of the sentence, any one of them.
 */
const FIXED = [
  {
    why: "a mean of wages sits over the median",
    bg: ["вдигат я най-високите заплати", "заплати вдигат средната"],
    en: ["the highest wages pull it up", "salaries pull the average up"],
  },
  {
    why: "the page draws it only where a wage of the survey's is under the minimum",
    bg: ["преизчислени към днешната средна"],
    en: ["djusted to today's average"],
  },
  { why: "contributions stop at the ceiling", bg: ["над нея държавата взима все по-малка част"] },
  {
    why: "a register of all property holds the homes too",
    bg: ["затова неговото число е"],
  },
  {
    why: "why a quarter is set beside the same quarter: wages have a season",
    bg: ["заплатите растат и през годината"],
  },
  {
    why: "how the chart is read",
    bg: ["най-горе е тази, в която жилищата са поскъпнали най-много", "По-ниско стълбче значи"],
    en: ["need not have the highest prices", "A lower column means"],
  },
  {
    why: "chosen from the count beside it, and prices outran pay in most cities in both worlds",
    bg: ["спрямо заплатите жилищата поскъпнаха"],
  },
  {
    why: "both ways at once, or a place, and the count in it is what turns",
    bg: ["По-скъпо е в # от останалите # града", "място от # града, подредени"],
    en: ["more expensive in # of the other # cities"],
  },
  {
    why: "what was lent, before what was repaid",
    bg: ["По-голямото е сумата на новите жилищни кредити"],
  },
  { why: "insurance and fees come on top", bg: ["В банката ще ти кажат по-голяма месечна сума"] },
  {
    why: "credit.py refuses a run where the ECB's figure is not the bigger",
    bg: ["по-голям, отколкото при БНБ"],
    en: ["larger than BNB counts it"],
  },
  {
    why: "the name of a minimum, or of a maximum",
    bg: ["Най-ниската сума, върху която се"],
    en: [
      "the smallest sum for your occupation",
      "uses the highest until",
      "largest loan",
      "largest share of the price",
    ],
  },
  {
    why: "nine tenths of the gross is more than anybody takes home, and the benefit stops there",
    en: ["so most people get exactly their take-home pay"],
  },
  {
    why: "the two ends of a list of districts",
    bg: ["в най-евтиния квартал"],
    en: ["in the cheapest district"],
  },
  {
    why: "contracts.js takes the lowest rate the law has",
    bg: ["сметнато с най-ниската"],
    en: ["The table takes the lowest"],
  },
  {
    why: "a list from its top, on /kalendar/: whoever is there, it is the highest",
    bg: ["Държавите с най-висока"],
    en: ["countries with the highest"],
  },
  {
    why: "chosen by `view/results.js#basketVerdict`, and `sent-examples.mjs` hands each one in",
    bg: ["При мен поскъпването е", "Най-много го"],
    en: ["For me prices rose", "What pushed it up most", "What pulled it down most"],
  },
  {
    why: "a row of what would have to happen, and not of what did",
    bg: ["след # г.", "още първата година"],
    en: ["after # yrs", "in year #"],
  },
];
const has = (s, part) => s.toLowerCase().includes(part.toLowerCase());

test("a sentence that says which way follows the data", async () => {
  const down = new Set((await DOWN).map(({ at, s }) => `${at}|${wording(s)}`));
  const frozen = [];
  let turned = 0;
  for (const { at, s } of await UP) {
    const lang = at.includes(", en") ? "en" : "bg";
    if (COLD.has(at.split(/\W/)[0]) || !WAY[lang].test(s)) continue;
    if (NO_CLAIM.some((re) => re.test(s))) continue;
    const said = wording(s);
    if (!down.has(`${at}|${said}`)) turned += 1;
    else if (!FIXED.some((row) => row[lang]?.some((part) => has(said, part)))) {
      frozen.push({ at, s });
    }
  }
  assert.equal(
    frozen.length,
    0,
    "said in the same words with every figure rising and Bulgaria first as with every figure " +
      "falling and Bulgaria last. Choose the words from the figure (`words.js`), or say in " +
      `FIXED why it cannot turn:${lines(frozen)}`
  );
  assert.ok(turned, "no claim turned with the figures, so WAY finds none");
});

test("no excuse has outlived its sentence", () => {
  // Against the source and not the page: which of them today's figures draw is the data's.
  const source = SENTENCES.map(({ s }) => wording(s.replaceAll("{}", "#")));
  const said = FIXED.flatMap(({ bg = [], en = [] }) => [...bg, ...en]);
  const idle = [
    ...said.filter((part) => !source.some((s) => has(s, part))),
    ...NEVER_MOVES.filter(([re]) => !SENTENCES.some(({ s }) => s.search(re) >= 0)).map(String),
  ];
  assert.deepEqual(idle, [], "no page says this any more, so nothing needs excusing. Take out");
});
