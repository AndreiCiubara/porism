"""More theorems, or better guesses? Three experiments, each with a table in ``results/``.

strength    How many problems follow without a new point, as the engine learns more theorems.
search      How many are proved within a number of attempts, with one part of the engine or of the
            search removed at a time.
proposals   On the engine closest to AlphaGeometry's, three ways to choose the points: at random, by
            the contest on the diagram, and by the language model of this repository.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import json
import multiprocessing
import os
import random
import time
import zlib
from collections.abc import Iterable
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path

import porism

ROOT = Path(__file__).resolve().parent.parent
SETS = {
    "IMO-AG-30": "imo_ag_30.txt",
    "JGEX-AG-231": "jgex_ag_231.txt",
    "HAGeo-409": "held_out/hageo_409.txt",
    "IMO-95": "held_out/imo_95.txt",
}
ENGINES = {
    "base": {"sines": False, "squares": False},
    "with squares": {"sines": False},
    "with sines": {"squares": False},
    "full": {},
}
WITHOUT = {
    "full": {},
    "without by-products": {"byproducts": False},
    "without contests": {"contest": 1},
    "without squares": {"squares": False},
    "without sines": {"sines": False},
    "base engine": {"sines": False, "squares": False},
    "base engine, blind search": {
        "sines": False,
        "squares": False,
        "contest": 1,
        "byproducts": False,
    },
}
BASE = {"sines": False, "squares": False, "byproducts": False}
Problems = list[tuple[str, str]]


def load(name: str) -> Problems:
    return list(porism.read_problems(ROOT / "data" / SETS[name]))


def solve(problem: tuple[str, str], **options) -> tuple[str, int | str]:
    """The number of the attempt that proved a problem, 0 if none was needed, or nothing."""
    result = porism.solve(problem[1], threads=1, drafts=0, **options)
    return problem[0], result.attempts if result.proved else ""


def write(name: str, header: list[str], rows: Iterable[Iterable]) -> None:
    with open(ROOT / "results" / name, "w", encoding="utf-8", newline="") as handle:
        out = csv.writer(handle, lineterminator="\n")
        out.writerow(header)
        out.writerows(rows)


def strength(args: argparse.Namespace) -> None:
    rows = []
    for name in SETS:
        problems = load(name)
        for engine, options in ENGINES.items():
            start = time.perf_counter()
            proved = sum(solve(p, attempts=0, **options)[1] == 0 for p in problems)
            seconds = time.perf_counter() - start
            rows.append([name, len(problems), engine, proved, f"{seconds:.2f}"])
            print(*rows[-1], flush=True)
    write("strength.csv", ["benchmark", "problems", "engine", "proved", "seconds"], rows)


def search(args: argparse.Namespace) -> None:
    problems, rows = load("HAGeo-409"), []
    with ProcessPoolExecutor(args.jobs) as pool:
        for variant, options in WITHOUT.items():
            run = partial(solve, attempts=args.attempts, **options)
            found = list(pool.map(run, problems))
            rows += [[variant, *row] for row in sorted(found)]
            print(f"{variant}: {sum(a != '' for _, a in found)} of {len(problems)}", flush=True)
    write("search.csv", ["variant", "problem", "attempts"], rows)


def held_out_theorems(count: int) -> Problems:
    """Invented theorems that ``train.py`` keeps away from the model."""
    with gzip.open(ROOT / "data" / "synthetic" / "examples.jsonl.gz", "rt") as handle:
        texts = {json.loads(line)[0] for line in handle}
    apart = sorted(t for t in texts if zlib.crc32(t.encode()) % 128 == 0)
    random.Random(0).shuffle(apart)
    return [(f"invented_{i}", t) for i, t in enumerate(apart[:count])]


def ask(problem: tuple[str, str], attempts: int, path: str) -> tuple[str, int | str]:
    """Prove a problem with the constructions that the language model writes.

    The likeliest ideas come first, and every attempt gets as many as make four points, like the
    attempts of the other two ways.
    """
    import torch

    from porism.model import Model, TooLong, ideas, pack

    global _model
    if "_model" not in globals():
        torch.set_num_threads(1)
        _model = Model.load(path)
    if solve(problem, attempts=0, **BASE)[1] == 0:
        return problem[0], 0
    try:
        with torch.autocast("cpu", dtype=torch.bfloat16):
            found = ideas(_model, problem[1], 4 * attempts)
    except TooLong:
        return problem[0], ""
    suggested = pack(found, porism.parse(problem[1]).points)[:attempts]
    return solve(problem, attempts=len(suggested), ideas=suggested, **BASE)


def proposals(args: argparse.Namespace) -> None:
    sets = {"invented": held_out_theorems(args.invented)}
    sets |= {name: load(name) for name in ("IMO-AG-30", "HAGeo-409")}
    ways = {
        "at random": partial(solve, attempts=args.attempts, contest=1, **BASE),
        "contest": partial(solve, attempts=args.attempts, **BASE),
        "language model": partial(ask, attempts=args.attempts, path=str(args.model)),
    }
    rows = []
    with ProcessPoolExecutor(args.jobs, multiprocessing.get_context("spawn")) as pool:
        for name, problems in sets.items():
            for way, run in ways.items():
                found = list(pool.map(run, problems))
                rows += [[name, way, *row] for row in sorted(found)]
                solved = sum(a != "" for _, a in found)
                print(f"{name}, {way}: {solved} of {len(problems)}", flush=True)
    write("proposals.csv", ["set", "proposals", "problem", "attempts"], rows)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("experiment", choices=["strength", "search", "proposals"])
    parser.add_argument("--attempts", type=int, help="budget per problem (search 2048, else 256)")
    parser.add_argument("--jobs", type=int, default=os.cpu_count())
    parser.add_argument("--model", type=Path, default=ROOT / "src" / "porism" / "model.pt")
    parser.add_argument("--invented", type=int, default=400, help="how many invented theorems")
    args = parser.parse_args()
    args.attempts = args.attempts or (2048 if args.experiment == "search" else 256)
    globals()[args.experiment](args)


if __name__ == "__main__":
    main()
