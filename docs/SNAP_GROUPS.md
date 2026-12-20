# Grupos de ventanas (snap groups)

Modelo **real** implementado en `extension/snapper.js` (2.0). La especificación
anterior —con costuras matemáticas, `LayoutEngine` y reajuste dinámico de
zonas— describía el daemon Python y ya no aplica; sigue disponible en el tag git
`legacy/python-daemon`.

## Qué es un grupo

Un **grupo** es el conjunto de ventanas que se colocaron juntas con **Snap
Assist** en una misma sesión de sugerencias: la ventana inicial más cada
ventana elegida después en una miniatura.

Su única función visible hoy es **`Super+Alt+Tab`** (`focus-group`): traer al
frente todo el grupo de la ventana activa.

## Estructuras

- `SnapRecord` (uno por ventana colocada): `win`, `zone`, `monitor`, `rect`,
  `restore`, `layoutId`, `pendingUntil` y `group`.
- Un grupo es un `Set` de `SnapRecord` con un `id` numérico incremental
  (`_groupSeq`), referenciado desde `record.group`.

## Ciclo de vida

| Evento | Efecto |
|---|---|
| Se elige una miniatura en Snap Assist (`SnapAssist.choose`) | Se coloca la ventana y se llama a `joinGroup(records)` con todos los registros de la sesión (inicial + elegidas). |
| `joinGroup(records)` | Filtra los registros vivos, saca a cada uno de su grupo anterior y crea un grupo nuevo **solo si quedan ≥ 2**; si no, devuelve `null`. |
| La ventana se vuelve a colocar con `snap()` | Sale de su grupo (`_leaveGroup`) antes de recibir la nueva zona. |
| La ventana se maximiza, se des-ajusta (`unsnap`), se libera, sale de su zona por otra causa, se cierra o su monitor desaparece | `_forget` → `_leaveGroup`. |
| Queda **un solo miembro** | El grupo se disuelve (se vacía y se desvincula al último). |

Una ventana pertenece como mucho a un grupo. Los grupos **no persisten** entre
sesiones ni reinicios de la extensión. Colocar ventanas por separado (arrastre,
teclado, plantillas) sin pasar por la selección de Snap Assist no crea grupos.

## API

- `groupFor(win)` → `{id, records}` o `null`.
- `focusGroup(win)` → `boolean`:
  1. Devuelve `false` si `win` no está en un grupo.
  2. Ordena a los **otros** miembros por zona (de arriba abajo, luego de
     izquierda a derecha).
  3. A los que están en el espacio de trabajo activo les quita la minimización
     si hace falta y los sube (`raise`).
  4. Sube y activa por último a `win`, para que conserve el foco.

El atajo se ignora si la vista de actividades está visible o no hay ventana
activa; cierra antes la UI transitoria (Snap Assist, flyout).

## Redimensión y grupos

La redimensión conjunta (`resize.js`) **no usa grupos**: al arrastrar el borde
de una ventana colocada, siguen todas las ventanas colocadas del mismo monitor
y espacio de trabajo cuyos bordes coinciden geométricamente con esa línea
(la tolerancia es `TOUCH` + separación entre ventanas). Al terminar, cada
geometría se adopta como nueva zona (`Snapper.adopt`) con `rectToZone`. Se
controla con `joint-resize`.

## Límites actuales

- No hay reajuste de costuras al cambiar un grupo por una causa externa más
  allá del reflujo de `_reflow()` ante cambios de monitores/área útil.
- No hay tratamiento específico de tamaños mínimos *por grupo*: la tolerancia a
  ventanas que no caben se resuelve por ventana en la confirmación de
  colocación (ver [`ARCHITECTURE.md`](ARCHITECTURE.md#6-confirmación-de-colocación-con-retícula-snapperjs-confirmjs)).
