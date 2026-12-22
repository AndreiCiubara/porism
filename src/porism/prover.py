"""Search for a proof with the C engine."""

from __future__ import annotations

import json
import os
from collections.abc import Iterable, Iterator
from dataclasses import dataclass, field

from porism import _engine


def _use(sines: bool, squares: bool) -> int:
    return (1 if sines else 0) | (2 if squares else 0)


@dataclass
class Result:
    """What the search found.

    ``status`` is ``"proved"``, ``"open"`` (the budget ran out), ``"false"`` (the statement does not
    hold on the diagrams) or ``"no diagram"`` (the figure could not be drawn). ``attempts`` is 0 when
    the statement follows from the figure as given.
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
) -> Result:
    """Prove a problem written in the AlphaGeometry language.

    An attempt adds ``points`` auxiliary points to the figure and closes it; each point is the best
    of ``contest`` random constructions. With ``byproducts``, failed attempts leave behind what they
    proved about the original figure. The outcome depends on ``seed`` and not on ``threads``, unless
    ``seconds`` cuts the search short. The proof is the shortest of ``drafts``; 0 returns none.
    ``ideas`` are tried first, one per attempt: each is one or more clauses that add points, such as
    ``"x = midpoint x a b; y = foot y x b c"``.
    """
    text = str(problem)
    name = name or getattr(problem, "name", "") or "theorem"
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
        ),
        strict=False,
    )
    if out["status"] == "error":
        raise ValueError(out["message"])
    return Result(
        name, out["status"], out["attempts"], out["seconds"], out["auxiliary"], out.get("proof")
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
