"""Search for a proof with the C engine."""

from __future__ import annotations

import json
import math
import os
from collections.abc import Iterable, Iterator, Mapping
from dataclasses import dataclass, field

from porism import _engine
from porism.language import Problem, parse


def _use(sines: bool, squares: bool) -> int:
    return (1 if sines else 0) | (2 if squares else 0)


@dataclass
class Result:
    """What the search found.

    ``status`` is ``"proved"``, ``"open"`` (the budget ran out), ``"false"`` (the statement does not
    hold on the diagrams) or ``"no diagram"`` (the figure could not be drawn). ``attempts`` is 0
    when the statement follows from the figure as given.
    """

    name: str
    status: str
    attempts: int
    seconds: float
    auxiliary: list[str] = field(default_factory=list)
    proof: dict | None = None

    @property
    def proved(self) -> bool:
        return self.status == "proved"


def solve(
    problem: object,
    *,
    name: str = "",
    attempts: int = 20_000,
    seconds: float = 0.0,
    points: int = 4,
    contest: int = 64,
    byproducts: bool = True,
    sines: bool = True,
    squares: bool = True,
    seed: int = 1,
    threads: int | None = None,
    drafts: int = 4,
    ideas: Iterable[str] = (),
    at: Mapping[str, tuple[float, float]] | None = None,
) -> Result:
    """Prove a problem written in the AlphaGeometry language.

    An attempt adds ``points`` auxiliary points to the figure and closes it; each point is the best
    of ``contest`` random constructions. With ``byproducts``, failed attempts leave behind what they
    proved about the original figure. The outcome depends on ``seed`` and not on ``threads``, unless
    ``seconds`` cuts the search short. The proof is the shortest of ``drafts``; 0 returns none.
    ``ideas`` are tried first, one per attempt: each is one or more clauses that add points, such as
    ``"x = midpoint x a b; y = foot y x b c"``. A theorem may hold in one arrangement of the points
    and not in another, and so may a step of its proof: ``at`` gives the picture that the proof is
    to fit. Points can be missing there.
    """
    text = str(problem)
    name = name or getattr(problem, "name", "") or "theorem"
    nowhere = (math.nan, math.nan)
    xy = at and [float(x) for point in parse(text).points for x in at.get(point, nowhere)]
    out = json.loads(
        _engine.solve(
            name,
            text,
            use=_use(sines, squares),
            points=points,
            contest=contest,
            forget=not byproducts,
            attempts=attempts,
            seconds=seconds,
            threads=threads or min(os.cpu_count() or 1, 64),
            seed=seed,
            drafts=drafts,
            ideas=list(ideas),
            xy=xy or None,
        ),
        strict=False,
    )
    if out["status"] == "error":
        raise ValueError(out["message"])
    return Result(
        name, out["status"], out["attempts"], out["seconds"], out["auxiliary"], out.get("proof")
    )


@dataclass
class Finding:
    """Something that is always true about a figure.

    ``kind`` says how to read ``points``; :func:`porism.prose.finding` makes a sentence of it.
    ``goals`` are the statements that have to be proved, in the language of the problems. They can
    need a point that the figure does not name, and ``extra`` constructs it. ``level`` counts the
    rounds of theorems that lead there; ``None`` means that they do not, and that it takes a new
    point to prove the fact.
    """

    kind: str
    points: list[list[str]]
    goals: list[str]
    level: int | None
    score: float
    extra: list[str] = field(default_factory=list)
    curves: list[str] = field(default_factory=list)
    centre: str | None = None
    touch: str | None = None
    ratio: tuple[int, int] | None = None
    degrees: int | None = None
    features: list[float] = field(default_factory=list, repr=False)
    asked: bool = False


