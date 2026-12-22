"""An independent checker for the engine's proofs.

The checker shares no code with the engine. It does not know the engine's rules and does not read
their names. A proof is a list of claims, each a linear relation between directions, logarithms of
lengths, lengths or squared lengths, and it is accepted only if:

1. every hypothesis it uses is a fact of the problem, read again from the problem's text;
2. every premise is an exact rational combination of earlier claims (``fractions.Fraction``);
3. every step is a theorem on its own: the points are moved at random, then corrected by Newton's
   method so that the premises of that one step hold again and nothing else is preserved, and the
   conclusion must still hold to 40 digits;
4. the goal is an exact rational combination of the claims;
5. on fresh random diagrams of the whole problem, every claim holds to 40 digits.

Points 3 and 5 are randomised tests, not formal proofs, but a wrong step has to survive them by
accident. As in AlphaGeometry, a proof is about one configuration, because "equal or
supplementary" is decided by the picture. So the points move by a few percent of the figure, less
if the figure is close to a different configuration, and never by less than a millionth of it: a
false claim would then be off by about that much, or by its square, and not by 10^-40.
"""

from __future__ import annotations

import json
import math
import random
from collections.abc import Container, Iterable
from dataclasses import dataclass, field
from fractions import Fraction
from itertools import combinations

import mpmath as mp

from porism.language import Fact, Problem, parse

DIGITS = 60
TOLERANCE = mp.mpf(10) ** -40
SLOW = mp.mpf(10) ** -18  # where the premises have a double root and Newton converges linearly
DEPENDENT = (mp.mpf(10) ** -25, mp.mpf(10) ** -3)  # gradients this close to a span add nothing
MOVES = (0.05, 0.02, 0.01, 0.004, 0.001, 0.0002, 0.00002, 0.000002)
CROSSING = 20  # random diagrams that must agree where several families of solutions may cross
PRIMES = (2, 3, 5, 7)

Pair = tuple[str, str]
Diagram = dict[str, tuple[mp.mpf, mp.mpf]]


class ProofError(Exception):
    """The proof is wrong, or at least not proved."""


@dataclass(frozen=True)
class Relation:
    """``sum(c * u) = 0`` over the unknowns of one system.

    Keys are pairs of points, plus the integer 1 (one degree) in ``dir`` and primes (their
    logarithms) in ``log``. A ``dir`` relation is meant modulo 180 degrees.
    """

    system: str
    terms: tuple[tuple[Pair | int, Fraction], ...]

    @staticmethod
    def of(system: str, terms: dict[Pair | int, Fraction | int]) -> Relation:
        kept = {k: Fraction(c) for k, c in terms.items() if c}
        return Relation(system, tuple(sorted(kept.items(), key=lambda t: str(t[0]))))

    def points(self) -> set[str]:
        return {p for key, _ in self.terms if isinstance(key, tuple) for p in key}

    def same_as(self, other: Relation) -> bool:
        """Equality of statements: up to a factor, and up to half-turns for directions."""
        if self.system != other.system:
            return False
        a = {k: c for k, c in self.terms if k != 1 or self.system != "dir"}
        b = {k: c for k, c in other.terms if k != 1 or self.system != "dir"}
        if a.keys() != b.keys() or not a:
            return False
        key = next(iter(a))
        ratio = a[key] / b[key]
        if any(a[k] != ratio * b[k] for k in a):
            return False
        if self.system != "dir":
            return True
        turn = dict(self.terms).get(1, 0) - ratio * dict(other.terms).get(1, 0)
        return abs(ratio) == 1 and turn % 180 == 0


def pair(a: str, b: str) -> Pair:
    return (a, b) if a < b else (b, a)


def from_json(data: dict) -> Relation:
    """Read a relation as the engine prints it."""
    terms: dict[Pair | int, Fraction] = {}
    for coefficient, *what in data["terms"]:
        key = what[0] if len(what) == 1 else pair(*what)
        terms[key] = terms.get(key, Fraction(0)) + coefficient
    return Relation.of(data["sys"], terms)


# ---------- what the predicates mean ----------


