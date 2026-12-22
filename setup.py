"""Builds the C engine as one extension module. Everything else is in pyproject.toml."""

import sys
from glob import glob

from setuptools import Extension, setup

# Contracting a * b + c into one instruction changes the last bit, and with it the search path:
# results are meant to be the same on every machine.
flags = [] if sys.platform == "win32" else ["-std=gnu11", "-O3", "-ffp-contract=off", "-Wall"]

setup(
    ext_modules=[
        Extension(
            "porism._engine",
            sources=["src/porism/_engine.c", *sorted(glob("engine/*.c"))],
            depends=[*glob("engine/*.h"), "src/porism/definitions.inc"],
            include_dirs=["engine", "src/porism"],
            extra_compile_args=flags,
            libraries=[] if sys.platform == "win32" else ["m", "pthread"],
            define_macros=[("Py_LIMITED_API", "0x030A0000")],
            py_limited_api=True,
        )
    ],
    options={"bdist_wheel": {"py_limited_api": "cp310"}},
)
