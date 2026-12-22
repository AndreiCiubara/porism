"""A proof as an animated drawing, in one SVG file without scripts.

Top left, the figure is drawn hypothesis by hypothesis; then every deduction lights up the triangle,
circle or line it is about. Top right, the same steps in words. Below, the argument as a piano roll:
a row for every theorem, a note for every use of it, a thread from each fact to where it is used.
"""

from __future__ import annotations

import math
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from itertools import combinations, pairwise
from xml.sax.saxutils import escape

from porism.language import Call, Fact, Problem, definitions, parse
from porism.prose import RULES, claim, lines, point

SHORT = {
    "given": "given",
    "line": "parallels",
    "circle": "inscribed angles",
    "isosceles": "base angles",
    "base-angles": "base angles, converse",
    "centre": "angle at the centre",
    "on-circle": "centre, converse",
    "perpendicular-bisector": "perpendicular bisector",
    "AA": "similar, AA",
    "SAS": "similar, SAS",
    "SSS": "similar, SSS",
    "bisector": "bisector theorem",
    "bisector-converse": "bisector, converse",
    "thales": "Thales",
    "thales-converse": "Thales, converse",
    "between": "between",
    "straight": "triangle inequality",
    "scale": "rational ratio",
    "pythagoras": "Pythagoras",
    "stewart": "Stewart",
    "stewart-converse": "Stewart, converse",
    "power-converse": "power, converse",
    "sines": "law of sines",
    "arcsine": "equal sines",
    "same-point": "curves cross once",
    "ceva": "Ceva",
}
SIMILAR = {"AA", "SAS", "SSS"}
TRIANGLE = {"isosceles", "base-angles", "median"}
# constructions whose equal lengths are the radii of a circle one would draw
ROUND = {
    "circle",
    "circumcenter",
    "on_circle",
    "intersection_lc",
    "intersection_cc",
    "tangent",
    "cc_tangent0",
    "cc_tangent",
    "incenter2",
    "excenter2",
    "ninepoints",
    "2l1c",
}


@dataclass(frozen=True)
class Theme:
    """Colours: what is given is ink, what follows blue, what is invented orange, the goal green."""

    surface: str
    border: str
    ink: str
    quiet: str
    faint: str
    grid: str
    follows: str
    invented: str
    proved: str


THEMES = {
    "light": Theme(
        surface="#ffffff",
        border="#d1d9e0",
        ink="#1f2328",
        quiet="#59636e",
        faint="#9aa4ae",
        grid="#e6eaef",
        follows="#257de0",
        invented="#f47230",
        proved="#00b894",
    ),
    "dark": Theme(
        surface="#0d1117",
        border="#3d444d",
        ink="#f0f6fc",
        quiet="#9198a1",
        faint="#656c76",
        grid="#21262d",
        follows="#338ced",
        invented="#e76624",
        proved="#00a888",
    ),
}

XY = tuple[float, float]


def _f(x: float) -> str:
    return f"{x:.1f}".rstrip("0").rstrip(".").replace("-0", "0" if abs(x) < 0.05 else "-0")


def _t(x: float) -> str:
    return f"{x:.2f}s"


# ---------- shapes ----------


@dataclass(frozen=True)
class Shape:
    """A line through points, a circle about the first point, a circle through three, a triangle."""

    kind: str
    points: tuple[str, ...]


def shapes_of_fact(fact: Fact, circles: bool = True) -> list[Shape]:
    """What one would draw for a hypothesis or a goal."""
    p = fact.args
    match fact.predicate:
        case "coll" | "midp":
            return [Shape("line", p)]
        case "para" | "perp":
            return [Shape("line", p[:2]), Shape("line", p[2:])]
        case "cyclic":
            return [Shape("through", p)]
        case "cong":
            if circles and p[0] == p[2]:
                return [Shape("about", p[:2])]
            return [Shape("line", p[:2]), Shape("line", p[2:])]
        case "eqangle" | "eqratio":
            return [Shape("line", p[i : i + 2]) for i in range(0, len(p), 2)]
        case "simtri" | "contri":
            return [Shape("area", p[:3]), Shape("area", p[3:])]
        case _:
            return [Shape("line", p[i : i + 2]) for i in range(0, len(p) - 1, 2)]