def _directions(*signed: tuple[int, str, str], degrees: int = 0) -> Relation:
    terms: dict[Pair | int, Fraction] = {}
    for c, a, b in signed:
        terms[pair(a, b)] = terms.get(pair(a, b), Fraction(0)) + c
    terms[1] = Fraction(-degrees)
    return Relation.of("dir", terms)


def _lengths(*signed: tuple[int, str, str], ratio: tuple[int, int] = (1, 1)) -> Relation:
    terms: dict[Pair | int, Fraction] = {}
    for c, a, b in signed:
        terms[pair(a, b)] = terms.get(pair(a, b), Fraction(0)) + c
    for number, sign in ((ratio[0], -1), (ratio[1], 1)):
        for prime in PRIMES:
            while number % prime == 0:
                number //= prime
                terms[prime] = terms.get(prime, Fraction(0)) + sign
        if number != 1:
            raise ProofError(f"ratio out of range: {ratio}")
    return Relation.of("log", terms)


def statements(fact: Fact) -> list[list[Relation]]:
    """A fact as a conjunction of relations; each one comes with its equivalent forms."""
    p = fact.args
    match fact.predicate:
        case "coll":
            out = []
            for a, b, c in ((p[0], p[1], q) for q in p[2:]):
                sides = ((a, b), (a, c), (b, c))
                out.append([_directions((1, *s), (-1, *t)) for s, t in combinations(sides, 2)])
            return out
        case "para":
            return [[_directions((1, p[0], p[1]), (-1, p[2], p[3]))]]
        case "perp":
            return [[_directions((1, p[0], p[1]), (-1, p[2], p[3]), degrees=90)]]
        case "cong":
            return [[_lengths((1, p[0], p[1]), (-1, p[2], p[3]))]]
        case "eqangle":
            return [
                [_directions((1, p[2], p[3]), (-1, p[0], p[1]), (-1, p[6], p[7]), (1, p[4], p[5]))]
            ]
        case "eqratio":
            return [
                [_lengths((1, p[0], p[1]), (-1, p[2], p[3]), (-1, p[4], p[5]), (1, p[6], p[7]))]
            ]
        case "cyclic":
            out = []
            for a, b, c, d in ((p[0], p[1], p[2], q) for q in p[3:]):
                sums = [((a, b), (c, d)), ((a, c), (b, d)), ((a, d), (b, c))]
                out.append(
                    [
                        _directions((1, *s[0]), (1, *s[1]), (-1, *t[0]), (-1, *t[1]))
                        for s, t in combinations(sums, 2)
                    ]
                )
            return out
        case "midp":
            return statements(Fact("coll", p)) + statements(Fact("cong", (p[0], p[1], p[0], p[2])))
        case "rconst":
            return [[_lengths((1, p[0], p[1]), (-1, p[2], p[3]), ratio=fact.numbers)]]
        case "aconst":
            return [[_directions((1, p[1], p[2]), (-1, p[1], p[0]), degrees=fact.numbers[0])]]
        case "simtri" | "contri":
            a, b, c, d, e, f = p
            out = []
            for (x, y, z), (u, v, w) in (((a, b, c), (d, e, f)), ((b, c, a), (e, f, d))):
                here = ((1, x, z), (-1, x, y))
                out.append(
                    [
                        _directions(*here, (-1, u, w), (1, u, v)),
                        _directions(*here, (1, u, w), (-1, u, v)),
                    ]
                )
            out.append([_lengths((1, a, b), (-1, b, c), (-1, d, e), (1, e, f))])
            if fact.predicate == "contri":
                out.append([_lengths((1, a, b), (-1, d, e))])
            return out
    raise ProofError(f"unknown predicate: {fact.predicate}")


# ---------- measuring relations on a diagram ----------


