"""Hosted CI has to run the tests in scripts/tests."""
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]


def test_hosted_ci_runs_the_runner_tests():
    workflow = yaml.safe_load((ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8"))
    steps = workflow["jobs"]["check"]["steps"]
    python = next(i for i, s in enumerate(steps) if s.get("uses", "").startswith("actions/setup-python@"))
    assert steps[python]["with"]["python-version"] == "3.11"
    commands = [s.get("run", "") for s in steps[python + 1:]]
    install = commands.index("python -m pip install pytest pyyaml")
    assert "python -m pytest scripts/tests -q" in commands[install + 1:]