def look_of(call: Call) -> str:
    """The figure itself is strong, helper lines are weak or dashed."""
    if len(definitions()[call.name].made) == len(call.args) or call.name in (
        "circle",
        "circumcenter",
    ):
        return "strong"
    return "dashed" if call.name in ("reflect", "mirror") else "weak"


def shapes_of_call(call: Call) -> list[Shape]:
    """What one would draw for a construction."""
    definition = definitions()[call.name]
    if len(definition.made) == len(definition.params) and len(call.args) > 1:
        corners = [*call.args, call.args[0]]
        return [Shape("line", side) for side in pairwise(corners)]
    value = dict(zip(definition.params, call.args, strict=True))
    if call.name in ("reflect", "mirror"):
        return [Shape("line", (value["a"], value["x"]))]
    out = []
    facts = [text.split() for text in definition.facts]
    middles = {f[1] for f in facts if f[0] == "coll"}
    for predicate, *names in facts:
        args = tuple(value[n] for n in names if n in value and not n.isupper())
        if predicate == "cong":
            if call.name in ROUND and names[0] == names[2] and names[0] not in middles:
                out.append(Shape("about", args[:2]))
        elif predicate == "eqangle":
            new = [w for w in definition.made if w in names]
            if new and len(set(names)) == 4:  # a bisector
                corner = max(set(names) - set(new), key=names.count)
                out.append(Shape("line", (value[corner], value[new[0]])))
        else:
            out += shapes_of_fact(Fact(predicate, args))
    return out


def shapes_of_step(step: dict) -> list[Shape]:
    """What a deduction is about."""
    p = tuple(x for x in step["points"] if isinstance(x, str))
    rule = step["rule"]
    claimed = {tuple(t[1:]) for t in step["claim"]["terms"] if len(t) == 3}
    if rule in SIMILAR:
        return [Shape("area", p[:3]), Shape("area", p[3:])]
    if rule in TRIANGLE:
        return [Shape("area", p[:3])]
    if rule == "circle":
        return [Shape("through", p)]
    if rule in ("centre", "on-circle"):
        return [Shape("about", p[:2]), Shape("area", p[:3]), Shape("line", (p[1], p[3]))]
    if rule == "line":
        return [Shape("line", p)]
    if rule in ("sines", "arcsine"):  # a walk from corner to corner
        corners = [p[i : i + 3] for i in range(0, len(p), 3)]
        claimed |= {(v, q) for a, v, b in corners for q in (a, b)}
    out = [Shape("line", pair) for pair in sorted(claimed)]
    if rule == "same-point":
        out += [Shape("about", (o, p[0])) for o in _centres(step)]
    return out


def _centres(step: dict) -> list[str]:
    """The points that a premise says are equally far from two others."""
    out = []
    for premise in step["premises"]:
        pairs = [set(t[1:]) for t in premise["claim"]["terms"] if len(t) == 3]
        if premise["claim"]["sys"] == "log" and len(pairs) == 2 and pairs[0] & pairs[1]:
            out += pairs[0] & pairs[1]
    return out


