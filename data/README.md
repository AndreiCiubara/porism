# Data

| File | What it is | Source and licence |
|---|---|---|
| `imo_ag_30.txt` | IMO-AG-30: 30 problems of the International Mathematical Olympiad, 2000 to 2022, in AlphaGeometry's language | [google-deepmind/alphageometry](https://github.com/google-deepmind/alphageometry), commit `6777cb5`, unchanged. © 2023 DeepMind Technologies Limited, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `jgex_ag_231.txt` | JGEX-AG-231: 231 textbook theorems collected by Chou, Gao and Zhang's Java Geometry Expert | the same repository, commit and licence, unchanged |
| `held_out/` | HAGeo-409 and IMO-95, not in this repository | `python scripts/fetch_benchmarks.py` downloads them from [GenesisGeo](https://github.com/ZJUVAI/GenesisGeo), pinned by commit and checked by hash. HAGeo-409 is due to [Duan et al.](https://arxiv.org/abs/2512.00097), IMO-95 to [Zhu et al.](https://arxiv.org/abs/2509.21896) |
| `synthetic/` | theorems the engine invented, the training data of the language model, not in this repository | `python scripts/make_examples.py` makes them again |

`tests/data/alphageometry_defs.txt` is the file `defs.txt` of google-deepmind/alphageometry (same
commit, © 2023 DeepMind Technologies Limited, Apache License 2.0), unchanged. A test uses it to make
sure that porism's constructions grant nothing that AlphaGeometry's do not.
