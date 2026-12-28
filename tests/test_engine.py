"""The engine and the search."""

from __future__ import annotations

import itertools
import re
from pathlib import Path

import pytest
from problems import ALTITUDES, EULER, FALSE, IMO_2000_P1, IMO_2012_P5, PLACE, SIMSON

import porism
from porism import bench, prose

DATA = Path(__file__).parent.parent / "data"

# IMO 2008, problem 6: the engine needs one more point
NEEDS_A_POINT = dict(porism.read_problems(DATA / "imo_ag_30.txt"))["translated_imo_2008_p6"]


def rules(result: porism.Result) -> set[str]:
    return {step["rule"] for step in result.proof["steps"]}


@pytest.mark.parametrize("text", [ALTITUDES, EULER, SIMSON, IMO_2000_P1])
def test_no_auxiliary_point_needed(text):
    result = porism.solve(text, attempts=0)
    assert result.proved and result.attempts == 0 and result.auxiliary == []


def test_a_false_statement():
    result = porism.solve(FALSE, attempts=10)
    assert (result.status, result.proof) == ("false", None)


def test_an_impossible_figure():
    """Three points of a line have no circle."""
    text = "a b = segment a b; c = midpoint c a b; d = circle d a b c ? cong d a d b"
    assert porism.solve(text, attempts=10).status == "no diagram"


def test_an_open_statement():
    result = porism.solve(NEEDS_A_POINT, attempts=5)
    assert (result.status, result.attempts, result.proof) == ("open", 5, None)


def test_the_same_result_with_any_number_of_threads():
    one, four = (porism.solve(NEEDS_A_POINT, threads=n) for n in (1, 4))
    assert one.proved and one.attempts > 0
    assert (one.attempts, one.auxiliary) == (four.attempts, four.auxiliary)
    assert one.proof == four.proof


def test_auxiliary_points_are_needed():
    """Points that the proof can do without are removed."""
    result = porism.solve(IMO_2012_P5)
    assert len(result.auxiliary) == 1
    assert porism.solve(IMO_2012_P5, attempts=0).status == "open"


def apex(p, q):
    """The third corner of the equilateral triangle to the left of pq."""
    (a, b), (c, d) = p, q
    return ((a + c - 3**0.5 * (d - b)) / 2, (b + d + 3**0.5 * (c - a)) / 2)


def test_a_proof_for_one_picture():
    """AD = BE for equilateral triangles BCD and CAE that both lie outside, not if one is inside."""
    a, b, c = (0.0, 1.5), (-1.0, 0.0), (1.2, 0.1)
    text = (
        "a b c = triangle a b c; d = on_circle d b c, on_circle d c b; "
        "e = on_circle e c a, on_circle e a c ? cong a d b e"
    )
    outside = {"a": a, "b": b, "c": c, "d": apex(c, b), "e": apex(a, c)}
    result = porism.solve(text, at=outside)
    assert result.proved
    porism.check(result.proof, text)

    def turn(at, p, q, r):
        (x, y), (u, v), (s, t) = at[p], at[q], at[r]
        return (u - x) * (t - y) > (v - y) * (s - x)

    drawn = result.proof["points"]
    for corners in itertools.combinations("abcde", 3):
        assert turn(drawn, *corners) == turn(outside, *corners)
    assert porism.solve(text, at={**outside, "e": apex(c, a)}, attempts=10).status == "false"
    # Points without a place go where the statement holds
    assert porism.solve(text, at={"a": a, "b": b, "c": c}).proved
    with pytest.raises(ValueError):
        porism.solve(text, at={"a": ("x", "y")})


def test_ideas_come_first():
    found = porism.solve(IMO_2012_P5)
    ideas = ["x = nonsense x a", "y = midpoint y a zz", "; ".join(found.auxiliary)]
    again = porism.solve(IMO_2012_P5, attempts=3, ideas=ideas, byproducts=False)
    assert again.proved and again.attempts == 3


def test_switches():
    """Without the law of sines this one needs a point; with it, it does not."""
    text = dict(porism.read_problems(DATA / "imo_ag_30.txt"))["translated_imo_2005_p5"]
    assert porism.solve(text, attempts=0).proved
    assert "sines" not in rules(porism.solve(ALTITUDES, sines=False))


def test_the_converse_of_stewart_places_a_point():
    result = porism.solve(PLACE, attempts=0)
    assert "stewart-converse" in rules(result)
    assert porism.check(result.proof, PLACE).deductions


def test_invented_theorems_need_their_points():
    options = {"sines": False, "squares": False}
    examples = list(porism.invent(1, 60, **options))
    assert examples
    for problem, auxiliary in examples[:20]:
        assert auxiliary
        assert porism.solve(problem, attempts=0, **options).status == "open"
    problem, auxiliary = examples[0]
    result = porism.solve(problem, attempts=1, ideas=["; ".join(auxiliary)], **options)
    assert result.proved
    porism.check(result.proof, problem)


def test_audit():
    """On small random figures the closure misses next to nothing that is true."""
    report = porism.audit(1, 1000, attempts=100)
    assert report["figures"] == 1000 and report["facts"] > 100_000
    assert report["missed"] < report["facts"] / 1000


def test_olympiad_problems(tmp_path):
    """All thirty problems of IMO-AG-30, every proof verified against the original statement."""
    out = tmp_path / "run.jsonl"
    options = {"attempts": 20_000, "seed": 1}
    rows = list(bench.run(DATA / "imo_ag_30.txt", options, out=out))
    solved = [row for row in rows if row["status"] == "proved"]
    assert len(solved) == 30
    assert all(row["verified"] for row in solved)
    assert sum(not row["auxiliary"] for row in solved) == 22
    again = list(bench.run(DATA / "imo_ag_30.txt", options, out=out))  # read back, not computed
    assert sorted(r["name"] for r in again) == sorted(r["name"] for r in rows)
    assert bench.summary(rows).startswith("30/30 proved, 30 proofs verified; 22 need no")


def test_prose():
    lines = prose.render(porism.solve(ALTITUDES).proof).splitlines()
    assert lines[-1].split() == ["∴", "AH", "⟂", "BC", "5"]
    assert "Pythagoras" in lines[-2]


def test_every_rule_has_words():
    """Rules are named in one table of the engine; each needs a phrase in prose."""
    source = (Path(__file__).parent.parent / "engine" / "rules.c").read_text(encoding="utf-8")
    names = re.findall(r'\[R_[A-Z_]+\] = "([A-Za-z-]+)"', source)
    assert len(names) > 20
    assert set(names) - {"given"} <= set(prose.RULES)


def test_a_right_angle_is_cited():
    """Equal sines give equal angles at 90 degrees only if one of them is known to be right."""
    text = (
        "a b c = triangle a b c; d = circle d a b c; e = foot e a b d; "
        "f = on_pline f c b a, on_line f d e; g = midpoint g d a; h = circle h a b d; "
        "i = on_line i f b, on_circle i h g ? cong d g d i"
    )
    result = porism.solve(text, seed=4)
    assert result.proved
    assert porism.check(result.proof, text).deductions > 5


def test_a_proof_from_many_attempts_is_written_as_one():
    """Two attempts name the foot of an altitude differently, and the proof needs both."""
    text = dict(porism.read_problems(DATA / "imo_ag_30.txt"))["translated_imo_2008_p1b"]
    for seed in (1, 2, 3):
        result = porism.solve(text, seed=seed, squares=False, attempts=3000)
        assert result.proved
        porism.check(result.proof, text)
