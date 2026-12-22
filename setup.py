"""Builds the C engine as one extension module. Everything else is in pyproject.toml."""

from glob import glob

from setuptools import Extension, setup

setup(
    ext_modules=[
        Extension(
            "porism._engine",
            sources=["src/porism/_engine.c", *sorted(glob("engine/*.c"))],
            depends=[*glob("engine/*.h"), "src/porism/definitions.inc"],
            include_dirs=["engine", "src/porism"],
            # Contracting a * b + c into one instruction changes the last bit of a coordinate, and
            # with it the search. A seed should give the same proof everywhere.
            extra_compile_args=["-std=gnu11", "-O3", "-ffp-contract=off", "-Wall"],
            libraries=["m", "pthread"],
            define_macros=[("Py_LIMITED_API", "0x030A0000")],
            py_limited_api=True,
        )
    ],
    options={"bdist_wheel": {"py_limited_api": "cp310"}},
)
