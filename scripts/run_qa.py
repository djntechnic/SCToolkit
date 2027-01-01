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
