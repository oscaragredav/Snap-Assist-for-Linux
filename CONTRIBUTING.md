# Contributing

Antes de empezar lee [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) y
[`docs/CODE_MAP.md`](docs/CODE_MAP.md); el estado actual y los problemas
conocidos están en [`docs/STATUS.md`](docs/STATUS.md).

## Ramas

- `main`: baseline estable X11 (1.1.0).
- `dev`: desarrollo de 2.0 (runtime GNOME). Abre tus cambios contra `dev`.

## Entorno

Usa Python 3.11 o posterior. Crea un entorno virtual e instala el proyecto con
las herramientas de desarrollo:

```bash
python -m pip install -e '.[dev]'
```

Paquetes del sistema útiles:

| Para | Paquetes (Ubuntu/Zorin) |
|---|---|
| Runtime y pruebas X11 | `python3-tk`, `libnotify-bin` |
| Runtime GNOME (Python del sistema) | `python3-dbus`, `python3-gi` |
| Pruebas de la extensión | `gjs`, `libglib2.0-bin` (`glib-compile-schemas`), `gnome-shell` (solo para el smoke anidado) |

## Comprobaciones

```bash
python -m compileall -q snapassist tests scripts
ruff check snapassist tests
pytest
```

- Sin `python3-tk`, `pytest` no puede recolectar `test_phase4/5/7/9` ni
  `test_qa_regressions`, y fallan las pruebas del instalador en runtime X11.
  Eso es del entorno; no ignores los fallos sin comprobarlo.
- `python tests/run_all.py` ejecuta la misma suite sin `pytest`, módulo a
  módulo. Si añades un archivo de pruebas, agrégalo a la lista `TESTS`.
- Pruebas de la extensión (módulos puros), desde la raíz:

  ```bash
  gjs -m gnome-extension/tests/protocol.test.js
  gjs -m gnome-extension/tests/operation-store.test.js
  gjs -m gnome-extension/tests/move-resize-confirmation.test.js
  gjs -m gnome-extension/tests/settings-document.test.js
  ```

  `introspection.test.js` necesita `SNAPASSIST_DBUS_XML=protocol/org.snapassist.Shell1.xml`;
  `tests/test_gnome_extension.py` ya lo invoca correctamente.
- `bash scripts/run-gnome-nested-smoke.sh` levanta GNOME Shell 46 headless y
  termina con código 77 (omitido) si faltan herramientas.
- `python scripts/validate-roadmap.py --skip-manual` ejecuta la suite, la
  compilación y el build del bundle.

Para probar la instalación sin tocar tu `$HOME`, define `SNAPASSIST_DATA_HOME`,
`SNAPASSIST_CONFIG_HOME`, `SNAPASSIST_BIN_HOME` y `SNAPASSIST_SKIP_SYSTEMD=1`
(es lo que hacen las pruebas de `test_phase10`).

## Reglas de diseño

- El estado (`State`, `NativeState`) pertenece a un único hilo. En el runtime
  X11, Tkinter se comunica con el daemon solo mediante colas y cada respuesta
  de la UI conserva su `flow_id`.
- El paquete `snapassist/runtime/` no importa `Xlib`, `pynput`, `tkinter` ni
  `gi`. El core 2.x (`native_*`) trabaja con handles opacos y `LogicalRect`.
- Cualquier cambio del protocolo D-Bus se hace en
  `protocol/org.snapassist.Shell1.xml` **y** en su copia
  `gnome-extension/protocol/org.snapassist.Shell1.xml`, y se refleja en
  `docs/protocol.md`.
- Los cambios en las reglas de configuración se aplican en
  `snapassist/settings.py` y en `gnome-extension/lib/settings-document.js`, y
  se documentan en `docs/configuration.md`.
- Una operación que mueve ventanas debe tener `operationId` único, ser
  idempotente y dejar el escritorio sin residuos si falla.
- Las pruebas que requieren un servidor X real o un compositor deben
  separarse de las unitarias e incluir pasos manuales reproducibles.

## Documentación y versiones

- Cada cambio visible para el usuario entra en `CHANGELOG.md`.
- Mantén `docs/STATUS.md` al día cuando cambie lo que está verificado.
- La versión vive en `snapassist/__init__.py` y `pyproject.toml`; una prueba
  exige que coincidan.
- Los archivos `*.md` están ignorados por `.gitignore` salvo los listados
  explícitamente y `docs/`. Si añades un documento fuera de `docs/`, agrega su
  excepción.
- Los diagnósticos de `scratch/` son herramientas de mantenedor.
