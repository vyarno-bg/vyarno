# One command for the things you have to run before opening a change.
#
# CI (.github/workflows/ci.yml) is the authority on what "green" means. This
# file exists because reproducing it by hand is five commands across three
# directories, two of which need a virtualenv activated first — enough friction
# that people run four of the five and find out about the fifth from CI.
#
# It is deliberately thin: every target below is the same command CI runs, in
# the same order. Two deliberate differences, and they are here rather than
# left for someone to find in a diff:
#
#   `build` runs `npm run build:release`, while CI's `site` job runs
#   `npm run build`.
#
# The two differ only in `scripts/check-identity.mjs`, which WARNS under
# `build` and FAILS under `build:release`. The `site` job must not go red over
# a legal fact — a preview of a branch is not a publication — but a local
# `make check` is the last thing run before a change is opened, and that is the
# right place to be told the published identity would not be true. CI's
# `windows` job does run `build:release`, for a separate reason it states
# there, so the release path is exercised somewhere on every push.
#
#   `render` refuses to start without a browser, where CI simply installs one.
#
# CI never meets that case; a workstation does, and there the render suite
# skips and exits 0. `make check` is what a contributor and an agent trust when
# they say a change is done, so it may not report green over the one suite that
# runs the app having never run it.
#
# Both differences point the same way — `make check` is strictly stricter than
# CI, so local green implies CI green and never the reverse. Everywhere else,
# if the two disagree, CI is right.
#
# That is a statement about the jobs this reproduces, and it reproduces three of
# the five branch protection waits for. `pipeline` and `site` are the two it runs
# suite for suite: CI deals the browser suites over four runners and this runs
# them in parts at once, both through `render-parts.mjs`.
# `data` it covers without running: that job re-asserts what `pytest` and
# `verify:math` already assert, install-free, so it still answers on a run where
# a toolchain failed to install — remove a payload here and both go red.
#
# The other two are not reachable from a working tree, and a green run here says
# nothing about either. `windows` runs these commands on the other platform, for
# the six reasons the job lists. `authorship` reads the commit AUTHOR, which is
# not a property of the tree in front of you — green here and a red branch there
# is the ordinary outcome of committing under an agent's git identity, and
# CONTRIBUTING.md §"Who a commit is from" is what to do about it.
#
# A sixth job, `calendar`, is required by nothing and left out here: it asks what
# the tree owes the date, which no change under review can answer for.
# `pytest -m calendar` in `pipeline/` and `npm run verify:dates` in `site/`.
#
# `pipeline` and `site` each run their suites a second time, with the loan rates
# in the state they are not in today, and `site` waits for `site-rehearsal` to
# do it in a browser. `make rehearse` is that run, and `make check` leaves it
# out: it is every suite again, for a change that touches what a page says of a
# loan's rate or of whose it is.
#
#   make setup     once, after cloning
#   make check     everything CI runs
#   make help      the full list

# This Makefile needs a POSIX shell, and says so rather than half-working.
#
# `OS` is set to `Windows_NT` by Windows itself, on every version since NT, and
# is absent everywhere else. Under MSYS2, Git Bash, Cygwin and WSL the host may
# be Windows but the shell is POSIX and the paths below resolve; those announce
# themselves in `MSYSTEM`, which native Windows `make` does not set. So this
# guard fires for exactly one case: GNU Make installed on Windows and run from
# cmd.exe or PowerShell.
#
# It refuses instead of adapting because adapting is more than a variable. Make
# hands each recipe to cmd.exe there, and cmd reads `/` as the start of a
# switch — `pipeline/.venv/Scripts/ruff check .` is not a command it can run,
# so every target would need its separators converted, and nothing in CI would
# ever execute the converted form. The `windows` job runs the commands directly
# for that reason. An untested branch that produces
# "The syntax of the command is incorrect" teaches a contributor nothing; a
# refusal that names three shells that do work teaches them where to go.
ifeq ($(OS)$(MSYSTEM),Windows_NT)
  $(error This Makefile needs a POSIX shell. On Windows use Git Bash, MSYS2 or \
    WSL, where every target below works — or run the commands directly, which \
    docs/local-development.md §"On Windows" lists in full)
endif

# `make` defaults to `/bin/sh`, and a recipe written against bash that runs
# under dash fails in ways that read as a broken toolchain rather than a wrong
# shell. Required, not assumed.
SHELL := /bin/bash

