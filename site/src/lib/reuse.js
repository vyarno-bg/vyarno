/**
 * Taking a figure away: the CSV a reader downloads and the line they cite it by.
 *
 * **Which publisher's figures may be offered as a file is a licence decision,
 * and this table is where it is made** (`docs/legal.md` §"Upstream licensing").
 * Eurostat and the ЕЦБ permit reuse with the source named, and a modification
 * stated; Eurostat add a non-responsibility clause when the data are modified.
 * БНБ permit it only unaltered, and НСИ forbid distributing a derived or
 * composite work, so a file carrying either of theirs is offered only as their
 * own cells, from one table. имот.bg has no entry and must never get one: no
 * term of theirs grants reuse, so no file of ours carries their figures.
 *
 * The CSV is built in the reader's tab from the payload already loaded and
 * handed over as a blob, so it costs the served HTML nothing and asks no new
 * origin for anything (`public/_headers`).
 */
import { COPY, t } from "./content.js";
import { dateLong } from "./format.js";
import { listed } from "./words.js";

/**
 * The publishers a file may carry, with the terms that let it.
 *
 * `modify` says whether a figure we computed from theirs may travel in the
 * file at all; `disclaimer` is what must travel with it when one does. The
 * terms URLs are `legal.js#UPSTREAMS`' own, held equal by `verify_reuse.mjs`,
 * and repeated here so the market bundle does not carry the four documents.
 */
export const REUSE = Object.freeze({
  eurostat: Object.freeze({
    name: { bg: "Евростат", en: "Eurostat" },
    terms: "https://ec.europa.eu/eurostat/help/copyright-notice",
    modify: true,
    disclaimer: {
      bg: "Евростат не носи отговорност за преизчислените от нас числа, нито за изводите от тях.",
      en: "Eurostat bear no responsibility for the figures we recomputed or for any conclusion drawn from them.",
    },
  }),
  ecb: Object.freeze({
    name: { bg: "ЕЦБ", en: "ECB" },
    terms: "https://www.ecb.europa.eu/services/disclaimer/html/index.en.html",
    modify: true,
    disclaimer: null,
  }),
  bnb: Object.freeze({
    name: { bg: "БНБ", en: "BNB" },
    terms: "https://www.bnb.bg/AboutUs/PressOffice/PORightsUsing/index.htm",
    modify: false,
    disclaimer: null,
  }),
  nsi: Object.freeze({
    name: { bg: "НСИ", en: "NSI" },
    terms:
      "https://www.nsi.bg/pages/licenz-za-izpolzvaneto-na-statisticheskata-informaciya-proizvejdana-i-razprostranyavana-ot-nacionalniya-statisticheski-institut-485",
    modify: false,
    disclaimer: null,
  }),
});

const ORIGIN = "https://vyarno.bg";

/** The head rows' labels, in the language of the page the file came from. */
const HEAD = {
  publisher: { bg: "Публикува", en: "Publisher" },
  dataset: { bg: "Таблица", en: "Dataset" },
  read: { bg: "Изтеглено на", en: "Read on" },
  source: { bg: "Източник", en: "Source" },
  terms: { bg: "Условия", en: "Terms" },
  cite: { bg: "Цитиране", en: "Attribution" },
  changed: { bg: "Променено", en: "Modified" },
  disclaimer: { bg: "Отговорност", en: "Disclaimer" },
  marks: { bg: "Бележки", en: "Notes" },
};

/** Eurostat's letters, each with what it says, in the order the pages key them. */
const MARKS = [COPY.mktFlagB, COPY.mktFlagE, COPY.mktFlagP, COPY.mktFlagD];

/** A column's head with the unit its cells are in: «Безработица, %». */
export const inUnit = (head, unit) => ({ bg: `${head.bg}, ${unit}`, en: `${head.en}, ${unit}` });

/**
 * Some per-period series as a file's columns and rows, a series to a column and
 * Eurostat's marks on it in the column after. One of several names its series,
 * because a break in one of them is not a break in the next.
 *
 * @param {{bg: string, en: string}} period  the first column's head
 * @param {Array<[{bg: string, en: string},
 *          {points: Array<{period: string, value: number|null}>, flags?: Record<string, string>}]>} lines
 */
