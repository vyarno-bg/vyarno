/**
 * The checks a page of charts and files owes, on whichever page draws them.
 *
 * `/market/`, `/how/` and `/evropa/` read a chart by pointer, finger and arrow
 * key (`lib/readout.js`) and offer Eurostat's tables as files
 * (`lib/reuse.js#tableFile`). One body each, called by every suite with the
 * page's own `main`, so a rule tightened for one page is tightened for all.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REUSE } from "../src/lib/reuse.js";

/**
 * Every chart in `main` answers a pointer and the arrow keys with the point
 * under them, and lets go on Escape.
 *
 * A `<title>` is the browser's tooltip and nothing else: no finger and no
 * keyboard reaches it. A series says the same period and figure in the line
 * over its plot, which goes back to the point it rested on, and a ranking in a
 * box over it, which goes away. Measured on the mark's own centre, so a reading
 * naming the neighbouring point is red, and on its `<title>`, so the figure is
 * the one the mark was drawn for.
 *
 * @param {import("playwright").Page} page
 * @param {{main: string, width: number, charts: number}} at
 *        the page's `main` selector, the viewport width and how many charts it draws
 */
export async function chartsRead(page, { main, width, charts }) {
  /** Whether a reading has every figure of a mark's title, which lists them on one line. */
  const flat = (text) => text.replace(/\s+/g, " ");
  const says = async (read, mark) =>
    flat(await mark.locator("title").textContent())
      .split(": ")[1]
      .split(", ")
      .every((figure) => flat(read).includes(figure));
  const plots = page.locator(`${main} figure.chart .plot`);
  const n = await plots.count();
  assert.ok(n >= charts, `${n} charts to read`);
  for (let k = 0; k < n; k += 1) {
    const plot = plots.nth(k);
    const pane = plot.locator("svg.pane");
    const over = plot.locator("xpath=parent::*[contains(@class, 'plotted')]");
    const line = (await over.count()) === 1;
    const box = line ? over.locator("p.reads") : plot.locator("p.readout");
    const rest = line ? await box.innerText() : "";
    const marks = pane.locator("rect.plot-bar, rect.plot-hit");
    const count = await marks.count();
    const j = Math.floor(count / 3);
    await pane.scrollIntoViewIfNeeded();
    const mark = await marks.nth(j).boundingBox();
    // The centre on both axes: a series is read across the box and a ranking
    // down it, and the centre of a mark is on it either way.
    await page.mouse.move(mark.x + mark.width / 2, mark.y + mark.height / 2);
    await assert.doesNotReject(box.waitFor({ state: "visible", timeout: 2000 }), `chart ${k}`);
    const read = await box.innerText();
    assert.ok(
      await says(read, marks.nth(j)),
      `chart ${k}: the pointer is on mark ${j} and the reading says «${read}»`
    );
    assert.doesNotMatch(read, /\b\d{4}-(Q\d|\d{2})\b/, `chart ${k} reads «${read}»`);
    assert.equal(await pane.locator(".is-read").count(), 1, `chart ${k} marks one point`);

    await page.mouse.move(0, 0);
    await pane.focus();
    await page.keyboard.press("End");
    assert.ok(await says(await box.innerText(), marks.nth(count - 1)));
    await page.keyboard.press("ArrowLeft");
    assert.ok(
      await says(await box.innerText(), marks.nth(count - 2)),
      `chart ${k}: one step left reads «${await box.innerText()}»`
    );
    await page.keyboard.press("Home");
    assert.ok(await says(await box.innerText(), marks.nth(0)));
    // A box sits over the plot, so at either end it may not push a
    // phone's page sideways.
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(wide <= width, `chart ${k} at ${width}px scrolls the page to ${wide}px`);
    await page.keyboard.press("Escape");
    if (line) assert.equal(await box.innerText(), rest, `chart ${k} stays on a point left behind`);
    else assert.equal(await box.isVisible(), false, `chart ${k} keeps its box after Escape`);
  }
}

/**
 * Where a plot draws several lines, the line over it names each beside a stroke
 * of that line's own colour and dash.
 *
 * The stroke is the only key there is: one in another colour names a line the
 * plot does not draw, and a solid one beside a dashed line names its neighbour.
 *
 * @param {import("playwright").Page} page
 * @param {string} main  the page's `main` selector
 * @returns {Promise<{where: string, names: string[]}[]>} the charts with several lines
 */
