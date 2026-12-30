# Site (the SPA)

The Vite 8 + Svelte 5 app that reads `data/published/*.json` and renders the
calculator. The user's browser never calls an upstream API.

## Layout

**One build entry per real URL**, so each resolves on a static host
with no router and no rewrite rules (`vite.config.js#rollupOptions.input`, which
is the list to read this off — a count written here is a count nothing checks):

| Entry                                                                                                                                                                                                                                                                                                                                          | URL                  | What it is                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------- |
| `index.html` → `src/main.js` → `App.svelte`                                                                                                                                                                                                                                                                                                    | `/`                  | the calculator                                                                                    |
| `how/index.html` → `src/how-main.js` → `How.svelte`                                                                                                                                                                                                                                                                                            | `/how/`              | the country's figures, with their sources                                                         |
| `market/index.html` → `src/market-main.js` → `Market.svelte`                                                                                                                                                                                                                                                                                   | `/market/`           | the residential property market, with every figure sourced                                        |
| `market/_city/index.html` → `src/city-main.js` → `City.svelte`                                                                                                                                                                                                                                                                                 | `/market/<city>/`    | a city's asking price, a home of any size in it, its years, another city; per city                |
| `credit/index.html` → `src/credit-main.js` → `Credit.svelte`                                                                                                                                                                                                                                                                                   | `/credit/`           | what borrowing costs, and how long a mortgage's rate is fixed for                                 |
| `salary/index.html` → `src/salary-main.js` → `Salary.svelte`                                                                                                                                                                                                                                                                                   | `/salary/`           | gross to net and back, the payslip and the НСИ averages                                           |
| `obezshteteniya/index.html` → `src/benefits-main.js` → `Benefits.svelte`                                                                                                                                                                                                                                                                       | `/obezshteteniya/`   | what comes on sick leave, on maternity leave and out of work                                      |
| `honorar/index.html` → `src/contracts-main.js` → `Contracts.svelte`                                                                                                                                                                                                                                                                            | `/honorar/`          | one amount as a salary, a civil contract and a fee                                                |
| `za-decata/index.html` → `src/taxback-main.js` → `Taxback.svelte`                                                                                                                                                                                                                                                                              | `/za-decata/`        | the tax a parent gets back for the children, and by when                                          |
| `sdelka/index.html` → `src/deal-main.js` → `Deal.svelte`                                                                                                                                                                                                                                                                                       | `/sdelka/`           | what a property deal costs the buyer and leaves the seller                                        |
| `naem-ili-pokupka/index.html` → `src/rent-or-buy-main.js` → `RentOrBuy.svelte`                                                                                                                                                                                                                                                                 | `/naem-ili-pokupka/` | renting and buying as two sums, and the year they are even                                        |
| `kvadrati/index.html` → `src/squares-main.js` → `Squares.svelte`                                                                                                                                                                                                                                                                               | `/kvadrati/`         | how many square metres a sum buys in every city                                                   |
| `ceni/index.html` → `src/prices-main.js` → `Prices.svelte`                                                                                                                                                                                                                                                                                     | `/ceni/`             | every good and service in the basket, its share and its price change                              |
| `evropa/index.html` → `src/europe-main.js` → `Europe.svelte`                                                                                                                                                                                                                                                                                   | `/evropa/`           | Bulgaria beside one other member, then among the 27, on six measures                              |
| `inflacia/index.html` → `src/old-money-main.js` → `OldMoney.svelte`                                                                                                                                                                                                                                                                            | `/inflacia/`         | what a sum from an earlier year is worth today, and what stood beside it                          |
| `legal/index.html` → `src/legal-main.js` → `Legal.svelte`                                                                                                                                                                                                                                                                                      | `/legal/`            | terms, privacy, ЗЕТ чл. 4 identity, sources                                                       |
| `support/index.html` → `src/support-main.js` → `Support.svelte`                                                                                                                                                                                                                                                                                | `/support/`          | how the project is paid for                                                                       |
| `vsichko/index.html` → `src/directory-main.js` → `Directory.svelte`                                                                                                                                                                                                                                                                            | `/vsichko/`          | every answer under the menu's five words, each with its live figure, and each city with its price |
| `kalendar/index.html` → `src/calendar-main.js` → `Calendar.svelte`                                                                                                                                                                                                                                                                             | `/kalendar/`         | the newest figures, each with its chart, and the days the next of each is due                     |
| `posetiteli/index.html` → `src/visits-main.js` → `Visits.svelte`                                                                                                                                                                                                                                                                               | `/posetiteli/`       | how many people use the site, off our own counter (`visits.md`)                                   |
| `en/index.html`, `en/how/…`, `en/market/…`, `en/market/_city/…`, `en/credit/…`, `en/salary/…`, `en/obezshteteniya/…`, `en/honorar/…`, `en/za-decata/…`, `en/sdelka/…`, `en/kvadrati/…`, `en/naem-ili-pokupka/…`, `en/ceni/…`, `en/evropa/…`, `en/inflacia/…`, `en/legal/…`, `en/support/…`, `en/vsichko/…`, `en/kalendar/…`, `en/posetiteli/…` | `/en/…`              | every one of those again, declaring `en`                                                          |
| `404.html` → `src/notfound-main.js` → `NotFound.svelte`                                                                                                                                                                                                                                                                                        | `/404.html`          | served for any unmatched path by name                                                             |

**The `en/` entries name the same bootstraps and the same components as their
Bulgarian counterparts.** What separates a pair is the `data-lang` on `<html>`,
the head tags, and which half of every `.l-bg` / `.l-en` string survives
`prerender.mjs` — so an English entry is four kilobytes of head and no second
implementation of anything. They exist because a page ranks as a DOCUMENT and
the served document carries one language: `/` put no English in front of a
search engine at all, and an `hreflang` alternate had no address to point at
([`seo.md`](./seo.md) §"One address per route per language").

Which language a reader gets is decided by the URL, and the preference in
`stores.js` supplies the default at `/` alone. The header's language control is
a pair of anchors rather than a button, so it works with the bundle off — see
§`src/lib/stores.js` below.

`/how/` is a page rather than a section of the calculator because one page
ranks for one cluster of queries, and `/` is answering «сметни моята инфлация».
Nothing on it answers «каква е инфлацията в България» or «колко струва
квадратът в София» — informational questions with no calculator in them
([`seo.md`](./seo.md)). It renders no input at all, which is what lets the build
prerender the whole of it; `verify_wiring.mjs` holds that property from both
sides, refusing an `<input>` in the template and refusing any read of a value
the reader types.

Its content is wide tables, and two things about them are structural rather than
styling: each sits in an `overflow-x: auto` box so a phone scrolls the table
instead of the page body, and each box is a focusable `role="region"` with its
own name, because a scroll container is not focusable on its own and columns
past the fold were unreachable by keyboard without it. `fig-table.css` is that
treatment, shared with `/market/`, and carries why it is a stylesheet rather
than a component; `verify_render_country.mjs` holds both properties.

`/salary/` is the one subject page with a field, and it is split the way
`docs/principles.md` P7 splits everything: the rates, the acts they were
published in, both НСИ tables and the payslip of НСИ's average gross come from
payloads and are prerendered; the payslip for the figure a reader types exists
only in their tab, after they type it. Its `<title>` and `<h1>` carry the
payroll year from the payload, filled at build by `gen-jsonld.mjs` (`seo.md`).
It has one set of rules at a time, the one `payrollShown` gives the whole site,
and with no `payroll.json` it has no calculator. It shares the calculator's
formulas and none of its state: `view/salary.js` decides which day's law each
figure is under, and `verify_net_salary.mjs` round-trips the page's inverse
beside the calculator's.
Its first screen is the tool: the box, two buttons that fill it with a published
gross (`salaryPresets`: the minimum wage in force and НСИ's all-activities
average), and the answer with the cost of the job split four ways under it
(`salarySplit`), for a month or a year. The box is empty until the reader puts
something in it, and until then the answer is НСИ's average, labelled as the
example it is (`salaryShown`): a tool that opens on blanks says nothing about
what it does, and an amount in the box would be a guess about the reader. The
first digit puts the example away, and the comparison with the averages waits
for it. `verify_render_salary.mjs` holds the box, the buttons and the answer
above the tab bar of a 360×740 phone. The map carries all 28 области, so their
table is folded under it; the activities open on the seven rows that stand
beside the map, and paper gets every row. Both open on the best paid and sort by
any of their heads. Average pay over the years (`salaryHistory`) is НСИ's own
quarters and never a change in percent, because the page is built with it. `/how/#pay` explains the same wedge and computes nobody's; each page links the other once, from the
section where it is the next question.