export function periodTable(period, lines) {
  const cols = lines.flatMap(([head, series]) => {
    const values = new Map(series.points.map((p) => [p.period, p.value]));
    const value = { head, cell: (at) => values.get(at) ?? null };
    if (!Object.keys(series.flags ?? {}).length) return [value];
    const note = {
      bg: lines.length > 1 ? `${COPY.mktColFlag.bg} за „${head.bg}“` : COPY.mktColFlag.bg,
      en: lines.length > 1 ? `${COPY.mktColFlag.en} on “${head.en}”` : COPY.mktColFlag.en,
    };
    return [value, { head: note, cell: (at) => series.flags[at] ?? null }];
  });
  return {
    columns: [period, ...cols.map((c) => c.head)],
    rows: () => lines[0][1].points.map((p) => [p.period, ...cols.map((c) => c.cell(p.period))]),
  };
}

/**
 * What parts two fields, and a number's whole from its decimals. A spreadsheet
 * on a Bulgarian desktop splits on «;» and reads 43.1 as a word, which a sum or
 * a chart then leaves out without saying so.
 */
const SIGNS = { bg: { field: ";", decimal: "," }, en: { field: ",", decimal: "." } };

/** A name as somebody types it: no mark that only keeps a line from breaking. */
const typed = (value) =>
  typeof value === "string" ? value.replaceAll("\u2060", "").replaceAll("\u00a0", " ") : value;

/** One CSV field: quoted when it has to be, its quotes doubled (RFC 4180). */
export function csvField(value, lang) {
  if (value === null || value === undefined) return "";
  const { field, decimal } = SIGNS[lang];
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value).replace(".", decimal) : "";
  }
  const s = String(value);
  const quoted = [field, '"', "\r", "\n"].some((sign) => s.includes(sign));
  return quoted ? `"${s.replaceAll('"', '""')}"` : s;
}

/**
 * Whether a file may be offered for these publishers at all.
 *
 * A file mixing НСИ with anybody is a composite work, and one carrying a
 * figure of ours over БНБ's or НСИ's cells is an altered one; both are
 * refused here rather than at each call site.
 *
 * @param {string[]} publishers  keys of `REUSE`
 * @param {boolean} modified     whether any column is our arithmetic
 */
export function mayOffer(publishers, modified) {
  if (!publishers.length || publishers.some((p) => !REUSE[p])) return false;
  if (publishers.includes("nsi") && publishers.length > 1) return false;
  return !modified || publishers.every((p) => REUSE[p].modify);
}

/**
 * The whole file as text.
 *
 * The head rows come first and say whose figures these are, which dataset, the
 * day the payload read them and how to credit them; then, where a column is
 * ours, what was changed and Eurostat's clause, and what every letter in a
 * column of notes means. A blank line, then the table.
 *
 * @param {{publisher: string, dataset: string|null, read: string|null,
 *          source: string|null, cite: string, changed?: {bg: string, en: string}|null,
 *          columns: string[], rows: Array<Array<string|number|null>>}} doc
 * @param {"bg"|"en"} lang
 * @returns {string|null}  null where the terms do not allow the file
 */
export function csvText(doc, lang) {
  const terms = REUSE[doc.publisher];
  if (!mayOffer([doc.publisher], Boolean(doc.changed))) return null;
  const head = [
    [HEAD.publisher[lang], terms.name[lang]],
    [HEAD.dataset[lang], doc.dataset],
    [HEAD.read[lang], doc.read],
    [HEAD.source[lang], doc.source],
    [HEAD.terms[lang], terms.terms],
    [HEAD.cite[lang], doc.cite],
  ];
  if (doc.changed) {
    head.push([HEAD.changed[lang], doc.changed[lang]]);
    if (terms.disclaimer) head.push([HEAD.disclaimer[lang], terms.disclaimer[lang]]);
  }
  const noted = doc.columns.flatMap((c, i) => (c.startsWith(COPY.mktColFlag[lang]) ? [i] : []));
  const letters = doc.rows.flatMap((row) => noted.map((i) => row[i] ?? "")).join("");
  const marks = MARKS.filter((mark) => letters.includes(mark[lang][0]));
  if (marks.length) head.push([HEAD.marks[lang], marks.map((mark) => mark[lang]).join("; ")]);
  const line = (row) => row.map((value) => csvField(value, lang)).join(SIGNS[lang].field);
  const table = [doc.columns, ...doc.rows].map((row) => line(row.map(typed)));
  const lines = [...head.map(line), "", ...table];
  return `${lines.join("\r\n")}\r\n`;
}