class Canvas:
    """Diagram coordinates to pixels, and shapes to path data."""

    def __init__(self, at: dict[str, XY], box: tuple[float, float, float, float], keep: Iterable):
        self.at = at
        self.box = box
        self._fit(list(at.values()))
        inside = list(at.values())
        for shape in keep:  # circles count too, unless they would make the rest small
            if shape.kind in ("about", "through"):
                before = self.scale
                (cx, cy), r = self._circle(shape)
                corners = [(cx - r, cy - r), (cx + r, cy + r)]
                self._fit(inside + corners)
                if self.scale > 0.75 * before:
                    inside += corners
        self._fit(inside)

    def _fit(self, points: list[XY]) -> None:
        (xs, ys), (x0, y0, x1, y1) = zip(*points, strict=True), self.box
        self.scale = min((x1 - x0) / (max(xs) - min(xs)), (y1 - y0) / (max(ys) - min(ys)))
        self.dx = (x0 + x1) / 2 - self.scale * (max(xs) + min(xs)) / 2
        self.dy = (y0 + y1) / 2 + self.scale * (max(ys) + min(ys)) / 2

    def __call__(self, p: str | XY) -> XY:
        x, y = self.at[p] if isinstance(p, str) else p
        return self.dx + self.scale * x, self.dy - self.scale * y

    def _circle(self, shape: Shape) -> tuple[XY, float]:
        a, b = (self.at[p] for p in shape.points[:2])
        if shape.kind == "about":
            return a, math.dist(a, b)
        c = self.at[shape.points[2]]
        (bx, by), (cx, cy) = ((q[0] - a[0], q[1] - a[1]) for q in (b, c))
        d = 2 * (bx * cy - by * cx)
        ux = (cy * (bx * bx + by * by) - by * (cx * cx + cy * cy)) / d
        uy = (bx * (cx * cx + cy * cy) - cx * (bx * bx + by * by)) / d
        return (a[0] + ux, a[1] + uy), math.hypot(ux, uy)

    def path(self, shape: Shape) -> str:
        if shape.kind == "line":
            ends = max(combinations(shape.points, 2), key=lambda t: math.dist(*map(self, t)))
            (ax, ay), (bx, by) = map(self, ends)
            return f"M{_f(ax)} {_f(ay)}L{_f(bx)} {_f(by)}"
        if shape.kind == "area":
            return "M" + "L".join(f"{_f(x)} {_f(y)}" for x, y in map(self, shape.points)) + "Z"
        centre, radius = self._circle(shape)
        (cx, cy), r = self(centre), radius * self.scale
        sx, sy = self(shape.points[1] if shape.kind == "about" else shape.points[0])
        ex, ey = 2 * cx - sx, 2 * cy - sy
        arc = f"A{_f(r)} {_f(r)} 0 1 1"
        return f"M{_f(sx)} {_f(sy)}{arc} {_f(ex)} {_f(ey)}{arc} {_f(sx)} {_f(sy)}"

    def same(self, shape: Shape) -> tuple:
        """Equal for shapes that look the same."""
        if shape.kind in ("line", "area"):
            return tuple(sorted((round(x), round(y)) for x, y in map(self, shape.points)))
        centre, radius = self._circle(shape)
        return tuple(round(v) for v in (*self(centre), radius * self.scale))

    def trail(self, shape: Shape, step: float = 5) -> list[XY]:
        """Points along a shape, in pixels."""
        if shape.kind in ("line", "area"):
            corners = [self(p) for p in shape.points]
            if shape.kind == "line":
                corners = list(max(combinations(corners, 2), key=lambda t: math.dist(*t)))
            out = []
            for (ax, ay), (bx, by) in pairwise(corners):
                n = max(1, int(math.dist((ax, ay), (bx, by)) / step))
                out += [(ax + (bx - ax) * i / n, ay + (by - ay) * i / n) for i in range(n)]
            return out
        centre, radius = self._circle(shape)
        (cx, cy), r = self(centre), radius * self.scale
        n = max(8, int(2 * math.pi * r / step))
        turn = 2 * math.pi / n
        return [(cx + r * math.cos(i * turn), cy + r * math.sin(i * turn)) for i in range(n)]


def upright(points: dict[str, XY], problem: Problem) -> dict[str, XY]:
    """Turn the diagram so that the second and third point lie on a level, the first above."""
    names = [p for p in problem.points if p in points][:3]
    if len(names) < 3:
        return points
    a, b, c = (points[n] for n in names)
    turn = -math.atan2(c[1] - b[1], c[0] - b[0])
    height = math.sin(turn) * (a[0] - b[0]) + math.cos(turn) * (a[1] - b[1])
    if height < 0:
        turn += math.pi
    cos, sin = math.cos(turn), math.sin(turn)
    return {n: (cos * x - sin * y, sin * x + cos * y) for n, (x, y) in points.items()}


