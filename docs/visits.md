# The visit counter

How many people opened the site, which pages, and roughly from where. The
reader and the owner see the same numbers, on `/posetiteli/`. It is the only
part of the site that runs on a server, and it holds nothing a reader typed.

What it promises a reader is in the privacy notice (`site/src/lib/legal.js`);
`verify_visits.mjs` and `verify_analytics.mjs` hold the code to it.

## The pieces

| File | What it does |
|---|---|
| `site/src/lib/visit-words.js` | The two word lists a visit is told in: which page, and where from |
| `site/src/lib/analytics.js` | Sends the two words after the page has loaded, or decides not to |
| `site/src/worker/visits.js` | Counts, and answers with the totals |
| `site/scripts/gen-worker.mjs` | Bundles that into `dist/_worker.js` at build |
| `site/public/_routes.json` | Runs it for `/api/posetiteli` and for no other address |

**It is a `_worker.js` in the build's output, not a `functions/` directory.**
Cloudflare Pages looks for `functions/` at the project's root, which is a field
in its dashboard that nothing here can read. `_worker.js` is read from the
output directory, where the live site already proves `_headers` is found.

## Switching it on

Until this is done the counter answers `{"counting": false}`, the page says
counting has not started, and no other page changes. It takes no key and no
secret: the counter makes its own tables and its own salt.

1. Open <https://dash.cloudflare.com/?to=/:account/workers/d1> and press
   **Create Database**. Name: `vyarno-visits`. Under **Data location** pick
   **Specify jurisdiction**, then **European Union**. Press **Create**. The
   jurisdiction cannot be added later.
2. Open <https://dash.cloudflare.com/?to=/:account/workers-and-pages>, pick the
   site's project, then **Settings** > **Bindings** > **Add** >
   **D1 database bindings**. Variable name: `VISITS`. D1 database:
   `vyarno-visits`. Save.
3. In the same project open **Deployments**, and on the newest production
   deployment choose **Retry deployment**. The next push to `main` does the
   same, so with the first two steps done before a merge this one is not needed.

Then <https://vyarno.bg/api/posetiteli> answers `"counting": true`. The first
day is marked as not counted from its start.

## What the number means

A person is one browser on one network on one day. A phone and a laptop are two;
two people behind one mobile operator's shared address with the same model of
browser are one. Nothing better is available without writing to the reader's
device, and the page says this in one line.

**Two days are never added.** The salt is thrown away with the day, so nothing
can tell whether Tuesday's reader is Monday's. A month's «people» would count a
daily reader thirty times. What may be printed over a month is an average day,
the best day and the opened pages, which do add.

**A day is complete or it says it is not.** `short` is set on the first day, on
a day that follows one with no counts at all, on a day the database refused a
write in, and on a day the counter stopped at its own ceiling. The page draws a
day with no row as a gap, never as a zero.

## What it costs

The free plan's limits, each per UTC day: 100,000 requests to a function,
100,000 rows written, 5 million rows read; and 500 MB stored
([Workers](https://developers.cloudflare.com/workers/platform/limits/),
[D1](https://developers.cloudflare.com/d1/platform/pricing/)). Files served
without the counter are not counted against any of them.

| | One opened page | 30,000 people, two pages each | At the ceiling |
|---|---|---|---|
| Requests | 1 | 60,000 | 90,000 |
| Rows written | 1 | 60,000 + 1,200 sampled + 260 to close the day | 90,000 + 1,800 + 260 |
| Rows read | about 4 | under 2 million, with the page open all day | under 5 million |

One written row a page is what the shape of the rows buys: a day's people are in
256 rows of JSON, so forgetting them is 256 deletes and not one each. The
counter keeps a sampled estimate of its own requests (one in 50, written as 50)
and stops at 90,000, while it can still write down that the day is incomplete.
Past Cloudflare's own limit its address answers an error, the browser ignores
it, and every page is served as before.

A closed day is one row of about 300 bytes and is kept.

**What it cannot stop**: somebody posting counts from a script with a browser's
name and the site's `Origin`. They can inflate a day or use up its requests.
They cannot reach a page, a figure or anything about a reader.

## The yesterday that outlives the day

D1 keeps restore points for the last 7 days on the free plan, and they cannot be
switched off. So a deleted salt is out of the database at once and out of
Cloudflare's restore copies a week later. Only somebody signed in to the
project's account can restore one. The privacy notice says so.

## When its check goes red

The `visits` job of `freshness-check.yml` asks the live address once a day
(`npm run check:visits` in `site/`), which is also what closes a day nobody
visits after. Until 5 January 2027 a missing database is printed and not red,
which is the time to do the steps above in; from that day it is red, because a
database never bound and one that was unbound answer alike. Its message says
which of three things happened:

- **no database**: repeat steps 2 and 3;
- **no answer**: Cloudflare's status page, then the database's own page in the
  dashboard;
- **nobody was counted yesterday**: open a page of the site, then
  `/api/posetiteli` half an hour later, which is how often today's number is
  read again. If `today` has nobody in it, the browser is not sending.
