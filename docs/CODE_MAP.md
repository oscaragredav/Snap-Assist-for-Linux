# Mapa del código

Qué hay en cada archivo del repositorio. Para el diseño y los flujos, véase
[`ARCHITECTURE.md`](ARCHITECTURE.md).

Leyenda: **puro** = no importa `gi://` ni `resource://` (se prueba con
`gjs -m` sin GNOME Shell).

## `extension/` (lo que se empaqueta en el zip)

| Archivo | Líneas aprox. | Rol |
|---|---|---|
| `metadata.json` | — | UUID `snapassist@oscaragredav`, `version-name` `2.0.0`, `shell-version: ["46"]`, `session-modes` `user` y `unlock-dialog`, esquema `org.gnome.shell.extensions.snapassist`. |
| `extension.js` | 155 | Punto de entrada (`SnapAssistExtension`). Crea y destruye los controladores, migra la configuración, toma y devuelve el *edge tiling* de GNOME, cierra la UI transitoria (vista de actividades, bloqueo) y propaga cambios de estilo. |
| `snapper.js` | 830 | **Motor de colocación.** `isSnappable`, `SnapRecord`, `Snapper`: `snap`, `maximize`, `unsnap`, `release`, `reapply`, `resizeSnapped`, `adopt`, `unlockForResize`, grupos (`joinGroup`, `groupFor`, `focusGroup`), relleno de zonas (`_fillZone`), confirmación de colocación (`confirmPlacement`, `_confirmAndFit`, `_fitInside`), vigilancia de geometría y reflujo ante cambios de monitores/área útil. |
| `confirm.js` | 136 | **Puro.** `MoveResizeConfirmation` y comparadores (`rectMatches`, `isGridOrSizeMatch`, `isMinimumSizeMatch`): decide si una colocación se confirma, se reintenta o se espera. |
| `geometry.js` | 326 | **Puro.** Zonas (`ZONES`), rectángulos, `zoneToRect`/`rectToZone`, `edgeZoneAt`, cobertura y zonas libres (`freeZonesAfter`, `subtractZones`), las 11 plantillas integradas (`ALL_LAYOUTS`) y `layoutsFor(workArea)` (6 o 4 según tamaño, horizontales o verticales). |
| `layouts.js` | 370 | **Puro.** Modelo de plantillas: ids `builtin:`/`custom:`, `LEGACY_IDS`, `effectiveLayouts(workArea, settings)`, `parseCustomLayouts`, validación (`validateZones`, `validateDocument`), utilidades del editor (`presetZones`, `splitZone`, `resizeZone`, `duplicateLayout`…). |
| `dragMath.js` | 90 | **Puro.** `edgeName()` y `sharedEdge()`: hit-test de bordes/esquinas con escala por monitor y bordes compartidos. |
| `dragSnap.js` | 282 | `DragController`: sesión de arrastre, restauración al empezar, objetivo (borde o plantilla), colocación al soltar y cancelación con Esc. |
| `preview.js` | 184 | `SnapPreview` (vista previa acrílica), `monitorScale`, `insetRect`. |
| `snapBar.js` | 304 | `SnapBar`: barra de plantillas al arrastrar arriba (estados hidden/hint/open, retardo opcional, reconstrucción por monitor/escala/plantillas). |
| `layoutPicker.js` | 212 | `LayoutPicker`: fila/cuadrícula de miniaturas de plantillas con zonas; `zoneAt` para hit-test manual. Lo usan la barra y el flyout. |
| `flyout.js` | 251 | `LayoutFlyout` (`Super+Z`): panel modal con plantillas numeradas. |
| `snapAssist.js` | 654 | `SnapAssist`, `AssistPanel`, `WindowCard`, `cardTitle`: cola de zonas libres, tarjetas con miniaturas en vivo, navegación por teclado, unión en grupo. |
| `keyboard.js` | 443 | `KeyboardController`: `Super`+flechas (sustituyendo manejadores de GNOME), `Super+Alt+↑/↓`, `Super+Z`, `Super+Alt+Tab`, apropiación temporal de atajos de GNOME y Snap Assist al soltar `Super`. |
| `resize.js` | 388 | `ResizeController`: redimensión conjunta de ventanas colocadas con velo acrílico y maximización vertical. |
| `animation.js` | 296 | `Motion` y `MorphManager`: transiciones de geometría con instantánea de la ventana. |
| `acrylic.js` | 561 | `Acrylic`: vidrio esmerilado compartido por todas las superposiciones. |
| `compat.js` | 140 | Diferencias entre versiones de GNOME (maximización, cursor, color de acento, `vbox`, `watchPointer`). |
| `gtype.js` | 18 | `typeName()`: nombres GObject únicos por copia cargada. |
| `migrate.js` | 111 | `convertLegacyShortcut`, `convertLegacyDocument` (puras) y `migrateLegacySettings` (E/S, una sola vez). |
| `prefs.js` | 1012 | Preferencias GTK4/libadwaita (General, Plantillas, Atajos). |
| `stylesheet.css` | — | Estilos de las superposiciones (`snapassist-*`). |
| `schemas/org.gnome.shell.extensions.snapassist.gschema.xml` | — | Esquema GSettings. Referencia en [`configuration.md`](configuration.md). |