/** Which columns are our arithmetic, once `citation` has named the site. */
const WORKED_OUT = {
  bg: (cols, many) =>
    many ? `; колоните ${cols} са изчислени от Вярно` : `; колоната ${cols} е изчислена от Вярно`,
  en: (cols, many) => `, which worked out the column${many ? "s" : ""} ${cols}`,
};

/** Names in the page's own quotation marks. */
const quote = (name, lang) => (lang === "en" ? `“${name}”` : `„${name}“`);

/**
 * How to cite a figure: what it is, its period, the publisher and dataset, the
 * day they were read, and the section it was read on, as one line. The day is
 * there because Eurostat revise a series and the page moves with them.
 *
 * It goes into an article without the page around it, so a column we worked out
 * is named: Eurostat's terms ask for the change to be stated, and a reader who
 * looks for our average in their dataset finds none.
 *
 * @param {{what: string, period: string, publisher: string, dataset?: string|null,
 *          read?: string|null, ours?: string[], path: string, anchor: string}} c
 * @param {"bg"|"en"} lang
 */
export function citation(c, lang) {
  const via = lang === "en" ? "via Vyarno" : "цитирано по Вярно";
  const where = `${ORIGIN}${lang === "en" ? "/en" : ""}${c.path}#${c.anchor}`;
  const day = c.read ? dateLong(c.read, lang) : "";
  const read = day && (lang === "en" ? `, read on ${day}` : `, прочетено на ${day}`);
  const by = `${c.publisher}${c.dataset ? ` (${c.dataset})` : ""}${read}`;
  // A bare year heads a column; in a sentence, away from the page, it has its «г.».
  const period =
    lang === "bg" ? c.period.replace(/^(?:\d{4}\s?–\s?)?\d{4}$/, "$&\u00a0г.") : c.period;
  const stop = period.endsWith(".") ? "" : ".";
  const names = (c.ours ?? []).map((name) => quote(name, lang));
  const ours = names.length ? WORKED_OUT[lang](listed(names, lang), names.length > 1) : "";
  return `${c.what}, ${period}${stop} ${by}, ${via}${ours}: ${where}`;
}

/**
 * A table of Eurostat's as `TakeAway.svelte` offers it: the file and the line
 * to cite it by, built from one description so the two cannot name different
 * datasets or periods. Eurostat is the one publisher whose terms let a file
 * carry a column of ours; `ours` names those columns, and the file's head then
 * says so and carries their clause. The cells are read on the press, so a page
 * nobody downloads from builds none.
 *
 * @param {{file: string, anchor: string, what: {bg: string, en: string},
 *          period: {bg: string, en: string}, read?: string|null,
 *          source?: string|null, datasets?: string,
 *          columns: Array<{bg: string, en: string}>,
 *          rows: (lang: "bg"|"en") => Array<Array<string|number|null>>,
 *          ours?: Array<{bg: string, en: string}>}} spec
 * @param {string} path  the page the table is on, as `/market/`
 */
export function eurostatFile(spec, path) {
  const ours = spec.ours ?? [];
  const dataset = spec.datasets || null;
  const cite = (lang) =>
    citation(
      {
        what: spec.what[lang],
        period: spec.period[lang],
        publisher: REUSE.eurostat.name[lang],
        dataset,
        read: spec.read,
        ours: ours.map((c) => typed(c[lang])),
        path,
        anchor: spec.anchor,
      },
      lang
    );
  const changed = (lang) =>
    t(COPY.mktCsvOurs, lang, {
      cols: ours.map((c) => quote(typed(c[lang]), lang)).join(", "),
    });
  const csv = (lang) =>
    csvText(
      {
        publisher: "eurostat",
        dataset,
        read: spec.read ?? null,
        source: spec.source ?? null,
        cite: cite(lang),
        changed: ours.length ? { bg: changed("bg"), en: changed("en") } : null,
        columns: spec.columns.map((c) => c[lang]),
        rows: spec.rows(lang),
      },
      lang
    );
  return { file: spec.file, csv, cite };
}

/**
 * Hand the text to the browser as a file.
 *
 * A byte-order mark leads, so a spreadsheet opening the file on a Bulgarian
 * desktop reads UTF-8 rather than windows-1251 and «Евростат» survives. The
 * browser reads the blob after the click returns, and on a busy machine a
 * blob revoked on the next tick is gone before it is read: no file arrives.
 *
 * @param {string} name  the file name, without the extension
 * @param {string} text
 */
export function downloadCsv(name, text) {
  const blob = new Blob(["\ufeff", text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.csv`;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
