"""A geometry prover: linear algebra proposes a proof, an independent checker verifies it.

>>> import porism
>>> altitudes = "a b c = triangle a b c; h = on_tline h b a c, on_tline h c a b ? perp a h b c"
>>> result = porism.solve(altitudes)
>>> result.status
'proved'
>>> porism.check(result.proof).deductions
3
"""

from porism.check import ProofError, Report, check
from porism.generalize import Generalization, generalize
from porism.language import Problem, parse, read_problems
from porism.prover import Discovery, Finding, Result, audit, discover, invent, solve

__all__ = [
    "Discovery",
    "Finding",
    "Generalization",
    "Problem",
    "ProofError",
    "Report",
    "Result",
    "audit",
    "check",
    "discover",
    "generalize",
    "invent",
    "parse",
    "read_problems",
    "solve",
]
__version__ = "0.1.0"
