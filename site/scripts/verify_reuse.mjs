// The files a reader can take away from /market/, and the line they cite a
// figure by (`src/lib/reuse.js`).
//
// What is held here is the licence half: which publishers a file may carry,
// what travels at its head, and that the terms it links are the ones the
// sources page links. Whether the page offers a file under each figure it
// may, and none under имот.bg's, is `verify_render_market.mjs`'s.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

import {
  REUSE,
  citation,
  csvField,
  csvText,
  eurostatFile,
  inUnit,
  mayOffer,
  periodTable,
} from "../src/lib/reuse.js";
import { UPSTREAMS } from "../src/lib/legal.js";

const doc = (over = {}) => ({
  publisher: "eurostat",
  dataset: "prc_hpi_q",
  read: "2026-12-20",
  source: "https://ec.europa.eu/eurostat/databrowser/view/prc_hpi_q/default/table?lang=en",
  cite: "Индекс на цените на жилищата, 2026. Евростат (prc_hpi_q), цитирано по Вярно: https://vyarno.bg/market/#prices",
  changed: null,
  columns: ["period", "index"],
  rows: [
    ["2026-Q1", 270.1],
    ["2026-Q2", 272.6],
  ],
  ...over,
});

test("a field is quoted only when it has to be, and its quotes are doubled", () => {
  assert.equal(csvField("Евростат", "bg"), "Евростат");
  assert.equal(csvField("a, b", "en"), '"a, b"');
  assert.equal(csvField("a; b", "bg"), '"a; b"');
  assert.equal(csvField('the "real" one', "en"), '"the ""real"" one"');
  assert.equal(csvField("two\nlines", "en"), '"two\nlines"');
  assert.equal(csvField(Number.NaN, "bg"), "");
  assert.equal(csvField(null, "bg"), "");
});

test("a file is refused for a publisher whose terms do not reach it", () => {
  // имот.bg has no term granting reuse, so no file carries their figures; НСИ
  // forbid a composite work, so theirs travel alone; БНБ forbid an altered
  // one, so a column of ours over their cells is refused.
  assert.equal(mayOffer(["imot"], false), false);
  assert.equal(mayOffer(["nsi", "eurostat"], false), false);
  assert.equal(mayOffer(["nsi"], true), false);
  assert.equal(mayOffer(["bnb"], true), false);
  assert.equal(mayOffer([], false), false);
  assert.equal(mayOffer(["nsi"], false), true);
  assert.equal(mayOffer(["bnb"], false), true);
  assert.equal(mayOffer(["eurostat", "ecb"], true), true);
  assert.equal(csvText(doc({ publisher: "imot" }), "bg"), null);
  assert.equal(csvText(doc({ publisher: "nsi", changed: { bg: "x", en: "x" } }), "bg"), null);
});

test("the head of a file says whose figures, which dataset, when read and how to credit", () => {
  const lines = csvText(doc(), "bg").split("\r\n");
  assert.deepEqual(lines.slice(0, 6), [
    "Публикува;Евростат",
    "Таблица;prc_hpi_q",
    "Изтеглено на;2026-12-20",
    "Източник;https://ec.europa.eu/eurostat/databrowser/view/prc_hpi_q/default/table?lang=en",
    "Условия;https://ec.europa.eu/eurostat/help/copyright-notice",
    `Цитиране;${doc().cite}`,
  ]);
  // No modification, so neither the statement nor the clause.
  assert.equal(lines[6], "");
  assert.equal(lines[7], "period;index");
});

test("a number in the file is one a spreadsheet in that language reads as a number", () => {
  const table = (lang) => csvText(doc(), lang).split("\r\n").slice(7);
  assert.deepEqual(table("bg"), ["period;index", "2026-Q1;270,1", "2026-Q2;272,6", ""]);
  assert.deepEqual(table("en"), ["period,index", "2026-Q1,270.1", "2026-Q2,272.6", ""]);
});

