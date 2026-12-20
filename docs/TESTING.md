# Cómo probar SnapAssist

Hay tres niveles: pruebas unitarias en `gjs` (sin GNOME Shell), un Shell GNOME
**headless y aislado** para escenarios con Mutter real, y la prueba manual en
una sesión real.

## 1. Pruebas unitarias (`gjs`)

Requieren solo `gjs`. Desde la raíz del repositorio:

```bash
for t in geometry layouts confirm migrate dragsnap; do
  echo "== $t"; gjs -m tests/$t.test.js
done
```

Resultado esperado (verificado el 2026-12-20): `geometry` imprime
`51 passed, 0 failed`; `layouts`, `confirm`, `migrate` y `dragsnap` imprimen un
mensaje de éxito y terminan con código 0. Un fallo lanza una excepción y sale
con código distinto de 0.

| Prueba | Módulo |
|---|---|
| `tests/geometry.test.js` | `extension/geometry.js` |
| `tests/layouts.test.js` | `extension/layouts.js` |
| `tests/confirm.test.js` | `extension/confirm.js` |
| `tests/migrate.test.js` | `extension/migrate.js` (solo las conversiones) |
| `tests/dragsnap.test.js` | `extension/dragMath.js` |

Para que un módulo sea testeable así no debe importar `gi://` ni
`resource://` (véase [`CONTRIBUTING.md`](../CONTRIBUTING.md)).

## 2. Shell GNOME headless (`scripts/headless-shell.sh`)

Arranca un `gnome-shell --headless --wayland` completamente aislado de tu
sesión: `HOME`, directorios XDG, bus D-Bus de sesión propio y GSettings con
backend de archivo (`keyfile`). No toca tu configuración. Necesita
`gnome-shell`, `dbus-daemon`, `gdbus`, `gsettings`, `glib-compile-schemas` y
`unzip`.

```bash
scripts/headless-shell.sh start                 # dos monitores: 1920x1080 y 2560x1440
scripts/headless-shell.sh start 1920x1080 1080x1920   # monitores a medida
scripts/headless-shell.sh eval 'js…'            # ejecuta JS dentro del Shell
scripts/headless-shell.sh run CMD…              # ejecuta un comando dentro de la sesión aislada
scripts/headless-shell.sh log                   # registro del Shell
scripts/headless-shell.sh stop                  # lo detiene y borra su carpeta
```

`start` construye `dist/` con `scripts/build.sh`, instala el zip en la sesión
aislada, compila el esquema, activa la extensión y una extensión auxiliar
`unsafe@test` que pone `global.context.unsafe_mode = true` (necesario para que
`org.gnome.Shell.Eval` funcione). La carpeta de trabajo es
`/tmp/sa-headless-<uid>` (cámbiala con `SNAPASSIST_TEST_ENV`; si no empieza por
`/tmp/sa-headless-`, `stop` no la borra).

### Advertencias

- **Cierra la vista de actividades.** El Shell headless puede quedar en la
  vista de actividades (*overview*); con ella visible `Snapper` no anima y
  `KeyboardController` cede a GNOME. Antes de probar, ejecuta
  `scripts/headless-shell.sh eval 'Main.overview.hide()'`.
- **Los atajos (*keybindings*) están vacíos en headless**: no puedes basarte en
  pulsar combinaciones. El flujo de `Super`+flechas se prueba llamando a los
  métodos de la extensión desde `eval`, no pulsando teclas.
- **No hay puntero real**: los arrastres con ratón (`grab-op-begin/end`,
  hit-test, barra de plantillas, Esc/botón) no se ejercitan de forma
  realista. Lo que sí se puede probar: colocar ventanas con `ext.snapper`,
  confirmación de colocación, grupos, reflujo al cambiar monitores y
  `effectiveLayouts`.
- El Shell headless no tiene la misma salida gráfica que una sesión real:
  miniaturas, acrílico y animaciones no se validan visualmente.
- Las `eval` devuelven `(true, '…')` o `(false, '…')` con el resultado o el
  error; el estado de la extensión está en `Main.extensionManager`.
- Usa siempre `stop` al terminar: deja procesos de `gnome-shell` y `dbus-daemon`
  si no.

## 3. CLI e instalador en un HOME aislado

`bin/snapassist` e `install.sh` respetan `HOME`, `XDG_DATA_HOME` y
`XDG_CONFIG_HOME`; el instalador además `SNAPASSIST_BIN_HOME` y
`SNAPASSIST_SKIP_SYSTEMD`. Para no tocar tu usuario:

```bash
H=$(mktemp -d)
HOME=$H bash install.sh --zip dist/snapassist@oscaragredav.shell-extension.zip
HOME=$H "$H/.local/bin/snapassist" doctor
HOME=$H bash install.sh --uninstall
```

Antes: `bash scripts/build.sh` para generar `dist/`. Nota: `gsettings` y
`gnome-extensions enable` hablan con `dconf`/el Shell del usuario real si no se
aísla también el bus; usa `GSETTINGS_BACKEND=keyfile` y un `DBUS_SESSION_BUS_ADDRESS`
propio (como hace `headless-shell.sh run`) si vas a probar `enable`/`layouts`/`shortcuts`.

## 4. Comprobaciones estáticas

`eslint.config.js` es autocontenido: `npx eslint@9 .`. Para los scripts,
`shellcheck install.sh bin/snapassist scripts/*.sh`. **Ninguna de las dos
herramientas estaba disponible** al revisar esta documentación, así que no hay
resultados de ellas; `bash -n install.sh bin/snapassist` sí pasa.

## 5. Prueba manual en una sesión real

Instala (`./install.sh` desde un clon) y recarga la sesión. Lista de
comprobación mínima:

1. Arrastrar a izquierda, derecha, cada esquina y arriba; Esc a mitad del
   arrastre.
2. Arrastrar al centro superior: la barra aparece sin esperar; soltar en una
   zona; probar con `snap-bar-delay-ms` > 0.
3. Snap Assist: sugerencias, teclado y miniaturas.
4. `Super`+flechas (varias seguidas), `Super+Alt+↑/↓`, `Super+Z`,
   `Super+Alt+Tab`.
5. Una terminal (comprobar que queda dentro de su zona aunque el tamaño no
   cuadre) y una aplicación con tamaño mínimo.
6. Dos monitores (con escalas distintas si es posible).
7. Desactivar la extensión y comprobar que GNOME recupera `edge-tiling` y los
   atajos.

El estado de lo ya probado y lo pendiente está en [`STATUS.md`](STATUS.md).
