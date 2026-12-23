# Findability — how the site is read by a crawler

Вярно is a Bulgarian-language public good, and a person looking for «лична
инфлация» or «колко години заплата за жилище» finds it through a search engine
or not at all. This file holds what that costs the code, and what is
deliberately not done about it.

The crawler policy argues its own case inside `site/public/robots.txt`, at the
point somebody would edit it. Everything else is here.

## What is in place

| Thing                                | Where                                                                                             | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `robots.txt`                         | `site/public/robots.txt`                                                                          | one group and nothing named: pages allowed to every crawler, `/data/published/` disallowed, the sitemap named, and each of those decisions argued inline                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `llms.txt`                           | `site/public/llms.txt`                                                                            | the site in one file for a consumer that reads rather than crawls: the latest figures, every page the sitemap lists, what each published payload carries, and the repository as the route to the figures — `robots.txt` disallows `/data/published/` to every group, so a map sending an agent there would contradict it. **The template types no figure**: `scripts/gen-llms.mjs` fills its slot at build from the payloads the pages were rendered from, each figure with its period, its publisher's link, the day it was fetched and the anchor that shows it. `verify_static_assets.mjs` asserts the page list against `gen-sitemap.mjs`, refuses a typed `%` or `€`, and holds the attribution line and the code/figures split, which no `src/` scanner can see in `public/` |
| `feed.xml`, `en/feed.xml`            | `site/scripts/gen-feed.mjs` → `src/lib/view/feed.js`                                              | `/kalendar/`'s «Последно обновени» as Atom, one entry per payload's latest release, named by a `<link rel="alternate">` in every entry's head in that entry's language. Every date in it is a payload's `as_of`, so a rebuild over unchanged data writes the same bytes and a feed client is shown news only when a figure moved; an entry's id is the payload and its period, so a refetch of the same month updates the entry rather than adding one                                                                                                                                                                                                                                                                                                                             |
| `sitemap.xml`                        | `site/scripts/gen-sitemap.mjs`                                                                    | generated at build time so each page's `lastmod` is the newest `as_of` among the payloads that page fetches, rather than the day somebody typed it, and for `/sdelka/` and `/naem-ili-pokupka/` the later of that and the day the acts were read (`DEAL_LAW_READ`); the JSON-LD `dateModified` is the same value (`gen-jsonld.mjs`)                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| IndexNow                             | `site/scripts/indexnow.mjs`, `.github/workflows/indexnow.yml`                                     | the pages whose words changed, sent to Bing and Yandex once a deploy is live (§"Telling the search engines")                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Canonical, OG, Twitter card, JSON-LD | each `.html` entry                                                                                | one canonical URL per entry, a static 1200×630 preview carrying no figure — one per content route per language, so `/market/` unfurls as itself and an English title never sits over Cyrillic artwork (`site.md` §"Share previews") — and a `WebApplication` / `WebPage` node that describes the code rather than the data — **`license` sits on the `WebApplication` and nowhere else**, because on a `WebPage` full of Eurostat's, БНБ's and НСИ's figures it states that those are Apache-2.0 (`verify_legal.mjs`, `docs/legal.md`). `/` alone adds a `WebSite` node with the name and the address, because that is where Google reads the site name it prints above a result                                                                                                   |
| `noindex` on the error page          | `site/404.html`                                                                                   | an indexed 404 is a search result that wastes a reader's click                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `X-Robots-Tag` on the payloads       | `site/public/_headers`                                                                            | the `robots.txt` rule again, in a header, for anything that reaches a JSON directly                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| The prerendered pages                | `site/scripts/prerender.mjs`                                                                      | every indexable entry in the served HTML — the prose on all of them, the published figures on every one that draws one before a reader types, in the one language the entry declares — below; the city pages are written by the same step                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| A second content page                | `site/how/index.html` → `src/How.svelte`                                                          | the informational queries the calculator cannot rank for — below                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| A third content page                 | `site/market/index.html` → `src/Market.svelte`                                                    | the property-market queries, which are asked far more often than the calculator's own and which almost nothing answers with a source attached. §`#m2` is «цена на квадратен метър» for every city имот.bg publish, as a captioned `<table>` whose rows each link the city's own page. The map over it is an inline SVG of the same links, each named by its city and its price                                                                                                                                                                                                                                                                                                                                                                                                     |
| A page per city                      | `site/market/_city/index.html` → `src/City.svelte`, one copy per city by `scripts/city-pages.mjs` | «цени на имоти Варна», «цена на кв. м Бургас»: the one-city query, answered at `/market/<code>/` and `/en/market/<code>/` — below                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| A fourth content page                | `site/credit/index.html` → `src/Credit.svelte`                                                    | the borrowing cluster, «кредитен калкулатор» and «ипотечен калкулатор» as much as «лихви по жилищни кредити». `/how/` §`#loan` was where it lived, and one page ranks for one cluster — see below. The calculator is the first screen and is the reader's own arithmetic, so the build holds its place and serves the rates under it: §`#glance` has every rate on the page in one captioned `<table>`, the caption carrying the day it was fetched                                                                                                                                                                                                                                                                                                                                |
| A fifth content page                 | `site/salary/index.html` → `src/Salary.svelte`                                                    | the payroll cluster, «калкулатор за заплата», «от бруто към нето» and «минимална работна заплата», with the year in the title read off the payload — below                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| The benefits page                    | `site/obezshteteniya/index.html` → `src/Benefits.svelte`                                          | «болничен калкулатор», «обезщетение за безработица», «майчинство колко пари»: the sum needs a pay typed, so what is served is one worked on a labelled example, and the rates, limits and periods of all three benefits with their articles                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| The child relief page                | `site/za-decata/index.html` → `src/Taxback.svelte`                                                | «данъчно облекчение за деца», «колко пари връщат за дете»: nothing has to be typed for the sums, so the table, the days and the acts are all in the served page                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| The contracts page                   | `site/honorar/index.html` → `src/Contracts.svelte`                                                | «граждански договор калкулатор», «заплата или хонорар»: served on a labelled example, with what each contract insures                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| A sixth content page                 | `site/sdelka/index.html` → `src/Deal.svelte`                                                      | the deal-cost cluster: «нотариални такси», «данък при покупка на имот», «данък при продажба на имот». The answer is the reader's, so what is served is a sentence with the costs at €150 000 and the working: each rule with its article, the notary tariff converted to euro row by row, and what the page does not price                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| What a sum buys                      | `site/kvadrati/index.html` → `src/Squares.svelte`                                                 | «колко квадрата мога да купя», «жилище за 100 000 евро»: every city with the square metres an example of 100 000 € buys, served whole as a list of links to each city's page and as the same links on an inline SVG map. The sum a reader types is the bundle's                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| A seventh content page               | `site/ceni/index.html` → `src/Prices.svelte`                                                      | the price-of-one-thing cluster: «колко е поскъпнал хлябът», «цена на тока». Every item Eurostat weights for Bulgaria is a row of one captioned `<table>` in the served HTML, at its own anchor (`#cp01113`) and linking its own Eurostat series; the search and the other orders are the bundle's                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| An eighth content page               | `site/evropa/index.html` → `src/Europe.svelte`                                                    | the comparison cluster, «България в ЕС», «минимална заплата в ЕС», «цени в ЕС»: six of Eurostat's measures, pay first, with every member ranked in the served HTML, each ranking an `<svg role="img">` named with its top, its bottom and Bulgaria's place, and a table at its own anchor (`#prices`, `#min-wage`). `/how/` keeps Bulgaria's own figures and links on to the place each earns                                                                                                                                                                                                                                                                                                                                                                                      |
| The rent-or-buy page                 | `site/naem-ili-pokupka/index.html` → `src/RentOrBuy.svelte`                                       | the choice itself, «наем или покупка», «да купя ли жилище или да плащам наем». Both sums are the reader's own, so what is served is what prices and rents did over the last 5, 10 and 15 years, what is counted and what is not                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| The old-money page                   | `site/inflacia/index.html` → `src/OldMoney.svelte`                                                | «калкулатор за инфлация», «колко струват днес 100 лева от 2005»: what a sum from an earlier year is worth. The answer for a round 100 €, both ways, and a captioned table of every year since 2000 are in the served HTML; the reader's own sum is the bundle's                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| The directory                        | `site/vsichko/index.html` → `src/Directory.svelte`                                                | every answer in one served list, each city's page included with its price, one tap from every page on a phone. A crawler following links from `/` reaches each city in two hops rather than through the hub's table, and `verify_render_prerender.mjs` fails a built page that neither this list nor `nav.js` reaches                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| The release calendar                 | `site/kalendar/index.html` → `src/Calendar.svelte`                                                | «кога излиза инфлацията»: when each figure was last read, its value and the days of a named month the next one usually comes out on, every date the payload's own or a window read off past releases. Served whole, so a crawler gets both lists; whether an entry is late is the one thing left to the reader's clock, and the build never writes it                                                                                                                                                                                                                                                                                                                                                                                                                              |
| The visitors page                    | `site/posetiteli/index.html` → `src/Visits.svelte`                                                | how many people use the site, from the counter when the page opens, so a crawler gets the heading and how it counts and no number. Listed for a reader looking for who is behind the site and whether anyone uses it, and for no query of ours                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| The English tree                     | `site/en/*/index.html`                                                                            | each route at a second address, declaring `en`, so a document exists for an English query to rank — below                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `hreflang`, reciprocal               | each `.html` entry and each city page                                                             | `bg`, `en` and `x-default` on every one of them and on every city page, each set naming itself; `x-default` is the Bulgarian page. `verify_static_assets.mjs` checks the whole collection, because a one-sided set is discarded silently                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

