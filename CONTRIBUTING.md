# Contribuir a SnapAssist

SnapAssist 2.0 es una extensión de GNOME Shell 46 en GJS. Antes de empezar lee
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) y [`docs/CODE_MAP.md`](docs/CODE_MAP.md);
el estado actual y lo que no está verificado, en [`docs/STATUS.md`](docs/STATUS.md).

## Ramas

- **`main`** es la única rama estable. Todo lo que entra a `main` debe cargar
  en GNOME Shell 46 y pasar las pruebas.
- El trabajo se hace en ramas con prefijo:
  - `feat/<tema>`: funciones nuevas.
  - `fix/<tema>`: correcciones.
  - `docs/<tema>`: solo documentación.
  - `chore/<tema>`: mantenimiento (scripts, build, configuración).
- Abre el *pull request* **contra `main`**. No existen ramas `dev` ni canales
  stable/test.

## Entorno

Necesitas `gjs`, `glib-compile-schemas` (paquete `libglib2.0-bin`) y, para las
pruebas con Shell real, `gnome-shell`, `dbus-daemon` y `unzip`. No hay
dependencias de Python ni de npm en el repositorio (`python3` solo lo usan
`scripts/build.sh` y la CLI).

## Reglas de diseño

1. **Todo en GJS.** La extensión no lanza procesos auxiliares ni usa D-Bus
   propio. La CLI y el instalador son herramientas externas (bash).
2. **Archivos puros testeables.** La lógica que no necesita Shell (geometría,
   plantillas, hit-test, confirmación) vive en módulos que **no importan
   `gi://` ni `resource://`** (`geometry.js`, `layouts.js`, `dragMath.js`,
   `confirm.js`) y se prueban con `gjs -m`. Si puedes sacar lógica a uno de
   ellos, hazlo.
3. **Todo cambio de geometría para ajustar pasa por `Snapper`**
   ([`docs/CONTRACTS.md`](docs/CONTRACTS.md)). Las plantillas visibles salen de
   `layouts.effectiveLayouts`, no de `geometry.layoutsFor`.
4. **Limpieza estricta.** Cada actor, señal y fuente de `GLib` que crees se
   destruye en `destroy()`; `extension.disable()` debe dejar GNOME como estaba
   (edge tiling, atajos). Congelar un actor de ventana exige exactamente una
   descongelación (ver `animation.js`).
5. **Compatibilidad entre versiones de GNOME** solo a través de `compat.js`.
   Hoy se declara únicamente GNOME 46; añadir otra versión a `metadata.json`
   exige probarla.
6. **Nombres de tipo GObject** con `gtype.typeName()`.
7. **Cabeceras SPDX**:
   - Archivos derivados de upstream (window-snapping de Jire):
     `SPDX-License-Identifier: GPL-2.0-or-later` y
     `SPDX-FileCopyrightText: 2026 Jire`. No las quites.
   - Archivos **nuevos** del proyecto: `SPDX-License-Identifier: GPL-3.0-only`.
   - El conjunto se distribuye bajo GPL-3.0-only ([`LICENSE`](LICENSE),
     [`NOTICE.md`](NOTICE.md)).
8. **Texto de cara al usuario en español** (preferencias, CLI); comentarios de
   código en inglés o español, lo que ya use el archivo.
9. **Documenta solo lo que es verificable.** Si cambias comportamiento, cambia
   el documento correspondiente (y [`docs/STATUS.md`](docs/STATUS.md) si cambia lo
   que está o no probado).

## Cómo probar

Detalle completo en [`docs/TESTING.md`](docs/TESTING.md). Lo mínimo:

```bash
for t in geometry layouts confirm migrate dragsnap; do gjs -m tests/$t.test.js; done
bash -n install.sh bin/snapassist scripts/build.sh scripts/headless-shell.sh
bash scripts/build.sh            # genera dist/ (zip + snapassist-cli.tar.gz)
scripts/headless-shell.sh start  # Shell headless aislado con dos monitores
scripts/headless-shell.sh eval 'Main.overview.hide()'
# … probar … y siempre:
scripts/headless-shell.sh stop
```

Si `npx eslint@9 .` o `shellcheck` están disponibles, pásalos también (no
estaban disponibles al escribir esta guía).

## Antes de abrir un PR

- [ ] Las cinco pruebas `gjs` pasan; añade o ajusta pruebas si cambias un
      módulo puro.
- [ ] `bash scripts/build.sh` funciona y el zip no contiene `gschemas.compiled`.
- [ ] Probado en un Shell GNOME 46 (headless o sesión real); di en el PR qué
      probaste y qué no.
- [ ] Si tocaste `install.sh` o `bin/snapassist`: probados en un `HOME`
      aislado, no en tu usuario.
- [ ] Si añadiste una clave GSettings: actualiza el esquema,
      [`docs/configuration.md`](docs/configuration.md) y, si procede, la CLI y las
      preferencias.
- [ ] Cabeceras SPDX correctas en archivos nuevos.
- [ ] Documentación actualizada y enlaces relativos válidos.
- [ ] Una entrada en [`CHANGELOG.md`](CHANGELOG.md) para cambios visibles.
- [ ] Mensajes de commit claros; un tema por PR.
