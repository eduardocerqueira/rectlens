"""Application version, read from the repository's single ``VERSION`` file.

Wheels ship the file inside the package (see ``pyproject.toml``); source
checkouts fall back to the repository root.
"""

from importlib.resources import files
from pathlib import Path


def _read_version() -> str:
    packaged = files("rectlens").joinpath("VERSION")
    if packaged.is_file():
        return packaged.read_text().strip()
    for parent in Path(__file__).resolve().parents:
        candidate = parent / "VERSION"
        if candidate.is_file():
            return candidate.read_text().strip()
    return "0.0.0-unknown"


__version__ = _read_version()
