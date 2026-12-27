# pipeline/ — agent instructions

Python 3.11 ingest. Pulls official figures from five upstreams, gates them, and
writes the seventeen JSON envelopes in `data/published/`. The root `AGENTS.md` has
the boundaries that apply everywhere; this file is the Python side.

## Commands

```sh
make setup                                  # from the repo root, once
source .venv/bin/activate                   # ruff and pytest live here, not on PATH
pytest -q                                   # the offline suite, ~15 s
pytest -m live -q -rs                       # the upstream probes, and why any skipped
ruff check .. && ruff format --check ..     # ruff owns Python layout everywhere
```

The default run is **offline and deterministic** — respx plus committed
fixtures. `-m live` is excluded by `addopts` in `pyproject.toml`, and those
probes assert on shape and plausibility, never on this month's value: fixtures
pin the parser, live probes pin the premise.

`pytest: command not found` means the venv is not activated.

## Layers, and they do not overlap

`sources/{eurostat,bnb,ecb,imot,nsi,dv}.py` call one upstream each and prove the
response is the one asked for — **no math**. `dv.py` is the odd one: it reads
Приложение № 2 to the ЗБДОО out of Държавен вестник for the payroll arm, which
is law rather than statistics. `imot.py` is the exception and says
so: имот.bg publishes per-district prices and no city figure at all, so the
median across districts has to be taken where the districts are read. `transform.py` reshapes rows into
published shapes — **no network, no validation**. `validate.py` and
`mortgage.py` hold the gates; a gate raises, it never repairs. `publish.py`
writes the envelopes and the provenance frame. `cli.py` is one arm per
`--source` and the exit codes — **no domain logic**. `refresh_report.py` is what
a run reports afterwards: which payloads the arm owns, whether anything but the
run date moved, and what a pull request would be dated. It is here rather than in
`refresh.yml` because `make check` does not run GitHub Actions, so a decision
written into a workflow is executed by nothing in this repository.
`release_calendar.py`, `watch.py`, `stamps.py` and `stuck.py` are beside all of
it rather than in it: when each upstream publishes, the poll that catches a
release (delivered by GitHub hours after it was asked for, and staying once it
lands near a window), the line a run ends on, saying which version of each file
it read, and the one issue that tells the owner a figure has stopped. **A connector that fetches a watched file calls `stamps.note`**,
or the watcher cannot tell the next version from this one. They read a timestamp
and never a value, and they import **nothing outside the
standard library** — the poll runs before the pipeline is installed.

`audit_book.py` and `audit.py` stand outside it on purpose: they say again, by
hand, which publisher's cell each published number is, and import none of the
modules above. **A new field in a payload is declared there in the same commit**,
from the publisher's table rather than from the connector.

`docs/architecture.md` §"Pipeline layers" is the long form.

## Running a refresh

```sh
vyarno-pipeline refresh --source all --out ../data/published
vyarno-pipeline refresh --source hicp --out ../data/published
```

`--source`: `hicp`, `unemployment`, `mortgage`, `credit`, `city-price`,
`region-salary`, `sector-salary`, `salary-dist`, `payroll`, `house-market`,
`nsi-housing`, `eu-compare`, `all` — `click.Choice` in `cli.py` is the list. Twelve arms write seventeen files — `hicp` publishes the headline, the
categories and the item list, `payroll` the pay parameters, the benefits and the tax rules, and `house-market` the transaction series and the structure one. Output is
**committed** — the diff is the review.

**`--skip-link-check` is for a sandbox with no outbound HTTP, and never for a
production refresh.** It skips gate 6, the only check that the URLs we publish
still resolve — and those URLs are the "↗" the reader clicks.

