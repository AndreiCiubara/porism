# How porism works

AlphaGeometry splits the work between a language model that proposes auxiliary points and a
symbolic engine that deduces everything it can from the figure. porism keeps the split and puts its
effort into the engine. This page explains the engine, the search that replaces the language model,
and the checker that trusts neither.

1. [A figure is four linear systems](#1-a-figure-is-four-linear-systems)
2. [What follows? Ask one random solution](#2-what-follows-ask-one-random-solution)
3. [The diagram proposes](#3-the-diagram-proposes)
4. [Theorems are bridges](#4-theorems-are-bridges)
5. [The law of sines as a graph](#5-the-law-of-sines-as-a-graph)
6. [Auxiliary points](#6-auxiliary-points)
7. [From a closed figure to a proof](#7-from-a-closed-figure-to-a-proof)
8. [The checker](#8-the-checker)
9. [What a theorem did not need](#9-what-a-theorem-did-not-need)
10. [What nobody asked](#10-what-nobody-asked)
11. [A figure under a hand](#11-a-figure-under-a-hand)
12. [Inventing theorems, and looking for gaps](#12-inventing-theorems-and-looking-for-gaps)
13. [The language model](#13-the-language-model)
14. [Limits](#14-limits)
15. [Where to find it in the code](#15-where-to-find-it-in-the-code)

## 1. A figure is four linear systems

Take a figure with *n* points. For each of the *n*(*n* − 1)/2 pairs of points, write down four
unknowns:

| System | Unknown for the pair AB | Facts that are linear equations in it |
|---|---|---|
| `dir` | direction of the line AB, modulo 180° | parallel, perpendicular, collinear, concyclic, equal angles, "the angle is 30°" |
| `log` | log AB | AB = CD, AB·CD = EF·GH, equal ratios, "AB is twice CD" |
| `len` | AB | AM + MB = AB |
| `sqr` | AB² | Pythagoras, Stewart, the power of a point |

Inscribed angles show why this is enough. Four points A, B, C, D are on a circle exactly when the
angles ACB and ADB are equal, that is, when

    dir(CB) − dir(CA) − dir(DB) + dir(DA) = 0   (mod 180°).

So the state of knowledge about a figure is four systems of linear equations, and what follows from
it by algebra alone is what lies in their span. Nothing else is stored: there is no list of known
facts and no separate database for angles and for ratios.

AlphaGeometry's engine has a table for angles, one for ratios and one for distances, and uses them
next to a database of facts. The fourth system, the squares, is what turns the example of our talk
from a proof with two auxiliary points into three lines ([README](../README.md#the-story)).

## 2. What follows? Ask one random solution

The rules keep asking "does this equation follow from the system?". Answering each time by
elimination would be slow. Instead every system is kept *solved*:

* one **random solution** *x* over the field F<sub>p</sub> with p = 2⁶¹ − 1, and
* a basis of the directions in which the solution can still move.

An equation follows from the system exactly when it holds for every solution. If it follows, it
holds for *x*. If it does not, it holds for the random *x* with probability 1/p, about 4·10⁻¹⁹. So
the question costs a few additions of 64-bit integers. This is the idea of the Schwartz–Zippel
lemma, used as a data structure.

Adding an equation that does not follow moves *x* onto it and removes one direction from the basis,
which costs one pass over a matrix. That happens at most once per dimension, while questions are
asked all the time, so the data structure makes the question cheap and the answer "no, but add it"
expensive.

A collision would cost time, not truth: proofs are written later with exact rational numbers
([section 7](#7-from-a-closed-figure-to-a-proof)).

## 3. The diagram proposes

The engine draws the problem once with floating-point coordinates: it takes the constructions one
after the other, chooses random positions where there is freedom, and prefers diagrams in which
points and lines keep some distance. From the diagram it lists what *looks* true: collinear triples,
concyclic quadruples, equal segments, pairs of similar triangles, right angles, rational ratios.

The rules only look at these candidates. That removes almost all of the search: the engine never
asks whether two triangles are similar unless they look similar. It also settles the choices that
make formal geometry tedious, such as which of two points is the one meant, or whether two angles
are equal or supplementary.

What is true by accident on one diagram does no harm, because looking true is never a reason to
believe anything. As a guard against mistakes in the rules, every conclusion is also compared with
the diagram, and a figure with a conclusion that is off by more than 10⁻⁵ is thrown away.

## 4. Theorems are bridges

Everything *inside* one system is linear algebra and needs no theorem. Theorems are needed to carry
knowledge from one system to another, or to say something about a configuration:

| Theorem | What must follow already | What is added |
|---|---|---|
| parallels through one point | AM ∥ MB | A, M, B on a line |
| inscribed angles | ∡ACB = ∡ADB | ∡BAC = ∡BDC, and the rest of the circle |
| equal sides, equal base angles | OA = OB | ∡OAB = ∡ABO, and conversely |
| angle at the centre | OA = OB = OC | ∡ACO = ∡ABC + 90°, and conversely |
| perpendicular bisector | two of PA = PB, QA = QB, PQ ⟂ AB | the third |
| midpoint of the hypotenuse | M in the middle of BC, AB ⟂ AC | MA = MB |
| similar triangles | AA, SAS or SSS | the other angles and ratios |
| angle bisector theorem | AD bisects the angle at A | DB : DC = AB : AC, and conversely |
| Thales | parallels cutting two lines | proportional segments, and conversely |
| a point between two others | A, M, B on a line | AM + MB = AB, and conversely |
| a rational ratio | AB : CD = p : q in one system | the same in the others |
| Pythagoras, twice | PQ ⟂ AB | PA² − PB² = QA² − QB², and conversely |
| Stewart | AM : MB = p : q | PM² from PA², PB², AB² for every P, and conversely |
| power of a point | PA² = PC² − r², chords through P | PA·PB = PC·PD, and conversely |
| law of sines around a cycle | equal angles in a ring of triangles | a relation between the sides |
| equal sines | the same, read backwards | two angles are equal or supplementary |
| equal angles cut in the same ratio of sines | Ceva's theorem in its trigonometric form | equal parts |
| two curves cross once here | X and K on the same two curves | X = K |

The rules are applied round after round until the goal follows or nothing new does. For the 409
problems of HAGeo-409 this takes 0.4 seconds in total on one core.

Three settings select what the engine may use, so that the value of a theorem can be measured:
`USE_BASE` is close to the engine of the AlphaGeometry paper, `USE_SINES` adds the law of sines and
its converses, `USE_SQUARES` the fourth system.

## 5. The law of sines as a graph

In a triangle, log(side) − log sin(opposite angle) is the same number for all three sides. The sines
are new unknowns, one for every size of angle, and there is no fifth system for them: they are
eliminated on the fly.

Draw a graph whose nodes are the triangles of the figure and the classes of equal or supplementary
angles. Each corner of a triangle is an edge from the triangle to the class of its angle, labelled
with the opposite side. The law of sines says that the label is the sum of a number for the triangle
and a number for the class. So around every closed walk the labels, with alternating signs, add up
to zero, and that is an equation between lengths alone.

A breadth-first search gives every node a number. An edge whose label does not fit closes a cycle
that says something new about the lengths; a proof cites the shortest such cycle. Read the other way
round, two classes with the same number have the same sine, so their angles are equal or
supplementary, and the diagram tells which: a new equation between directions. At a right angle the
diagram cannot tell the two apart, so there one of the angles must be known to be right.

This one theorem replaces many: chains of similar triangles that would need auxiliary lines, Ceva
and Menelaus, isogonal conjugates. It accounts for most of the difference between the engines in the
[README](../README.md#where-is-the-creativity).

## 6. Auxiliary points

When nothing more follows and the goal does not, a proof may still exist that talks about points
nobody drew. AlphaGeometry asks a language model for them. porism tries its luck, in a way that
makes luck likely.

**An attempt** adds four points at once to the closed figure and closes it again. Closing an
extension is cheap, because the four systems of the original figure are copied and not computed
again.

**A contest.** Each point is the winner of 64 random constructions (intersections, feet, midpoints,
circumcentres, reflections, …). The score counts coincidences on the diagram: lines and circles that
already pass through two or three points of the figure and also through the candidate. A point where
nothing unusual happens is not worth a name. [HAGeo](https://arxiv.org/abs/2512.00097) looks for new
points in the same spirit, where lines and circles meet on the diagram.

**By-products.** Most attempts miss the goal, but many of them prove something new about the points
of the original figure. The auxiliary points are discarded and the fact is kept: later attempts
start from a figure that knows more. The Greeks called such a find a *porism*, a result uncovered
while proving something else. AlphaGeometry 2 shares facts between its search trees for the same
reason.

**Episodes.** Every 512 attempts the search moves on to a new episode. It adds one conspicuous point
to the figure for good and collects by-products about the enlarged figure, for as long as they keep
coming.

**Phantom points.** One attempt in eight constructs a point of the figure a second time, in a
different way, under a new name. If the figure then proves that both names mean the same place, every
fact about one becomes a fact about the other. Mathematicians do this when they write "let X′ be the
second intersection; we show that X′ = X". IMO 2011 Problem 6 is solved like that.

The budget is a number of attempts, not of seconds, and every attempt has its own random numbers. So
the result depends on the seed and not on the speed of the machine or the number of threads.

**What each part is worth.** HAGeo-409 again, with 2,048 attempts per problem and one part taken away
at a time:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/parts-dark.svg">
  <img alt="Problems of HAGeo-409 proved within 2,048 attempts: 373 with everything, 361 without by-products, 354 without contests, 367 without squares, 321 without the law of sines, 309 with only AlphaGeometry's theorems, 233 when by-products and contests are missing too" src="assets/parts-light.svg" width="100%">
</picture>

Without the law of sines 52 problems are lost, more than with any other part. New points make up for
much of what is missing: with only AlphaGeometry's theorems the search has to find a point for 123
problems that need none otherwise, and finds one for 106 of them. To that engine, contests and
by-products together are worth 76 problems. Of its 309 proofs, 16 use a phantom point, for which
AlphaGeometry has no rule.

## 7. From a closed figure to a proof

The search only answers yes or no. For the proof, the winning figure is closed once more while every
step is recorded, including the redundant ones.

Take a premise of some step. It is a linear combination of conclusions of earlier steps, usually in
many ways, and the choice decides how long the proof becomes. porism starts from the combination that
elimination gives and exchanges its elements one by one for others, as long as the set of all steps
it depends on, directly or not, gets smaller. The coefficients are found modulo p and lifted to
rational numbers. Auxiliary points that are not needed have been removed before; now the steps of the
finished proof are tried one after the other, and those it can do without go too. Four proofs are
written with different random numbers, and the shortest is kept.

A proof is a list of claims. Each names its theorem and its premises, and each premise carries the
exact rational combination of earlier claims that yields it:

    23  OO₂ ⟂ CN                  perpendicular bisector: CO = NO (−1 − 4), 10
    24  MR = NR                   similar triangles, SAS: 7, NO = MO (4 − 2)

"CO = NO (−1 − 4)" reads: this premise is minus claim 1 minus claim 4.

## 8. The checker

`src/porism/check.py` is written in Python, shares no code with the engine and does not know its
theorems. The two have one file in common, the table that says what each construction means, and a
test compares that table with AlphaGeometry's own. The checker accepts a proof only if

1. every hypothesis is a fact of the problem, read again from the problem's text;
2. every premise is an exact rational combination of earlier claims (`fractions.Fraction`);
3. **every step is a theorem on its own.** The checker takes the points and premises of one step,
   moves the points at random, and corrects them by Newton's method until the premises of *that step*
   hold again, and nothing else is preserved. The conclusion must still hold, to 40 digits;
4. the goal is an exact rational combination of the claims;
5. on fresh random diagrams of the whole problem every claim holds to 40 digits.

Point 3 is the heart of it. A wrong theorem would have to survive on random figures that satisfy its
premises and are otherwise unrelated to the problem. The checker does not need to know why a step is
true, so an error in one of the rules cannot hide in the checker as well.

Where the premises are singular at the given diagram (several families of figures satisfy them and
cross there), one random move may land in the harmless family. There the checker asks for twenty
diagrams that agree. This was learned the hard way: an earlier version of the engine guessed "equal"
where "supplementary" was as likely, at right angles, and an earlier version of the checker let a few
such steps pass ([protocol](protocol.md)).

This is a randomised test and not a formal proof: it can be wrong with a tiny probability, not with a
clever argument. It is stronger than comparing the goal with a few diagrams and weaker than a proof
in Lean.

## 9. What a theorem did not need

AlphaGeometry's best-known find is that its proof of IMO 2004 Problem 1 never used that O is the
midpoint of BC, so the theorem holds more generally. That was noticed by reading the proof.
`porism generalize` looks for it. A point is usually placed by two curves, for example a midpoint of
BC by the line BC and the perpendicular bisector of BC. The command takes one curve away, draws the
new figure, checks numerically that the goal still holds, and tries to prove it. What survives is
dropped, and the search goes on with the rest until every remaining hypothesis is needed, or at least
until none can be dropped by a proof that the search finds.

## 10. What nobody asked

`porism discover` turns the prover around. There is a figure and no goal, and the answer is a list of
theorems. It takes four steps.

**What is true?** The figure is drawn and then moved a little, twice. Every free point goes its own
way in twelve small steps, and after each step the constructions are repeated, so that an
intersection stays the same one of two. What holds on both pictures to nine digits is taken to be
true in general. The program looks for points that coincide, points on lines and circles, lines and
circles that meet or touch where no point is, midpoints, bisectors and isogonal lines, parallels,
right angles and other constant angles, equal lengths and simple ratios, special triangles and
quadrilaterals, similar triangles, equal angles.

**How deep is it?** The figure is closed as usual, but one layer of theorems at a time. The round in
which a fact first follows is its *level*. What never follows needs a new point, and that makes it more
interesting, not less.

**How to say it?** A hundred true facts are usually a few theorems and their shadows. So every fact is
collected in its largest form: all points of a circle, all equal segments. Then the list is made from
the top. A fact is left out if the constructions already say it, or if it follows from what has been
listed by adding angles and ratios; it moves to a second list, `more`, if a single round of theorems
gives it.

**What is interesting?** The benchmarks are 765 figures with a question that somebody found worth
asking. `scripts/fit_interest.py` learns from three of them, 356 figures, which of the true facts it
is: the probability of a fact goes with exp(*w* · *x*), a conditional logit model, where *x* are 35
features: the kind of fact, its level, how much of it is drawn, how late its points were constructed,
whether it is about a shape that cannot change. The weights are in `engine/discover.c`. On the 409
figures of HAGeo-409, which it has not seen, the question is among the true facts of 381, and there it
comes first in

| | first | among three | among ten |
|---|---:|---:|---:|
| my guess of the weights | 67.5% | 83.5% | 96.3% |
| the fitted weights | **77.2%** | 92.9% | 99.2% |
| fitted without the order of construction | 73.0% | 90.3% | 98.4% |
| a true fact at random | 10.4% | | |

`scripts/rediscover.py` measures the finished list, in which shadows are left out. There a question
counts as found at place *k* if it follows from the constructions and the first *k* facts by adding
angles and ratios, without another theorem. HAGeo-409: 289 first, 336 among the first three, 383 in the
list. The other 26 ask for equal angles or ratios between segments that are not drawn, and the program
only talks about those it can see.

**A caveat.** HAGeo-409 did not touch the weights, but it was not a blind test either: figures of all
four sets were used to find mistakes in the program, and isogonal lines were added to the list of
kinds because questions about them were missing. The first run with my guess of the weights, before
any of that, had 242 questions first.

**Points without a name.** Three lines may meet where the figure has no point, or two circles touch.
Then the fact brings a construction of the point with it, and the prover takes it from there. That is
how the tangent circles of IMO 2011 Problem 6 are found and proved, although the benchmark asks for
three points on a line.

## 11. A figure under a hand

On [the page](https://andreiciubara.me/porism/) one draws a figure and drags its points, and the
theorems stay with it. That asks three things of the engine that a benchmark does not.

**The same figure again.** A line and a circle meet twice. Which of the two points is P? When a figure
moves in small steps, the usual answer is the one that is nearer to where P was. But then the figure
depends on the way it went: pull a point through a place where the two meet, bring it back, and P may
have changed sides. `engine/board.c` numbers the solutions instead, by their place on one of the
curves. A point on a curve remembers its place there, and a square the side on which it was drawn. So
the picture is a function of where the free points are, and a figure that is pulled apart and put back
is the same figure. `tests/board_all.c` drags all 765 benchmark figures about and compares.

**A proof for this picture.** A proof is about one configuration, as [section 14](#14-limits) says, and a
hand moves from one to the next. So the engine proves the theorem in a picture a hair away from the
one on the screen. After every drag the page checks the claims of the proof again, line by line, with
the coordinates of the new picture. If one of them is wrong there, a new proof is made; if the
statement itself is, the page says so. The same option exists in Python, `porism.solve(…, at=…)`.

**Without a server.** The C code is compiled to WebAssembly, 310 KB, and runs in the visitor's browser:
one thread looks at the figure after every move, up to three look for proofs that need a new point,
each with other random numbers. The first to find one wins.

**A problem every day.** `web/invent.mjs` plays with the tools of the page: it draws figures at random,
asks what is always true about them, cuts each figure down to the points that a fact needs, and keeps
the fact if dropping any one condition makes it false, if it is not obvious, and if the program proves
it. In five minutes it found 6,536 theorems. A year of them is on the page, an easy one on Mondays and
a hard one on Sundays, every proof verified by the checker of [section 8](#8-the-checker). Many will be
known; a machine that plays does not read.

## 12. Inventing theorems, and looking for gaps

**Theorems.** `porism.invent` draws random figures, closes them, adds points, and closes them again.
A fact about the first figure that only the second one proves is a theorem that needs auxiliary
points. This is how AlphaGeometry makes its training data, and porism the data for its small
[language model](#13-the-language-model). It is also a test: the search must find such a theorem again
without being told the points.

**Gaps.** `porism.audit` asks a question from my notes on the paper: what changes when nobody knows
whether a statement is true? It draws random figures, lists the simple facts that hold on two
unrelated diagrams, and removes those that the engine derives. What remains is true, as far as two
diagrams can tell, and unproved. The rules for phantom points and for angles cut in the same ratio of
sines were added because of such lists.

## 13. The language model

The last steps of AlphaGeometry's recipe, in miniature. porism does not need them for its results.
They are here to ask what a model adds to an engine, on equal terms.

**Data.** `scripts/make_examples.py` draws four million random figures, in 82 minutes on four CPU
cores. It uses only the theorems of the paper and keeps what they prove only with new points: 156,881
theorems, with the points.

**Training.** `scripts/train.py` trains a transformer to write the points when it is given the
statement: five layers, four million parameters, just under two hours on the same four cores. One
theorem in 128 is kept away from it. AlphaGeometry's model has 151 million parameters and learned from a hundred
million proofs.

* *Statements are facts, not constructions*, so that two ways of drawing the same point look alike.
  The altitudes become `p0 p1 p2 : ; p3 : perp p3 p1 p0 p2 , perp p3 p2 p0 p1 ; ? perp p0 p3 p1 p2 =>`.
* *Names mean nothing.* The points are renamed at random in every example, so the network has to look a
  point up and cannot learn it by heart.
* *Answers can always be read.* While the model writes, only words are allowed that continue a
  construction of the engine. Two ways to write one construction count as one idea.

**Use.** `porism prove --model` asks for ideas, and the engine tries them in the order of their
probability. In our example the first one is the foot of the altitude from B, and that is enough:

```console
$ porism prove --model --no-sines --no-squares
a b c = triangle a b c; h = on_tline h b a c, on_tline h c a b; x1 = foot x1 b a c ? perp a h b c
...
proved: with x1 = foot x1 b a c; attempt 1, 0.000 s
```

It is not luck: with twenty different random seeds, the first idea was the foot of an altitude every
time, and the first or the second idea proved the theorem.

**Is it better than the diagram?** No. With the theorems of the paper, 256 attempts and four points
per attempt, the model beats random points and loses to the contest of [section 6](#6-auxiliary-points),
even on invented theorems that it has not seen. The [README](../README.md#who-should-propose-the-points)
has the chart, `results/proposals.csv` every problem. On HAGeo-409 the contest proves 46 problems that
the model misses, and the model 7 that the contest misses.

## 14. Limits

* **One configuration.** As in AlphaGeometry, a proof is about the configuration of the diagram.
  Whether two angles are equal or supplementary is read off, and the other cases of a theorem would
  need their own proof, usually the same one with other signs.
* **The language.** Problems are written in AlphaGeometry's language, with the same constructions.
  It covers most olympiad geometry with points, lines and circles, and no inequalities, no loci, no
  number of points *n*, and no "find all".
* **Non-degeneracy** is assumed: points that look different are different.
* **Not complete.** The engine may fail on a true statement, and does. Algebraic methods (Wu's method,
  Gröbner bases) decide whole classes of such statements, and give proofs that nobody can read.
* **The checker is a test**, as described above.

## 15. Where to find it in the code

| File | |
|---|---|
| `engine/field.h` | arithmetic modulo 2⁶¹ − 1 |
| `engine/problem.c`, `sketch.c` | the language and its diagrams |
| `engine/system.c` | a linear system that is kept solved |
| `engine/figure.c` | the four systems of a figure, candidates from the diagram |
| `engine/rules.c` | the theorems and the closure |
| `engine/search.c` | attempts, contests, by-products, episodes |
| `engine/proof.c` | short certificates |
| `engine/discover.c` | what is always true about a figure |
| `engine/board.c` | figures that are dragged |
| `engine/explore.c` | invented theorems, gaps |
| `src/porism/check.py` | the checker |
| `src/porism/prose.py`, `draw.py` | proofs as text and as animated drawings |
| `src/porism/generalize.py` | hypotheses that a theorem does not need |
| `src/porism/model.py`, `scripts/train.py` | the language model |
| [`web/`](../web) | the page: drawing, theorems and proofs in the browser |

The engine is 7,100 lines of C without dependencies. The Python side is 3,000 lines and needs only
`mpmath`; the language model also needs PyTorch.
