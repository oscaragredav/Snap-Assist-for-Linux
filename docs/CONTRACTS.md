# Contratos entre módulos (SnapAssist 2.0)

Fijados en la base (`feat/extension-core`). Cada rama de funcionalidad edita
solo sus archivos y respeta estos contratos; si necesita un cambio, lo anota en
su informe en vez de editar archivos ajenos.

## Propiedad de archivos

| Área | Archivos |
|---|---|
| A · Arrastre y snap bar | `extension/dragSnap.js`, `snapBar.js`, `preview.js` |
| B · Sugerencias y layouts | `snapAssist.js`, `layoutPicker.js`, `flyout.js`, `geometry.js`, `layouts.js`, `tests/geometry.test.js`, `tests/layouts.test.js` |
| C · Colocación y teclado | `snapper.js`, `confirm.js`, `keyboard.js`, `animation.js`, `resize.js`, `tests/confirm.test.js` |
| D · Preferencias | `prefs.js`, `schemas/*.gschema.xml`, bloque de migración en `extension.js` |
| E · CLI e instalación | `bin/snapassist`, `install.sh`, `scripts/build.sh`, `scripts/hot-load.js` |

`extension.js`, `compat.js`, `gtype.js`, `acrylic.js` y `stylesheet.css` los
edita solo el integrador; los agentes proponen cambios en su informe.

## GSettings (`org.gnome.shell.extensions.snapassist`)

Claves de upstream: `snap-on-drag`, `snap-before-edge`, `snap-layouts-on-drag`,
`snap-assist`, `snap-fill`, `joint-resize`, `keyboard-snapping`,
`show-snap-layouts`, `snap-top-half`, `snap-bottom-half`, `window-gap`,
`animations`, `saved-edge-tiling`, `saved-shell-keybindings`, `debug`.

Claves nuevas: `snap-bar-delay-ms` (i, 0–2000, def. 0), `custom-layouts` (s, JSON),
`layout-order` (as), `disabled-layouts` (as), `focus-group` (as, def.
`<Super><Alt>Tab`), `migrated-from-legacy` (b).

## Layouts

Un layout es `{id, zones: [{x, y, w, h}]}` en fracciones del work area.
`geometry.layoutsFor(workArea)` devuelve los integrados por tamaño/orientación;
`layouts.js` valida y normaliza las plantillas personalizadas (`custom:<id>`) y
expone `effectiveLayouts(workArea, settings)` (integrados + personalizados,
respetando `layout-order` y `disabled-layouts`). SnapBar, flyout y Snap Assist
llaman siempre a esa función, nunca a `layoutsFor` directamente.

## API de `Snapper` (la implementa C; A, B y keyboard solo la usan)

- `snap(win, zone, monitor, opts)` → `SnapRecord | null` (opts: `layoutId`,
  `restore`, `animate`, `fill`).
- `maximize(win, monitor, opts)`, `unsnap(win, opts)`, `recordFor(win)`,
  `snappedOn(monitor, workspace, {exclude})`, `workArea(monitor, win)`.
- `joinGroup(records)` crea/une un grupo; `groupFor(win)` → `{id, records}` o
  `null`; `focusGroup(win)` trae el grupo al frente (usado por `focus-group`).
- `confirmPlacement(win, rect)` → `Promise<{status, observed}>`; usa `confirm.js`
  y acepta un tamaño dentro de la retícula de la aplicación (terminales).

## Pruebas

`gjs -m tests/<nombre>.test.js` para módulos puros; escenarios con Shell real en
`scripts/headless-shell.sh` (`start`, `eval`, `run`, `log`, `stop`).
