"""Fit the score that sorts discoveries: which true fact would a problem-setter ask about?

Every benchmark problem is a figure and a question. The engine lists all true facts of the figure,
and a conditional logit model learns to pick the question out of them:

    P(fact i is the question) = exp(w . features_i) / sum_j exp(w . features_j)

Fitted on JGEX-AG-231, IMO-AG-30 and IMO-95; HAGeo-409 only tests it. With --write, the weights go
into engine/discover.c. Needs numpy and the held-out files (scripts/fetch_benchmarks.py).
"""

from __future__ import annotations

import re
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from porism import discover, read_problems

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "engine" / "discover.c"
# a textbook figure counts a third of an olympiad problem; IMO-AG-30 is nearly contained in IMO-95
TRAIN = {"jgex_ag_231.txt": 0.35, "imo_ag_30.txt": 0.5, "held_out/imo_95.txt": 1.0}
TEST = "held_out/hageo_409.txt"
STRENGTH = 3.0  # of the pull towards the prior

# Guesses from before any fit. Where the problems say nothing, they stay.
PRIOR = {
    "K_SAME": 8.8, "K_LINE": 8.0, "K_CIRCLE": 7.6, "K_MEET": 8.0, "K_TANGENT": 7.2, "K_TOUCH": 8.48,
    "K_EQUILATERAL": 8.8, "K_SQUARE": 8.8, "K_RECTANGLE": 7.6, "K_RHOMBUS": 7.6,
    "K_PARALLELOGRAM": 6.08, "K_MIDPOINT": 6.8, "K_BISECTOR": 5.76, "K_ISOGONAL": 5.12,
    "K_PERPENDICULAR": 5.92, "K_PARALLEL": 5.6, "K_EQUAL": 5.28, "K_ANGLE": 5.44, "K_RATIO": 4.0,
    "K_SIMILAR": 3.2, "K_CORNERS": 2.72, "F_OPEN": 2.4, "F_LEVEL2": 0.64, "F_LEVEL3": 1.28,
    "F_DEEP": 1.92, "F_RIGID": -3.2, "F_MORE": 0.32, "F_LAST": 0.4, "F_LAST2": 0.16, "F_LATE": 0.8,
    "F_SIGHT": 2.4, "F_JOINED": 0.32,
}  # fmt: skip

Example = tuple[np.ndarray, np.ndarray]  # features of every fact; whether it is the question


def names() -> list[str]:
    """The features, in the order of the engine."""
    text = SOURCE.read_text(encoding="utf-8")
    kinds = re.search(r"typedef enum \{([^}]*)NKIND\s*\} kind_id;", text).group(1)
    rest = re.search(r"enum \{\s*(F_OPEN = NKIND[^}]*)NFEATURE", text).group(1)
    return re.findall(r"^\s*([KF]_\w+)", kinds + rest, flags=re.M)


def example(text: str) -> Example | None:
    try:
        found = discover(text, limit=0)
    except ValueError:
        return None
    # no question is about a point without a name
    facts = [fact for fact in found.facts if not fact.extra]
    asked = np.array([fact.asked for fact in facts], bool)
    return (np.array([fact.features for fact in facts]), asked) if asked.any() else None


def load(pool: ProcessPoolExecutor, file: str) -> list[Example]:
    problems = [text for _, text in read_problems(ROOT / "data" / file)]
    found = [e for e in pool.map(example, problems, chunksize=8) if e]
    print(f"{file}: the question is among the facts of {len(found)} of {len(problems)} figures")
    return found


def fit(data: list[Example], weights: np.ndarray, prior: np.ndarray) -> np.ndarray:
    """Penalised likelihood. If several facts answer the question, any of them will do, and their
    share in the likelihood is fixed from step to step; what is left is convex (Newton)."""
    w = prior.copy()
    for _ in range(60):
        gradient = STRENGTH * (w - prior)
        hessian = STRENGTH * np.eye(len(w))
        for (x, asked), weight in zip(data, weights, strict=True):
            p = np.exp(x @ w - (x @ w).max())
            p, q = p / p.sum(), p * asked / (p * asked).sum()
            mean = p @ x
            gradient += weight * (mean - q @ x)
            hessian += weight * ((x * p[:, None]).T @ x - np.outer(mean, mean))
        w -= np.linalg.solve(hessian, gradient)
    return w


def blind(
    data: list[Example],
    weights: np.ndarray,
    prior: np.ndarray,
    test: list[Example],
    hide: list[int],
) -> tuple[list[Example], np.ndarray]:
    """The same fit on facts that do not show some of their features."""

    def cover(examples: list[Example]) -> list[Example]:
        return [(np.delete(x, hide, axis=1), asked) for x, asked in examples]

    return cover(test), fit(cover(data), weights, np.delete(prior, hide))


def report(name: str, data: list[Example], w: np.ndarray) -> None:
    place = np.array([1 + (x @ w > (x @ w)[asked].max() + 1e-9).sum() for x, asked in data])
    print(
        f"{name}: first {(place == 1).mean():.1%}, among three {(place <= 3).mean():.1%}, "
        f"among ten {(place <= 10).mean():.1%}"
    )


def main() -> int:
    features = names()
    prior = np.array([PRIOR.get(name, 0.0) for name in features])
    with ProcessPoolExecutor() as pool:
        parts = [load(pool, file) for file in TRAIN]
        test = load(pool, TEST)
    data = [e for part in parts for e in part]
    weights = np.repeat(list(TRAIN.values()), [len(part) for part in parts])
    w = fit(data, weights, prior)
    order = [features.index(name) for name in ("F_LAST", "F_LAST2", "F_LATE", "F_BASE")]
    print("\nThe question, among all true facts of its figure, corollaries included:")
    report("guess, train", data, prior)
    report("guess, test", test, prior)
    report("fitted, train", data, w)
    report("fitted, test", test, w)
    report(
        "fitted without the order of construction, test", *blind(data, weights, prior, test, order)
    )
    print(f"first by chance, test: {np.mean([asked.mean() for _, asked in test]):.1%}")
    rows = [f"    [{name}] = {value:.2f}," for name, value in zip(features, w, strict=True)]
    print("\n" + "\n".join(rows))
    if "--write" in sys.argv:
        text = SOURCE.read_text(encoding="utf-8")
        head, start, rest = text.partition("static const double weight[NFEATURE] = {\n")
        text = head + start + "\n".join(rows) + rest[rest.index("\n};") :]
        SOURCE.write_text(text, encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
