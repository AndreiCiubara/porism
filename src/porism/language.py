"""The AlphaGeometry problem language, read independently of the C engine.

    a b c = triangle a b c; h = on_tline h b a c, on_tline h c a b ? perp a h b c

The table of constructions is the only thing shared with the engine: both read
``definitions.inc``, the engine by compiling it and this module as text.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from functools import lru_cache
from importlib import resources

# other systems' names for similar and congruent mirror images; here the picture decides
MIRRORED = {"simtrir": "simtri", "contrir": "contri"}


@dataclass(frozen=True)
class Fact:
    """A predicate applied to points, for example ``perp a h b c``."""

    predicate: str
    args: tuple[str, ...]
    numbers: tuple[int, ...] = ()

    def __str__(self) -> str:
        return " ".join([self.predicate, *self.args, *map(str, self.numbers)])


@dataclass(frozen=True)
class Definition:
    """A construction: its parameters, the points it creates and the facts it grants."""

    name: str
    params: tuple[str, ...]
    made: tuple[str, ...]
    facts: tuple[str, ...]


@dataclass(frozen=True)
class Call:
    """One use of a construction, with every argument spelled out."""

    name: str
    args: tuple[str, ...]

    def __str__(self) -> str:
        return " ".join([self.name, *self.args])


@dataclass
class Clause:
    """New points and the one or more constructions that place them."""

    points: tuple[str, ...]
    calls: tuple[Call, ...]

    def __str__(self) -> str:
        return f"{' '.join(self.points)} = {', '.join(map(str, self.calls))}"

    def facts(self) -> list[Fact]:
        """The hypotheses this clause adds."""
        out = []
        for call in self.calls:
            definition = definitions()[call.name]
            value = dict(zip(definition.params, call.args, strict=True))
            for text in definition.facts:
                predicate, *names = text.split()
                points = tuple(value[n] for n in names if n in value and not n.isupper())
                numbers = tuple(int(value.get(n, n)) for n in names if n.isupper() or n.isdigit())
                out.append(Fact(predicate, points, numbers))
        return out


@dataclass
class Problem:
    """A figure described by clauses, and possibly a statement to prove about it."""

    clauses: list[Clause]
    goal: Fact | None = None
    name: str = ""
    points: list[str] = field(default_factory=list)

    def __str__(self) -> str:
        text = "; ".join(map(str, self.clauses))
        return f"{text} ? {self.goal}" if self.goal else text

    def facts(self) -> list[Fact]:
        """All hypotheses, in order."""
        return [fact for clause in self.clauses for fact in clause.facts()]


@lru_cache(maxsize=1)
def definitions() -> dict[str, Definition]:
    """The table of constructions, by name."""
    text = resources.files("porism").joinpath("definitions.inc").read_text(encoding="utf-8")
    table = {}
    for name, params, made, facts in re.findall(
        r'^DEF\("([^"]*)", "([^"]*)", "([^"]*)", "([^"]*)",', text, flags=re.M
    ):
        table[name] = Definition(
            name,
            tuple(params.split()),
            tuple(made.split()),
            tuple(f for f in facts.split(", ") if f),
        )
    return table


def parse(text: str, name: str = "") -> Problem:
    """Read a problem. Raises ``ValueError`` on anything that is not in the language."""
    body, _, goal_text = text.partition("?")
    problem = Problem([], name=name)
    for chunk in filter(None, (c.strip() for c in body.split(";"))):
        left, equals, right = chunk.partition("=")
        points = tuple(p.partition("@")[0] for p in left.split())
        if not equals or not points:
            raise ValueError(f"expected 'points = construction': {chunk!r}")
        for point in points:
            if point in problem.points:
                raise ValueError(f"point defined twice: {point}")
            problem.points.append(point)
        problem.clauses.append(
            Clause(
                points, tuple(_call(c.split(), points, problem.points) for c in right.split(","))
            )
        )
    if goal_text.strip():
        predicate, *args = goal_text.split()
        predicate = MIRRORED.get(predicate, predicate)
        numbers = tuple(int(a) for a in args if a not in problem.points)
        problem.goal = Fact(predicate, tuple(a for a in args if a in problem.points), numbers)
    return problem


def _call(words: list[str], new: tuple[str, ...], known: list[str]) -> Call:
    if not words or words[0] not in definitions():
        raise ValueError(f"unknown construction: {' '.join(words)!r}")
    definition = definitions()[words[0]]
    args = words[1:]
    if len(args) == len(definition.params) - len(definition.made) and len(new) == len(
        definition.made
    ):
        made, given = iter(new), iter(args)
        args = [next(made) if p in definition.made else next(given) for p in definition.params]
    if len(args) != len(definition.params):
        raise ValueError(
            f"{definition.name} takes {len(definition.params)} arguments: {' '.join(words)!r}"
        )
    for param, arg in zip(definition.params, args, strict=True):
        if not param.isupper() and arg not in known:
            raise ValueError(f"unknown point: {arg}")
    return Call(definition.name, tuple(args))


def read_problems(path: str) -> list[tuple[str, str]]:
    """Read a benchmark file: a line with the name, then a line with the problem."""
    with open(path, encoding="utf-8") as handle:
        lines = [line.strip() for line in handle if line.strip() and not line.startswith("#")]
    return list(zip(lines[::2], lines[1::2], strict=True))