def measure(
    relation: Relation, at: Diagram, movable: Container[str] = ()
) -> tuple[mp.mpf, dict[str, list[mp.mpf]]]:
    """How far a diagram is from satisfying a relation, and the gradient over the movable points."""
    value = mp.mpf(0)
    gradient: dict[str, list[mp.mpf]] = {}
    for key, c in relation.terms:
        k = mp.mpf(c.numerator) / c.denominator
        if not isinstance(key, tuple):
            value += k * (mp.pi / 180 if relation.system == "dir" else mp.log(key))
            continue
        (ax, ay), (bx, by) = at[key[0]], at[key[1]]
        x, y = bx - ax, by - ay
        square = x * x + y * y
        if relation.system == "dir":
            value += k * mp.atan2(y, x)
            gx, gy = -y / square, x / square
        elif relation.system == "log":
            value += k * mp.log(square) / 2
            gx, gy = x / square, y / square
        elif relation.system == "len":
            length = mp.sqrt(square)
            value += k * length
            gx, gy = x / length, y / length
        else:
            value += k * square
            gx, gy = 2 * x, 2 * y
        for name, sign in ((key[0], -1), (key[1], 1)):
            if name not in movable:
                continue
            row = gradient.setdefault(name, [mp.mpf(0), mp.mpf(0)])
            row[0] += sign * k * gx
            row[1] += sign * k * gy
    if relation.system == "dir":
        value -= mp.pi * mp.nint(value / mp.pi)
    return value, gradient


def holds(fact: Fact, points: dict[str, tuple[float, float]]) -> bool:
    """Whether a fact is true on a diagram, as far as double precision can tell."""
    at = {n: (mp.mpf(x), mp.mpf(y)) for n, (x, y) in points.items()}
    return all(
        min(abs(measure(form, at)[0]) for form in forms) < 1e-7 for forms in statements(fact)
    )


def correct(
    at: Diagram, relations: list[Relation], movable: Iterable[str] | None = None
) -> tuple[Diagram, mp.mpf] | None:
    """Move some points as little as possible until all the relations hold (Gauss-Newton).

    Returns the diagram and the precision that can be expected of its consequences. A relation that
    follows from the others has a dependent gradient, and dividing by what rounding leaves of it
    throws the points far away. If that happens, the search starts again and passes over gradients
    that are nearly dependent; at the end all the relations must hold in either case.
    """
    movable = set(at if movable is None else movable)
    for dependent in DEPENDENT:
        now = dict(at)
        for round_ in range(90):
            measured = [measure(r, now, movable) for r in relations]
            size = max((abs(v) for v, _ in measured), default=mp.mpf(0))
            if size < TOLERANCE / 1000:
                return now, TOLERANCE if round_ < 15 else SLOW
            if size > 3 or (round_ == 14 and size > mp.mpf(10) ** -6):
                break
            for name, (dx, dy) in _least_step(measured, dependent).items():
                x, y = now[name]
                now[name] = (x - dx, y - dy)
    return None


def _least_step(measured: list, dependent: mp.mpf) -> dict[str, tuple[mp.mpf, mp.mpf]]:
    """Solve J J^T w = v by elimination, skipping dependent rows, and return J^T w."""
    step: dict[str, list[mp.mpf]] = {}
    for row, target in _independent(measured, dependent):
        for (name, i), g in row.items():
            step.setdefault(name, [mp.mpf(0), mp.mpf(0)])[i] += g * target
    return {n: (d[0], d[1]) for n, d in step.items()}


def _independent(measured: list, dependent: mp.mpf) -> list:
    """An orthonormal basis of the gradients, each with the value it should take."""
    rows: list[tuple[dict[tuple[str, int], mp.mpf], mp.mpf]] = []
    for value, gradient in measured:
        row = {(n, i): g[i] for n, g in gradient.items() for i in (0, 1) if g[i]}
        size = mp.sqrt(sum(g * g for g in row.values()))
        if not size:
            continue
        for other, target in rows:  # Gram-Schmidt
            dot = sum(g * other[k] for k, g in row.items() if k in other)
            if dot:
                for k, g in other.items():
                    row[k] = row.get(k, mp.mpf(0)) - dot * g
                value -= dot * target
        length = mp.sqrt(sum(g * g for g in row.values()))
        if length > size * dependent:
            rows.append(({k: g / length for k, g in row.items()}, value / length))
    return rows


