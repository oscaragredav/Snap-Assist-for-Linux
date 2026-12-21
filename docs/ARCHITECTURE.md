# Arquitectura de SnapAssist 2.0

SnapAssist 2.0 es **una única extensión de GNOME Shell 46 escrita en GJS**
(módulos ES). Todo el código vive en `extension/` y se ejecuta dentro del
proceso de `gnome-shell`; no hay daemon, ni D-Bus propio, ni servicio systemd,
ni canales stable/test. La decisión está en
[`adr/0002-solo-extension.md`](adr/0002-solo-extension.md). El código es
una adaptación del proyecto *window-snapping* de Jire (ver
[`../NOTICE.md`](../NOTICE.md)).

Para el mapa archivo por archivo, véase [`CODE_MAP.md`](CODE_MAP.md); para los
contratos entre módulos, [`CONTRACTS.md`](CONTRACTS.md).

## Vista general

```
                     extension.js  (SnapAssistExtension)
        enable(): GSettings → migrar → edge-tiling off → crear controladores
 ┌────────────┬──────────────┬─────────────┬─────────────┬───────────────┐
 │ DragController│ SnapAssist │ KeyboardCtrl │ ResizeCtrl │ LayoutFlyout  │
 │ dragSnap.js   │ snapAssist │ keyboard.js  │ resize.js  │ flyout.js     │
 │  ├ SnapPreview│ .js        │              │            │               │
 │  └ SnapBar    │            │              │            │               │
 └──────┬────────┴─────┬──────┴──────┬───────┴──────┬─────┴───────┬───────┘
        └──────────────┴─────► Snapper (snapper.js) ◄─────────────┘
                              registros, grupos, reflow
                                   │          │
                      confirm.js ◄─┘          └─► animation.js (MorphManager)
  Módulos puros (sin gi://): geometry.js · layouts.js · dragMath.js · confirm.js · migrate.js*
  Compartidos: compat.js · gtype.js · acrylic.js · layoutPicker.js · preview.js
  Preferencias (proceso aparte, GTK4/libadwaita): prefs.js (usa layouts.js)
  * migrate.js importa gi:// solo para la parte de E/S; sus conversiones son puras.
```

`extension.js` crea, en este orden, `Motion`, `MorphManager`, `Snapper`,
`SnapAssist`, `DragController`, `ResizeController`, `LayoutFlyout` y
`KeyboardController`, y los destruye en orden inverso en `disable()`. También:

- desactiva el *edge tiling* nativo de Mutter y guarda el valor original en
  `saved-edge-tiling`; lo restaura al desactivarse (y lo vuelve a apagar si
  alguien lo enciende mientras la extensión corre);
- cierra la UI transitoria (`dismissUi()`) al abrir la vista de actividades o
  al bloquear la sesión;
- reacciona a cambios de color de acento y esquema claro/oscuro
  (`updateColors()` en los controladores);
- expone `isGrabbing(win)` para que el `Snapper` ignore los cambios de
  geometría mientras el usuario mueve o redimensiona.

## Modelo de datos

- **Zona**: `{x, y, w, h}` en fracciones (0–1) del área útil de un monitor.
  `geometry.ZONES` define `left`, `right`, `top`, `bottom`, las cuatro
  esquinas y `maximize`.
- **Plantilla (layout)**: `{id, name, zones[]}`. Los ids son `builtin:<id de
  geometry>` o `custom:<slug>` (ver [`CONTRACTS.md`](CONTRACTS.md)).
- **SnapRecord** (`snapper.js`): `{win, zone, monitor, rect, restore, group,
  layoutId, pendingUntil}` por cada ventana colocada. `restore` es el
  rectángulo flotante al que vuelve al soltarse la zona.
- **Grupo**: conjunto de `SnapRecord` colocados juntos con Snap Assist
  (ver [`SNAP_GROUPS.md`](SNAP_GROUPS.md)).

## Flujos

### 1. Arrastre a bordes y esquinas (`dragSnap.js`, `dragMath.js`, `preview.js`)

