"""Pruebas simplificadas del validador de proyecto."""

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def test_simplified_validator():
    if __import__("os").environ.get("SNAPASSIST_INSIDE_RUN_ALL"):
        return
    result = subprocess.run(
        [sys.executable, str(ROOT / "scripts/validate-roadmap.py"), "--skip-manual"],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, f"El validador falló:\n{result.stderr}\n{result.stdout}"
    assert "¡TODAS LAS ETAPAS REQUERIDAS HAN SIDO VALIDADAS EXITOSAMENTE!" in result.stdout


def run_all_tests():
    test_simplified_validator()
    print("  ✓ test_simplified_validator")


if __name__ == "__main__":
    run_all_tests()