export async function linesNamed(page, main) {
  const charts = await page.locator(`${main} .plotted`).evaluateAll((els) =>
    els
      .map((el) => ({
        where: el.closest("section[id], details.fold")?.id ?? el.closest("[id]")?.id,
        lines: [...el.querySelectorAll(".plot-line:not(.carried)")].map((line) => {
          const { stroke, strokeDasharray } = getComputedStyle(line);
          return { stroke, dashed: strokeDasharray !== "none" };
        }),
        names: [...el.querySelectorAll(".reads .val")].map((val) => {
          const key = val.querySelector(".stroke");
          const { backgroundColor, backgroundImage } = key ? getComputedStyle(key) : {};
          return {
            text: val.textContent.replace(/\s+/g, " ").trim(),
            backgroundColor,
            backgroundImage,
          };
        }),
      }))
      .filter((chart) => chart.lines.length > 1)
  );
  for (const { where, lines, names } of charts) {
    assert.equal(
      names.length,
      lines.length,
      `#${where}: ${names.length} names, ${lines.length} lines`
    );
    for (const { stroke, dashed } of lines) {
      const own = names.filter(({ backgroundColor, backgroundImage }) =>
        dashed
          ? backgroundImage.includes(stroke) && backgroundImage.includes("rgba(0, 0, 0, 0)")
          : backgroundColor === stroke && backgroundImage === "none"
      );
      assert.equal(own.length, 1, `#${where}: ${own.length} names are drawn as ${stroke}`);
    }
    for (const { text } of names) {
      assert.match(text, /^\p{L}.*\s(—|[−+]?\d[\s\S]*)$/u, `#${where} names a line «${text}»`);
    }
  }
  return charts.map(({ where, names }) => ({ where, names: names.map((n) => n.text) }));
}

/** One CSV line's fields, quotes undone (RFC 4180). */
export function fields(line, lang) {
  const sign = lang === "en" ? "," : ";";
  const out = [""];
  for (let i = 0, quoted = false; i < line.length; i++) {
    const c = line[i];
    if (quoted && c === '"' && line[i + 1] === '"') out[out.length - 1] += line[i++];
    else if (c === '"') quoted = !quoted;
    else if (c === sign && !quoted) out.push("");
    else out[out.length - 1] += c;
  }
  return out;
}

/** The head rows' labels, as `lib/reuse.js` writes them. */
const LABEL = {
  publisher: { bg: "Публикува", en: "Publisher" },
  dataset: { bg: "Таблица", en: "Dataset" },
  read: { bg: "Изтеглено на", en: "Read on" },
  terms: { bg: "Условия", en: "Terms" },
  cite: { bg: "Цитиране", en: "Attribution" },
  changed: { bg: "Променено", en: "Modified" },
  disclaimer: { bg: "Отговорност", en: "Disclaimer" },
  marks: { bg: "Бележки", en: "Notes" },
};

/** What a column of numbers may be in, as its head says it. */
const UNIT =
  /%|€|СПС|PPS|= 100$|са 100$|is 100$|хиляди|thousand|^Хора на|^People on|жилища$|^Homes sold$|^Място$|^Place$/;

/**
 * Every file offered in `main` is Eurostat's, says so at its head, and is the
 * table it sits by.
 *
 * A file leaves without the page around it, so its head rows are all the
 * provenance it keeps: whose, which dataset, read when, under which terms,
 * and, where a column is ours, that and Eurostat's disclaimer. It is offered
 * only under a line citing nobody but Eurostat, the one publisher whose terms
 * let a file carry a figure of ours (`lib/reuse.js`).
 *
 * @param {import("playwright").Page} page
 * @param {{main: string, route: string, lang: "bg"|"en"}} at
 *        the page's `main` selector, its route as `/market/`, and its language
 * @returns {Promise<string[]>} the anchors a file was offered under, in order
 */