1. `grab-op-begin` con una operación de **mover con ratón** sobre una ventana
   ajustable (`isSnappable`) abre una `DragSession`.
2. Si la ventana estaba colocada o maximizada, se **restaura al instante** a su
   tamaño flotante manteniendo el puntero en la misma fracción de la barra de
   título (`_restoreForDrag`); se guarda lo necesario para volver atrás si se
   cancela.
3. `Compat.watchPointer` y la señal `position-changed` llaman a `_update()`. El
   arrastre solo se "arma" tras superar `St.Settings.drag_threshold` (escalado
   por monitor).
4. `dragMath.edgeName()` (pura) decide la zona bajo el puntero: mitad
   izquierda/derecha, cuatro esquinas o `maximize` (borde superior). Con
   `snap-before-edge` basta con acercarse (`EDGE_NEAR`, 32 px lógicos × escala);
   sin él hay que tocar el borde, salvo en bordes **compartidos con otro
   monitor** (`EDGE_SHARED`, 8 px) donde el puntero no puede detenerse. Las
   esquinas se extienden `CORNER_FRACTION` del lado corto del monitor, entre
   `CORNER_MIN` y `CORNER_MAX`.
5. `SnapPreview` (un `Acrylic`) dibuja la vista previa bajo la ventana
   arrastrada, creciendo desde el puntero y deslizándose entre zonas.
6. `grab-op-end`: si el botón 1 sigue pulsado el arrastre se **canceló con Esc**
   y se restaura el estado previo (`_restoreAfterCancel`); si no, se llama a
   `Snapper.snap()` o `Snapper.maximize()` y luego a Snap Assist.

### 2. Barra de plantillas al arrastrar (`snapBar.js`, `layoutPicker.js`)

`DragController._update()` consulta primero a `SnapBar.update()`. La barra tiene
tres estados: `hidden`, `hint` (asoma una tira) y `open` (plantillas
visibles).

- Con `snap-bar-delay-ms = 0` (por defecto) la barra aparece **sin espera** al
  entrar el puntero en la franja superior central; el resto del borde superior
  sigue siendo "maximizar". Con un retardo > 0 la barra espera a que el puntero
  *repose* cerca de arriba (`REST_SLOP`).
- Tocar el borde superior dentro del ancho de la barra la abre; mientras está
  abierta, `blocksTop` evita que el borde superior maximice.
- Durante un arrastre Mutter posee el puntero, así que la barra **hace
  hit-test ella misma** (`LayoutPicker.zoneAt`), reconstruyéndose si cambia el
  monitor, su geometría, su escala o las plantillas efectivas.
- Al soltar sobre una zona: `Snapper.snap(..., {layoutId})` y
  `SnapAssist.afterLayoutSnap()`.

Las plantillas salen de `layouts.effectiveLayouts(workArea, settings)`.

### 3. Snap Assist (`snapAssist.js`)

Tras colocar una ventana (arrastre, plantilla o teclado) se llama a
`afterSnap(record)` o `afterLayoutSnap(record, layout, zoneIndex)` si
`snap-assist` está activo.

1. Se calcula una **cola de zonas libres**: para bordes/esquinas,
   `geometry.freeZonesAfter()`; para plantillas, las zonas restantes de la
   plantilla en orden.
2. `_showNext()` descarta zonas ya ocupadas (`G.coverage ≥ TAKEN = 0.6`) o
   menores que 220×150 px y busca candidatos: ventanas `NORMAL`, ajustables, de
   el mismo espacio de trabajo, no colocadas ya en ese monitor y no omitidas de la
   barra de tareas.
3. `AssistPanel` pinta sobre la zona libre un acrílico con tarjetas
   (`WindowCard`) con **miniaturas en vivo** (clones del actor de la ventana) y
   título. Ratón, flechas/Tab + Enter eligen; Esc o clic fuera cierran.
4. `choose()` coloca la ventana elegida (`Snapper.snap`, sin *fill*), la activa,
   la añade a los `records` de la sesión y llama a `Snapper.joinGroup(records)`.
   Luego pasa a la siguiente zona.

