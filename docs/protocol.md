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

## What came out

First run, 22 December 2026, one 2.1 GHz Xeon core per problem, engine and checker as tagged:

| | proved and verified | no auxiliary point | core time |
|---|---|---|---|
| HAGeo-409 | **365 / 409** | 218 | 40 min |
| IMO-95 | **88 / 95** | 40 | 12 min |

The tables with one row per problem are `results/first/hageo_409.csv` and
`results/first/imo_95.csv`.

On HAGeo-409 the engine wrote four more proofs, and the checker did not confirm them: it found no
second diagram for `2009G6`, `2021CzechAPSlovakp6` and `2022USATSTSTp6`, and could not test step 56
of `2016G6`. They count as unsolved above.

## The second run

Four things changed after the first run. None of them came from looking at a problem of the held-out
sets that the engine had failed on; all were found on synthetic theorems and on the development sets.

1. **The checker** draws diagrams closer to the original one when a figure is crowded, and does not
   blow up when one premise of a step follows from the others. With it, all 369 proofs of the first
   run pass. Nothing changed in what a step has to satisfy.
2. **Random numbers.** Attempt *i + 1* used the random numbers of attempt *i*, shifted by one, so
   neighbouring attempts tried almost the same points. It showed when a generator with the same
   mistake kept inventing the same theorems.
3. **Lost proofs.** Now and then the search had proved the goal from the by-products of many
   attempts and could not write them down as one figure. They are now sifted first, by replaying
   the lessons without one or the other. A figure with more points could also prove less, because
   the law of sines followed a search tree and gave up on long paths; it now takes the shortest one.
4. **Contests of 64** candidates per point in place of 8, chosen on the development sets after the
   repairs.
