"""What a theorem did not need.

AlphaGeometry's proof of IMO 2004 P1 never used that O is the midpoint of BC, and so it proved more
than the problem asked. That was noticed by reading the proof. Here the same is done on purpose. A
point is placed by one or two curves, such as a line and a circle; take one of them away, draw the
figure again, and see whether the theorem survives. What is left at the end is a statement from
which no single hypothesis can be dropped any more, as far as the search can tell.
"""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import dataclass, field

from porism.check import check, holds
from porism.language import Call, Clause, Fact, Problem, parse
from porism.prover import Result, solve

# A construction of one point, as the curves that meet there. In the second table any two of the
# three curves fix the point and imply the third.
CROSSING = {
    "midpoint x a b": "on_line x a b, on_bline x a b",
    "mirror x a b": "on_line x a b, on_circle x b a",
    "reflect x a b c": "on_circle x b a, on_circle x c a",
    "foot x a b c": "on_tline x a b c, on_line x b c",
    "intersection_ll x a b c d": "on_line x a b, on_line x c d",
    "intersection_lp x a b c m n": "on_line x a b, on_pline x c m n",
    "intersection_lt x a b c d e": "on_line x a b, on_tline x c d e",
    "intersection_pp x a b c d e f": "on_pline x a b c, on_pline x d e f",
    "intersection_tt x a b c d e f": "on_tline x a b c, on_tline x d e f",
    "intersection_lc x a o b": "on_line x a b, on_circle x o b",
    "intersection_cc x o w a": "on_circle x o a, on_circle x w a",
    "parallelogram a b c x": "on_pline x c a b, on_pline x a b c",
    "eq_triangle x b c": "on_circle x b c, on_circle x c b",
    "nsquare x a b": "on_circle x a b, on_tline x a a b",
    "psquare x a b": "on_circle x a b, on_tline x a a b",
    "shift x b c d": "eqdistance x b c d, eqdistance x c b d",
}
ANY_TWO = {
    "circle x a b c": "on_bline x a b, on_bline x b c, on_bline x a c",
    "circumcenter x a b c": "on_bline x a b, on_bline x b c, on_bline x a c",
    "orthocenter x a b c": "on_tline x a b c, on_tline x b c a, on_tline x c a b",
    "incenter x a b c": "angle_bisector x b a c, angle_bisector x a b c, angle_bisector x a c b",
    "excenter x a b c": "angle_bisector x b a c, angle_bisector x a b c, angle_bisector x a c b",
}
# Several points at once, one after another.
ONE_BY_ONE = {
    "incenter2 x y z i a b c": (
        "i = incenter i a b c; x = foot x i b c; y = foot y i c a; z = foot z i a b"
    ),
    "excenter2 x y z i a b c": (
        "i = excenter i a b c; x = foot x i b c; y = foot y i c a; z = foot z i a b"
    ),
    "centroid x y z i a b c": (
        "x = midpoint x b c; y = midpoint y c a; z = midpoint z a b; "
        "i = on_line i a x, on_line i b y"
    ),
    "ninepoints x y z i a b c": (
        "x = midpoint x b c; y = midpoint y c a; z = midpoint z a b; i = circle i x y z"
    ),
    "square a b x y": (
        "x = on_circle x b a, on_tline x b a b; y = on_pline y x a b, on_pline y a b x"
    ),
}
# The figure at the beginning.
WEAKER_FIGURES = {
    "iso_triangle a b c": ["triangle a b c"],
    "r_triangle a b c": ["triangle a b c"],
    "risos a b c": ["r_triangle a b c", "iso_triangle a b c"],
    "ieq_triangle a b c": ["iso_triangle a b c", "iso_triangle b c a", "iso_triangle c a b"],
    "triangle12 a b c": ["triangle a b c"],
    "trapezoid a b c d": ["quadrangle a b c d"],
    "eq_quadrangle a b c d": ["quadrangle a b c d"],
    "eqdia_quadrangle a b c d": ["quadrangle a b c d"],
    "eq_trapezoid a b c d": ["trapezoid a b c d", "eq_quadrangle a b c d"],
    "iso_trapezoid a b c d": ["trapezoid a b c d", "eq_quadrangle a b c d"],
    "r_trapezoid a b c d": ["trapezoid a b c d"],
}


@dataclass
class Place:
    """How one clause places its points: the curves through a new point, or a starting figure."""

    points: tuple[str, ...]
    curves: tuple[str, ...]
    figure: str = ""
    any_two: bool = False

    def __str__(self) -> str:
        if self.figure:
            how = self.figure
        elif self.any_two:
            how = ", ".join(self.curves[:2])
        else:
            how = ", ".join(self.curves) or f"free {self.points[0]}"
        return f"{' '.join(self.points)} = {how}"

    def weaker(self) -> Iterator[Place]:
        """Every way to ask for one thing less."""
        if self.figure:
            words = self.figure.split()
            for pattern, figures in WEAKER_FIGURES.items():
                name, *params = pattern.split()
                if name == words[0]:
                    for figure in figures:
                        yield Place(self.points, (), _fill(figure, params, words[1:]))
        elif self.any_two:
            for curve in self.curves:
                yield Place(self.points, (curve,))
        else:
            for i in range(len(self.curves)):
                yield Place(self.points, self.curves[:i] + self.curves[i + 1 :])