### 4. Teclado (`keyboard.js`, `flyout.js`)

- **`Super`+flechas**: no registra combinaciones nuevas; sustituye los
  manejadores de las acciones de GNOME `toggle-tiled-left/right`, `maximize` y
  `unmaximize` (`Meta.keybindings_set_custom_handler`). Cada ventana está en un
  estado (`floating`, `maximized`, `zone` o el nombre de una zona) y `_step()`
  elige la acción con las tablas `SIDEWAYS` y `VERTICAL`. Alt+F5 y similares
  sin Super conservan el comportamiento de GNOME. El paso lateral desde una
  mitad pasa al **monitor vecino** (`_neighbourMonitor`).
- **Snap Assist tras teclado**: se abre cuando se suelta `Super`
  (`_assistWhenSuperReleased` sondea el modificador cada 40 ms), de modo que se
  pueden encadenar varias flechas.
- **`maximize-window` / `minimize-window`**: atajos propios (`Main.wm.addKeybinding`).
  Mientras corre la extensión toma a GNOME `shift-overview-up/down`
  (`org.gnome.shell.keybindings`) y los restaura al salir; los valores
  originales se guardan en `saved-shell-keybindings`.
- **`show-snap-layouts` (Super+Z)**: `LayoutFlyout.toggle()` abre un panel
  modal bajo la esquina superior derecha de la ventana activa. Se elige
  plantilla y zona con números, flechas + Enter o ratón.
- **`focus-group` (Super+Alt+Tab)**: `Snapper.focusGroup()` (flujo 5).
- `KeyboardController.forward(event)` reenvía `Super`+flecha pulsado mientras
  Snap Assist o el flyout tienen el teclado.

### 5. Grupos (`snapper.js`)

Ver [`SNAP_GROUPS.md`](SNAP_GROUPS.md). Resumen: un grupo existe cuando Snap
Assist coloca al menos dos ventanas seguidas; se disuelve si le queda un
miembro; `focusGroup(win)` sube al frente a los demás miembros (en orden de
zona) y deja a `win` activa y la última.

### 6. Confirmación de colocación con retícula (`snapper.js`, `confirm.js`)

Colocar una ventana no es instantáneo ni exacto: las aplicaciones aplican la
geometría más tarde y pueden rechazarla en parte (terminales con incrementos
de tamaño, ventanas con tamaño mínimo).

1. `Snapper._place()` fija los flags de maximización que dan aspecto
   "tileado" (esquinas cuadradas: maximizado vertical para zonas de altura
   completa, horizontal para anchura completa; solo si `window-gap = 0`),
   llama a `move_resize_frame` y lanza `_confirmAndFit()`.
2. `confirmPlacement()` muestrea cada 50 ms la geometría real y alimenta una
   `MoveResizeConfirmation` (pura, `confirm.js`). Exige **2 muestras estables**;
   devuelve `confirmed` con restricción `size-increments` (cuadra con la
   retícula, hasta 20 px de ancho / 30 de alto de diferencia), `minimum-size`
   (la ventana no cabe en la zona), `constraint-rejected`, `window-gone` o
   `cancelled`. Si la app volvió a su geometría anterior se **reintenta una
   vez**. El tiempo máximo es 1200 ms.
3. `_fitInside()` mantiene dentro del área útil las ventanas que no caben
   (centradas en la zona) y deja ancladas las más pequeñas. El resultado se
   **adopta** como geometría de la zona (`record.rect`) para que no se tome por
   "movida fuera". `pendingUntil` evita falsos positivos mientras la app se
   asienta (`SETTLE_MS`).

### 7. Multi-monitor y escala

- Todo se calcula por **monitor lógico**: `Snapper.workArea(monitor, win)` usa
  el área de trabajo del espacio de la ventana; las plantillas dependen de ese
  área (`geometry.allLayoutsFor`: orientación vertical u horizontal; los seis
  integrados de esa orientación se ofrecen en cualquier tamaño de pantalla y el
  usuario oculta los que no quiera).
