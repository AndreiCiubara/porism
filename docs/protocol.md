# Protocol for the held-out benchmarks

Written before the first run. The commit that contains this file for the first time is tagged
`frozen`; results are added in later commits.

**Development sets.** IMO-AG-30 and JGEX-AG-231 were used while the engine was written. Problems it
could not solve were looked at, and rules were added because of them (the general form of Ceva's
theorem, phantom points). Random figures were used to look for missing theorems. Scores on these
sets say what the engine can express, not how well it generalises.

**Held-out sets.** HAGeo-409 and IMO-95 (`scripts/fetch_benchmarks.py`). Before the freeze the only
things known about them were: how many problems parse and can be drawn, some problem names, the
text of the first two problems of HAGeo-409, and the definitions of three constructions that had to
be added to the table so that every problem can be read.

**Run.** Engine, search and parameters as of the tag. Budget: 20,000 attempts per problem, 4 points
per attempt, 8 candidates per point, by-products on, seed 1. One run. A problem counts as solved
only if the independent checker accepts the proof.

```bash
python scripts/fetch_benchmarks.py
porism bench data/held_out/hageo_409.txt --attempts 20000 --seed 1 --out results/hageo_409.jsonl
porism bench data/held_out/imo_95.txt --attempts 20000 --seed 1 --out results/imo_95.jsonl
```
