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
