"""Invent theorems that need auxiliary points: the training data of the language model.

Every seed gives the same theorems on every machine, so the data set is its command line:

    python scripts/make_examples.py --seeds 1 20000 --out data/synthetic/examples.jsonl.gz
"""

from __future__ import annotations

import argparse
import gzip
import json
import os
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import porism

FIGURES = 100  # random figures per seed


def block(seed: int) -> list[tuple[str, list[str]]]:
    """The theorems of one seed, for the engine without the law of sines and squared lengths."""
    return list(porism.invent(seed, FIGURES, sines=False, squares=False))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--seeds", type=int, nargs=2, default=(1, 20_000), metavar=("FIRST", "LAST")
    )
    parser.add_argument("--jobs", type=int, default=os.cpu_count())
    parser.add_argument("--out", default="data/synthetic/examples.jsonl.gz")
    args = parser.parse_args()
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    seen: set[str] = set()
    start, last = time.time(), args.seeds[1]
    with ProcessPoolExecutor(args.jobs) as pool, gzip.open(args.out, "wt") as out:
        seeds = range(args.seeds[0], last + 1)
        for seed, found in zip(seeds, pool.map(block, seeds, chunksize=8), strict=True):
            for problem, auxiliary in found:
                line = json.dumps([problem, auxiliary], separators=(",", ":"))
                if line not in seen:
                    seen.add(line)
                    out.write(line + "\n")
            if seed % 200 == 0:
                print(f"seed {seed}: {len(seen)} examples, {time.time() - start:.0f} s", flush=True)


if __name__ == "__main__":
    main()