def _labels(canvas: Canvas, names: Sequence[str], drawn: list[Shape], size: float) -> dict[str, XY]:
    """A free spot next to every point: as far as possible from curves, points and labels."""
    ink = [p for shape in drawn for p in canvas.trail(shape)]
    dots = [canvas(n) for n in names]
    placed: dict[str, XY] = {}
    for name in names:
        x, y = canvas(name)
        near = [p for p in ink if math.dist(p, (x, y)) < 40]
        best, spot = -1.0, (x, y)
        for reach in (0.95, 1.2):
            for i in range(24):
                angle = i * math.pi / 12
                u, v = x + reach * size * math.cos(angle), y + reach * size * math.sin(angle)
                clear = min((math.dist(p, (u, v)) for p in near), default=40)
                clear = min(clear, 40, *(1.2 * math.dist(d, (u, v)) for d in dots if d != (x, y)))
                clear = min(clear, *(0.6 * math.dist(q, (u, v)) for q in placed.values()), 40)
                if clear > best + 0.8:
                    best, spot = clear, (u, v)
        placed[name] = spot
    return placed


# ---------- the drawing ----------

STYLE = """
svg{font-family:system-ui,-apple-system,"Segoe UI",Helvetica,Arial,sans-serif}
.mono{font-family:ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,monospace}
.fx{transform-box:fill-box;transform-origin:center}
.on{animation:on .4s ease both}
.pop{animation:pop .45s cubic-bezier(.2,.9,.3,1.4) both}
.draw{stroke-dasharray:1 1;animation:draw .7s ease-out both}
.hit{opacity:0;animation:hit .8s ease-out both}
.thread{animation:thread .9s ease-out both}
.live{opacity:0;animation:live 2.6s ease-out infinite}
.flow{opacity:0}
@keyframes on{from{opacity:0}}
@keyframes pop{from{opacity:0;transform:scale(0)}}
@keyframes draw{from{stroke-dashoffset:1}}
@keyframes hit{0%{opacity:0}18%{opacity:1}100%{opacity:0}}
@keyframes thread{0%{opacity:0}25%{opacity:1}}
@keyframes live{0%{opacity:.8;transform:scale(.4)}100%{opacity:0;transform:scale(2.8)}}
"""


@dataclass
class Clock:
    """When things happen, in seconds."""

    clause: float
    given: list[float]
    invent: float
    step: list[float]
    goal: float

    @staticmethod
    def of(clauses: int, own: int, deductions: int) -> Clock:
        each = min(0.3, 2.8 / max(clauses, 1))
        given = [0.4 + each * i for i in range(own)]
        invent = 0.4 + each * own + 0.9
        given += [invent + 0.5 * i for i in range(clauses - own)]
        start = max(given, default=0) + (1.3 if clauses > own else 0.9)
        pace = min(0.6, max(0.13, 7.5 / max(deductions, 1)))
        step = [start + pace * i for i in range(deductions)]
        return Clock(each, given, invent, step, start + pace * deductions + 0.2)


