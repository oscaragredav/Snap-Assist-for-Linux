# Estado del proyecto

Última revisión: **2026-12-20**, rama `main`, commit base `4db9593`
(`extension/metadata.json`: `version-name` **2.0.0**).

Este documento dice qué existe y qué está verificado, y también qué **no**
lo está. Es una foto, no un plan: el plan está en [`../ROADMAP.md`](../ROADMAP.md).

## Resumen

SnapAssist 2.0 es una **extensión de GNOME Shell 46 en GJS** (sin daemon Python,
sin D-Bus, sin canales ni servicio systemd), basada en window-snapping de Jire
([`../NOTICE.md`](../NOTICE.md)). Está implementada de extremo a extremo en
`main`, pero **la release v2.0.0 todavía no está publicada** y no se ha
probado en una sesión real del usuario.

## Ramas y versiones

| Elemento | Situación |
|---|---|
| `main` | Única rama estable. Contiene todo el trabajo de 2.0 integrado (las ramas `feat/*` ya se fusionaron). |
| `feat/extension-core` (local) | Rama de trabajo ya contenida en `main` (0 commits por delante). Las demás ramas `feat/*` se fusionaron con *merge* y no figuran como ramas locales. |
| `origin/dev` | Rama remota del desarrollo anterior (daemon Python + extensión por D-Bus). Obsoleta: no se usa en 2.0. |
| Tag `v1.1.0` | Línea 1.1 (daemon). |
| Tag `legacy/python-daemon` | Último estado del daemon Python y sus herramientas. |
| Tag `v2.0.0` | **No existe todavía.** |
| Release en GitHub | **No publicada** (no verificable desde este entorno; el instalador la necesita). |

## Verificado

### Pruebas unitarias en `gjs` (ejecutadas el 2026-12-20)

| Prueba | Resultado |
|---|---|
| `tests/geometry.test.js` | 51 passed, 0 failed |
| `tests/layouts.test.js` | OK |
| `tests/confirm.test.js` | OK |
| `tests/migrate.test.js` | OK |
| `tests/dragsnap.test.js` | OK |

### Comprobaciones previas (realizadas durante la integración, no repetidas aquí)

- **Harness headless con dos monitores** (`scripts/headless-shell.sh`): la
  extensión carga y se ejercitan colocación, confirmación, grupos, plantillas
  y reflujo con dos monitores virtuales ([`TESTING.md`](TESTING.md)).
- **CLI e instalador en un `HOME` aislado**: instalación desde zip local,
  subcomandos de `snapassist` y desinstalación.

### Comprobado hoy sobre el código

- `bin/snapassist --help`, `version` e `install.sh --help` se ejecutan en un
  `HOME` vacío; `bash -n` pasa en `install.sh` y `bin/snapassist`.
- Las plantillas personalizadas que no cubren el 100 % del área se descartan en
  la extensión (`parseCustomLayouts`) aunque la CLI las acepte (ver abajo).

## NO verificado

- **Escala fraccional real** (p. ej. 125 %/150 %): el código usa
  `get_monitor_scale` por monitor, pero no se ha probado en pantallas reales con
  escala fraccional.
- **Esc y botón real durante un arrastre**: la cancelación se detecta por el
  estado del botón 1 al terminar la operación (`dragSnap.js`), sin prueba con
  ratón real.
- **Arrastres reales de `resize.js`** (redimensión conjunta y maximización
  vertical): sin prueba con puntero real.
- **Otras terminales** además de GNOME Terminal: la confirmación de
  retícula/tamaño mínimo se diseñó para terminales en general, pero solo se
  contrastó con GNOME Terminal.
- **Instalación real por `curl`**: no se ha podido hacer porque no hay release
  publicada.
- **`eslint` y `shellcheck`**: no están disponibles en el entorno de trabajo; no
  hay resultados de ellos.
- **Sesión real del usuario** (hardware, varias aplicaciones, uso prolongado):
  no probada.
- **X11**: no probado.
- **GNOME distinto de 46**: `metadata.json` solo declara `46`; `compat.js`
  contempla 46–49+ pero no hay pruebas.
- Pantallas verticales/portrait y monitores de distinto tamaño u offset
  en uso real (solo hay pruebas unitarias de `dragMath` para bordes compartidos).

## Problemas conocidos

- **CLI y extensión discrepan al validar plantillas**: la extensión exige que
  las zonas cubran el 100 % del área; `snapassist layouts add/import` no lo
  exige, así que puede guardar una plantilla que luego no se muestra
  ([`configuration.md`](configuration.md#reglas-que-aplica-la-extensión)).
- Faltan cabeceras SPDX en `extension/confirm.js` y en cuatro pruebas
  (ver [`../NOTICE.md`](../NOTICE.md)).
- `NOTICE.md` cae bajo la regla `*.md` del `.gitignore` (solo se permiten los
  `.md` de una lista blanca); se añadió con `git add -f`. Una futura edición de
  `.gitignore` con `!NOTICE.md` lo haría innecesario.

## Pendiente inmediato

1. **Publicar la release v2.0.0** con dos activos:
   `snapassist@oscaragredav.shell-extension.zip` y `snapassist-cli.tar.gz`
   (los genera `bash scripts/build.sh` en `dist/`), y crear el tag `v2.0.0`.
2. Probar en una sesión real (lista en [`TESTING.md`](TESTING.md#5-prueba-manual-en-una-sesión-real))
   y la instalación real por `curl` ya con release.
3. Alinear la validación de plantillas entre CLI y extensión.
