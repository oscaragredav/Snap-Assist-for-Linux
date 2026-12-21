# SnapAssist

Ajuste de ventanas al estilo **Windows 11** para **GNOME Shell 46**: arrastra
una ventana a un borde o esquina, usa la barra de plantillas, recibe
sugerencias de qué ventana colocar al lado y maneja todo con `Super` + flechas.

SnapAssist 2.0 es **solo una extensión de GNOME Shell escrita en GJS**. No hay
daemon Python, ni D-Bus propio, ni canales *stable/test*, ni servicio systemd.

> Basado en el proyecto **window-snapping de Jire** (GPL-2.0-or-later). Ver
> [Créditos y licencia](#créditos-y-licencia) y [`NOTICE.md`](NOTICE.md).

## Funciones

- **Arrastrar a bordes y esquinas** con vista previa: borde izquierdo/derecho =
  mitad, esquinas = cuartos, borde superior = maximizar. La vista previa
  se desliza entre zonas mientras mueves el puntero.
- **Barra de plantillas (snap bar)** al arrastrar hacia la parte superior
  central de la pantalla. Aparece **sin espera** por defecto (el retardo es
  configurable, `snap-bar-delay-ms`). Suelta la ventana sobre una zona para
  colocarla.
- **Snap Assist**: tras colocar una ventana, el espacio libre se llena con
  **miniaturas en vivo** de tus otras ventanas; eliges una y se coloca ahí. Se
  navega con ratón, flechas/Tab + Enter; Esc cierra.
- **`Super` + flechas estilo Windows 11** (mitades, cuartos, maximizar,
  restaurar, minimizar y salto entre monitores). `Super+Alt+↑/↓` = mitad
  superior/inferior.
- **`Super+Z`**: abre las plantillas para la ventana activa; se elige con los
  números, flechas + Enter o ratón.
- **Plantillas personalizadas**: crea, edita, ordena, oculta, exporta e
  importa plantillas desde las preferencias o desde la CLI.
- **`Super+Alt+Tab`** trae al frente todo el **grupo** de ventanas colocadas
  juntas.
- **Colocación fiable en terminales**: se observa la geometría real y se acepta
  el tamaño de la retícula de la aplicación (incrementos de tamaño) o su
  tamaño mínimo (ver [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)).
- **Multi-monitor**: bordes compartidos entre monitores, plantillas según el
  área útil de cada pantalla (horizontal/vertical, grande/pequeña) y escala por
  monitor.
- **Redimensión conjunta** de ventanas colocadas (arrastrar la línea entre
  ellas) y **maximización vertical** al arrastrar el borde superior/inferior de
  una ventana hasta el borde de la pantalla.
- Separación configurable entre ventanas, animaciones y desactivación
  automática (y restauración) del *edge tiling* nativo de GNOME mientras la
  extensión está activa.

## Instalación

Un solo comando, sin `sudo` (instala en tu carpeta personal):

```bash
curl -fsSL https://raw.githubusercontent.com/oscaragredav/Snap-Assist-for-Linux/main/install.sh | bash
```

Opciones (se añaden tras `bash -s --`):

| Opción | Efecto |
|---|---|
| `--zip ARCHIVO` | Instala desde un zip local generado con `scripts/build.sh`. |
| `--uninstall` | Desinstala la extensión y la CLI, y reactiva las extensiones de tiling que el instalador desactivó. |
| `--keep-conflicts` | No desactiva otras extensiones de tiling (Tiling Assistant, Pop Shell, …). |
| `--remove-legacy` | Detiene y borra los restos del antiguo daemon Python (servicio systemd, carpetas). Sin esta opción nunca se borra nada. |
| `--version vX` | Instala una versión concreta en vez de la última. |
| `--help` | Ayuda del instalador. |

Ejemplo: `curl -fsSL …/install.sh | bash -s -- --keep-conflicts`.

El instalador descarga `snapassist@oscaragredav.shell-extension.zip` de la
última *release* de GitHub, instala la extensión en
`~/.local/share/gnome-shell/extensions/snapassist@oscaragredav`, la activa,
instala la CLI `snapassist` en `~/.local/bin` y desactiva por defecto otras
extensiones de tiling que pelean por los mismos arrastres y atajos. Desde un
clon del repositorio, si no hay *release*, construye el zip localmente.

Después hay que cargar la extensión: en Wayland, **cierra sesión y vuelve a
entrar**; en X11, `Alt+F2` → `r`. También puedes probar `snapassist reload`
(ver más abajo).

> **Estado**: la *release* v2.0.0 todavía no está publicada; hasta entonces la
> instalación por `curl` no encontrará el zip. Ver [`docs/STATUS.md`](docs/STATUS.md).

### Desde un clon

```bash
git clone https://github.com/oscaragredav/Snap-Assist-for-Linux.git
cd Snap-Assist-for-Linux
./install.sh          # sin release publicada, construye dist/ y lo instala
```

## CLI `snapassist`

Se instala en `~/.local/bin/snapassist` (necesita `bash`, `gnome-extensions`,
`gsettings` y `python3`). Salida: `0` correcto, `1` error o diagnóstico con
FAIL, `2` uso incorrecto. Cada comando acepta `--help`. `snapassist help` también resume el uso con el ratón, los atajos por
defecto y cómo cambiarlos.

```
snapassist <comando> [opciones]

  status [--json]            Versión, estado, sesión, GNOME Shell y conflictos
  doctor                     Diagnóstico de solo lectura (OK / WARN / FAIL)
  enable | disable           Activa o desactiva la extensión
  prefs                      Abre las preferencias
  layouts <sub>              Plantillas: list, add, remove, enable, disable,
                             export, import
  shortcuts <sub>            Atajos: list, set <acción> <acelerador>, reset
  reload [--print]           Carga en caliente la extensión instalada
  version                    Muestra la versión
  uninstall [--remove-legacy]  Desinstala (delega en install.sh --uninstall)
  help [comando]             Ayuda
```

Ejemplos:

```bash
snapassist doctor
snapassist layouts list
snapassist layouts add --name "Código" --columns 0.6,0.4
snapassist layouts disable builtin:quarters
snapassist layouts export mis-plantillas.json
snapassist shortcuts set focus-group '<Super><Alt>Tab'
snapassist shortcuts reset
```

Detalles de `layouts` y `shortcuts` en
[`docs/configuration.md`](docs/configuration.md).

## Atajos por defecto

Definidos en el esquema GSettings (se pueden cambiar en Preferencias →
*Atajos* o con `snapassist shortcuts set`):

| Atajo | Acción (clave) |
|---|---|
| `Super+Z` | Abrir las plantillas para la ventana activa (`show-snap-layouts`) |
| `Super+Alt+↑` | Maximizar la ventana activa (`maximize-window`) |
| `Super+Alt+↓` | Minimizar la ventana activa (`minimize-window`) |
| `Super+Alt+Tab` | Traer al frente el grupo de la ventana activa (`focus-group`) |

Además, con `keyboard-snapping` activo (por defecto), las teclas que GNOME ya
tiene asignadas conservan su combinación pero cambian de comportamiento, como
en Windows 11:

| Tecla | Comportamiento |
|---|---|
| `Super+←` / `Super+→` | Mitad izquierda/derecha; de nuevo, pasa al monitor vecino |
| `Super+↑` | Maximizar; desde una mitad, el cuarto superior de ese lado |
| `Super+↓` | Restaurar; desde una mitad, el cuarto inferior; luego minimizar |

Mientras la extensión está activa, toma `Super+Alt+↑/↓` a GNOME (que los usa
en la vista de actividades) y los restaura al desactivarse.

## Configuración

Las preferencias se abren desde la aplicación **Extensiones** o con
`snapassist prefs`. Páginas: *Ajustes*, *Plantillas* y *Atajos*. La
configuración vive en GSettings
(`org.gnome.shell.extensions.snapassist`); la referencia de cada clave, el
formato de las plantillas y la migración desde el `settings.json` del daemon
antiguo están en [`docs/configuration.md`](docs/configuration.md).

## Requisitos

- **GNOME Shell 46** (único declarado en `metadata.json`; el instalador exige
  46 o superior y avisa si la versión no figura en los metadatos). Probado
  solo en 46.
- `gsettings`, `glib-compile-schemas` (si `gnome-extensions` no compila el
  esquema), `curl` o `wget`; para la CLI además `python3` y `gnome-extensions`.
- Sesión Wayland (la ruta probada en headless). X11 no está probado.

## Documentación

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — diseño y flujos
- [`docs/CODE_MAP.md`](docs/CODE_MAP.md) — mapa de módulos
- [`docs/configuration.md`](docs/configuration.md) — claves y plantillas
- [`docs/SNAP_GROUPS.md`](docs/SNAP_GROUPS.md) — modelo de grupos
- [`docs/CONTRACTS.md`](docs/CONTRACTS.md) — contratos entre módulos
- [`docs/TESTING.md`](docs/TESTING.md) — cómo probar
- [`docs/STATUS.md`](docs/STATUS.md) — estado verificado
- [`docs/FUTURE.md`](docs/FUTURE.md) — ideas futuras (no implementadas)
- [`ROADMAP.md`](ROADMAP.md), [`CHANGELOG.md`](CHANGELOG.md), [`CONTRIBUTING.md`](CONTRIBUTING.md)

## Créditos y licencia

SnapAssist 2.0 está basado en el proyecto **window-snapping de Jire**,
publicado bajo **GPL-2.0-or-later**. Los archivos derivados conservan su
cabecera `SPDX-License-Identifier: GPL-2.0-or-later` y
`SPDX-FileCopyrightText: 2026 Jire`; este proyecto los ha adaptado y ampliado.

El conjunto se distribuye bajo **GPL-3.0-only** (texto completo en
[`LICENSE`](LICENSE)); los archivos nuevos propios del proyecto llevan
`GPL-3.0-only`. Detalle de atribuciones en [`NOTICE.md`](NOTICE.md).

Antes de 2.0 el proyecto era un daemon Python; ese código se conserva en el
tag git `legacy/python-daemon`.
