# Changelog

Todos los cambios relevantes de SnapAssist se documentan aquí. El proyecto
sigue [Versionado Semántico](https://semver.org/lang/es/).

## [2.0.0] - Sin publicar

> La release v2.0.0 (zip de la extensión y `snapassist-cli.tar.gz`) aún no está
> publicada ni etiquetada; ver [`docs/STATUS.md`](docs/STATUS.md).

SnapAssist pasa a ser **solo una extensión de GNOME Shell 46 en GJS**, basada en
el proyecto window-snapping de Jire (GPL-2.0-or-later; el conjunto se
distribuye bajo GPL-3.0-only). Decisión en
[`docs/adr/0002-solo-extension.md`](docs/adr/0002-solo-extension.md).

### Added

- Extensión de GNOME Shell 46 (`snapassist@oscaragredav`) con arrastre a
  bordes y esquinas con vista previa, barra de plantillas al arrastrar arriba
  (**sin espera** por defecto; `snap-bar-delay-ms` configurable), Snap Assist
  con miniaturas en vivo, `Super`+flechas estilo Windows 11, `Super+Z`,
  redimensión conjunta y maximización vertical.
- Plantillas: 11 integradas (`builtin:<id>`), personalizadas (`custom:<slug>`),
  orden y ocultación; editor visual en las preferencias.
- `Super+Alt+Tab` (`focus-group`): trae al frente el grupo de ventanas
  colocadas juntas; API de grupos en `Snapper`.
- Colocación fiable en terminales: confirmación por muestreo de la geometría
  real con aceptación de retícula (incrementos de tamaño) y tamaño mínimo
  (`confirm.js`).
- Multi-monitor: bordes compartidos entre monitores, escala por monitor,
  plantillas según el área útil de cada pantalla.
- Preferencias GTK4/libadwaita con páginas General, Plantillas y Atajos, y aviso
  de extensiones de tiling en conflicto.
- Esquema GSettings `org.gnome.shell.extensions.snapassist`.
- Migración única de `~/.config/snapassist[-test]/settings.json` a GSettings.
- CLI `snapassist` (`status`, `doctor`, `enable`, `disable`, `prefs`, `layouts`,
  `shortcuts`, `reload`, `version`, `uninstall`, `help`).
- Instalador de un comando `install.sh` (`--zip`, `--uninstall`, `--version`,
  `--keep-conflicts`, `--remove-legacy`) y `scripts/build.sh` reproducible que
  genera el zip de la extensión y `snapassist-cli.tar.gz`.
- `scripts/headless-shell.sh` (Shell GNOME headless aislado) y
  `scripts/hot-load.js` (recarga en caliente).
- Pruebas `gjs`: geometry, layouts, confirm, migrate y dragsnap.
- `NOTICE.md` con la atribución a Jire; documentación nueva en `docs/`
  (`TESTING.md`, `FUTURE.md`, ADR 0002).

### Changed
- Preferencias rediseñadas: la página *General* pasa a *Ajustes*, agrupada por tema
  y sin la ilustración ni los enlaces de «informar de un problema» y «código
  fuente». No cambia ningún ajuste.
- `Super+Alt+↑` / `Super+Alt+↓` maximizan y minimizan la ventana activa (antes la
  encajaban en la mitad superior/inferior). Las acciones se llaman ahora
  `maximize-window` y `minimize-window`.
- Los seis layouts integrados de cada orientación se ofrecen en cualquier tamaño
  de pantalla (antes, por debajo de 1850 px solo cuatro).
- *Preferencias → Plantillas* lista solo los layouts que aplican: los apilados
  (`rows-*`) solo aparecen si hay un monitor vertical conectado.
- Snap Assist y el encaje aceptan diálogos modales sin ventana padre (p. ej. la
  ventana de preferencias de una extensión) como candidatas.

- La arquitectura pasa de daemon Python + extensión por D-Bus a una única
  extensión; la configuración pasa de `settings.json` a GSettings.
- Licencia del conjunto: GPL-3.0-only (archivos derivados de upstream con
  cabecera GPL-2.0-or-later).
- Los ids de plantillas integradas pasan a `builtin:<id de geometry>`; los del
  editor antiguo se traducen con `LEGACY_IDS`.
- Una sola rama estable (`main`); el desarrollo se hace en ramas `feat/`,
  `fix/`, `docs/`, `chore/`.
- Toda la documentación se reescribe en español para reflejar 2.0.
- `docs/adr/0001` queda como histórico; `PLAN_EVOLUCION_1.1_A_2.0.md` se mueve a
  `docs/history/` marcado como obsoleto.

### Removed

- Daemon Python (`snapassist/`), selector Tkinter para X11, protocolo D-Bus
  `org.snapassist.Shell1`, canales stable/test, servicio systemd y
  `snapassist-channel`/`-status`/`-doctor`. Su código se conserva en el tag git
  `legacy/python-daemon`.
- Soporte de X11 sin GNOME.

### Known issues

- Sin release publicada ni tag `v2.0.0`.
- Lista de lo no probado: [`docs/STATUS.md`](docs/STATUS.md#no-verificado).

## [2.0.0-dev] - Desarrollo previo con daemon Python (nunca publicado)

> Historial del intento anterior de 2.0 (daemon Python + extensión por D-Bus,
> canales stable/test). **Abandonado**: reemplazado por la reescritura
> 2.0.0 de arriba. Se conserva sin cambios; el código está en el tag
> `legacy/python-daemon`. Texto original en inglés.

### Added

- Dynamic Snap Group seam resizing: resizing a member window automatically
  readjusts adjacent and remaining group windows to adapt to the new partition.
- Minimum size tolerance in groups: windows that cannot shrink below their
  minimum size stay in the group and occupy their required space when brought
  to the foreground.
- Isolated stable/test channels with transactional switching and manifests.
- GNOME Shell 46 integration for X11, Wayland and XWayland through a versioned
  D-Bus protocol.
- Native layout and suggestion presentation, semantic platform contracts and
  a graphical editor for custom layouts and shortcuts.
- `snapassist-status` (read-only, optional `--json`) and `snapassist-doctor`
  (read-only diagnostics of payload, service, extension and GNOME protocol).
- `snapassist-channel` interactive menu, `status` and
  `download-release stable|test` subcommands.
- GNOME: after a native Mutter side snap (`Super+Left`/`Super+Right`) the
  extension reports `window-snapped` and the coordinator offers suggestions for
  the remaining half.
- GNOME: suggestions are ordered by most recently used window.
- X11 layout selector accepts keypad digits and `KP_Enter`, with or without
  NumLock.
- Project documentation: `docs/STATUS.md`, `docs/ARCHITECTURE.md` and
  `docs/CODE_MAP.md`.

### Changed

- The development tree identifies itself as `2.0.0.dev0`; installing it over
  the stable channel requires an explicit, gated promotion.
- Completed groups are raised immediately; dragging a grouped window now
  detaches it at the user's drop position, and suggestions only show fitting
  windows from the active workspace.
- GNOME preferences use symbolic layout names, automatic IDs and visual
  percentage controls; duplicated layouts start from the selected geometry.
- Replaced the geometry editor with selectable visual forms, click-to-select
  zones, proportional splits and undo; creation no longer exposes internal
  IDs, JSON or coordinates.
- Layout and shortcut changes reload automatically, and preferences are
  accessible directly from the native layout selector.
- Side-snap detection in the GNOME extension now debounces geometry signals,
  ignores moves requested by SnapAssist itself, requires the window to hold
  focus and reads the work area from `Main.layoutManager`.
- Removed the GitHub Actions workflow, `scripts/manual-gate.py`,
  `docs/validation/` and `artifacts/manual-validation/`.
  `scripts/validate-roadmap.py` is now a simplified validator (test suite,
  `compileall`, `git diff --check`, release build and an optional manual
  confirmation) with a single `--skip-manual` option.
- Refreshed README, ROADMAP, CONTRIBUTING, configuration, protocol, release and
  ADR documents to match the current tree.

### Fixed

- Prevented minimum-size handling from expanding terminal windows over
  adjacent zones.
- Made long layout lists scrollable and fixed the graphical create, duplicate
  and shortcut-save actions.
- Added outside-click cancellation, reliable terminal unminimize/move/focus,
  and GNOME accelerator support for function and navigation keys.
- Kept keyboard selection visible by scrolling the native layout list.
- Removed the ambiguous proportion slider; visual forms and zone splits now
  use predictable equal divisions.
- Detect outside clicks from the GNOME stage using the selector's transformed
  coordinates, independent of modal event targeting.
- Standardized built-in labels as fractions and added a second focus request
  from the coordinator after every successful snap operation.
- Rendered `EnvironmentFile` without incompatible quotes in user services.
- Fixed new-layout creation incorrectly treating a null source as an existing
  custom layout.
- Rendered `WorkingDirectory` without incompatible quotes in user services.

- `scripts/build-release.sh` no longer copies the removed `.github` directory
  and now bundles `snapassist-status` and `snapassist-doctor`.

### Known issues

- No Git tags exist for `v1.1.0` or any 2.0 prerelease.

## [1.1.0] - 2026-08-12

### Added

- Reproducible Python packaging and the `snapassist` command.
- XDG desktop-entry application-name resolution.
- Single-thread ownership checks for mutable runtime state.
- CI coverage for Python 3.11 through 3.13.

### Changed

- The installer renders the user unit with the actual XDG installation paths.
- Every callback crossing from Tkinter into the coordinator requires a flow ID.
- Diagnostic scripts are kept as documented development tools, outside the package.

### Removed

- Historical direct-snap callback and obsolete phase references in production code.
