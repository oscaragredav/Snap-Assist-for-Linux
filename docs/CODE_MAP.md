# Mapa del código

Índice de cada archivo versionado, con su rol y el runtime al que pertenece.
Para el diseño véase [`ARCHITECTURE.md`](ARCHITECTURE.md). Tamaños aproximados
al commit `bd6ec79` (≈ 8 400 líneas de Python en el paquete, ≈ 6 100 de
pruebas, ≈ 2 400 de JavaScript).

Leyenda de runtime: **X11** = daemon X11 heredado (Tkinter) · **GNOME** =
runtime 2.x · **Común** = lo usan ambos.

## Raíz

| Archivo | Rol |
|---|---|
| `README.md` | Guía de usuario: instalación, uso, canales, solución de problemas |
| `CHANGELOG.md` | Historial de cambios (Keep-a-Changelog, SemVer) |
| `CONTRIBUTING.md` | Preparación del entorno, pruebas y reglas de contribución |
| `ROADMAP.md` | Puertas de trabajo y validación 1.1.0 → 2.0.0 y su estado |
| `PLAN_EVOLUCION_1.1_A_2.0.md` | Decisiones de arquitectura y plan de versiones |
| `LICENSE` | GPL-3.0-only |
| `pyproject.toml` | Paquete `snapassist` `2.0.0.dev0`, Python ≥ 3.11, dependencias, `ruff` y `pytest` |
| `requirements.txt` | Dependencias del runtime X11 (`python-xlib`, `pynput`, `ewmh`) |
| `snapassist.service` | Plantilla de la unidad `systemd --user` (se renderiza en la instalación) |
| `install.sh` | Instalador idempotente por canal (`--channel stable\|test`, `--promote`) |
| `snapassist-channel` | Selector de canal (menú, `stable`, `test`, `status`, `download-release`) |
| `snapassist-status` | Estado de solo lectura de ambos canales (`--json`) |
| `snapassist-doctor` | Diagnóstico de solo lectura (payload, servicio, extensión, protocolo) |
| `snapassist-manage` | `rollback`, `migrate` y `uninstall` de un canal |
| `.gitignore` | Ignora todo `*.md` salvo los documentos listados explícitamente y `docs/**` |

## Paquete `snapassist/`

### Entrypoints y utilidades

| Archivo | Runtime | Rol |
|---|---|---|
| `__init__.py` | Común | `__version__ = "2.0.0.dev0"` (lo leen `install.sh` y los scripts de release) |
| `main.py` | X11 | Daemon X11: logging rotativo, backend por `XDG_SESSION_TYPE`, wiring de `State`/`Daemon`/`SnapFlow`/`UIManager`, atajos, ayuda |
| `gnome_main.py` | GNOME | Daemon GNOME: handshake, atajos, `NativeSnapCoordinator`, heartbeat, recarga de configuración |
| `health.py` | GNOME | `python -m snapassist.health`: handshake + snapshot con reintentos (lo usan `snapassist-channel` y `snapassist-doctor`) |
| `wait_for_x11.py` | X11 | `ExecStartPre`: espera a que el servidor X11 acepte conexiones |
| `config.py` | Común | Tipos base (`Rect`, `LayoutTemplate`, `ZoneTemplate`, `SnapGroup`, `WindowInfo`…), atajos por defecto, logging y los seis layouts integrados |
| `settings.py` | Común | `RuntimeSettings`, `SettingsEditor`, validación de `settings.json` versionado |

### `layout/`

| Archivo | Rol |
|---|---|
| `engine.py` | `LayoutEngine`: zonas relativas → rectángulos absolutos, `adjust_layout_for_zone_resize` (propagación de costuras), restricciones de tamaño mínimo y centrado |

### `runtime/` (contratos neutrales)

| Archivo | Rol |
|---|---|
| `contracts.py` | `LogicalRect`, snapshots inmutables, `Capability`, `EventKind`, `PlatformEvent`, `OperationResult` y los puertos `WindowController`, `PresentationPort`, `ShortcutProvider`, `EventSource`, `PlatformRuntime` |
| `gnome_client.py` | `GnomeProtocolClient`: handshake, validación de versión/sesión/secuencia, reconexión idempotente, parseo de JSON, `UiAction` |
| `__init__.py` | Reexporta contratos y cliente |