test("a file with a column of ours states it, and Eurostat's clause travels with it", () => {
  // Eurostat's terms ask for both when the data are modified: the change
  // stated to the end user and their non-responsibility. The ЕЦБ ask only
  // for the first.
  const changed = { bg: "Колоната „средно“ е наша сметка.", en: "The “average” column is ours." };
  const en = csvText(doc({ changed }), "en").split("\r\n");
  assert.equal(en[6], `Modified,The “average” column is ours.`);
  assert.equal(en[7], `Disclaimer,${REUSE.eurostat.disclaimer.en}`);
  const ecb = csvText(doc({ publisher: "ecb", changed }), "bg").split("\r\n");
  assert.equal(ecb[6], "Променено;Колоната „средно“ е наша сметка.");
  assert.equal(ecb[7], "");
});

test("a file keeps Eurostat's marks, and says what each letter in it means", () => {
  // Without them an economist draws one line across two breaks. The key names
  // the letters that are in the table and no others, `dp` being two of them.
  const head = (bg, en) => ({ bg, en });
  const points = (...values) => values.map((value, i) => ({ period: `${2023 + i}`, value }));
  const cost = { points: points(1, 2, 3), flags: { 2025: "p" } };
  const price = { points: points(4, 5), flags: { 2024: "dp" } };
  const text = (lines, lang) => {
    const { columns, rows } = periodTable(head("година", "year"), lines);
    const file = csvText(doc({ columns: columns.map((c) => c[lang]), rows: rows() }), lang);
    return file.split("\r\n").slice(6, -1);
  };
  assert.deepEqual(text([[head("строеж, %", "work, %"), cost]], "bg"), [
    "Бележки;p: още не е окончателно",
    "",
    "година;строеж, %;Бележка",
    "2023;1;",
    "2024;2;",
    "2025;3;p",
  ]);
  const both = [
    [head("строеж", "work"), cost],
    [head("цена", "price"), price],
  ];
  assert.deepEqual(text(both, "en"), [
    "Notes,p: not final yet; d: counted by a different rule here",
    "",
    "year,work,Note on “work”,price,Note on “price”",
    "2023,1,,4,",
    "2024,2,,5,dp",
    "2025,3,p,,",
  ]);
  const plain = [[head("цена", "price"), { points: points(1), flags: {} }]];
  assert.deepEqual(text(plain, "bg"), ["", "година;цена", "2023;1"], "a column of no marks");
});

test("a head in a file is what somebody types to find it", () => {
  // The page holds a figure to its unit with two marks nobody can see.
  const head = inUnit({ bg: "На 15–\u206064\u00a0г.", en: "Aged 15 to 64" }, "%");
  const file = csvText(doc({ columns: [head.bg], rows: [["1\u00a0януари"]] }), "bg");
  assert.deepEqual(file.split("\r\n").slice(7, -1), ["На 15–64 г., %", "1 януари"]);
});

test("a citation names the figure, its period, the publisher and the section", () => {
  const c = {
    what: "House price index",
    period: "Q2 2026",
    publisher: "Eurostat",
    dataset: "prc_hpi_q",
    path: "/market/",
    anchor: "prices",
  };
  assert.equal(
    citation(c, "en"),
    "House price index, Q2 2026. Eurostat (prc_hpi_q), via Vyarno: https://vyarno.bg/en/market/#prices"
  );
  assert.equal(
    citation({ ...c, dataset: null }, "bg"),
    "House price index, Q2 2026. Eurostat, цитирано по Вярно: https://vyarno.bg/market/#prices"
  );
  // The series moves after the day it was read, and only the day says which.
  const read = { ...c, read: "2026-12-20" };
  assert.match(citation(read, "en"), /Eurostat \(prc_hpi_q\), read on 20\s?December 2026, via/);
  assert.match(citation(read, "bg"), /\(prc_hpi_q\), прочетено на 20\s?декември 2026\s?г\., цити/);
  // A Bulgarian period ends in «г.», and the full stop after it is that one.
  assert.equal(
    citation({ ...c, what: "Индекс", period: "II трим. 2026 г.", publisher: "Евростат" }, "bg"),
    "Индекс, II трим. 2026 г. Евростат (prc_hpi_q), цитирано по Вярно: https://vyarno.bg/market/#prices"
  );
});

