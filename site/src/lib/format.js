/**
 * Number and date formatting for the UI, in one place.
 *
 * Every figure on the page passes through here, so the locale rules are stated
 * once: Bulgarian uses a comma for the decimal separator and a space for the
 * thousands group, English uses the reverse, and `toLocaleString` knows both.
 * A non-finite value formats as an em dash rather than "NaN" — the calculator
 * renders continuously as the user types, so half-typed and empty inputs are
 * an ordinary state, not an error.
 *
 * Each function takes the language explicitly. Components hold the store
 * subscription and pass `$lang` down; keeping it out of this module is what
 * makes these testable as plain functions and reusable from a component that
 * has its own language prop.
 */

/** Intl locale for a UI language code. */
function locale(lang) {
  return lang === "bg" ? "bg-BG" : "en-GB";
}

/**
 * One Intl formatter per locale and shape, built on first use. `toLocaleString`
 * with options builds a new one on every call, and a page's mount formats a few
 * thousand figures: 0.6 s of /credit/'s mount on a phone at a quarter of a
 * desktop's speed. A formatter is what `toLocaleString` calls, so the text is
 * the same.
 */
const FORMATTERS = new Map();
function formatter(key, make) {
  let made = FORMATTERS.get(key);
  if (!made) FORMATTERS.set(key, (made = make()));
  return made;
}

/** `date` in `loc` and `shape`, «Invalid Date» as `toLocaleDateString` says it. */
function dateIn(date, loc, shape) {
  if (Number.isNaN(date.getTime())) return "Invalid Date";
  return formatter(
    `date ${loc} ${JSON.stringify(shape)}`,
    () => new Intl.DateTimeFormat(loc, { ...shape, timeZone: "UTC" })
  ).format(date);
}

/**
 * A decimal a reader typed, in either notation, as a number — or NaN.
 *
 * **The comma is the Bulgarian decimal separator and this page writes it
 * everywhere**, including in the hint sitting directly under the rate field.
 * `<input type="number">` does not accept it: the HTML value sanitiser strips
 * every character that is not part of a valid floating-point number, so «2,75»
 * arrived as `275` with `validity.valid` true and nothing to show a reader
 * that anything had happened. The mortgage row then stated «вноска при 275,0%
 * за 25 г.: €34 102/мес», an answer in the second person built out of a
 * correctly-typed number multiplied by a hundred. A 3,5% raise became 35%
 * the same way. Setting the browser's locale to bg-BG changes none of it.
 *
 * So every field a reader types a figure into is `type="text"
 * inputmode="decimal"` and arrives here instead. Nothing is lost by that: the
 * page has no `<form>`, so `min` and `step` never validated anything — they
 * drew the spinner arrows, and the mangled value passed `validity.valid`
 * regardless.
 *
 * **The money fields are the same failure and it is worth more there.** A rate
 * is read back off the mortgage row; a salary is the figure the whole page is
 * priced off, and «1 200,50» reaching the model as 120 050 moves the tax
 * wedge, the percentile, the rent burden and the affordability line at once,
 * every one of them stated in the second person.
 *
 * Both separators are accepted, because both are things a person here types.
 * Spaces go too. `\s` covers the non-breaking and narrow ones `toLocaleString`
 * puts in a thousands group, so a figure pasted back off this very page reads,
 * and so does the page's minus: `signed` writes U+2212, which `Number` refuses.
 * A string carrying both separators is refused rather than guessed at: «1,234»
 * is one number to a Bulgarian reader and a different one to an English one,
 * and there is no answer here that is right for both.
 *
 * Digits and one separator, nothing else. `Number` alone reads «1e5» as
 * 100 000 and «0x10» as 16, a figure the box never showed.
 */
export function parseDecimal(raw) {
  const text = String(raw ?? "")
    .replace(/\s/g, "")
    .replace(/\u2212/g, "-");
  if (text.includes(",") && text.includes(".")) return NaN;
  const plain = text.replace(",", ".");
  return DECIMAL.test(plain) ? Number(plain) : NaN;
}

const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

/**
 * A percentage, as the rate and the raise fields read it: `parseDecimal` after
 * one trailing percent sign. The page prints every rate with the sign beside it
 * («−2,0%», «2,41%»), and a figure copied off it reads back in the field it
 * came from. The euro sign stays `parseAmount`'s, for the reason given there.
 */