def shake(at: Diagram, size: float, rng: random.Random) -> Diagram:
    """Move every point at random."""
    return {
        n: (x + mp.mpf(rng.gauss(0, size)), y + mp.mpf(rng.gauss(0, size)))
        for n, (x, y) in at.items()
    }


# ---------- the checker ----------


@dataclass
class Report:
    """What was verified."""

    name: str
    hypotheses: int = 0
    deductions: int = 0
    combinations: int = 0
    trials: int = 0
    diagrams: int = 0
    move: float = 1.0
    rules: dict[str, int] = field(default_factory=dict)


def check(
    proof: dict | str, statement: str | None = None, *, seed: int = 0, diagrams: int = 2
) -> Report:
    """Verify a proof. Returns a report, or raises :class:`ProofError`.

    A proof carries the problem it solves. Pass the original ``statement`` to make sure that it is
    the same problem, with nothing added but auxiliary points.
    """
    if isinstance(proof, str):
        proof = json.loads(proof)
    if statement is not None:
        _same_problem(parse(str(statement)), parse(proof["problem"]))
    with mp.workdps(DIGITS):
        return _check(proof, random.Random(seed), diagrams)


def _same_problem(asked: Problem, solved: Problem) -> None:
    if solved.clauses[: len(asked.clauses)] != asked.clauses:
        raise ProofError("the proof is about another figure")
    if solved.goal != asked.goal:
        raise ProofError(f"the proof is about {solved.goal}, not {asked.goal}")


def _check(proof: dict, rng: random.Random, diagrams: int) -> Report:
    problem = parse(proof["problem"], proof.get("name", ""))
    if problem.goal is None:
        raise ProofError("nothing to prove")
    report = Report(problem.name)
    base: Diagram = {n: (mp.mpf(x), mp.mpf(y)) for n, (x, y) in proof["points"].items()}
    given = [form for fact in problem.facts() for form in statements(fact)]
    claims: list[Relation] = []

    for number, step in enumerate(proof["steps"]):
        claim = from_json(step["claim"])
        if step["rule"] == "given":
            if not any(claim.same_as(r) for forms in given for r in forms):
                raise ProofError(f"step {number} is not a hypothesis of the problem")
            report.hypotheses += 1
        else:
            premises = []
            for premise in step["premises"]:
                premises.append(from_json(premise["claim"]))
                _combination(premises[-1], premise["from"], claims, f"step {number}")
                report.combinations += 1
            report.trials += _theorem(premises, claim, base, rng, number)
            report.deductions += 1
            report.rules[step["rule"]] = report.rules.get(step["rule"], 0) + 1
        claims.append(claim)

    wanted = statements(problem.goal)
    proved = []
    for part in proof["goal"]:
        proved.append(from_json(part["claim"]))
        _combination(proved[-1], part["from"], claims, "the goal")
        report.combinations += 1
    for forms in wanted:
        if not any(r.same_as(form) for form in forms for r in proved):
            raise ProofError(f"the proof does not end with {problem.goal}")

    clauses = [
        (
            clause.points,
            [_closest(forms, base) for fact in clause.facts() for forms in statements(fact)],
        )
        for clause in problem.clauses
    ]
    base = _refine(base, clauses)
    for _ in range(diagrams):
        report.move = min(report.move, _elsewhere(base, clauses, claims + proved, rng))
        report.diagrams += 1
    return report


def _combination(target: Relation, parts: list, claims: list[Relation], where: str) -> None:
    total: dict[Pair | int, Fraction] = {}
    for index, numerator, denominator in parts:
        if not 0 <= index < len(claims):
            raise ProofError(f"{where} uses claim {index} before it is proved")
        claim = claims[index]
        if claim.system != target.system:
            raise ProofError(f"{where} mixes systems")
        for key, c in claim.terms:
            total[key] = total.get(key, Fraction(0)) + c * Fraction(numerator, denominator)
    if Relation.of(target.system, total) != target:
        raise ProofError(f"{where}: the linear combination does not give the premise")