- `preview.monitorScale(i)` devuelve la escala efectiva del monitor
  (`global.display.get_monitor_scale`, con respaldo a la del *stage*); la usan
  los umbrales de arrastre, la barra y la vista previa.
- `dragMath.sharedEdge()` solo cuenta como borde compartido la parte que toca
  realmente a otro monitor (monitores de distinto tamaño u offset).
- `Snapper` escucha `workareas-changed` y `monitors-changed` y, tras 250 ms,
  **reaplica** las zonas (`_reflow`); olvida registros de monitores que ya no
  existen. Mover una ventana colocada a otro monitor mantiene su zona.

### 8. Redimensión (`resize.js`)

- **Conjunta**: al arrastrar el borde entre ventanas colocadas, las que
  comparten esa línea siguen (`Snapper.resizeSnapped`), con un velo acrílico
  (`Veil`) mientras alcanzan el nuevo tamaño. Al terminar, se adoptan las
  geometrías o se liberan si ya no tocan los bordes del área útil.
- **Maximización vertical**: arrastrar el borde superior/inferior hasta el borde
  de la pantalla estira la altura conservando el ancho.

### 9. Preferencias (`prefs.js`)

Proceso aparte (GTK4 + libadwaita) lanzado por la app Extensiones o
`snapassist prefs`. Tres páginas: **Ajustes** (interruptores, retardo de la
barra, separación, animaciones, depuración y aviso de extensiones de tiling
en conflicto con botón para desactivarlas), **Plantillas** (editor visual:
crear, duplicar, dividir zonas, mover divisiones, ordenar, mostrar/ocultar) y
**Atajos** (cuatro atajos configurables con aviso de colisiones con
esquemas de GNOME). Usa `layouts.js` para validar y escribe en
`custom-layouts`, `layout-order` y `disabled-layouts`. Referencia de claves en
[`configuration.md`](configuration.md).

### 10. Migración (`migrate.js`)

En `enable()`, `migrateLegacySettings(settings)` importa **una sola vez** el
`settings.json` del daemon antiguo (`~/.config/snapassist/` o
`snapassist-test/`) a GSettings: atajos `layout_menu → show-snap-layouts` y
`snap_groups → focus-group`, `custom_layouts`, `layout_order` y
`disabled_layouts`. No pisa claves que el usuario ya cambió, nunca lanza y
marca `migrated-from-legacy`. Los ids antiguos se traducen en lectura con
`layouts.LEGACY_IDS`.

## Infraestructura compartida

- **`acrylic.js`**: vidrio esmerilado para todas las superposiciones. Rehace
  el fondo a partir de clones vivos de los actores pintados antes y lo desenfoca
  en un búfer propio (evita el desenfoque de GNOME, que copia una pantalla
  parcialmente desactualizada).
- **`animation.js`**: `Motion` (modo de animaciones según el ajuste
  `animations`) y `MorphManager`, que congela el actor de la ventana, toma una
  instantánea y la hace volar al rectángulo final mientras la ventana real
  crece. Cada congelación se empareja con exactamente una descongelación
  protegida (Mutter aborta si no).
- **`compat.js`**: diferencias de Mutter/Shell entre versiones (flags de
  maximización en 46–48 vs 49+, `CursorTracker`).
- **`gtype.js`**: nombres de tipo GObject únicos por copia cargada, para poder
  recargar en caliente (`scripts/hot-load.js`).

## Herramientas externas a la extensión

- `bin/snapassist`: CLI en bash (con Python embebido para JSON) que usa
  `gsettings`, `gnome-extensions` y `python3`; no habla con la extensión por
  D-Bus, solo lee/escribe GSettings.
- `install.sh`: instalador de un comando (ver [`../README.md`](../README.md)).
- `scripts/build.sh`: construye `dist/` de forma reproducible: el zip de la
  extensión (sin `gschemas.compiled`) y `snapassist-cli.tar.gz`.
- `scripts/hot-load.js`: recarga en caliente la copia instalada.
- `scripts/headless-shell.sh`: Shell GNOME aislado para pruebas
  ([`TESTING.md`](TESTING.md)).