PY := pipeline/.venv/bin/python
PYTEST := pipeline/.venv/bin/pytest
# Ruff comes from the venv `make setup` built, not from PATH. CI installs the
# pipeline into the job's own environment so a bare `ruff` resolves there, but
# after `make setup` it lives in the venv and is NOT on a contributor's PATH —
# `make lint` failed with "ruff: command not found" for anyone who had not also
# installed it globally.
RUFF := pipeline/.venv/bin/ruff

.DEFAULT_GOAL := help
.PHONY: help setup lock check fmt lint test build render rehearse headers citations audit coverage clean refresh-local

help: ## Show this list
	@echo "Вярно — make targets:"
	@echo
	@grep -hE '^[a-z-]+:.*?## ' $(MAKEFILE_LIST) \
		| awk -F':.*?## ' '{printf "  \033[1m%-13s\033[0m %s\n", $$1, $$2}'
	@echo
	@echo "  'make check' needs 'make setup' first. The browser smoke test"
	@echo "  finds a Chromium by itself — Playwright's, the system's, or one"
	@echo "  named by VYARNO_CHROMIUM — and 'make check' fails if there is none"
	@echo "  rather than reporting green over a suite that skipped."

setup: ## Create the Python venv and install both toolchains
	python3 -m venv pipeline/.venv
	$(PY) -m pip install --quiet --upgrade pip
	$(PY) -m pip install --quiet -r pipeline/requirements-dev.txt
	$(PY) -m pip install --quiet -e pipeline --no-deps --no-build-isolation
	cd site && npm ci
	@# Points git at the committed hooks, which refuse an agent's identity,
	@# attribution or branch name (AGENTS.md §"Branches and authorship").
	@if git rev-parse --git-dir >/dev/null 2>&1; then git config core.hooksPath .githooks; fi
	@echo "Ready. 'make check' runs what CI runs."

$(PYTEST):
	@echo "pipeline/.venv is missing — run 'make setup' first." >&2
	@exit 1

fmt: $(PYTEST) ## Apply what `lint` only checks — ruff format, prettier, eslint --fix
	@# `lint` reports and never rewrites, because CI has to report rather than
	@# rewrite. That leaves a contributor reading a ruff diff to work out what
	@# to type. This is what to type. It is not part of `check` — a target that
	@# edits the tree has no business inside the one that verifies it.
	$(RUFF) format .
	cd site && npm run lint:fix

# The four targets below delegate to `site/scripts/check-all.mjs`, which is the
# same sequence reachable as `npm run check:all` from a machine with no `make`.
#
# One list, two entry points. Keeping the commands here as well would be two
# copies of the same sequence, and the copy the maintainer does not use is the
# one that goes stale — silently, because whoever changed the other had no
# reason to open it. The script carries the reasoning for the order and for the
# two deliberate differences from CI; this file carries the shorthand.
lint: ## Ruff, ESLint, Prettier, svelte-check
	@node site/scripts/check-all.mjs lint

test: ## Both offline suites — pytest and node:test
	@node site/scripts/check-all.mjs test

build: ## Production build of the site
	cd site && npm run build:release

render: ## Build, then load the built page in a browser and assert it rendered
	@node site/scripts/check-all.mjs render

rehearse: $(PYTEST) ## Both suites with the loan rates in the state they are not in today
	@node site/scripts/find-chromium.mjs
	cd site && node scripts/rehearse.mjs "../$(PYTEST) -q --rootdir ../pipeline ../pipeline/tests && \
		npm run verify:math && npm run build && node scripts/render-parts.mjs"

headers: ## Ask the live origin whether it serves what _headers declares, and unrewritten HTML
	@# Deliberately outside `check`: it needs a network and a deployed site.
	@# `_headers` is the contract, and a host that does not read it natively has
	@# the same policy hand-written in its own syntax — a block added here and
	@# not there serves 200 with the rule missing, which nothing offline sees.
	@# ORIGIN=… to point it at a staging deploy.
	@node site/scripts/check-live-headers.mjs $(ORIGIN)

