"""Draw the charts of the README from the tables in ``results/``, light and dark."""

from __future__ import annotations

import csv
import math
from collections.abc import Callable, Iterable
from pathlib import Path
from xml.sax.saxutils import escape

from porism.draw import THEMES, Theme

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "assets"
FONT = 'font-family="system-ui,-apple-system,Segoe UI,Helvetica,Arial,sans-serif"'
WIDTH = 1040


def table(name: str) -> list[dict[str, str]]:
    with open(ROOT / "results" / name, encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


class Chart:
    """An SVG file under construction."""

    def __init__(self, colour: Theme, height: int, title: str, subtitle: str, description: str):
        self.colour, self.height = colour, height
        self.out = [
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WIDTH} {height}" '
            f'width="{WIDTH}" height="{height}" role="img" aria-labelledby="t d" {FONT}>'
            f'<title id="t">{escape(title)}</title><desc id="d">{escape(description)}</desc>'
            f'<rect x=".5" y=".5" width="{WIDTH - 1}" height="{height - 1}" rx="12" '
            f'fill="{colour.surface}" stroke="{colour.border}"/>'
        ]
        self.text(28, 38, title, size=17, weight=650)
        self.text(28, 60, subtitle, size=13, fill=colour.quiet)

    def text(self, x, y, words, *, size=12.5, fill="", anchor="start", weight=400) -> None:
        self.out.append(
            f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" fill="{fill or self.colour.ink}">{escape(str(words))}</text>'
        )

    def line(self, x1, y1, x2, y2, *, stroke="", width=1.0, dash="") -> None:
        dash = f' stroke-dasharray="{dash}"' if dash else ""
        self.out.append(
            f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" '
            f'stroke="{stroke or self.colour.grid}" stroke-width="{width}"{dash}/>'
        )

    def curve(self, points: Iterable[tuple[float, float]], stroke: str) -> None:
        path = "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in points)
        self.out.append(
            f'<path d="{path}" fill="none" stroke="{stroke}" stroke-width="2" '
            f'stroke-linejoin="round" stroke-linecap="round"/>'
        )

    def dot(self, x, y, fill: str, radius: float = 4.5) -> None:
        self.out.append(
            f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{radius}" fill="{fill}" '
            f'stroke="{self.colour.surface}" stroke-width="2"/>'
        )

    def bar(self, x, y, width, height, fill: str, rounded: bool) -> None:
        r = min(4.0, width) if rounded else 0
        self.out.append(
            f'<path d="M{x:.1f} {y:.1f}h{width - r:.1f}q{r} 0 {r} {r}v{height - 2 * r:.1f}'
            f'q0 {r} {-r} {r}h{r - width:.1f}z" fill="{fill}"/>'
        )

    def key(self, x, y, fill: str, words: str, line: bool = False) -> None:
        height = 3 if line else 12
        self.out.append(
            f'<rect x="{x}" y="{y - 4 - height / 2}" width="{16 if line else 12}" '
            f'height="{height}" rx="{height / 4}" fill="{fill}"/>'
        )
        self.text(x + (23 if line else 18), y, words, fill=self.colour.quiet)

    def save(self) -> str:
        return "".join(self.out) + "</svg>\n"


def write(name: str, draw: Callable[[Theme], Chart]) -> None:
    for theme, colour in THEMES.items():
        (OUT / f"{name}-{theme}.svg").write_text(draw(colour).save(), encoding="utf-8")
    print(name)


def attempts_needed(rows: Iterable[dict]) -> list[int]:
    """For every problem that was proved, the number of the attempt; 0 without a new point."""
    return sorted(int(row["attempts"]) for row in rows if row["attempts"])


def staircase(
    data: list[int], x: Callable, y: Callable, last: int, start: int = 0
) -> list[tuple[float, float]]:
    """Problems proved so far: those up to attempt ``start``, then one step after another."""
    points = [(x(1), y(sum(n <= start for n in data)))]
    for rank, n in enumerate(data, 1):
        if n > start:
            points += [(x(n), points[-1][1]), (x(n), y(rank))]
    return [*points, (x(last), y(len(data)))]