Core Web Vitals need nothing: a static bundle, no third-party request (the CSP
in `_headers` is what keeps it so), a visit counted only once the page has
loaded, and self-hosted subsetted fonts.

Measurement is Search Console, Bing Webmaster Tools and our own visit counter
([`visits.md`](./visits.md)). **Verification by DNS TXT or a `<meta>` tag only.**
A verification `<script>` is a third-party script, which the CSP blocks and
which `principles.md` §"What is closed" refuses as a class.

## One cluster, one page — and what `/how/#loan` cost

`/credit/` exists because the borrowing queries were being answered from a
section of a tour. `/how/` is «the country's figures with nobody in them» and its
sections are stops on one; §`#loan` had grown into 227 words on three rates plus
the four БНБ limits, which is a page's worth of one subject sitting inside a page
about seven of them. Held there it competed with nothing — and it would have
competed with `/credit/`, which is the actual cost: two pages of ours ranking for
«лихва жилищен кредит» split the signal between them and neither wins.

**What stayed behind is a stop, not a stub.** §`#loan` keeps its heading, its
`id` and the one rate a tour needs — the new-business AAR — and links on. The
anchor is deep-linkable and has inbound links; they keep landing on a section
about loans, which is the obligation. What they stop landing on is eight hundred
words of it. §`#home` is the same stop for the price of a home: Sofia's €/m²
median with its asking-price caveat, and the link on to `/market/#m2`, which is
the cross-city table and ranks for it.

