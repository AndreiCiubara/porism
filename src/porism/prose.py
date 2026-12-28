"""Proofs a person can read.

A claim is a linear equation in one of four languages: directions of lines, logarithms of lengths,
lengths, squared lengths. This module turns it back into the sentence it came from.
"""

from __future__ import annotations

import re
from fractions import Fraction
from typing import TYPE_CHECKING

from porism.check import statements
from porism.language import Fact

if TYPE_CHECKING:
    from porism.prover import Finding

SUBSCRIPT = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉")
HALF = {(1, 2): "½", (1, 3): "⅓", (2, 3): "⅔", (1, 4): "¼", (3, 4): "¾"}

RULES = {
    "line": "parallels through one point",
    "circle": "inscribed angles",
    "isosceles": "equal sides, equal base angles",
    "base-angles": "equal base angles, equal sides",
    "centre": "angle at the centre",
    "on-circle": "angle at the centre, converse",
    "perpendicular-bisector": "perpendicular bisector",
    "median": "midpoint of the hypotenuse",
    "AA": "similar triangles, AA",
    "SAS": "similar triangles, SAS",
    "SSS": "similar triangles, SSS",
    "bisector": "angle bisector theorem",
    "bisector-converse": "angle bisector theorem, converse",
    "split": "ratios on a line",
    "thales": "parallels cut proportional segments",
    "thales-converse": "proportional segments, parallels",
    "between": "a point between two others",
    "straight": "equality in the triangle inequality",
    "scale": "a rational ratio",
    "pythagoras": "Pythagoras, twice",
    "pythagoras-converse": "Pythagoras, converse",
    "stewart": "Stewart's theorem",
    "stewart-converse": "Stewart's theorem, converse",
    "power": "power of a point",
    "power-converse": "power of a point, converse",
    "sines": "law of sines around a cycle",
    "arcsine": "equal sines, equal angles",
    "same-point": "two curves cross once here",
    "ceva": "equal angles cut in the same ratio of sines",
}


def point(name: str) -> str:
    """``x1`` becomes X₁, ``pa`` becomes Pa: a capital starts a new point."""
    return re.sub(r"\d+", lambda m: m.group().translate(SUBSCRIPT), name[0].upper() + name[1:])


def segment(a: str, b: str) -> str:
    return "".join(sorted((point(a), point(b))))


def claim(relation: dict) -> str:
    """The sentence of a relation, for example ``AB ⟂ CD`` or ``AB · CD = AC · BD``."""
    constants = [(c, key[0]) for c, *key in relation["terms"] if len(key) == 1]
    pairs = [(c, key[0], key[1]) for c, *key in relation["terms"] if len(key) == 2]
    return _SENTENCE[relation["sys"]](pairs, constants)


def hypothesis(fact: Fact) -> str:
    """The sentence of a fact, for example ``B, C, O on a line``."""
    said = []
    for form, *_ in statements(fact):
        terms = [[int(c), *(key if isinstance(key, tuple) else (key,))] for key, c in form.terms]
        said.append(claim({"sys": form.system, "terms": terms}))
    return " and ".join(said)


def finding(fact: Finding) -> str:
    """What was discovered, for example ``AD, BE and CF meet in one point``."""
    sets = fact.points
    names = ["".join(map(point, p)) for p in sets]
    at = f" in {point(fact.touch)}" if fact.touch else ""
    match fact.kind:
        case "same":
            return f"{point(sets[0][0])} and {point(sets[0][1])} are the same point"
        case "line":
            return f"{', '.join(map(point, sets[0]))} on a line"
        case "circle":
            around = f" around {point(fact.centre)}" if fact.centre else ""
            return f"{', '.join(map(point, sets[0]))} on a circle{around}"
        case "meet":
            return f"{_list(_curves(fact))} meet in one point"
        case "tangent":
            line, circle = _curves(fact)
            return f"{line} touches {circle}{at}"
        case "touch":
            return f"{_list(_curves(fact))} touch{at}"
        case "square" | "rectangle" | "rhombus" | "parallelogram":
            return f"{names[0]} is a {fact.kind}"
        case "equilateral":
            return f"{names[0]} is equilateral"
        case "midpoint":
            middle, a, b = sets[0]
            return f"{point(middle)} is the midpoint of {segment(a, b)}"
        case "bisector":
            vertex, on, a, b = sets[0]
            return f"{point(vertex)}{point(on)} bisects {_corner([a, vertex, b])}"
        case "isogonal":
            vertex, a, b, x, y = sets[0]
            return f"{_corner([a, vertex, x])} = {_corner([y, vertex, b])}"
        case "perpendicular":
            return " ⟂ ".join(segment(*p) for p in sets)
        case "parallel":
            return " ∥ ".join(segment(*p) for p in sets)
        case "equal":
            return " = ".join(segment(*p) for p in sets)
        case "angle":
            return f"{_corner(sets[0])} = {fact.degrees}°"
        case "ratio":
            p, q = fact.ratio
            return f"{_times(q, segment(*sets[0]))} = {_times(p, segment(*sets[1]))}"
        case "similar":
            return f"{names[0]} ∼ {names[1]}"
        case "corners":
            return " = ".join(map(_corner, sets))
    raise ValueError(f"unknown kind of fact: {fact.kind}")