export function parsePercent(raw) {
  return parseDecimal(String(raw ?? "").replace(/%\s*$/, ""));
}

/**
 * 1–3 digits, then groups of three behind ONE separator, then optionally a one-
 * or two-digit fraction behind the other. A leading zero is never a group.
 */
const THOUSANDS = /^([1-9]\d{0,2})((?:([.,])\d{3})(?:\3\d{3})*)(?:([.,])(\d{1,2}))?$/;

/**
 * The same characters as an AMOUNT: a number, or `null` for "not answered".
 *
 * The two callers want different things out of an unreadable box and the
 * difference is not cosmetic. A raise that will not parse is NaN, because an
 * unsaid raise is genuinely unknown and every row downstream declines to
 * answer about it. An empty pay or rent box is `null`, which is what
 * `stores.js#isAmount` accepts on the way back off the disk, so a reader who
 * clears a field lands in a state the rest of the page already handles.
 *
 * **The unit comes off first, and only here.** These are the boxes a figure
 * gets PASTED into — off a payslip, a rental listing, or the results card on
 * this very page, all of which write the currency beside the number. Stripping
 * it is the same argument `parseDecimal` already makes for the thousands
 * space. It stays out of `parseDecimal` because the rate and the raise are
 * percentages, and a field that quietly accepted «€2,75» as a rate would be
 * reading a figure out of something that is not one.
 *
 * **The euro is the only unit dropped.** «1 956 лв.» with its unit stripped is
 * €1 956, about twice the pay it names, so a figure in any other currency is
 * no figure and the box says so.
 *
 * **A separator followed by exactly three digits is a thousands group.** The
 * English page writes «1,164 €» and «1.500» is how many Bulgarians type a
 * thousand and a half, and read as decimals both were a salary of €2. A euro
 * amount has cents, so three decimals mean nothing in either language and the
 * reading is one answer for both. `parseDecimal` keeps the plain rule, because
 * a percentage has no cents to tell the two apart by.
 *
 * Negative is refused rather than clamped: a salary of −500 is a typo, and
 * showing 500 puts a figure in the box the reader did not type. A sum past
 * `AMOUNT_MAX` is refused for the same reason.
 */
export function parseAmount(raw) {
  const value = readAmount(raw);
  return value > AMOUNT_MAX ? null : value;
}

/**
 * The largest sum of money a box takes. Past it stands a key held down or two
 * figures pasted as one, and an answer to that is wider than a phone.
 */
export const AMOUNT_MAX = 99_999_999;

/** Whether what is typed is an amount, and past the largest one. */
export const amountTooBig = (raw) => readAmount(raw) > AMOUNT_MAX;

