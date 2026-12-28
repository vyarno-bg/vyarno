/**
 * The visit counter: the one piece of this site that runs on a server.
 *
 * Bundled to `dist/_worker.js` by `scripts/gen-worker.mjs` and run by the host
 * for `/api/posetiteli` alone, which `public/_routes.json` sees to: every page
 * and every figure is still a file, served whether or not this runs.
 *
 * ## How different people are told apart, and for how long
 *
 * SHA-256 over the day's random salt, the address the request came from and the
 * browser's own name for itself, cut to 40 bits. Neither the address nor the
 * browser is written anywhere. The salt and every hash made with it are deleted
 * by the first request after midnight in Sofia, and what is left is totals: so
 * the same person tomorrow is a new number, and two days' people can never be
 * added into a month's.
 *
 * ## Why the rows are shaped like this
 *
 * The free plan writes 100,000 rows a day and the counter has to end a day it
 * cannot finish by saying so. A row per person costs a second write to delete,
 * so the day's people sit in 256 rows of JSON instead: one row written per
 * opened page, 256 to forget the day. `CEILING` stops it short of the limit
 * while there is still a write left to mark the day incomplete.
 * `docs/visits.md` has the sums.
 */
import {
  API_PATH,
  ARRIVALS,
  COUNTED_PAGES,
  DAYS_SHOWN,
  INSIDE,
  dayFrom,
} from "../lib/visit-words.js";
import { sofiaDay } from "../lib/view/freshness.js";

const SITE_ORIGIN = "https://vyarno.bg";

/** Requests, or rows written if a request costs more than one, per UTC day. */
export const CEILING = 90_000;
/** One request in this many is written down, as this many. */
export const SAMPLE = 50;
/** How long today's running count is quoted before the rows are read again. */
export const RECOUNT_MS = 30 * 60_000;
/** The most opened pages one person adds to a day: a stuck tab is not a reader. */
export const PER_PERSON = 200;
/** Characters in a count. The two longest words and their keys are under half. */
export const LONGEST = 200;

const TABLES = [
  // The day being counted: its salt, and how it stood at `at`.
  `CREATE TABLE IF NOT EXISTS counting (day TEXT PRIMARY KEY, salt TEXT NOT NULL,
     short INTEGER NOT NULL, people INTEGER, opened INTEGER, at INTEGER) WITHOUT ROWID`,
  // Its people: {"h<hash>": [pages as bits, pages opened, arrival]}.
  `CREATE TABLE IF NOT EXISTS seen (day TEXT, part INTEGER, who TEXT NOT NULL,
     PRIMARY KEY (day, part)) WITHOUT ROWID`,
  // What stays of a day that is over.
  `CREATE TABLE IF NOT EXISTS closed (day TEXT PRIMARY KEY, people INTEGER NOT NULL,
     opened INTEGER NOT NULL, short INTEGER NOT NULL, pages TEXT NOT NULL,
     arrivals TEXT NOT NULL) WITHOUT ROWID`,
  // The host's limits run on UTC days, so this is not a Sofia day.
  `CREATE TABLE IF NOT EXISTS spent (utc TEXT PRIMARY KEY, n INTEGER NOT NULL) WITHOUT ROWID`,
];

const COUNT_ONE = `
  INSERT INTO seen (day, part, who)
  SELECT ?1, ?2, json_object(?3, json_array(?4, 1, ?5))
   WHERE EXISTS (SELECT 1 FROM counting WHERE day = ?1)
     AND NOT EXISTS (SELECT 1 FROM spent WHERE utc = ?6 AND n >= ${CEILING})
  ON CONFLICT (day, part) DO UPDATE SET who = json_set(who, '$.' || ?3, json_array(
    coalesce(json_extract(who, '$.' || ?3 || '[0]'), 0) | ?4,
    min(coalesce(json_extract(who, '$.' || ?3 || '[1]'), 0) + 1, ${PER_PERSON}),
    max(coalesce(json_extract(who, '$.' || ?3 || '[2]'), 0), ?5)))`;

/** A day's people by the pages they opened and how they came, never by hash. */
const TALLY = `
  SELECT json_extract(one.value, '$[0]') AS pages, json_extract(one.value, '$[2]') AS arrival,
         count(*) AS people, sum(json_extract(one.value, '$[1]')) AS opened
    FROM seen, json_each(seen.who) AS one WHERE day = ?1 GROUP BY 1, 2`;

/**
 * A crawler that runs scripts, by the name it gives. «Cubot» is a make of
 * phone.
 */
const CRAWLER =
  /(?<!cu)bot\b|crawl|spider|slurp|headless|lighthouse|ptst|googleother|google-inspection|facebookexternalhit/i;

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  // `_headers` reaches files and not this, so what it says of them is said here.
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};
const reply = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: HEADERS });

const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

