# Local-First QA Implementation Plan

> **Delivery:** Run with `pwsh -File scripts/maintenance/managed/Invoke-PlanRunner.ps1 -IntakeFile docs/plans/20261231-local-first-qa.md`, or task by task with `/deliver-plan` or `/deliver-task`. All three follow the rules in this header.

**Goal:** SCToolkit's own QA runs on this computer before a merge; its free hosted CI stays on pull requests.

**Branch:** ci/local-first-qa
**Workspace:** SCToolkit
**PR Strategy:** single
**Default Engine:** claude
**Default Model:** opus (fallback: sonnet)
**Default Effort:** high

**Linked Issues:** None

**Architecture:** One small runner lists the repo's steps and picks them by mode and changed path. The same runner is used in DevDock, TheLab, SCToolkit and RynoVault; only the step list differs. The managed `qa_gate.py` runs it before a merge.

**Tech Stack:** Python 3.11, pytest, GitHub Actions

**Spec:** `docs/specs/20261231-local-first-qa-design.md` in the `agentic-kit` repository, sections 4.1 to 4.4. It covers every repo, so it is not archived with this plan.

## Task Summary

| Task | Description | Recommended Model & Effort |
|------|-------------|----------------------------|
| Task 1: Local QA runner | `run_qa.py` with fast, scoped and full modes; the gate and the docs | opus / high |
| Task 2: Final audit | Scoped QA, diff review, archive the plan, open the draft PR | sonnet / low |

## Global Constraints

- Start only after agentic-kit's local QA gate plan has merged and `Sync-AgenticTooling.ps1 -All` has run.
- `scripts/run_qa.py --mode fast|scoped|full` exits 0 only when every step passed.
- SCToolkit is public, so its hosted CI is free. `ci.yml`, `encoding-hygiene.yml` and `release.yml` do not change.
- Diffs apply to `master` at `3e02fd9` or later. To apply a diff, save it under `scratch/` and run `git apply` on it, or make the same edits by hand. If a hunk no longer fits because `master` moved, make the edit it shows.
- Rules: `CLAUDE.md`.

## Review Focus

- A changed file that git does not track yet must still pick its steps. Pinned by `test_changed_files_cover_the_branch_and_the_working_tree`.
- A tool is not installed. The step must fail, not vanish. Pinned by `test_one_failure_fails_the_run_and_the_rest_still_run`.
- The runner itself changed, so every step must run. Pinned by `test_steps_follow_the_mode_and_the_changed_files`.
- One step fails and a later one passes. The run must still fail. Pinned by the same test.
- Two steps with different modes. Fast must skip the slow one. Pinned by the `fast` case of `test_steps_follow_the_mode_and_the_changed_files`.

---

### Task 1: Local QA Runner

- **Branch:** `ci/local-first-qa`
- **Push/PR:** none
> Model: opus (fallback: sonnet)
> Effort: high

**Goal:** One command checks the uncommitted change, the branch or everything and the merge gate can call it.

**Files:**
- Test: `scripts/tests/test_run_qa.py` (new)
- Modify: `scripts/check_encoding_hygiene.py`
- Create: `scripts/run_qa.py`
- Modify: `.gitignore`
- Modify: `CLAUDE.md`
- Modify: `agentic.toml`

**Delta Verification:**
- Command: `python -m pytest scripts/tests/test_run_qa.py -q`
- Target runtime: `<30s`
- Exit code verification: `$LASTEXITCODE -eq 0`

- [ ] **Step 1: Write the failing test**

Create `scripts/tests/test_run_qa.py`:

