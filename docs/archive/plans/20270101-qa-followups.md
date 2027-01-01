# QA Follow-Ups Implementation Plan

**Goal:** Close the follow-ups the local-first QA rollout raised in SCToolkit.

**Branch:** fix/qa-followups
**Workspace:** SCToolkit
**PR Strategy:** single
**Default Engine:** claude
**Default Model:** sonnet
**Default Effort:** medium

**Linked Issues:** None

**Architecture:** Small independent fixes, one task each, then an audit task.

**Tech Stack:** Python, PowerShell, GitHub Actions

## Task Summary

| Task | Description | Recommended Model & Effort |
|------|-------------|----------------------------|
| Task 1: Take the canonical encoding checker | Take the canonical encoding checker | sonnet / low |
| Task 2: Hosted CI runs the runner's tests | Hosted CI runs the runner's tests | sonnet / medium |
| Task 3: Final audit | Verify, review, archive, draft PR | sonnet / medium |

## Global Constraints

- No test is removed, skipped or loosened, and no budget is raised.
- Do not enable or start any hosted workflow. Never use `--no-verify`.
- Stage files by explicit path. Follow the repo's commit hook for the message format.
- Change only what the task names; report anything else as `[follow-up]`.

## Review Focus

- Each new behaviour has a test that failed before the change.

---

### Task 1: Take the canonical encoding checker

- **Branch:** `fix/qa-followups`
- **Push/PR:** none
> Model: sonnet
> Effort: low

**Goal:** Take the canonical encoding checker.

**Files:**
- Modify: `scripts/check_encoding_hygiene.py`

**Delta Verification:**
- Command: `python scripts/check_encoding_hygiene.py`
- Exit code verification: `$LASTEXITCODE -eq 0`

- [x] Run `cp C:/Dev/agentic-kit/scripts/maintenance/managed/check_encoding_hygiene.py scripts/check_encoding_hygiene.py` (agentic-kit is checked out on its fix branch and holds the new checker: it also checks untracked, non-ignored files)
- [x] Run `python scripts/check_encoding_hygiene.py`; it must exit 0. A finding it now reports in an untracked file is real: fix it or report it
- [x] Commit the copy on its own
- [x] Run the delta verification
- [x] Stage the changed files by explicit path and commit: `git commit -m "fix(qa): take the canonical encoding checker"`

### Task 2: Hosted CI runs the runner's tests

- **Branch:** `fix/qa-followups`
- **Push/PR:** none
> Model: sonnet
> Effort: medium

**Goal:** Hosted CI runs the runner's tests.

**Files:**
- Modify: `.github/workflows/ci.yml`
- Modify: `scripts/tests/`

**Delta Verification:**
- Command: `python -m pytest scripts/tests -q`
- Exit code verification: `$LASTEXITCODE -eq 0`

- [x] Hosted CI does not run `scripts/tests`. Add `actions/setup-python` (3.11), install pytest and pyyaml, and run `python -m pytest scripts/tests -q` in `.github/workflows/ci.yml`. Triggers do not change
- [x] Add a test in `scripts/tests` that fails without that step; write it first
- [x] The tests must pass on ubuntu-latest: no Windows-only assumption
- [x] Run the delta verification
- [x] Stage the changed files by explicit path and commit: `git commit -m "fix(qa): hosted CI runs the runner's tests"`

### Task 3: Final Quality Audit, Plan Archiving, and PR Gate

- **Branch:** `fix/qa-followups`
- **Push/PR:** draft-pr
- **Target Agent:** `@quality-gatekeeper`
> Model: sonnet
> Effort: medium

**Goal:** The branch is verified as a whole and ready to review.

**Files:**
- Move: `docs/plans/20270101-qa-followups.md` -> `docs/archive/plans/20270101-qa-followups.md`
- Move: `docs/plans/20270101-qa-followups-intake.json` -> `docs/archive/plans/20270101-qa-followups-intake.json`

**Delta Verification:**
- Command: `python scripts/run_qa.py --mode scoped`
- Exit code verification: `$LASTEXITCODE -eq 0`

- [x] Run the delta verification
- [x] Review `git diff origin/master..HEAD` against the Global Constraints; report each finding as `[blocking]` or `[follow-up]`
- [x] Archive: `mkdir -p docs/archive/plans` then `git mv docs/plans/20270101-qa-followups.md docs/plans/20270101-qa-followups-intake.json docs/archive/plans/`
- [x] Commit: `git commit -m "chore(qa): archive the QA follow-ups plan"`, then confirm `git status --porcelain` prints nothing