def svg(
    proof: dict,
    theme: str | Theme = "light",
    *,
    title: str = "",
    statement: Sequence[str] = (),
    note: str = "",
    auxiliary: Sequence[str] = (),
    minor: Iterable[str] = (),
    tiles: Sequence[tuple[str, str]] = (),
    width: int = 1040,
    figure: int = 470,
    extra: Sequence[tuple[Shape, str]] = (),
) -> str:
    """Draw a proof.

    ``auxiliary`` names the points the search added, ``minor`` the points drawn small. ``tiles`` are
    a number and lines of caption each, shown in a row at the end. ``extra`` holds more lines and
    circles, each with a look: strong, weak or dashed.
    """
    colour = THEMES[theme] if isinstance(theme, str) else theme
    problem = parse(proof["problem"])
    invented = set(auxiliary)
    minor = set(minor)
    steps = proof["steps"]
    givens = [i for i, s in enumerate(steps) if s["rule"] == "given"]
    deductions = [i for i, s in enumerate(steps) if s["rule"] != "given"]
    own = sum(not invented & set(c.points) for c in problem.clauses)
    clock = Clock.of(len(problem.clauses), own, len(deductions))
    made_at = {p: clock.given[k] for k, c in enumerate(problem.clauses) for p in c.points}
    time_of = {i: max((made_at[p] for p in steps[i]["points"]), default=0) + 0.1 for i in givens}
    time_of |= dict(zip(deductions, clock.step, strict=True))

    # ----- the figure
    left, top = 24, 30
    hypotheses = [
        (shape, clock.given[k], "invented" if invented & set(clause.points) else look_of(call))
        for k, clause in enumerate(problem.clauses)
        for call in clause.calls
        for shape in shapes_of_call(call)
        if len(set(shape.points)) > 1
    ]
    hypotheses += [
        (shape, max(made_at.get(p, 0) for p in shape.points), look) for shape, look in extra
    ]
    goal = shapes_of_fact(problem.goal, circles=False) if problem.goal else []
    at = {n: (float(x), float(y)) for n, (x, y) in proof["points"].items()}
    margin = 24
    canvas = Canvas(
        at,
        (left + margin, top + margin, left + figure - margin, top + figure - 20 - margin),
        [s for s, *_ in sorted(hypotheses, key=lambda h: h[2] == "invented")],
    )
    looks = {
        "strong": f'class="draw" pathLength="1" stroke="{colour.ink}" stroke-width="1.5"',
        "weak": f'class="draw" pathLength="1" stroke="{colour.faint}" stroke-width="1.2"',
        "dashed": f'class="on" stroke="{colour.faint}" stroke-width="1.1" stroke-dasharray="2 4"',
        "invented": f'class="draw" pathLength="1" stroke="{colour.invented}" stroke-width="1.4"',
    }
    static: dict[tuple, str] = {}  # of two equal shapes the stronger one stays
    for shape, when, look in sorted(hypotheses, key=lambda h: list(looks).index(h[2])):
        static.setdefault(
            canvas.same(shape),
            f'<path {looks[look]} d="{canvas.path(shape)}" style="animation-delay:{_t(when)}"/>',
        )
    body = [*reversed(static.values())]
    for i in deductions:
        lines_, areas = [], []
        for shape in shapes_of_step(steps[i]):
            (areas if shape.kind == "area" else lines_).append(canvas.path(shape))
        delay = f'style="animation-delay:{_t(time_of[i])}"'
        if areas:
            body.append(
                f'<path class="hit" d="{"".join(areas)}" fill="{colour.follows}" '
                f'fill-opacity=".22" stroke="{colour.follows}" stroke-width="1.6" '
                f'stroke-linejoin="round" {delay}/>'
            )
        if lines_:
            body.append(
                f'<path class="hit" d="{"".join(lines_)}" stroke="{colour.follows}" '
                f'stroke-width="2.4" stroke-linecap="round" {delay}/>'
            )
    for shape in goal:
        fill = f'fill="{colour.proved}" fill-opacity=".15" ' if shape.kind == "area" else ""
        body.append(
            f'<path class="draw" d="{canvas.path(shape)}" pathLength="1" {fill}'
            f'stroke="{colour.proved}" stroke-width="2.6" stroke-linecap="round" '
            f'style="animation-delay:{_t(clock.goal)}"/>'
        )
    dots: list[str] = []
    drawn = [s for s, *_ in hypotheses] + goal
    spots = _labels(canvas, [p for p in problem.points if p not in minor], drawn, 14)
    for name in problem.points:
        x, y = canvas(name)
        when = f'style="animation-delay:{_t(made_at[name] + 0.15)}"'
        fill = colour.invented if name in invented else colour.ink
        if name in invented:
            dots.append(
                f'<circle class="fx live" cx="{_f(x)}" cy="{_f(y)}" r="9" fill="none" '
                f'stroke="{fill}" stroke-width="1.6" {when}/>'
            )
        r = 4.5 if name in invented else 2 if name in minor else 3.2
        dots.append(
            f'<circle class="pop fx" cx="{_f(x)}" cy="{_f(y)}" r="{r}" '
            f'fill="{colour.faint if name in minor else fill}" stroke="{colour.surface}" '
            f'stroke-width="1.4" {when}/>'
        )
        if name in spots:
            u, v = spots[name]
            weight = ' font-weight="700"' if name in invented else ""
            dots.append(
                f'<text class="on" x="{_f(u)}" y="{_f(v + 4.5)}" text-anchor="middle"{weight} '
                f"{when}>{point(name)}</text>"
            )
    out = [
        f'<clipPath id="panel"><rect x="{left}" y="{top}" width="{figure}" height="{figure - 12}" '
        f'rx="8"/></clipPath><g clip-path="url(#panel)"><g fill="none">{"".join(body)}</g>'
        f'<g font-size="14" font-style="italic" font-family="Georgia,\'Times New Roman\',serif" '
        f'fill="{colour.ink}">{"".join(dots)}</g></g>'
    ]

    # ----- the same in words
    x0, x1 = left + figure + 26, width - 24
    y = 44.0
    if title:
        out.append(
            f'<text x="{x0}" y="{y}" font-size="16" font-weight="650" fill="{colour.ink}">'
            f"{escape(title)}</text>"
        )
        y += 22
    for text in statement:
        out.append(
            f'<text x="{x0}" y="{_f(y)}" font-size="13" fill="{colour.quiet}">{escape(text)}</text>'
        )
        y += 18
    if note:
        y += 6
        out.append(
            f'<g class="on" style="animation-delay:{_t(clock.invent)}"><circle cx="{x0 + 4}" '
            f'cy="{_f(y - 4)}" r="4" fill="{colour.invented}"/><text x="{x0 + 16}" y="{_f(y)}" '
            f'font-size="13" fill="{colour.ink}">{escape(note)}</text></g>'
        )
        y += 18
    out += _ledger(proof, colour, clock, time_of, (x0, y + 4, x1, top + figure - 24))

    # ----- the piano roll
    roll, bottom = _roll(proof, colour, clock, time_of, invented, (left, top + figure + 16, x1))
    out += roll
    if tiles:
        out.append(_tiles(tiles, colour, clock.goal + 0.5, (left, bottom + 26, x1)))
        bottom += 92
    height = int(bottom + 22)
    what = escape(f"{title or proof.get('name') or 'A proof'}: animated proof")
    words = escape(
        f"{len(givens)} given facts, {len(deductions)} deductions"
        + (f", auxiliary points {', '.join(map(point, auxiliary))}" if auxiliary else "")
        + f". Conclusion: {lines(proof)[-1][1]}."
    )
    head = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" '
        f'height="{height}" role="img" aria-labelledby="t d"><title id="t">{what}</title>'
        f'<desc id="d">{words}</desc><style>{STYLE}'
        "@media (prefers-reduced-motion:reduce){*{animation:none!important}.flow{display:none}}"
        "</style>"
        f'<rect x=".5" y=".5" width="{width - 1}" height="{height - 1}" rx="12" '
        f'fill="{colour.surface}" stroke="{colour.border}"/>'
    )
    return head + "".join(out) + "</svg>\n"