```python
"""How scripts/run_qa.py picks its steps and reports them."""
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

import run_qa  # noqa: E402
from run_qa import Step  # noqa: E402

ALWAYS = Step("always", (sys.executable, "-c", ""))
AREA = Step("area", (sys.executable, "-c", ""), paths=("tools/area/",))
SLOW = Step("slow", (sys.executable, "-c", ""), modes=("scoped", "full"))


@pytest.mark.parametrize("mode, changed, names", [
    ("fast", [], ["always"]),
    ("scoped", ["tools/other/a.py"], ["always", "slow"]),
    ("scoped", ["tools/area/a.py"], ["always", "area", "slow"]),
    ("scoped", ["scripts/run_qa.py"], ["always", "area", "slow"]),
    ("full", [], ["always", "area", "slow"]),
])
def test_steps_follow_the_mode_and_the_changed_files(monkeypatch, mode, changed, names):
    monkeypatch.setattr(run_qa, "STEPS", [ALWAYS, AREA, SLOW])
    assert [step.name for step in run_qa.select(mode, changed)] == names


@pytest.mark.parametrize("bad", [(sys.executable, "-c", "raise SystemExit(3)"), ("no-such-program",)])
def test_one_failure_fails_the_run_and_the_rest_still_run(monkeypatch, capfd, bad):
    after = Step("after", (sys.executable, "-c", "print('ran after')"))
    monkeypatch.setattr(run_qa, "STEPS", [Step("bad", bad), after])
    assert run_qa.main(["--mode", "full"]) == 1
    assert "ran after" in capfd.readouterr().out


def test_a_passing_run_exits_zero(monkeypatch):
    monkeypatch.setattr(run_qa, "STEPS", [ALWAYS])
    assert run_qa.main(["--mode", "full"]) == 0


def test_changed_files_cover_the_branch_and_the_working_tree(monkeypatch, tmp_path):
    def git(*args):
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.com", *args], cwd=tmp_path, check=True)

    git("init", "-q", "-b", "master")
    git("commit", "-q", "--allow-empty", "-m", "start")
    git("update-ref", "refs/remotes/origin/master", "HEAD")
    (tmp_path / "committed.txt").write_text("a")
    git("add", "committed.txt")
    git("commit", "-q", "-m", "change")
    (tmp_path / "new.txt").write_text("b")
    monkeypatch.setattr(run_qa, "ROOT", tmp_path)
    assert run_qa.changed_files("fast") == ["new.txt"]
    assert run_qa.changed_files("scoped") == ["committed.txt", "new.txt"]
```

- [ ] **Step 2: Run it to verify it fails**

Command: `python -m pytest scripts/tests/test_run_qa.py -q`
Expected: FAIL. `scripts/run_qa.py` does not exist (`$LASTEXITCODE -ne 0`).

- [ ] **Step 3: Take the current encoding checker**

Run `cp scripts/maintenance/managed/check_encoding_hygiene.py scripts/check_encoding_hygiene.py`.

- [ ] **Step 4: Write the runner**

Create `scripts/run_qa.py`:

```python
"""Local QA for SCToolkit. Each step runs in turn and the exit code is 0 only when all of them pass.

    python scripts/run_qa.py --mode fast     # uncommitted changes, before a commit
    python scripts/run_qa.py --mode scoped   # everything the branch changed, before a merge
    python scripts/run_qa.py --mode full     # every step
"""
from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODES = ("fast", "scoped", "full")
PY = sys.executable


@dataclass(frozen=True)
class Step:
    name: str
    cmd: tuple[str, ...]
    paths: tuple[str, ...] = ()  # run only when a file below one of these changed; empty runs always
    modes: tuple[str, ...] = MODES


STEPS = [
    Step("Encoding", (PY, "scripts/check_encoding_hygiene.py")),
    Step("QA Script Tests", (PY, "-m", "pytest", "scripts/tests", "-q"), paths=("scripts/", ".github/")),
    Step("Lint", ("npm", "run", "lint")),
    # Build before the tests: the bootstrap smoke test loads dist/
    Step("Build", ("npm", "run", "build")),
    Step("Tests", ("npm", "test")),
    Step("Dist Is Current", ("node", "scripts/verify-dist.js")),
]


def git(*args: str) -> list[str]:
    done = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", check=True)
    return [path for path in done.stdout.split("\0") if path]


def changed_files(mode: str) -> list[str]:
    since = "HEAD" if mode == "fast" else git("merge-base", "HEAD", "origin/master")[0].strip()
    return git("diff", "--no-renames", "--name-only", "-z", since) + git("ls-files", "--others", "--exclude-standard", "-z")


def select(mode: str, changed: list[str]) -> list[Step]:
    everything = mode == "full" or "scripts/run_qa.py" in changed
    return [
        step
        for step in STEPS
        if mode in step.modes and (everything or not step.paths or any(path.startswith(step.paths) for path in changed))
    ]


def run(step: Step) -> bool:
    print(f"== {step.name}", flush=True)
    start = time.monotonic()
    program = shutil.which(step.cmd[0])  # finds npm.cmd on Windows
    passed = program is not None and subprocess.run([program, *step.cmd[1:]], cwd=ROOT).returncode == 0
    note = "" if program else f" ({step.cmd[0]} is not installed)"
    print(f"== {step.name}: {'passed' if passed else 'FAILED'} in {time.monotonic() - start:.0f}s{note}", flush=True)
    return passed


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Local QA for SCToolkit.")
    parser.add_argument("--mode", choices=MODES, default="scoped")
    mode = parser.parse_args(argv).mode
    steps = select(mode, [] if mode == "full" else changed_files(mode))
    failed = [step.name for step in steps if not run(step)]
    print(f"{mode}: {len(steps) - len(failed)} passed, {len(failed)} failed" + "".join(f"\n  {name}" for name in failed))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
```

