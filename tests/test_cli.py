"""The command line, as in the README."""

from __future__ import annotations

import json
from pathlib import Path
from xml.etree import ElementTree

import pytest
from problems import ALTITUDES, FALSE, IMO_2012_P5

from porism.cli import main

README = Path(__file__).parent.parent / "README.md"


def test_the_example_of_the_readme(capsys):
    assert main(["prove"]) == 0
    printed = [line for line in capsys.readouterr().out.splitlines() if line.strip()]
    shown = README.read_text(encoding="utf-8")
    clock = [line for line in printed if line.startswith("proved")]
    assert len(clock) == 1 and "no auxiliary point" in clock[0]
    for line in printed:
        assert line in shown or line in clock


def test_a_proof_is_written_drawn_and_checked_again(tmp_path, capsys):
    proof, drawing = tmp_path / "proof.json", tmp_path / "proof.svg"
    assert main(["prove", IMO_2012_P5, "--json", str(proof), "--svg", str(drawing)]) == 0
    assert "verified" in capsys.readouterr().out
    assert ElementTree.parse(drawing).getroot().tag.endswith("svg")
    assert main(["check", str(proof)]) == 0


def test_a_false_statement(capsys):
    assert main(["prove", FALSE]) == 1
    assert capsys.readouterr().out.startswith("false")


@pytest.fixture
def run(tmp_path, capsys):
    """A benchmark run with one problem."""
    problems, results = tmp_path / "problems.txt", tmp_path / "run.jsonl"
    problems.write_text(f"altitudes\n{ALTITUDES}\n", encoding="utf-8")
    assert main(["bench", str(problems), "--out", str(results)]) == 0
    assert "1/1 proved, 1 proofs verified" in capsys.readouterr().out
    return problems, results


def test_proofs_are_compared_with_the_statements(run, tmp_path, capsys):
    problems, results = run
    assert main(["check", str(results), "--statements", str(problems)]) == 0
    other = tmp_path / "other.txt"
    other.write_text("altitudes\n" + ALTITUDES.replace("perp a h b c", "cong a b a c") + "\n")
    assert main(["check", str(results), "--statements", str(other)]) == 1
    other.write_text(f"medians\n{ALTITUDES}\n")
    assert main(["check", str(results), "--statements", str(other)]) == 1
    assert capsys.readouterr().out.count("WRONG") == 2


def test_a_changed_proof_is_wrong(run, capsys):
    row = json.loads(run[1].read_text(encoding="utf-8"))
    row["proof"]["steps"][-1]["claim"]["terms"][0][0] *= 2
    run[1].write_text(json.dumps(row) + "\n", encoding="utf-8")
    assert main(["check", str(run[1])]) == 1
    assert "WRONG" in capsys.readouterr().out


def test_generalize(capsys):
    """The circumcentre is not needed: any point of the perpendicular bisector will do."""
    assert main(["generalize", "a b c = triangle a b c; o = circle o a b c ? cong o b o c"]) == 0
    assert "not needed: AO = BO" in capsys.readouterr().out
