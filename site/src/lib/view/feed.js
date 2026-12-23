/**
 * What a feed reader is told about each payload's latest release: «Последно
 * обновени» from `/kalendar/` as Atom, written to `dist/` by
 * `scripts/gen-feed.mjs`.
 *
 * Built from the same rows as the page (`view/releases.js#releaseRows`), so
 * the two cannot disagree about a date or a figure. **Every date in it is a
 * payload's**: an entry is updated on the day its figures were fetched and the
 * feed on the newest of those, so a rebuild over unchanged data writes the
 * same bytes and a reader's client sees nothing new. The build's clock would
 * make every deploy look like news.
 *
 * An entry's id is the payload's file and its period, so a new period is a new
 * entry and Eurostat's full release replacing its flash for the same month is
 * the same entry updated. The author is the provider the JSON-LD names, read
 * off `IDENTITY` so the two cannot drift; nothing in the feed is the reader's.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_feed.mjs`. Nothing the browser loads imports it.
 */
import { COPY, t } from "../content.js";
import { dateShort } from "../format.js";
import { IDENTITY } from "../legal.js";
import { langHref } from "../stores.js";
import { FEED, forPeriod, latestFirst } from "./calendar.js";
import { SHARE_ORIGIN } from "./share.js";

const PROVIDER = IDENTITY.find((row) => row.id === "legal_name").value;

/** The feed's own address in `lang`, which every entry names in its head. */
export const feedUrl = (lang) => `${SHARE_ORIGIN}${langHref(FEED, lang)}`;

const escape = (text) =>
  String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/** A payload's day as an Atom timestamp: the day, at its first instant. */
const stamp = (day) => `${day}T00:00:00Z`;

/**
 * The feed in `lang` for `rows`, as the XML document.
 *
 * @param {Array<object>} rows `releaseRows`'s
 * @param {"bg"|"en"} lang
 * @returns {string}
 */
export function atomFeed(rows, lang) {
  const dated = latestFirst(rows).filter((row) => row.asOf);
  if (!dated.length) {
    // Atom requires the feed's `updated`, and the only date it may carry is a
    // payload's. No payload dated is a broken checkout, not an empty feed.
    throw new Error("atomFeed: no row carries an as_of to date the feed by");
  }
  const updated = dated
    .map((row) => row.asOf)
    .sort()
    .at(-1);
  const page = `${SHARE_ORIGIN}${langHref("/kalendar/", lang)}`;
  const entries = dated.map((row) => {
    const period = row.periodIsDay ? dateShort(row.period, lang) : forPeriod(row.period, lang);
    // A figure for another period than the entry's says which, or the title
    // would date it by the entry's (view/releases.js#euPrices).
    const own = row.figure?.period?.[lang];
    // One about a part of the release says which part: the payload's name
    // beside piped gas's rate would give it to every price.
    const of = row.figure?.of ? `${row.figure.of[lang]} ` : "";
    const said = row.figure ? `: ${of}${row.figure.value[lang]}${own ? ` (${own})` : ""}` : "";
    const told =
      row.figure && `${row.figure.value[lang]} ${row.figure.what[lang]}${own ? `, ${own}` : ""}`;
    // «2025 г.» already ends the sentence.
    const what = told ? `${told}${told.endsWith(".") ? "" : "."} ` : "";
    const href = row.href ? `${SHARE_ORIGIN}${langHref(row.href, lang)}` : page;
    const read = t(COPY.calFeedRead, lang, { date: dateShort(row.asOf, lang) });
    return [
      "  <entry>",
      `    <id>tag:vyarno.bg,2026:${escape(row.file)}/${escape(row.period ?? row.asOf)}</id>`,
      `    <title>${escape(`${row.name[lang]}, ${period}${row.mark?.[lang] ?? ""}${said}`)}</title>`,
      `    <updated>${stamp(row.asOf)}</updated>`,
      `    <link rel="alternate" type="text/html" href="${escape(href)}"/>`,
      `    <summary>${escape(`${what}${read}`)}</summary>`,
      "  </entry>",
    ].join("\n");
  });
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    `<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${lang}">`,
    `  <id>${feedUrl(lang)}</id>`,
    `  <title>${escape(t(COPY.calFeedTitle, lang))}</title>`,
    `  <subtitle>${escape(t(COPY.calFeedSubtitle, lang))}</subtitle>`,
    `  <updated>${stamp(updated)}</updated>`,
    `  <link rel="self" type="application/atom+xml" href="${feedUrl(lang)}"/>`,
    `  <link rel="alternate" type="text/html" href="${page}"/>`,
    `  <author><name>${escape(PROVIDER)}</name><uri>${SHARE_ORIGIN}${langHref("/legal/", lang)}</uri></author>`,
    // The footer's year is the reader's; a file has no reader, so the newest figure's.
    `  <rights>${escape(t(COPY.footerNote, lang, { year: updated.slice(0, 4) }))}</rights>`,
    ...entries,
    "</feed>",
    "",
  ].join("\n");
}
