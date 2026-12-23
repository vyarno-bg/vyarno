# Copilot instructions

`AGENTS.md` at the repo root is the instruction file for this repository — the
commands, the layout, and the boundaries, including the ones that are never to
be crossed. Read it first. `pipeline/AGENTS.md` and `site/AGENTS.md` cover the
Python ingest and the Svelte SPA respectively.

Run `make check` before calling a change done. It prints each suite's count and
fails if one has shrunk, so there is no number to check by eye — and never write
one into a doc. Run bare, the render suite skips and exits 0 where it finds no
browser; `make check` fails instead of reporting green, and
`npx playwright install chromium` in `site/` is the fix where nothing resolves.

## Branches and authorship

`AGENTS.md` §"Branches and authorship" is the rule, and the hooks `make setup`
installs plus CI's `authorship` job enforce it. Commit under the person's name
and address, never an agent's. Name the branch `<area>/<what-it-does>`, never
with an agent's prefix (`claude/`, `copilot/`, `codex/`, `cursor/`, `devin/`);
rename one a harness assigned before the first commit. Credit no agent in a
commit message: no `Co-authored-by`, no session link, no "Generated with"
footer. Nor in a pull request body or a comment on GitHub: no agent credit,
no session link.

## Writing

`docs/writing-style.md` is the full list; change a rule there rather than here.
The essentials:

- Commit subject: imperative, sentence case, ≤72 chars, no full stop. The body
  says **why** — what was wrong before, what you rejected, what you ran and its
  counts. No `## Summary` scaffolding, no bullet list of the changed files.
- PR bodies fill `.github/pull_request_template.md` and stop. No per-file
  walkthrough; the Files tab is the walkthrough.
- Comments explain the reasoning, never the mechanics. Five lines or fewer, and
  never more than the code under them.
- A comment states the constraint, never the diff. No comment may describe an
  earlier version of the code — "it used to be X", "this previously read Y".
  **Nothing enforces this; it is on you and on review**, because a regex over
  prose cannot tell that phrasing from a legitimate description of an upstream
  that changed. You will reach for it while editing, because the delta is what
  is freshest in your head. Ask what the old version got wrong and write that as
  a rule the code has to keep.
- No emoji anywhere. No "successfully implemented", no self-attribution.
- None of the tells: binary contrast ("it's not X, it's Y"), throat-clearing,
  colon reveals, negative listing, a closing paragraph restating the one above,
  or comprehensive / seamless / robust / leverage.
- No em-dashes in user-facing copy. A full stop, a colon or a comma instead.
- New user-facing copy is written in both BG and EN in the same commit.
