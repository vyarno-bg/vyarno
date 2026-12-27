# Local development

## The short version

```bash
make setup      # the venv, both toolchains, the git hooks — once, after cloning
make check      # everything CI runs, in CI's order
make help       # the rest of the targets
```

No `make` on the machine — Windows, most often? `cd site && npm run check:all`
is the same run. `make check` executes that script rather than a second copy of
the command list, so the two cannot disagree.

`make check` is a convenience over the sections below, not a second source of
truth: every target is the command CI runs, in CI's order. If the two ever
disagree, CI is right. The rest of this page is what those targets do and how
to work when one of them fails.

## What has to be green

| Command | Where | What it holds |
|---|---|---|
| `ruff check . && ruff format --check .` | repo root | Python lint and layout, config in `ruff.toml`. Covers the pipeline, its tests, and the build-time scripts under `site/` |
| `pytest -q` | `pipeline/` | Connectors, transforms, gates, models, and the published-artefact contracts. `-m live` adds the upstream probes; they are excluded by default |
| `npm run lint` | `site/` | ESLint plus a Prettier check |
| `npm run check` | `site/` | svelte-check over `jsconfig.json` |
| `npm run verify:math` | `site/` | The SPA's maths, data contracts, copy rules, contrast and legal wiring |
| `npm run build` | `site/` | The production bundle. `build:release` adds the release-only checks |
| `npm run test:render` | `site/` | The built page, loaded in a browser, one suite after another; `make check` runs the same suites in three parts at once. Needs `npm run build` first, and a Chromium — `node scripts/find-chromium.mjs` says which one it will use |

Two things follow from this list rather than from taste:

- **Do not fight the formatters.** Ruff owns Python layout, Prettier owns
  JS/Svelte/CSS/JSON/Markdown. `make fmt` applies what the table above only
  checks — ruff format, Prettier and `eslint --fix` across both toolchains — so
  a layout failure is a command rather than a hand edit. Where a hand-aligned
  table genuinely reads better — the ECB SDMX dimension list, `COICOP_META` —
  the escape hatch is `# fmt: off` with the reason written above it, not a
  reformat that CI will undo.
