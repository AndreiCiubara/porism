# Protocol for the held-out benchmarks

Written before the first run, and first committed with the frozen engine, in
[`0dd5d70`](https://github.com/AndreiCiubara/porism/commit/0dd5d70). Results are added in later commits.

**Development sets.** IMO-AG-30 and JGEX-AG-231 were used while the engine was written. Problems it
could not solve were looked at, and rules were added because of them (the general form of Ceva's
theorem, phantom points). Random figures were used to look for missing theorems. Scores on these
sets say what the engine can express, not how well it generalises.

**Held-out sets.** HAGeo-409 and IMO-95 (`scripts/fetch_benchmarks.py`). Before the freeze the only
things known about them were: how many problems parse and can be drawn, some problem names, the
text of the first two problems of HAGeo-409, and the definitions of three constructions that had to
be added to the table so that every problem can be read.

**Run.** Engine, search and parameters as of that commit. Budget: 20,000 attempts per problem, 4 points
per attempt, 8 candidates per point, by-products on, seed 1. One run. A problem counts as solved
only if the independent checker accepts the proof.

```bash
python scripts/fetch_benchmarks.py
porism bench data/held_out/hageo_409.txt --attempts 20000 --seed 1 --out results/hageo_409.jsonl
porism bench data/held_out/imo_95.txt --attempts 20000 --seed 1 --out results/imo_95.jsonl
```

## The first run

22 December 2026, one 2.1 GHz Xeon core per problem, engine and checker as frozen. The results are in
[`aad0cb2`](https://github.com/AndreiCiubara/porism/commit/aad0cb2), committed before anything was changed.

| | proved and verified | of these, stand today | of those, no auxiliary point | core time |
|---|---:|---:|---:|---:|
| HAGeo-409 | 365 / 409 | **362** | 217 | 40 min |
| IMO-95 | 88 / 95 | **87** | 40 | 12 min |

On HAGeo-409 the engine wrote four more proofs, and the checker did not confirm them: it found no
second diagram for `2009G6`, `2021CzechAPSlovakp6` and `2022USATSTSTp6`, and could not test step 56
of `2016G6`. They count as unsolved above, although today's checker confirms all four.

**Four of the verified proofs were wrong.** This came out later, when the checker was made stricter
([below](#the-third-run)). Each contains one step in which two right angles were called
equal because their sines are: `2005G6`, `2016ARMOg10p8` and `2019CTSTp1`, and `imo_sl_1999_g6` in
IMO-95. The column "stand today" does not count them. The tables in `results/first/` have both
verdicts for every problem.

## The second run

Four things changed after the first run ([`0fd336e`](https://github.com/AndreiCiubara/porism/commit/0fd336e)).
The first came from the four proofs that were not confirmed. The others were found on invented
theorems and on the development sets.

1. **The checker** draws diagrams closer to the original one when a figure is crowded, and no longer
   fails when one premise of a step follows from the others.
2. **Random numbers.** Attempt *i + 1* used the random numbers of attempt *i*, shifted by one, so
   neighbouring attempts tried almost the same points. It showed when a generator with the same
   mistake kept inventing the same theorems.
3. **Lost proofs.** Now and then the search had proved the goal from the by-products of many
   attempts and could not write them down as one figure. They are now sifted first, by replaying the
   lessons without one or the other. A figure with more points could also prove less, because the
   law of sines followed a search tree and gave up on long paths; it now takes the shortest one.
4. **Contests of 64** candidates per point in place of 8, chosen on the development sets.

| | proved and verified | of these, stand today | of those, no auxiliary point | core time |
|---|---:|---:|---:|---:|
| HAGeo-409 | 382 / 409 | 380 | 225 | 70 min |
| IMO-95 | 91 / 95 | 90 | 40 | 7 min |

## The third run

In the second run five searches on HAGeo-409 had stopped before their budget was used up: they had
proved the goal and lost the proof (`2005G6`, `2010CTSTp4`, `2023IranGOAp4`, `2024ShuZhiMiMOM0p3`,
`ShuZhiMiGeo409`). So this time the held-out set did give a hint. The cause was looked for, and
found, on a problem of the development set, IMO 2008 P1b with the squares switched off.

It was a wrong step. Two angles with equal sines are equal or supplementary, and the engine reads off
the diagram which of the two. At 90° the diagram cannot tell, and the engine guessed. Usually the
guess failed later and the proof was lost. Sometimes it came out as a proof with one false step. The
checker should have caught that, and mostly did: where the premises of a step have two families of
solutions that cross, equal and supplementary, a random move from the crossing lands in one or the
other, and the old checker was content with two moves.

* **The engine** now uses equal sines at 90° only if one of the angles is known to be right, and
  cites that.
* **The checker** computes the rank of the premises at the diagram and next to it. If it drops, there
  may be a crossing, and twenty random diagrams in a row have to agree. The four wrong proofs of the
  first run and the three of the second are rejected; all others pass.

Commit [`0b22483`](https://github.com/AndreiCiubara/porism/commit/0b22483), the same budget and seed,
one run:

| | proved and verified | no auxiliary point | core time |
|---|---:|---:|---:|
| HAGeo-409 | **385 / 409** | 226 | 85 min |
| IMO-95 | **91 / 95** | 40 | 9 min |

This is the run in the README. Its engine had seen the names of five held-out problems and none of
their figures; the numbers of the first run are the ones without any such caveat. The machine was
shared with the training of the language model, so the times are upper bounds.

Problems of HAGeo-409 proved within a number of attempts, for the first run only the proofs that
stand:

| attempts | 0 | 1 | 10 | 100 | 1,000 | 2,048 | 8,192 | 20,000 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| first run | 217 | 225 | 257 | 300 | 341 | 351 | 360 | 362 |
| third run | 226 | 252 | 299 | 349 | 369 | 373 | 383 | 385 |

## After the third run

One goal, `2024ShuZhiMiMOM0p3`, was reached in the third run, and its proof was not written. It counts
as unsolved. One of its steps combines 85 earlier ones, and the writer had room for 64. Now it has
room for 256, and the proof passes the checker. Two other changes make different compilers draw the
same diagrams. None of this changes any of the other proofs, so the current version should prove 386.
No fourth run was made.

The two experiments of the README that take the program apart (`results/search.csv` and
`results/proposals.csv`) came last. They ran on HAGeo-409 too, and nothing was changed because of
them.