**`/` and `/inflacia/` are split the same way.** «Лична инфлация» is the home
page's, one household's basket against the official figure, and it stays in that
title. «Калкулатор за инфлация» asks for one sum moved from one year to
another, which is `/inflacia/` and nothing else, so the phrase stands in that
page's title and heading alone. It links to `/` for the reader whose question
was their own basket. «Нетна заплата» is `/salary/`'s, so the home page computes
one and does not name it in its title or description.

**The heading carries the words the title does.** «Колко струва сделката с имот»
is how a person asks, and «нотариални такси» is what they type: the `<h1>` says
the second and the lede under it the first.

**A description says that prices changed and never which way.** It is typed once
and read for years, while the figures under it move both ways. A title may ask
what people type, «с колко ти поскъпна животът», because it is a question.
`verify_static_assets.mjs` holds every description to it.

## A page per city

**One page per city, at `/market/<code>/` and its `/en/` twin, where the code is
the slug `city_price.json` carries.** The query is «цени на имоти Варна», which
`/market/` cannot rank for because it is about every city at once. The two do not
compete: `/market/` §`#m2` is the cross-city table and the index of the city
pages, each row linking its city, and each city page links back to it. A
separate `/imoti/` index was rejected because it would be a second page for the
cross-city query, which is the split §"One cluster, one page" warns against.

**A city added to the payload gets its page with no edit.** There is one
template per language (`site/market/_city/index.html` and the `en` twin), built
by Vite like any entry. `prerender.mjs#writeCityPages` renders `City.svelte` once
per city and language, fills the head's `__CITY_*__` slots from
`view/city.js#cityHead`, writes `dist/market/<code>/index.html`, and deletes the
template, so `_city` is never served. A slot the template lost, or one left
unfilled, fails the build rather than shipping a page titled with a token
(`verify_static_assets.mjs`). A city that leaves the payload loses its page on
the next build and its address answers 404, which is true rather than stale.

**The title leads with the subject and the city, then the year, then the
brand**: «Цени на имоти във Варна 2026: цена на кв. м | Вярно». The preposition
is `format.js#bgIn`'s rule rather than a table, so a new city declines without
an edit. **The meta description carries the dated figure and og:description
carries none**: a search snippet is read the day it is crawled and states the
snapshot date beside the price, while an unfurl is a card that outlives any
refresh (P4). A second JSON-LD node is the path a result shows in place of the
address, «Имоти › Варна». The sitemap lists every city page in both trees, with
`lastmod` and the JSON-LD `dateModified` both set to the newest `as_of` among
the payloads the page reads (`payloadsFor("city")`).

## The prerendered pages

An entry's `<body>` is `<div id="app"></div>` and a `<noscript>`. Every word the
page says is inside the JavaScript bundle, so a crawler that does not execute
scripts sees a page with no subject. Googlebot renders JavaScript on a second
pass and gets there; Bingbot's second pass is slower and much less reliable, and
an agent that cites its source generally executes nothing at all.

**Every indexable entry is prerendered, whatever its prose is assembled from.**
A page built out of in-repo constants rather than out of a payload has nothing
to go stale and nothing a build could get wrong — and that is an argument about
freshness, not about findability. What decides the second question is what the
crawler is SERVED, and an entry left out of the list is served a mount point:
its `<h1>` is a heading Bing reports as missing, and its subject is one no
search engine has. `/legal/` is the page ЗЕТ чл. 4 wants findable, so the cost
of leaving it out is the obligation the page exists to discharge; `/support/`
exists so the funding answer has an address a person can be given, which it is
not if the address serves an empty div. The one entry that stays out is the 404,
on its own grounds — it is `noindex`, so there is no crawler to serve.

