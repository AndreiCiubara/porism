"""The parser, and the table of constructions against AlphaGeometry's own."""

from __future__ import annotations

import re
import sys
from pathlib import Path

import pytest
from problems import ALTITUDES

import porism
from porism.language import Fact, definitions

checker = sys.modules["porism.check"]
OFFICIAL = Path(__file__).parent / "data" / "alphageometry_defs.txt"
NUMBERS = {"s_angle", "triangle12"}  # written with other conventions; checked by hand below
ADDED = {"iso_trapezoid", "eqratio6"}  # from the table of Newclid


def official() -> dict[str, tuple[list[str], list[str]]]:
    """AlphaGeometry's defs.txt: the parameters of each construction and the facts it grants."""
    table = {}
    for block in re.split(r"\n\s*\n", OFFICIAL.read_text(encoding="utf-8").strip()):
        lines = [line.strip() for line in block.splitlines()]
        name, *params = lines[0].split()
        granted = lines[3] if len(lines) > 3 else ""  # some only draw points
        groups = (group.split(":", 1)[-1] for group in granted.split(";"))
        table[name] = params, [f.strip() for g in groups for f in g.split(",") if f.strip()]
    return table


def relations(facts: list[str], names: dict[str, str]) -> list:
    out = []
    for text in facts:
        predicate, *points = text.split()
        out += checker.statements(Fact(predicate, tuple(names.get(p, p) for p in points)))
    return out


def test_grants_nothing_that_alphageometry_does_not():
    """A construction that grants too much would make problems easier than they are."""
    table = official()
    assert len(table) > 60
    for name, definition in definitions().items():
        if name in NUMBERS | ADDED:
            continue
        params, facts = table[name]
        names = dict(zip(params, definition.params, strict=True))
        theirs = [form for forms in relations(facts, names) for form in forms]
        for forms in relations(list(definition.facts), {}):
            assert any(a.same_as(b) for a in forms for b in theirs), f"{name} grants too much"


def test_has_every_construction():
    assert set(official()) - {"="} <= set(definitions())


def test_constructions_with_numbers():
    table = definitions()
    assert table["triangle12"].facts == ("rconst a b a c 1 2",)
    assert table["s_angle"].facts == ("aconst a b x Y",)


def test_parse_and_print():
    problem = porism.parse(ALTITUDES, name="altitudes")
    assert problem.points == ["a", "b", "c", "h"]
    assert str(problem) == ALTITUDES
    assert [str(f) for f in problem.facts()] == ["perp h b a c", "perp h c a b"]


@pytest.mark.parametrize(
    "text",
    [
        "a b c = triangle a b c; d = nonsense d a b",
        "a b c = triangle a b c; a = midpoint a b c",
        "a b c = triangle a b c; d = midpoint d b z",
        "a b c triangle a b c",
    ],
)
def test_bad_input(text):
    with pytest.raises(ValueError):
        porism.parse(text)
    with pytest.raises(ValueError):
        porism.solve(f"{text} ? perp a b a c")


def test_the_engine_reads_what_the_parser_reads():
    """The engine prints the problem back in its proof; it must be the same problem."""
    root = Path(__file__).parent.parent / "data"
    problems = porism.read_problems(root / "imo_ag_30.txt")
    assert len(problems) == 30
    for name, text in problems:
        result = porism.solve(text, name=name, attempts=0)
        if result.proof:
            assert str(porism.parse(text)) == str(porism.parse(result.proof["problem"]))
