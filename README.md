# porism

[![CI](https://github.com/AndreiCiubara/porism/actions/workflows/ci.yml/badge.svg)](https://github.com/AndreiCiubara/porism/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/python-3.10%2B-0B1B3F)
![License](https://img.shields.io/badge/license-MIT-0B1B3F)

A theorem prover for olympiad geometry, written from scratch, that asks how much of
[AlphaGeometry](https://www.nature.com/articles/s41586-023-06747-5) is the language model and how much
is the engine. It needs **no neural network**. It proves **all 30** problems of AlphaGeometry's IMO
benchmark in three seconds on one CPU core; AlphaGeometry proves 25, and the average gold medallist
25.9. On a harder benchmark that it was not developed on, it proves **385 of 409**; the best published
result I know of is 293. Every proof is verified by a second program that does not know the first one's
theorems.

It can also start without a question. Shown only the figure of an olympiad problem, it lists what is
always true about it, and in **289 of 409** cases the first theorem on the list is
[the one that the olympiad asked for](#the-question-too).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.svg">
  <img alt="An animated proof of Problem 6 of the 2011 International Mathematical Olympiad. The figure is drawn hypothesis by hypothesis; the engine adds one auxiliary point where two new circles meet; 43 deductions light up one after the other in the figure, in a list and in a piano roll of theorems, until the goal is proved" src="docs/assets/hero-light.svg" width="100%">
</picture>

*A real run. Problem 6 of the 2011 olympiad was solved by [6 of the 563
contestants](https://www.polyomino.org.uk/mathematics/imo-scores/2011/). The engine gets stuck, adds
one point on its eighth attempt, and needs 43 deductions and a tenth of a second.
[The proof in words](proofs/imo-2011-p6.txt).*

## Results

| Benchmark | Problems | porism | AlphaGeometry | Best I know of |
|---|---:|---:|---:|---:|
| IMO-AG-30, a development set | 30 | **30** | 25 [1] | 30 [2] |
| JGEX-AG-231, a development set | 231 | **231** | 228 [1] | 228 [1] |
| HAGeo-409, held out | 409 | **385** | 177 [3] | 293 [4] |
| IMO-95, held out | 95 | **91** | – | 67 [4] |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/attempts-dark.svg">
  <img alt="Problems of HAGeo-409 proved, against the number of attempts per problem. porism proves 226 without a new point, 299 within ten attempts and 385 within 20,000. The same search with only AlphaGeometry's theorems proves 103 without a new point and 309 within 2,048. Published results: AlphaGeometry 177, the best 293" src="docs/assets/attempts-light.svg" width="100%">
</picture>

*Solved* means that the independent checker accepted the proof. Some of these numbers need a
comment before anybody quotes them:

* **Development and held-out sets.** The engine was developed on the first two sets, so their scores
  say what it can express, not how well it generalises. The other two were kept for the end. Their
  first run is commit [`aad0cb2`](https://github.com/AndreiCiubara/porism/commit/aad0cb2): **362 of
  409** and **87 of 95** proofs that stand today. The numbers
  in the table come from the third run, after repairs that are listed, with their reasons, in the
  [protocol](docs/protocol.md).
* **Budgets.** porism had one 2.1 GHz CPU core and at most 20,000 attempts per problem: 12 seconds on
  average, nine minutes at worst. The 293 and the 67 also come from one core, with a limit of ten
  minutes. AlphaGeometry was run on HAGeo-409 by the authors of [3], with a beam of 16; the paper
  used 512.
* **Other results.** The closest relative of porism is HAGeo [3]. It works without a network too, and
  proves 28 of the 30 and 287 of the 409. The benchmark is read here in the translation of [4]. I know
  of no result on it beyond [3] and [4] as of December 2026, and would be glad to hear of one.

All 30 proofs for IMO-AG-30 are in [`proofs/`](proofs/README.md), the tables with one row per problem
in [`results/`](results).

## The story

It began with a question on the first slide of a talk: *can AI actually replace researchers?*

Five of us from BAINSA, the student AI lab at Bocconi, built the talk around it: Teo, Alex, Ste, Gaya
and me. We took three systems that claim to discover something. AI Feynman recovers physical laws
from data. AlphaGeometry proves olympiad geometry. The third, from 2025, finds unstable
singularities in the equations of fluids. They have little in common, so we wrote one outline and put
the same questions to each of them. Why is brute force hopeless? Where does the training signal come
from? What does the network actually propose? *Where is the creativity?* What kind of check is there,
and how strong is the guarantee? Where does it break?

Alex, Gaya and Ste took the first and the last paper. Teo and I took AlphaGeometry. Teo explained how
random figures become theorems, how two engines write in one notebook, and how a proof is trimmed to
what it needs. I explained how a language model learns from a hundred million of these proofs, and how
it and the engine take turns. My notes have the whole system in one line:

> The model proposes the idea, the engine verifies it.

Our running example was a classic: the three altitudes of a triangle meet. The engine we described
cannot see it. Somebody has to add two points that the problem does not mention, the feet of two
altitudes, and that somebody is the network. It is the moment in the talk where a machine seems to
have an idea.

The part about AI Feynman had a demo, a pendulum whose equation was found again from its data. The part
about AlphaGeometry had none. This repository is that demo, late.

My notes also have a recipe for rebuilding the method, in five steps: a formal language, a generator
of random premises, a symbolic engine, a traceback that finds the auxiliary points, a transformer
trained on the result. porism follows it and lingers at the third step, because of the question in
the middle of our outline. *Where is the creativity?* In my notes for the results slide the answer is
a number, +11: the engine alone solves 14 of the 30 olympiad problems, and the language model makes it
25. But how much of those eleven is creativity, and how much is an engine that knows too few theorems?

This is the example from our talk again, on an engine that also knows Pythagoras. It takes three
lines, and nobody has to have an idea:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/altitudes-dark.svg">
  <img alt="An animated proof that the three altitudes of a triangle meet: Pythagoras is applied to two altitudes, the difference is taken, and the converse of Pythagoras gives the third" src="docs/assets/altitudes-light.svg" width="100%">
</picture>

Another question from our outline came back later. *How strong is the guarantee?* At its first contact
with 409 new problems the engine wrote 369 proofs. The checker turned down four that were right and
let three pass that were wrong. At a right angle the engine had guessed between two cases, and the
checker had tried two diagrams on which the guess does no harm. Both are repaired, the three proofs
are withdrawn, and the [protocol](docs/protocol.md) has the details.

Teo, Alex, Ste and Gaya did not write this code and are not to blame for it. But the questions it
asks are the ones we wrote down together.

## The idea

A figure is four systems of linear equations. For every pair of points A, B there are four unknowns:
the direction of the line AB modulo 180°, log AB, AB, and AB². Parallel lines, equal angles, points on
a circle, equal ratios, Pythagoras: each is a *linear* equation in one of them. Theorems are the
bridges: they read a relation in one system and write one in another.

* **Numbers propose.** A floating-point diagram lists what looks true. Nothing else is ever
  considered.
* **Fingerprints decide.** Each system is stored as one random solution modulo the prime 2⁶¹ − 1. An
  equation follows from the system exactly when it holds there, up to a chance of 10⁻¹⁸, so asking
  costs a few additions. All 409 problems of HAGeo-409 are closed in 0.4 seconds.
* **Rationals certify.** A finished proof carries the exact coefficients of every combination, and the
  checker verifies them.

When a figure is closed and the goal is still open, the engine tries its luck: it adds four points at
a time where the diagram shows coincidences, and closes the figure again. An attempt that fails may
still have proved something new about the original figure. That is kept, and the next attempts start
from it. Euclid's readers called such a find a **porism**: a result uncovered on the way to another.

[**How it works**](docs/how-it-works.md) explains the rest: the law of sines as a graph, phantom
points, how proofs are kept short, and what the checker does.

## Where is the creativity?

The paper's engine solves 14 of the 30 olympiad problems, and the language model lifts it to 25, so
eleven problems seem to need an idea. porism can switch its theorems on and off, and that shows what
the ideas are made of. These are the problems that follow **without any new point**:

| Theorems | IMO-AG-30 | HAGeo-409 | IMO-95 |
|---|---:|---:|---:|
| those of the paper | 15 | 103 | 0 |
| and squared lengths: Pythagoras, Stewart, the power of a point | 17 | 110 | 5 |
| and the law of sines | 20 | 222 | 37 |
| both | **22** | **226** | **40** |

* **Most of the ideas were missing theorems.** The 22 olympiad problems in the last row are all among
  the 25 that AlphaGeometry solves. So at least 8 of the 11 for which it needed its language model
  need no new point here. The five that it does not solve need one here too.
* **The law of sines does most of it.** It relates sides and angles directly, where similar triangles
  need an auxiliary line first. The engine applies it around whole cycles of triangles at once
  ([how](docs/how-it-works.md#5-the-law-of-sines-as-a-graph)).
* **226 of 409 before trying anything** is more than the 177 that AlphaGeometry reaches with its
  language model, and takes 0.4 seconds for the whole set.

### Who should propose the points?

AlphaGeometry asks a language model. porism asks the diagram: of 64 random constructions it takes the
one through which the most lines and circles already pass. To compare the two on equal terms I
finished the recipe from my notes. The engine drew four million random figures and invented 156,881
theorems that need a new point, and a small transformer learned to write the points, for two hours on
four CPU cores. Here each way gets the theorems of the paper, 256 attempts, and four points per
attempt:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/proposals-dark.svg">
  <img alt="Two charts of the share of problems proved against the number of attempts. On theorems the engine invented, the first attempt proves 67% with points from the diagram, 50% with the language model and 18% with random points. On HAGeo-409, 256 attempts prove 48%, 35% and 25%" src="docs/assets/proposals-light.svg" width="100%">
</picture>

* **The diagram wins**, even on theorems like those the model learned from. On HAGeo-409 it proves 146
  of the 306 problems that need a new point, the model 107, luck 78. On IMO-AG-30 it reaches 25 of 30:
  as many as AlphaGeometry, with the theorems of the paper and no network. The checker accepts these
  proofs too.
* **The model did learn something.** Its first attempt proves 18 of those 306 problems, luck 3. Asked
  about the example from our talk, it begins with the foot of an altitude: the step that Teo's slides
  leave to the language model.
* **It is a small model.** AlphaGeometry's is 38 times larger and learned from a hundred million
  proofs, so this measures what a picture is worth and not how far language models can go. The authors
  of [3] saw the same with another engine: random points alone reach 25 of 30, and points where lines
  and circles meet 28.

So this is my answer to the question in the middle of our outline, for the 409 problems of HAGeo-409:

* **103** follow from the theorems of the paper.
* **123** more follow as soon as the engine knows squares and sines. Without them the same search
  proves 106 of these too, with new points. What looks like an idea is often a theorem that nobody
  told the engine.
* **159** take a new point, and a close look at the diagram finds it.
* **24** are open. Perhaps that is where the creativity is.

## The question, too

A theorem prover answers questions, and somebody has to ask them. `porism discover` gets a figure and
no question. It moves the figure a little, keeps what stays true, works out which of that follows
and how deep it lies, and begins with what it finds most interesting. This is the figure of the
problem at the top of this page, with the last sentence of the problem removed:

```console
$ porism discover data/imo_ag_30.txt:2011_p6 --prove --limit 4
   1  the circle A₁B₁C₁ and the circle ABC touch in X  proved and verified: 45 steps, 1 new point
   2  C, Pa, Pb, C₁, X on a circle                     proved and verified: 56 steps, 1 new point
   3  B, Pa, Pc, B₁, X on a circle                     proved and verified: 56 steps, 1 new point
   4  A, Pb, Pc, A₁, X on a circle                     proved and verified: 51 steps, 1 new point
```

The olympiad's sentence was: *show that the circumcircle of the triangle determined by the lines is
tangent to the circle Γ*. That is number 1.

I took the question away from every problem of the four benchmarks:

| Benchmark | Figures | The question comes first | among the first three | anywhere in the list |
|---|---:|---:|---:|---:|
| IMO-AG-30 | 30 | 15 | 22 | 29 |
| JGEX-AG-231 | 231 | 122 | 174 | 207 |
| IMO-95 | 95 | 64 | 80 | 86 |
| HAGeo-409 | 409 | **289** | 336 | 383 |

* **What is interesting?** The first three benchmarks taught the program, the last one tested it. A
  true fact gets a score, linear in 35 features, and the weights are those that make the olympiad's
  questions most likely. They say: ask for what no theorem gives directly, for what was constructed
  last, for points on a line rather than for equal angles. Picking a true fact at random would find
  the question first in 10% of the figures, the score does in 77% of those that contain it.
* **The figure gives a lot away.** Its points are there because the question needs them. If the
  program does not see in which order they were constructed, it is still right in 73%.
* **It is fast.** Two milliseconds for the median figure, without the proofs.

[How it works](docs/how-it-works.md#10-what-nobody-asked) has the details, and
[`results/discover/`](results/discover) one row per problem.

## What the problem did not need

AlphaGeometry's best-known find is that IMO 2004 Problem 1 holds without one of its hypotheses: O
does not have to be the midpoint of BC. It was noticed by reading the proof. `porism generalize` looks
for such things on purpose. It takes the hypotheses away one by one, draws the figure again, and tries
to prove what is left. This one takes 0.6 seconds:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/imo-2004-p1-dark.svg">
  <img alt="An animated proof of the general form of IMO 2004 Problem 1, in which the centre O may be any point" src="docs/assets/imo-2004-p1-light.svg" width="100%">
</picture>

Among the other 29 problems it finds that H in IMO 2008 Problem 1a may be any point of the altitude
from A, and smaller things in three more.

## Why believe it

* **The checker** ([`check.py`](src/porism/check.py)) shares no code with the engine and does not know
  its theorems. All they have in common is the table that says what each construction means. The
  checker takes the premises of a single step, moves the points at random, repairs only those premises
  with Newton's method, and asks whether the conclusion still holds to 40 digits. Then it does the
  same for the whole problem. An earlier version of it was fooled seven times, always by the same
  mistake of the engine: [the protocol](docs/protocol.md) tells how that was found and what changed.
* **The proofs are published**, with exact coefficients. `porism check proofs/imo_ag_30.jsonl
  --statements data/imo_ag_30.txt` verifies them without the engine, and so does CI.
* **The held-out runs are in the history.** The engine was [frozen](https://github.com/AndreiCiubara/porism/commit/0dd5d70)
  before its first contact with them, and the
  [result](https://github.com/AndreiCiubara/porism/commit/aad0cb2) was committed before
  anything was changed.
* **Runs can be repeated.** The budget counts attempts and not seconds, so a seed gives the same proof
  on a slow machine and with any number of threads. CI compares two compilers byte by byte.

## Limits

* A proof is about one configuration, as in AlphaGeometry: whether two angles are equal or
  supplementary is read off the diagram.
* The checker is a randomised test with a very small probability of error. It is not a formal proof;
  exporting to Lean would be the next step.
* The language is AlphaGeometry's: points, lines and circles. No inequalities, no loci, no "find all".
* The search has no plan. It is good at finding a few points at a time: of its 159 proofs with new
  points on HAGeo-409, 93 use one or two and 15 more than four.

## Use it

```bash
pip install git+https://github.com/AndreiCiubara/porism
```

It needs Python 3.10 and a C compiler, on Linux or macOS. Without arguments, `prove` proves the
example from the talk:

```console
$ porism prove
a b c = triangle a b c; h = on_tline h b a c, on_tline h c a b ? perp a h b c

   1  BH ⟂ AC                given
   2  CH ⟂ AB                given
   3  AB² − AH² = BC² − CH²  Pythagoras, twice: 1
   4  AC² − AH² = BC² − BH²  Pythagoras, twice: 2
   5  BC ⟂ AH                Pythagoras, converse: AB² − BH² = AC² − CH² (3 − 4)
   ∴  AH ⟂ BC                5

proved: no auxiliary point, 0.001 s
verified: 2 hypotheses, 3 deductions, 2 fresh diagrams
```

```bash
# any problem in AlphaGeometry's language, drawn as an animation like the ones above
porism prove data/imo_ag_30.txt:2008_p6 --svg proof.svg

# what is always true about this figure?
porism discover "a b c = triangle a b c; d = foot d a b c; e = foot e b c a; f = foot f c a b"

# which hypotheses does a theorem not need?
porism generalize data/imo_ag_30.txt:2004_p1

# let the small language model suggest the points (first: pip install torch numpy)
porism prove --model --no-sines --no-squares

# the benchmarks: 16 seconds and an hour and a half, divided by the number of cores
porism bench data/imo_ag_30.txt
python scripts/fetch_benchmarks.py && porism bench data/held_out/hageo_409.txt
```

```python
import porism

result = porism.solve(
    "a b c = triangle a b c; o = circle o a b c; d = on_circle d o a ? cyclic a b c d"
)
result.proved, result.auxiliary, result.proof

for fact in porism.discover("a b c = triangle a b c; i = incenter i a b c").facts:
    print(fact.kind, fact.points, fact.level)

for statement, points in porism.invent(seed=1):  # theorems nobody asked for
    print(statement, points)
```

## References

1. T. H. Trinh, Y. Wu, Q. V. Le, H. He, T. Luong. *Solving olympiad geometry without human
   demonstrations.* Nature 625, 2024. [Paper](https://www.nature.com/articles/s41586-023-06747-5),
   [code and benchmarks](https://github.com/google-deepmind/alphageometry).
2. C. Zhang et al. *Proposing and solving olympiad geometry with guided tree search* (TongGeometry).
   [arXiv 2412.10673](https://arxiv.org/abs/2412.10673).
3. B. Duan et al. *Gold-medal-level olympiad geometry solving with efficient heuristic auxiliary
   constructions* (HAGeo). ACL 2026. [arXiv 2512.00097](https://arxiv.org/abs/2512.00097).
4. M. Zhu et al. *GenesisGeo: technical report.* [arXiv 2509.21896](https://arxiv.org/abs/2509.21896),
   and the results in its [repository](https://github.com/ZJUVAI/GenesisGeo): 293 and 67 are those of
   its experimental rule discovery, 278 and 63 those of the paper.

Also useful: [Newclid](https://arxiv.org/abs/2411.11938), a cleaner AlphaGeometry, and
[AlphaGeometry 2](https://arxiv.org/abs/2502.03544), whose search trees share facts as the by-products
do here.

The code is under the [MIT licence](LICENSE); the benchmark files belong to their authors
([details](data/README.md)). This is a student project, written with the help of an AI coding assistant,
and is not affiliated with Google DeepMind.
