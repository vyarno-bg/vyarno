/**
 * Bulgaria among the 27: where each of six published figures puts the country.
 *
 * **Every value is Eurostat's cell and every rank is ours.** The payload is six
 * cross-sections read as published (`eu_compare.json`); what this module adds
 * is the order, done on the figures as the page prints them
 * (`mirror.js#rankDescending`), and one ratio, Bulgaria's take-home pay over
 * the EU's. A member with no figure at the block's period is named, never
 * ranked, and `of` counts the members that were.
 *
 * The EU figure is Eurostat's own EU27_2020 aggregate, drawn beside the
 * ranking and never inside it: it is not a member, and a mean of the members'
 * figures would be a different number, each country counting once rather than
 * by its weight.
 *
 * One of the modules under `src/lib/view/`, paired with
 * `scripts/verify_view_europe.mjs`.
 */
import { COPY, t } from "../content.js";
import { rankDescending } from "../mirror.js";
import {
  bgIn,
  dateLong,
  euro,
  integer,
  moneyExact,
  percentShare,
  percentSigned,
  periodLong,
} from "../format.js";
import { listed } from "../words.js";
import { both, ranks } from "./card.js";
import { payrollShown } from "./payroll.js";

export const EU_AGGREGATE = "EU27_2020";

/**
 * The six, in the order the page draws them: what answers «are we the poorest»
 * first, pay and then GDP per person, which the opening's two figures do not
 * settle, and the two monthly rates last. `anchor` is the section's id, which other pages
 * link to; `decimals` is the precision the figure is printed and ranked at;
 * `noun` is what a place is said of, in the gender Bulgarian says it in.
 */
export const EU_FIGURES = Object.freeze(
  [
    { key: "net_earnings", anchor: "pay", decimals: 0, noun: COPY.euNounPay, form: "f" },
    { key: "gdp_per_head", anchor: "gdp", decimals: 0, noun: COPY.euNounGdp, form: "m" },
    { key: "minimum_wage", anchor: "min-wage", decimals: 0, noun: COPY.euNounMinimum, form: "f" },
    { key: "price_level", anchor: "prices", decimals: 1, noun: COPY.euNounPrices, form: "pl" },
    { key: "inflation", anchor: "inflation", decimals: 1, noun: COPY.euNounInflation, form: "f" },
    { key: "unemployment", anchor: "unemployment", decimals: 1, noun: COPY.euNounWork, form: "f" },
  ].map(Object.freeze)
);

/**
 * The figures Eurostat's own page for the dataset opens on, as read in a
 * browser on 2026-12-27. For the other two it opens on another measure under
 * the same name: pay at half the average, prices as an index.
 */
const TABLE_OPENS_ON = ["gdp_per_head", "minimum_wage", "price_level", "unemployment"];

const figure = (key) => EU_FIGURES.find((f) => f.key === key) ?? null;

/**
 * A figure of one block written the way the page writes it, unit included.
 *
 * The two indices are EU = 100, so a value IS a percentage of the EU's and is
 * written as one: «63,2%» reads where «63,2 (ЕС = 100)» has to be explained.
 * The minimum wage's second column is in purchasing power standards, which
 * Eurostat abbreviate СПС in Bulgarian and PPS in English; one buys what a euro
 * buys at the EU's average prices, which is how the page puts it in words.
 *
 * @param {string} key
 * @param {number|null|undefined} value
 * @param {"bg"|"en"} lang
 * @param {"eur"|"pps"} [unit]
 */
export function euFigureText(key, value, lang, unit = "eur") {
  const f = figure(key);
  if (!f || !Number.isFinite(value)) return "—";
  if (unit === "pps") return `${integer(value, lang)}\u00a0${lang === "bg" ? "СПС" : "PPS"}`;
  if (key === "net_earnings" || key === "minimum_wage") return euro(value, lang, f.decimals);
  // A change over a year, which carries its sign on every page.
  if (key === "inflation") return percentSigned(value, f.decimals, lang);
  return percentShare(value, f.decimals, lang);
}