@dataclass
class Discovery:
    """The theorems of a figure, the most interesting first, and more that follows from them.

    ``at`` is the picture. If the figure came with a question, ``asked`` is the place in
    ``facts + more`` that answers it: 0 if the constructions already say it, ``None`` if nothing in
    the list does.
    """

    figure: Problem
    at: dict[str, tuple[float, float]]
    facts: list[Finding]
    more: list[Finding]
    asked: int | None = None

    def problems(self, finding: Finding) -> list[str]:
        """What has to be proved, as problems for :func:`solve` that come with the picture."""
        clauses = []
        for clause in self.figure.clauses:
            names = [f"{p}@{self.at[p][0]:.12g}_{self.at[p][1]:.12g}" for p in clause.points]
            clauses.append(f"{' '.join(names)} = {', '.join(map(str, clause.calls))}")
        return [f"{'; '.join(clauses + finding.extra)} ? {goal}" for goal in finding.goals]


def discover(
    problem: object,
    *,
    at: Mapping[str, tuple[float, float]] | None = None,
    drawn: str | None = None,
    limit: int = 20,
    sines: bool = True,
    squares: bool = True,
) -> Discovery:
    """What is always true about a figure, apart from what its construction says.

    The figure is drawn, moved a little, and what stays true is collected; then the closure tells
    how deep each fact lies. A goal is not used, except to choose the picture. ``at`` gives the
    picture instead, and ``drawn`` the lines and circles that it shows: ``"a b, a b c, o (a)"`` is a
    segment, the circle through three points and the circle around o through a. With ``limit=0``,
    ``facts`` holds every true fact with its ``features``.
    """
    figure = parse(str(problem))
    xy = None if at is None else [float(x) for name in figure.points for x in at[name]]
    out = json.loads(_engine.discover(str(problem), xy, drawn, _use(sines, squares), limit))
    if out["status"] == "error":
        raise ValueError(out["message"])
    if out["rounds"] < 0:
        raise ValueError("the figure contradicts its own construction")
    asked = out.get("asked", -1)
    return Discovery(
        figure,
        {name: (x, y) for name, (x, y) in out["picture"].items()},
        [_finding(fact) for fact in out["facts"]],
        [_finding(fact) for fact in out.get("more", [])],
        None if asked < 0 else asked,
    )


def _finding(fact: dict) -> Finding:
    return Finding(
        kind=fact["kind"],
        points=fact["points"],
        goals=fact["goals"],
        level=None if fact["level"] < 0 else fact["level"],
        score=fact["score"],
        extra=fact.get("with", []),
        curves=fact.get("curves", []),
        centre=fact.get("centre"),
        touch=fact.get("touch"),
        ratio=tuple(fact["ratio"]) if "ratio" in fact else None,
        degrees=fact.get("degrees"),
        features=fact.get("features", []),
        asked=bool(fact.get("asked")),
    )


def invent(
    seed: int, figures: int = 100, *, attempts: int = 64, sines: bool = True, squares: bool = True
) -> Iterator[tuple[str, list[str]]]:
    """Theorems about random figures that the engine proves only with auxiliary points.

    Yields the statement and the points. This is AlphaGeometry's source of training data: close a
    figure, close it again with more points, and keep the facts about the first figure that only the
    second one proves.
    """
    for line in _engine.examples(seed, figures, attempts, _use(sines, squares)).splitlines():
        example = json.loads(line)
        yield example["problem"], example["auxiliary"]


def audit(
    seed: int,
    figures: int = 1000,
    *,
    points: int = 3,
    attempts: int = 300,
    sines: bool = True,
    squares: bool = True,
) -> dict:
    """What the engine misses.

    Draws random figures with up to ``points`` constructions added to a triangle or quadrangle,
    lists the simple facts (collinear, concyclic, equal, parallel, perpendicular) that are true on
    two different diagrams, and counts those the closure does not derive. The simplest miss of each
    figure is then searched for; ``open`` holds those that are not found.
    """
    return json.loads(_engine.audit(seed, figures, points, attempts, _use(sines, squares)))