/**
 * The network a request came from. An IPv6 household is given a /64 and its
 * phones change the other half daily, so that half is dropped.
 *
 * @param {string} ip
 */
export function network(ip) {
  if (!ip.includes(":")) return ip;
  const [front, back] = ip.split("::").map((half) => (half ? half.split(":") : []));
  const zeros = back ? Array(Math.max(0, 8 - front.length - back.length)).fill("0") : [];
  return [...front, ...zeros, ...(back ?? [])]
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16))
    .join(":");
}

/** Which row a person is in and their key in it. */
async function personOf(salt, request) {
  const who = [
    salt,
    network(request.headers.get("CF-Connecting-IP") ?? ""),
    request.headers.get("User-Agent"),
  ];
  const hash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(who.join("\n")))
  );
  return { part: hash[0], key: `h${hex(hash.slice(1, 5))}` };
}

/** Whether a count was sent by a page of the live site, in something with a name. */
function fromOurPage(headers) {
  // Safari before 16.4 sends no Sec-Fetch-Site, so its absence is not a refusal.
  const site = headers.get("Sec-Fetch-Site") ?? "same-origin";
  return (
    headers.get("Origin") === SITE_ORIGIN &&
    site === "same-origin" &&
    Boolean(headers.get("User-Agent"))
  );
}

/** The two words a count carries, as numbers, or null if either is not a word. */
async function wordsOf(request) {
  // Refused by the length it declares, before any of it is read into memory.
  if (Number(request.headers.get("Content-Length")) > LONGEST) return null;
  let said;
  try {
    const text = await request.text();
    if (text.length > LONGEST) return null;
    said = JSON.parse(text);
  } catch {
    return null;
  }
  const page = COUNTED_PAGES.findIndex(({ id }) => id === said?.page);
  const arrival = ARRIVALS.indexOf(said?.from) + 1;
  if (page < 0 || (arrival === 0 && said?.from !== INSIDE)) return null;
  // Arrivals are 1 and up and `inside` is 0, so `max` keeps the arrival when a
  // person goes on to open a second page from the first.
  return { bit: 2 ** page, arrival };
}

/** A finished day's totals off its rows. */
export function totalsOf(tally) {
  const pages = {};
  const arrivals = {};
  let people = 0;
  let opened = 0;
  for (const row of tally) {
    people += row.people;
    opened += row.opened;
    // A day whose every page was opened from inside the site came from somewhere
    // the counter did not see, which is what «direct» says.
    const from = ARRIVALS[row.arrival - 1] ?? "direct";
    arrivals[from] = (arrivals[from] ?? 0) + row.people;
    COUNTED_PAGES.forEach(({ id }, i) => {
      if (row.pages & (2 ** i)) pages[id] = (pages[id] ?? 0) + row.people;
    });
  }
  return { people, opened, pages, arrivals };
}

/** Write a finished day's totals down and forget who was in it, or neither. */
async function closeDay(db, { day, short }) {
  const { results } = await db.prepare(TALLY).bind(day).all();
  const { people, opened, pages, arrivals } = totalsOf(results);
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO closed (day, people, opened, short, pages, arrivals)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
      )
      .bind(day, people, opened, short, JSON.stringify(pages), JSON.stringify(arrivals)),
    db.prepare("DELETE FROM seen WHERE day <= ?1").bind(day),
    db.prepare("DELETE FROM counting WHERE day = ?1").bind(day),
  ]);
}

/**
 * The day being counted: its salt and the day before it. Closes any older one.
 *
 * A day is complete only if the one before it was counted too. Otherwise the
 * counter was started or came back somewhere inside it, at an hour nobody knows.
 */
async function startDay(db, day) {
  const { results } = await db.prepare("SELECT day, salt, short FROM counting").all();
  for (const past of results.filter((row) => row.day < day)) await closeDay(db, past);
  const last = await db
    .prepare("SELECT day, people, short FROM closed WHERE day = ?1")
    .bind(dayFrom(day, -1))
    .first();
  await db
    .prepare("INSERT OR IGNORE INTO counting (day, salt, short) VALUES (?1, ?2, ?3)")
    .bind(day, hex(crypto.getRandomValues(new Uint8Array(32))), last ? 0 : 1)
    .run();
  // Read back, because two requests can both be the first after midnight.
  const { salt } = await db.prepare("SELECT salt FROM counting WHERE day = ?1").bind(day).first();
  return { day, salt, last: last && { ...last, short: Boolean(last.short) } };
}

/** The day this copy of the counter has open, so a count costs one query. */
let open = null;
/** The day a write was refused in, until the database can be told. */
let missed = "";

async function dayOpen(db, day) {
  if (open?.day === day) return open;
  try {
    open = await startDay(db, day);
  } catch (error) {
    if (!/no such table/.test(String(error))) throw error;
    await db.batch(TABLES.map((sql) => db.prepare(sql)));
    open = await startDay(db, day);
  }
  return open;
}