`scripts/prerender.mjs` runs after `vite build`, compiles each page's component
for the server, renders it once per language, and writes each result into the
mount point of the entry that declares that language. It
adds no dependency: Svelte 5 ships `svelte/server`, and the SSR compile reuses
`vite.config.js` so the `$lib` alias, the plugin and the `__BUILD_ID__` define
cannot drift from the client build's.

Prerendering a page is half of a pair. `mount()` appends, so the page's
bootstrap has to empty `#app` before it mounts or the reader gets the whole page
twice — the frozen build-time copy above the live one, which passes every
assertion written as "there is at least one of these".
`verify_static_assets.mjs` reads `PRERENDERED` against the bootstraps for that
reason, and the browser suites count the header, the footer and the heading
exactly rather than merely finding them.

It reads the seventeen published payloads off disk — `PAYLOADS` from
`src/lib/payloads.js`, never a directory listing — and hands them to the
component as a prop. `data.js` is not imported and must not be: that layer is
`fetch`, and there is no fetch in a Node build step. A payload that will not
parse fails the build rather than being rendered around.

### One address per route per language

**Every route is served at two addresses: `/how/` and `/en/how/`, and so on for
each of them.** Every Bulgarian entry in `site/` has its English counterpart
under `site/en/`, the 404 stands alone, and each hardcodes the language it
declares in `<html data-lang>`. `vite.config.js#rollupOptions.input` is the
list, and `site.md` §"Layout" says what each route is for; `verify_docs_map.mjs`
holds that table to the list, which is why neither is counted here.

The reason is the section below taken to its conclusion. `prerender.mjs` writes
the language its entry declares and drops the other, and every entry declared
`bg`, so the English half of every string was stripped out of every
served document. It was not weakly indexed; it was not served at all, at any
URL. There was no page an English query could rank for, and no second address
for an `hreflang` alternate to point at — which is why the pairing could only be
stated to an unfurler, in Open Graph, and never to a search engine.

**Who this reaches.** Expatriates living in Bulgaria, foreign correspondents,
EU-policy readers: people for whom Bulgarian payroll law, Sofia rents and the
national inflation basket are the subject rather than a curiosity. That is a
real readership for a site whose whole subject is Bulgaria's official
statistics, and it had no document to find.

Two decisions hold the tree up, and neither is a preference.

**The URL decides the language; the saved preference decides only the root.**
A reader who reaches `/en/legal/` from a search result was served an English
document — its `lang`, its canonical and its `hreflang` set all say so — and
rendering it in Bulgarian because this device once stored `bg` makes the page
contradict the document it arrived as. So `stores.js#initialLang` reads
`<html data-lang>` and the stored preference answers at `/` alone: the site root
is the one address that names no language, being what a person types and what a
bookmark holds. `verify_stores.mjs` holds both halves.

**The language control is a link, not a switch.** Each header renders one
anchor per language — the Bulgarian reader's points at the English tree and the
English reader's points back — so the pair is stripped by the same rule as every
other pair and the one a reader sees goes to the counterpart of the page they
are on, path and all. It has to be a link rather than a handler: with JavaScript
off, every entry hardcodes its `data-lang` and nothing on the served page can
change it, so a scripted toggle would leave that reader on one language with no
way out. Pressing it writes the preference, and being served a document does
not — navigating is the «изрично поискана» act ЗЕТ чл. 4а's exemption turns on
(`stores.js` header), and arriving from a search result is not.

**Every link inside the site stays in the reader's tree.** A route is written
once, as its Bulgarian path, and reaches the page through `stores.js#langHref`:
with the language of its half where the link is one of a pair, with the page's
own language where one anchor holds both labels. The second kind is read off
the `lang` store, so every page takes the build's `servedLang`, `/legal/` and
`/support/` included. The language control is the one link that crosses, and
its `hreflang` attribute is how the two rules tell it apart:
`verify_render_prerender.mjs` over every served file, `verify_render_shell.mjs`
over what the bundle mounts.

### The bilingual DOM, and the copy a crawler gets

**The live DOM carries both languages. The prerendered copy carries one.**

Every string is authored as a pair, `<span class="l-bg">` beside
`<span class="l-en">`, and the rule at the foot of `tokens.css` hides whichever
one `html[data-lang]` does not name. A stylesheet is what a browser applies and
what Googlebot applies. It is not what an agent applies: one that
quotes a page fetches the HTML and strips the tags, so the `<h1>` of `/` reaches
it as «С колко ти поскъпна животът? How much more is life costing you?», and every
heading and sentence under it doubles the same way. That is the worst input for exactly the
consumer note 3 of `robots.txt` asks to quote a period, and on `/legal/` — the
page a citing agent has most reason to parse — 37% of the served bytes are the
half it cannot use.

