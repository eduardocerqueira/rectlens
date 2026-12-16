from pathlib import Path

from rectlens import __version__


def test_version_matches_repository_version_file() -> None:
    version_file = Path(__file__).resolve().parents[2] / "VERSION"
    assert __version__ == version_file.read_text().strip()