def _corner(points: list[str]) -> str:
    return "∠" + "".join(map(point, points))


def _curves(fact: Finding) -> list[str]:
    said = []
    for curve, points in zip(fact.curves, fact.points, strict=True):
        if curve == "line":
            said.append(segment(*points))
        elif curve == "circle":
            said.append("the circle " + "".join(map(point, points[:3])))
        else:
            said.append(f"the circle around {point(points[0])} through {point(points[1])}")
    return said


def _list(words: list[str]) -> str:
    return f"{', '.join(words[:-1])} and {words[-1]}"


def _number(x: Fraction) -> str:
    return HALF.get((x.numerator, x.denominator), str(x))


def _times(c: int, what: str) -> str:
    return what if c == 1 else f"{c} {what}"


# ---------- directions ----------


def _direction(pairs: list, constants: list) -> str:
    degrees = sum(c for c, _ in constants)
    plus = [(a, b) for c, a, b in pairs for _ in range(max(c, 0))]
    minus = [(a, b) for c, a, b in pairs for _ in range(max(-c, 0))]
    # plus - minus + degrees = 0
    if len(plus) == len(minus) == 1:
        (p,), (m,) = plus, minus
        if degrees % 180 == 0:
            shared = set(p) & set(m)
            if shared:
                return ", ".join(point(x) for x in sorted(set(p) | set(m))) + " on a line"
            return f"{segment(*p)} ∥ {segment(*m)}"
        if degrees % 180 == 90:
            return f"{segment(*p)} ⟂ {segment(*m)}"
        return f"{_angle(m, p)} = {-degrees % 180}°"
    if len(plus) == len(minus) == 2:
        # an angle between two lines that share a point has three letters
        choices = [
            (((minus[i], plus[0]), (plus[1], minus[1 - i])), len(set(minus[i]) & set(plus[0])))
            for i in (0, 1)
        ] + [
            (((minus[i], plus[1]), (plus[0], minus[1 - i])), len(set(minus[i]) & set(plus[1])))
            for i in (0, 1)
        ]
        best = max(
            choices, key=lambda t: min(t[1], 1) + min(len(set(t[0][1][0]) & set(t[0][1][1])), 1)
        )
        left, right = best[0]
        extra = -degrees % 180
        return f"{_angle(*left)} = {_angle(*right)}" + (f" + {extra}°" if extra else "")
    text = " + ".join(f"dir {segment(*x)}" for x in plus) or "0"
    return f"{text} = " + " + ".join(
        [f"dir {segment(*x)}" for x in minus] + ([f"{-degrees % 180}°"] if degrees % 180 else [])
    )


def _angle(m: tuple, p: tuple) -> str:
    """The directed angle from line m to line p."""
    shared = set(m) & set(p)
    if len(shared) == 1 and m != p:
        (v,) = shared
        a = m[0] if m[1] == v else m[1]
        b = p[0] if p[1] == v else p[1]
        return f"∡{point(a)}{point(v)}{point(b)}"
    return f"∡({segment(*m)}, {segment(*p)})"


# ---------- products of lengths ----------