So `prerender.mjs` writes the language its entry declares and drops the other,
reading `data-lang` off `<html>` rather than assuming `bg`, because that
attribute is what `tokens.css` hides by and the two have to agree.
`verify_render_prerender.mjs` §"the served pages carry one language, not two"
counts the class over the raw file for every prerendered entry — the list is
derived from `PRERENDERED`, so a new route is covered by the commit that starts
serving it — in both directions:
the Bulgarian pages must carry no `.l-en` and the English ones no `.l-bg`, and
each must still carry its own. It holds however a future pair is written: one of
them is an `<a class="how-more l-en">` rather than a span today.

**A word is a pair and a number is not**, which is why the step renders each
component once per language rather than once. `format.js` writes «22,323%» for a
Bulgarian reader and "22.323%" for an English one off the `lang` store, and that
store has no document to read in a Node build — so a single render put Bulgarian
decimals into the English entry, a comma an English reader takes for a thousands
separator, in the copy served to the consumer that executes nothing. The served
language reaches the root component as a prop and it sets the store; the Vite
compile, which is the expensive half, still happens once per component.

**This costs a reader nothing, in either state a reader can be in.** With
JavaScript, every entry draws its page through `lib/swap.js`, which empties
`#app` before `mount()`, so the prerendered markup is discarded wholesale and
the client renders both languages from scratch — §"Why not hydration" is why the
build renders a second time rather than hydrating. Without JavaScript, the half
this step dropped is not what a reader is missing: the other language is a URL,
and the header's language control is an anchor pointing at it. A reader with the
stylesheet off and the bundle running is unaffected; one with neither gets a
page in one language and a link to the same page in the other.

### The rule: what the payloads decide, and nothing else

**What a published payload decides may be prerendered. What the READER decides,
and what the CLOCK decides, may not.**

The figures are safe because of how the build is assembled rather than because
somebody judged them stable. `site/package.json`'s `build` script is
`vite build && prerender.mjs && copy-data.mjs && …`, and `copy-data.mjs` copies
`data/published/*.json` into `dist/data/published/` — the same files the
prerender just read, for the bundle to fetch at runtime. One build, one set of
files, both ends. **A prerendered figure is exactly as fresh as the payload the
bundle fetches from that deploy**, and each one carries its own reference period
and a verify link on screen, which P3 and P4 require anyway.

Two things stay out, and both are things the build cannot know.

**The calculator region.** Its output is a function of what the reader typed,
and until they type it is an example on НСИ's average wage, named as one beside
the figure. Freezing that into served HTML publishes an answer to a question
nobody asked, and a search result would quote the euro without the sentence that
says whose pay it is. Under `prerender`, `App.svelte`
renders `CalcWait` there instead: the region's place, a window tall, holding no
figure. It states the privacy promise, which is true of every reader, and inside
a `<noscript>` why there is no calculator. Under it stand the five question
headings the menus link to, over outlines with no figure in them. The bundle
mounts the cards into both.

**The freshness verdict.** `view/freshness.js#dataAge` judges each payload against its
cadence and the current time, and the build's clock is not the reader's — a page
stamped "fresh" the day it was built goes on saying so for as long as it is
served. `Calculator`'s seeded constructor therefore leaves `dataRows` empty and
the staleness banner down, and `DataBanner` drops the per-payload panel rather
than serving four column headings above an empty table, keeping the panel's row
empty so the mount moves nothing under it. The bundle computes both in the
reader's own tab.

**Which law is in force is decided, and by the build's own day.** A payload can
hold a rule that has not started yet beside the one it follows: БНБ's limits, the
payroll year, the benefits, the child relief. `scripts/read-payloads.mjs` puts
the day of the build, in Sofia, on every payload as `read_on`, and
`view/freshness.js#lawDay` goes by it where there is no reader, so a build after
that start serves the new rule even while the publisher's refresh is late. A page
called fresh can turn false while it is served; a rule that has started stays
started. In a reader's tab the same function goes by the reader's day. What
nothing here does is change a page already served: until the next build, its HTML
carries the rule of the day it was built.

### Why not the wider rule

The stricter version — **refuse every figure a payload decides**, on the
reasoning that a number frozen at build time is a second source of truth for
something P3 and P4 govern — is the one that suggests itself, and widening back
to it costs the site the whole of its served content for nothing. The payload
and the HTML come out of the same build from the same files, so there is no
second source of truth to be a second copy of.

Where that reasoning holds is over the states the build cannot know, which is
why they are named separately above. A prerender rendering `App.svelte` with no
payloads at all — the calculator's loading placeholder in a search result, the
explainer's formula block naming a deflator the page does not use — is genuinely
false HTML, and both are still refused. The answer to it is to give the
prerender the real payloads, never to bake the fallbacks in.

The explainer's formula block shows the difference. It is gated on having the
figures it quotes (`cashEroded.basis !== "none"`) rather than on which build is
rendering, so it waits for the payloads on the reader's first paint too — the
state that needs guarding, and the one no build-time flag can see. The served
HTML then carries the whole published method, which is the §9.2 obligation
`ExplainerBand.svelte` names.

### What this costs, and the one way it can go wrong