/** Mark a day as not wholly counted, whether or not it is over. */
const markShort = (db, day) =>
  db.batch(
    ["counting", "closed"].map((table) =>
      db.prepare(`UPDATE ${table} SET short = 1 WHERE day = ?1 AND short = 0`).bind(day)
    )
  );

/** Add what a request cost to the UTC day's running estimate. */
async function spend(db, now, rows, random) {
  if (random() * SAMPLE >= 1) return;
  await db
    .prepare(
      "INSERT INTO spent (utc, n) VALUES (?1, ?2) ON CONFLICT (utc) DO UPDATE SET n = n + ?2"
    )
    .bind(new Date(now).toISOString().slice(0, 10), SAMPLE * Math.max(1, rows))
    .run();
}

async function count(db, request, { bit, arrival }, now, random) {
  const { day, salt, last } = await dayOpen(db, sofiaDay(now));
  const { part, key } = await personOf(salt, request);
  const utc = new Date(now).toISOString().slice(0, 10);
  const { meta } = await db.prepare(COUNT_ONE).bind(day, part, key, bit, arrival, utc).run();
  if (!meta.changes) await markShort(db, day);
  if (missed) await markShort(db, missed);
  missed = "";
  await spend(db, now, meta.rows_written ?? 1, random);
  return { counting: true, last };
}

/** Each word's people out of 100 people a day, over the days given. */
export function per100(days, field) {
  const all = days.reduce((sum, day) => sum + day.people, 0);
  const sums = {};
  for (const day of days) {
    for (const [word, people] of Object.entries(JSON.parse(day[field]))) {
      sums[word] = (sums[word] ?? 0) + people;
    }
  }
  return Object.fromEntries(
    Object.entries(sums).map(([word, people]) => [word, Math.round((1000 * people) / all) / 10])
  );
}

/** Everything `/posetiteli/` prints. */
async function numbers(db, now) {
  const { day } = await dayOpen(db, sofiaDay(now));
  let today = await db
    .prepare("SELECT day, people, opened, at, short FROM counting WHERE day = ?1")
    .bind(day)
    .first();
  if (today.at === null || now - today.at >= RECOUNT_MS) {
    const { people, opened } = totalsOf((await db.prepare(TALLY).bind(day).all()).results);
    today = { ...today, people, opened, at: now };
    await db
      .prepare("UPDATE counting SET people = ?2, opened = ?3, at = ?4 WHERE day = ?1")
      .bind(day, people, opened, now)
      .run();
  }
  const { results: closed } = await db
    .prepare("SELECT * FROM closed WHERE day >= ?1 ORDER BY day")
    .bind(dayFrom(day, -DAYS_SHOWN))
    .all();
  const first = await db.prepare("SELECT min(day) AS day FROM closed").first();
  return {
    counting: true,
    since: first?.day ?? day,
    today: { ...today, short: Boolean(today.short) },
    days: closed.map(({ day, people, opened, short }) => ({
      day,
      people,
      opened,
      short: Boolean(short),
    })),
    pages: per100(closed, "pages"),
    arrivals: per100(closed, "arrivals"),
  };
}

/**
 * One request to the counter's address.
 *
 * @param {Request} request
 * @param {{VISITS?: object}} env  `VISITS` is the D1 database, bound by the owner
 * @param {{now?: number, random?: () => number}} [clock]
 * @returns {Promise<Response>}
 */
export async function answer(request, env, { now = Date.now(), random = Math.random } = {}) {
  const counts = request.method === "POST";
  if (!counts && request.method !== "GET") return reply({ error: "method" }, 405);
  if (counts && !fromOurPage(request.headers)) return reply({ error: "not counted" }, 403);
  // A crawler that runs our page sends the count the page told it to. It is not
  // a person, and an error would stand as a broken request in its report on us.
  if (counts && CRAWLER.test(request.headers.get("User-Agent"))) {
    return new Response(null, { status: 204, headers: HEADERS });
  }
  const words = counts ? await wordsOf(request) : null;
  if (counts && !words) return reply({ error: "not a page of this site" }, 400);
  if (!env.VISITS) return reply({ counting: false });
  try {
    if (counts) return reply(await count(env.VISITS, request, words, now, random));
    const all = await numbers(env.VISITS, now);
    await spend(env.VISITS, now, 1, random);
    return reply(all);
  } catch {
    if (counts) missed = sofiaDay(now);
    return reply({ error: "the database did not answer" }, 503);
  }
}

export default {
  /** The page files answer everything else, should a route rule ever widen. */
  fetch: (request, env) =>
    new URL(request.url).pathname === API_PATH ? answer(request, env) : env.ASSETS.fetch(request),
};
