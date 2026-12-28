"""What the engine says about a figure when nobody asks."""

from __future__ import annotations

import csv
from pathlib import Path

import pytest
from problems import ALTITUDES, CEVA, EULER, IMO_2000_P1, SIMSON

import porism
from porism import prose
from porism.cli import main

ROOT = Path(__file__).parent.parent

TRIANGLE = "a b c = triangle a b c; "
FIGURES = {
    "Euler": (EULER.partition("?")[0], "O, H, G on a line"),
    "Simson": (SIMSON.partition("?")[0], "X, Y, Z on a line"),
    "nine points": (
        TRIANGLE + "d = midpoint d b c; e = midpoint e c a; f = midpoint f a b; "
        "p = foot p a b c; q = foot q b c a; r = foot r c a b",
        "D, E, F, P, Q, R on a circle",
    ),
    "Napoleon": (
        TRIANGLE + "d = s_angle c b d -60, s_angle b c d 60; e = s_angle a c e -60, "
        "s_angle c a e 60; f = s_angle b a f -60, s_angle a b f 60; "
        "x = circle x b c d; y = circle y c a e; z = circle z a b f",
        "XYZ is equilateral",
    ),
    "Pascal": (
        "a b c = triangle a b c; d = on_circum d a b c; e = on_circum e a b c; "
        "f = on_circum f a b c; x = on_line x a b, on_line x d e; "
        "y = on_line y b c, on_line y e f; z = on_line z c d, on_line z f a",
        "X, Y, Z on a line",
    ),
    "altitudes": (
        TRIANGLE + "d = foot d a b c; e = foot e b c a; f = foot f c a b",
        "AD, BE and CF meet in one point",
    ),
    "Desargues": (
        TRIANGLE + "o = free o; d = on_line d o a; e = on_line e o b; f = on_line f o c; "
        "x = on_line x a b, on_line x d e; y = on_line y b c, on_line y e f; "
        "z = on_line z c a, on_line z f d",
        "X, Y, Z on a line",
    ),
}


def said(found: porism.Discovery) -> list[str]:
    return [prose.finding(fact) for fact in found.facts]


@pytest.mark.parametrize("name", FIGURES)
def test_classical_theorems_come_first(name):
    figure, theorem = FIGURES[name]
    found = porism.discover(figure)
    assert found.asked is None
    assert theorem in said(found)[:3]


@pytest.mark.parametrize("name", FIGURES)
def test_discoveries_are_theorems(name):
    """Whatever the closure derives has a proof that the checker accepts."""
    found = porism.discover(FIGURES[name][0], limit=8)
    for fact in found.facts + found.more:
        for problem in found.problems(fact):
            result = porism.solve(problem, attempts=0 if fact.level else 2000)
            assert result.proved, prose.finding(fact)
            porism.check(result.proof, problem)


def test_the_question_is_found():
    """The figure alone suggests what an olympiad asks about it."""
    found = porism.discover(IMO_2000_P1)
    assert said(found)[:2] == ["M is the midpoint of PQ", "EP = EQ"] and found.asked == 2
    assert porism.discover(CEVA.replace("eqratio a f b f a q b q", "coll d e q")).asked == 0


def test_the_table_of_rediscoveries():
    """results/discover belongs to this version of the engine."""
    with open(ROOT / "results" / "discover" / "imo_ag_30.csv", encoding="utf-8") as handle:
        table = {row["name"]: row["place"] for row in csv.DictReader(handle)}
    for name, text in porism.read_problems(ROOT / "data" / "imo_ag_30.txt"):
        asked = porism.discover(text, limit=20).asked
        assert table[name] == ("none" if asked is None else str(asked))
    assert sum(place == "1" for place in table.values()) >= 15


def test_two_names_for_one_point():
    """The three perpendicular bisectors meet, so their intersections are one point."""
    figure = TRIANGLE + "p = on_bline p a b, on_bline p b c; q = on_bline q b c, on_bline q c a"
    found = porism.discover(figure)
    assert said(found)[0] == "P and Q are the same point"
    assert all("Q" not in text for text in said(found)[1:])
    for problem in found.problems(found.facts[0]):
        assert porism.solve(problem, attempts=0).proved


def test_a_picture_from_outside():
    """Coordinates and the drawn curves decide what is looked at."""
    figure = "a b c = triangle a b c; o = circumcenter o a b c; d = foot d o a b"
    at = {"a": (0, 0), "b": (4, 0), "c": (1, 3), "o": (2, 1), "d": (2, 0)}
    found = porism.discover(figure, at=at, drawn="a b, b c, c a, o d, o (a)")
    assert found.at == at
    assert "D is the midpoint of AB" in said(found)


def test_one_point_far_away():
    """Lines that are almost parallel do not make the rest of the figure small."""
    figure, theorem = FIGURES["Desargues"]
    at = {"a": (0, 3), "b": (-2, 0), "c": (2, 0), "o": (0, 1)}
    at |= {"d": (0, 2), "e": (-1.2, 0.4), "f": (1.22, 0.39)}

    def line(p, q):
        (x, y), (u, v) = at[p], at[q]
        return v - y, x - u, v * x - y * u

    for name, *ends in ("xabde", "ybcef", "zcafd"):
        (a, b, u), (c, d, v) = line(*ends[:2]), line(*ends[2:])
        at[name] = ((u * d - b * v) / (a * d - b * c), (a * v - u * c) / (a * d - b * c))
    assert at["y"][0] > 50
    assert theorem in said(porism.discover(figure, at=at))


def test_the_centre_of_a_circle_has_to_be_proved():
    """That four points lie on a circle does not say where its centre is."""
    figure = TRIANGLE + "e = foot e b c a; f = foot f c a b; m = midpoint m b c"
    found = porism.discover(figure)
    (circle,) = [fact for fact in found.facts + found.more if fact.centre]
    assert circle.centre == "m" and {goal.split()[0] for goal in circle.goals} == {"cyclic", "cong"}


def test_hidden_points_are_not_mentioned():
    """A point whose name starts with _ only carries the direction of a line."""
    figure = TRIANGLE + "_m = angle_bisector _m b a c; d = on_line d a _m, on_line d b c"
    found = porism.discover(figure)
    assert found.at.keys() == {"a", "b", "c", "_m", "d"}
    assert not any("_" in point for fact in found.facts for s in fact.points for point in s)


def test_nothing_to_say():
    found = porism.discover("a b c = triangle a b c")
    assert (found.facts, found.more) == ([], [])


def test_errors():
    with pytest.raises(ValueError):
        porism.discover("a b c = nonsense a b c")
    with pytest.raises(ValueError):  # three points of a line have no circle
        porism.discover("a b = segment a b; c = midpoint c a b; d = circle d a b c")


def test_the_command(capsys):
    assert main(["discover"]) == 0
    assert capsys.readouterr().out.splitlines()[0].split()[:6] == ["1", "G,", "H,", "O", "on", "a"]
    assert main(["discover", ALTITUDES, "--prove"]) == 0
    printed = capsys.readouterr().out
    assert "BC ⟂ AH" in printed and "proved and verified: 3 steps" in printed
    assert printed.rstrip().endswith("the question, AH ⟂ BC: number 1")