def _theorem(
    premises: list[Relation], claim: Relation, base: Diagram, rng: random.Random, number: int
) -> int:
    """Test that the premises alone imply the conclusion near the diagram.

    Where the premises have constant rank, the diagrams that satisfy them form one smooth family,
    and a random member decides. If the rank at the given diagram is lower than next to it, several
    families may cross there: two angles with equal sines are equal in one and supplementary in the
    other, and at 90 degrees they meet. Then many random diagrams in a row have to agree.
    """
    names = set().union(claim.points(), *(p.points() for p in premises))
    start = {n: base[n] for n in names}
    trials = 0
    rank = None
    for move in MOVES:  # a large move can lead to another configuration, where the claim may fail
        agreed, wanted = 0, 2
        for _ in range(3 * CROSSING):
            trials += 1
            found = correct(shake(start, move, rng), premises)
            if not found or _collapsed(start, found[0]):
                if trials % 3 == 0 and not agreed:
                    break
                continue
            if abs(measure(claim, found[0])[0]) >= found[1]:
                break
            agreed += 1
            if agreed == 1:
                rank = _rank(premises, start) if rank is None else rank
                if found[1] == SLOW or rank < _rank(premises, found[0]):
                    wanted = CROSSING
            if agreed == wanted:
                return trials
    raise ProofError(f"step {number} does not follow from its premises")


def _rank(relations: list[Relation], at: Diagram) -> int:
    """The number of independent gradients."""
    measured = [(mp.mpf(0), measure(r, at, at.keys())[1]) for r in relations]
    return len(_independent(measured, mp.mpf(10) ** -10))


def _closest(forms: list[Relation], base: Diagram) -> Relation:
    """Of two mirror forms of a hypothesis, the one this diagram satisfies."""
    return min(forms, key=lambda r: abs(measure(r, base)[0]))


def _draw(guess: Diagram, clauses: list) -> tuple[Diagram, mp.mpf] | None:
    """Construct the diagram clause by clause; only the new points of a clause move."""
    at: Diagram = {}
    precision = TOLERANCE
    for points, relations in clauses:
        at.update({name: guess[name] for name in points})
        found = correct(at, relations, points)
        if not found:
            return None
        at, precision = found[0], max(precision, found[1])
    return at, precision


def _refine(base: Diagram, clauses: list) -> Diagram:
    """The same diagram to full precision."""
    found = _draw(base, clauses)
    if not found or any(abs(found[0][n][i] - base[n][i]) > 1e-5 for n in base for i in (0, 1)):
        raise ProofError("the diagram does not satisfy the hypotheses")
    return found[0]


def _elsewhere(base: Diagram, clauses: list, claims: list[Relation], rng: random.Random) -> float:
    """Find another diagram of the problem on which every claim holds; returns how far it moved."""
    shape = _orientations(base)
    failed = "no other diagram was found"
    for move in MOVES:
        for _ in range(3):
            found = _draw(shake(base, move, rng), clauses)
            if not found or _orientations(found[0]) != shape or _collapsed(base, found[0]):
                continue
            errors = [abs(measure(claim, found[0])[0]) for claim in claims]
            if max(errors) < found[1]:
                return move
            failed = f"claim {errors.index(max(errors))} fails"
    raise ProofError(f"on fresh diagrams of the problem, {failed}")


def _collapsed(before: Diagram, after: Diagram) -> bool:
    """Whether two points came much closer: a claim about them would then hold for no reason."""
    for a, b in combinations(before, 2):
        was = _distance(before, a, b)
        if was > 1e-12 and _distance(after, a, b) < was / 3:
            return True
    return False


def _distance(at: Diagram, a: str, b: str) -> float:
    (ax, ay), (bx, by) = at[a], at[b]
    return math.hypot(float(bx - ax), float(by - ay))


def _orientations(at: Diagram) -> list[int]:
    """Left turn, right turn or straight, for every triple of points."""
    p = {n: (float(x), float(y)) for n, (x, y) in at.items()}
    out = []
    for (ax, ay), (bx, by), (cx, cy) in combinations(p.values(), 3):
        u, v = (bx - ax) * (cy - ay), (by - ay) * (cx - ax)
        out.append(0 if abs(u - v) <= 1e-9 * (abs(u) + abs(v)) else 1 if u > v else -1)
    return out