@dataclass
class Generalization:
    """A theorem and a stronger one.

    ``dropped`` lists hypotheses that the general theorem does without; on its diagram they are
    false. ``unused`` names points that nothing depends on. ``open`` lists weaker statements that
    look true but were not proved within the budget.
    """

    problem: str
    general: str
    dropped: list[Fact] = field(default_factory=list)
    unused: list[str] = field(default_factory=list)
    open: list[str] = field(default_factory=list)
    result: Result | None = None


def _fill(pattern: str, params: list[str], values: list[str]) -> str:
    value = dict(zip(params, values, strict=True))
    return " ".join(value.get(word, word) for word in pattern.replace(",", " ,").split()).replace(
        " ,", ","
    )


def _expand(clause: Clause) -> Iterator[Place]:
    for call in clause.calls:
        for pattern, text in ONE_BY_ONE.items():
            name, *params = pattern.split()
            if name == call.name:
                for part in _clauses(_fill(text.replace(";", " ;"), params, [*call.args])):
                    yield from _expand(part)
                return
    if len(clause.points) > 1:
        yield Place(clause.points, (), str(clause.calls[0]))
        return
    curves: list[str] = []
    any_two = False
    for call in clause.calls:
        for table in (CROSSING, ANY_TWO):
            for pattern, text in table.items():
                name, *params = pattern.split()
                if name == call.name:
                    curves += _fill(text, params, [*call.args]).split(", ")
                    any_two = table is ANY_TWO and len(clause.calls) == 1
                    break
            else:
                continue
            break
        else:
            curves.append(str(call))
    yield Place(clause.points, () if clause.calls[0].name == "free" else tuple(curves), "", any_two)


def _clauses(text: str) -> list[Clause]:
    """Clauses that mention points defined elsewhere."""
    clauses = []
    for chunk in text.split(";"):
        left, _, right = chunk.partition("=")
        calls = tuple(Call(w[0], tuple(w[1:])) for w in (c.split() for c in right.split(",")))
        clauses.append(Clause(tuple(left.split()), calls))
    return clauses


def _text(places: list[Place], goal: Fact) -> str:
    return "; ".join(map(str, places)) + f" ? {goal}"


def _needed(places: list[Place], goal: Fact) -> list[Place]:
    """Leave out the points that nothing refers to."""
    kept: list[Place] = []
    wanted = set(goal.args)
    for place in reversed(places):
        if wanted & set(place.points):
            kept.append(place)
            wanted |= {w for text in (*place.curves, place.figure) for w in text.split()}
    return kept[::-1]


def _prove(text: str, attempts: int, seed: int) -> Result:
    result = Result("", "open", 0, 0.0)
    for again in range(4):  # a figure can have several shapes, and the theorem can hold on one
        result = solve(text, attempts=attempts, seed=seed + 100 * again, threads=None)
        if result.status in ("proved", "open"):
            break
    return result


def _facts(places: list[Place]) -> list[Fact]:
    return parse("; ".join(map(str, places))).facts()


def generalize(
    problem: Problem | str, *, attempts: int = 1000, seed: int = 1, backwards: bool = False
) -> Generalization:
    """Drop hypotheses one after another for as long as the theorem can still be proved.

    The outcome can depend on the order, since a theorem may survive without either of two
    hypotheses and not without both. Every proof on the way is verified by the checker.
    """
    original = parse(str(problem))
    if original.goal is None:
        raise ValueError("the problem has no goal")
    goal = original.goal
    every = [place for clause in original.clauses for place in _expand(clause)]
    places = _needed(every, goal)
    kept = {p for place in places for p in place.points}
    out = Generalization(str(original), "", unused=[p for p in original.points if p not in kept])
    best = _prove(_text(places, goal), attempts, seed)
    if not best.proved:
        out.general, out.result = _text(places, goal), best
        return out

    order = list(range(len(places)))
    for i in reversed(order) if backwards else order:
        loosened = True
        while loosened:
            loosened = False
            for place in places[i].weaker():
                trial = [*places[:i], place, *places[i + 1 :]]
                text = _text(trial, goal)
                result = _prove(text, attempts, seed)
                if result.status == "open":
                    out.open.append(text)
                if not result.proved or not result.proof:
                    continue
                check(result.proof, text)
                remaining = _facts(trial)
                lost = [
                    f
                    for f in _facts(places)
                    if f not in remaining and not holds(f, result.proof["points"])
                ]
                if not lost:
                    continue  # the hypothesis followed from the others
                out.dropped += lost
                places, best, loosened = trial, result, True
                break
    places = _needed(places, goal)
    out.general = _text(places, goal)
    out.result = _prove(out.general, attempts, seed) if out.dropped or out.unused else best
    return out
