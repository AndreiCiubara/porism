"""Turn a benchmark run (JSON lines, with proofs) into a small table.

Usage: ``python scripts/make_tables.py run.jsonl problems.txt > table.csv``. The column ``verified``
is what the checker said during the run, ``stands`` what the checker of this version says about the
same proof, compared with the original statement.
"""

from __future__ import annotations

import csv
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

from porism import read_problems
from porism.check import ProofError, check

YES = {True: "yes", False: "no", None: ""}


def stands(row: dict, statement: str) -> bool | None:
    if "proof" not in row:
        return None
    try:
        check(row["proof"], statement)
    except ProofError as error:
        print(f"{row['name']}: {error}", file=sys.stderr)
        return False
    return True


def main(run: str, problems: str) -> None:
    statements = dict(read_problems(problems))
    with open(run, encoding="utf-8") as handle:
        rows = sorted(map(json.loads, handle), key=lambda row: row["name"])
    with ProcessPoolExecutor(int(os.environ.get("JOBS", os.cpu_count() or 1))) as pool:
        verdicts = list(pool.map(stands, rows, [statements[row["name"]] for row in rows]))
    out = csv.writer(sys.stdout, lineterminator="\n")
    out.writerow(
        "problem status attempts seconds points deductions verified stands".split(),
    )
    for row, verdict in zip(rows, verdicts, strict=True):
        proved = row["status"] == "proved"
        steps = row["proof"]["steps"] if "proof" in row else []
        added = sum(len(new.partition(" =")[0].split()) for new in row["auxiliary"])
        out.writerow(
            [
                row["name"],
                row["status"],
                row["attempts"],
                row["seconds"],
                added if proved else "",
                sum(step["rule"] != "given" for step in steps) or "",
                YES[row.get("verified")],
                YES[verdict],
            ]
        )


if __name__ == "__main__":
    main(*sys.argv[1:])