There is no deploy job in this repository. `.github/workflows/ci.yml` builds and
tests; it does not deploy and it does not refresh
([`architecture.md`](./architecture.md) §CI), and hosting the build is the
operator's decision. The refresh workflows beside it do not deploy either —
they open a pull request against `main`, so a payload reaches a reader only
through a merge and whatever that merge triggers. So the guarantee above holds
**per build**, not per deploy.

`site/public/_headers` serves `/data/published/*` and every HTML entry at
`max-age=0, must-revalidate`, which keeps a reader's HTML and JSON from drifting
apart within a deploy, preloaded JSON included. What it cannot prevent is an
operator syncing refreshed payloads to the host _without_ rebuilding: the JSON
moves and the prerendered HTML does not, and a crawler that never runs the
bundle reads the older figures.

**The mitigation is structural rather than procedural.** Every prerendered
figure carries its own reference period on screen and a link to the publisher's
own table, so a page that fell behind is visibly behind — a reader or an agent
sees «Евростат · юни 2026 г.» beside the number and can tell it is not this
month's. `verify_render_country.mjs` asserts the periods and the links are there on
every figure, for exactly this reason. The operator-facing fix is the ordinary
one: refresh the payloads and rebuild, in that order, which is what
`npm run build` does in one command.

### Why not hydration

`mount()` appends to its target, so `lib/swap.js` empties `#app` and the client
renders from scratch. `hydrate()` is the conventional answer and it is the
wrong one here for two reasons. The server deliberately renders **less** than
the client's first frame, which is a hydration mismatch by construction. And
`<svelte:head>` would have to be injected too, leaving the page with two
`<title>` tags — the trap `App.svelte` already carries a comment about for
`<meta name="description">`, where Svelte appends rather than replaces and a
crawler reads the first.

Discarding the already-parsed DOM costs a repaint of markup the same stylesheet
draws the same way, which is cheaper than a hydration that can be wrong.

**A `<meta name="description">` belongs in the `.html` entry files and nowhere
else.** This is the failure most likely to be reintroduced by somebody
improving the head tags.

**A `<title>` lives in two places, and both hold the same string.** `/`, `/how/`
and `/market/` set `document.title` from `COPY` once mounted, so a crawler that
runs the bundle reads `COPY` and one that does not reads the entry;
`verify_static_assets.mjs` holds the pair, and `og:title`, equal. Each title puts
the query first and «Вярно» last, 55 to 60 characters where the subject allows.
A year or a figure in one has to come from a payload through a build slot, never
typed.

## `/how/` — the second content page

One page ranks for one query cluster, and the calculator's is «сметни моята
инфлация». Nothing on it answers «каква е инфлацията в България», «колко взима
данъкът» or «колко струва квадратът в София» — informational questions with no
calculator in them, asked by people who will never type a salary into anything.
[`how-it-works.md`](./how-it-works.md) is that content written for a
contributor; `/how/` is it written for a reader, in both languages, with every
figure rendered from a payload and dated.

Five questions, in the order the row under the opening sentence lists them: what
100 € of last year costs now, which of the 13 divisions rose most, what people
are paid, what is left of 100 € of pay, and how many are out of work; then two
stops, `#loan` and `#home`, below. The heading is the question, the sentence
under it is the answer with its figure, and one picture draws it: a bar a year,
a bar in each row of the division table, ten people in a row, 100 € cut into its
parts, a line. Everything else about the section is in ONE closed `<details>`:
НСИ's quarterly cells and the SES ladder with each rung marked surveyed or
modelled, the system wedge at five gross levels and what a worker costs. The
note is in the served HTML, so a crawler reads it closed, and a fragment naming
one opens it (`lib/fragment.js`), so a deep link to a method still lands on it.

**The basket prints whole euros out of 100 €, and Eurostat's three decimals are
in the file.** «22,323%» is Eurostat's cell and a figure nobody can hold; «22 €
от всеки 100 €» is what it means. The column rounds, so it does not add up to
100 €, and the note says so. The CSV beside it carries the published share.

**Ten people in a row, and nobody in it is the reader.** The row draws nine
published cuts of the ladder and a tenth person with no top pay, so it asks for
no salary and marks no place in the line, which is what keeps it on the right
side of P2. `view/country.js#tenPeople` counts who is under the average on
GROSS pay, against НСИ's gross average, and says «поне», because the seventh
person is only known to earn up to a figure above it.

Three properties hold it in place, and each has a test:

- **No input, ever.** The whole page is prerendered on the basis that nothing on
  it is the reader's. The four values it reads off `Calculator` —
  `systemWedge`, `payLadderRows`, `cityHome`, `nationalWageGrid` — take payloads
  and the REFERENCE област rather than the reader's chosen one, so the page a
  crawler is served is the page that hydrates
  and no scalar, so a personal figure is not expressible rather than merely
  untested (`calculator.svelte.js` §"Derived: the country, with nobody in it").
  The system wedge curve is open by name in `principles.md`'s closed list; the
  _personal_ rate on it is not, because it inverts to the salary (P2).