def attempts(colour: Theme) -> Chart:
    """Problems proved within a number of attempts, next to the published results."""
    full = attempts_needed(row for row in table("latest/hageo_409.csv") if row["stands"] == "yes")
    base = attempts_needed(r for r in table("search.csv") if r["variant"] == "base engine")
    left, right, top, bottom = 70, WIDTH - 216, 92, 396
    first = left + 74

    def x(n: float) -> float:
        return first + (right - first) * math.log10(n) / math.log10(20_000) if n else left

    def y(count: float) -> float:
        return bottom - (bottom - top) * count / 409

    plain = [sum(n == 0 for n in data) for data in (full, base)]
    chart = Chart(
        colour,
        456,
        "HAGeo-409: how many problems are proved, and how many attempts it takes",
        "An attempt adds up to four auxiliary points at once and closes the figure again.",
        f"porism proves {plain[0]} of 409 problems without a new point and {len(full)} within "
        f"20,000 attempts. With the theorems of the AlphaGeometry paper only, it proves {plain[1]} "
        f"without a new point and {len(base)} within 2,048 attempts. Published: AlphaGeometry 177, "
        "GenesisGeo 293.",
    )
    for count in range(0, 401, 100):
        chart.line(left - 16, y(count), right, y(count))
        chart.text(left - 24, y(count) + 4, count, fill=colour.quiet, anchor="end")
    for n in (0, 1, 10, 100, 1000, 10_000):
        name = f"{n:,}" if n else "none"
        chart.text(x(n), bottom + 21, name, fill=colour.quiet, anchor="middle")
    middle = (first + right) / 2
    chart.text(middle, bottom + 42, "attempts per problem", fill=colour.quiet, anchor="middle")
    for count, name in ((177, "AlphaGeometry 177"), (293, "best published 293")):
        chart.line(left - 16, y(count), right, y(count), stroke=colour.quiet, width=1.5, dash="6 4")
        chart.text(right + 14, y(count) + 4, name, fill=colour.quiet)
    for data, stroke, last in ((base, colour.quiet, 2048), (full, colour.follows, 20_000)):
        points = staircase(data, x, y, last)
        chart.line(x(0), points[0][1], *points[0], stroke=stroke, width=2)
        chart.curve(points, stroke)
        chart.dot(x(0), points[0][1], stroke)
        chart.dot(*points[-1], stroke)
        chart.text(x(0) - 5, points[0][1] - 11, sum(n == 0 for n in data), weight=650)
    at = x(2048) + 13, y(len(base)) - 4
    chart.text(*at, len(base), weight=650)
    chart.text(at[0] + 28, at[1], "same search, only AlphaGeometry's theorems")
    chart.text(right + 14, y(len(full)) + 4, f"porism {len(full)}", weight=650)
    return chart


PARTS = {
    "full": "porism",
    "without by-products": "without by-products of failed attempts",
    "without contests": "without contests: points at random",
    "without squares": "without squares: Pythagoras, Stewart, powers",
    "without sines": "without the law of sines",
    "base engine": "without both: AlphaGeometry's theorems",
    "base engine, blind search": "and without by-products and contests",
}


