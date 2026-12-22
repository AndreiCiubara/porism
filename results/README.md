# Results

One row per problem. The proofs themselves are published for IMO-AG-30 only ([`proofs/`](../proofs));
for the held-out sets `porism bench` finds them again.

| Folder or file | What it is |
|---|---|
| `first/` | the first contact with the held-out sets, tag `frozen`, committed before anything was changed |
| `second/`, `latest/` | the runs after the repairs described in the [protocol](../docs/protocol.md), tags `second` and `third` |
| `strength.csv` | problems that follow without a new point, for four sets of theorems |

`status` is `proved` or `open`. `attempts` is the number of the attempt that proved the problem, 0 if no
new point was needed. `points` counts auxiliary points. `verified` is what the checker said during the
run, `stands` what today's checker says about the same proof. A problem counts as solved if both say
yes.

`scripts/make_tables.py` writes the tables of the runs, `scripts/ablation.py strength` the last one.