### `adapters/`

| Archivo | Rol |
|---|---|
| `gnome_dbus.py` | `GnomeDbusTransport` sobre `dbus-python`; `DbusUnavailable`; endpoints `test` y `stable` |
| `gnome_runtime.py` | `GnomeWindowController`, `GnomePresentationPort`, `GnomeShortcutProvider`, `GnomeEventSource` |
| `x11_runtime.py` | Adaptador del backend X11 a los contratos neutrales (`X11WindowController`, `X11EventSource`, `X11ShortcutProvider`, `X11PresentationPort`) para paridad |

### `core/`

| Archivo | Runtime | Rol |
|---|---|---|
| `native_coordinator.py` | GNOME | `NativeSnapCoordinator`: flujo layout → zona → sugerencias, MRU, snap lateral, reajuste de grupos, rollback |
| `native_state.py` | GNOME | `NativeState`: geometrías previas, zonas, grupos, snapshot/restore |
| `daemon.py` | X11 | `Daemon` (event loop `select`) y `WakeableQueue`; despacha eventos X11, puntero y UI |
| `hotkeys.py` | X11 | `HotkeyManager` con `pynput` y `parse_hotkey` |
| `state.py` | X11 | `State`: MRU, geometrías, ventanas acopladas, grupos, afinidad de hilo |

### `snap/` (X11)

| Archivo | Rol |
|---|---|
| `snap_flow.py` | `SnapFlow`: máquina de estados del flujo `Super+Z`, validación de `flow_id`, transacciones |
| `snapper.py` | `SnapEngine`: ancla una ventana a una zona y registra su estado |
| `group_manager.py` | `GroupManager`: ciclo de vida de grupos, reajuste en resize, monitores |
| `animation.py` | `AnimationEngine`: interpolación de geometría (60 fps / 200 ms) |

### `ui/` (X11, Tkinter)

| Archivo | Rol |
|---|---|
| `ui_manager.py` | Hilo de Tkinter y cola de comandos |
| `layout_menu.py` | Selector de layouts y zonas (incluye keypad) |
| `snap_assist_menu.py` | Lista de sugerencias con atajos por letra |
| `overlay.py` | Overlay translúcido de la zona |
| `notifier.py` | Notificaciones vía `notify-send` |

### `wm/`

| Archivo | Runtime | Rol |
|---|---|---|
| `backend.py` | X11 | Interfaz abstracta `WindowManager` |
| `x11_backend.py` | X11 | `X11Backend` (python-xlib + EWMH), el módulo más grande (~1 200 líneas) |
| `desktop_entries.py` | X11 | `DesktopEntryResolver`: nombres de aplicación desde `.desktop` |
| `wayland_backend.py` | — | Stub que lanza `NotImplementedError` (Wayland se cubre con la extensión GNOME) |

## Extensión `gnome-extension/`

| Archivo | Rol |
|---|---|
| `metadata.json` | UUID `snapassist-test@oscaragredav`, `shell-version: ["46"]`, canal `test` |
| `extension.js` | Servicio D-Bus, atajos, señales de Mutter, confirmación de `MoveResize`, snap lateral |
| `prefs.js` | Editor gráfico de layouts y atajos |
| `stylesheet.css` | Estilos de la UI nativa |
| `lib/protocol.js` | Versión de protocolo, endpoints, capacidades, aceleradores |
| `lib/snapshot.js` | Captura de ventanas, monitores y work areas |
| `lib/operation-store.js` | Idempotencia y conflictos de `operationId` (caché de 256) |
| `lib/move-resize-confirmation.js` | Lógica pura de confirmación geométrica |
| `lib/native-presentation.js` | UI nativa (St/Clutter) |
| `lib/settings-document.js` | Modelo y validación del documento de configuración |
| `protocol/org.snapassist.Shell1.xml` | Copia compacta del XML D-Bus que carga la extensión |
| `schemas/org.snapassist.shell.test.gschema.xml` | Atajos por defecto (GSettings); el instalador lo deriva al esquema `stable` |
| `tests/*.test.js` | Pruebas GJS de protocolo, operation-store, confirmación, settings-document e introspección |

## Protocolo

| Archivo | Rol |
|---|---|
| `protocol/org.snapassist.Shell1.xml` | Definición **canónica** de `org.snapassist.Shell1` (métodos y señales) |

