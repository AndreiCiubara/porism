"""Search for a proof with the C engine."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field

from porism import _engine

BASE, SINES, SQUARES = 0, 1, 2


@dataclass
class Result:
    """What the search found.

    ``status`` is ``"proved"``, ``"open"`` (the budget ran out) or ``"no diagram"``. ``attempts`` is
    0 when the statement follows from the figure as given.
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
    contest: int = 8,
    byproducts: bool = True,
    sines: bool = True,
    squares: bool = True,
    seed: int = 1,
    threads: int | None = None,
    drafts: int = 4,
) -> Result:
    """Prove a problem written in the AlphaGeometry language.

    An attempt adds ``points`` auxiliary points to the figure and closes it; each point is the best
    of ``contest`` random constructions. With ``byproducts``, failed attempts leave behind what they
    proved about the original figure. The outcome depends on ``seed`` and not on ``threads``, unless
    ``seconds`` cuts the search short. The proof is the shortest of ``drafts``; 0 returns none.
    """
    text = str(problem)
    name = name or getattr(problem, "name", "") or "theorem"
    out = json.loads(
        _engine.solve(
            name,
            text,
            use=(SINES if sines else BASE) | (SQUARES if squares else BASE),
            points=points,
            contest=contest,
            forget=not byproducts,
            attempts=attempts,
            seconds=seconds,
            threads=threads or min(os.cpu_count() or 1, 64),
            seed=seed,
            drafts=drafts,
        ),
        strict=False,
    )
    if out["status"] == "error":
        raise ValueError(out["message"])
    return Result(
        name, out["status"], out["attempts"], out["seconds"], out["auxiliary"], out.get("proof")
    )
