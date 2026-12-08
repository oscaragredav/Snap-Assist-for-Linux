#!/usr/bin/env python3
"""
Validador simplificado del proyecto SnapAssist.
Combina verificación automática de suite completa, verificación de empaquetado y chequeo rápido manual.
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def run_stage(name: str, description: str, commands: list[tuple[str, ...]]) -> bool:
    print(f"\n=========================================")
    print(f" Etapa: {name} - {description}")
    print(f"=========================================")
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE="1")
    for cmd in commands:
        print(f" Running: {' '.join(cmd)}")
        res = subprocess.run(cmd, cwd=ROOT, env=env)
        if res.returncode != 0:
            print(f"❌ FALLÓ: {' '.join(cmd)}")
            return False
    print(f"✓ {name}: PASÓ")
    return True


def check_build() -> bool:
    print(f"\n=========================================")
    print(f" Etapa: BUILD - Verificación de empaquetado")
    print(f"=========================================")
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE="1")
    with tempfile.TemporaryDirectory(prefix="snapassist-build-") as temp_dir:
        res = subprocess.run(["bash", "scripts/build-release.sh", temp_dir], cwd=ROOT, env=env)
        if res.returncode != 0:
            print("❌ FALLÓ: build-release.sh")
            return False
    print("✓ BUILD: PASÓ")
    return True


def main() -> None:
    parser = argparse.ArgumentParser(description="Validador simplificado de SnapAssist")
    parser.add_argument("--skip-manual", action="store_true", help="Omitir el recordatorio de prueba manual del usuario")
    args = parser.parse_args()

    python = sys.executable

    print("🚀 Iniciando validación de SnapAssist...")

    # 1. Pruebas Automáticas y Sintaxis
    stage1_cmds = [
        (python, "tests/run_all.py"),
        (python, "-m", "compileall", "-q", "snapassist", "tests", "scripts"),
        ("git", "diff", "--check"),
    ]
    if not run_stage("AUTO", "Suite de pruebas automáticas y sintaxis", stage1_cmds):
        sys.exit(1)

    # 2. Empaquetado
    if not check_build():
        sys.exit(1)

    # 3. Confirmación Visual / Usuario
    if not args.skip_manual:
        print(f"\n=========================================")
        print(f" Etapa: MANUAL - Verificación visual")
        print(f"=========================================")
        print("Realiza una comprobación visual rápida en tu escritorio (X11 / GNOME Shell):")
        print("  - Presiona 'Super+Z' y verifica que abre el menú de layout.")
        print("  - Ajusta una ventana y confirma que se ubica correctamente.")

        resp = input("\n¿Funciona la interfaz correctamente en tu sesión gráfica? [y/N]: ").strip().lower()
        if resp not in ("y", "si", "sí", "s"):
            print("❌ Validación manual cancelada por el usuario.")
            sys.exit(1)
        print("✓ MANUAL: Aprobado por el usuario")

    print("\n🎉 ¡TODAS LAS ETAPAS REQUERIDAS HAN SIDO VALIDADAS EXITOSAMENTE!")
    sys.exit(0)


if __name__ == "__main__":
    main()