`/support/` is a page rather than a section of `/legal/` because it is not a
legal document: it carries no obligation, it is not versioned with the four,
and reaching it through the legal entry cost a reader the ~30 kB of terms of
use that entry loads. It is also the one URL the project needs to be able to
hand somebody. What may be said on it, and how many other places may say any of
it, is `src/lib/support.js` — rule 1 allows two surfaces (the footer line and
the explainer's «Кой плаща за това?») plus this page, and `verify_support.mjs`
holds the import list that keeps the count honest.

```
site/
├── vite.config.js      # Svelte plugin · /data/published middleware ·
│                       # every build entry · the build stamp on <html>
├── scripts/
│   ├── check-all.mjs          # lint → test → render, and the counts at the end
│   ├── check-test-floors.mjs  # no suite got smaller — the only counts there are
│   ├── tap-by-suite.mjs       # the TAP reporter, plus what each suite file passed
│   ├── render-parts.mjs       # the browser suites in parts: at once here, a runner each in CI
│   ├── rehearse.mjs           # a command run over the loan rates in the state they are not in today
│   ├── find-chromium.mjs      # which browser test:render will use, proved by launching it
│   ├── check-live-headers.mjs # the deployed origin against _headers, over HTTP
│   ├── indexnow.mjs           # after a deploy: which pages' words changed, and telling IndexNow
│   ├── check-live-version.mjs # the deployed origin against main's head, over HTTP
│   ├── check-live-visits.mjs  # the visit counter counted somebody yesterday
│   ├── live-site.mjs          # what those three decide, and how two of them ask
│   ├── hsts.mjs               # the edge's HSTS rule: a year, this host only
│   ├── release-build.mjs      # build + the release-only guards, one command
│   ├── prerender.mjs          # post-build: every indexable entry, figures and all
│   ├── city-pages.mjs         # one page per city from the _city template, and its head
│   ├── copy-data.mjs          # post-build: ../data/published/*.json → dist/
│   ├── gen-sitemap.mjs        # dist/sitemap.xml, lastmod = newest as_of the page reads
│   ├── gen-jsonld.mjs         # post-build: the dateModified and title-year slots
│   ├── gen-llms.mjs           # post-build: llms.txt's figures, dated and sourced
│   ├── gen-feed.mjs           # post-build: feed.xml, /kalendar/'s newest figures as Atom
│   ├── gen-version.mjs        # dist/version.json — commit + build time + as_of
│   ├── gen-worker.mjs         # dist/_worker.js: the visit counter, bundled for the host
│   ├── strip-sourcemaps.mjs   # moves maps OUT of dist/; fails if source survives
│   ├── keep-assets.mjs        # live build only: recent builds' /assets/ files, served on
│   ├── check-identity.mjs     # release guard on the ЗЕТ чл. 4 identity
│   ├── published-payload.mjs  # the suites' reader for data/published/*.json
│   ├── payroll-2027.mjs       # one year's payroll law, for the sums worked by hand
│   ├── payload-cadence.mjs    # the manifest's cadenceDays as JSON, and the weekly alert's line
│   ├── read-payloads.mjs      # the payloads as a build reads them, with its day on each
│   ├── release-rows.mjs       # /kalendar/'s rows from the committed data, at build
│   ├── newest.mjs             # the three newest, for the line over the calculator, at build
│   ├── loan-example.mjs       # the home /credit/'s worked example buys, at build
│   ├── priced-towns.mjs       # the towns /salary/'s map links to the page of, at build
│   ├── copy-per-module.mjs    # each module's own COPY names, at build
│   ├── near.mjs               # the float comparator, and the tolerance it carries
│   ├── verify_net_salary.mjs      # gross ↔ net payroll pair
│   ├── verify_deal_costs.mjs      # a property deal's fees and taxes, to the cent
│   ├── verify_benefits.mjs        # sick leave, maternity and unemployment, against what НОИ paid
│   ├── verify_rent_or_buy.mjs     # the two paths, against households worked by hand
│   ├── verify_taxback.mjs         # the child relief and the three contracts, against the acts
│   ├── verify_mirror_math.mjs     # every formula in mirror.js
│   ├── verify_plot.mjs            # the geometry every chart is drawn with
│   ├── verify_map.mjs             # the map: outlines, towns and labels where they belong
│   ├── verify_sort.mjs            # the order a sortable table shows its rows in
│   ├── verify_reuse.mjs           # which figures leave as a file, and what travels with them
│   │                              # one suite per module under src/lib/view/,
│   │                              # same stem — a sentence needing an "and"
│   │                              # is two files on both sides of the pair
│   ├── verify_view_freshness.mjs  # whether the figures on the page are still current
│   ├── verify_view_basket.mjs     # the published divisions the basket is built from
│   ├── verify_view_spend.mjs      # what the price rise is charged against
│   ├── verify_view_results.mjs    # what the results card claims
│   ├── verify_view_share.mjs      # what leaves the page when a reader shares it
│   ├── verify_view_sheet.mjs      # what a page may send, and that saving cannot reach sending
│   ├── verify_view_payroll.mjs    # where a household's pay stands once it is taxed
│   ├── verify_view_employer.mjs   # what a job costs, and what never reaches the worker
│   ├── verify_view_region.mjs     # what is published about the област a reader picked
│   ├── verify_view_home.mjs       # what a home costs the reader buying one
│   ├── verify_view_country.mjs    # the figures /how/ renders with nobody in them
│   ├── verify_view_market.mjs     # which published field feeds which market figure
│   ├── verify_view_flags.mjs      # which of Eurostat's marks a page explains
│   ├── verify_view_map.mjs        # whose figure a map paints on each област
│   ├── verify_view_squares.mjs    # what a sum buys in each city, and its picture
│   ├── verify_view_credit.mjs     # …and which feeds which borrowing figure
│   ├── verify_view_loan.mjs       # the reader's own loan, against figures worked by hand
│   ├── verify_view_lending.mjs    # which bank's month of a rate is printed, and its name
│   ├── verify_view_city.mjs       # …and which feeds each city's own page
│   ├── verify_view_salary.mjs     # which day's law each figure on /salary/ is under
│   ├── verify_view_benefits.mjs   # which law and which months each benefit is worked from
│   ├── verify_view_deal.mjs       # what a property deal costs each side, on its day
│   ├── verify_view_rentbuy.mjs    # which loan, costs and past the two paths are given
│   ├── verify_view_taxback.mjs    # which year's child relief is answered, on which day
│   ├── verify_view_contracts.mjs  # three contracts under one year's rules, and the lines between
│   ├── verify_view_prices.mjs     # the price list: windows, one row per bucket, search
│   ├── verify_view_nav.mjs        # which live figure a tool's tile may quote
│   ├── verify_view_europe.mjs     # Bulgaria's place among the 27, and the site's own figures
│   ├── verify_view_oldmoney.mjs   # which readings answer for which year, and what is sent
│   ├── verify_view_releases.mjs   # each payload's page, figure, next period and window
│   ├── verify_view_board.mjs      # /kalendar/'s cards: the publisher's cells, ending on the newest
│   ├── verify_view_card.mjs       # a figure beside the one before it, and the rows a ranking draws
│   ├── verify_view_housing.mjs    # homes as cards: what may still change, and our place in the EU
│   ├── verify_view_reading.mjs    # the line over a chart: the period, the year before, across no break
│   ├── verify_view_calendar.mjs   # what /kalendar/ orders, merges, marks new or late and says
│   ├── verify_view_visits.mjs     # what /posetiteli/ may say of a day, and of a missing one
│   ├── verify_view_feed.mjs       # the feed: dated by payloads, stable ids, absolute links
│   ├── verify_render_credit.mjs   # /credit/ in a browser: the loan answers, the figures arrive
│   ├── verify_render_city.mjs     # a city's page in a browser: it draws, fits a phone, compares
│   ├── verify_render_salary.mjs   # /salary/: every printed figure against mirror.js
│   ├── verify_render_benefits.mjs # /obezshteteniya/ typed into: each case, the eve of a law, the first screen
│   ├── verify_render_taxback.mjs  # /za-decata/: the sum, the road open on the day, the year before's line
│   ├── verify_render_contracts.mjs # /honorar/: three figures, what each insures, the receipt
│   ├── verify_render_deal.mjs     # /sdelka/ typed into: the receipt sums, prints on a sheet
│   ├── verify_render_rentbuy.mjs  # /naem-ili-pokupka/ typed into: both sums, the chart, the first screen
│   ├── verify_render_prices.mjs   # /ceni/ in a browser: the group menu, search, order, a row's story, the CSV
│   ├── verify_render_europe.mjs   # /evropa/: the payload's places, 27 rows on a phone, the unit switch
│   ├── verify_render_oldmoney.mjs # /inflacia/: a sum, a year three ways, nothing typed leaves
│   ├── verify_wiring.mjs          # which value the template feeds which function
│   ├── verify_copy.mjs            # copy invariants, against the imported COPY
│   ├── verify_worlds.mjs          # no sentence goes wrong when the data changes
│   ├── worlds.mjs                 # …the payloads as another day could have them
│   ├── page-text.mjs              # …every page, the feed and llms.txt as sentences
│   ├── typed-figures.mjs          # …and which figures in them a person typed
│   ├── sent-examples.mjs          # …and everything the ten calculators send
│   ├── verify_payload_prose.mjs   # retired claims, across payload prose and page alike
│   ├── live-copy.mjs              # the comment-blanking source reader, shared
│   ├── verify_format.mjs          # how a number or a date is written
│   ├── verify_words.mjs           # which word a figure is given
│   ├── verify_stores.mjs          # what this device keeps, and what it never does
│   ├── verify_contrast.mjs        # WCAG ratios computed from tokens.css
│   ├── verify_data_contracts.mjs  # data.js chains + the shipped JSON
│   ├── verify_legal.mjs           # the legal documents and the identity table
│   ├── verify_support.mjs         # the donation rules (support.js ↔ FUNDING.yml)
│   ├── verify_template_safety.mjs # the {@html} invariants, both directions
│   ├── verify_static_assets.mjs   # robots · llms · security.txt · sitemap · CSP
│   ├── verify_keep_assets.mjs     # which old asset files a deploy serves on, and for how long
│   ├── verify_indexnow.mjs        # which pages IndexNow is told of, and what its answers mean
│   ├── verify_analytics.mjs       # the one request a page posts, and its section in the notice
│   ├── verify_visits.mjs          # the counter itself: who is one person, what is kept
│   ├── d1-stand-in.mjs            # …and the database it is run over, SQLite in memory
│   ├── verify_suites.mjs          # every suite on disk is named by a runner
│   ├── verify_docs_map.mjs        # this tree against the directory, every §-citation against its title
│   ├── verify_tree_dates.mjs      # no payload or security.txt is past its dates; run apart, required by nothing
│   ├── render-dist.mjs            # dist/ readers, shared, no browser
│   ├── render-harness.mjs         # serveDist · openApp · withApp · skip
│   ├── render-own-level.mjs       # where the reader's own line stands on a chart
│   ├── render-clock.mjs           # the day the browser suites run on: never past the last one the data was on time
│   ├── render-figures.mjs         # chart readouts and offered files, every page with them
│   ├── verify_render_prerender.mjs # the built HTML, as a crawler reads it
│   ├── verify_render_shell.mjs    # it mounts, it logs nothing, both toggles
│   ├── verify_render_country.mjs  # /how/, live over its own prerender
│   ├── verify_render_market.mjs   # /market/ — every figure sourced, no input
│   ├── verify_render_map.mjs      # the map: no script, a thumb, a pointer, the arrow keys
│   ├── verify_render_squares.mjs  # /kvadrati/ typed into, and that the sum stays put
│   ├── verify_render_strip.mjs    # the national strip and the charts
│   ├── verify_render_basket.mjs   # the thirteen rows, presets, chips
│   ├── verify_render_results.mjs  # headline · verdict · ladder · working
│   ├── verify_render_layout.mjs   # phone · tablet · wide, the routes, the keyboard journey
│   ├── verify_render_swap.mjs     # what a reader did to the served page is there on the live one
│   ├── verify_render_nav.mjs      # the tab bar, the row of a tab's answers, the menus, the
│   │                              # landing on an answer, the directory's tiles
│   ├── verify_render_calendar.mjs # /kalendar/: each figure on its page, late by the reader's clock, the feed parsed
│   ├── verify_render_visits.mjs   # a visit counted and refused in a browser, /posetiteli/, the footer's line
│   ├── verify_render_print.mjs    # what a printer receives: light ground, every address on it
│   ├── verify_render_payroll.mjs  # payroll and more than one income
│   ├── verify_render_sheet.mjs    # the two buttons under every answer: the same bytes sent
│   │                              # whatever was typed, one A4, kept only once asked
│   ├── verify_render_contrast.mjs # painted text ratios · control boundaries
│   ├── make_map.py                # draws bulgaria.js from Natural Earth (stdlib only)
│   ├── make-cards.mjs             # draws every page's share card, the README
│   │                              # mastheads and the Facebook cover, in Chromium
│   └── make_icons.py              # draws the mark at the sizes an SVG is not read (stdlib only)
├── public/             # copied verbatim into dist/ — no build step
│   ├── _headers · _redirects · _routes.json · robots.txt · llms.txt · .well-known/security.txt
│   ├── favicon.svg · og-*.png · fonts/ (self-hosted, vendored unmodified)
└── src/
    ├── App.svelte · How.svelte · Market.svelte · City.svelte · Credit.svelte
    │   · Salary.svelte · Benefits.svelte · Contracts.svelte · Taxback.svelte · Deal.svelte
    │   · RentOrBuy.svelte · Squares.svelte
    │   · Prices.svelte · Europe.svelte · OldMoney.svelte · Legal.svelte · Support.svelte
    │   · Directory.svelte · Calendar.svelte · Visits.svelte · NotFound.svelte
    ├── head-first.js # before the first paint: dark or light, and a page asked for
    │                 # once more when a release left it without its files
    ├── worker/       # the visit counter, the one part that runs on a server
    ├── components/   # the calculator, one file per part
    └── lib/
        ├── payloads.js   # WHICH payloads exist at all (the manifest)
        ├── data.js       # fetch wrappers + the fallback chains
        ├── arriving.svelte.js  # …and a file that lands after the page is up
        ├── mirror.js     # pure FORMULAS (the only domain math)
        ├── benefits.js   # pure FORMULAS of the three benefits, the act's own
        │                 # rounding in each; payroll stays mirror.js's
        ├── deal-law.js   # the tariffs and tax rules a deal is priced by,
        │                 # each with its act, article and in-force day
        ├── taxback.js    # the child tax relief as arithmetic
        ├── contracts.js  # one amount as a salary, a civil contract's fee
        │                 # and a self-employed one's
        ├── plot.js       # pure PLOT GEOMETRY — a figure to a coordinate,
        │                 # and the two axes. Knows no box; takes one
        ├── bulgaria.js   # the 28 области as SVG paths, generated
        ├── map.js        # …the towns and labels over them, and the way an
        │                 # arrow key goes from one to the next
        ├── readout.js    # which point of a chart the pointer, a finger or
        │                 # an arrow key is on
        ├── sort.js       # the order a table's rows are shown in, under a
        │                 # column-head button
        ├── reuse.js      # a figure as a CSV and a citation, and whose
        │                 # terms let it leave as one
        ├── view/         # pure DERIVED VALUES (the wiring)  ← read this
        │   ├── freshness.js  # whether the figures are still current
        │   ├── basket.js     # the published divisions the sliders start from
        │   ├── region.js     # the област a reader picked, and its published rows
        │   ├── results.js    # what the results card claims about their year
        │   ├── spend.js      # what the price rise is charged against
        │   ├── home.js       # what a home costs the reader buying one
        │   ├── payroll.js    # where a household's pay stands once taxed
        │   ├── employer.js   # what the job costs, and the other denominator
        │   ├── country.js    # the figures /how/ renders with nobody in them
        │   ├── share.js      # what leaves the page when a reader shares it
        │   ├── sheet.js      # one result on one sheet, and the example a page sends
        │   ├── market.js     # which published field feeds which figure on /market/
        │   ├── flags.js      # which of Eurostat's marks a page explains
        │   ├── city.js       # …on each /market/<city>/
        │   ├── map.js        # what a map paints, and whose figure it is
        │   ├── squares.js    # the square metres a sum buys in every city
        │   ├── credit.js     # …and on /credit/
        │   ├── loan.js       # what a loan on the reader's own terms costs
        │   ├── lending.js    # a new loan's rate at the newest month out, and whose it is
        │   ├── salary.js     # …and on /salary/, under which day's law
        │   ├── benefits.js   # …and what comes when the pay stops, by the law of its day
        │   ├── deal.js       # what a property deal costs each side, on its day
        │   ├── rentbuy.js    # what renting and what buying leave after so many years
        │   ├── taxback.js    # which year's child relief, and which road is open
        │   ├── contracts.js  # the three contracts under one year's rules
        │   ├── prices.js     # …and on /ceni/, the price list
        │   ├── europe.js     # …and on /evropa/, each member's place
        │   ├── oldmoney.js   # …and on /inflacia/, a sum from an earlier year
        │   ├── nav.js        # which live figure a menu entry may quote
        │   ├── board.js      # /kalendar/'s cards: which new figures get one
        │   ├── card.js       # …and what a figure's card is: its number, its picture, its words
        │   ├── housing.js    # what homes cost, as cards for /kalendar/ and /market/
        │   ├── releases.js   # …and its rows: page, figure, next period, its days
        │   ├── calendar.js   # …and what the page does with them in the reader's tab
        │   ├── reading.js    # what the line over a chart says at one of its points
        │   ├── visits.js     # what the counter's answer may be printed as
        │   └── feed.js       # …and what a feed reader is told about each release
        ├── city-path.js  # which addresses are a city's page
        ├── calculator.svelte.js  # the STATE the components read
        ├── content.js    # BG/EN copy + presets + HOME constants
        ├── price-names.js  # /ceni/'s plain name for an item, where the
        │                   # official one needs a statistician
        ├── photo.js      # a part of the page as a picture, letter by letter
        ├── download.js   # a file made in the tab, handed over to be saved
        ├── saved.js      # the results a reader asked this device to keep
        ├── sheets/       # what each calculator puts on one sheet: the reader's
        │                 # own, and the example it sends. A file a page, so
        │                 # that none loads another's words
        │   └── figure.js   # …and what a published figure's card sends
        ├── format.js     # how a number or a date is written
        ├── words.js      # …and the words a figure chooses: up, down or neither
        ├── fragment.js   # the answer a URL names: opened, pressed, landed on
        ├── scrollCue.js  # a table's edge fade where there is no scroll timeline
        ├── typing.js     # the answer kept over a phone's keyboard
        ├── swap.js       # the live page over the served one, what the reader
        │                 # did to the served one done again, and the served one
        │                 # kept while a file the page is about has not come
        ├── print.js      # print.css, and which link prints a repeated address
        ├── legal.js      # the four legal documents + the ЗЕТ чл. 4 identity
        ├── legal-nav.js  # contact addresses + document names (every page)
        ├── support.js    # the donation rules — what may be offered
        ├── analytics.js  # the visit counter's half in the browser: the one
        │                 # request a page posts, and when it posts none
        ├── visit-words.js  # the page and the source a visit is told in, for
        │                   # the browser that sends them and the counter
        ├── stores.js     # lang · theme · област · the opt-in memory
        ├── build.js      # the build stamp (off <html data-build>, or "dev")
        ├── nav.js        # the site's answers under five words: the ONE list
        │                 # every menu reads
        ├── SiteHeader.svelte  # wordmark + bar or tab bar + the row of
        │                      # the tab's answers + theme + language
        ├── SiteFooter.svelte  # attribution + legal links + build stamp
        ├── Icon.svelte        # the one set of icons, drawn on a 24 grid
        ├── WedgeChart.svelte  # the tax wedge as a curve, with nobody on it
        ├── LabourCostChart.svelte  # the same wedge over TOTAL LABOUR COST,
        │                      # stacked. A second component and never a mode
        │                      # on the one above: different denominator
        ├── PayrollNote.svelte  # which payroll law the sums use, when it is
        │                      # last year's or one that has not started
        ├── LimitsNote.svelte  # a БНБ lending decision announced and not yet in
        │                      # force, beside the limits it replaces
        ├── BulgariaMap.svelte  # the country, a figure on each област, each
        │                      # one a link
        ├── CityMove.svelte    # the city list and the section links, one nav
        │                      # for every /market/<city>/, and the section
        │                      # links alone on /market/ and /how/
        ├── Mark.svelte        # the mark, in the masthead and on every sheet
        ├── Send.svelte        # «Сподели»: an example or a new figure, the only way out
        ├── Keep.svelte        # «Запази сметката»: the reader's own, with no way out
        ├── Sheet.svelte       # the one sheet both are drawn on
        ├── TakeAway.svelte    # a figure as a CSV and a citation, the two
        │                      # buttons in its source line
        ├── FigureCard.svelte  # one new figure on /kalendar/: a number and its chart
        ├── FigureRun.svelte  # a figure's picture, on its card and where it is sent
        ├── SendFigure.svelte  # the same button under one published figure…
        ├── SendCard.svelte    # …and what it opens, fetched behind it
        ├── Plot.svelte        # a plot and the line over it that reads one point
        ├── Reading.svelte     # that line as a block's big figure: the number, what
        │                      # it is, its period, one sentence
        ├── SeriesChart.svelte  # one figure's run of readings: those cards, and pay on /salary/
        ├── WhenNext.svelte    # the link to /kalendar/ from a line that dates
        │                      # the figures or says one is late
        ├── AskLinks.svelte    # pages as the questions they answer, a line each
        ├── NextQuestions.svelte # the two an answer leads to, off `nav.js`
        ├── VisitsLine.svelte  # yesterday's visitors, the footer's last line
        └── tokens.css · disclosure.css · pick.css · panel.css · print.css ·
            card.css · result-row.css · fig-table.css · chart.css · desk.css
```

**The components under `lib/` are the ones more than one entry mounts**, and
they are there rather than in `components/` for that reason: `components/` is
the calculator's own parts, and a file six entries import is not one of them.
The split is by AUDIENCE and not by how many — two entries is already more than
the calculator.

`SiteFooter.svelte` is shared by every page on purpose: it carries the upstream
attribution (a licence condition) and the legal links (ЗЕТ чл. 4 wants the
provider's identity reachable from every page). A page that declares its own
`<footer>` fails
`every_build_entry_mounts_the_shared_masthead_and_footer_and_neither_twice`, and
the test needs no edit when an entry is added: `entryRoots()` reads
`rollupOptions.input` out of `vite.config.js` and follows each bootstrap, so a
new entry is covered by the commit that creates it — the
masthead is held by the same assertion, so an entry missing from the list is
unchecked for both.

`SiteHeader.svelte` is shared because it is a control bar, and a control that
behaves differently per page is one a reader learns twice. It takes `page` (the
Bulgarian path: where the language link points, whether the wordmark jumps to
`#main` or goes home, which entry is current; `null` on `/404.html`), `tagline`
(the `{bg, en}` under the wordmark) and, where the address says what the page
shows, `query`. A masthead that needs more is a page asking for a second header:
`site/AGENTS.md`
§"`components/` is the calculator's" is why.

**Every menu reads `src/lib/nav.js`**: the masthead and its panels, the phone's
tab bar, the row under them, the list on the calculator's page, the two
questions under every other answer, `/vsichko/` and the footer. **An entry is an
answer and not a page.** `/salary/` answers four questions people come with under
four words, so «ТЕЛК» stands under «Болнични и деца» and goes to `/salary/#telk`.
A page whose entries stand under two words is filed twice, which a menu of pages
cannot do. `verify_render_prerender.mjs` fails a built page that neither
`nav.js` nor `/vsichko/` reaches, and lists every entry whose id no served page
has.

**The five words are what people press, not what we call the pages.** They were
picked by putting questions («колко ще взема, ако остана без работа») to
simulated readers and counting which word each pressed; these took nine in ten
of them to the answer, and a word that replaces one is put to the same test. A
label is short, because five share a 320px bar and five a 360px row. **An
entry's `asks` is the question it answers, in the asker's voice**: the one line
it is offered with everywhere, so it holds no figure and no term the asker would
have to know first.

**Every destination is a word, and nothing is folded behind a `☰`.** On a wide
screen the bar is one sticky row of words, each a labelled button over its
answers with their questions and figures. Below 960px the same five are a tab
bar fixed to the bottom, an icon above each word, and the top bar scrolls away
with «Всичко», the way to `/vsichko/`. Under the bar on both is the row of the
tab's answers, sticky, on every page a word leads to. A phone's row leaves out
the entries marked `wide`, and there the page's own entry is marked, if it has
one. The current entry is a filled shape and carries `aria-current`, and every
target is at least 44×44 CSS px. `--masthead-h` is what stays stuck at the top
and `--tabbar-h` what the tab bar takes at the bottom; `SiteHeader.svelte` sets
the one and states the other, and says why nothing sticks once it would take
more than a fifth of the window.

**The mark follows the whole address**, anchor included: `/#q-rent-h` is «Наем»
under «Имоти», though the page is the calculator's, or a reader who tapped one
word would find another one lit.

**An address that names an answer lands on it** (`fragment.js`), on a page that
is drawn twice and grows as it is. The id goes on a section, on a note in a
fold, which is opened, or on the page's own switch: a `button[aria-pressed]`, a
checkbox or a radio, which is pressed. A tick is not what the reader came to
see: its page stays at the top, where the answer names what was pressed.
Elsewhere the reader is held on the place while the page settles and let go at
the first wheel, touch, press or key. A page does nothing but call
`landOnFragment` once it is live. A press on a button with an id writes the id
into the address, so the menu's mark follows the switch as the switch follows
the menu.

### The footer is a table of labelled groups, then an imprint

Thirty links in one undifferentiated row is a list of thirty things to read. An
answer of this site, a legal document and an address on somebody else's service
are three kinds of destination, so each gets a labelled row. Under 960px the
menu's own rows are not drawn, because the menu is under the thumb: a phone gets
the way to `/vsichko/`, which that page alone leaves out, the documents, the
project and the imprint.
`SiteFooter.svelte` carries why the label column takes the register it does, why
the three `nav` landmarks are unchanged, and what happens to the grid below
560px.

## The five-layer split

`site/AGENTS.md` §"The five layers — which one a change belongs in" is the
table: which layer a change belongs in, what tests it, and where new arithmetic
goes. It is the operative copy and this file does not keep a second one.

What that table cannot carry is why the split is shaped this way, which is the
section below.

### A correct formula fed the wrong number

This is the class of bug the pipeline gates structurally cannot see, because
everything they check is already correct on disk. What is left is _which_
correct number reaches which correct formula.

The layers exist to make a wrong wiring **impossible to express** rather than
merely testable — `savingsSince2020` takes the categories rather than a rate, so
the user's basket rate cannot be substituted; `headlineRate` takes only the
headline payload, so it cannot become Σ(w·r). A formula is only as correct as
its arguments, and a wrong argument is invisible to a test of the formula.

Two shipped defects are what the rule is made of, and neither is deducible from
the layer table:

- **A label belongs to the field it labels, not to the nearest payload.** The
  basket's "1 year ago" option is dated from `categories[].ref_period`, beside
  the `annual_rate_pct` that `rateFor(c, "y1")` returns verbatim — never from
  `hicp_headline.json`, whose month Eurostat's flash release puts two weeks
  ahead of the divisions. Taken from the headline it reads "2025.07 → 2026.07"
  over thirteen June rates: every figure Eurostat's own, and the sentence over
  them false.
- **A figure and its label have to be about the same PLACE, and one page holding
  two is how they stop being.** `/how/` is the country's and pins a reference
  град; `/` follows the reader's. Read off the reference city, the housing card
  would print София's rise beside Варна's €/m², under Варна's name, with every
  number real. `view/country.js#cityTrend` is the one selection both surfaces
  call, and it takes the code as an argument so a caller has to say which city
  it means.

Both exist only as a string on a screen, which is why the render suites assert
the rendered text against the payload the page fetched.

## Boot path

1. `npm run dev` (or `npm run preview` against a `dist/`) starts Vite, which
   serves everything from `site/`.
2. `src/main.js` imports `tokens.css` and calls `fetchPayloads()`, which is
   `loadSoon()` from `$lib/data.js` for the calculator's route. The prerendered
   page stays on screen meanwhile; once the payloads resolve, `swap.js`
   empties `#app` and mounts `App.svelte` with them in one task, so nothing a
   reader can see moves when the figures arrive. Whatever they did meanwhile is
   done again on the live page: a note opened, a box filled, a city picked, the
   focus, the line being read. A fold opened again is sent its `toggle` there and
   then, so the tables `/market/` fills late (idle, or opened) have their height
   when that line is put back. **Every entry draws its page through `swapIn`**,
   whether it fetches anything or not. Every other page with payloads gets there
   by `showPage`: without a file it is about (`essential` in `payloads.js`) it
   leaves the served page as it is and asks again once the line is back.
3. `App.svelte` constructs a `Calculator` seeded with them, and its `onMount`
   calls `calc.load(payloads)`, which dates them against the reader's clock.
4. `data.js` does one `fetch('/data/published/<name>.json')` per manifest row;
   failures, and a request still open after `FETCH_TIMEOUT_MS`, become `null` and
   the page renders whatever subset loaded. **One stalled file does not hold the
   page**: with those it is about in hand, it is drawn two seconds after the last
   one came, says which is missing, and draws that one when it comes
   (`arriving.svelte.js`). Four seconds in, `CalcWait` says that the calculator
   is still on its way. The list is `payloads.js#PAYLOADS`, not a copy of it
   (below).
5. `Calculator#load` computes `dataAge` over the route's own manifest rows
   (`payloadsFor(PAGE)`, not the whole manifest — a page is not stale for a
   payload it never reads) and raises the staleness
   banner if **any payload is overdue against its own cadence** — see
   `payloads.js` and `view/freshness.js#payloadStatus`.

## `vite.config.js` — the data middleware

The only reason the same SPA works in dev with no backend. The middleware reads
`../data/published/<file>.json` from disk and serves it at
`GET /data/published/<file>.json`, path-traversal-guarded (it must stay inside
`DATA_DIR`); non-existent files fall through to Vite's 404.

In the production bundle, `scripts/copy-data.mjs` copies the same JSONs into
`dist/data/published/` so the bundle is self-contained.

`cityPagesInDev` answers `/market/<city>/` and `/en/market/<city>/` with the
city template, because in dev nothing has copied it per city yet
(`seo.md` §"A page per city").

`builtData` makes a module out of the committed data whenever a page is
compiled, for a page that states a figure from a payload it does not fetch.
`virtual:release-rows` is `/kalendar/`'s rows (`scripts/release-rows.mjs`): a
date, a figure and a chart from every payload, which would cost a reader about 150 KB
gzipped for one number each. `virtual:newest` is three of the same cards' figures
(`scripts/newest.mjs`), for the line over the calculator that leads there.
`virtual:loan-example` is the average home sold
(`scripts/loan-example.mjs`), one price out of the 23 KB of
`house_market.json`, for the worked example `/credit/` opens on.
`virtual:priced-towns` is the towns with a page of their own
(`scripts/priced-towns.mjs`), so `/salary/`'s map links to none that is not
there. Built in, they are never older than the deploy, and since the prerender
compiles through this file too, the served page and the bundle that replaces it
carry the same ones.

`copyPerModule` (`scripts/copy-per-module.mjs`) gives each module the `COPY`
names it uses, so a page downloads its own words and not every page's. Write
`COPY.name` out: the build stops at any other use, since a name it could not
read would be a blank line on the page.

The config also sets `server.strictPort = true` so dev always lands on
port 5173 (preview uses 4173 by convention), and `server.host = true` (with
`npm run dev` running `vite --host`) so the dev server binds `0.0.0.0` and
is LAN-reachable by default — phones, tablets and a second laptop on the
same network can hit `http://<laptop-lan-ip>:5173/` without any startup
flag. The Vite banner prints the actual LAN URL on startup (Network: …).

## `src/lib/data.js` — the fetch layer

`loadAll(page)` and, for a page being drawn, `loadSoon(page, into)`. Both map
over `payloads.js#payloadsFor(page)` — so the fetch list and the panel's row list
are the same list, and there is no hand-written loader per payload to forget.

**The route argument is required.** More than one page here reads data, and a
loader with no route fetches the whole manifest for all of them: the calculator
downloads the property market's quarterly series and `/market/` downloads the
percentile ladder, neither rendering a figure from it. Defaulting the argument to
"everything" would hide a misspelled route as a slow page rather than an error,
so `payloadsFor` throws on a route no row names.

**A built page has already asked for them.** `prerender.mjs#preloadPayloads`
writes a `<link rel="preload" as="fetch">` per payload of the page's route, last
in its head, and the `fetch` above takes each response over. On a slow phone the
bundle arrives seconds after the HTML, and without the preload the payload
requests start only once it has run, a whole round trip later. Two things keep it
one request rather than two in Safari and Firefox as well as in Chrome: the link
carries no `crossorigin`, and the fetch asks the way such a link does (`no-cors`,
credentials included, no cache mode of its own).

**The address carries a stamp of the contents** (`payloadStamps`), because such a
preload is answered by WebKit from memory with no question to the server,
whatever `_headers` says. Unstamped, a second visit after a refresh draws
yesterday's figures over a page served with today's. The page itself is always
asked for again, so its addresses are always today's. `data.js` reads the
address off the link, by its `data-payload`, which also keeps Cloudflare Pages
from repeating the link as a `Link` header: it does so for a preload with no
attribute of its own, and the data would then go out ahead of the stylesheet.

Three helpers on the same module:

- **`mortgageDefaultRate(mortgage)`** — the rate the calculator starts from:
  `new_business.value_pct` → `outstanding_stock.value_pct` → none, and the page
  asks for the reader's. Returns `{ pct, label, refPeriod }`, all null at the end
  — the period is what dates the rate on screen, so it travels with it rather
  than being looked up again; the label
  drives the provenance caption, because tier 2 answers a _different_ question
  ("what people already repaying average") and must re-caption rather than pass
  for "the rate". The default is the **AAR**, not the APRC.
- **`mortgageAprc(mortgage)`** — the all-in cost of the same new loans (APRC /
  ГПР), or `null`. Rendered as a sub-caption so the cheaper headline is never
  the only number on screen.
- **`mortgageLendingLimits(mortgage, offline)`** — БНБ borrower-based limits
  from `mortgage.json → lending_limits`: `minDownPaymentPct`, `dstiMaxPct`,
  `maturityMaxYears`, `prudentDstiPct` (30, our stricter line),
  `observedDstiPct`. Drives the down payment, the term input's `max` and the
  affordability marker, so a regulatory change is a pipeline table entry rather
  than a code edit. It reads the block it is given: which set binds on the
  reader's date is `view/home.js#mortgageInForce`'s decision, and `offline` is
  the `content.js#HOME.lendingLimits` row `offlineLendingLimits` picked for the
  same date, used when no payload arrived. `lendingLimitsAhead` is the set
  announced and not yet in force, drawn by `lib/LimitsNote.svelte`. **A down
  payment is never printed without the one that replaces it**: every page that
  states the least own money takes the coming share, sum and first day from
  `view/home.js#downPaymentAhead`, which returns nothing from that day on.

The wage comparator reads the chosen област's row out of
`data.regionSalary` through `view/region.js#regionQuarter`, in
`calculator.svelte.js#regionMeanGrossEur`.

**A payload that did not arrive takes its figures off the page, and no typed one
stands in.** A copy of a published figure in `content.js` is wrong from the next
release on and has no date to say so with, and a test that holds the copy to the
payload stops the refresh that moved it. `verify_render_results.mjs` opens `/`
with each file missing in turn.

The percentile ladder takes a **different** level, and the two must not be
crossed: `calculator.svelte.js#ladderAnchorGross` reads НСИ's all-activities
«Общо» row out of `data.sectorSalary` through `view/country.js#nationalQuarter`. The
spread it re-levels is national, so the level has to be
([`sources/eurostat.md`](./sources/eurostat.md) §"Salary distribution"). Both names
state a **mean**: `mirror.js#composeLadder` divides by SES's own mean, and a
median in that position rescales every percentile on the page.

Every fallback chain here is tested in `verify_data_contracts.mjs` — including
that the mortgage fallback **relabels** when it degrades.

## `src/lib/payloads.js` — the manifest

**The one list that answers "which data?".** `loadAll`, the freshness verdict,
the data panel, `/version.json`, the sitemap's `lastmod` and the contract suites
all derive from it, so a payload is added or removed in exactly one place.

It matters that this is one list rather than several, because the six consumers
above answer subtly different questions from it and a second copy drifts towards
whichever of them nobody is looking at.

Each row carries what the payload cannot say about itself:

| Field                       | What it is                                                                                                |
| --------------------------- | --------------------------------------------------------------------------------------------------------- |
| `key`                       | the property in the `loadAll()` result — components read `data.<key>`                                     |
| `file`                      | the published stem, `data/published/<file>.json`                                                          |
| `pages`                     | the routes that render a figure from it, and the filter `loadAll` applies                                 |
| `essential`                 | optional: those of `pages` that are about this file and keep their served copy when it does not come      |
| `cadenceDays`               | the upstream's release rhythm. Past it a payload is _due_; past 1.5× it is _overdue_ and the banner fires |
| `alertDays`                 | optional: the age past which the Monday check asks the owner for a refresh no job can do                  |
| `lapsesAfter(payload)`      | optional: the last day the payload's own figures apply on. Past it the row is overdue whatever its age    |
| `name` / `feeds`            | the panel's row label, and what this payload produces **on the page**                                     |
| `refPeriod(payload)`        | where this payload keeps the period its figures describe                                                  |
| `refPeriodsBeside(payload)` | every other period in the payload, each with its own label                                                |

Everything else the panel shows — `as_of`, `source`, `source_url` — is read from
the envelope, because the payload already states it and a second copy could drift.

**`refPeriodsBeside` names a period only where it differs from the row's own**,
and **`salary_dist`'s `cadenceDays` is the SES cycle rather than a quarter** —
`payloads.js` carries both arguments on the rows they belong to, including why a
banner that fires when nothing is wrong is worse than no banner. What the doc
adds is where the ladder's second period comes from: a ladder whose _shape_ is a
Eurostat SES wave and whose _level_ is a recent НСИ quarter is composed in the
browser, so the two are dated on the two clocks they actually follow
([`legal.md`](./legal.md) §НСИ is why neither file may carry the other's figure).

**A row is not a consumer.** The panel renders every payload, so "is it used?"
is trivially true for anything in the manifest. `verify_data_contracts.mjs`
therefore searches for `data.<key>` in the SPA _excluding_ `payloads.js` and
`DataPanel.svelte`: a payload must feed a figure, not just a dated row in the
freshness table.

**Every page of figures carries the freshness verdict, and only the calculator
has a panel under it.** `DataBanner` counts the overdue payloads beside the
calculator, over a disclosure listing every one of them with its own date, so a
reader who wants to know which opens it. The other pages have no panel, so they
carry `DataLate`, which NAMES the late payloads with their own ages: a warning
that something here is overdue with no way to find out what is a warning a
reader can do nothing with.

Both compute the verdict in `onMount` and never from the prerender prop, for the
reason `calculator.svelte.js`'s constructor gives: it is a function of the clock,
and a page stamped fresh at build time goes on saying so for as long as it is
served. On `/market/` and the city pages the band sits under the answer rather
than above the page, because on a phone a band above it pushes part of the
answer off the first screen.

**`pages` is what stops the manifest costing every reader every payload**, and
the route it names has to be the one the panel is dated from. `view/freshness.js#dataAge`
calls a row it holds no payload for `absent`, and `absent` is what the "some
data is missing" state renders from — so fetching one route's share while
handing the panel the whole list turns every unfetched payload into a standing
warning about an upstream that never failed. `payloadsFor` is the single way to
ask, and a contract test holds the two calls in `calculator.svelte.js` to the
same route.

## `src/lib/mirror.js` — the formulas

The only file with domain logic. Every function takes its inputs explicitly, and
no function closes over hardcoded data — which is what makes each one reachable
from a test with the arguments the bug needs.

Four conventions, and each is a wrong number if broken:

- Real change is `(1+r) / (1+π) − 1`, **never** subtraction.
- A multi-year rate is `idx[now] / idx[year] − 1`, **never** subtraction.
- Two-decimal display rounding, full precision internally.
- **`latest_index` and `index_by_year` share the base `index_base_year` names**,
  or on an item row the `index_reference_period` it names instead,
  because `rateFor` divides one by the other. The `y1` path returns the verbatim
  `annual_rate_pct`, which is base-invariant and so cannot reveal a base bug —
  always check a since-year number too.

One refusal is worth knowing before adding a function here: `meanRungPosition`
takes no anchor, so it cannot be handed a sector average and asked for the
sector percentile nobody publishes. The wiring layer does the same — `view/results.js#headlineRate`
refuses `categories`, so it cannot become Σ(w·r). Where a wrong call would be a
wrong number, the parameter list is the guard.

`payroll.json` is the only copy of BG payroll law the site has, so **a law change
is a pipeline table edit and a re-run**. `payrollParams` answers null without the
file, and for a set short of any part, and every view answers nothing for null: a
table typed here would print a believable net beside a band that says the figures
never arrived.

**Which of the payload's sets applies is decided by the reader's date, once.**
`view/payroll.js#payrollShown(payload, today)` is the set the pages compute
with: the one in force, and from `SHOWN_AHEAD_DAYS` before its day the printed
`next`, because after the budget act is out the pay people ask about is
January's. `payrollInForce` under it goes by the calendar to the day, applies a
`scheduled_changes` row, and is asked alone only about a dated question: what a
December payslip follows.
`Calculator#payrollNow` is the only payroll object a formula is handed;
`verify_wiring.mjs` holds that no `$derived` reads `data.payroll` past it.
`today` is `view/freshness.js#sofiaDay(Date.now())`, and empty at build, which
goes by the day it runs on (`freshness.js#lawDay`; `seo.md` §"The rule" says why).
`payrollNotice` is the other half, drawn by `lib/PayrollNote.svelte`: `lag`, when
the newest set is for an earlier year than the calendar's, under every payroll
figure, and `ahead`, the shown set's first day while it has not come. **A page on
a set that has not started says from which day, once, beside its answer**
(`COPY.lawFrom`), on the served page too, where «Сумите важат от 1 януари 2027 г.»
stays true for a reader who opens it later; `labelFrom` puts the day after a
label that stands alone. The line goes at midnight in Sofia.
`/market/` converts НСИ's published quarter with the payload's own set and
does not move on the reader's date, because that wage is a past quarter's.

[`math.md`](./math.md) is the provenance contract for every formula here,
including why `officialInflation` is not the headline rate. Which suite a change belongs in is
[`testing-strategy.md`](./testing-strategy.md); the standard it has to meet is
to break the function on purpose and watch the test go red.

## `src/lib/plot.js` — where a mark goes

Pure geometry, a sibling of `mirror.js` rather than part of it: give it numbers
and a box and it says where the marks go. Nothing in it knows about property,
wages or inflation, which is the line between the two files.

| Export                     | What it answers                                                             |
| -------------------------- | --------------------------------------------------------------------------- |
| `span` · `plotY` · `plotX` | a scale's range; a value's y in a box `h` tall; a point's x in one `w` wide |
| `columnX` · `columnW`      | a column's slot and its width, floored so a long series still draws         |
| `tickAt`                   | a tick's height as a PERCENTAGE of the plot                                 |
| `niceTicks`                | an axis that ends on round numbers, and the values to label along it        |
| `yearTicks`                | which years to mark on a time axis, and where each sits                     |
| `pathOf`                   | a series as an SVG path                                                     |
| `naturalCuts` · `shadeOf`  | where a map's shades change, on round numbers; which shade a value takes    |

**Not a component, and the rule is why.** A component may keep display-shape
helpers that cannot produce a wrong number on their own; axis labels are digits
a reader reads and `niceTicks` decides them. Tested by `verify_plot.mjs`.

**A chart answers a pointer, a finger and the arrow keys.** `readout.js` is a
Svelte action on a `.plot` that finds the point being asked for, with the same
arithmetic this module places the marks with (`pick`, `placeOf`, held to it by
`verify_plot.mjs`). A finger drawn across a plot walks along its points and one
drawn up or down it scrolls the page (`chart.css`'s `touch-action`).

- **A series is read in the line over its plot.** `Plot.svelte` draws it between
  the title and the plot, in the served page too, so it says the newest point to
  a reader with no script: the period, the value, the year before. A page gives
  it `n`, `read(i)` and the plot's parts as children:

  ```svelte
  <Plot n={points.length} read={(i) => readingAt(i, { lines, axis, show, lang: $lang })}>
    …the axis, the svg.pane, the years…
  </Plot>
  ```

  `view/reading.js#readingAt` writes the reading, with a name and a stroke for
  each of several lines, which is the only key they have. Every part keeps room
  for its longest text, so the line never changes height
  (`verify_render_layout.mjs` §"reading a chart moves nothing"), and a screen
  reader hears it only when the reader moves it. With `what` the line is the
  block's big figure (`Reading.svelte`): the chart's newest point, which follows
  the finger, so a card on `/kalendar/` or a section of `/market/` prints its
  number once and a sentence repeating it is one too many. `told` is a sentence
  about the newest point, and gives its place to the year before while another
  point is read.

- **A ranking is read in a box over it**, under the row the finger is on, since a
  line at the top of 27 rows is not read with the tenth. `/evropa/`'s rows are
  read down rather than across, focus opens on the row the page is about
  (`start`), and nothing of the box is in the served HTML: every figure in it is a
  row of the table under the chart. The two pay curves sampled in euros keep the
  box too, pass each point's place (`places`) and are read by `nearest`, with hit
  bands from `bandsOf`; on `/how/` those two take a `read` hint and a numbers
  table, and the calculator, which prints no table under them, passes none.

**Every function takes its box**, because the pages do not share one:
`/market/` draws its long comparisons taller than the rest. `Market.svelte`
binds them to its own width and usual height in six lines, so a call site names
a height only where it differs. A plot over time is drawn about half as tall as
it is wide, by the height of its `viewBox` and never by `preserveAspectRatio`,
which would stretch the dots with it. The module's header carries the rest.

## `src/lib/view/` — the derived values

Every number the components render, as a pure function. This is the layer between
"what is the arithmetic" and "where does it go on the page", and its functions
are shaped to make a wrong wiring _unexpressible_:

- `savingsSince2020(cash, headline, categories)` takes the **categories**, not a rate, so
  no caller can hand it the user's own basket rate.
- `headlineRate(payload)` takes **only** `hicp_headline.json`, so it cannot be
  handed `categories` and quietly become Σ(w·r) — a different number.
- `mortgagePanel({…})` reads the down payment, the maturity cap and both DSTI
  figures out of the published `lending_limits` rather than accepting them, so a
  caller cannot quote a 0%-down loan or adopt the regulator's 50% ceiling in
  place of our 30% line.

### `src/lib/view/` — one module per subject

**One module per subject, one suite per module, same stem.** `view/home.js` is
what `verify_view_home.mjs` tests, `view/market.js` is what
`verify_view_market.mjs` tests, and so on for every one of them.
`verify_docs_map.mjs` §"every view/ module is paired with the suite of the same stem"
holds the pairing in both directions, so neither half can be added alone.

| Module         | What it answers                                                                                  | Its suite                   |
| -------------- | ------------------------------------------------------------------------------------------------ | --------------------------- |
| `freshness.js` | Are the figures on the page still current?                                                       | `verify_view_freshness.mjs` |
| `basket.js`    | Which published divisions do the sliders start from, and where does a row verify?                | `verify_view_basket.mjs`    |
| `region.js`    | Which област did the reader pick, and what is published about it?                                | `verify_view_region.mjs`    |
| `results.js`   | What does the results card claim about their year?                                               | `verify_view_results.mjs`   |
| `spend.js`     | How much of their money is the price rise charged against?                                       | `verify_view_spend.mjs`     |
| `home.js`      | What does a home cost the reader buying one?                                                     | `verify_view_home.mjs`      |
| `payroll.js`   | Where does a household's pay stand once it has been taxed?                                       | `verify_view_payroll.mjs`   |
| `employer.js`  | What does the job cost, and how much of that never arrives?                                      | `verify_view_employer.mjs`  |
| `country.js`   | What does `/how/` render with nobody in it?                                                      | `verify_view_country.mjs`   |
| `share.js`     | What leaves the page when a reader shares it?                                                    | `verify_view_share.mjs`     |
| `sheet.js`     | What is on the sheet a reader keeps, and what may a page send?                                   | `verify_view_sheet.mjs`     |
| `market.js`    | Which published field feeds which figure on `/market/`?                                          | `verify_view_market.mjs`    |
| `flags.js`     | Which of Eurostat's marks does a page have to explain?                                           | `verify_view_flags.mjs`     |
| `city.js`      | Which published field feeds which figure on a city's page, `/market/<city>/`?                    | `verify_view_city.mjs`      |
| `map.js`       | Which figure does a map paint on each област, and whose is it?                                   | `verify_view_map.mjs`       |
| `squares.js`   | How many square metres does a sum buy in every city?                                             | `verify_view_squares.mjs`   |
| `credit.js`    | Which published field feeds which figure on `/credit/`?                                          | `verify_view_credit.mjs`    |
| `loan.js`      | What does a loan on the reader's own terms cost them?                                            | `verify_view_loan.mjs`      |
| `lending.js`   | Which bank printed a new loan's newest rate, and is it the one named?                            | `verify_view_lending.mjs`   |
| `salary.js`    | Which day's law is each figure on `/salary/` under, and which act says so?                       | `verify_view_salary.mjs`    |
| `benefits.js`  | Under which law and over which months is each benefit worked out?                                | `verify_view_benefits.mjs`  |
| `deal.js`      | What does a property deal cost each side, under the law of the day it is signed?                 | `verify_view_deal.mjs`      |
| `rentbuy.js`   | What does a household have after so many years of renting, and of buying?                        | `verify_view_rentbuy.mjs`   |
| `taxback.js`   | What does a parent get back, and can the year before still be claimed?                           | `verify_view_taxback.mjs`   |
| `contracts.js` | What is left of one amount under each kind of contract, on the reader's day?                     | `verify_view_contracts.mjs` |
| `prices.js`    | Which published field feeds which figure on `/ceni/`?                                            | `verify_view_prices.mjs`    |
| `europe.js`    | Where does Bulgaria stand among the 27, and does it agree with the site's own?                   | `verify_view_europe.mjs`    |
| `oldmoney.js`  | What is a sum from an earlier year worth today, by which two readings?                           | `verify_view_oldmoney.mjs`  |
| `nav.js`       | Which live figure may a menu entry quote, and from which publisher and period?                   | `verify_view_nav.mjs`       |
| `board.js`     | Which new figures get a card on `/kalendar/`, and what is each read against?                     | `verify_view_board.mjs`     |
| `card.js`      | What is on one published figure's card, wherever it is shown or sent?                            | `verify_view_card.mjs`      |
| `housing.js`   | Which figure of what homes cost gets a card on `/kalendar/` or `/market/`?                       | `verify_view_housing.mjs`   |
| `releases.js`  | Which page and figure does each payload lead with, and which window is its next due in?          | `verify_view_releases.mjs`  |
| `calendar.js`  | What is newest on `/kalendar/`, what comes next, and how is each said on the reader's day?       | `verify_view_calendar.mjs`  |
| `reading.js`   | What does the line over a chart say at a point, and what was it a year before?                   | `verify_view_reading.mjs`   |
| `visits.js`    | Which day is the big number, which days are drawn, and what may an incomplete one not claim?     | `verify_view_visits.mjs`    |
| `feed.js`      | What does a feed reader get told about each payload's latest release?                            | `verify_view_feed.mjs`      |

What the pairing buys is not tidiness. It makes _where is the test for this
function_ answerable from the filename, and it makes moving a function between
modules force its test to move — which is the rule
[`AGENTS.md`](../AGENTS.md) §Tests states and which nothing else enforces.
**A module whose sentence in that table needs an "and" is two modules**, the
same standard [`testing-strategy.md`](./testing-strategy.md) §"When one suite
file has become two" applies to the suites.

Some exports are exercised by more than one suite and that is not a boundary
failure: `region.js#regionQuarter` is `verify_view_region.mjs`'s subject and
`verify_view_country.mjs` and `verify_view_payroll.mjs` call it to build a
fixture, and `results.js#headlineRate` is `verify_view_results.mjs`'s subject
and `verify_view_spend.mjs`'s cross-check. The rule is that each export has one
module and one suite that OWNS it, never that no other suite may call it.

Imports between the modules run one way — `country.js` reads `region.js` and
`payroll.js`, `spend.js` reads `results.js`, `deal.js`, `credit.js` and `loan.js`
read `home.js` for the БНБ limits a loan is bound by, `rentbuy.js` reads those
three and `market.js` for the loan, the costs and the past, `nav.js` reads the
subjects whose figure it quotes, `board.js` reads the subjects whose figure it
draws, `releases.js` reads those, `board.js` and `nav.js`, and nothing reads
`releases.js`. `lending.js` reads none and is read where the payloads are
(`data.js`, `read-payloads.mjs`), so every module is handed the same newest
month of a loan's rate. `calendar.js` reads none of them, because it is the one
`/kalendar/` ships and they are what it leaves at build time. `reading.js` reads
it for how a period is written, and `country.js` reads `reading.js`
for the year before and the breaks. `card.js` reads `calendar.js` alone, and
every subject with a figure to send reads `card.js`: a page's own cards are
beside the rest of its module, because `board.js` has all of them and would
bring every page's words to each. `feed.js`
reads `calendar.js` and `share.js`, and only the build reads it. **A
cycle appearing here is the split telling you two subjects are one**, and the
fix is to move the shared thing into whichever subject the tests already treat
as its owner, never to break the cycle with a third module.

### No re-export barrel, and the reason is measured

A barrel at `src/lib/view.js` re-exporting every subject would have cost nothing
visible: every import site would read the same. It is not there for two reasons.

**A barrel makes the reach invisible.** With one specifier for every export, a
component reaching across four subjects looks exactly like one reaching into
one. `import { mortgagePanel } from "$lib/view/home.js"` says which subject the
file is in, and an import block with five of them says the component is doing
five things.

**And a barrel hands back the whole bundle saving.** Rollup resolves a re-export
module into one chunk every entry reaches, so `/market/` would download the
payroll panels, the mortgage panel and the share payload to render a page that
calls none of them. Split with no barrel, each entry carries the modules it
reaches; `npm run build:release` over both shapes measures it.

**It is still a by-product and not the goal.** A subject boundary moved to shave
bytes is a boundary that will not survive its first real edit; if a future
Rollup chunks this differently the split stands on the paragraph above it.

| Function                                       | Returns                                                                                                                             | The wrong number it prevents                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `officialBasketWeights(categories)`            | the slider seed, **unrounded**                                                                                                      | rounding makes the default basket sum to 97 and puts a third figure on screen                                                                                                                                                                                                                                                                                        |
| `dataAge(parts, manifest, now)`                | `{rows, oldestAsOf, newestAsOf, daysOld, stale, overdue, missing}`                                                                  | measuring from the _newest_ payload lets one fresh file hide every stale one                                                                                                                                                                                                                                                                                         |
| `headlineRate(payload)`                        | Eurostat's all-items rate, verbatim                                                                                                 | the strip rendering our Σ(w·r) reconstruction instead of the official figure                                                                                                                                                                                                                                                                                         |
| `pctAhead(rank)`                               | display position, 1–99, from the bottom                                                                                             | "top 63%" for a below-median income                                                                                                                                                                                                                                                                                                                                  |
| `savingsSince2020(cash, headline, categories)` | `{valueToday, eaten, cumulativePct, basis}`                                                                                         | deflating by the 12-month rate instead of the rise since 2020, or showing our reconstruction from the divisions under a sentence naming Eurostat                                                                                                                                                                                                                     |
| `housingCarveOut({…})`                         | `{housingCost, spendable}`: take-home less the rent                                                                                 | the per-division € column ignoring the rent, or losing a payment on a home nobody has bought                                                                                                                                                                                                                                                                         |
| `basketBudget({…})`                            | `{entered, spendBase, leftover, over, …}`                                                                                           | **a basket rescaled up to the whole salary** — thirteen euro figures nobody typed, and a headline charged on money nobody spends                                                                                                                                                                                                                                     |
| `clampSpendShare(pct)`                         | the stated spend share, 0–100                                                                                                       | an unreadable answer read as "spends nothing", emptying every € figure on the page                                                                                                                                                                                                                                                                                   |
| `exposedSpend({…})`                            | €/month the price rise is charged on                                                                                                | "what the same life costs" billed against money that was never spent                                                                                                                                                                                                                                                                                                 |
| `leftoverIfHeldAsCash({…})`                    | `{ratePct, total, valueThen, eaten}`                                                                                                | the unplaced money deflated by the reader's own basket rate instead of the general price level                                                                                                                                                                                                                                                                       |
| `homePriceFor({…})`                            | the price the mortgage math runs on                                                                                                 | a typed asking price being ignored, or a €0 home in manual mode                                                                                                                                                                                                                                                                                                      |
| `clampTerm(years, limits)`                     | term, capped at the БНБ maturity ceiling                                                                                            | quoting a 40-year mortgage no BG bank can originate                                                                                                                                                                                                                                                                                                                  |
| `termIsUsable(years)`                          | whether a payment can be quoted over this term                                                                                      | an emptied box priced as an infinite payment, or «-5» as a negative one that sits under the 30% line                                                                                                                                                                                                                                                                 |
| `mortgagePanel({…})`                           | the whole home row                                                                                                                  | **the APRC amortised as if it were the interest rate**                                                                                                                                                                                                                                                                                                               |
| `sectorComparison({…})`                        | the chosen activity's published average, its gross and net, and one gap per earner                                                  | the country's by-activity average being drawn as if it were the reader's own област's, or a gap computed against a gross while the reader's figure is net                                                                                                                                                                                                            |
| `sectorOptions(payload, hints)`                | the picker's rows, in НСИ's classification order, each leading with the everyday words for the work and ending with НСИ's own label | «Общо» offered as somebody's industry — the all-activities row is what the sections are read _against_, and in a list headed «Твоят сектор» it collects every reader who cannot find their own line. Sorting by wage is the second one: a league table is a claim the ordering makes on its own. The third is our words _replacing_ НСИ's rather than preceding them |
| `verifyUrl(row, anchor)`                       | the link target for one row                                                                                                         | linking to the index cube while showing a rate                                                                                                                                                                                                                                                                                                                       |
| `fastestRisingDivision(categories)`            | the highest-rate division                                                                                                           | advertising the _slowest_-rising division as the fastest                                                                                                                                                                                                                                                                                                             |
| `anchorYears(categories)`                      | the year anchors the dropdown offers, 2020 on, newest first                                                                         | an anchor a GROUP's history cannot reach — the detailed mode divides by that group's own index, so a short one renders `undefined` as a percentage                                                                                                                                                                                                                   |
| `euroWindow(categories)`                       | the two months the since-the-euro figure is read at, or null                                                                        | «от еврото насам» over a figure with no months beside it, which a reader takes for a year; or the option offered where one group has no December to divide by                                                                                                                                                                                                        |
| `shortWindows(euro, anchor)`                   | which of the twelve months and the euro window the select lists                                                                     | the same two months offered under two names, in the one release where they are                                                                                                                                                                                                                                                                                       |
| `anchorKind(anchor)`                           | `y1`, `euro` or `year`: which words name the window                                                                                 | the months since December 2025 labelled «от 2025 насам»                                                                                                                                                                                                                                                                                                              |
| `rankedSplit(ranked, limit, over)`             | the rows the ranked list draws **plus the folded groups' sum**, in whole euros that add up                                          | a column that stops short of the amount it is read under                                                                                                                                                                                                                                                                                                             |
| `averageRate({…})`                             | `{pct, url}`: Eurostat's all-items figure for the window                                                                            | two figures for the country's prices on two pages                                                                                                                                                                                                                                                                                                                    |
| `basketVerdict({…})`                           | `dearer`, `cheaper` or `close`                                                                                                      | «повече от средната» over two figures that print alike, or a basket blamed for Eurostat's January re-weighting                                                                                                                                                                                                                                                       |
| `moveShare({…})`                               | the thirteen shares after one is moved                                                                                              | a rail at its end beside another number than the one dragged to                                                                                                                                                                                                                                                                                                      |
| `pocketVerdictState(raise, pocket)`            | which of the seven pocket verdicts a raise lands in                                                                                 | a raise that moved nothing being given a direction                                                                                                                                                                                                                                                                                                                   |
| `sharePayload({…})`                            | the closed set of fields a share surface may carry                                                                                  | **a € figure beside the percentage, which inverts to the salary**                                                                                                                                                                                                                                                                                                    |
| `barCeiling({…})`                              | the value both comparison bars are drawn against                                                                                    | the picture a reader sends showing a different comparison from the screen it came from                                                                                                                                                                                                                                                                               |

### Three of these are boundaries, not conveniences

Three `view/` functions are load-bearing in a way the table above cannot show,
and each carries its argument, its measurements and the defect it prevents in
the module that owns it:

| Boundary                                                                                                                                                                                                                                    | Reasoning in    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| **`mortgagePanel` amortises the AAR, never the APRC.** APRC is for comparing, AAR is for computing                                                                                                                                          | `view/home.js`  |
| **`sharePayload` takes no salary at all**, because `salary × π/(100+π)` inverts exactly. Check a new share surface against the inversion rather than against the presence of a euro sign — the dangerous fields are the ones that look safe | `view/share.js` |
| **`basketBudget` decides what the € column is a share of**, and the two entry modes measure the remainder differently on purpose: euro mode measures it, share mode has the reader state it, and only one is ever live                      | `view/spend.js` |

`SHARE_FIELDS` is the closed list of what may cross onto a share surface, so
adding a figure to a card means adding it there first — which is where the
argument happens. What the unplaced money _is_ — savings, help sent home — is
not ours to say: P5 puts the assumption on the line beneath, and P6 and §7a
close "save it" and "invest it".

## The basket interface

**The default basket is the official one, so the answer card may not compare
until the reader has described something.** `calculator.svelte.js#basketIsOwn`
is that state, and it gates the rate's «твоята», the reader's own bar, the
verdict under the two and `view/share.js#sharePayload`'s `ownBasket`. Ungated,
the card prints one number under two labels and calls the result a finding about
the reader. The note that names the basket instead carries the route to it.
`verify_render_results.mjs` §"the rate says whose basket it is" walks the
transition from both ends.

**Nothing about the classification is hardcoded in the front end.** The basket
iterates the published payload — divisions and their groups, labels, codes and
within-division shares — so an upstream reclassification reaches the page as
soon as the pipeline publishes it. A literal list would pin the basket's length
here rather than at Eurostat, and `verify_wiring.mjs` fails on one.

**The ready-made baskets come first, and on a phone they are the whole step.**
Thirteen rails are work and one tap is a start, so a tap has to be enough: «Кое е
най-близо до теб?», five chips, and the answer has moved. On one column the rows
wait behind the button under them (`BasketEditor.svelte`). They open by
themselves for a basket only they can show, one the reader moved or typed in
euro, and for anybody sent to a row: `fragment.js#unfold` opens what an address,
a rank row or `JumpTo` points into, so a new route into the basket needs nothing
of its own. On a desk they stay open, since they fill a column and the answer is
beside it.

**The rows are introduced with «Или».** Five options with exactly one lit are a
persona picker, and rows directly under one read as what the choice produced:
they carry a name, a rate, a share and a €/month, the same anatomy as the ranked
groups in the answer card. A user read them so and reported that the calculator
could not hold a man who drives to work _and_ feeds a family. «Или сметни с
твоите разходи» says the rows are the other way to answer, and the reader's own.

Three things follow, each with a test in `verify_render_basket.mjs`:

- **A chip names a basket, never the reader.** «с кола всеки ден», not «карам
  кола всеки ден». `verify_copy.mjs` holds the first-person markers, in both
  alphabets — note that `\b` is ASCII-only in JavaScript, so the BG side
  delimits with lookarounds or matches nothing at all.
- **The loaded chip is marked, not crowned.** A solid `--ink` fill is the
  strongest "this is the answer" signal the app has, and a basket somebody can
  drag away from in one gesture does not get it.
- **A slider row has to read as a control before it is touched**, against the
  app's own bar charts: a groove rather than a bar, an 18px handle with a grip
  rather than a dot, 24px of hit area, and a row-level focus mark. From 1024px a
  row is one line, name, rail and figures, so its hit areas are held to the
  row's own pitch: a 44px one would lie over the row above. None of it
  is motion — `tokens.css` drops every transition under
  `prefers-reduced-motion`, so an affordance that animates does not reach that
  reader, and the render suite opens a reduced-motion page to prove this one
  does.

**There is no mechanism for combining two ready-made baskets**, and the request
for one is the failure above arriving as a feature. Four of the five are
invented (`content.js`), so averaging two of them yields a third with less basis
than either, published in the same voice as a Eurostat figure — P3 and P7 in one
move. A reader who wants to mix two baskets has understood that his life is a
mixture, which is what the sliders are for.

Eurostat publishes four levels of ECOICOP. We expose **two**:

| Level             | Codes for BG | Exposed?                    | Why                                                                                                                                                                                                                          |
| ----------------- | ------------ | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Division (`CP07`) | 13           | Always                      | Thirteen rows is already at the edge of what someone will read                                                                                                                                                               |
| Group (`CP072`)   | 46           | Behind _"show more detail"_ | This is where the decisions people make live: car vs tickets, rent vs electricity, medicines vs hospital care. 46 rows at once is a spreadsheet; 3–8 rows inside one division you chose to open is a question you can answer |
| Class (`CP0722`)  | ~90+         | No                          | Below the resolution of anyone's memory of their own budget                                                                                                                                                                  |

**Progressive disclosure with one rule that makes it trustworthy: opening a
division changes nothing.** An untouched division keeps its own published rate;
only editing a group inside it switches to the user's split. Recombining a
division's groups at Eurostat's own shares gives a slightly _different_ number
than the published division rate, so "untouched" has to mean the published rate
or the act of looking would move the answer. `mirror.js#divisionRate` encodes
it. The first edit materialises the split from Eurostat's own within-division
shares (`officialSplit`), so the user adjusts away from the national average
rather than from zero, and a `your own split ↺` chip puts it back.

**Two ways in: percentage shares or euros per month.** People know their euros
better than their percentages, so the `€ per month` mode swaps each slider for a
number input and shows a running tally against take-home. Both modes write to the
**same array** and every consumer normalises by Σ, so `setSpendMode` _converts_
rather than resets — flipping the toggle cannot move the user's inflation
number. That property is why the toggle is safe to offer.

**The ranked groups are in euro a month.** The reader's question is where the
money goes, so a row is a group, a bar and «16 €», under one heading that says
what the column is in. A control for the
whole column opens the working on every row at once:

```
Transport & fuel                                      €16  (link)
████████████████████████████████████
now ≈ €147, before ≈ €131, prices +11.0%
```

- **The column adds up to the amount at the top of the card**, whatever is folded
  and with the rent in it, and the sentence over it tells the reader to try
  (`docs/math.md` §"The user's own basket"). `view/results.js#rankedSplit` returns
  the folded groups' sum with the rows, each row rounded so that the whole euros
  add up too, and one group is never folded alone.
- **Five rows, and a control for the rest.** The card has to stay in view beside
  the basket on a desk, so its height is a budget.
- **Groups that got cheaper go negative**, coloured the other way, and say so.

**The source line under the table names only upstreams that put a number on
this page.** A dataset that sounds like it belongs — `ilc_di01`,
`namq_10_lp_ulc`, `prc_hpi_q` — is in no payload and puts no figure on the
screen, and the three that carry the pay ladder, the област wage and the €/m²
(`earn_ses_monthly`, НСИ, имот.bg) are the ones easiest to leave out, because
nothing on the basket table came from them.
Citing a source we do not use breaks the traceability claim from the other
side: the first reader who follows the link finds a dataset with none of our
figures in it. `verify_wiring.mjs` §"the source line names every Eurostat
dataset the page uses, and no others" compares the cited set against the dataset
ids in the provenance fields of every payload `loadAll` actually fetches, **in
both directions**, with a companion for the non-Eurostat upstreams.

**Every row stays verifiable.** Divisions link to their own Eurostat extract;
groups link to _theirs_, because a group inheriting its parent's link would send
the user to a different number than the one on their screen. Each row's tooltip
carries `eurostat_label`, Eurostat's own wording for the code, so our
plain-language name is checkable rather than authoritative. The link draws a chain
link and is named by its group; the code is in its address only, because nobody
remembers a group by «CP07».

**The tooltip is where it goes, and not the row.** Rendered under the name, the
label puts «Housing, water, electricity, gas and other fuels» beneath «Ток,
вода, парно, наеми» for a reader who chose Bulgarian — four lines of a language
they did not ask for, thirteen times over, in the column a 360px phone has least
room for. It belongs on the verify link because that is the row that goes to
Eurostat, and the label is the claim about what the bucket officially is rather
than decoration on our translation. `verify_render_basket.mjs` §"a Bulgarian reader's
basket table is in Bulgarian only" holds both halves — no Latin script in the
visible name, and the official wording still on the link.

**The pipeline drives all of it.** No count, no name, no rate and no sub-group
is written into the SPA — the front end renders `hicp_categories.json`. If
Eurostat reclassifies, the pipeline republishes and the UI follows.

## `src/lib/stores.js` — everything this device is allowed to keep

Five `writable` stores over `localStorage`: `lang`, `theme`, `region`,
`rememberInputs` and `notCounted`. Keys are `vyarno_lang` / `vyarno_theme` /
`vyarno_region` / `vyarno_inputs` / `vyarno_nocount`, which is there only while
the reader has asked not to be counted, plus `vyarno_carry` in the tab's
`sessionStorage`: the snapshot a language switch hands to the other document,
the calculator's only while remember is off, deleted by the page that reads it.
The calculator writes everything typed into `vyarno_inputs`; a page that asks
only for a pay reads and writes only that (`keptPay`, `keepPay`), `/credit/` and
`/sdelka/`, which ask one figure for the household, read the kept pays added up
and on hand and write nothing (`KeptIncome.svelte`), `/honorar/` reads the
first as a gross and writes nothing, and `whenInputsChange`
tells a page alive in another tab, or behind the Back button, that the record
has changed or gone. The results a reader keeps one at a time are a record of
their own, `vyarno_saved`, in `saved.js`, which only the calculators load; the
delete control clears both. `verify_legal.mjs` reads those names, and which
storage each is in, out of the two files and fails when the privacy notice does
not name one of them in both languages.

Three constraints, all argued at length in `stores.js` itself:

- **`lang` ignores `navigator.language`, and `region` has no default at all.**
  A great many people in Bulgaria browse on an English-language device, and a
  preselected София hands a Бургас reader Sofia's wage wearing the appearance of
  a choice they made (P7). `theme` keeps its OS fallback, because
  `prefers-color-scheme` describes the device rather than guessing who is
  holding it.
- **The URL outranks the saved preference, and `/` is the exception** — it is
  the one address that names no language. The way there answers before the
  preference does: back to a page that was left in Bulgarian, or in from a
  Bulgarian page of the site, `/` is Bulgarian whatever is stored. Switching
  language is a _navigation_, not a repaint.
- **Nothing is written until the visitor chooses something**, which is ЗЕТ чл.
  4а, ал. 4, т. 2 rather than taste: the exemption is for storage «изрично
  поискана», and a default nobody asked for is the weakest form of that
  argument. `vyarno_inputs` is the reader themselves, so it is behind a
  switch, off by default, deleted in the same action as switching off, and
  `vyarno_saved` takes a press for each result it holds.
- **`?city=` from a city's page picks the region and is never written.**
  Following a link is not the reader choosing, so it is the store's first value,
  which `persistOnChange` skips; it leaves the address on load, or a reload
  would undo a city the reader picked after it.

## `src/lib/content.js` — copy, presets, defaults

`COPY` is the BG/EN dictionary — **everything JavaScript has to select,
interpolate or hand to an attribute**. Long bilingual prose does not live here;
it is written inline as paired `.l-bg` / `.l-en` spans in the component that
renders it (`site/AGENTS.md` §Copy has the rule and why).

`PRESETS` is four starting baskets, **hand-made and not survey data**, which is
why `presetActive` travels with the number. The fifth chip, `official`, is
Eurostat's: it is read off `hicp_categories.json` and not caveated. `HOME` holds
our own defaults and the БНБ limits by the day each set starts, which
`test_mortgage.py` holds to the pipeline's.

The rule the copy has to keep is to **write for someone who does not know the
vocabulary, and never at the cost of the number** — every term is either
replaced with what it is a share _of_ or explained where it first appears, and a
translated idiom counts as jargon. Nothing may call the pre-filled salary
typical: it is НСИ's average, we publish no national median net wage, and the
word would borrow the ladder's provenance (P7).

Staleness is judged per payload, never against one threshold:
`view/freshness.js#dataAge` measures each against the cadence its own manifest
row declares. One flat threshold cannot serve four release rhythms — 45 days is
late for the monthly HICP release and perfectly normal for a quarterly НСИ
series.

A cadence cannot see a statute expire, because every refresh restamps `as_of`
and the act it carries is the same one. The payroll row's `lapsesAfter` is 31
December of the newest year the payload holds a set for, `next` included, and
`payloadStatus` reports the row overdue from the following day in Sofia with
`lapsedOn` set, which the panel and the late list print as «важеше до» in
place of an age.

## `src/App.svelte` — the composition root

Owns the page's shape and nothing else: the masthead, the one-row data strip,
the pay card and the basket with the answer beside them, the question cards, the
method, the national strip, the other tools, the explainer band and the footer,
plus the two states that replace the calculator entirely. What
is drawn under the strip is there from the first paint, since anything the mount
adds below it moves a reader who is already there. It constructs the
`Calculator`, calls `calc.load()` on mount, and passes it down as one prop.

### `src/lib/calculator.svelte.js` — the state everything reads

Runes are not confined to `.svelte` files, so the whole reactive graph lives in
a `Calculator` class: the `$state` the reader types into, the `$derived` graph
over `data.js` / `mirror.js` / `view/`, the loader and the handlers.

**It exists for testability, by way of prop count.** The inputs card and most of
the result rows read some sixty values out of one graph. While that graph sat in
`App.svelte`'s `<script>`, extracting a row meant threading twenty props into it
and the next row wanted a different twenty. A component now takes one `calc`
prop, and its prop list stops describing the graph's internals.

Three rules it holds, each argued in the file: **nothing computes here** (every
`$derived` is a call into `view/` or `mirror.js` with named arguments),
**nothing picks words here** (the module is language-agnostic), and **every
mutating handler is an arrow-function class field, never a method** — a template
passing a method bare hands over a detached function whose `this` is
`undefined`, which fails silently inside an event handler.

### The components

**Ask, answer, refine.** `PayField` asks one thing. `ResultsCard` answers it, in
the order a person wants it: over what period, how many euro more a month, on
whose pay, what rate that is, which groups weigh most. `InputsCard` (with
`BasketEditor` under it) is where the reader makes it theirs. On a desk the
answer is sticky beside both, because it is what the reader is changing;
on one column the three read ask, answer, basket, with the data strip under the
answer instead of over the calculator. `OtherQuestions` is the last thing in `main`:
a list of links reads as the end of a page, and a card under it is not found.
Where the answer has left the window, `BasketReadout` follows the basket with
its figures.

**Every other question is a card of its own**, in `MoreAnswers`: a raise, a
place on the ladder, savings, rent, a home. Each holds its own box
beside its own answer, and with the box empty it says what is true in general
rather than asking: what a raise has to beat, what the middle pay is, what a
thousand euro left aside has lost. The menus link to them by the headings' ids
(`#q-raise-h` and its four siblings), so the build serves the headings over an
outline, and `main.js` keeps the heading a reader has in front of them where it
was when the cards mount over it. A list of rows waiting on inputs elsewhere on
the page is a form, and nobody fills one to see what it does.

Shared anatomy is in `card.css` (the grid, the cards, the field, the `.vlink`
verify arrow) and `result-row.css` (the row). Both are stylesheets rather than
components because Svelte scopes a component's `<style>` to its own markup and
these rules span three files by construction: `.m-grid > .m-card:first-child >
.field` cannot be written inside any one of them.

Each component carries its own reasoning, and this table is the index rather
than a second copy of it — every measurement, every defect that became a rule,
and every rejected alternative is in the file named on the right, next to the
code it constrains.

| Component             | The constraint that is not obvious from reading it                                                                                                                                       |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NationalStrip`       | A wrapping flex row, never an auto-fit grid, and the charted card renders last in a row of its own. Every card is gated on **its own payload**, never on what the reader typed           |
| `RankedContributions` | Euro a month, and the column adds up to the amount at the top of the card whatever is folded, the rent and the groups left out included                                                  |
| `PercentileRow`       | Ranks nobody who has not typed a salary, and no pension: the ladder is of people in work. See the rule below                                                                             |
| `PayField`            | The heading is the box's label, so the card asks once. The box opens empty (P7), and only a gross is told what it leaves in hand: a pension is typed here too, and has no other side     |
| `EarnerBoxes`         | One income a box, in the pay card and in the home card while no pay is typed. The same state in both, so ids are the only thing that differs                                             |
| `BasketReadout`       | The answer card's euro and rates, not a live region. Beside the card, drawn only once the card's own figure has left the window. One line past a fifth of the window                     |
| `OtherQuestions`      | Out of `nav.js`, with no figure in it, and last in `main`. Served by the build too, so a crawler and a reader without JavaScript get the links                                           |
| `CalcWait`            | What the build serves where the cards will mount: no figure, a window tall, and `PayField`'s question over a box that already takes a pay. `DataBanner` keeps the panel's row to match |
| `ResultsSummary`      | The euro runs on НСИ's average wage until a pay is typed, and says so with the amount (`view/payroll.js#payOrExample`). Every sentence in the second person waits for `earnersDirty`     |
| `MoreAnswers`         | Two stacks and not a grid, so a card that opens pushes only what is under it. `.q-*` names a card, for the suites. Only the card the reader is in is read aloud                          |
| `FieldNote`           | Always in the DOM, with only its sentence coming and going: a live region inserted together with its text is not announced                                                               |
| `JumpTo`              | A sentence that asks for a figure is the route to its box: focus before scroll, so the keyboard rises, and centred, so it clears the sticky bars. Enter in the box goes back to the card |
| `WayBack`             | Under the pay box, the card that sent the reader there, until it is pressed: a phone's number keys may have no Enter, and a second pay is a second box                                   |
| `HomeTerms`           | БНБ's limits today and what changes them, a line each in the same words, then where the price and the rate come from. The working is folded, and the sources and the APRC are not        |
| `PayGauge`            | One drawing of our 30% line, for the rent and for a home's payment. The label is in the flow under the bar, so 200% text has room                                                        |
| `ExampleLine`         | «Пример», what it is an example of and the way to the box, over a figure nobody typed for (`docs/design.md` §"One box asks")                                                             |
| `Unloaded`            | Under a served calculator's boxes: says why nothing answers while `showPage` keeps the served page. The region is empty from the start, so the line is announced when it comes           |
| `PocketRow`           | Seven states, one per verdict; «точно» is bound to a figure printed as 0,0%, and may not be said elsewhere in the dead zone                                                              |
| `HomeHand`            | «Сподели» and «Запази сметката» under the answer: `calc.share` goes, the snapshot is kept, less what is the day's own, so a kept result is known for the one on the screen               |

Three rules cut across all of them, and only these are stated here because no
single component owns one:

**A figure that describes the reader waits until the reader types.** «Изпреварваш
34% от работещите» is a second-person claim about somebody who has entered
nothing, and no caveat rescues it — a visitor on €2,400 has been told something
false about themselves before touching the page. A euro figure is different: it
is arithmetic about prices scaled by a salary, so it may show against an example
as long as the sentence beside it says it is one, whose, and how much. The
example is НСИ's average wage and never a round number of ours (P7).

**Prose may move down a tier; a source caption, an `as_of` and a verify link may
not.** Rows are tiered — the figure and one plain sentence always visible, the
derivation one tap away in a `<details>`, the method and sources at page level.
Most of the small grey text on the card is captions and verify arrows, so
folding "the small grey text" is the obvious density move and it is the one
[`principles.md`](./principles.md) §"Publish the method" forbids: a caption a
reader has to go looking for is degraded as surely as one that was deleted, and
the difference is invisible in a diff that only adds a `<details>`.

**A caveat may not be folded away from a claim that stays visible.** The
converse is fine — `LeftoverRow` puts its projection and the assumption behind
one summary, so neither can be met without the other.

`verify_render_results.mjs` and `verify_render_strip.mjs` hold all three, as
rules over the whole card rather than per row.

### The two charts

The tax wedge is **inline SVG with no library**; the comparison bars are plain
divs with a width, because a bar needs no SVG. **No chart library**, and that is
a standing answer rather than a default: the CSP's origin list is our own origin
and nothing else (`AGENTS.md` §Boundaries), and `package.json` ships none. `plot.js` holds the axis, the ticks and the coordinate mapping — the
arithmetic a component may not keep, because a tick value is digits a reader
reads off an axis. `verify_plot.mjs` is its suite; `WedgeChart.svelte` carries
why each mark is placed where it is.

## Hosting: `public/_headers`

`public/` is copied verbatim into `dist/`, so `_headers` ships with the bundle.
It is the only place in the repo where response headers are declared, and it is
**the deployment contract whoever serves the site**: a host that reads
`_headers` natively applies it as written, and a host that does not needs the
same policy in its own syntax, made from this file. `verify_static_assets.mjs`
pins every directive exactly, so the declaration cannot widen silently. What the
build cannot see is a server whose config has drifted from it — that is
`make headers` (`npm run check:headers`, an origin argument for a staging
deploy), which requests every declared path from the live origin and reads the
headers back.

It sits outside `make check` on purpose: it needs a network and a deployed site,
and a suite that fails when the wifi drops is one people learn to skip. Run it
after a deploy that touched `_headers`, and when a bug report has the shape of a
missing header. Drift there is invisible from inside the repository — the rule
exists, every test passes, the response carries a 200 — so what a reader loses is
only whatever that block carried. It is how `/llms.txt` came to serve its
Cyrillic as `text/plain` with no charset, which a Bulgarian browser decodes as
windows-1251: «Вярно» reaching the reader as «Р’СЏСЂРЅРѕ», with the bytes on
disk correct all along.

Every `.txt` the site serves declares `charset=utf-8` for that reason, and
`verify_static_assets.mjs` holds it as a rule over `public/` rather than a list
of the files, so the next one added is covered without an edit.

`_redirects` is read by the same host and holds one thing: the Latin spellings
of a city a reader types, each sent in one 301 to the page the build makes,
because a city's path is имот.bg's slug and `/market/sofia/` was a 404 beside
`/market/sofiya/`. `verify_static_assets.mjs` holds every target to a built page
and every alias to all four of its addresses; `make headers` asks the live
origin for each.

Every directive is what the app already does rather than a wish, and
`verify_static_assets.mjs` compares each one **exactly** — a substring check
would pass for `connect-src 'self' https://api.example.com`, which is the
precise widening the test refuses.

- **CSP** — `script-src 'self'` with no `'unsafe-inline'`; `connect-src 'self'`
  (our JSON and our own visit counter, nothing else); `font-src 'self'`;
  `img-src 'self' data:`; `frame-ancestors 'none'`; `object-src 'none'`;
  `form-action 'none'`; `base-uri 'self'`. The one relaxation is
  `style-src 'unsafe-inline'`, required because Svelte writes `style="..."`
  attributes throughout the template (bar widths, marker positions, verdict
  colours). It does not admit script. **This is the mechanism that makes the
  published privacy notice true rather than merely intended.**
- **Cache lifetimes** — hashed `/assets/*` and `/fonts/*` immutable for a year;
  `/data/published/*` five minutes with revalidation, because it is the product
  and a refresh has to reach people the day it lands; every HTML entry point
  `max-age=0, must-revalidate`, or a visitor keeps loading a bundle whose hashed
  assets no longer exist. A tab left open and a crawler between two requests hold
  that bundle anyway, so `keep-assets.mjs` carries the files of recent builds
  over on the live build, from the list in `/version.json`.
- **`X-Robots-Tag: noindex` on `/data/published/*`** — belt and braces on
  `robots.txt`'s `Disallow`, which stops a fetch but not indexing from a link.
- **`Permissions-Policy`** denies camera, mic, geolocation, payment and the rest.

**`_headers` reaches files and not the counter's answers**, so
`src/worker/visits.js` sets its own three on every one. `_routes.json` is what
keeps every other address a file: `/api/posetiteli` runs the counter, and
nothing else does ([`visits.md`](./visits.md)).

When the embed cards land, `/embed/*` gets its **own** block with
`frame-ancestors *`. Do not loosen the site-wide rule to make an embed work.

## Source maps stay out of the deploy artefact

For hosting reasons, not licensing ones. `sourcesContent` for every module is
hundreds of kilobytes no visitor's browser asks for, on one small box serving a
mobile-heavy audience. The maps are written (`sourcemap: 'hidden'`) and kept
beside the build in `site/.sourcemaps/` for error reporting;
`scripts/strip-sourcemaps.mjs` moves them out of `dist/` and fails if source
survives there.

Shipping them is a legitimate deploy-size decision someone may take
deliberately. Flipping `sourcemap: true` while debugging and forgetting to
revert is not, and `test_the_deploy_artefact_stays_lean_and_the_licence_is_declared`
catches it.

**Never commit `site/.sourcemaps/`.** It is a large build artefact, regenerated
every build, and `.gitignore` covers it.

## Share previews

**A page unfurls as itself, or it does not unfurl.** A chat app draws a picture
only where `og:image` resolves, and no served page here carries an `<img>` for a
scraper to fall back on, so every content route has a card of its own, once per
language: 1200×630 in `public/`, declared beside `og:url`, `og:type`,
`og:site_name`, `og:locale`, `canonical` and `twitter:card`. A city unfurls as
`/market/`. The pages about the site itself, `/legal/`, `/support/`,
`/vsichko/`, `/kalendar/` and `/posetiteli/`, have none and declare none.

`twitter:card` is the one tag those blocks cannot leave to a fallback: X reads
`og:image`, `og:title` and `og:description` when the `twitter:` twins are
absent, but has no fallback for the card SHAPE, and without it crops a 1200×630
card to a small square.

`scripts/make-cards.mjs` draws them. A card says what its page's own `<h1>`
says, read out of the component: a year the page fills in is left out, and a
heading that explains itself after a colon gives the part before it. Each is an
HTML page in the site's own `tokens.css`, fonts, mark and icons, photographed by
the Chromium the render suite uses. **Run `node scripts/make-cards.mjs` from
`site/` after changing an `<h1>`, a colour, a font or an icon**, and look at
what it drew at 300 px wide, which is how it arrives in a chat. It writes each
entry's `og:image:alt` as well, and draws the two README mastheads and the
Facebook cover in `docs/img/`; the cover is uploaded by hand.

**No card carries a figure or a year.** Preview images are cached hard by every
platform, and a stale figure in a cached card is our credibility, not theirs.

The words are pixels, so each PNG carries its title as a text chunk as well.
`verify_static_assets.mjs` §"every page a stranger is sent unfurls as a card"
reads it, and fails on a content route with no card, on a picture drawn with
other words than the page's heading, on the other language's artwork, and on an
`og:image:alt` that says something the picture does not. A changed colour or
icon it cannot see.

**The name and the address never fuse.** The wordmark is «Вярно», "Vyarno" on an
English page; the domain is `vyarno.bg` and is set apart from it, in Latin.
«Вярно.bg» is neither of the two: read as a name it has a TLD stuck on the end,
and read as an address it is a Cyrillic IDN nobody here registered, so a reader
who types what the artwork shows arrives nowhere. `legal.js` publishes the
correct pairing as the ЗЕТ чл. 4 identity row, «Вярно · vyarno.bg»; the artwork,
`og:site_name` and `og:image:alt` all follow it.

`favicon.svg` is the same mark as the in-app wordmark — a short bar, a tall bar,
one solid rule joining their feet — and is text-free. The Facebook profile
picture is a fourth copy of it that we cannot re-render, so the geometry here
follows that image rather than leading it.

## How a JSON becomes a rendered number

```
data/published/hicp_categories.json          ← published by the pipeline
   │ fetch (data.js#loadAll) — every payload the route names
   ▼
view/results.js decides WHICH number this formula gets
   │ e.g. savingsSince2020 takes the CATEGORIES, not a rate
   ▼
mirror.js#personalInflation(amounts, divisions, splits, anchor, fallback)
   │ reads categories[*].weight_pct and rateFor(c, anchor)
   ▼
the rendered number
```

The mortgage path is the same shape with one extra hazard:
`data.js#mortgageDefaultRate` walks the fallback chain and returns a **label**
with the rate, so tier 2 re-captions the UI and no rate at all asks for the
reader's; `view/home.js#mortgagePanel` then feeds
`annuityPayment` the **AAR and only the AAR**, reads the LTV/DSTI/maturity caps
out of the published `lending_limits`, and cannot be handed the APRC or a 0%
down payment.

## Conventions for anyone touching `site/`

- **All new domain math goes in `mirror.js`**, pure, no closures, no inline
  arithmetic in components.
- **Every visible string is written in both languages**: in `content.js` where
  code selects, interpolates or passes it, and as paired spans in the component
  where it is a paragraph (`site/AGENTS.md` §Copy).
- **A euro amount is `format.js#euro`**, which puts the sign after the figure
  in Bulgarian and before it in English, and `t()` does the same to every
  filled COPY sentence. Fill a template through `t()`, never `.replace()`.
- **No third-party scripts or CDN fetches.** The CSP's origin list is our own
  origin, pinned as a literal by `verify_static_assets.mjs`; assets are
  self-hosted.

## Cross-references

- [`design.md`](./design.md) — the palette, the type scale and the shared stylesheets
- [`architecture.md`](./architecture.md) — where `site/` fits in the system map
- [`math.md`](./math.md) — every published number's provenance
- [`local-development.md`](./local-development.md) — dev, build, preview