def _ledger(proof, colour, clock, time_of, box) -> list[str]:
    """The proof in words; older lines scroll away."""
    x0, y0, x1, y1 = box
    pitch = 19.0
    window = int((y1 - y0) / pitch)
    rows, when = [], []
    times = _row_times(proof, clock, time_of)
    for (number, text, reason), t in zip(lines(proof), times, strict=True):
        rows.append((number, text, "" if number == "∴" else reason.split(":")[0]))
        when.append(t)
    hidden = max(0, len(rows) - window)
    total = when[-1] + 0.2
    stops = []
    for k in range(hidden):  # row window + k arrives, everything moves up
        t = when[window + k]
        stops.append(f"{100 * (t - 0.12) / total:.2f}%{{transform:translateY({_f(-k * pitch)}px)}}")
        stops.append(f"{100 * t / total:.2f}%{{transform:translateY({_f(-(k + 1) * pitch)}px)}}")
    out = []
    if hidden:
        out.append(f"<style>@keyframes scroll{{0%{{transform:none}}{''.join(stops)}}}</style>")
    out.append(
        f'<clipPath id="words"><rect x="{x0 - 4}" y="{_f(y0 - 4)}" width="{x1 - x0 + 8}" '
        f'height="{_f(window * pitch + 4)}"/></clipPath>'
        f'<linearGradient id="fade" x2="0" y2="1"><stop stop-color="{colour.surface}"/>'
        f'<stop offset="1" stop-color="{colour.surface}" stop-opacity="0"/></linearGradient>'
        f'<g clip-path="url(#words)"><g font-size="12.5" '
        + (
            f'style="transform:translateY({_f(-hidden * pitch)}px);'
            f'animation:scroll {_t(total)} linear both"'
            if hidden
            else ""
        )
        + ">"
    )
    for k, ((number, text, reason), t) in enumerate(zip(rows, when, strict=True)):
        y = y0 + (k + 0.72) * pitch
        last = number == "∴"
        weight = ' font-weight="650"' if last else ""
        mark = (
            f'<rect x="{x0 - 4}" y="{_f(y - 13.5)}" width="{x1 - x0 + 8}" height="{pitch}" rx="4" '
            f'fill="{colour.proved}" fill-opacity=".16"/>'
            if last
            else ""
        )
        ink = colour.quiet if reason == "given" else colour.ink
        out.append(
            f'<g class="on" style="animation-delay:{_t(t)}">{mark}<text x="{x0 + 18}" '
            f'y="{_f(y)}" text-anchor="end" fill="{colour.quiet}">{number}</text>'
            f'<text x="{x0 + 28}" y="{_f(y)}" fill="{ink}"{weight}>{escape(_cut(text, 40))}</text>'
            f'<text x="{x1}" y="{_f(y)}" text-anchor="end" fill="{colour.quiet}">'
            f"{'proved' if last else escape(reason)}</text></g>"
        )
    out.append("</g>")
    if hidden:
        out.append(
            f'<rect x="{x0 - 4}" y="{_f(y0 - 4)}" width="{x1 - x0 + 8}" height="26" '
            f'fill="url(#fade)"/>'
        )
    out.append("</g>")
    return out


