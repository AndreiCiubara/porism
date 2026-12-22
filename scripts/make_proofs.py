"""Publish the proofs of a benchmark run: one text file each, one JSON line each, and an index.

Usage: ``python scripts/make_proofs.py results/run.jsonl data/imo_ag_30.txt``, where the run comes
from ``porism bench data/imo_ag_30.txt --out results/run.jsonl``.
"""

from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path

from porism import read_problems
from porism.check import check
from porism.prose import RULES, render

OUT = Path(__file__).resolve().parent.parent / "proofs"
INDEX = """# Proofs

The 30 problems of IMO-AG-30, as proved by `porism bench data/imo_ag_30.txt`, one CPU core per
problem. The statements are in AlphaGeometry's language. [`imo_ag_30.jsonl`](imo_ag_30.jsonl) holds
the same proofs with their exact coefficients, and the checker reads them without the engine:

```bash
porism check proofs/imo_ag_30.jsonl --statements data/imo_ag_30.txt
```

"Points" are the auxiliary points that the search added. A deduction is one use of a theorem.

| Problem | Attempts | Points | Deductions | Most used theorems |
|---|---:|---:|---:|---|
"""


def main(run: str, problems: str) -> None:
    statements = dict(read_problems(problems))
    with open(run, encoding="utf-8") as handle:
        rows = {row["name"]: row for row in map(json.loads, handle)}
    OUT.mkdir(exist_ok=True)
    index = INDEX
    with open(OUT / f"{Path(problems).stem}.jsonl", "w", encoding="utf-8") as lines:
        for name, asked in statements.items():
            row = rows[name]
            check(row["proof"], asked)
            lines.write(json.dumps(row["proof"], separators=(",", ":")) + "\n")
            year, number = re.search(r"(\d{4})_p(\w+)$", name).groups()
            steps = [s["rule"] for s in row["proof"]["steps"] if s["rule"] != "given"]
            text = [f"IMO {year}, Problem {number}", "", f"asked: {asked}"]
            text += [f"added: {point}" for point in row["auxiliary"]]
            _, _, body = render(row["proof"]).partition("\n")
            path = OUT / f"imo-{year}-p{number}.txt"
            path.write_text("\n".join(text) + "\n" + body + "\n", encoding="utf-8")
            added = sum(len(point.partition(" =")[0].split()) for point in row["auxiliary"])
            often = "; ".join(RULES[rule] for rule, _ in Counter(steps).most_common(2))
            index += (
                f"| [{year} P{number}]({path.name}) | {row['attempts'] or '–'} | {added or '–'} "
                f"| {len(steps)} | {often} |\n"
            )
    (OUT / "README.md").write_text(index, encoding="utf-8")


if __name__ == "__main__":
    main(*sys.argv[1:])