- **Every figure names its publisher, its period and a link.** Several are ours
  rather than a publisher's — the sum over the divisions, the yearly rates and
  the change since the euro off Eurostat's index, the modelled ladder and the
  middle net pay read off it, the €/m² median across имот.bg's districts — and
  the Eurostat disclosure travels with each, routing to `/legal/#sources` for
  the non-responsibility wording.
- **No figure in prose.** The page is mostly sentences around numbers, which
  makes it the likeliest surface in the repository to freeze today's headline
  into a string. `verify_copy.mjs` §"no page writes a live figure into its
  prose" checks it against the currently published values.

**A claim ABOUT a prerendered figure has to follow the payload too**, and that
is the rule's second half rather than a separate one. §инфлацията prints
Eurostat's headline beside Σ(w·r) over the divisions and explains the gap; which
explanation is true depends on whether the two payloads describe one month, and
during Eurostat's flash they do not (`math.md` §"Two reconciliations"). Static
prose over a payload-decided figure is a figure the build froze in a form no
refresh can correct — the failure the rule refuses everywhere else, wearing
sentences instead of digits. So the paragraph branches on `view/results.js#monthsSplit`,
which the calculator's explainer already did, and the served HTML is checked
against the months the same `dist/` shipped.

The page is also read by keyboard and at 360px, which is not an SEO property but
is decided in the same markup: each table sits in an `overflow-x: auto` box so
the page body never scrolls sideways, and each box is a named `role="region"`
tab stop, because a scroll container is not focusable on its own and most of
them hold no link to tab to. What says a table scrolls is its edge fading out
where columns are hidden behind it, and the focus ring; `docs/design.md` §"A
scroll box fades at the edge it hides columns behind" is why that is a mask.

**Three routes in, and the count is the point.** The one inside the explainer's
«Как работи това?» reaches a reader who opened a disclosure at the foot of the
calculator — someone who has already decided the numbers are worth checking, and
the smallest audience the page has. A page answering "where does this come from"
is wanted BEFORE that decision, so the masthead leads to it from every page
(«Инфлация» under «Цени», in the panel on a wide screen and in the row on a
phone, both from `nav.js`) and the footer carries a line to it on every page. The
footer link sits OUTSIDE `nav.legal-links`: that landmark is labelled
"legal" and holds what discharges ЗЕТ чл. 4, which a page of published figures is
not. On `/how/` itself the link is marked as the page a reader is on, the way
every footer marks its own. `verify_render_layout.mjs` §"the country page is
reachable from the masthead and from the footer" and §"every page carries a
route to every other page of figures" hold all of it.
One link, because a second to the same page is navigation noise.

## `/salary/` — the payroll cluster

«Калкулатор за заплата», «от бруто към нето», «минимална работна заплата» and
«осигурителен таван» are questions whose answer changes with the year, so the
`<title>`, the description and the `<h1>` carry the year the page computes for,
and none of them is typed. The entries hold `__PAYROLL_YEAR__`, which
`gen-jsonld.mjs` fills with the year of the set a build shows
(`view/payroll.js#payrollShown`), so a budget act printed in December puts
January's year on the result page before January;
`COPY.salTitle` holds `{year}` in the same place and the component fills it from
the same set, so the title is held to COPY like every other page's. A title
naming last year beside this year's rates is the failure; a slot the payload
fills cannot produce it, and `verify_render_prerender.mjs` refuses any slot left
in a served page.

The rates, the acts they were published in and both НСИ tables are prerendered;
the payslip is not, by §"The rule" above. `llms.txt` gains the net of the
minimum wage, which is ours and says so, and the insurance ceiling with its
provision. §`#min-wage` serves the first under the law's name, «минимална работна
заплата (МРЗ)», because the button that carries it needs scripts. Nothing on the
page ranks a reader: the percentile stays on `/`, where `salary_dist` and its
caveats are, and `/how/` §`#pay` keeps the country-level burden.

## What is deliberately not done

**No crawler is declined, and that is a decision rather than a default.** This
section recorded the opposite: nine training and content-ingestion crawlers
refused by name, six citing agents allowed, and a line saying that reopening any
of them to chase reach was a decision for a person, argued in the pull request
and not an edit. It was argued and taken on 2026-08-21, and note 3 of
`robots.txt` carries it. The harm that note names did not move — a figure
restated without the period it describes is the thing this project exists to
replace — but a decline binds the operators who honour robots.txt and nobody
else, so it bought a position and no protection while costing the reach a
Bulgarian-language public good has no substitute for, which is being present in
the models people ask instead of searching. The file asks for the citation now
rather than withholding access over it, and the ask is made where a machine
reads: llms.txt's closing line, the publisher and the period beside every
prerendered figure, a `source_url` on every payload row. **`/data/published/`
was not part of that trade** and stays disallowed on note 2's own
search-quality grounds, with `X-Robots-Tag: noindex` beside it in `_headers`.