## `bin/`, `install.sh`, `scripts/`

| Archivo | Rol |
|---|---|
| `bin/snapassist` | CLI en bash. Subcomandos: `status`, `doctor`, `enable`, `disable`, `prefs`, `layouts`, `shortcuts`, `reload`, `version`, `uninstall`, `help`. `layouts` y `shortcuts` ejecutan Python embebido (`python3 -I -c`) contra `gsettings`. Las plantillas integradas se leen del `layouts.js` instalado vía `gjs` (con lista de respaldo si falla). |
| `install.sh` | Instalador/actualizador/desinstalador de usuario. Opciones: `--uninstall`, `--version`, `--zip`, `--keep-conflicts`, `--remove-legacy`, `--help`. Instala la CLI en `~/.local/bin` y los auxiliares en `~/.local/share/snapassist-tools`. |
| `scripts/build.sh` | Genera `dist/snapassist@oscaragredav.shell-extension.zip` y `dist/snapassist-cli.tar.gz` de forma reproducible (entradas ordenadas, fechas fijas). Excluye `gschemas.compiled`. |
| `scripts/hot-load.js` | Copia la extensión instalada a `$XDG_RUNTIME_DIR/snapassist-hot/…` y la carga sin cerrar sesión (la usa `snapassist reload`). |
| `scripts/headless-shell.sh` | Shell GNOME headless aislado: `start`, `eval`, `run`, `log`, `stop`. Ver [`TESTING.md`](TESTING.md). |
| `eslint.config.js` | Configuración de ESLint 9 autocontenida (`npx eslint@9 .`). |

## `tests/` (ejecutar con `gjs -m tests/<nombre>.test.js`)

| Archivo | Cubre |
|---|---|
| `geometry.test.js` | `geometry.js` (51 comprobaciones). |
| `layouts.test.js` | `layouts.js`: plantillas efectivas, validación, editor, ids antiguos. |
| `confirm.test.js` | `confirm.js`: confirmación, reintento, retícula, tamaño mínimo. |
| `migrate.test.js` | `migrate.js`: conversión de atajos y documento antiguo. |
| `dragsnap.test.js` | `dragMath.js`: bordes, esquinas y bordes compartidos entre monitores. |

## `docs/`

| Archivo | Contenido |
|---|---|
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Diseño y flujos. |
| [`CODE_MAP.md`](CODE_MAP.md) | Este mapa. |
| [`CONTRACTS.md`](CONTRACTS.md) | Ids, API de `Snapper`, reglas entre módulos. |
| [`configuration.md`](configuration.md) | Claves GSettings, plantillas, migración. |
| [`SNAP_GROUPS.md`](SNAP_GROUPS.md) | Modelo de grupos. |
| [`TESTING.md`](TESTING.md) | Cómo probar. |
| [`STATUS.md`](STATUS.md) | Estado verificado. |
| [`FUTURE.md`](FUTURE.md) | Ideas futuras. |
| [`adr/`](adr/0002-solo-extension.md) | Decisiones de arquitectura (0001 histórica, 0002 vigente). |
| [`history/`](history/PLAN_EVOLUCION_1.1_A_2.0.md) | Documentos obsoletos conservados. |
