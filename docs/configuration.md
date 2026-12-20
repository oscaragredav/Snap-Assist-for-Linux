# Configuración

> Diseño general: [`ARCHITECTURE.md`](ARCHITECTURE.md#9-preferencias-prefsjs).

Toda la configuración de SnapAssist 2.0 está en **GSettings**, esquema
`org.gnome.shell.extensions.snapassist`
(ruta `/org/gnome/shell/extensions/snapassist/`). Se cambia desde las
preferencias (`snapassist prefs` o la app Extensiones), con la CLI
(`snapassist layouts …`, `snapassist shortcuts …`) o directamente con
`gsettings`. La extensión reacciona a los cambios de `debug`, `animations`,
`keyboard-snapping`, `snap-top-half` y `snap-bottom-half` al instante; el resto
de claves se leen cuando se necesitan (la barra reconstruye sus plantillas si
cambian).

Ejemplo con `gsettings` (el esquema está dentro de la extensión instalada):

```bash
gsettings --schemadir ~/.local/share/gnome-shell/extensions/snapassist@oscaragredav/schemas \
  get org.gnome.shell.extensions.snapassist window-gap
```

## Claves

### Arrastre

| Clave | Tipo | Por defecto | Efecto |
|---|---|---|---|
| `snap-on-drag` | bool | `true` | Ajustar al arrastrar una ventana a un borde o esquina. |
| `snap-before-edge` | bool | `true` | Ajustar sin llegar al borde exacto; también facilita los bordes compartidos entre monitores. |
| `snap-layouts-on-drag` | bool | `true` | Mostrar la barra de plantillas al arrastrar hacia la parte superior. |
| `snap-bar-delay-ms` | int 0–2000 | `0` | Retardo antes de abrir la barra (0 = sin espera). |

### Tras ajustar

| Clave | Tipo | Por defecto | Efecto |
|---|---|---|---|
| `snap-assist` | bool | `true` | Sugerir qué ventana colocar en el espacio libre. |
| `snap-fill` | bool | `true` | Ajustar la nueva zona para ocupar el espacio que dejan las vecinas redimensionadas. |
| `joint-resize` | bool | `true` | Redimensionar juntas las ventanas colocadas contiguas. |

### Teclado

| Clave | Tipo | Por defecto | Efecto |
|---|---|---|---|
| `keyboard-snapping` | bool | `true` | `Super`+flechas estilo Windows 11 (sustituye el comportamiento de los atajos de GNOME). |
| `show-snap-layouts` | strv | `['<Super>z']` | Abre las plantillas para la ventana activa. |
| `snap-top-half` | strv | `['<Super><Alt>Up']` | Mitad superior. |
| `snap-bottom-half` | strv | `['<Super><Alt>Down']` | Mitad inferior. |
| `focus-group` | strv | `['<Super><Alt>Tab']` | Trae al frente el grupo de la ventana activa. |

Una lista vacía desactiva el atajo.

### Plantillas

| Clave | Tipo | Por defecto | Efecto |
|---|---|---|---|
| `custom-layouts` | string (JSON) | `'[]'` | Plantillas personalizadas (formato abajo). |
| `layout-order` | strv | `[]` | Orden de ids; vacío mantiene el orden por defecto (integradas primero, luego personalizadas). Los ids listados van primero, en ese orden; los no listados, después. |
| `disabled-layouts` | strv | `[]` | Ids ocultos en la barra y en `Super+Z`. Si se ocultaran todas, se muestran todas. |

### Aspecto y depuración

| Clave | Tipo | Por defecto | Efecto |
|---|---|---|---|
| `window-gap` | int 0–48 | `0` | Separación en píxeles entre ventanas colocadas. Con valor > 0 no se usa el aspecto "tileado" por maximización parcial. |
| `animations` | enum | `system` | `system` (sigue a GNOME), `always` o `never`. |
| `debug` | bool | `false` | Registro: `journalctl --user -f -g snapassist` (los mensajes empiezan por `[snapassist]`). |

### Internas (no editar)

| Clave | Tipo | Uso |
|---|---|---|
| `saved-edge-tiling` | string | Valor de `org.gnome.mutter edge-tiling` previo a activar la extensión (`''` si no hay nada guardado). Se restaura al desactivar. |
| `saved-shell-keybindings` | string (JSON) | Atajos de GNOME apartados mientras la extensión corre (se restauran al desactivar). |
| `migrated-from-legacy` | bool | `true` cuando ya se importó (o se buscó) la configuración del daemon antiguo. |

## Plantillas

### Ids

- Integradas: `builtin:<id de geometry.js>`. Las 11 existentes:
  `builtin:halves`, `builtin:two-thirds-left`, `builtin:thirds`,
  `builtin:half-and-quarters`, `builtin:quarters`, `builtin:wide-center` y las
  apiladas `builtin:rows-halves`, `builtin:rows-two-thirds-top`,
  `builtin:rows-thirds`, `builtin:rows-half-and-quarters`,
  `builtin:rows-wide-center`. En cada pantalla se ofrecen solo las que
  corresponden a su área útil (horizontal: 6 si el ancho ≥ 1850 px, si no 4;
  vertical: sus equivalentes apiladas).
- Personalizadas: `custom:<slug>`.

### Formato de `custom-layouts`

Lista JSON de objetos con fracciones del área útil:

```json
[
  {
    "id": "custom:codigo",
    "name": "Código",
    "zones": [
      {"x": 0,   "y": 0, "w": 0.6, "h": 1},
      {"x": 0.6, "y": 0, "w": 0.4, "h": 1}
    ]
  }
]
```

### Reglas que aplica la extensión

La extensión (`layouts.parseCustomLayouts`) **descarta en silencio** las
plantillas que no cumplan:

- `id` con el patrón `^custom:[a-z0-9][a-z0-9._-]{0,63}$` y único.
- `name` no vacío.
- De 1 a 10 zonas, con `x, y, w, h` numéricos, `x, y ≥ 0`, `w, h > 0`,
  `x+w ≤ 1`, `y+h ≤ 1`.
- Zonas **sin solaparse**.
- Las zonas deben **cubrir toda el área** (suma de áreas = 1).
- Las integradas no se redefinen: se ocultan (`disabled-layouts`) o se duplican.

> **Discrepancia conocida.** La CLI (`snapassist layouts add/import`) valida
> rango, número de zonas y solapes, pero **no exige que las zonas cubran toda el
> área**; una plantilla que no la cubra se guardará pero la extensión no la
> mostrará. Hasta que se alinee, cubre siempre el 100 % (usa `--columns` o
> `--rows`, que lo garantizan). Además, la CLI acepta ids
> `custom:[a-z0-9._-]+` sin límite de longitud ni la restricción del primer
> carácter.

### Ids antiguos

`layouts.LEGACY_IDS` traduce al leer `layout-order` y `disabled-layouts`:

| Antiguo | Actual |
|---|---|
| `builtin:half-half` | `builtin:halves` |
| `builtin:two-thirds-right` | `builtin:two-thirds-left` |
| `builtin:grid-2x2` | `builtin:quarters` |
| `builtin:main-left` | `builtin:half-and-quarters` |
| `builtin:three-columns` | `builtin:thirds` |

## CLI

```text
snapassist layouts list [--json]
snapassist layouts add [id] [--name N] (--zones Z | --columns C | --rows C | --file F) [--force]
snapassist layouts remove <id>
snapassist layouts enable <id> | disable <id>
snapassist layouts export [archivo]
snapassist layouts import <archivo> [--replace]
snapassist shortcuts list
snapassist shortcuts set <acción> <acelerador>      # 'none' lo desactiva
snapassist shortcuts reset [acción]
```

- `--zones "x,y,w,h;x,y,w,h"` en fracciones; `--columns 0.6,0.4` y
  `--rows 1,2,1` se normalizan (la suma pasa a 1).
- `--file` (o `-` para stdin) lee una plantilla JSON.
- `remove` solo borra personalizadas; las integradas se ocultan con
  `disable`.
- `export` escribe solo las personalizadas; `import` fusiona por id
  (`--replace` sustituye todas) y no importa nada si alguna es inválida.
- Acciones de `shortcuts`: `show-snap-layouts`, `snap-top-half`,
  `snap-bottom-half`, `focus-group`. Acepta `'<Super>z'` o `Super+Alt+Tab`, y
  avisa si el acelerador ya lo usa GNOME u otra acción.

## Migración desde el `settings.json` del daemon

Al activar la extensión (`migrate.migrateLegacySettings`), si
`migrated-from-legacy` es `false`:

1. Busca `~/.config/snapassist/settings.json` y, si no existe,
   `~/.config/snapassist-test/settings.json`.
2. Si encuentra uno con `"version": 1`, convierte:

   | Campo antiguo | Clave GSettings |
   |---|---|
   | `shortcuts.layout_menu` (p. ej. `super+z`) | `show-snap-layouts` (`<Super>z`) |
   | `shortcuts.snap_groups` (p. ej. `super+alt+tab`) | `focus-group` (`<Super><Alt>Tab`) |
   | `custom_layouts` | `custom-layouts` (JSON) |
   | `layout_order` | `layout-order` |
   | `disabled_layouts` | `disabled-layouts` |

   `shortcuts.help` no se migra. Un atajo no convertible (sin modificador o con
   modificador desconocido) se ignora.
3. **No pisa** ninguna clave que el usuario ya haya cambiado en 2.0
   (`get_user_value`).
4. Marca `migrated-from-legacy = true` (incluso si no había archivo) y no
   vuelve a intentarlo. Nunca lanza: si falla, deja un aviso en el registro.

El archivo antiguo no se borra ni se modifica. Para quitar los restos del daemon
(servicio systemd, carpetas) usa `install.sh --remove-legacy`.