citations: ## Ask every upstream whether it still serves the figure we print beside it
	@# Outside `check` for the same reason `headers` is: a network and six
	@# upstreams. Different question from the gates — they check the shape of
	@# what a connector returned during the run that wrote the payload, and this
	@# checks the published file afterwards, which is what a reader clicking a
	@# link does. Exits 3 on a citation that does not resolve to what the payload
	@# says it does; a value the upstream restated is REVISED and never fatal.
	@# ONLY=credit to check one stem.
	@pipeline/.venv/bin/vyarno-pipeline verify-citations --published data/published \
		$(if $(ONLY),--only $(ONLY),) --quiet

audit: ## Hold every published number to its publisher, by a path the refresh does not use
	@# Outside `check` for the network. `citations` follows the link beside a
	@# figure; this names the cell again by hand and reads it with its own
	@# decoder. SITE=https://vyarno.bg for what readers are served.
	@pipeline/.venv/bin/vyarno-pipeline audit --published data/published \
		$(if $(SITE),--site $(SITE),) $(if $(ONLY),--only $(ONLY),)

SOURCE ?= city-price
refresh-local: $(PYTEST) ## Refresh an arm no hosted runner can reach, and push it for review (SOURCE=payroll)
	@# The arms a person's own connection may have to run: имот.bg 403s every
	@# datacenter address, ДВ times out from GitHub's and НСИ refuse it for days
	@# (release_calendar.py#LOCAL_SOURCES). The module docstring says what it
	@# touches (a scratch worktree at origin/main, never your checkout) and the
	@# Windows spelling of the same command.
	@$(PY) -m vyarno_pipeline.local_refresh --source $(SOURCE)

lock: ## Regenerate pipeline/requirements*.txt from pyproject.toml
	@# pip-compile reaches into pip's internals, and the current release (7.6.0)
	@# breaks against pip 26 with `cannot import name 'stdlib_pkgs'`. So the lock
	@# is generated in a throwaway venv holding a pip old enough for it, rather
	@# than by pinning the pipeline venv's pip backwards for everyone. Installing
	@# from the lock works on any modern pip — only generating it needs this.
	@#
	@# Regenerate this on Linux, and in WSL rather than in Git Bash if you are on
	@# Windows. pip-compile resolves for the machine it runs on, so a lock built
	@# under MSYS would drop any dependency whose marker is false there — the
	@# mirror image of the bug that put `colorama` and `tzdata` in
	@# `pyproject.toml` without markers. The guard at the top of this file stops
	@# cmd.exe from reaching any of this; it cannot tell Git Bash from Linux.
	@#
	@# `--build-deps-for` adds what builds the package (`[build-system]`), and
	@# `--allow-unsafe` is pip-compile's name for pinning setuptools at all.
	@rm -rf .lockenv
	@python3 -m venv .lockenv
	@.lockenv/bin/pip install --quiet "pip<25" && .lockenv/bin/pip install --quiet pip-tools
	@cd pipeline && ../.lockenv/bin/pip-compile --quiet --generate-hashes --strip-extras \
		--allow-unsafe --build-deps-for=editable --output-file=requirements.txt pyproject.toml
	@cd pipeline && ../.lockenv/bin/pip-compile --quiet --generate-hashes --strip-extras \
		--allow-unsafe --build-deps-for=editable --extra dev --output-file=requirements-dev.txt pyproject.toml
	@rm -rf .lockenv
	@echo "Regenerated pipeline/requirements.txt and requirements-dev.txt."
	@echo "Review the diff, then 'make setup' to install the new pins."

check: ## Everything CI runs, in CI's order
	@# One process rather than three targets, so the sequence and its ordering
	@# live in the script and not half here. `npm run check:all` from site/ is
	@# the identical run for anyone without make.
	@node site/scripts/check-all.mjs

coverage: $(PYTEST) ## Measure both suites; see docs/testing-strategy.md for what is uncovered and why
	$(PYTEST) -q --rootdir pipeline pipeline/tests \
		--cov=vyarno_pipeline --cov-report=term-missing
	@echo
	cd site && node --experimental-test-coverage --test scripts/verify_*.mjs 2>/dev/null \
		| tail -n 40 || true

clean: ## Remove build output and the venv
	@# Node rather than `rm -rf`, which cmd.exe does not have. `force` so a
	@# path that is already gone is not an error — `clean` is run to reach a
	@# state, not to delete four specific directories.
	@node -e "for (const p of ['site/dist','site/node_modules','pipeline/.venv','site/.sourcemaps']) require('node:fs').rmSync(p, {recursive: true, force: true})"