def parts(colour: Theme) -> Chart:
    """What the engine and the search are worth: take one part away at a time."""
    rows = table("search.csv")
    data = {v: attempts_needed(r for r in rows if r["variant"] == v) for v in PARTS}
    left, right, top, pitch = 356, WIDTH - 76, 112, 34
    height = top + pitch * len(data) + 16
    told = "; ".join(
        f"{PARTS[v]}: {len(d)}, of these {sum(n == 0 for n in d)} without a new point"
        for v, d in data.items()
    )
    chart = Chart(
        colour,
        height,
        "HAGeo-409: what each part is worth",
        "Problems proved within 2,048 attempts, with one part of the program removed at a time.",
        told,
    )
    chart.key(left, 88, colour.follows, "without a new point")
    chart.key(left + 166, 88, colour.invented, "with new points")

    def x(count: float) -> float:
        return left + (right - left) * count / 409

    for row, (variant, needed) in enumerate(data.items()):
        y = top + pitch * row
        plain = sum(n == 0 for n in needed)
        chart.text(left - 14, y + 14, PARTS[variant], anchor="end", weight=650 if not row else 400)
        chart.bar(x(0), y, x(plain) - x(0) - 1, 20, colour.follows, len(needed) == plain)
        if len(needed) > plain:
            chart.bar(x(plain) + 1, y, x(len(needed)) - x(plain) - 1, 20, colour.invented, True)
        chart.text(x(len(needed)) + 10, y + 14.5, len(needed), weight=650)
        chart.text(x(0) + 9, y + 14.5, plain, fill=colour.surface, weight=600)
    return chart


WAYS = {
    "contest": ("follows", "the diagram", "the best of 64 constructions, judged by coincidences"),
    "language model": ("invented", "the language model", ""),
    "at random": ("quiet", "luck", "constructions at random"),
}
PANELS = {"invented": "Theorems the engine invented", "HAGeo-409": "HAGeo-409"}


def proposals(colour: Theme) -> Chart:
    """Three ways to choose the points, on the engine closest to AlphaGeometry's."""
    rows = table("proposals.csv")
    most = 256
    top, bottom, told = 146, 400, []
    chart = Chart(
        colour,
        460,
        "Who should propose the points?",
        "Share proved within a number of attempts, among the problems that need a new point. "
        "Theorems of the paper only, four points per attempt.",
        "",
    )
    at = 28
    for slot, name, meaning in WAYS.values():
        words = f"{name}: {meaning}" if meaning else name
        chart.key(at, 90, getattr(colour, slot), words, line=True)
        at += 6.4 * len(words) + 52
    for panel, (name, title) in enumerate(PANELS.items()):
        left = 76 + panel * 480
        right = left + 330 - 40 * panel

        def x(n: float, left: float = left, right: float = right) -> float:
            return left + (right - left) * math.log(n) / math.log(most)

        def y(share: float) -> float:
            return bottom - (bottom - top) * share

        chart.text(left, top - 18, title, weight=650)
        for tenth in (0, 0.25, 0.5, 0.75, 1):
            chart.line(left, y(tenth), right, y(tenth))
            chart.text(left - 10, y(tenth) + 4, f"{tenth:.0%}", fill=colour.quiet, anchor="end")
        for n in (1, 4, 16, 64, 256):
            chart.text(x(n), bottom + 21, n, fill=colour.quiet, anchor="middle")
        chart.text((left + right) / 2, bottom + 42, "attempts", fill=colour.quiet, anchor="middle")
        for way, (slot, short, _) in reversed(WAYS.items()):
            mine = [r for r in rows if r["set"] == name and r["proposals"] == way]
            open_ = [r for r in mine if r["attempts"] != "0"]
            needed, of = attempts_needed(open_), len(open_)
            points = staircase(needed, x, lambda k, of=of: y(k / of), most, start=1)
            chart.curve(points, getattr(colour, slot))
            first, last = sum(n == 1 for n in needed) / of, len(needed) / of
            if panel == 0:
                chart.text(left + 5, points[0][1] - 7, f"{first:.0%}", weight=650)
            else:
                chart.dot(*points[-1], getattr(colour, slot))
                chart.text(right + 12, points[-1][1] + 4, f"{last:.0%}", weight=650)
                chart.text(right + 46, points[-1][1] + 4, short)
            told.append(f"{title}, {short}: {first:.0%} at once, {last:.0%} within {most} attempts")
    chart.out[0] = chart.out[0].replace('<desc id="d">', f'<desc id="d">{escape("; ".join(told))}')
    return chart


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for figure in (attempts, parts, proposals):
        write(figure.__name__, figure)