function readAmount(raw) {
  const text = String(raw ?? "")
    .replace(/€|euros?|eur|евро/gi, "")
    .replace(/\s/g, "");
  const g = THOUSANDS.exec(text);
  const plain =
    g && g[4] !== g[3] ? g[1] + g[2].replaceAll(g[3], "") + (g[4] ? `.${g[5]}` : "") : text;
  const value = parseDecimal(plain);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

/**
 * Whether a box holds characters `parse` cannot read, which is when the field
 * owes the reader a sentence: until then «abc» and an empty box draw the same
 * page. A lone sign and a trailing separator are a figure half typed, and
 * flagging them would flash the note on the way to every «1 200,50».
 */
export function unreadable(raw, parse) {
  const typed = String(raw ?? "")
    .trim()
    .replace(/[.,]$/, "");
  if (/^[-+\u2212]?$/.test(typed)) return false;
  const value = parse(typed);
  return value === null || Number.isNaN(value);
}

/**
 * The inverse: a number as the reader's own notation, for the field to show.
 *
 * Plain rather than grouped — this is what goes back INTO an input, and a
 * thousands space is not something a reader wants to edit around.
 */
export function decimalText(x, lang = "bg") {
  if (!Number.isFinite(x)) return "";
  return String(x).replace(".", lang === "bg" ? "," : ".");
}

/**
 * The same for an amount of money: cents always as two digits, because a
 * reader who typed «1 850,50» typed fifty cents and «1850,5» reads as five.
 * Whole euros stay bare, and anything finer than a cent stays as it was typed.
 */
export function amountText(x, lang = "bg") {
  if (!Number.isFinite(x) || Number.isInteger(x)) return decimalText(x, lang);
  const cents = Math.round(x * 100);
  if (Math.abs(x * 100 - cents) > 1e-6) return decimalText(x, lang);
  return (cents / 100).toFixed(2).replace(".", lang === "bg" ? "," : ".");
}

/** `x` to `digits` decimal places, or "—" when there is no number to show. */
export function number(x, digits = 1, lang = "bg") {
  if (x === null || x === undefined || !Number.isFinite(x)) return "—";
  const loc = locale(lang);
  const shape = formatter(
    `number ${loc} ${digits}`,
    () =>
      new Intl.NumberFormat(loc, { minimumFractionDigits: digits, maximumFractionDigits: digits })
  );
  return minus(shape.format(x));
}

/** Under this many square metres a figure keeps its first decimal. */
const SMALL_M2 = 10;

/** What a sum of money buys, as every page prints it: down, never more than it pays for. */
export const printedM2 = (m2) => (m2 < SMALL_M2 ? Math.floor(m2 * 10) / 10 : Math.floor(m2));

/** The same, written: whole square metres, or one decimal when small. */
export const metres = (m2, lang = "bg") =>
  number(printedM2(m2), printedM2(m2) < SMALL_M2 ? 1 : 0, lang);

/** `x` rounded to whole units — every € amount on the page. */
export function integer(x, lang = "bg") {
  if (x === null || x === undefined || !Number.isFinite(x)) return "—";
  const loc = locale(lang);
  const shape = formatter(
    `integer ${loc}`,
    () => new Intl.NumberFormat(loc, { maximumFractionDigits: 0 })
  );
  return minus(shape.format(x));
}

/**
 * The locale's own hyphen becomes the minus `signed` writes, U+2212, and goes
 * where no digit shows the direction it claims: «-0,0».
 */
function minus(text) {
  return text.replace(/^-/, /[1-9]/.test(text) ? "−" : "");
}

/**
 * An amount of euros, with the sign where the language puts it: after the
 * figure in Bulgarian, joined by a no-break space so a line never ends on the
 * number («1851 €»), and before it in English («€1,851»). The minus is outside
 * both, U+2212 as `signed` writes it, and only where a digit is not zero.
 */
export function euro(x, lang = "bg", digits = 0) {
  if (x === null || x === undefined || !Number.isFinite(x)) return "—";
  const magnitude = digits ? number(Math.abs(x), digits, lang) : integer(Math.abs(x), lang);
  const sign = x < 0 && /[1-9]/.test(magnitude) ? "−" : "";
  return lang === "bg" ? `${sign}${magnitude}\u00a0€` : `${sign}€${magnitude}`;
}

/** An amount as its own digits have it: cents where there are some, else none. */
export function moneyExact(x, lang = "bg") {
  return euro(x, lang, Math.round(x * 100) % 100 === 0 ? 0 : 2);
}

/**
 * Two ends of a sum with one currency sign, on the outside of the pair: «69–70 €»
 * and "€69–70". One figure where both ends print the same.
 *
 * @param {number} low
 * @param {number} high
 * @param {'bg'|'en'} [lang]
 * @param {number} [digits]
 */
export function euroSpan(low, high, lang = "bg", digits = 0) {
  const [a, b] = [euro(low, lang, digits), euro(high, lang, digits)];
  if (a === b) return a;
  return lang === "bg" ? `${a.replace("\u00a0€", "")}–${b}` : `${a}–${b.replace("€", "")}`;
}

/** A figure as `integer`/`number` print it in each language, ending on a digit. */
const FIGURE_BG = "[−-]?\\d(?:[\\d\\u00a0\\u202f ]*\\d)?(?:,\\d+)?";
const MAGNITUDE_EN = "\\d(?:[\\d,]*\\d)?(?:\\.\\d+)?";
const EURO_BEFORE_BG = new RegExp(`€\\s?(${FIGURE_BG})`, "g");
const EURO_AFTER_BG = new RegExp(`(${FIGURE_BG})(</b>)? €`, "g");
const EURO_AFTER_EN = new RegExp(`([−-]?)(${MAGNITUDE_EN})(</b>)?\\s?€`, "g");

/**
 * A sentence with every euro sign beside a figure moved to where `euro` puts
 * it. `content.js#t` runs each filled template through this, so a COPY string
 * written «€{m}» or «{m} €» reads the same way in each language, and the copy
 * does not have to be written twice to agree with the formatter.
 */
export function euroOrder(text, lang = "bg") {
  if (!text.includes("€")) return text;
  if (lang === "bg") {
    return text
      .replace(EURO_BEFORE_BG, (_, n) => `${n}\u00a0€`)
      .replace(EURO_AFTER_BG, (_, n, close = "") => `${n}${close}\u00a0€`);
  }
  return text.replace(EURO_AFTER_EN, (_, minus, n, close = "") => `${minus}€${n}${close}`);
}

/**
 * A percentage carrying its own sign — one sign, and only where there is a
 * direction to name.
 *
 * `+{number(x)}%` was printed for the raise and for π, and both can be
 * negative — a pay cut is typeable, and a basket weighted onto the groups that
 * are FALLING makes π negative. Either one rendered as «+−5,0%».
 *
 * **A magnitude that rounds to zero takes no sign**, because the sign would be
 * claiming something the digits beside it do not support. Eurostat publishes
 * the divisions' annual rates to one decimal and one of them can be 0.0, which
 * «+0,0%» would report as prices rising by nothing. +0.04 and −0.04 both print
 * «0,0%» of magnitude, and signed they would ask a reader to read a difference
 * out of two identical digits. Where the rate is genuinely zero and where it is
 * too small to show at this precision, «0,0%» is the same true statement, and
 * it is the one the published figure will support.
 *
 * The minus is U+2212, matching the table and the pocket figure; the locale's
 * own hyphen is narrower and reads as a dash mid-sentence.
 */
export function signed(x, digits = 1, lang = "bg") {
  if (!Number.isFinite(x)) return "—";
  const magnitude = number(Math.abs(x), digits, lang);
  // Decided by what is about to be PRINTED, never by rounding `x` a second
  // time. The two roundings disagree at the boundary and in opposite
  // directions: `Math.round(-0.5)` is `-0`, which reads as no direction, while
  // `toLocaleString` renders the same input as "0,1", which has one. Reading
  // the digits back off the string cannot drift from them, at any `digits` and
  // in either language — both write 0-9.
  const sign = /[1-9]/.test(magnitude) ? (x < 0 ? "−" : "+") : "";
  return sign + magnitude;
}

/**
 * The same, carrying a percent sign.
 *
 * Built on `signed` rather than repeating it, because the two rules above are
 * what six templates each got a little bit wrong while writing their own: some
 * printed «+0,0%», some took their minus from `toLocaleString` (U+002D), and
 * the ones rendering points did both. A unit is the only thing that separates
 * a share from a contribution in points, so the unit is the only thing that
 * varies here.
 */
export function percentSigned(x, digits = 1, lang = "bg") {
  const magnitude = signed(x, digits, lang);
  return magnitude === "—" ? magnitude : magnitude + "%";
}

/**
 * A percentage that is a SHARE of something rather than a change.
 *
 * `percentSigned` writes «+55,7%» over a share of the money paid for homes and
 * invents a movement nobody measured. A share can still be negative: net new
 * mortgage debt over a year's purchases is below zero in a year households
 * repaid more than they borrowed.
 */
export function percentShare(x, digits = 1, lang = "bg") {
  const magnitude = number(x, digits, lang);
  return magnitude === "—" ? magnitude : magnitude + "%";
}

/**
 * A rate a law sets, as the percentage it is known by: 0,1 → «10», 0,125 →
 * «12,5». As many decimals as the act has, because a tax rounded to a whole
 * percent stands over sums worked at the real one.
 */
export function rateText(rate, lang = "bg") {
  return decimalText(Math.round(rate * 1e4) / 100, lang);
}

/**
 * A day of the month as an ordinal: 23 → «23-то» in BG, "23rd" in EN.
 *
 * Both languages take the ending from the last digit and both make an exception
 * of the teens, and neither was getting it. The rent row wrote «{day}-о число»
 * and "{day}th" for all thirty days `rentDays` can return, so «1-о» stood where
 * a Bulgarian reader expects «1-во», «23-о» where they expect «23-то», and "21th"
 * where an English one expects "21st". Eight of the thirty days were wrong in
 * BG and six in EN — on the sentence that only renders when rent is over 30% of
 * take-home, which is the reader the row is written for.
 *
 * BG: първо, второ, трето, четвърто, седмо, осмо, and -о for the rest. EN: st,
 * nd, rd, then th. The teens take the plain ending in both (седемнадесето,
 * eleventh), which is why the check on the last two digits comes first.
 */
export function ordinalDay(day, lang = "bg") {
  if (day === null || day === undefined || !Number.isFinite(day)) return "—";
  const n = Math.trunc(day);
  const teen = n % 100 >= 11 && n % 100 <= 19;
  const endings =
    lang === "bg"
      ? { 1: "-во", 2: "-ро", 3: "-то", 4: "-то", 7: "-мо", 8: "-мо" }
      : { 1: "st", 2: "nd", 3: "rd" };
  const fallback = lang === "bg" ? "-о" : "th";
  return `${n}${teen ? fallback : (endings[n % 10] ?? fallback)}`;
}

/**
 * A reference period as the publisher writes it: "2026-05", "2026-Q1", "2026",
 * and Eurostat's half-year "2026-S2", which only the minimum wage comes in.
 *
 * Period labels come from the published payloads and several are rendered
 * inside `{@html …}` alongside copy that carries markup. Everything the
 * pipeline emits matches this shape, so constraining it here costs nothing —
 * and it means no fetched string reaches the DOM as markup even if a payload
 * is ever served from somewhere this repository does not control.
 * `scripts/verify_template_safety.mjs` holds the wider rule.
 */
export function period(value) {
  const text = String(value ?? "");
  return /^[0-9]{4}(-([0-9]{2}|Q[1-4]|S[12]))?$/.test(text) ? text : "—";
}

/**
 * A quarter's name, "Q1".."Q4", as each language writes it: НСИ's Roman
 * numeral in Bulgarian («III трим.»), "Q3" in English.
 */
function quarterName(quarter, lang = "bg") {
  const n = /^Q([1-4])$/.exec(String(quarter ?? ""))?.[1];
  if (!n) return "—";
  return lang === "bg" ? `${["I", "II", "III", "IV"][n - 1]} трим.` : `Q${n}`;
}

/** A «г.» on a line of its own is no longer part of its year. */
const withYear = (text) => text.replace(/\s(?=г\.$)/, "\u00a0");

/**
 * A reference period as a reader says it: «юни 2026 г.» / "June 2026", «I трим.
 * 2026 г.» / "Q1 2026", "2026". A Bulgarian quarter carries the «г.» the month
 * already does.
 *
 * `period()` above returns the publisher's own label, which is right beside a
 * dataset name and wrong in a sentence — nobody reads "2026-06" as June. Same
 * safety property: anything not matching the pipeline's period shape returns an
 * em dash rather than reaching the DOM, so it is usable in the same places.
 */
export function periodLong(value, lang = "bg") {
  const text = period(value);
  if (text === "—") return text;
  const [year, part] = text.split("-");
  if (!part) return year;
  if (part.startsWith("Q")) {
    return lang === "bg" ? `${quarterName(part, "bg")} ${year}\u00a0г.` : `${part} ${year}`;
  }
  if (part.startsWith("S")) {
    return lang === "bg"
      ? `${part === "S1" ? "I" : "II"} полугодие ${year}\u00a0г.`
      : `H${part[1]} ${year}`;
  }
  return withYear(
    dateIn(new Date(Date.UTC(Number(year), Number(part) - 1, 1)), locale(lang), {
      month: "long",
      year: "numeric",
    })
  );
}

/** The months a quarter runs over, first and last. */
const QUARTER_ENDS = [
  [0, 2],
  [3, 5],
  [6, 8],
  [9, 11],
];

/** The same in short, by hand: asked for short months in Bulgarian, `Intl` says «10». */
const QUARTER_SHORT = ["яну–мар", "апр–юни", "юли–сеп", "окт–дек"];

/** «Q3» as its months: «юли–септември», or «юли–сеп» where there is a column's room. */
export function quarterMonths(quarter, lang = "bg", month = "long") {
  const at = quarter.slice(1) - 1;
  if (month === "short" && lang === "bg") return QUARTER_SHORT[at];
  return QUARTER_ENDS[at]
    .map((end) => dateIn(new Date(Date.UTC(2000, end, 1)), locale(lang), { month }))
    .join("–");
}

/**
 * A reference period by its months: «юли–септември 2026 г.» / "July–September
 * 2026" for a quarter, `month` being "short" down a table's side. «III трим.»
 * has to be counted out, and a quarter with two names reads as two; anything but
 * a quarter is `periodLong`.
 */
export function periodMonths(value, lang = "bg", month = "long") {
  const [, year, quarter] = /^(\d{4})-(Q[1-4])$/.exec(period(value)) ?? [];
  if (!quarter) return periodLong(value, lang);
  return `${quarterMonths(quarter, lang, month)} ${year}${lang === "bg" ? "\u00a0г." : ""}`;
}

/**
 * The run from one period to another, «януари 2005 г. – юни 2026 г.»: quarters
 * by the month the first opens on and the month the last closes on, because a
 * run between two runs of months is read twice.
 */
export function spanMonths(from, to, lang = "bg") {
  const [opens, closes] = [from, to].map((value, end) =>
    String(value).replace(
      /^(\d{4})-Q([1-4])$/,
      (_, year, q) => `${year}-${String(QUARTER_ENDS[q - 1][end] + 1).padStart(2, "0")}`
    )
  );
  return `${periodLong(opens, lang)} – ${periodLong(closes, lang)}`;
}

/**
 * A month in the shortest form a reader still reads as one: «10.2025» in the
 * order Bulgarian writes a month, "Oct 2025" in English. For a range inside a
 * control with no room for the long form; anything but a month is `periodLong`.
 */
export function monthShort(value, lang = "bg") {
  const text = period(value);
  if (!/^\d{4}-\d{2}$/.test(text)) return periodLong(text, lang);
  const [year, month] = text.split("-");
  if (lang === "bg") return `${month}.${year}`;
  return dateIn(new Date(Date.UTC(Number(year), Number(month) - 1, 1)), "en-GB", {
    month: "short",
    year: "numeric",
  });
}

/**
 * A publisher's own category label, constrained to the shape a label has.
 *
 * НСИ's NACE Rev 2 section names arrive in `sector_salary.json` — read out of
 * their workbook, in two languages — and the sector sentence renders them
 * inside `{@html …}` because the copy around them carries markup. Every one of
 * them is letters, digits, spaces and a little punctuation, so pinning that
 * shape costs nothing and keeps the third invariant in `site/AGENTS.md` true:
 * no fetched string reaches the DOM as markup. Anything else returns an em
 * dash, which renders as a visibly missing label rather than as itself.
 *
 * Deliberately NOT an escape function. Escaping would let any string through
 * in a mangled form; this admits only what a label looks like, so a payload
 * carrying something else fails visibly instead of rendering oddly.
 */
export function label(value) {
  const text = String(value ?? "").trim();
  if (!text || text.length > 120) return "—";
  return /^[\p{L}\p{N} .,;:'’()\-/&]+$/u.test(text) ? text : "—";
}

/**
 * A publisher's label with a space after every comma or semicolon that runs
 * straight into the next word, as НСИ's «води;канализационни услуги,управление»
 * and "Agriculture,forestry" do. Display only: the payload keeps their label
 * verbatim, and a comma between digits is a decimal and is left alone.
 */
export function spaced(value) {
  return String(value ?? "").replace(/([;,])(?=\p{L})/gu, "$1 ");
}

/**
 * A URL that is safe to put in an `href`, or "" if it is not one.
 *
 * Every source link on the page comes out of a published payload's
 * `source_url`. Those payloads are ours and same-origin, but the links are
 * rendered inside `{@html …}` copy, so a value that is not an ordinary web
 * address should produce no link rather than whatever it happens to be —
 * `javascript:` and `data:` are the two that matter.
 */
export function httpUrl(value) {
  try {
    const url = new URL(String(value ?? ""));
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

/**
 * A БНБ press release in the reader's language. The two editions of one release
 * are one address ending `_BG` or `_EN`, and the payload carries the first.
 *
 * @param {string|null} url
 * @param {"bg"|"en"} lang
 */
export const bnbRelease = (url, lang) =>
  lang === "en" ? String(url ?? "").replace(/_BG$/, "_EN") : (url ?? "");

/**
 * The ЕЦБ's own page for a series, from the query a payload carries: a title,
 * the latest value and a table, where the query answers with machine text.
 * Only beside a figure from 2026 on. The page holds one series, the euro one,
 * and a year before that is loans in lev as well, which the query alone
 * serves (`docs/sources/ecb.md`). Any other address is returned as it came.
 *
 * @param {string|null} url
 */
export function ecbPage(url) {
  const [, flow, key] =
    /^https:\/\/data-api\.ecb\.europa\.eu\/service\/data\/(\w+)\/([^?]+)/.exec(url ?? "") ?? [];
  if (!key) return url ?? "";
  const one = key.replace(".BGN+EUR.", ".EUR.").replace(/\.N\+R$/, ".N");
  return `https://data.ecb.europa.eu/data/datasets/${flow}/${flow}.${one}`;
}

/**
 * The same query as a table a spreadsheet opens, a month to a row. It is what a
 * series over years has in place of `ecbPage`: the query a payload carries
 * downloads as `data.json`, which nobody reads.
 *
 * @param {string|null} url
 */
export const ecbTable = (url) => String(url ?? "").replace("format=jsondata", "format=csvdata");

/**
 * An ISO date as "17 юли 2026" / "17 Jul 2026".
 *
 * **Formatted in UTC, because every value here is a DAY and not a moment.**
 * `new Date("2026-08-21")` is midnight UTC, so a reader whose clock is behind
 * it is shown the day before: «21.08.2026 г.» became «20.08.2026 г.» anywhere
 * in the Americas, on the panel whose whole job is provenance. Nothing about
 * the reader's own zone is involved in what day НСИ refreshed a payload.
 *
 * Three of the values are dates somebody is meant to look up with — the ДВ
 * issue that carries the payroll table, the day the БНБ limits came into
 * force, and имот.bg's own «обновена на» snapshot — so a day either way is a
 * citation to the wrong record rather than a cosmetic slip.
 *
 * `periodLong` above pins the zone for the same reason and has all along; this
 * is the same rule applied to the other half of the pair, and a test that
 * only ever ran on a UTC machine could not tell them apart.
 */
export function dateShort(value, lang = "bg") {
  if (!value) return "—";
  // имот.bg stamps its page «12.11.2026», and `new Date` reads that as
  // December 11th. Day first, as the publisher wrote it.
  const dotted = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(value));
  const iso = dotted
    ? `${dotted[3]}-${dotted[2].padStart(2, "0")}-${dotted[1].padStart(2, "0")}`
    : value;
  return dateIn(new Date(iso), locale(lang), { day: "numeric", month: "short", year: "numeric" });
}

/**
 * An ISO day with its month in words, «1 януари 2027 г.» / "1 January 2027",
 * for a sentence about the day something starts: «1.01.2027 г.» is a stamp. The
 * day stays on its month's line: a lone «1» at a line's end is read as a count.
 */
export function dateLong(value, lang = "bg") {
  if (!value) return "—";
  const long = { day: "numeric", month: "long", year: "numeric" };
  return withYear(dateIn(new Date(value), locale(lang), long)).replace(/^(\d+) /, "$1\u00a0");
}

/**
 * A fetched string, safe to interpolate into copy that carries markup.
 *
 * **The one value on this page that is text and comes from a publisher.**
 * Every other substitution is a number, a date or one of our own COPY strings,
 * which is what makes rendering the templates through `{@html}` safe at all —
 * `verify_template_safety.mjs` holds that, and no words a visitor types reach
 * a template. An област's name breaks the pattern: it is НСИ's
 * own string, read out of a payload at runtime, and it lands inside a sentence
 * whose `<b>` has to survive.
 *
 * So it is escaped rather than trusted. Not because НСИ are expected to ship
 * markup, but because "the upstream would never" is the assumption that makes
 * a fetched value dangerous to interpolate — the payload is a file on a CDN,
 * and the guarantee has to hold without knowing who wrote it.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function safeText(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * The Bulgarian preposition for "in", agreeing with the word after it.
 *
 * Bulgarian writes «във» before a word beginning with в- or ф-, and «в»
 * everywhere else. Four of имот.bg's twenty-seven cities and four of НСИ's
 * twenty-eight области begin with В — Варна, Велико Търново, Видин, Враца — so
 * a copy string carrying a bare «в» before a slot is ungrammatical on one
 * reader in seven, on the card they came to the page for.
 *
 * **A rule here rather than a list of exceptions in the copy**, because the
 * cities are data: имот.bg add and retire them, НСИ could rename an област,
 * and a table of four names in `content.js` goes stale on a refresh nobody
 * connects to it. This is the same reasoning `ordinalDay` carries — grammar
 * the copy cannot dodge belongs in a formatter, not in the string
 * (`docs/writing-style.md`).
 *
 * The letter is the whole rule for these names, and it is the rule as taught:
 * «във Варна», «във Видин», «във Франция». Nothing here needs the refinement
 * about consonant clusters, and the English side needs none of it — "in" does
 * not agree with anything.
 *
 * @param {unknown} word  what the preposition will sit in front of
 * @returns {"в"|"във"}
 */
export function bgIn(word) {
  return /^[вфВФ]/.test(String(word ?? "").trim()) ? "във" : "в";
}

/**
 * «с» or «със» before an amount, by the word the amount is read with: «със 7 €»,
 * «със 106 400 €», «с 35 840 €». Only седем, its teens and tens, and сто begin
 * with the letter that asks for the long form, and the first group decides.
 *
 * @param {string|number} shown  the amount as the screen prints it, never the
 *                               reading behind it: 6,99 is printed as 7
 * @returns {"с"|"със"}
 */
export function bgWith(shown) {
  let n = Number(/\d[\d\s]*/.exec(String(shown))?.[0].replace(/\s/g, "") ?? 0);
  while (n >= 1000) n = Math.trunc(n / 1000);
  const long = n === 7 || n === 17 || (n >= 70 && n < 80);
  return long || (n >= 100 && n < 200) || (n >= 700 && n < 800) ? "със" : "с";
}

/** A finished Bulgarian sentence with every «с» before a figure in its form. */
export const agreeWith = (text) =>
  text.replace(
    /(^|[^\p{L}\d])([сС])(\s+(?:<b>)?)(?=(\d[\d\s]*))/gu,
    (_, before, letter, gap, shown) => `${before}${letter}${bgWith(shown).slice(1)}${gap}`
  );

/**
 * A calendar year as plain digits — never grouped.
 *
 * `integer()` groups by locale, so a year through it reads «2 015». Years are
 * written without a separator in both languages, and this is the only place
 * the page prints one out of a payload: имот.bg's per-city baseline, which is
 * data rather than a constant.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function yearText(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? String(Math.trunc(n)) : "";
}

/**
 * An act's name and the letters of its articles, in the order they apply: the
 * act before the letters it is made of. The Bulgarian letter is spelled, «22ж»
 * as 22zh, because it is the article to look for in the text the link opens.
 */
const ENGLISH_LAW = [
  [
    /Наредба за обществено осигуряване на самоосигуряващите се лица/g,
    "Ordinance on the Social Insurance of the Self-Employed",
  ],
  [/ЗБДОО (\d{4})/g, "State Social Insurance Budget Act $1"],
  [/ЗДБРБ (\d{4})/g, "State Budget Act $1"],
  [/НЕВДПОВ/g, "Ordinance on Insurable Income"],
  [/ЗДДФЛ/g, "Personal Income Tax Act"],
  [/ЗЗО/g, "Health Insurance Act"],
  [/КСО/g, "Social Insurance Code"],
  [/КТ/g, "Labour Code"],
  [/ПМС № (\d+) от ([\d.]+) г\./g, "Council of Ministers Decree No. $1 of $2"],
  [/Приложение № (\d+)/g, "Appendix $1"],
  [/ към /g, " to "],
  [/ от преходните и заключителните разпоредби/g, " of the transitional and final provisions"],
  [/изм\. от ([\d.]+) г\./g, "as amended from $1"],
  [/член единствен/g, "sole article"],
  [/б\. „(.)“/g, "point ($1)"],
  [/чл\. /g, "art. "],
  [/ал\. /g, "para. "],
  [/т\. /g, "item "],
  [/ и /g, " and "],
  [/А/g, "A"],
  [/а/g, "a"],
  [/б/g, "b"],
  [/в/g, "v"],
  [/г/g, "g"],
  [/ж/g, "zh"],
];

/**
 * An act and its articles as the payload cites them, in the page's language.
 *
 * @param {string} provision  as the statute book has it, «ЗДДФЛ чл. 22в, ал. 1»
 * @param {'bg'|'en'} lang
 */
export const provisionText = (provision, lang) =>
  lang === "bg"
    ? provision
    : ENGLISH_LAW.reduce((text, [from, to]) => text.replace(from, to), provision);
