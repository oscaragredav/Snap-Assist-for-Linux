# Avisos y atribuciones

## SnapAssist

SnapAssist 2.0 — extensión de GNOME Shell (GJS) para ajustar ventanas al
estilo Windows 11. Repositorio:
<https://github.com/oscaragredav/Snap-Assist-for-Linux>.

El conjunto se distribuye bajo **GPL-3.0-only** (texto en [`LICENSE`](LICENSE)).

## Trabajo original en el que se basa

SnapAssist 2.0 está basado en el proyecto **window-snapping** de **Jire**,
publicado bajo **GPL-2.0-or-later**. Los archivos de este repositorio que llevan la cabecera de Jire (lista más
abajo) se consideran derivados de ese trabajo y han sido adaptados y ampliados
aquí: plantillas personalizadas, grupos de ventanas y `Super+Alt+Tab`,
colocación fiable en terminales, barra sin espera, escala por monitor, CLI
`snapassist`, migración de la configuración anterior, preferencias en español,
etc. No se ha hecho una auditoría línea por línea de qué código es de origen y
cuál es nuevo.

GPL-2.0-or-later permite redistribuir bajo los términos de la GPL versión 3
(o posterior). Por eso el conjunto se distribuye bajo GPL-3.0-only, conservando
en cada archivo derivado su cabecera original.

## Cabeceras de licencia por archivo

- Archivos derivados de upstream:
  `SPDX-License-Identifier: GPL-2.0-or-later` y
  `SPDX-FileCopyrightText: 2026 Jire` (presente en `extension/*.js`,
  `extension/stylesheet.css`, `extension/schemas/*.xml`, `install.sh`,
  `bin/snapassist`, `scripts/build.sh`, `scripts/hot-load.js`,
  `eslint.config.js`, `tests/geometry.test.js`).
- Archivos nuevos de este proyecto: `SPDX-License-Identifier: GPL-3.0-only`
  (hoy, `scripts/headless-shell.sh`).
- Archivos **sin cabecera SPDX** en este momento: `extension/confirm.js` y las
  pruebas `tests/confirm.test.js`, `tests/dragsnap.test.js`,
  `tests/layouts.test.js`, `tests/migrate.test.js`. Añadirles cabecera es una
  tarea pendiente (ver [`ROADMAP.md`](ROADMAP.md)); hasta entonces quedan
  cubiertos por la licencia del conjunto (GPL-3.0-only).

## Código histórico

El daemon Python de las versiones 1.x y del desarrollo previo a 2.0 se conserva
solo en el tag git `legacy/python-daemon`; ya no forma parte de la
distribución.
