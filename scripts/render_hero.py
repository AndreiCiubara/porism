"""Draw the figures of the README: animated proofs, light and dark.

Every figure is a proof the engine finds while this script runs. For the first one the points are
placed by hand, so that the picture is easy to read; the script makes sure that every claim of the
proof is true on that diagram too.
"""

from __future__ import annotations

import cmath
import csv
import math
from pathlib import Path

import mpmath as mp

import porism
from porism.check import from_json, measure
from porism.draw import THEMES, Shape, svg

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "assets"
IMO = dict(porism.read_problems(ROOT / "data" / "imo_ag_30.txt"))


def reflect(p: complex, a: complex, b: complex) -> complex:
    u = (b - a) / abs(b - a)
    return a + ((p - a) / u).conjugate() * u


def meet(a: complex, b: complex, c: complex, d: complex) -> complex:
    u, v = b - a, d - c
    return a + ((c - a).conjugate() * v).imag / (u.conjugate() * v).imag * u


def circumcentre(a: complex, b: complex, c: complex) -> complex:
    u, v = b - a, c - a
    return a + 1j * (u * abs(v) ** 2 - v * abs(u) ** 2) / (2 * (u.conjugate() * v).imag)


def diagram_2011_p6() -> dict[str, complex]:
    """The circumcircle is the unit circle; A, B, C, P are given by their angles."""
    a, b, c, p = (cmath.exp(1j * math.radians(t)) for t in (79, 213, 323, 31))
    at = {"a": a, "b": b, "c": c, "o": 0j, "p": p, "q": p + 0.7j * p}
    for name, side in (("a", (b, c)), ("b", (c, a)), ("c", (a, b))):
        for point in "pq":
            at[point + name] = reflect(at[point], *side)
    for name, first, second in (("a1", "b", "c"), ("b1", "a", "c"), ("c1", "a", "b")):
        ends = [at[point + side] for side in (first, second) for point in "pq"]
        at[name] = meet(*ends)
    o1 = at["o1"] = circumcentre(at["a1"], at["b1"], at["c1"])
    at["x"] = at["x1"] = -o1 / abs(o1)  # the small circle touches the large one from inside
    at["l1"], at["l2"] = p - 0.85j * p, p + 0.95j * p  # the ends of the tangent, for drawing
    return at


def place(proof: dict, at: dict[str, complex]) -> dict:
    """The same proof on another diagram, if every claim is true there."""
    points = {name: (mp.mpf(z.real), mp.mpf(z.imag)) for name, z in at.items()}
    for step in proof["steps"]:
        error = abs(measure(from_json(step["claim"]), points)[0])
        if error > 1e-12:
            raise ValueError(f"not true on this diagram: {step['claim']}")
    return proof | {"points": {name: (z.real, z.imag) for name, z in at.items()}}


def solved(table: str) -> tuple[int, int, int]:
    """Problems proved, those proved without a new point, and all."""
    with open(ROOT / "results" / table, encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))
    good = [row for row in rows if row["verified"] == row["stands"] == "yes"]
    return len(good), sum(row["attempts"] == "0" for row in good), len(rows)


def write(name: str, proof: dict, **options) -> None:
    for theme in THEMES:
        path = OUT / f"{name}-{theme}.svg"
        path.write_text(svg(proof, theme, **options), encoding="utf-8")
    print(f"{path.name}: {path.stat().st_size // 1024} KB")


def hero() -> None:
    result = porism.solve(IMO["translated_imo_2011_p6"])
    first, _, problems = solved("first/hageo_409.csv")
    latest, _, _ = solved("latest/hageo_409.csv")
    imo, plain, thirty = solved("latest/imo_ag_30.csv")
    strong = [("l1", "l2"), ("a1", "b1"), ("b1", "c1"), ("c1", "a1")]
    write(
        "hero",
        place(result.proof, diagram_2011_p6()),
        title="IMO 2011, Problem 6",
        statement=[
            "ℓ touches the circumcircle of the acute triangle ABC. Reflect ℓ in the three sides.",
            "Show that the circle through the corners of the new triangle A₁B₁C₁ touches",
            "the circumcircle of ABC.",
        ],
        note=f"Stuck. Attempt {result.attempts} adds X₁, where two new circles meet",
        auxiliary=["x1"],
        minor=["q", "qa", "qb", "qc"],
        figure=440,
        extra=[(Shape("line", ends), "strong") for ends in strong],
        tiles=[
            (
                f"{imo} of {thirty}",
                "IMO problems of AlphaGeometry's",
                "benchmark, in 2 s on one core",
            ),
            (
                f"{latest} of {problems}",
                f"held-out problems ({first} at first",
                "contact); best published: 293",
            ),
            (f"{plain} of {thirty}", "need no new point; for", "AlphaGeometry's engine it is 14"),
            ("0", "neural networks; a second", "program verifies every proof"),
        ],
    )


def crossings(p: complex, q: complex, centre: complex, radius: float) -> tuple[complex, complex]:
    """Where a line meets a circle; first the point nearer to p."""
    u = (q - p) / abs(q - p)
    along = ((centre - p).conjugate() * u).real
    half = math.sqrt(radius**2 - abs(centre - p) ** 2 + along**2)
    return p + (along - half) * u, p + (along + half) * u


def diagram_2004_p1() -> dict[str, complex]:
    a, b, c, o = -0.6 + 3j, -1.5 + 0j, 1.5 + 0j, -0.3 + 0.6j
    m = crossings(b, a, o, abs(o - b))[1]
    n = crossings(a, c, o, abs(o - b))[0]
    r = meet(a, a + bisector(b - a, c - a), o, o + bisector(m - o, n - o))
    o1, o2 = circumcentre(b, m, r), circumcentre(c, n, r)
    at = {"a": a, "b": b, "c": c, "o": o, "m": m, "n": n, "r": r, "o1": o1, "o2": o2}
    return at | {"p": reflect(r, o1, o2)}


def bisector(u: complex, v: complex) -> complex:
    return u / abs(u) + v / abs(v)


def altitudes() -> None:
    text = "a b c = triangle a b c; h = on_tline h b a c, on_tline h c a b ? perp a h b c"
    proof = porism.solve(text).proof
    at = {"a": (0.62, 1.85), "b": (-1.0, 0.0), "c": (1.55, 0.0)}
    (ax, ay), (bx, _), (cx, _) = at["a"], at["b"], at["c"]
    at["h"] = (ax, (ax - bx) * (cx - ax) / ay)
    write(
        "altitudes",
        place(proof, {name: complex(*xy) for name, xy in at.items()}),
        title="The three altitudes of a triangle meet",
        statement=["H is on two of them. Show that it is on the third."],
        figure=300,
    )


def generalised() -> None:
    found = porism.generalize(IMO["translated_imo_2004_p1"])
    write(
        "imo-2004-p1",
        place(found.result.proof, diagram_2004_p1()),
        title="IMO 2004, Problem 1, without its midpoint",
        statement=[
            "A circle through B, with any centre O, meets AB again at M and AC at N. The bisectors",
            "of the angles BAC and MON meet at R. Show that the circles BMR and CNR meet",
            "again on BC. In the original, O is the midpoint of BC.",
        ],
        figure=380,
    )


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    altitudes()
    generalised()
    hero()