export async function filesOffered(page, { main, route, lang }) {
  const takes = page.locator(`${main} .takeaway`);
  const where = await takes.evaluateAll(
    (els, main) =>
      els.map((el) => {
        // Outside a source line it cites nobody, and reads as citing nobody.
        const line = el.closest(".src, .cap") ?? el;
        const hosts = [...line.querySelectorAll("a[href^='http']")].map(
          (a) => new URL(a.href).host
        );
        const ids = [
          ...document.querySelectorAll(`${main} :is(h2, h3, section, details.fold)[id]`),
        ];
        const anchor = ids.filter((h) => h.compareDocumentPosition(el) & 4).pop()?.id;
        const prev = line.previousElementSibling;
        const next = line.nextElementSibling;
        // A page with one disclosure to a section keeps a chart's table in it,
        // and the first one there is the chart's.
        const place = line.closest("section, details.fold");
        const table = prev?.matches(".scroll")
          ? prev.querySelector("table")
          : next?.matches("details.numbers")
            ? next.querySelector("table")
            : (place?.querySelector("details.method details.numbers table") ??
              place?.querySelector("details.method .scroll table") ??
              null);
        // A row past the publisher's newest is НСИ's or ours, and in no file.
        const rows = table?.querySelectorAll("tbody tr:not(.ahead)").length ?? null;
        return { hosts, anchor, rows, only: el.querySelector(".only")?.textContent ?? "" };
      }),
    main
  );
  assert.ok(where.length > 0, `${route} offers no file at all`);
  // Each file is read as the page hands it over, and the first one through
  // the browser's own download too, so the bytes a reader saves are the ones
  // checked, mark included.
  await page.evaluate(() => {
    const click = HTMLAnchorElement.prototype.click;
    window.files = [];
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) window.files.push({ name: this.download, href: this.href });
      return click.call(this);
    };
  });
  for (const [i, at] of where.entries()) {
    const take = takes.nth(i);
    // A line may cite НСИ too, for the quarter past Eurostat's newest. The file
    // has none of it, and beside such a line it has to say so.
    const others = at.hosts.filter((h) => h !== "ec.europa.eu");
    assert.ok(
      at.hosts.length > others.length &&
        others.every((h) => h === "www.nsi.bg") &&
        others.length > 0 === at.only.includes(REUSE.eurostat.name[lang]),
      `#${at.anchor} offers a file saying «${at.only}» beside a line citing ${at.hosts.join(", ")}`
    );
    await take.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const saved = i === 0 ? page.waitForEvent("download") : null;
    await take.locator("button").first().click();
    const file = await page.evaluate(async () => {
      const a = window.files.pop();
      return a && { name: a.name, text: await (await fetch(a.href)).text() };
    });
    assert.ok(file, `#${at.anchor}: pressing it handed the browser no file`);
    assert.match(file.name, /^vyarno-[a-z0-9-]+\.csv$/, `#${at.anchor}`);
    if (saved) {
      const bytes = readFileSync(await (await saved).path(), "utf8");
      // The mark that keeps a spreadsheet reading UTF-8 is in the bytes, and
      // `text()` drops it on the way out.
      assert.equal(bytes, `\ufeff${file.text}`, `#${at.anchor}: the saved file differs`);
    }
    await take.locator("button").nth(1).click();
    const cited = (await take.locator(".cited").innerText()).trim();

    const lines = file.text.split("\r\n");
    const gap = lines.indexOf("");
    const head = Object.fromEntries(lines.slice(0, gap).map((line) => fields(line, lang)));
    const [columns, ...rows] = lines.slice(gap + 1, -1).map((line) => fields(line, lang));
    const label = (k) => LABEL[k][lang];
    assert.equal(head[label("publisher")], REUSE.eurostat.name[lang], `#${at.anchor}`);
    assert.match(head[label("dataset")] ?? "", /^[a-z0-9_]+( [a-z0-9_]+)*$/, `#${at.anchor}`);
    assert.match(head[label("read")] ?? "", /^\d{4}-\d{2}-\d{2}/, `#${at.anchor}`);
    assert.equal(head[label("terms")], REUSE.eurostat.terms, `#${at.anchor}`);
    if (label("changed") in head) {
      assert.equal(head[label("disclaimer")], REUSE.eurostat.disclaimer[lang], `#${at.anchor}`);
    }
    assert.equal(head[label("cite")], cited, `#${at.anchor}: the file cites itself otherwise`);
    assert.match(cited, lang === "en" ? /read on \d/ : /прочетено на \d/, `#${at.anchor}`);
    for (const [i, column] of columns.entries()) {
      assert.doesNotMatch(column, /[\u2060\u00a0]/, `#${at.anchor}: «${column}» cannot be typed`);
      const cells = rows.map((row) => row[i]).filter(Boolean);
      // A column of names, periods or marks has no unit.
      if (!cells.length || !cells.every((x) => /^-?\d+([.,]\d+)?$/.test(x)) || i === 0) continue;
      assert.match(column, UNIT, `#${at.anchor}: «${column}» says no unit`);
    }
    const letters = columns.flatMap((column, i) =>
      /^(Бележка|Note)/.test(column) ? rows.map((row) => row[i]) : []
    );
    for (const letter of new Set(letters.join(""))) {
      assert.ok(
        (head[label("marks")] ?? "").includes(`${letter}: `),
        `#${at.anchor}: the file never says what «${letter}» means`
      );
    }
    assert.ok(
      cited.includes(lang === "en" ? "via Vyarno" : "цитирано по Вярно") &&
        cited.endsWith(`https://vyarno.bg${lang === "en" ? "/en" : ""}${route}#${at.anchor}`),
      `#${at.anchor} cites itself as «${cited}»`
    );
    assert.notEqual(at.rows, null, `#${at.anchor}: no table beside the file`);
    assert.equal(rows.length, at.rows, `#${at.anchor}: the file is not the table beside it`);
    for (const row of rows) {
      assert.equal(row.length, columns.length, `#${at.anchor}: ${row.join(",")}`);
      assert.ok(
        row.some((f) => (lang === "en" ? /^-?\d+(\.\d+)?$/ : /^-?\d+(,\d+)?$/).test(f)),
        `#${at.anchor}: ${row.join(",")}`
      );
    }
  }
  return where.map((at) => at.anchor);
}
