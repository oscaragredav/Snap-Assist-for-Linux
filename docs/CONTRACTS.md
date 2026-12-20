# Contratos entre módulos (SnapAssist 2.0)

Reglas que los módulos de `extension/` se deben mutuamente. Revisado contra el
código de `main` (véase [`CODE_MAP.md`](CODE_MAP.md) para qué hace cada archivo).

## Propiedad de archivos (histórico del desarrollo)

Durante el desarrollo de 2.0 el trabajo se repartió por áreas, cada una en sus
archivos. Se conserva como guía de acoplamiento:

| Área | Archivos |
|---|---|
| A · Arrastre y barra | `dragSnap.js`, `dragMath.js`, `snapBar.js`, `preview.js` |
| B · Sugerencias y plantillas | `snapAssist.js`, `layoutPicker.js`, `flyout.js`, `geometry.js`, `layouts.js` |
| C · Colocación y teclado | `snapper.js`, `confirm.js`, `keyboard.js`, `animation.js`, `resize.js` |
| D · Preferencias y migración | `prefs.js`, `schemas/*.gschema.xml`, `migrate.js` |
| E · CLI e instalación | `bin/snapassist`, `install.sh`, `scripts/*` |
| Integración | `extension.js`, `compat.js`, `gtype.js`, `acrylic.js`, `stylesheet.css` |

## GSettings

Esquema `org.gnome.shell.extensions.snapassist`. Referencia completa de claves,
tipos y valores por defecto en [`configuration.md`](configuration.md). Los
valores por defecto de los atajos son: `show-snap-layouts` = `<Super>z`,
`snap-top-half` = `<Super><Alt>Up`, `snap-bottom-half` = `<Super><Alt>Down`,
`focus-group` = `<Super><Alt>Tab`.

## Ids de plantillas

| Tipo | Forma | Origen |
|---|---|---|
| Integrada | `builtin:<id de geometry.js>` | `geometry.ALL_LAYOUTS` → `layouts.BUILTIN_LAYOUTS` |
| Personalizada | `custom:<slug>` | clave `custom-layouts` (JSON) |

- Ids integrados vigentes: `halves`, `two-thirds-left`, `thirds`,
  `half-and-quarters`, `quarters`, `wide-center`, `rows-halves`,
  `rows-two-thirds-top`, `rows-thirds`, `rows-half-and-quarters`,
  `rows-wide-center` (todos con prefijo `builtin:`).
- `layouts.LEGACY_IDS` traduce los ids del editor antiguo
  (`builtin:half-half` → `builtin:halves`, `builtin:two-thirds-right` →
  `builtin:two-thirds-left`, `builtin:grid-2x2` → `builtin:quarters`,
  `builtin:main-left` → `builtin:half-and-quarters`, `builtin:three-columns` →
  `builtin:thirds`) al leer `layout-order` y `disabled-layouts`.
- Un id personalizado válido cumple `^custom:[a-z0-9][a-z0-9._-]{0,63}$`.
- La CLI y la extensión deben ver las mismas plantillas: la CLI lee los
  integrados del `layouts.js` instalado (con lista de respaldo en el propio
  script). **Discrepancia abierta**: la extensión exige que las zonas cubran el
  100 % del área y la CLI no (ver [`configuration.md`](configuration.md)).

## Plantillas efectivas

Una plantilla es `{id, name, zones: [{x, y, w, h}]}` en fracciones del área
útil. `geometry.layoutsFor(workArea)` devuelve las integradas que caben en esa
pantalla; **`layouts.effectiveLayouts(workArea, settings)`** añade las
personalizadas válidas, aplica `layout-order` y `disabled-layouts`, nunca lanza
y nunca devuelve una lista vacía. `flyout.js` y `snapBar.js` usan siempre
`effectiveLayouts` (`snapBar.js` conserva `G.layoutsFor` solo como respaldo
defensivo si la función no existiera). `settings` solo necesita `get_string` y
`get_strv`.

## API de `Snapper` (`snapper.js`)

Quien necesite mover o consultar ventanas colocadas lo hace **solo** a través de
`ext.snapper`; ningún otro módulo cambia la geometría para ajustar.

- `snap(win, zone, monitor, opts)` → `SnapRecord | null`. `opts`: `animate`,
  `fill` (por defecto, el ajuste `snap-fill`), `layoutId`, `restore`
  (rectángulo flotante a recordar). Devuelve `null` si la ventana no es
  ajustable o la zona es `maximize` (en ese caso delega en `maximize`).
- `maximize(win, monitor, {animate, restore})`, `unsnap(win, {rect, animate})`,
  `release(win)` (olvida el registro sin mover la ventana).
- Consultas: `recordFor(win)`, `isSnapped(win)`, `snappedOn(monitor, workspace,
  {exclude})` (excluye minimizadas), `workArea(monitor, win)`,
  `restoreRectFor(win)`.
- Redimensión: `resizeSnapped(record, rect)`, `adopt(record)`,
  `unlockForResize(win, vertical)`, `reapply(record, {animate})`.
- Grupos: `joinGroup(records)` → grupo (`Set` con `id`) o `null` si hay menos
  de dos; `groupFor(win)` → `{id, records}` o `null`; `focusGroup(win)` →
  `boolean`. Detalle en [`SNAP_GROUPS.md`](SNAP_GROUPS.md).
- `confirmPlacement(win, rect, {originalRect, monitor, expectedFlags})` →
  `Promise<{status, constraint, observed}>`. `status`: `confirmed`,
  `constraint-rejected`, `window-gone`, `cancelled`; `constraint`:
  `size-increments`, `minimum-size` o `null`. Acepta tamaños dentro de la
  retícula de la aplicación (terminales). `Snapper._place` la invoca por sí
  mismo; los demás módulos normalmente no la llaman.
- `isSnappable(win)` (exportada) decide qué ventanas se ajustan: tipo
  `NORMAL` o `DIALOG`, no *override-redirect*, no a pantalla completa, movible
  y redimensionable.

## API que `extension.js` ofrece a los controladores

`ext.settings`, `ext.motion`, `ext.morphs`, `ext.snapper`, `ext.assist`,
`ext.drag`, `ext.resize`, `ext.flyout`, `ext.keyboard`, `ext.log(msg)`,
`ext.isGrabbing(win)` y `ext.dismissUi()`.

## Reglas generales

- Los módulos **puros** (`geometry.js`, `layouts.js`, `dragMath.js`,
  `confirm.js`) no importan `gi://` ni `resource://`; así `prefs.js` y las
  pruebas los reutilizan. `migrate.js` mantiene puras sus conversiones, pero
  importa `Gio`/`GLib` para leer el archivo antiguo y escribir GSettings.
- Cada actor, señal y fuente (`GLib.timeout_add`) creados por un módulo
  **deben** limpiarse en su `destroy()`; `extension.disable()` deja el Shell como estaba.
- Los nombres de tipo GObject se generan con `gtype.typeName()`.