- [ ] **Step 5: Register the gate and update the docs**

Apply this diff:

```diff
--- a/.gitignore
+++ b/.gitignore
@@ -86 +86,3 @@ test/fixtures/real/
 test/fixtures/submitted/
+.qa/
+__pycache__/
--- a/CLAUDE.md
+++ b/CLAUDE.md
@@ -13,2 +13,3 @@
 - **Gate**: `npm run check` — lint, build, test, and `verify-dist.js` in one shot.
+- **Before a merge**: `python scripts/run_qa.py --mode scoped` runs the same four steps and the encoding check. `/finalize-pr` runs it and posts the `local-qa` status. Hosted CI also runs on every PR.
 
--- a/agentic.toml
+++ b/agentic.toml
@@ -54,3 +54,6 @@ scripts = [
   "check_encoding_hygiene.py",
+  "qa_gate.py",
 ]
 
+[qa]
+hosted_ci = "pull-request"
```

Run `pwsh -NoProfile -File C:/Dev/agentic-kit/scripts/Sync-AgenticTooling.ps1 -Repo SCToolkit`. It puts `qa_gate.py` in `scripts/maintenance/managed/`, which git ignores.

- [ ] **Step 6: Verify**

Command: `python -m pytest scripts/tests/test_run_qa.py -q`
Expected: PASS with `$LASTEXITCODE -eq 0`
Command: `python scripts/run_qa.py --mode fast`
Expected: PASS with `$LASTEXITCODE -eq 0`. A change to the runner runs every step, so this takes as long as a full run

- [ ] **Step 7: Commit**

```bash
git add scripts/tests/test_run_qa.py scripts/check_encoding_hygiene.py scripts/run_qa.py .gitignore CLAUDE.md agentic.toml
git commit -m "ci: add local QA in three modes"
```

### Task 2: Final Quality Audit, Plan Archiving, and PR Gate

- **Branch:** `ci/local-first-qa`
- **Push/PR:** draft-pr
- **Target Agent:** `@quality-gatekeeper`
> Model: sonnet
> Effort: low

**Goal:** The branch is verified as a whole and ready to review.

**Files:**
- Move: `docs/plans/20261231-local-first-qa.md` -> `docs/archive/plans/20261231-local-first-qa.md`
- Move: `docs/plans/20261231-local-first-qa-intake.json` -> `docs/archive/plans/20261231-local-first-qa-intake.json`

**Delta Verification:**
- Command: `python scripts/run_qa.py --mode scoped`
- Target runtime: `<15m`
- Exit code verification: `$LASTEXITCODE -eq 0`

**Acceptance:** QA exits 0 and `docs/plans/` holds no file for this topic. The branch changes the runner, so scoped mode runs every step and full is not repeated.

- [ ] Run `python scripts/run_qa.py --mode scoped` in the foreground; confirm `$LASTEXITCODE -eq 0`
- [ ] Review `git diff origin/master..HEAD` against the Global Constraints and Review Focus; report each finding as `[blocking]` or `[follow-up]`
- [ ] Create the archive folder: `mkdir -p docs/archive/plans`
- [ ] Archive the plan: `git mv docs/plans/20261231-local-first-qa.md docs/plans/20261231-local-first-qa-intake.json docs/archive/plans/`
- [ ] Commit: `git commit -m "chore(docs): archive the local-first QA plan"`
- [ ] Confirm `git status --porcelain` prints nothing
- [ ] In the PR summary, copy the "After the Merge" steps from this plan

## After the Merge

Nothing to enable: hosted CI in this public repo is free and unchanged.
