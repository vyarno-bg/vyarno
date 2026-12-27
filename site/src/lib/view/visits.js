/**
 * What `/posetiteli/` and the footer's line say of the counter's answer: which
 * day the big number is, which days are drawn, and what an incomplete one may
 * not claim.
 *
 * Two rules live here because a number is lost to either. **Days are never
 * added into people**: the counter cannot tell yesterday's person from today's,
 * so there is an average and a busiest day and no total. And a day the counter
 * missed part of is «поне», is left out of the average, and is a gap where
 * nothing was counted at all, since a zero would say nobody came.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_visits.mjs`.
 */
import { COPY, t } from "../content.js";
import { integer } from "../format.js";
import { TABS, TOOLS } from "../nav.js";
import { niceTicks } from "../plot.js";
import { ARRIVALS, DAYS_SHOWN, dayFrom } from "../visit-words.js";

/** A chart of three columns is three slabs, so a young counter draws two weeks. */
const FEWEST_DRAWN = 14;
/** The pages listed. The rest are opened by too few for an order to mean much. */
const PAGES_LISTED = 8;
/** Out of six people «100 от всеки 100» is one habit, so neither list is made. */
const FEWEST_OUT_OF_100 = 100;

/** The pages with no entry in the menu, by the name this page gives them. */
const UNLISTED = {
  cities: { label: COPY.visitsPageCities, href: "/vsichko/#cities" },
  all: { label: COPY.dirH1, href: "/vsichko/" },
  legal: { label: COPY.visitsPageLegal, href: "/legal/" },
  support: { label: COPY.visitsPageSupport, href: "/support/" },
  visits: { label: COPY.visitsH1, href: "/posetiteli/" },
};

/**
 * A page by name. An entry's word is short because it stands under its tab: on
 * its own «Цени» could be the shops or the homes, so here it brings the tab.
 */
function pageOf(id) {
  const tool = TOOLS.find((each) => each.id === id);
  if (!tool) return UNLISTED[id];
  const tab = TABS.find((each) => each.id === tool.tab).label;
  const named = (lang) => `${tab[lang]}: ${tool.label[lang]}`;
  return { label: { bg: named("bg"), en: named("en") }, href: tool.href };
}

const LOCALE = { bg: "bg-BG", en: "en-GB" };

/** «21 декември», «21 December»: every day here is within a month of today. */
export const dayInWords = (day, lang) =>
  new Intl.DateTimeFormat(LOCALE[lang], { day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(day)
  );

/** «21.12», «21 Dec», for under a column. */
export const dayInFigures = (day, lang) =>
  new Intl.DateTimeFormat(LOCALE[lang], { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(day)
  );

/** The hour and minute in Bulgaria, which is the day the counter keeps. */
export const clockInSofia = (at) =>
  new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Sofia",
  }).format(at);

/** The word after a number of people: «1 човек», «2 души». */
export const personWord = (n, lang) => t(n === 1 ? COPY.visitsPerson : COPY.visitsPeople, lang);

/** «412 души», and «поне 412 души» for a day not counted in full. */
export const people = ({ people: n, short }, lang) =>
  [short && t(COPY.visitsAtLeast, lang), integer(n, lang), personWord(n, lang)]
    .filter(Boolean)
    .join(" ");

/** A share out of 100 people, whole: «под 1» rather than a zero that is not one. */
export const outOf100 = (share, lang) =>
  share > 0 && share < 1 ? t(COPY.visitsUnder1, lang) : integer(share, lang);

/**
 * The footer's line, or null where there is no number to print.
 *
 * @param {{people: number, short: boolean} | null} last  `analytics.js#lastDay`
 * @param {"bg"|"en"} lang
 */
export const footerLine = (last, lang) =>
  last?.people > 0 ? t(COPY.visitsLine, lang, { p: people(last, lang) }) : null;

/**
 * The columns: every day from the first drawn to today, a day the answer does
 * not carry as one with no people rather than none.
 */
function columns({ today, days, since }) {
  const oldest = dayFrom(today.day, -DAYS_SHOWN);
  const youngest = dayFrom(today.day, 1 - FEWEST_DRAWN);
  const first = since < oldest ? oldest : since < youngest ? since : youngest;
  const known = new Map(days.map((day) => [day.day, day]));
  const drawn = [];
  for (let day = first; day < today.day; day = dayFrom(day, 1)) {
    drawn.push(known.get(day) ?? { day, people: null, opened: null, short: false });
  }
  return [...drawn, { ...today, running: true }];
}

/** An axis whose every label is a number of people, never 2.5 of them. */
function peopleAxis(most) {
  const axis = niceTicks(0, Math.max(4, most), 4);
  return { ...axis, values: axis.values.filter(Number.isInteger) };
}

/** What a run of days comes to, or null for fewer than two of them. */
function summary(days) {
  if (days.length < 2) return null;
  const whole = days.filter((day) => !day.short);
  return {
    // An average of one day is that day's number under a second name.
    average:
      whole.length > 1
        ? Math.round(whole.reduce((sum, day) => sum + day.people, 0) / whole.length)
        : null,
    best: days.reduce((most, day) => (day.people > most.people ? day : most)),
    opened: days.reduce((sum, day) => sum + day.opened, 0),
    short: days.some((day) => day.short),
    from: days[0].day,
    to: days.at(-1).day,
  };
}

/**
 * The page off the counter's answer.
 *
 * `state` is what the page says first: `wait` before an answer (which is all
 * the build ever has), `failed`, `off` where no database is counting yet, `new`
 * before the first day is over, `numbers`.
 *
 * @param {object | null | undefined} answer  undefined before one, null for none
 */
export function visitsPage(answer) {
  if (answer === undefined) return { state: "wait" };
  if (!answer) return { state: "failed" };
  if (!answer.counting) return { state: "off" };
  const { today, days, pages, arrivals } = answer;
  const last = days.at(-1) ?? null;
  const drawn = columns(answer);
  const enough = days.reduce((sum, day) => sum + day.people, 0) >= FEWEST_OUT_OF_100;
  return {
    state: last ? "numbers" : "new",
    today: today.people > 0 ? today : null,
    last,
    // The day before today has no row if the counter was down for all of it.
    lastIsYesterday: last?.day === dayFrom(today.day, -1),
    drawn,
    axis: peopleAxis(Math.max(...drawn.map((day) => day.people ?? 0))),
    hasShort: days.some((day) => day.short),
    summary: summary(days),
    pages: Object.entries(enough ? pages : {})
      .map(([id, share]) => ({ id, share, ...pageOf(id) }))
      .filter((page) => page.label)
      .sort((a, b) => b.share - a.share)
      .slice(0, PAGES_LISTED),
    arrivals: (enough ? ARRIVALS : [])
      .map((id) => ({ id, share: arrivals[id] ?? 0 }))
      .sort((a, b) => b.share - a.share),
  };
}

/** One column as the line over the chart reads it (`lib/Plot.svelte`). */
export function columnRead(day, lang) {
  const when = dayInWords(day.day, lang);
  if (day.people === null) return { when, values: [{ text: t(COPY.visitsGap, lang) }] };
  return {
    when: day.running ? `${t(COPY.visitsTodayShort, lang)}, ${clockInSofia(day.at)}` : when,
    values: [{ text: people(day, lang) }],
    aside: t(COPY.visitsOpened, lang, { n: integer(day.opened, lang) }),
  };
}