test("a year in a citation has its «г.», held to it, and English has none", () => {
  const c = { what: "Инфлация", publisher: "Евростат", path: "/how/", anchor: "inflation" };
  for (const period of ["2025", "1997–2025"]) {
    const said = citation({ ...c, period }, "bg");
    assert.ok(said.startsWith(`Инфлация, ${period}\u00a0г. Евростат`), said);
    assert.ok(citation({ ...c, period }, "en").startsWith(`Инфлация, ${period}. Евростат`));
  }
});

test("a citation names the columns we worked out, and says whose they are", () => {
  const c = {
    what: "Средно платено",
    period: "2026 г.",
    publisher: "Евростат",
    path: "/market/",
    anchor: "deals",
  };
  assert.equal(
    citation({ ...c, ours: ["Ново", "Старо"] }, "bg"),
    "Средно платено, 2026 г. Евростат, цитирано по Вярно; колоните „Ново“ и „Старо“ са изчислени от Вярно: " +
      "https://vyarno.bg/market/#deals"
  );
  assert.match(
    citation({ ...c, ours: ["Place"] }, "en"),
    /via Vyarno, which worked out the column “Place”: https/
  );
  // One description gives the page its line and its file, so neither can keep quiet.
  const file = eurostatFile(
    {
      file: "x",
      anchor: "deals",
      what: { bg: "Средно платено", en: "Average paid" },
      period: { bg: "2026 г.", en: "2026" },
      columns: [{ bg: "Ново", en: "New" }],
      ours: [{ bg: "Ново", en: "New" }],
      rows: () => [[1]],
    },
    "/market/"
  );
  assert.match(file.cite("bg"), /колоната „Ново“ е изчислена от Вярно/);
  assert.ok(file.csv("en").includes(file.cite("en")), "the file cites itself otherwise");
});

test("a file that carries a place in a ranking says the place is ours", () => {
  // Eurostat publish the figure and never the order, so a file whose head
  // keeps quiet about «Място» credits them with our ranking. Read from the
  // source: a page builds its file on the press, and a `?:` with one branch
  // that forgets looks right in whichever state a browser happens to be in.
  let found = 0;
  const src = new URL("../src/", import.meta.url);
  for (const name of readdirSync(src).filter((f) => f.endsWith(".svelte"))) {
    const page = readFileSync(new URL(name, src), "utf-8");
    const alias = /const (\w+) = COPY\.mktColRank;/.exec(page)?.[1];
    const rank = new RegExp(`COPY\\.mktColRank\\b${alias ? `|\\b${alias}\\b` : ""}`);
    for (const spec of page.split(/\b(?:take|eurostatFile)\(/).slice(1)) {
      const columns = /\bcolumns: \[([^\]]*)\]/.exec(spec)?.[1] ?? "";
      if (!rank.test(columns)) continue;
      found += 1;
      const ours = /\bours: ([^\n]*),\n/.exec(spec)?.[1] ?? "";
      const lists = ours.match(/\[[^\]]*\]/g) ?? [];
      assert.ok(lists.length > 0, `${name}: a file with a place in it has no \`ours\``);
      for (const list of lists) assert.match(list, rank, `${name}: \`ours: ${ours}\``);
    }
  }
  assert.ok(found > 0, "no page offers a file with a place in it: this stopped checking");
});

test("every publisher a file may carry links the terms the sources page links", () => {
  // The two lists are kept apart so the market bundle does not carry four
  // licence summaries; what may not happen is a file pointing a reader at
  // terms the sources page has stopped quoting.
  for (const [key, terms] of Object.entries(REUSE)) {
    const upstream = UPSTREAMS.find((u) => u.id === key);
    assert.ok(upstream, `${key} offers files and is not an upstream on the sources page`);
    assert.equal(
      terms.terms,
      upstream.termsUrl,
      `${key}'s terms link differs from the sources page`
    );
  }
  assert.equal(REUSE.imot, undefined, "имот.bg must never be a publisher a file may carry");
});