**One group, and nothing named.** Naming a subset did work only while some names
were treated differently. Six allow-groups with nobody declined carry the RFC
9309 §2.2.1 trap for no gain: a named group replaces the catch-all rather than
merging with it, so any one of them that lost its `/data/published/` line would
silently invite that agent into the raw payloads. What holds that now is a rule
over the collection instead of a list of names —
`verify_static_assets.mjs` §"no group in robots.txt declines the whole site" and
§"every group in robots.txt is kept out of the published data" — so it still
guards a group somebody adds next year.

**Visits are counted; readers are not followed.** `principles.md` still closes
session recording, any measurement that can see what a consumer typed, and a
share count, a click event or a campaign parameter on an outgoing share — so we
still do not find out whether sharing works, and that is the trade rather than
an oversight. What the counter answers is which page was opened and where the
reader arrived from, which is what the funding argument needs and the limit of
what it is allowed to ask.

**One URL per language is no longer the trade being made.** This section
recorded the opposite: that the live page answered in two languages off one
address, that `hreflang` was therefore not expressible, and that undoing it was
an architecture decision rather than an SEO one. It was taken, and the argument
is above in §"One address per route per language" — the short form is that
the door this paragraph left open turned out to lead somewhere. The half a
crawler never saw was not weakly indexed, it was never served: every entry
declared `data-lang="bg"` and `prerender.mjs` strips the language the entry does
not declare, so no document existed that an English query could rank for. What
stays is the bilingual DOM itself, which is a different question and answered
below.

**The bilingual DOM stays, and the toggle no longer switches it.** Every string
in the tree is authored as a `<span class="l-bg">` / `<span class="l-en">` pair
— `verify_copy.mjs` holds every `COPY` entry to both, and a missing one renders
as a blank line rather than a fallback — so removing the hidden half means
selecting a language inside every component that renders one. That trades a
DOM a reader never sees for the one failure this project cannot detect in
review: the person editing a string only ever looks at one of the two, and a
selector makes the other one's absence invisible instead of blank. The cost the
pair used to carry was paid by the crawler, and it is not any more: the served
document is one language, at an address of its own, with the other named as its
`hreflang` alternate.

**No `Dataset` node per figure, on `/market/` or anywhere.** It is the obvious
next structured-data step for a page built to be quoted by people and by agents,
and it is refused on the same ground the `license` rule is: **we do not publish
these datasets.** Eurostat and НСИ do, and a `Dataset` node at a `vyarno.bg`
URL is a claim that this page is a distribution of one. It is not — it is a
reading of selected cells, with our own arithmetic beside them, disclosed as
ours in the `p.ours` blocks and in the queries they link.

Every required or expected field makes that worse rather than better. `license`
on a node describing Eurostat's series is exactly what `verify_legal.mjs` keeps
off the `WebPage`, because the data belongs to five publishers under their own
terms and is not ours to characterise (`docs/legal.md`, whose own licence reads
carry dates and retractions). `distribution` would have to point at
`data/published/*.json`, which carries their cells and our derivations in one
envelope. `creator: Eurostat` on a node we authored attributes our division to
them, which is the single thing the derivation disclosures exist to prevent.
Omitting all three leaves a node that says less than the page already does.

And the one field a `Dataset` would genuinely add for an agent — the period each
figure describes — is already in the served HTML, under every figure, in both
languages, held there by the prerender tests. A structured claim that repeats a
visible one while risking a licence misstatement is not a trade worth making.

## Telling the search engines

`.github/workflows/indexnow.yml` tells Bing, Yandex and the others that take
part in IndexNow which pages just changed. Google takes no part and reads the
sitemap. `site/scripts/indexnow.mjs` does the work, and nothing of it reaches a
reader's browser.

**A page is sent when its words moved.** The run builds the commit it announced
last and the one now live, and compares every page the sitemap lists: title,
description and text, without the markup, the structured data or the footer's
build stamp. The sitemap's `lastmod` cannot answer this, because it moves with a
payload and stands still when the copy is rewritten.

**A new figure is announced on a schedule**, at 11:47 and 18:47 UTC, because a
refresh merges itself with the workflow token and GitHub starts no run for what
that token merges. A push by a person is announced at once. Either way the run
waits until `/version.json` names the commit `main` is at, up to ten minutes,
and a commit already announced ends the run there.

**What is red is what a person has to mend**: IndexNow refusing the key or the
addresses. A slow deploy, a busy endpoint and no answer are a warning, and the
next run sends the same pages, since nothing was remembered as announced. A
deploy that never came is `freshness-check.yml`'s to fail on.

**The key is the one file in `site/public/` named after its own contents**, and
it is public by design: serving it is what shows the site is ours. To change it,
rename the file and what it holds together.

## Cross-references

- [`site.md`](./site.md) — the SPA module by module, and every build entry
- [`principles.md`](./principles.md) — P3, P4 and the closed list
- `site/public/robots.txt` — the crawler policy, with its reasoning inline
- `site/scripts/prerender.mjs` — the build step, what it reads and what it refuses to emit