/**
 * The period a block is for, the way a sentence says it: «2025 г.», «ноември
 * 2026 г.», and for the minimum wage the day its half-year's rate is in force,
 * «1 юли 2026 г.», because that is what Eurostat's S2 means.
 *
 * @param {string|null|undefined} period
 * @param {"bg"|"en"} lang
 */
export function euPeriodText(period, lang) {
  const text = String(period ?? "");
  if (/^\d{4}$/.test(text)) return lang === "bg" ? `${text}\u00a0г.` : text;
  const day = halfYearDay(text);
  if (day) {
    return new Date(`${day}T00:00:00Z`).toLocaleDateString(lang === "bg" ? "bg-BG" : "en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }
  return periodLong(text, lang);
}

/**
 * The day a half-year's minimum wage is in force, which is what Eurostat's
 * S1 and S2 stand for: 1 January and 1 July (`earn_minw_esms` §5).
 *
 * @param {string|null|undefined} period  "2026-S2"
 * @returns {string|null} ISO day
 */
export function halfYearDay(period) {
  const m = /^(\d{4})-S([12])$/.exec(String(period ?? ""));
  return m ? `${m[1]}-${m[2] === "1" ? "01" : "07"}-01` : null;
}

/**
 * A ranking of the members as the table the page draws it: the members in rank
 * order, and the EU and euro-area averages placed where their own figure falls
 * but never given a rank (the head of this file says why they are not in it). `scale`
 * spans every row and zero, so each row's bar is read from the same baseline.
 *
 * @param {{rows?: Array<{geo: string, value: number, rank: number}>,
 *          eu?: {geo: string, value: number}|null,
 *          euroArea?: {geo: string, value: number}|null}|null} ranking
 */
export function rankedWithAverages(ranking) {
  const averages = [ranking?.eu, ranking?.euroArea]
    .filter((a) => a && Number.isFinite(a.value))
    .map((a) => ({ ...a, rank: null }));
  // A stable sort over members-then-averages: an average level with a member
  // sits under it, so the ranked row is never the one displaced.
  const rows = [...(ranking?.rows ?? []), ...averages].sort((a, b) => b.value - a.value);
  const values = rows.map((r) => r.value);
  return { rows, scale: { min: Math.min(0, ...values), max: Math.max(0, ...values) } };
}

/**
 * One figure's ranking of the members, highest first.
 *
 * `unit` is "pps" only for the minimum wage, the one block carrying a second
 * column; there is no EU figure in either. `ties` names the members sharing
 * Bulgaria's place, so a sentence can say so rather than leave a reader to
 * find two equal bars. `table` is the ranking with the EU placed where its
 * figure falls and unranked (`rankedWithAverages`), and `scale`
 * spans every bar, the EU's mark and zero.
 *
 * @param {object|null} euCompare
 * @param {string} key  one of `EU_FIGURES`
 * @param {"eur"|"pps"} [unit]
 */
export function euRanking(euCompare, key, unit = "eur") {
  const spec = figure(key);
  const block = euCompare?.[key] ?? null;
  if (!spec || !block) return null;
  const pps = unit === "pps" && Boolean(block.values_pps);
  const values = (pps ? block.values_pps : block.values) ?? {};
  const flags = (pps ? block.status_pps : block.status) ?? {};
  const rows = rankDescending(values, spec.decimals).map(({ key: geo, value, rank }) => ({
    geo,
    value,
    rank,
    flag: flags[geo] ?? null,
  }));
  const bg = rows.find((r) => r.geo === "BG") ?? null;
  if (!bg) return null;
  const eu =
    !pps && Number.isFinite(block.eu)
      ? { geo: EU_AGGREGATE, value: block.eu, flag: block.eu_status ?? null }
      : null;
  const table = rankedWithAverages({ rows, eu });
  return {
    key,
    anchor: spec.anchor,
    decimals: spec.decimals,
    unit: pps ? "pps" : "eur",
    period: block.ref_period ?? null,
    frequency: block.frequency ?? null,
    dataset: block.dataset ?? null,
    sourceUrl: block.source_url ?? null,
    apiUrl: block.api_url ?? null,
    pageUrl: (TABLE_OPENS_ON.includes(key) && !pps && block.source_url) || (block.api_url ?? null),
    rows,
    of: rows.length,
    bg,
    bgIndex: rows.indexOf(bg),
    eu,
    ties: rows.filter((r) => r.rank === bg.rank && r !== bg).map((r) => r.geo),
    missing: [...(block.missing ?? [])],
    excused: Object.keys(block.not_applicable ?? {}).sort(),
    table: table.rows,
    scale: table.scale,
  };
}

/** A member's name, or the EU's, as the tables give it (`content.js#geo*`). */
export const euGeo = (code) =>
  code === EU_AGGREGATE ? COPY.geoEU : (COPY[`geo${code}`] ?? { bg: code, en: code });

/** Members named in a sentence, in the reader's alphabet: «А, Б и В». */
export function euNames(codes, lang) {
  const names = codes.map((c) => euGeo(c)[lang]).sort((a, b) => a.localeCompare(b, lang));
  return listed(names, lang);
}

/**
 * Bulgaria's place counted from the end it is nearer to.
 *
 * «27-мо място по най-високи цени» makes a reader turn the list over in their
 * head to learn that prices here are the lowest. Places are shared on equal
 * figures (`mirror.js#rankDescending`), so the place from the bottom is one
 * more than the members strictly below, and not `of` minus the place.
 *
 * @param {object|null} ranking  `euRanking`
 * @returns {{end: "high"|"low"|"middle", nth: number, ties: string[]}|null}
 */
export function euStanding(ranking) {
  if (!ranking) return null;
  const { bg, of, ties } = ranking;
  const fromTop = bg.rank;
  const fromBottom = of - bg.rank - ties.length + 1;
  if (fromTop === fromBottom) return { end: "middle", nth: fromTop, ties };
  return fromTop < fromBottom
    ? { end: "high", nth: fromTop, ties }
    : { end: "low", nth: fromBottom, ties };
}

// Thirteen each way is as far as a place in 27 gets from its nearer end.
const ORDINAL = {
  bg: [
    ...["втор", "трет", "четвърт", "пет", "шест", "седм", "осм", "девет", "десет"],
    ...["единайсет", "дванайсет", "тринайсет"],
  ],
  en: [
    ...["second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"],
    ...["eleventh", "twelfth", "thirteenth"],
  ],
};
const ENDING = { f: "ата", m: "ият", pl: "ите" };
/** «Най-ниските», then «вторите най-ниски»: the ordinal takes the article. */
const SUPERLATIVE = {
  high: { f: ["високата", "висока"], m: ["високият", "висок"], pl: ["високите", "високи"] },
  low: { f: ["ниската", "ниска"], m: ["ниският", "нисък"], pl: ["ниските", "ниски"] },
};

/**
 * That place as a person would say it: «Най-ниските цени в ЕС», «Втората
 * най-висока инфлация в ЕС, наравно с Литва».
 *
 * «В ЕС» only while all 27 have a figure; otherwise it says out of how many,
 * because the member with none could be the one below.
 *
 * @param {object|null} ranking  `euRanking`
 * @param {"bg"|"en"} lang
 */
export function euStandingText(ranking, lang) {
  const text = standing(ranking, lang);
  return text.charAt(0).toLocaleUpperCase(lang) + text.slice(1);
}

function standing(ranking, lang) {
  const at = euStanding(ranking);
  if (!at) return "";
  const { noun, form } = figure(ranking.key);
  if (at.end === "middle") {
    return t(COPY.euMiddle, lang, { noun: noun[lang], n: at.nth - 1 });
  }
  const ordinal = ORDINAL[lang][at.nth - 2];
  const [definite, plain] = SUPERLATIVE[at.end][form];
  const said =
    lang === "bg"
      ? `${at.nth === 1 ? `най-${definite}` : `${ordinal}${ENDING[form]} най-${plain}`} ${noun.bg}`
      : `the ${at.nth === 1 ? "" : `${ordinal}-`}${at.end}est ${noun.en}`;
  const scope = ranking.missing.length
    ? t(COPY.euAmongKnown, lang, { n: ranking.of })
    : ranking.excused.length
      ? t(COPY.euAmongPaid, lang, { n: ranking.of })
      : COPY.euAmongAll[lang];
  const level = !at.ties.length
    ? ""
    : at.ties.length > 3
      ? t(COPY.euLevelMany, lang, { n: at.ties.length })
      : t(COPY.euLevel, lang, { names: euNames(at.ties, lang) });
  return `${said} ${scope}${level}`;
}

/** What Bulgaria's figure over each ranking counts, by the unit it is shown in. */
const WHAT = Object.freeze({
  price_level: { eur: COPY.euWhatPriceLevel },
  net_earnings: { eur: COPY.euWhatNetEarnings },
  minimum_wage: { eur: COPY.euWhatMinimumWage, pps: COPY.euWhatMinimumPps },
  inflation: { eur: COPY.howWhatYear },
  unemployment: { eur: COPY.howKUnempShare },
  gdp_per_head: { eur: COPY.euWhatGdp },
});

/** The same where the page's words are a sentence, too long for a message. */
const SENT_WHAT = Object.freeze({
  minimum_wage: { pps: COPY.euSentMinimumPps },
  unemployment: { eur: COPY.euSentJobless },
});

/** Which of them are money that comes in, or prices that rise (`tokens.css#--tone`). */
const TONE = Object.freeze({ net_earnings: "pay", minimum_wage: "pay", inflation: "prices" });
export const euTone = (key) => TONE[key] ?? null;

/**
 * Bulgaria's figure over a ranking: the number, what it counts, the day or year
 * it is for, and the one line under it, which is what the bars cannot say. That
 * is the EU's figure, or what stops the number being taken for another. Prices
 * name the dearest country instead, every one level at the top, and none when
 * Bulgaria is one.
 *
 * @param {object} r  one of `europeView`'s rankings
 * @param {{from: string, wage: number}|null} newer  a minimum wage in force since
 * @param {boolean} drawn  whether the EU's figure is drawn beside it, as a bar
 */
export function euSaid(r, newer = null, drawn = false) {
  const show = (v, l) => (r.unit === "pps" ? euro(v, l) : euFigureText(r.key, v, l, r.unit));
  const line = (l) => {
    if (r.key === "gdp_per_head") return t(COPY.euToldGdp, l);
    if (r.key === "minimum_wage") {
      return newer && r.unit === "eur"
        ? t(COPY.euToldNewer, l, { d: dateLong(newer.from, l), v: moneyExact(newer.wage, l) })
        : "";
    }
    if (r.key === "price_level") {
      const top = r.bg.rank > 1 ? r.rows.filter((row) => row.rank === 1) : [];
      const name = euNames(
        top.map((row) => row.geo),
        l
      );
      return top.length
        ? t(COPY.euToldTop, l, { in: bgIn(name), name, v: show(top[0].value, l) })
        : "";
    }
    const eu = r.eu && !drawn ? t(COPY.euToldEu, l, { v: show(r.eu.value, l) }) : "";
    return r.key === "net_earnings" ? `${eu} ${t(COPY.euToldPay, l)}`.trim() : eu;
  };
  const told = both(line);
  const day = (l) => euPeriodText(r.period, l);
  return {
    value: both((l) => show(r.bg.value, l)),
    what: WHAT[r.key][r.unit],
    when: both((l) => (r.key === "minimum_wage" ? t(COPY.euAsOf, l, { d: day(l) }) : day(l))),
    told: told.bg ? told : null,
    of: euTone(r.key),
    show,
  };
}

/** A ranking's rows as `ranks` takes them, with Bulgaria's and the EU's named. */
export function euMembers({ rows, eu }) {
  const named = rows.map((r) => ({ name: euGeo(r.geo), value: r.value, geo: r.geo }));
  return {
    rows: named,
    own: named.find((r) => r.geo === "BG"),
    average: eu && { name: COPY.geoEU, value: eu.value },
  };
}

/**
 * Bulgaria's place on one of the six figures of `/evropa/`, in the words the
 * page has over that ranking and its own name, which the page has said once.
 *
 * @param {object} ranking  `view/europe.js#europeView`
 * @param {object|null} newer  the minimum wage in force, where it is a newer one
 */
export function euPlace(ranking, newer = null) {
  const said = euSaid(ranking, newer, true);
  return ranks({
    ...said,
    what: SENT_WHAT[ranking.key]?.[ranking.unit] ?? said.what,
    name: both((lang) => `${COPY.geoBG[lang]}: ${standing(ranking, lang)}`),
    over: ranking.eu ? COPY.euSentDraws : COPY.euSentDrawsNoEu,
    overLast: ranking.eu ? COPY.euSentDrawsLast : COPY.euSentDrawsLastNoEu,
    href: `/evropa/#${ranking.anchor}`,
    ...euMembers(ranking),
    from: { who: COPY.srcEurostat },
  });
}

/** The two figures `/evropa/` opens on, each out of the EU's hundred euro. */
export function euHundred({ prices, pay }) {
  if (!prices || !pay) return null;
  const of = (name, value, rest) => ({
    name,
    text: both((lang) => euro(value, lang)),
    width: (100 * value) / Math.max(100, prices.value, pay.value),
    ...rest,
  });
  const years = [...new Set([prices.period, pay.period])];
  return {
    form: "ranks",
    name: COPY.euSentHundred,
    value: both((lang) =>
      t(COPY.euSentPair, lang, { a: euro(prices.value, lang), b: euro(pay.value, lang) })
    ),
    what: COPY.euSentHundredWhat,
    when: both((lang) => years.map((year) => euPeriodText(year, lang)).join(", ")),
    href: "/evropa/",
    rows: [
      of(COPY.geoEU, 100, { average: true }),
      of(COPY.euSentPrices, prices.value, { own: true }),
      of(COPY.euSentPay, pay.value, { own: true }),
    ],
    ours: true,
    from: { who: COPY.srcEurostat },
  };
}

/**
 * How long an opening bar is drawn, in per cent of its rail: against the EU's
 * 100 € while Bulgaria is under them, and against the longest of `drawn` after,
 * or the bar runs off the page the year prices or pay here pass the average.
 */
export const euHundredWidth = (value, drawn) => (100 * value) / Math.max(100, ...drawn);

/**
 * The comparison's three shortcuts: the two members Bulgaria borders and the
 * largest one. The first is also the example it opens on, said to be one.
 */
export const EU_FIRST_ASKED = Object.freeze(["EL", "RO", "DE"]);

/** Every other member, in the reader's alphabet, for the comparison's menu. */
export function euOthers(euCompare, lang) {
  const codes = Object.keys(euCompare?.price_level?.values ?? {}).filter((c) => c !== "BG");
  return codes.sort((a, b) => euGeo(a)[lang].localeCompare(euGeo(b)[lang], lang));
}

/**
 * Bulgaria, one other member and the EU on each of the six, with how long a
 * bar each gets: a share of the longest of the three. Nothing is computed for
 * the reader to read: a member with no figure is a row with none.
 *
 * @param {object|null} euCompare
 * @param {string} other  a member's code
 */
export function euSideBySide(euCompare, other) {
  return EU_FIGURES.flatMap(({ key, anchor }) => {
    const r = euRanking(euCompare, key);
    if (!r) return [];
    const rows = [
      { geo: "BG", value: r.bg.value },
      { geo: other, value: r.rows.find((row) => row.geo === other)?.value ?? null },
      { geo: EU_AGGREGATE, value: r.eu?.value ?? null },
    ];
    const longest = Math.max(...rows.map((row) => row.value ?? 0));
    return [
      {
        key,
        anchor,
        period: r.period,
        excused: r.excused.includes(other),
        rows: rows.map((row) => ({
          ...row,
          bar: longest > 0 ? Math.max(0, (100 * (row.value ?? 0)) / longest) : 0,
        })),
      },
    ];
  });
}

/**
 * What the page opens on: prices and take-home pay as shares of the EU's,
 * each with its own period, and a tile per figure.
 *
 * **The pay share is ours**: Bulgaria's published net earnings over the EU's,
 * two cells of one cube at one period. The price level needs no arithmetic,
 * being an index on EU = 100. Each half keeps its own period, because the two
 * cubes are released on different calendars and a sentence quoting one year
 * for both would be quoting a year one of them is not for.
 *
 * @param {object|null} euCompare
 */
export function europeFirstScreen(euCompare) {
  const level = euCompare?.price_level;
  const pay = euCompare?.net_earnings;
  const prices = Number.isFinite(level?.values?.BG)
    ? { value: level.values.BG, period: level.ref_period, apiUrl: level.api_url ?? null }
    : null;
  const payShare =
    Number.isFinite(pay?.values?.BG) && pay?.eu > 0
      ? {
          value: (100 * pay.values.BG) / pay.eu,
          bg: pay.values.BG,
          eu: pay.eu,
          period: pay.ref_period,
          apiUrl: pay.api_url ?? null,
        }
      : null;
  const tiles = EU_FIGURES.map(({ key }) => euRanking(euCompare, key)).filter(Boolean);
  return {
    prices,
    pay: payShare,
    samePeriod: Boolean(prices && payShare && prices.period === payShare.period),
    tiles,
  };
}

/**
 * Bulgaria's minimum wage from a year Eurostat's half-year is still before:
 * the one `/how/` and `/salary/` print, and its first day.
 *
 * Eurostat read the wage on 1 January and 1 July and publish the reading weeks
 * later, so around every new year the ranking has the old one. In whole euro,
 * hence nothing under a euro is a difference. The day is the year's first,
 * whatever month the set itself is from: Кодекс на труда чл. 244 has the wage
 * set for the next year.
 *
 * @param {object|null} euCompare
 * @param {object|null} payroll  data.payroll (payroll.json), unmodified
 * @param {string} today  `view/freshness.js#sofiaDay`, "" at build
 * @returns {{wage: number, from: string}|null} null while the ranking has it
 */
export function minimumWageSince(euCompare, payroll, today) {
  const block = euCompare?.minimum_wage;
  const day = halfYearDay(block?.ref_period);
  const eurostat = block?.values?.BG;
  const shown = payrollShown(payroll, today);
  const wage = shown?.min_wage_gross_eur;
  const from = `${shown?.effective_year}-01-01`;
  if (!day || !Number.isFinite(eurostat) || !Number.isFinite(wage) || !(from > day)) return null;
  return Math.abs(wage - eurostat) < 1 ? null : { wage, from };
}

/**
 * Everything `/evropa/` draws, from the page's `loadAll()` result.
 *
 * `units` carries the minimum wage's switch, euro or purchasing power, which is
 * the one choice a reader makes on the page; every other ranking is in its
 * block's only unit.
 *
 * @param {Record<string, object|null>} data  `loadAll("europe")`
 * @param {Record<string, "eur"|"pps">} [units]
 * @param {string} [today]  `view/freshness.js#sofiaDay`, "" at build
 */
export function europeView(data, units = {}, today = "") {
  const euCompare = data.euCompare ?? null;
  return {
    first: europeFirstScreen(euCompare),
    rankings: Object.fromEntries(
      EU_FIGURES.map(({ key }) => [key, euRanking(euCompare, key, units[key])])
    ),
    minimumWage: minimumWageSince(euCompare, data.payroll ?? null, today),
    asOf: euCompare?.as_of ?? null,
  };
}