## `scripts/`

| Archivo | Rol |
|---|---|
| `build-release.sh` | Bundle reproducible (wheel, fuente, extensiones, manifest, checksums) |
| `build-gnome-extension.sh` | Empaqueta la extensión (`.shell-extension.zip`) por canal |
| `validate-roadmap.py` | Validador simplificado: `tests/run_all.py`, `compileall`, `git diff --check`, build y confirmación manual (`--skip-manual`) |
| `check-gnome-protocol.py` | Smoke de solo lectura del protocolo (`--json`) |
| `diagnose-gnome-terminal.py` | Diagnóstico real de geometría con GNOME Terminal |
| `gnome-nested-session.sh`, `run-gnome-nested-smoke.sh` | GNOME Shell 46 headless anidado para el smoke |
| `run-gnome-test.sh` | Lanza `snapassist.gnome_main` desde el árbol con el entorno del canal `test` |
| `run-soak.py` | Estrés reproducible del cliente IPC |

## `tests/`

| Archivo | Cubre |
|---|---|
| `run_all.py` | Ejecuta en orden todos los módulos como scripts, sin `pytest` |
| `test_phase1` … `test_phase10` | Suite heredada por fases: backend, hotkeys, layouts, selector, desacople, Snap Assist, grupos, tolerancia a fallos, empaquetado e instalación |
| `test_qa_regressions`, `test_geometry_reconciliation` | Regresiones de QA y reconciliación de geometría |
| `test_release_contract`, `test_release_artifacts`, `test_roadmap_validator` | Versionado, bundle reproducible, validador |
| `test_runtime_contracts`, `test_native_state`, `test_native_coordinator` | Contratos y core 2.x |
| `test_gnome_protocol_client`, `test_gnome_dbus_adapter`, `test_gnome_runtime_adapters`, `test_gnome_heartbeat`, `test_gnome_main`, `test_health`, `test_wayland_geometry_contract` | Cliente, transporte, adaptadores, recuperación y geometría en GNOME |
| `test_gnome_extension`, `test_gnome_nested_smoke` | Extensión y smoke anidado |
| `test_settings` | Configuración versionada |
| `test_x11_runtime_adapter` | Adaptador X11 a contratos |
| `test_soak`, `measure_idle.py` | Estrés corto y medición de CPU/RSS |

Nota: el docstring de `test_qa_regressions.py` cita `QA_REPORT.md`, eliminado
del repositorio en `9e941cf`.

## `scratch/`

Diagnósticos X11 de mantenedor (`check_monitors.py`, `diagnose_all_issues.py`,
`inspect_extents.py`, `test_focus.py`, `test_grab.py`, `test_pynput.py`). No se
instalan ni forman parte del paquete.

## `docs/`

| Archivo | Contenido |
|---|---|
| `STATUS.md` | Estado actual verificado, problemas conocidos |
| `ARCHITECTURE.md` | Arquitectura, hilos, flujos, canales |
| `CODE_MAP.md` | Este mapa |
| `configuration.md` | Formato y reglas de `settings.json` |
| `protocol.md` | Contrato D-Bus `org.snapassist.Shell1` |
| `SNAP_GROUPS.md` | Especificación de Snap Groups y reajuste de costuras |
| `release.md` | Construcción, actualización, rollback y desinstalación |
| `adr/0001-gnome-mutter-spike.md` | Decisión de integrar mediante extensión GNOME |

## Ubicaciones en tiempo de ejecución

| Qué | Ruta (`stable` / `test`) |
|---|---|
| Código instalado | `~/.local/share/snapassist` / `snapassist-test` |
| Manifest | `<código>/install-manifest` |
| Logs X11 | `<código>/logs/daemon.log`, `errors.log` (5 MB × 7) |
| Log GNOME | `<código>/logs/gnome-daemon.log` (5 MB × 7) |
| Configuración | `~/.config/snapassist[-test]/settings.json` y `environment` |
| Unidad | `~/.config/systemd/user/snapassist[-test].service` |
| Copias para rollback | `~/.local/share/snapassist-backups/<instancia>/<timestamp>/` |
| Extensión | `~/.local/share/gnome-shell/extensions/snapassist[-test]@oscaragredav` |
| Comandos | `~/.local/bin/snapassist-{channel,status,doctor,manage}` |