- **A test must not assert on layout.** An assertion pinned to line wrapping or
  quote style goes red on a formatter run that broke nothing. Assert on what the
  code does; helpers exist for whitespace-insensitive matching where a source
  scan is genuinely the right tool
  ([`testing-strategy.md`](./testing-strategy.md) §"Why source checks are normal
  here, and where the line actually falls").

`checkJs` is currently off in `site/jsconfig.json`. Turning it on surfaces
errors across a good part of `src/`, mostly inference noise around `$state({})`
payload objects. It is a real follow-up, not a decision that has been made
against. The count grows with the source, so measure it rather than carrying a
figure written here:

```sh
cd site && sed -i 's/"checkJs": false/"checkJs": true/' jsconfig.json \
  && npx svelte-check --output human | tail -1
```

## Working-tree hygiene

| Path | Action |
|---|---|
| `.venv/`, `__pycache__/`, `.pytest_cache/`, `site/node_modules/` | Gitignored. Never stage |
| `data/published/*.json` | **Include.** The versioned snapshot the SPA fetches — the diff is the review |
| `site/.sourcemaps/` | Gitignored, and it is the full front-end source. Keep it that way — [`site.md`](./site.md) §"Source maps stay out of the deploy artefact" |
| Per-IDE config, local creds, scratch output | Never commit |

## Branches, CI and pushing

**`main` is the only long-lived branch. It is what gets deployed.** Work happens
on a short-lived branch, merges into `main`, and is deleted.

**CI runs on every push to every branch, and on every pull request**
(`.github/workflows/ci.yml`): `pytest -q`, `npm run verify:math`,
`npm run build`, plus a check that all seventeen published payloads parse. So a
working branch is proven before the merge, and `main` is re-checked after it.

The pull-request trigger is not a second copy of the push run. It is the only
one a **fork** produces at all, since a fork's commits never reach this
repository's refs, and it checks the merge commit rather than the branch head —
a branch and `main` can each be green and their merge broken. Expect a
same-repo pull request to show both runs.

Branch protection is the repository-settings half of this: it cannot be
committed, so it is configured on the host rather than described here. It
matches by job **name**, verbatim, so renaming a job in `ci.yml` unhooks its
required check and the gate disappears behind a green tick.

**Pushing.** Local commits are always fine. A push to `main` is a deploy trigger
once hosting is wired, so push when the three suites are green — use a working
branch to park work in progress.

## First-time setup

```bash
cd pipeline
python3 -m venv .venv            # PEP 668: use a venv, not system pip
source .venv/bin/activate
pip install -r requirements-dev.txt && pip install -e . --no-deps --no-build-isolation

pytest -q
vyarno-pipeline --help
```

Expected: a green suite with the `live` probes deselected, and the CLI help.

`pytest: command not found` means the venv is not activated.
`externally-managed-environment` means you are `pip install`ing outside it.

```bash
cd site
npm ci                           # once after clone, exactly the lock
npm run dev                      # http://localhost:5173, hot reload
```

`npm ci` rather than `npm install`, as CI runs it. `install` rewrites
`package-lock.json` to suit whichever npm is on the machine (npm 10.9 drops its
`libc` fields), which is a lock diff nobody meant to make. `npm install` is for
the day you change a range in `package.json`, as §"Updating dependencies" says.

### On Windows

Two differences, both mechanical. A virtualenv puts its executables in
`Scripts\` rather than `bin/`, and `python3` is a Microsoft Store stub that
opens the Store instead of running anything — the interpreter is `python`. GNU
Make is not part of a Windows install either. Under Git Bash, MSYS2 or WSL every
target works unchanged; run it from cmd.exe or PowerShell and the Makefile stops
with a message pointing here, because Make hands its recipes to cmd there and
cmd cannot run a command written with forward slashes. Without one of those
shells, run the commands themselves. In PowerShell:

```powershell
cd pipeline
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
pip install -e . --no-deps --no-build-isolation
pytest -q

cd ..\site
npm ci
npm run dev
```

`Activate.ps1 cannot be loaded because running scripts is disabled on this
system` is PowerShell's execution policy rather than a broken venv. Either
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, or use
`.\.venv\Scripts\activate.bat` from `cmd.exe`, which the policy does not cover.

`make check` without make — the same sequence, one command, from `site\`:

```powershell
npm run check:all
```

`site/scripts/check-all.mjs` is what that runs, and `make check` runs the same
file rather than a second copy of the list. It resolves the venv's executables
per platform, stops at the first failure and names the command that failed, and
takes a single stage — `npm run check:all lint` — when you want one part of it.

The run ends with each suite's count beside the floor it had to clear, and
fails when one has shrunk — so there is no number to check by eye, and none
belongs in a doc. With no browser the render suite skips and still exits 0
having asserted nothing, which is why `check-all.mjs` treats a missing report as
a suite that did not run; `npx playwright install chromium` in `site\` is the
fix. `node scripts/find-chromium.mjs` will also take a Chrome or an Edge already
installed under `%ProgramFiles%` or `%LOCALAPPDATA%`.

Six things in the repository make that block work, and each is load-bearing
rather than tidy:

- **`.gitattributes` checks every text file out as LF.** Git for Windows
  defaults to `core.autocrlf=true`, and CRLF fails `prettier --check` and
  `ruff format --check` on every file in the tree at once — a formatting error
  reported against code the contributor never opened.
- **`colorama` and `tzdata` are declared in `pyproject.toml` with no platform
  marker**, so pip-compile keeps them on every platform. Both are Windows-only
  needs — click and pytest want colorama, and `clock.py` cannot open
  `ZoneInfo("Europe/Sofia")` without tzdata because Windows ships no system tz
  database — and pip-compile drops a Windows-only dependency when it runs on
  Linux. A lock with hashes then makes pip refuse the whole install over the
  package it cannot verify, and a missing tzdata turns every import of `clock`
  into a collection error.
- **`build:release` goes through `scripts/release-build.mjs`.** Setting an
  environment variable by prefixing the command is POSIX shell syntax; cmd.exe
  reads it as the name of a program.
- **`check-identity.mjs` and `verify_support.mjs` wrap their dynamic imports in
  `pathToFileURL`.** `await import()` takes a URL. A POSIX absolute path happens
  to be one the loader accepts; `C:\…` is not, and it raises
  `ERR_UNSUPPORTED_ESM_URL_SCHEME` — so the release guard and the donation guard
  both refuse to start rather than reporting anything.
- **`strip-sourcemaps.mjs` collapses `path.sep`, not `"/"`.** `relative()`
  returns native separators, so a POSIX-only replacement leaves a backslash in
  the destination and `rename` looks for a directory nobody created.
- **Every file read and write states its encoding, and the writes state their
  newline.** Text mode follows the locale — cp1252 or cp1251 on a Windows box,
  which turns the UTF-8 Eurostat cubes into a `UnicodeDecodeError` on read and
  the Cyrillic labels into mojibake on write — and it translates `"\n"` to
  `os.linesep`, so `publish.write_payload` without `newline="\n"` rewrites all
  seventeen payloads CRLF. That last one hides: `.gitattributes` normalises them
  back on commit, so the repository stays clean while the working tree does
  not, and what reads the working tree before git does — `copy-data.mjs`
  filling `dist/`, any byte comparison against the previous publish — sees a
  difference the diff never shows.

The `windows` check in CI runs that block on every push. It is there because all
six of those are the kind of thing that only breaks on a platform nobody tests,
and a Linux-only CI cannot contradict a Linux-only assumption.

One thing it does not pin: the interpreter. CI runs 3.11 and `pyproject.toml`
asks for 3.11 or newer, so a local 3.13 or 3.14 is fine and is not what CI
resolved the lock against. If a pin behaves differently there, reproduce on
3.11 before concluding the pin is wrong.

## Updating dependencies

Both ecosystems are locked, and Dependabot opens one grouped pull request per
ecosystem per month (`.github/dependabot.yml`, which carries the reasoning).
Its pip update can leave a pin the rest cannot install with, so
`dependabot-relock.yml` runs `make lock` on that branch and pushes what moved.
It pushes with the deploy key in the `PUSH_DEPLOY_KEY` secret, because only a
push from something other than the workflow token starts the pull request's
required checks. Set it up once: a deploy key with write access (Settings →
Deploy keys), its private half saved under that name in **both** Actions and
Dependabot secrets, since a run Dependabot starts reads only the latter.
Without it the lock is still fixed, and the PR waits until its branch is
updated or it is closed and reopened. The refresh arms push their data branch
again with the same key so their pull requests merge themselves too
(`refresh.yml`'s `ci-push` job). After setting the key up or rotating it, run
the `push-key-check` workflow from the Actions tab: it fails unless a push made
with the key starts CI.

**Python** — `pyproject.toml` declares the allowed ranges; `requirements.txt`
(runtime) and `requirements-dev.txt` (runtime + dev) record what was actually
resolved, every transitive package pinned with a hash. Change a range, then:

```bash
make lock                        # regenerates both, from pyproject.toml
make setup                       # install the new pins
make check
```

Review the lock diff like any other diff — it is the thing CI and every
contributor installs.

`make lock` builds a throwaway venv holding `pip<25`, because pip-compile 7.6.0
reads pip's internals and breaks against pip 26 with `cannot import name
'stdlib_pkgs'`. Installing from the lock is unaffected on any pip; only
generating it needs the older one, and Dependabot runs its own.

setuptools is in both locks too, because it builds the package and pip would
otherwise fetch the newest one, with no hash, for every install. That is what
`--no-build-isolation` turns off, so an install without the lock in front of it
fails rather than downloading a builder nobody reviewed.

**Node** — `package.json` ranges, `package-lock.json` the resolution. `npm
install` after editing a range, then `make check`.

**TypeScript majors are held back** on purpose: `svelte-check` declares
`peer typescript "^5.0.0 || ^6.0.0"`, so TS 7 cannot resolve at all. Check with
`npm view svelte-check peerDependencies.typescript`; when it widens, lift the
`ignore` in `dependabot.yml` and take TS 7 in its own pull request.

**GitHub Actions are pinned to commit SHAs**, with the version in a trailing
comment. Never hand-edit a SHA — read the real one from GitHub, or let
Dependabot rewrite the pin and its comment together.

## Running the tests

```bash
cd pipeline && source .venv/bin/activate
pytest -q                          # all tests, summary
pytest -v                          # one line per test
pytest tests/test_transform.py     # one file
pytest tests/test_transform.py::test_index_years_from_floor_leaves_every_value_untouched
pytest -x                          # stop on first failure
pytest --tb=short                  # shorter tracebacks
```

The default run is **offline and deterministic**: mocked HTTP (respx) plus
committed fixtures, ~10 s, no network. A gate that needs the internet is not a
gate.

Fixtures live in `tests/fixtures/`: Eurostat cube snapshots, the recorded ЕЦБ
MIR responses (`ecb_mir_bg_*.json`), the real БНБ workbook
(`bnb_housing_loans_oa_hh_bg.xlsx`) and six имот.bg page samples
(`imot_*.html`, windows-1251).

**The имот.bg ones are BUILT rather than saved**, by
`tests/fixtures/make_imot_fixtures.py`, and that is forced rather than chosen:
имот.bg answer datacenter IPs with a 403, so neither CI nor a cloud session can
capture a live page. That script names which probe each shape came from. What
it means for a green run is worth being plain about — they prove the parser
handles имот.bg's shapes and cannot prove имот.bg still serves them. Only
`pytest -m live` from an ordinary Bulgarian connection can.

### The `live` probes

`tests/test_live_upstreams.py` hits the real Eurostat / ЕЦБ / НСИ / БНБ /
имот.bg endpoints through the actual connectors. **Excluded from the default
run** (`addopts = -m 'not live'` in `pyproject.toml`):

```bash
pytest -m live -q                  # probe every upstream (~20 s)
pytest -m live -q -rs              # ...and show why any were skipped
```

They assert on shape and plausibility, never on this month's value. Fixtures pin
the parser; these pin the premise. An upstream this machine cannot reach reports
SKIP with the reason (имот.bg 403s datacenter IPs; БНБ omits a TLS
intermediate) rather than a misleading failure.

**A 404 from НСИ is the exception, and fails.** `sector-salary` reads two files
where every other arm reads one, and a missing workbook there is a rename rather
than a blocked network — the one case where "unreachable from this environment"
would be the wrong report. See [`validation-gates.md`](./validation-gates.md)
§"Probing the upstreams".

### The site's tests

```bash
cd site
npm run verify:math
```

Every suite below runs under Node's built-in test runner, with no dependencies.
The list is `package.json`'s `verify:math` script, in its order — read the count
off that rather than from here:

- `verify_format.mjs` — the number and date formatters, including the
  rejection branches that keep a bad value out of `{@html}`.
- `verify_net_salary.mjs` — gross↔net payroll: the cap, the flat tax, the
  inverse round-trip.
- `verify_deal_costs.mjs` — a property deal: every notary bracket at its floor,
  the cap, the registration minimum, the seller's exemptions at their
  anniversaries, and receipts that add up to their own totals.
- `verify_benefits.mjs` — sick leave, maternity and unemployment, to the cent
  НОИ transferred.
- `verify_rent_or_buy.mjs` — renting and buying as two paths: households worked
  by hand, the year they cross by formula and by stepping, and the figures that
  would leave them level.
- `verify_taxback.mjs` — the child relief against the monthly and quarterly sums
  its acts print, and one amount split under three contracts.
- `verify_mirror_math.mjs` — the rest of `mirror.js`: the anchor contract,
  personal vs official inflation, the real-wage division, the percentile
  direction, annuity and its inverse, savings erosion, the tax wedge.
- `verify_plot.mjs` — the geometry every chart is drawn with: the axis, the
  ticks and the coordinate mapping.
- `verify_sort.mjs` — the order a sortable table shows its rows in: a row with
  no figure last either way, ties kept where they arrived.
- `verify_payload_prose.mjs` — claims retired for being false, scanned across
  the payloads' prose, `src/` and the entry shells alike.
- `verify_view_*.mjs` — **the wiring**: every derived value under
  `src/lib/view/`, i.e. which published number reaches which formula, one suite
  per module and the same stem on both. Includes
  the two boundaries — the annuity gets the AAR and never the APRC
  (`verify_view_home.mjs`), and the share text carries no € figure
  (`verify_view_share.mjs`).
- `verify_stores.mjs` — the `localStorage` layer.
- `verify_contrast.mjs` — WCAG AA ratios for every ink × surface pair in both
  themes, computed from `tokens.css` itself.
- `verify_data_contracts.mjs` — `data.js`'s fallback chains, and the SPA's own
  math run over the JSON committed in `data/published/`.
- `verify_legal.mjs` — the legal documents, the ЗЕТ чл. 4 identity table, the
  licence claim scoped to the code, and the upstream attribution the footer
  owes.
- `verify_static_assets.mjs` — robots, `llms.txt`, security.txt, the sitemap
  and the exact CSP.
- `verify_support.mjs` — the donation rules: `FUNDING.yml` and `support.js`
  must agree, so a donate button cannot point at an account that does not
  exist.
- `verify_copy.mjs` — copy invariants over the imported `COPY` object. A
  sentence can be false while the arithmetic is right.
- `verify_template_safety.mjs` — the `{@html}` invariants.
- `verify_wiring.mjs` — which value the markup passes to which function.
- `verify_suites.mjs` — that `package.json` names every suite on disk. A file
  left out of the runner is a suite that never runs, and it looks exactly like
  one that passes.
- `verify_docs_map.mjs` — that `site.md`'s directory tree names the files that
  are there, both directions, and that every title quoted after `§`, in a doc, a
  comment, a workflow or a stylesheet, stands in the file it names. Rename a
  heading or a test and this names each citation of it.

The `verify_render_*.mjs` suites run separately, under `npm run test:render`,
because they need a browser.

All of them also run in CI on every push and on every pull request, alongside
`pytest -q` and the production build.

## Running the pipeline against live upstreams

```bash
cd pipeline && source .venv/bin/activate

# Full refresh — every connector, every gate, every JSON. Minutes, not seconds:
# the city-price arm walks имот.bg city by city on a deliberate delay.
vyarno-pipeline refresh --source all --out ../data/published

# Or one at a time.
vyarno-pipeline refresh --source <name> --out ../data/published
```

**`--source` values:** `hicp`, `unemployment`, `mortgage`,
`city-price`, `region-salary`, `sector-salary`, `salary-dist`, `payroll`,
`credit`, `house-market`, `nsi-housing`, `eu-compare`, `all`. Twelve arms and seventeen files — `hicp` writes
three, `payroll` three and `house-market` two. The list is `click.Choice` in `cli.py`, and that
is the one to read it off: an arm missing from here is an arm nobody runs by
hand and nobody thinks to gate.

**`house-market` writes both `house_market.json` and
`house_market_structure.json`**, and the second stem starting with the first is
a CI contract rather than a naming preference: a refresh decides which payloads
an arm owns by matching stems against the `--source` name with hyphens swapped
for underscores (`refresh_report.owns`), so a payload no arm owns never publishes
while the run reports success.

**Eleven of the twelve run on a schedule without you.** `.github/workflows/
refresh-*.yml` fires each one on its own upstream's cadence and opens a pull
request with the diff; running an arm here is for developing it, for re-reading
a payload the review questioned, and for `city-price`, which cannot run on a
runner at all — `make refresh-local` below. The pull request merges itself once
the gates and CI are green, so a moved number nobody looked at is published;
label it `hold` to keep it for a person ([`architecture.md`](./architecture.md)
§"What happens to a data pull request").

`--skip-link-check` skips **gate 6** (the published-URL body inspection). Use it
only where outbound HTTP is genuinely blocked, and **never for `--source hicp`
in production**: it is the only check that the links we publish still resolve,
and those links are the ones the reader clicks.

**`--source mortgage` needs the БНБ TLS fix on a fresh machine** — see
[`bnb.md`](./sources/bnb.md) §"TLS setup". Never disable verification.

### `make refresh-local` — the arms a runner may not reach

`city-price` reads имот.bg, which answer every datacenter IP with a **403**, so
it cannot run in CI, on a build box or from a cloud session; it needs an
ordinary Bulgarian connection and must **never be routed through a proxy**
([`legal.md`](./legal.md), and `sources/imot.py` builds its client with
`trust_env=False` so it cannot be). `payroll` reads Държавен вестник, which
times out from GitHub's runners. Both are one command, run **once a month**
for `city-price` and after any payroll change in ДВ. НСИ's three arms run on
schedule and take the same command when the watcher reports that НСИ have not
answered a runner and their site opens in your browser:

```bash
make refresh-local                  # SOURCE=city-price
make refresh-local SOURCE=payroll
make refresh-local SOURCE=nsi-housing    # or region-salary, sector-salary
```

On Windows without Git Bash, from the repository root:
`pipeline\.venv\Scripts\python -m vyarno_pipeline.local_refresh --source city-price`.

**It never touches your checkout.** It fetches `origin/main` and runs there, in
a temporary `git worktree` outside it, so uncommitted work and the branch you
are on stay as they were, and what runs is `main`'s code and data. In order:

1. prints имот.bg's terms URL and the date `legal.md` last records reading them
   (for `city-price`): **re-reading them is a duty of every refresh pass**, and
   the date goes back in `legal.md` when you do;
2. runs the arm. `city-price` is one page per city plus one per archive year,
   around 650 requests at 200 ms spacing, **about two and a half minutes**;
3. checks what it wrote (below), and stops on a hard failure;
4. asks `refresh_report` whether anything but the run date moved, and exits 0
   with "Nothing new" if not, which is the cached-page case, or 3 if a period
   went back;
5. runs the pytest and node suites whose source names the payload;
6. commits under **your** git identity with `--signoff`, the was → now table
   and the soft flags in the body and a `Refresh-Flags:` trailer, and pushes
   `data/<source>-<date>`.

Its last line says what happens next. `.github/workflows/data-pr.yml` opens the
pull request from that commit and CI runs on the push; with no soft flags it
merges itself once CI is green, and with any it is labelled `needs-review` and
waits for you ([`architecture.md`](./architecture.md) §"What happens to a data
pull request").

**What it checks, which is what you would otherwise check by eye:**

| | Stops the run | Goes into the pull request |
|---|---|---|
| City pages | a page served but not read (a 403 from a flaky connection: re-run) | a city имот.bg stopped serving, or started |
| District counts | under 60% of `regions.py#imot_districts`, the arm's own gate | down 10% or more on the committed payload |
| `n_dropped` | | non-zero on a current-year row |
| `snapshot_date` | null on every city: their markup changed; older than the committed one on any (step 4) | null on one city |
| `baseline_year` | moved by 10 years or more: their archive changed shape | moved by 2 to 9 years |

`local_refresh.py#city_price_checks` is the table; the thresholds carry the
reasoning beside them.

**Nothing reminds you on a timer here; the Monday `freshness-check.yml` does**,
once the committed reading is past 28 days old (`payloads.js`, `alertDays`).

A successful `--source hicp` run prints its fetches, then **every gate by name,
in order**, then the publish. **Eight gate lines is the pass condition** — a run
that publishes with fewer has skipped one, usually via `--skip-link-check`. The
full transcript of a good run, and of a failing one, is in
[`validation-gates.md`](./validation-gates.md).

## Reading the output

```bash
python3 -m json.tool ../data/published/hicp_categories.json | head -40
jq '.categories[] | {cp_code, bg_name, weight_pct, annual_rate_pct}' \
  ../data/published/hicp_categories.json
```

Two things to check by eye after a refresh: **`as_of` is today** (all seventeen should
match — one pipeline run), and **`latest_index` and `index_by_year` are on the
same base**, because the SPA divides one by the other and a 12-month rate looks
correct even when the base is wrong. Both carry Eurostat's own values, so the
check is that opening a row's `api_url_index` returns the digits in the file.

To decode an ND-cube by hand (`_cube_to_rows` in `sources/eurostat.py` is the
production version):

```python
import httpx

with httpx.Client(timeout=30.0) as c:
    r = c.get(
        "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_iw",
        params={"format": "JSON", "lang": "EN", "geo": "BG", "lastTimePeriod": 1},
    )
d = r.json()
dims, sizes = d["id"], d["size"]
cats = [{v: k for k, v in d["dimension"][x]["category"]["index"].items()} for x in dims]
for lin, v in d["value"].items():
    idxs, rem = [], int(lin)
    for size in reversed(sizes):
        idxs.insert(0, rem % size)
        rem //= size
    print(dict(zip(dims, [cats[i][idxs[i]] for i in range(len(dims))])), "=", v)
```

The per-upstream curl commands the connectors actually send are in
[`data-sources.md`](./data-sources.md) §"Query examples".

## Debugging a failed run

**A reconciliation gate.** Read the numbers the gate printed. A gap above the
tolerance almost always means upstream changed shape — fetch one code manually
and compare the response to `sources/eurostat.py::_cube_to_rows`. Check the time
anchor: categories and headline must both be at the headline's `ref_period`.
**Never widen the tolerance.**

**Coverage.** Check the row counts in the CLI output. A short count means a
code's data is missing upstream; fetch it manually and look at the response. If
Eurostat genuinely does not publish a code yet, that is a real failure — do not
ship until the data exists.

**Link status.** Open a failing URL in a browser. A "Too Many Requests" body
means wait and retry. A real response means the body-shape check needs
comparing against the expected `dimension` / `value` keys.

**Network.** Check connectivity, check the upstream is up, retry. Eurostat has
been reliable for years, but anything can happen.

**Weight sum ≠ 100%.** Print the weights and check each division has a value. A
missing division means Eurostat skipped it for the year (rare); a wildly
different value means a rebalance — verify with curl.

**The pipeline ran but the JSON did not change.** You forgot to commit. The
pipeline writes to `data/published/*.json`; git does not auto-commit. Check
`git status` and `git diff`.

## Running the site

```bash
cd site
npm run dev                                     # 5173, hot reload
npm run build                                   # writes dist/
npm run preview -- --port 4173 --strictPort     # 4173, prod build, no HMR
```

`npm run dev` serves `data/published/*.json` through the middleware in
`site/vite.config.js`, straight from the repo's `data/` folder. `npm run preview`
has no such hook — it serves `dist/`, so what it shows is whatever
`scripts/copy-data.mjs` baked in at build time. Refresh the
JSONs first, then `npm run build` to ship them.

Kill both servers between sessions — they hold ports and battery:

```bash
pkill -f "vite"; pkill -f "npm run dev"; pkill -f "npm run preview"
```

**Neither server proves `site/public/_headers`.** It is a declaration the
deployment applies, so a response header can be missing everywhere it matters
while every local run is green. `make headers` asks the live origin whether it
serves what the file declares, `ORIGIN=…` points it at a staging deploy, and it
sits outside `make check` because it needs a network and a deployed site. Run it
after a deploy that touched `_headers`, and when a bug report has the shape of a
missing header — [`site.md`](./site.md) §"Hosting: `public/_headers`" has what
drift there costs a reader. It also fails on HTML the edge rewrote (a script
the build did not write, a link turned into a `/cdn-cgi/` address), since a CDN
dashboard toggle produces one with no commit here. `freshness-check.yml` runs it
weekly for that reason, and each finding prints the dashboard switch behind it.

`npm run check:version` in `site/` asks the same origin which commit it is
serving and compares that with the checkout's HEAD, so it means something on
`main` and reports any working branch as not deployed. The same workflow runs it
daily, and beside it `npm run check:visits`, which asks the visit counter
whether anybody was counted yesterday ([`visits.md`](./visits.md)).

## Pre-commit checklist

Before pushing a change to `pipeline/`:

- [ ] `pytest -q` is green
- [ ] `vyarno-pipeline refresh --source all --out ../data/published` exits 0
      against the live API
- [ ] You eyeballed the published JSON — the headline matches what Eurostat's
      HICP page shows
- [ ] If you touched a connector: the fixture still round-trips through the cube
      decoder, and `pytest -m live -q` still passes against the real endpoint
- [ ] If you added, changed or deleted a feature or a data contract, its test
      moved with it **in the same commit**
      ([`testing-strategy.md`](./testing-strategy.md))
- [ ] If you touched `sources/*`, [`data-sources.md`](./data-sources.md) moved
      with it in the same commit ([`data-sources.md`](./data-sources.md))

Before pushing a change to `site/`:

- [ ] `npm run verify:math` is green
- [ ] `npm run test:render` reports a count and no skips — it is the only suite
      that runs the app, a page that throws on render is invisible to every
      other one, and a file of skips exits 0 exactly like a file of passes.
      `make render` gates on the browser resolver and fails where none is
      found, which is the run to trust
- [ ] `npm run build` exits 0
- [ ] `dist/data/published/*.json` exists for all seventeen files
- [ ] `npm run dev` and `npm run preview` both serve `/data/published/*.json`
      with 200

## Cross-references

- [`architecture.md`](./architecture.md) — why the pipeline/site split exists
- [`data-sources.md`](./data-sources.md) — the upstream endpoints and their quirks
- [`validation-gates.md`](./validation-gates.md) — what each gate catches
- [`site.md`](./site.md) — the SPA module by module
