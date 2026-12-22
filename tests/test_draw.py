"""The drawings are valid SVG and say what the proof says."""

from __future__ import annotations

import math
import re
import xml.etree.ElementTree as ET

import pytest
from problems import ALTITUDES, IMO_2012_P5, SIMSON

import porism
from porism import draw
from porism.language import Call, definitions, parse

SVG = "{http://www.w3.org/2000/svg}"


@pytest.fixture(scope="module", params=[ALTITUDES, SIMSON, IMO_2012_P5])
def result(request) -> porism.Result:
    return porism.solve(request.param, attempts=2000)


@pytest.mark.parametrize("theme", ["light", "dark"])
def test_a_drawing(result, theme):
    added = [clause.partition(" =")[0] for clause in result.auxiliary]
    text = draw.svg(result.proof, theme, title="A & B", auxiliary=added)
    root = ET.fromstring(text)
    width, height = float(root.get("width")), float(root.get("height"))
    assert "nan" not in text and "inf" not in text.replace("infinite", "")
    # one highlight per deduction at least, and one note per step
    steps = result.proof["steps"]
    deductions = [s for s in steps if s["rule"] != "given"]
    assert len(root.findall(f".//{SVG}path[@class='hit']")) >= len(deductions)
    assert len(root.findall(f".//{SVG}rect[@class='pop fx']")) == len(steps)
    # every point has its label inside the picture
    labels = {t.text: t for t in root.iter(f"{SVG}text")}
    for name in result.proof["points"]:
        label = labels[porism.prose.point(name)]
        assert 0 < float(label.get("x")) < width and 0 < float(label.get("y")) < height


def test_reduced_motion_shows_the_end(result):
    """Without its animations everything but the passing highlights is visible."""
    text = draw.svg(result.proof)
    style = re.search(r"<style>(.*?)</style>", text, flags=re.S).group(1)
    assert "prefers-reduced-motion:reduce){*{animation:none!important}" in style
    hidden = set(re.findall(r"\.(\w+)\{opacity:0", style))
    assert hidden == {"hit", "live", "flow"}


def test_every_construction_can_be_drawn():
    for definition in definitions().values():
        names = [f"p{i}" for i in range(len(definition.params))]
        for shape in draw.shapes_of_call(Call(definition.name, tuple(names))):
            assert set(shape.points) <= set(names)
            assert len(shape.points) >= (3 if shape.kind in ("area", "through") else 2)


def test_upright():
    problem = parse(ALTITUDES)
    points = {"a": (0.0, 0.0), "b": (1.0, 2.0), "c": (3.0, 1.0), "h": (1.0, 1.0)}
    turned = draw.upright(points, problem)
    assert math.isclose(turned["b"][1], turned["c"][1], abs_tol=1e-12)
    assert turned["a"][1] > turned["b"][1]
    for p in points:
        for q in points:
            assert math.isclose(math.dist(points[p], points[q]), math.dist(turned[p], turned[q]))
