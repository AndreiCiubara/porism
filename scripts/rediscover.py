"""Take the question away from every benchmark problem. Does the engine ask it by itself?

For each figure, `discover` lists what is always true, the most interesting first. The question is
at place k if it follows from the constructions and the first k facts by adding angles and ratios,
without another theorem. Writes one row per problem to results/discover/.
"""

from __future__ import annotations

import csv
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from porism import discover, read_problems

ROOT = Path(__file__).resolve().parent.parent
FILES = ("imo_ag_30", "jgex_ag_231", "held_out/hageo_409", "held_out/imo_95")
COLUMNS = ("name", "place", "kind", "rounds", "facts", "more")


def run(problem: tuple[str, str]) -> dict:
    name, text = problem
    start = time.perf_counter()
    try:
        found = discover(text, limit=20)
    except ValueError as error:
        return {"name": name, "place": str(error)}
    row = {
        "name": name,
        "place": "none" if found.asked is None else found.asked,
        "facts": len(found.facts),
        "more": len(found.more),
        "milliseconds": f"{1000 * (time.perf_counter() - start):.1f}",
    }
    if found.asked:
        fact = (found.facts + found.more)[found.asked - 1]
        row |= {"kind": fact.kind, "rounds": "open" if fact.level is None else fact.level}
    return row


def main() -> int:
    folder = ROOT / "results" / "discover"
    folder.mkdir(exist_ok=True)
    for file in FILES:
        path = ROOT / "data" / f"{file}.txt"
        if not path.exists():
            print(f"{file}: not here, see scripts/fetch_benchmarks.py")
            continue
        with ProcessPoolExecutor() as pool:
            rows = list(pool.map(run, read_problems(path), chunksize=8))
        with open(folder / f"{path.stem}.csv", "w", newline="", encoding="utf-8") as handle:
            table = csv.DictWriter(handle, COLUMNS, lineterminator="\n")
            table.writeheader()
            table.writerows({k: v for k, v in row.items() if k != "milliseconds"} for row in rows)
        place = [row["place"] for row in rows if isinstance(row["place"], int) and row["place"] > 0]
        spent = sorted(float(row["milliseconds"]) for row in rows if "milliseconds" in row)
        print(
            f"{path.stem}: {len(rows)} figures. The question comes first in {place.count(1)}, "
            f"among the first three in {sum(k <= 3 for k in place)}, "
            f"somewhere in {len(place)}. Median {spent[len(spent) // 2]} ms, at most {spent[-1]} ms"
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
