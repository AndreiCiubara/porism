"""Turn a benchmark run (JSON lines, with proofs) into a small CSV table."""

from __future__ import annotations

import csv
import json
import sys


def main(path: str) -> None:
    with open(path, encoding="utf-8") as handle:
        rows = sorted(map(json.loads, handle), key=lambda row: row["name"])
    out = csv.writer(sys.stdout, lineterminator="\n")
    out.writerow(["problem", "status", "attempts", "seconds", "points", "steps", "verified"])
    for row in rows:
        steps = sum(s["rule"] != "given" for s in row["proof"]["steps"]) if "proof" in row else ""
        out.writerow(
            [
                row["name"],
                row["status"],
                row["attempts"],
                row["seconds"],
                len(row["auxiliary"]) if row["status"] == "proved" else "",
                steps,
                {True: "yes", False: "no"}.get(row.get("verified"), ""),
            ]
        )


if __name__ == "__main__":
    main(sys.argv[1])
