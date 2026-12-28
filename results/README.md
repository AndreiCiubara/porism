# Results

One row per problem. The proofs themselves are published for IMO-AG-30 only ([`proofs/`](../proofs));
for the held-out sets `porism bench` finds them again.

| Folder or file | What it is |
|---|---|
| `first/` | the first contact with the held-out sets, with the engine of [`0dd5d70`](https://github.com/AndreiCiubara/porism/commit/0dd5d70), committed before anything was changed |
| `second/`, `latest/` | the runs after the repairs described in the [protocol](../docs/protocol.md), with [`0fd336e`](https://github.com/AndreiCiubara/porism/commit/0fd336e) and [`0b22483`](https://github.com/AndreiCiubara/porism/commit/0b22483) |
| `strength.csv` | problems that follow without a new point, for four sets of theorems |
| `search.csv` | HAGeo-409 with one part of the program removed at a time, 2,048 attempts |
| `proposals.csv` | who should propose the points: luck, the diagram, or the language model |
| `discover/` | the four benchmarks without their questions: at which place of its own list does the engine come up with the question? |

`status` is `proved` or `open`. `attempts` is the number of the attempt that proved the problem, 0 if no
new point was needed. `points` counts auxiliary points. `verified` is what the checker said during the
run, `stands` what today's checker says about the same proof. A problem counts as solved if both say
yes.

`scripts/make_tables.py` writes the tables of the runs, `scripts/ablation.py` the other three. Those
count what the engine proves. The checker was run afterwards on the proofs that the README relies on
most, and accepted them all: 309 of the variant `base engine` in `search.csv`, and with points from the
diagram 25 for IMO-AG-30 and 249 for HAGeo-409 in `proposals.csv`.

In `discover/`, `place` is the number of listed facts after which the question is answered, `none` if
the list does not answer it. `kind` and `rounds` describe the fact at that place: `open` means that no
theorem of the engine gives it without a new point. `facts` and `more` are the lengths of the two lists,
at most 20 each. `scripts/rediscover.py` writes these tables in two seconds.
