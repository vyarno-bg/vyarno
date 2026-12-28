/**
 * $lib/format.js — the formatters every figure on the page passes through.
 *
 * **They live in a module so that a test can call them.** As closures inside
 * `App.svelte` they are reachable only by rendering the component, and the rule
 * that matters — a percentage never prints two signs — then has to be held by
 * grepping the source rather than by running the code.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

import {
  number,
  integer,
  euro,
  euroOrder,
  euroSpan,
  moneyExact,
  percentShare,
  rateText,
  percentSigned,
  signed,
  dateLong,
  dateShort,
  period,
  periodLong,
  periodMonths,
  spanMonths,
  monthShort,
  label,
  spaced,
  httpUrl,
  ordinalDay,
  AMOUNT_MAX,
  amountTooBig,
  parseAmount,
  parseDecimal,
  parsePercent,
  provisionText,
  unreadable,
  bnbRelease,
  ecbPage,
  ecbTable,
  decimalText,
  amountText,
  bgIn,
  agreeWith,
  bgWith,
  safeText,
  yearText,
} from "../src/lib/format.js";

const DATA = new URL("../../data/published/", import.meta.url);
import { published } from "./published-payload.mjs";

test("a missing or non-finite value formats as an em dash, never NaN", () => {
  // The calculator renders continuously while someone types, so an empty or
  // half-typed field is an ordinary state that reaches the formatters.
  for (const empty of [null, undefined, NaN, Infinity, -Infinity]) {
    assert.equal(number(empty), "—");
    assert.equal(integer(empty), "—");
    assert.equal(percentSigned(empty), "—");
  }
  assert.equal(dateShort(""), "—");
  assert.equal(dateShort(null), "—");
});

test("a mount's worth of figures builds each formatter once", () => {
  // `toLocaleString` with options builds an Intl formatter per call, and a
  // mount formats thousands of figures: on a phone that is most of a second of
  // /credit/'s and /how/'s main thread. Both doors are counted, because a
  // formatter rebuilt per call through `new Intl.*` costs the same.
  const calls = { toLocaleString: 0, toLocaleDateString: 0, built: 0 };
  const own = {
    number: Number.prototype.toLocaleString,
    date: Date.prototype.toLocaleDateString,
    NumberFormat: Intl.NumberFormat,
    DateTimeFormat: Intl.DateTimeFormat,
  };
  Number.prototype.toLocaleString = function (...args) {
    calls.toLocaleString++;
    return own.number.apply(this, args);
  };
  Date.prototype.toLocaleDateString = function (...args) {
    calls.toLocaleDateString++;
    return own.date.apply(this, args);
  };
  Intl.NumberFormat = function (...args) {
    calls.built++;
    return new own.NumberFormat(...args);
  };
  Intl.DateTimeFormat = function (...args) {
    calls.built++;
    return new own.DateTimeFormat(...args);
  };
  try {
    for (let i = 0; i < 1000; i++) {
      const month = String((i % 12) + 1).padStart(2, "0");
      for (const lang of ["bg", "en"]) {
        number(i / 7, 1, lang);
        integer(i * 997, lang);
        euro(i * 13.5, lang, 2);
        periodLong(`2026-${month}`, lang);
        monthShort(`2025-${month}`, lang);
        dateShort(`2026-${month}-15`, lang);
      }
    }
  } finally {
    Number.prototype.toLocaleString = own.number;
    Date.prototype.toLocaleDateString = own.date;
    Intl.NumberFormat = own.NumberFormat;
    Intl.DateTimeFormat = own.DateTimeFormat;
  }
  assert.deepEqual(
    { toLocaleString: calls.toLocaleString, toLocaleDateString: calls.toLocaleDateString },
    { toLocaleString: 0, toLocaleDateString: 0 }
  );
  assert.ok(calls.built <= 11, `${calls.built} Intl formatters built for 12 000 figures`);
});

test("the decimal separator follows the language", () => {
  assert.match(number(1234.5, 1, "bg"), /1\s?234,5/);
  assert.match(number(1234.5, 1, "en"), /1,234\.5/);
});

test("a БНБ release opens in the reader's language, and a missing one in none", () => {
  const url = "https://www.bnb.bg/AboutUs/PressOffice/POPressReleases/POPRDate/PR_20240911_1_BG";
  assert.equal(bnbRelease(url, "bg"), url);
  assert.equal(bnbRelease(url, "en"), url.replace(/_BG$/, "_EN"));
  for (const lang of ["bg", "en"]) assert.equal(bnbRelease(null, lang), "");
});

test("every ЕЦБ series the payloads carry has a page to open, and nothing else is touched", () => {
  const api = "https://data-api.ecb.europa.eu/service/data/";
  const page = "https://data.ecb.europa.eu/data/datasets/";
  assert.equal(
    ecbPage(`${api}MIR/M.BG.B.A2C.A.B.A.2250.BGN+EUR.N+R?format=jsondata&startPeriod=2020-01`),
    `${page}MIR/MIR.M.BG.B.A2C.A.B.A.2250.EUR.N`
  );
  let seen = 0;
  for (const file of readdirSync(DATA)) {
    const text = readFileSync(new URL(file, DATA), "utf8");
    for (const [url] of text.matchAll(/https:\/\/data-api\.ecb\.[^"]+/g)) {
      const opened = ecbPage(url);
      const [, flow, key] = /datasets\/(\w+)\/(.+)$/.exec(opened) ?? [];
      assert.ok(key?.startsWith(`${flow}.`), `${url} -> ${opened}`);
      assert.ok(!/[+?]/.test(key), `${opened} names two series`);
      seen++;
    }
  }
  assert.ok(seen > 20, `${seen} ЕЦБ addresses in the payloads`);
  const bnb = "https://www.bnb.bg/Statistics/index.htm";
  assert.equal(ecbPage(bnb), bnb);
  assert.equal(ecbPage(null), "");
  // The same query as a table, for a series over years.
  assert.equal(
    ecbTable(`${api}MIR/K?format=jsondata&startPeriod=2020-01`),
    `${api}MIR/K?format=csvdata&startPeriod=2020-01`
  );
  assert.equal(ecbTable(bnb), bnb);
  assert.equal(ecbTable(null), "");
});

test("integer() rounds rather than truncating", () => {
  assert.equal(integer(1999.6, "en"), "2,000");
  assert.equal(integer(-0.6, "en"), "−1");
});

test("a figure that prints as zero prints without a sign", () => {
  // «-0,0%» and «-0» name a direction none of their digits shows, beside a
  // «0,0%» for a figure as small the other way. `signed` already refuses it.
  assert.equal(number(-0.04, 1, "bg"), "0,0");
  assert.equal(integer(-0.4, "en"), "0");
  assert.equal(number(-0, 2, "en"), "0.00");
  // A digit that is not zero keeps the sign it rounds to.
  assert.equal(number(-0.05, 1, "en"), "−0.1");
  // And the sign is `signed`'s minus: the hyphen reads as a dash beside a figure.
  assert.equal(number(-12.34, 1, "bg"), "−12,3");
  assert.equal(integer(-1234, "en"), "−1,234");
});

test("a decimal typed in either notation parses to the same number", () => {
  // The comma is what a Bulgarian reader types, and until the two decimal
  // fields stopped being `type="number"` the browser deleted it before this
  // could see it — «2,75» reaching the mortgage row as 275.
  assert.equal(parseDecimal("2,75"), 2.75);
  assert.equal(parseDecimal("2.75"), 2.75);
  assert.equal(parseDecimal("-0,5"), -0.5);
  // Off this very page: `integer()` groups thousands with a space, and the one
  // it uses is non-breaking.
  assert.equal(parseDecimal("34 102"), 34102);
  assert.equal(parseDecimal("34 102"), 34102);
  assert.equal(parseDecimal("34 102"), 34102);
});

test("a decimal that could mean two things parses to neither", () => {
  // «1,234» is one thousand two hundred and thirty-four to an English reader
  // and 1.234 to a Bulgarian one. Both separators in one string is the case
  // where guessing gets it wrong for half the readers, so nothing is guessed.
  assert.ok(Number.isNaN(parseDecimal("1,234.5")));
  assert.ok(Number.isNaN(parseDecimal("1.234,5")));
  // And the ordinary refusals. `parseFloat` answers 3 to the first of these
  // and 1.2 to the second, which is a number quietly made out of something
  // that is not one.
  assert.ok(Number.isNaN(parseDecimal("3,5%")));
  assert.ok(Number.isNaN(parseDecimal("1.2.3")));
  assert.ok(Number.isNaN(parseDecimal("")));
  assert.ok(Number.isNaN(parseDecimal(null)));
});

test("an amount keeps its figure and drops the unit beside it", () => {
  // The failure this exists for: `type="number"` deleted the comma and closed
  // the gap, so a reader typing their real «1 200,50» was told they earn
  // €120 050 — and the tax wedge, the percentile, the rent burden and the
  // affordability line all followed it.
  assert.equal(parseAmount("1 200,50"), 1200.5);
  assert.equal(parseAmount("1 200,50"), 1200.5);
  assert.equal(parseAmount("1200.50"), 1200.5);
  assert.equal(parseAmount("1450"), 1450);
  // Pasted off a payslip, a listing, or the results card on this very page.
  assert.equal(parseAmount("€1 200,50"), 1200.5);
  assert.equal(parseAmount("1 200 EUR"), 1200);
  assert.equal(parseAmount("1200 евро"), 1200);
  // The unit strip is `parseAmount`'s alone. A rate is a percentage, and one
  // that accepted «€2,75» would be reading a figure out of something that is
  // not one.
  assert.ok(Number.isNaN(parseDecimal("€2,75")));
});

test("a figure in another currency is no figure", () => {
  // «1 956 лв.» with its unit dropped is €1 956, about twice the pay it names,
  // and nothing on the page would say so.
  for (const typed of ["1 956 лв.", "1956 лева", "BGN 1,956.00", "$1200"]) {
    assert.equal(parseAmount(typed), null, typed);
  }
});

test("a number is digits and one separator, never what `Number` makes of it", () => {
  // `Number` reads «1e5» as 100 000 and «0x10» as 16: a salary the box never
  // showed, priced through every row in the second person.
  for (const typed of ["1e5", "0x10", "0b11", "Infinity", "1_000"]) {
    assert.ok(Number.isNaN(parseDecimal(typed)), typed);
    assert.equal(parseAmount(typed), null, typed);
  }
  // What a reader types on the way to a number still reads.
  assert.equal(parseDecimal("1200,"), 1200);
  assert.equal(parseDecimal(",5"), 0.5);
  assert.equal(parseDecimal("+3,5"), 3.5);
});

test("an amount grouped in thousands reads as thousands in either notation", () => {
  // The English page writes «1,164 €» and the Bulgarian one is often typed
  // «1.500», and both reached the model as 1.5 and 1.164: a salary of €2
  // net, savings of €10, in the second person. A euro amount has cents, so a
  // separator followed by exactly three digits is a group in both languages.
  assert.equal(parseAmount("1,500"), 1500);
  assert.equal(parseAmount("1.500"), 1500);
  assert.equal(parseAmount("€10,000"), 10000);
  assert.equal(parseAmount("1,234,567"), 1234567);
  assert.equal(parseAmount("1,234.56"), 1234.56);
  assert.equal(parseAmount("1.234,5"), 1234.5);
  // What stays a decimal: a fraction of one or two digits, and a leading zero.
  assert.equal(parseAmount("1,50"), 1.5);
  assert.equal(parseAmount("0,500"), 0.5);
  // Groups that are not groups are refused rather than guessed at.
  assert.equal(parseAmount("1,500,50"), null);
  assert.equal(parseAmount("1,50.000"), null);
  // A percentage has no cents, so the rate and the raise keep the plain rule.
  assert.equal(parseDecimal("1,500"), 1.5);
});

test("an amount nobody answered is null, and a negative one is refused", () => {
  // `null` and not NaN: it is what `stores.js#isAmount` accepts off the disk,
  // so clearing a box lands in a state the rest of the page already handles.
  assert.equal(parseAmount(""), null);
  assert.equal(parseAmount("abc"), null);
  assert.equal(parseAmount(null), null);
  // Refused rather than clamped: showing 500 for a typed −500 would put a
  // figure in the box the reader did not type.
  assert.equal(parseAmount("-500"), null);
  assert.equal(parseAmount("0"), 0);
  // And so is one past what a box takes, with a sentence of its own: told «a
  // number goes here», a reader with a key held down looks for a letter.
  assert.equal(parseAmount(String(AMOUNT_MAX)), AMOUNT_MAX);
  assert.equal(parseAmount(String(AMOUNT_MAX + 1)), null);
  assert.equal(amountTooBig("1850,50"), false);
  assert.equal(amountTooBig("185050185050"), true);
});

test("whatever the page prints reads back in the field it belongs in", () => {
  // A figure copied off the page and pasted into a box is the figure it was:
  // the formatters write U+2212, a no-break or narrow group space, a percent
  // sign and a euro sign, and the parsers take each of them. Generated, so the
  // formatters' own output is the case list. Percentages stay under 1000: past
  // it the English page groups «1,234.5», which `parseDecimal` refuses for
  // carrying both separators, and no rate or raise reaches it.
  let seed = 7;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 1500; i++) {
    const pct = (next() * 2 - 1) * 999;
    const money = next() * 10 ** Math.ceil(next() * 7);
    for (const lang of ["bg", "en"]) {
      for (const digits of [0, 1, 2]) {
        const slack = 0.5 / 10 ** digits + 1e-9;
        for (const printed of [
          number(pct, digits, lang),
          signed(pct, digits, lang),
          percentSigned(pct, digits, lang),
          percentShare(pct, digits, lang),
        ]) {
          const read = parsePercent(printed);
          assert.ok(Math.abs(read - pct) <= slack, `«${printed}» read as ${read}, not ${pct}`);
          assert.equal(unreadable(printed, parsePercent), false, printed);
        }
      }
      assert.equal(parsePercent(decimalText(pct, lang)), pct);
      for (const printed of [euro(money, lang), integer(money, lang)]) {
        const read = parseAmount(printed);
        assert.ok(Math.abs(read - money) <= 0.5, `«${printed}» read as ${read}, not ${money}`);
      }
      const cents = Math.round(money * 100) / 100;
      for (const printed of [
        euro(cents, lang, 2),
        number(cents, 2, lang),
        amountText(cents, lang),
      ]) {
        assert.equal(parseAmount(printed), cents, printed);
      }
    }
  }
  // The page's minus is a minus everywhere a hyphen is one, refusals included.
  assert.equal(parseDecimal("−0,5"), -0.5);
  assert.equal(parseAmount(euro(-500, "bg")), null);
});

test("a box is unreadable once it holds a finished figure neither parser accepts", () => {
  for (const typed of ["abc", "-5", "1,2,3", "12 лв. и нещо"]) {
    assert.equal(unreadable(typed, parseAmount), true, typed);
  }
  // Empty is unanswered, and each of the others is one keystroke short of a
  // figure both parsers read. A note that flashes there fires on every decimal.
  for (const typed of ["", "  ", "1850", "1 200,50", "1200,", "1.500,", "-", "+"]) {
    assert.equal(unreadable(typed, parseAmount), false, typed);
  }
  assert.equal(unreadable("-3,5", parseDecimal), false);
  assert.equal(unreadable("3,5%", parseDecimal), true);
  // The page's own minus, half typed, is the hyphen's case.
  assert.equal(unreadable("−", parsePercent), false);
});

test("a field is handed the number back in the reader's own notation", () => {
  // The rate box sits directly above a hint reading «2,41%». It showed "2.41".
  assert.equal(decimalText(2.41, "bg"), "2,41");
  assert.equal(decimalText(2.41, "en"), "2.41");
  // A law's rate, however many decimals the act gives it: 0.07 × 100 is not 7.
  assert.deepEqual(
    [0.1, 0.07, 0.125, 0.0033, 1].map((rate) => rateText(rate, "bg")),
    ["10", "7", "12,5", "0,33", "100"]
  );
  assert.equal(rateText(0.125, "en"), "12.5");
  assert.equal(decimalText(25, "bg"), "25");
  // Empty, never "NaN" or "—": this goes back into an input the reader edits.
  assert.equal(decimalText(NaN, "bg"), "");
  assert.equal(decimalText(undefined, "bg"), "");
});

test("percentSigned never prints two signs, whichever way the number goes", () => {
  // The bug this exists to prevent: `+{number(x)}%` renders «+−5,0%» as soon
  // as x is negative, and both operands can be — a pay cut is typeable, and a
  // basket weighted onto falling groups makes personal inflation negative.
  assert.equal(percentSigned(5, 1, "en"), "+5.0%");
  assert.equal(percentSigned(-5, 1, "en"), "−5.0%");
  for (const x of [12.34, -12.34, 0, -0.04, -0.05, 0.05]) {
    const rendered = percentSigned(x, 1, "en");
    const signs = rendered.match(/[+−-]/g) ?? [];
    assert.ok(signs.length <= 1, `${rendered} carries ${signs.length} signs`);
  }
});

test("a percentage that rounds to zero is printed without a direction", () => {
  // Eurostat publishes the divisions' annual rates to one decimal, and
  // «Облекло и обувки» is 0.0 in the payload this ships with: the basket read
  // «CP03 · +0,0%», a plus over digits saying prices did not move. The pair
  // either side of it is the reason the sign cannot stay: +0.04 and −0.04
  // print the same magnitude, so a signed rendering hands a reader «+0,0%»
  // and «−0,0%» and asks them to tell the two apart on the sign alone.
  assert.equal(percentSigned(0, 1, "en"), "0.0%");
  assert.equal(percentSigned(0.04, 1, "en"), "0.0%");
  assert.equal(percentSigned(-0.04, 1, "en"), "0.0%");
  assert.equal(percentSigned(0, 0, "en"), "0%");
  assert.equal(percentSigned(0.4, 0, "en"), "0%");

  // And the sign comes back the moment a digit does. This is the half-way
  // case, where deriving the sign by rounding `x` a second time disagrees with
  // the rendering: `Math.round(-0.5)` is `-0` and would drop the minus off a
  // figure printed as 0.1.
  assert.equal(percentSigned(0.05, 1, "en"), "+0.1%");
  assert.equal(percentSigned(-0.05, 1, "en"), "−0.1%");
  assert.equal(percentSigned(-0.05, 1, "bg"), "−0,1%");
});

test("the minus is U+2212, matching the tables it sits beside", () => {
  // The locale's own hyphen is narrower and reads as a dash mid-sentence.
  assert.ok(percentSigned(-1, 1, "bg").startsWith("−"));
});

test("a share takes no plus, and its minus is the site's own", () => {
  // A share of something is not a change in it, so the signed formatter is
  // wrong here in both directions: «+55,7%» over the part of the money that was
  // borrowed invents a movement nobody measured, and `number` would hand the
  // one year households repaid more than they took out `toLocaleString`'s
  // U+002D, the narrow hyphen the rule above exists to keep off the page.
  assert.equal(percentShare(55.712, 1, "bg"), "55,7%");
  assert.equal(percentShare(55.712, 0, "en"), "56%");
  assert.equal(percentShare(-20.272, 1, "bg"), "−20,3%");
  assert.ok(!percentShare(8.8, 1, "en").includes("+"), "a share came back with a direction on it");
  assert.ok(!percentShare(-1, 1, "en").includes("-"), "a share took the locale's hyphen");
  assert.equal(percentShare(null), "—");
});

test("dateShort renders a readable day-month-year in both languages", () => {
  // Both halves written out, because the month is the part that varies: a
  // pattern with `.*` between the day and the year matches every month style
  // Intl offers, «17 July 2026» included. bg-BG renders a short month and a
  // numeric one identically, so the English half is the one that pins it.
  assert.equal(dateShort("2026-07-17", "en"), "17 Jul 2026");
  assert.equal(dateShort("2026-07-17", "bg"), "17.07.2026 г.");
});

test("a published day is the same day in every reader's zone", () => {
  // An ISO day parses to midnight UTC, so a clock behind it renders the day
  // before: every `as_of` in the data panel, имот.bg's «обновена на», the ДВ
  // issue the payroll table comes from and the day the БНБ limits came into
  // force all read a day early across the Americas. Two of those are records a
  // reader is meant to look up with, where a day off is the wrong record.
  //
  // **The zone is set here because CI's is UTC**, which is the one zone that
  // cannot see this: the assertion above passes either way, and did.
  // `periodLong` is asserted beside it because it has pinned UTC all along —
  // the pair is what shows the rule is the module's rather than this function's.
  const tz = process.env.TZ;
  try {
    for (const zone of ["America/New_York", "Pacific/Honolulu", "Pacific/Auckland", "UTC"]) {
      process.env.TZ = zone;
      assert.equal(dateShort("2026-08-21", "bg"), "21.08.2026 г.", zone);
      assert.equal(dateShort("2026-01-01", "en"), "1 Jan 2026", zone);
      assert.equal(periodLong("2026-08", "bg"), "август 2026\u00a0г.", zone);
    }
  } finally {
    // Restored rather than left set: `node --test` runs a file's tests in one
    // process, so a zone left behind here is a zone every test after it runs in.
    if (tz === undefined) delete process.env.TZ;
    else process.env.TZ = tz;
  }
});

test("a monthly reference period is spoken as its own month, in both languages", () => {
  // Nobody reads «2026-06» as June, so the banner, the strip and the explainer
  // all say the month — and the render suites that read those back build their
  // expected string by calling this, which is why a month-index slip has to be
  // caught by a string written out rather than derived.
  assert.equal(periodLong("2026-06", "bg"), "юни 2026\u00a0г.");
  assert.equal(periodLong("2026-06", "en"), "June 2026");
  // A quarter as its months, for a reader who does not count in quarters.
  assert.equal(periodMonths("2026-Q2", "bg"), "април–юни 2026\u00a0г.");
  assert.equal(periodMonths("2026-Q4", "en"), "October–December 2026");
  assert.equal(periodMonths("2026-06", "bg"), "юни 2026\u00a0г.");
  assert.equal(periodMonths("<b>", "en"), "—");
  assert.equal(periodLong("2026-01", "bg"), "януари 2026\u00a0г.");
  assert.equal(periodLong("2026-01", "en"), "January 2026");
  // A day in words never leaves its number at the end of a line.
  assert.equal(dateLong("2027-01-01", "bg"), "1\u00a0януари 2027\u00a0г.");
  assert.equal(dateLong("2027-12-31", "en"), "31\u00a0December 2027");
  // December is the month an off-by-one moves into the WRONG YEAR — every other
  // month it only misnames, and «януари 2027 г.» over November's reading dates
  // the whole page thirteen months out.
  assert.equal(periodLong("2026-12", "bg"), "декември 2026\u00a0г.");
  assert.equal(periodLong("2026-12", "en"), "December 2026");
  // A quarter as each language writes one: НСИ's Roman numeral and the «г.»
  // the month carries in Bulgarian, "Q1" in English. A bare year is itself.
  assert.equal(periodLong("2026-Q1", "bg"), "I трим. 2026\u00a0г.");
  // Eurostat's half-years, the minimum wage's periods.
  assert.equal(periodLong("2026-S1", "bg"), "I полугодие 2026\u00a0г.");
  assert.equal(periodLong("2026-S2", "en"), "H2 2026");
  assert.equal(period("2026-S2"), "2026-S2");
  assert.equal(period("2026-S3"), "—");
  assert.equal(periodLong("2026-Q4", "bg"), "IV трим. 2026\u00a0г.");
  assert.equal(periodLong("2026-Q1", "en"), "Q1 2026");
  assert.equal(periodLong("2026", "bg"), "2026");
  // Anything outside the pipeline's period shape is the em dash `period()`
  // returns, because these land inside `{@html …}` alongside copy that carries
  // markup — the same property, so usable in the same places.
  for (const bad of ["", null, undefined, "2026-6", "<b>2026</b>", "2026-Q5"]) {
    assert.equal(periodLong(bad, "bg"), "—", String(bad));
    assert.equal(periodLong(bad, "en"), "—", String(bad));
  }
});

test("a quarter in a sentence is said by its months", () => {
  assert.equal(periodMonths("2026-Q3", "bg"), "юли–септември 2026\u00a0г.");
  assert.equal(periodMonths("2026-Q3", "en"), "July–September 2026");
  assert.equal(periodMonths("2026-Q1", "bg"), "януари–март 2026\u00a0г.");
  assert.equal(periodMonths("2026-Q4", "en"), "October–December 2026");
  // Down a table's side, where the long months push the figures off a phone.
  assert.equal(periodMonths("2026-Q4", "bg", "short"), "окт–дек 2026\u00a0г.");
  assert.equal(periodMonths("2026-Q1", "en", "short"), "Jan–Mar 2026");
  // Everything else is the long form, the refusal of a bad period included.
  for (const value of ["2026-06", "2026-S1", "2026", "2026-Q5", null]) {
    assert.equal(periodMonths(value, "bg"), periodLong(value, "bg"), String(value));
  }
});

test("a run of quarters is said by the month it opens on and the one it closes on", () => {
  assert.equal(spanMonths("2005-Q1", "2026-Q2", "bg"), "януари 2005\u00a0г. – юни 2026\u00a0г.");
  assert.equal(spanMonths("2005-Q4", "2026-Q3", "en"), "October 2005 – September 2026");
  assert.equal(spanMonths("2015-02", "2026-11", "en"), "February 2015 – November 2026");
  assert.equal(spanMonths("2012", "2025", "bg"), "2012 – 2025");
});

test("a month in a narrow control, and имот.bg's own date, read the language's way", () => {
  // The anchor select printed «2025.10 → 2026.10» and its hint «до 2026-10»:
  // neither is how Bulgarian or English writes a month. The range keeps the
  // width a 360px phone has for it, so Bulgarian takes its own numeric order.
  assert.equal(monthShort("2025-10", "bg"), "10.2025");
  assert.equal(monthShort("2025-10", "en"), "Oct 2025");
  assert.equal(monthShort("2026-12", "en"), "Dec 2026");
  assert.equal(monthShort("2026", "bg"), "2026", "a year is not a month");
  assert.equal(monthShort("<b>", "bg"), "—");
  // имот.bg stamps «12.11.2026», which `new Date` reads as December 11th.
  assert.equal(dateShort("12.11.2026", "bg"), dateShort("2026-11-12", "bg"));
  assert.equal(dateShort("12.11.2026", "en"), "12 Nov 2026");
  assert.equal(dateShort("1.2.2026", "en"), "1 Feb 2026");
});

test("a day of the month takes the ordinal ending its own language gives it", () => {
  // The rent row prints «до {day} число», and `rentDays` can return any day
  // from 1 to 30. One suffix written into the copy was wrong for eight of the
  // thirty in Bulgarian and six in English — «1-о число» where a reader expects
  // «1-во», "21th" where one expects "21st".
  assert.equal(ordinalDay(1, "bg"), "1-во");
  assert.equal(ordinalDay(2, "bg"), "2-ро");
  assert.equal(ordinalDay(3, "bg"), "3-то");
  assert.equal(ordinalDay(4, "bg"), "4-то");
  assert.equal(ordinalDay(5, "bg"), "5-о");
  assert.equal(ordinalDay(7, "bg"), "7-мо");
  assert.equal(ordinalDay(8, "bg"), "8-мо");
  assert.equal(ordinalDay(21, "bg"), "21-во");
  assert.equal(ordinalDay(23, "bg"), "23-то");
  assert.equal(ordinalDay(30, "bg"), "30-о");

  assert.equal(ordinalDay(1, "en"), "1st");
  assert.equal(ordinalDay(2, "en"), "2nd");
  assert.equal(ordinalDay(3, "en"), "3rd");
  assert.equal(ordinalDay(4, "en"), "4th");
  assert.equal(ordinalDay(21, "en"), "21st");
  assert.equal(ordinalDay(30, "en"), "30th");
});

test("the teens keep the plain ending, which the last digit alone gets wrong", () => {
  // 11 to 19 are единадесето…деветнадесето and eleventh…nineteenth: the ending
  // the last digit would hand them (-во, -ро, -то, -мо / st, nd, rd) is the one
  // thing that must not happen there.
  for (const [day, bg] of [
    [11, "11-о"],
    [12, "12-о"],
    [13, "13-о"],
    [14, "14-о"],
    [17, "17-о"],
    [18, "18-о"],
  ]) {
    assert.equal(ordinalDay(day, "bg"), bg);
    assert.equal(ordinalDay(day, "en"), `${day}th`);
  }
});

test("every day the rent row can print is an ordinal, in both languages", () => {
  // `mirror.js#rentDays` clamps to 1..30, so this is the whole domain rather
  // than a sample of it.
  for (let day = 1; day <= 30; day += 1) {
    assert.match(ordinalDay(day, "bg"), /^\d+-(во|ро|то|мо|о)$/, `BG day ${day}`);
    assert.match(ordinalDay(day, "en"), /^\d+(st|nd|rd|th)$/, `EN day ${day}`);
  }
  // A place among the 27 members reaches 27 and 28: двадесет и седмо, и осмо.
  assert.equal(ordinalDay(27, "bg"), "27-мо");
  assert.equal(ordinalDay(28, "bg"), "28-мо");
  assert.equal(ordinalDay(null, "bg"), "—");
  assert.equal(ordinalDay(NaN, "en"), "—");
});

test("«във» is written where Bulgarian writes it, and «в» everywhere else", () => {
  // Four of имот.bg's twenty-seven cities and four of НСИ's twenty-eight
  // области begin with В, so a copy string carrying a bare «в» before the slot
  // is ungrammatical for one reader in seven — «в Варна», on the card they came
  // for. The rule lives here rather than as four names in `content.js` because
  // the cities are data: имот.bg add and retire them, and a list goes stale on
  // a refresh nobody connects to it.
  for (const word of ["Варна", "Видин", "Враца", "Велико Търново", "Франция", "фабрика"]) {
    assert.equal(bgIn(word), "във", word);
  }
  for (const word of ["София", "Бургас", "Пловдив", "Русе", "Ямбол", "Хасково"]) {
    assert.equal(bgIn(word), "в", word);
  }
  // The empty state is «в», which is what a sentence with no place in it would
  // have carried anyway.
  for (const empty of ["", null, undefined, "  "]) assert.equal(bgIn(empty), "в");
  assert.equal(bgIn(" Варна"), "във", "a leading space defeated the rule");
});

test("every city and every област the payloads publish gets the right preposition", () => {
  // Over the collection rather than over six names I happened to think of: a
  // city added upstream is covered by this the day it lands, and a rule that
  // was wrong for one of the twenty-seven would show on that city's card only.
  const prices = published("city_price");
  const regions = published("region_salary");
  if (!prices || !regions) return;
  const names = [...prices.cities.map((c) => c.bg_name), ...regions.regions.map((r) => r.bg_name)];
  assert.ok(names.length > 0);
  for (const name of names) {
    assert.equal(bgIn(name), /^[ВФ]/.test(name) ? "във" : "в", name);
  }
});

test("a fetched string cannot carry markup into a template", () => {
  // An област's name is the one value on the page that is TEXT and comes from a
  // publisher. Every other substitution is a number, a date or one of our own
  // COPY strings, which is what makes rendering the templates through `{@html}`
  // safe at all. Escaped rather than trusted: the payload is a file on a CDN,
  // and "НСИ would never" is the assumption that makes a fetched value
  // dangerous to interpolate.
  assert.equal(safeText("<b>x</b>"), "&lt;b&gt;x&lt;/b&gt;");
  assert.equal(safeText('" onload="alert(1)'), "&quot; onload=&quot;alert(1)");
  assert.equal(safeText("A & B"), "A &amp; B");
  assert.equal(safeText("it's"), "it&#39;s");
  // The ampersand goes first, or the escapes escape each other.
  assert.equal(safeText("&lt;"), "&amp;lt;");
  assert.equal(safeText("Велико Търново"), "Велико Търново");
  for (const empty of [null, undefined]) assert.equal(safeText(empty), "");
});

test("a publisher's label reaches the DOM only in the shape a label has", () => {
  // `PayField.svelte` renders НСИ's sector name through `{@html …}`, because the
  // copy around it carries markup. So this admits what a label looks like rather
  // than escaping what it is handed: escaping would let anything through in a
  // mangled form, and a name that is not a name renders as a visibly missing one
  // instead. The whole string has to match — a rule that merely FINDS letters
  // somewhere passes «<img src=x onerror=alert(1)>Търговия», which is the case
  // the `{@html}` makes expensive.
  assert.equal(label("<img src=x onerror=alert(1)>Търговия"), "—");
  assert.equal(label("Търговия<script>alert(1)</script>"), "—");
  assert.equal(label("Образование\n<b>x</b>"), "—");
  assert.equal(label("x".repeat(121)), "—", "a label with no end to it is not a label");
  for (const empty of ["", "   ", null, undefined]) assert.equal(label(empty), "—", String(empty));
});

test("every sector name НСИ publishes survives the label rule intact", () => {
  // The other half of the shape: too strict and a real sector renders as an em
  // dash on the card the reader came for. Over the collection rather than over
  // names I picked, because the ones that would trip it are the ones with НСИ's
  // own punctuation — «Доставяне на води;канализационни услуги,управление на
  // отпадъци и възстановяване» carries a semicolon and an unspaced comma.
  const sectors = published("sector_salary");
  if (!sectors) return;
  assert.ok(sectors.sectors.length > 0);
  for (const s of sectors.sectors) {
    assert.equal(label(s.bg_name), s.bg_name);
    assert.equal(label(s.en_name), s.en_name);
  }
});

test("the euro sign goes where each language puts it, in a figure and in a sentence", () => {
  // Both orders shipped in both languages: «1850 € нето» beside «≈ €2373» in
  // Bulgarian, and "1,850 € net" in English. One formatter owns the placement,
  // and `t()` runs every filled template through `euroOrder`, so a COPY string
  // written either way reads the language's way. The no-break space keeps a
  // Bulgarian line from ending on the figure with its sign on the next one.
  assert.equal(euro(1851, "bg"), "1851\u00a0€");
  assert.equal(euro(12345, "bg"), "12\u00a0345\u00a0€");
  assert.equal(euro(1851, "en"), "€1,851");
  assert.equal(euro(-522.5, "bg", 2), "−522,50\u00a0€");
  assert.equal(euro(-522.5, "en", 2), "−€522.50", "the minus stands outside the sign");
  assert.equal(euro(-0.2, "en"), "€0", "a minus on a zero names no direction");
  assert.equal(euro(NaN, "bg"), "—");
  assert.deepEqual(
    [1500, 1499.9999999, 398.81, 62.5, null].map((x) => moneyExact(x, "en")),
    ["€1,500", "€1,500", "€398.81", "€62.50", "—"]
  );

  assert.equal(
    euroOrder("около <b>€12\u00a0345</b> на месец", "bg"),
    "около <b>12\u00a0345\u00a0€</b> на месец"
  );
  assert.equal(euroOrder("1850 € нето", "bg"), "1850\u00a0€ нето");
  assert.equal(euroOrder("brings home <b>1,851 €</b> net", "en"), "brings home <b>€1,851</b> net");
  assert.equal(euroOrder("−522.50 € deducted", "en"), "−€522.50 deducted");
  assert.equal(euroOrder("€450/mo rent", "en"), "€450/mo rent");
  for (const lang of ["bg", "en"]) {
    assert.equal(
      euroOrder("цена (€/м²)", lang),
      "цена (€/м²)",
      "a unit with no figure is not moved"
    );
  }
});

test("a remembered amount of money comes back with its cents as two digits", () => {
  // A salary typed as «1 850,50» was put back in the box as «1850,5», which is
  // five cents to anyone reading it. Whole euros stay bare, a sum the
  // arithmetic left a float hair off a cent still shows its cent, and a figure
  // typed finer than a cent is not rounded behind the reader's back.
  assert.equal(amountText(1850.5, "bg"), "1850,50");
  assert.equal(amountText(1850.5, "en"), "1850.50");
  assert.equal(amountText(1850, "bg"), "1850");
  assert.equal(amountText(0.1 + 0.2, "bg"), "0,30");
  assert.equal(amountText(1850.567, "bg"), "1850,567");
  assert.equal(amountText(NaN, "bg"), "");
  assert.equal(parseAmount(amountText(1850.5, "bg")), 1850.5, "the box still parses to its amount");
});

test("a sector name reaches the reader with its punctuation spaced, and nothing else", () => {
  // НСИ write «води;канализационни услуги,управление» and "Agriculture,forestry",
  // and the picker printed them so. Over every name they publish: no comma or
  // semicolon runs into a word, the gate still admits the result, and taking
  // the inserted spaces back out returns their label, so no word is touched.
  assert.equal(spaced("a,b;c"), "a, b; c");
  assert.equal(spaced("1,5 и 2"), "1,5 и 2", "a decimal comma is not a list");
  const sectors = published("sector_salary");
  if (!sectors) return;
  const unspace = (s) => s.replace(/([;,]) (?=\p{L})/gu, "$1");
  for (const s of sectors.sectors) {
    for (const name of [s.bg_name, s.en_name]) {
      assert.doesNotMatch(spaced(name), /[;,]\p{L}/u, name);
      assert.equal(label(spaced(name)), spaced(name), name);
      assert.equal(unspace(spaced(name)), unspace(name), name);
    }
  }
});

test("a source link is a web address or it is no link at all", () => {
  // Every source link on the page comes out of a published payload's
  // `source_url` and is rendered inside `{@html …}` copy. A scheme that is not
  // http(s) reaches an `href` as itself, and `javascript:` in an href is script
  // the reader runs by clicking a citation.
  assert.equal(httpUrl("javascript:alert(1)"), "");
  assert.equal(httpUrl("data:text/html,<script>alert(1)</script>"), "");
  assert.equal(httpUrl("vbscript:msgbox(1)"), "");
  // Not a URL at all, and the empty states — "" rather than an em dash, because
  // this goes into an `href` where a dash would be a broken relative link.
  for (const none of ["", "  ", "nsi.bg/x", null, undefined]) {
    assert.equal(httpUrl(none), "", String(none));
  }
  assert.equal(httpUrl("https://www.nsi.bg/x"), "https://www.nsi.bg/x");
  assert.equal(httpUrl("http://www.nsi.bg/x"), "http://www.nsi.bg/x");
});

test("every source_url the payloads publish survives as itself", () => {
  // The other half again: a rule that refused one of these would drop the
  // attribution link the licence conditions rest on (`docs/legal.md`), on a
  // page that still renders. Eurostat's carry a query string and имот.bg's a
  // path per city, so the collection is the check rather than one example.
  for (const name of ["hicp_categories", "mortgage", "region_salary", "city_price"]) {
    const payload = published(name);
    if (!payload) continue;
    assert.equal(httpUrl(payload.source_url), payload.source_url, name);
  }
});

test("a year prints without a thousands separator", () => {
  // `integer()` groups by locale, and this is the only place the page prints a
  // year out of a payload — имот.bg's per-city baseline, which is data rather
  // than a constant.
  assert.equal(yearText(2015), "2015");
  // The failure it exists for, on the locale that has it: en-GB groups four
  // digits and bg-BG does not, so a year through `integer()` reads «2,015» to
  // an English reader and correctly to a Bulgarian one — which is exactly the
  // shape of bug that ships, because whoever writes it reads the other side.
  assert.equal(integer(2015, "en"), "2,015");
  assert.equal(yearText(2015), integer(2015, "bg"));
  assert.equal(yearText("2003"), "2003");
  assert.equal(yearText(2026.4), "2026");
  for (const none of [0, -5, null, undefined, NaN, "later"]) assert.equal(yearText(none), "");
});

test("«със» stands before the amounts read with a с, and «с» before the rest", () => {
  for (const n of [7, 7.4, 17, 71, 100, 130, 199, 749, 7000, 17_500, 106_400, -7])
    assert.equal(bgWith(n), "със", String(n));
  for (const n of [0, 1, 6, 8, 27, 80, 200, 349, 1000, 1250, 35_840, 1_000_000])
    assert.equal(bgWith(n), "с", String(n));
  // By what the screen prints: 6,99 rounded to «7 €» is read with a с.
  for (const shown of ["7 €", "7,1", `17\u00a0500 €`, `106\u00a0400 €`])
    assert.equal(bgWith(shown), "със", shown);
  for (const shown of ["6,9", `1\u00a0700 €`, "—", ""]) assert.equal(bgWith(shown), "с", shown);
  // In a sentence: every «с» that is a word of its own, and no other letter.
  for (const [said, reads] of [
    ["с 100 € или с 200 €", "със 100 € или с 200 €"],
    ["С 7 %, (с <b>700</b>)", "Със 7 %, (със <b>700</b>)"],
    ["вас 7, 5с 7 и с колко", "вас 7, 5с 7 и с колко"],
  ])
    assert.equal(agreeWith(said), reads);
});

test("a pair of sums carries one currency sign, on its outside", () => {
  assert.equal(euroSpan(69, 70, "bg"), "69–70\u00a0€");
  assert.equal(euroSpan(69, 70, "en"), "€69–70");
  assert.equal(euroSpan(1000.5, 2000.25, "en", 2), "€1,000.50–2,000.25");
  // Both ends print the same, so it is one figure and never «65–65 €».
  assert.equal(euroSpan(64.9, 65.3, "bg"), "65\u00a0€");
});

test("every act the payloads cite reads in English on the English page", () => {
  // The first act cited in a way the table does not cover reaches an English
  // reader in Cyrillic, on a page that is otherwise right.
  const cited = new Set();
  const walk = (node) => {
    for (const [key, value] of Object.entries(node ?? {})) {
      if ((key === "provision" || key === "appendix") && value) cited.add(value);
      else if (typeof value === "object") walk(value);
    }
  };
  for (const name of ["payroll", "payroll_tax_rules", "payroll_benefits"]) walk(published(name));
  for (const provision of cited) {
    assert.equal(provisionText(provision, "bg"), provision);
    assert.doesNotMatch(provisionText(provision, "en"), /[а-я]/i, provision);
  }
  for (const [provision, said] of [
    [
      "КСО чл. 48а, чл. 49, ал. 1 и чл. 50",
      "Social Insurance Code art. 48a, art. 49, para. 1 and art. 50",
    ],
    [
      "ЗДДФЛ чл. 22ж, ал. 1, изм. от 1.01.2027 г.",
      "Personal Income Tax Act art. 22zh, para. 1, as amended from 1.01.2027",
    ],
    [
      "ЗБДОО 2026 чл. 9, т. 2, б. „в“",
      "State Social Insurance Budget Act 2026 art. 9, item 2, point (v)",
    ],
    ["Приложение № 2А към чл. 14, т. 2", "Appendix 2A to art. 14, item 2"],
  ]) {
    assert.equal(provisionText(provision, "en"), said);
  }
});