`--source mortgage` needs the БНБ TLS intermediate present; their server omits
it (`docs/sources/bnb.md` §"TLS setup"). Never disable verification.
`city-price` needs an ordinary Bulgarian connection rather than a cloud one:
`www.imot.bg` answers datacenter IPs with a 403 on every path, so that arm
exits 4 from CI and from any cloud runner. A full refresh is 27 city pages plus
one request per historical year each — around 650 requests at polite spacing.
`make refresh-local` (`local_refresh.py`) is the whole procedure for it and for
`payroll`: it runs `origin/main` in a scratch worktree, never the checkout.

## The seven HICP gates

Numbered below, and **a full release prints one line per gate** — a run that
publishes with fewer has skipped one, usually `--skip-link-check`. A flash
release is the legitimate short run: it writes the headline alone, so the gates
with no inputs at that month do not run. The printed order is the order
`cli.py` calls them in, which is not the numbering here.

1. **classification agreement** — the two HICP cubes give each code the same
   label, per code. A shared code is not a shared meaning.
2. **chain reconciliation** — the divisions reproduce the all-items index
   through HICP's chain-linking identity, ±0.02 pp. The real check.
3. **basket sum** — `Σ(w·r)` within ±0.5 pp of the headline. A sanity band, not
   an identity; it cannot be tightened. `validate_rates_from_index` is the exact
   half: every published rate is its own index's change over the year, ±0.15 pp.
4. **group consistency** — a division's groups agree with the division.
5. **coverage** — every code we intend to publish is present, and on a full
   release at the payload's own month, rate and index both.
6. **link status** — every published `source_url` fetched and its **body**
   inspected. A 200 with `value: {}` is a failure, not a pass.
7. **flash marker** — `is_flash` agrees with the payload's own two months. The
   only gate here checking what a payload says about itself rather than what
   its figures are, and it runs on both release shapes: an unmarked flash
   renders an early estimate as settled, a marked full release hedges a figure
   Eurostat has finalised.

`--source mortgage` runs its own gates plus freshness on every block, and
`--source sector-salary` runs an eighth gate of its own: `value_eur` must BE
the published cell at the payload's `ref_period`, an identity rather than a
band. НСИ's §2.1.1 forbids distributing производни произведения, so a headline
this pipeline calculated rather than read is a licence breach that looks exactly
like a correct number. `docs/validation-gates.md` has what each catches, what to
do when one trips, and the transcript of a good run.

**Never widen a tolerance to make a gate pass.** A tolerance that fails on
correct data is a wrong formula, not a tight number.

## Exit codes — stable, and CI relies on them

| | |
|---|---|
| `0` | all gates passed, JSON written |
| `2` | input / transform error — wrong shape, missing data |
| `3` | a validation gate failed |
| `4` | network / HTTP error — upstream down, timeout, rate limit, БНБ TLS chain |
| `5` | `--retry-network` only: the publisher answered none of three attempts |

`refresh.yml` passes `--retry-network`, which runs an arm that exited 4 twice
more, minutes apart. A run by hand does not: it meets the failure once, as 4.
With the flag, 4 is left for what no later attempt cures (a 404, a certificate)
and an outage is 5, which the workflow ends green on
(`docs/architecture.md` §"What starts a refresh").

## Dated tables

Legislative constants have no machine-readable feed, so they live as dated
tables: `payroll.py#BG_PAYROLL_TABLE` (BG payroll law), those of `benefits.py`
and `tax_rules.py`, and `mortgage.py#BNB_LENDING_LIMITS` (БНБ borrower-based
measures). The entry in force is the one `effective_from` and the run date pick.

**Append a new effective-dated entry. Never mutate an existing one** — a
mutated row silently rewrites what the calculator said about a past period, and
nothing in the suite can tell that from a correction.

## Also

- A change to `sources/*` and a change to `docs/data-sources.md` are the **same
  commit**. A new connector also ships its licence terms, quoted verbatim and
  dated, in `docs/legal.md`.
- Every module that decides something has a test file named after it under
  `tests/`. `clock.py` and `regions.py` are the exceptions — a date and a join
  table, exercised through every caller. A new payload with no gate is a number
  nobody checks.
- `docs/local-development.md` — reading the output, and debugging a failed run.
