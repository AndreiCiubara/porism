"""Hypotheses that a theorem does not need."""

from __future__ import annotations

from problems import ALTITUDES

import porism
from porism.prose import hypothesis


def imo(name: str) -> str:
    return dict(porism.read_problems("data/imo_ag_30.txt"))[f"translated_imo_{name}"]


def test_o_can_be_anywhere():
    """IMO 2004 P1 holds for every point O with OB = OM = ON, not only the midpoint of BC."""
    found = porism.generalize(imo("2004_p1"))
    assert [hypothesis(f) for f in found.dropped] == ["B, C, O on a line", "BO = CO"]
    assert "o = free o" in found.general
    assert porism.check(found.result.proof, found.general).deductions > 5


def test_any_point_of_the_altitude():
    """IMO 2008 P1: four of the six points are on a circle for every point H of the altitude."""
    found = porism.generalize(imo("2008_p1a"))
    assert [hypothesis(f) for f in found.dropped] == ["BH ⟂ AC"]
    assert found.unused == ["d", "a1", "a2"]


def test_everything_is_needed():
    found = porism.generalize(ALTITUDES)
    assert not found.dropped and not found.open
    assert found.result.proved