def _cut(text: str, most: int) -> str:
    return text if len(text) <= most else text[: most - 1].rstrip() + "…"


def _row_times(proof: dict, clock: Clock, time_of: dict[int, float]) -> list[float]:
    """When each row of the written proof appears; repeated hypotheses have no row of their own."""
    out, said = [], set()
    for i, step in enumerate(proof["steps"]):
        text = claim(step["claim"])
        if step["rule"] == "given":
            if text in said:
                continue
            said.add(text)
        out.append(time_of[i])
    return out + [clock.goal] * len(proof["goal"])


def _roll(proof, colour, clock, time_of, invented, box) -> tuple[list[str], float]:
    """A row for every theorem, a note for every use, a thread from every fact to its uses."""
    left, top, right = box
    steps = proof["steps"]
    used = list(dict.fromkeys(s["rule"] for s in steps if s["rule"] != "given"))
    rows = ["given", *used, "goal"]
    pitch = 13.0
    x0 = left + 146
    # hypotheses stand closer together than deductions
    n_given = sum(s["rule"] == "given" for s in steps)
    unit = (right - 14 - x0) / (0.55 * n_given + len(steps) - n_given + 1)
    wide = min(unit, 26.0)
    xs, x = [], x0 + 6
    for s in steps:
        xs.append(x)
        x += wide * (0.55 if s["rule"] == "given" else 1)
    goal_x = x + 0.2 * wide

    def y_of(rule: str) -> float:
        return top + (rows.index(rule) + 0.5) * pitch

    out = [f'<g font-size="11" fill="{colour.quiet}" text-anchor="end">']
    for rule in rows:
        out.append(
            f'<text x="{x0 - 10}" y="{_f(y_of(rule) + 3.8)}">'
            f"{escape(SHORT.get(rule, RULES.get(rule, rule)))}</text>"
        )
    out.append(f'</g><g stroke="{colour.grid}">')
    for rule in rows:
        out.append(f'<line x1="{x0}" y1="{_f(y_of(rule))}" x2="{right}" y2="{_f(y_of(rule))}"/>')
    out.append('</g><g fill="none" stroke-width="1">')

    def threads(sources: Iterable[int], x: float, y: float) -> str:
        data = []
        for j in sorted(set(sources)):
            u, v = xs[j], y_of(steps[j]["rule"])
            bend = (x - u) / 2
            data.append(
                f"M{_f(u)} {_f(v)}C{_f(u + bend)} {_f(v)} {_f(x - bend)} {_f(y)} {_f(x)} {_f(y)}"
            )
        return "".join(data)

    for i, step in enumerate(steps):
        sources = [origin[0] for premise in step["premises"] for origin in premise["from"]]
        if sources:
            out.append(
                f'<path class="thread" d="{threads(sources, xs[i], y_of(step["rule"]))}" '
                f'stroke="{colour.follows}" opacity=".16" '
                f'style="animation-delay:{_t(time_of[i])}"/>'
            )
    sources = [origin[0] for goal in proof["goal"] for origin in goal["from"]]
    out.append(
        f'<path class="thread" d="{threads(sources, goal_x, y_of("goal"))}" '
        f'stroke="{colour.proved}" opacity=".6" style="animation-delay:{_t(clock.goal)}"/></g>'
    )
    for k, j in enumerate(sorted(set(sources))[:: max(1, len(set(sources)) // 10)]):
        begin = clock.goal + 1 + 0.27 * k
        out.append(
            f'<circle class="flow" r="2.2" fill="{colour.proved}">'
            f'<animateMotion path="{threads([j], goal_x, y_of("goal"))}" dur="2.7s" '
            f'begin="{_t(begin)}" repeatCount="indefinite"/><animate attributeName="opacity" '
            f'values="0;1;1;0" keyTimes="0;.1;.9;1" dur="2.7s" begin="{_t(begin)}" '
            f'repeatCount="indefinite"/></circle>'
        )
    size = max(3.0, min(0.72 * wide, 11))
    for i, step in enumerate(steps):
        given = step["rule"] == "given"
        w = min(size, 0.55 * wide * 0.8) if given else size
        fill = (
            colour.invented
            if given and invented & set(step["points"])
            else colour.faint
            if given
            else colour.follows
        )
        out.append(
            f'<rect class="pop fx" x="{_f(xs[i] - w / 2)}" y="{_f(y_of(step["rule"]) - 4)}" '
            f'width="{_f(w)}" height="8" rx="2" fill="{fill}" '
            f'style="animation-delay:{_t(time_of[i])}"/>'
        )
    out.append(
        f'<circle class="fx live" cx="{_f(goal_x)}" cy="{_f(y_of("goal"))}" r="7" fill="none" '
        f'stroke="{colour.proved}" stroke-width="1.6" '
        f'style="animation-delay:{_t(clock.goal + 0.4)}"/>'
        f'<circle class="pop fx" cx="{_f(goal_x)}" cy="{_f(y_of("goal"))}" r="5" '
        f'fill="{colour.proved}" style="animation-delay:{_t(clock.goal)}"/>'
    )
    return out, top + len(rows) * pitch


def _tiles(tiles, colour, when, box) -> str:
    """A row of numbers with captions."""
    left, top, right = box
    wide = (right - left) / len(tiles)
    out = [f'<line x1="{left}" y1="{_f(top)}" x2="{right}" y2="{_f(top)}" stroke="{colour.grid}"/>']
    for k, (number, *caption) in enumerate(tiles):
        x = left + k * wide
        out.append(
            f'<g class="on" style="animation-delay:{_t(when + 0.25 * k)}"><text x="{_f(x)}" '
            f'y="{_f(top + 36)}" font-size="26" font-weight="650" fill="{colour.ink}">'
            f"{escape(number)}</text>"
        )
        for i, text in enumerate(caption):
            out.append(
                f'<text x="{_f(x)}" y="{_f(top + 56 + 16 * i)}" font-size="12.5" '
                f'fill="{colour.quiet}">{escape(text)}</text>'
            )
        out.append("</g>")
    return "".join(out)