def _product(pairs: list, constants: list) -> str:
    left = [(c, segment(a, b)) for c, a, b in pairs if c > 0]
    right = [(-c, segment(a, b)) for c, a, b in pairs if c < 0]
    number = Fraction(1)  # left * number = right
    for c, prime in constants:
        number *= Fraction(prime) ** c
    root = 1
    if {c for c, _ in left + right} == {2}:
        left, right, root = [(1, s) for _, s in left], [(1, s) for _, s in right], 2

    def side(items: list, factor: int) -> str:
        text = " · ".join(
            s if c == 1 else f"{s}{'²³'[c - 2] if c < 4 else f'^{c}'}" for c, s in items
        )
        if factor == 1:
            return text or "1"
        exact = round(factor**0.5)
        factor_ = (
            str(exact)
            if root == 2 and exact**2 == factor
            else f"√{factor}"
            if root == 2
            else str(factor)
        )
        return " · ".join(filter(None, [factor_, text]))

    return f"{side(left, number.numerator)} = {side(right, number.denominator)}"


# ---------- sums ----------


def _sum(square: bool):
    def sentence(pairs: list, _constants: list) -> str:
        mark = "²" if square else ""
        plus = [(c, segment(a, b), {a, b}) for c, a, b in pairs if c > 0]
        minus = [(-c, segment(a, b), {a, b}) for c, a, b in pairs if c < 0]
        ones = all(c == 1 for c, *_ in plus + minus)
        if square and len(plus) == len(minus) == 2 and ones:
            # PA² − PB² = QA² − QB²
            i = 0 if len(plus[0][2] & minus[0][2]) >= len(plus[0][2] & minus[1][2]) else 1
            return f"{plus[0][1]}² − {minus[i][1]}² = {minus[1 - i][1]}² − {plus[1][1]}²"
        text = [
            " + ".join(_times(c, s + mark) for c, s, _ in side) or "0" for side in (plus, minus)
        ]
        if len(minus) == 1 and len(plus) > 1 or (len(plus) > 1 and minus[0][0] > plus[0][0]):
            text.reverse()
        return " = ".join(text)

    return sentence


_SENTENCE = {"dir": _direction, "log": _product, "len": _sum(False), "sqr": _sum(True)}


# ---------- whole proofs ----------


def _source(origin: list, number: list[int]) -> str:
    """Where a premise comes from: ``3 − ½·7`` are steps with coefficients."""
    total: dict[int, Fraction] = {}
    for step, num, den in origin:
        total[number[step]] = total.get(number[step], Fraction(0)) + Fraction(num, den)
    text = ""
    for step, value in sorted(total.items(), key=lambda t: t[1] < 0):
        if not value:
            continue
        sign = "−" if value < 0 else "+" if text else ""
        body = str(step) if abs(value) == 1 else f"{_number(abs(value))}·{step}"
        text += f" {sign} {body}" if text else f"{sign}{body}"
    return text


def lines(proof: dict) -> list[tuple[str, str, str]]:
    """The proof as rows: number, claim, reason."""
    rows: list[tuple[str, str, str]] = []
    number: list[int] = []
    said: dict[str, int] = {}  # one hypothesis can be several equations
    for step in proof["steps"]:
        text = claim(step["claim"])
        given = step["rule"] == "given"
        if given and text in said:
            number.append(said[text])
            continue
        why = []
        for premise in step["premises"]:
            source = _source(premise["from"], number)
            if source.lstrip("−").isdigit():  # an earlier claim, perhaps read backwards
                why.append(source.lstrip("−"))
            elif step["rule"] == "line":
                why.append(source)
            elif source:
                why.append(f"{claim(premise['claim'])} ({source})")
        number.append(len(rows) + 1)
        if given:
            said[text] = number[-1]
        name = "given" if given else RULES.get(step["rule"], step["rule"])
        rows.append((str(number[-1]), text, f"{name}: {', '.join(why)}" if why else name))
    for goal in proof["goal"]:
        source = _source(goal["from"], number)
        if source.lstrip("−").isdigit():
            source = source.lstrip("−")
        rows.append(("∴", claim(goal["claim"]), source))
    return rows


def render(proof: dict, width: int = 100) -> str:
    """The proof as plain text."""
    rows = lines(proof)
    column = min(max((len(row[1]) for row in rows), default=0), 44)
    out = [proof["problem"], ""]
    for number, text, reason in rows:
        head = f"{number:>4}  {text:<{column}}  "
        room = max(width - len(head), 40)
        words, line, wrapped = reason.split(" "), "", []
        for word in words:
            if line and len(line) + len(word) + 1 > room:
                wrapped.append(line)
                line = ""
            line = f"{line} {word}" if line else word
        wrapped.append(line)
        out.append(head + wrapped[0])
        out.extend(" " * len(head) + rest for rest in wrapped[1:])
    return "\n".join(out)
