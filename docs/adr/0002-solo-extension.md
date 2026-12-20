# ADR 0002 — SnapAssist 2.0 es solo una extensión de GNOME Shell en GJS

- Estado: **aceptado** y **implementado** en `main`
- Fecha: 2026-12
- Reemplaza a: [ADR 0001](0001-gnome-mutter-spike.md)
- Plataforma de referencia: GNOME Shell 46

## Contexto

Hasta la línea 1.1 y el desarrollo previo a 2.0, SnapAssist era un **daemon
Python** de usuario (selector Tkinter para X11, y una variante para GNOME con
extensión + protocolo D-Bus versionado, canales *stable/test*, servicio systemd,
herramientas `snapassist-channel`/`status`/`doctor`). El ADR 0001 había
decidido que GJS poseyera los objetos de Mutter, el input y la presentación,
y que Python conservara layouts, selección, grupos y transacciones.

En la práctica esa división:

- obligaba a mantener **dos implementaciones** de las mismas reglas (Python y
  JS) y un protocolo entre ellas (heartbeat, reconexión, idempotencia,
  snapshots);
- hacía la instalación frágil (extensión, daemon, servicio, canales y
  rollback entre ellos);
- añadía latencia y un punto de fallo en cada arrastre, justo donde la
  respuesta debe ser inmediata (vista previa, barra de plantillas);
- dejaba fuera la integración natural con GNOME (GSettings, preferencias de
  la app Extensiones, ciclo de vida de la extensión).

Existía además un proyecto de código abierto, **window-snapping de Jire**
(GPL-2.0-or-later), que ya resolvía en GJS el arrastre a bordes, la barra de
plantillas, Snap Assist y las teclas `Super`+flechas.

## Decisión

SnapAssist 2.0 es **una única extensión de GNOME Shell 46 escrita en GJS**,
basada en window-snapping de Jire y ampliada con las funciones propias de este
proyecto (plantillas personalizadas, grupos y `Super+Alt+Tab`, colocación fiable
en terminales, barra sin espera, escala por monitor).

- Sin daemon Python, sin D-Bus propio, sin canales *stable/test*, sin servicio
  systemd.
- Configuración en **GSettings**; migración única desde el `settings.json` del
  daemon anterior.
- Una CLI ligera (`snapassist`, bash + `gsettings` + `gnome-extensions`) y un
  instalador de un comando; no forman parte de la extensión ni hablan con ella
  por D-Bus.
- Lógica independiente de Shell en módulos puros (`geometry`, `layouts`,
  `dragMath`, `confirm`) para poder probarla con `gjs`.
- Licencia del conjunto GPL-3.0-only; archivos derivados de upstream con
  cabecera GPL-2.0-or-later (ver [`../../NOTICE.md`](../../NOTICE.md)).
- Una sola rama estable, `main`. El código anterior se conserva en el tag git
  `legacy/python-daemon`.

## Alternativas consideradas

1. **Mantener daemon Python + extensión (ADR 0001).** Descartada por los
   costos de doble implementación e instalación descritos arriba.
2. **Solo daemon Python con X11/Tkinter.** Descartada: no cubre Wayland, que es
   la sesión por defecto de GNOME, ni da vista previa durante el arrastre.
3. **Reescribir desde cero en GJS.** Descartada: window-snapping ya resolvía
   gran parte del problema con licencia compatible; partir de ahí ahorra
   trabajo y riesgo.

_Alternativas reconstruidas a posteriori a partir del historial del repositorio y de la decisión tomada._

## Consecuencias

Positivas:

- Instalación y actualización triviales (un zip + una CLI), sin procesos
  residentes propios.
- Respuesta inmediata en arrastre y teclado (todo en el proceso del Shell).
- Ajustes e interfaz nativos de GNOME.
- Menos código y un solo lenguaje.

Negativas / riesgos:

- **Solo GNOME Shell**, y hoy solo la versión **46** (la API de extensiones y
  de Mutter cambia entre versiones; `compat.js` cubre las diferencias
  conocidas, pero cada versión nueva hay que probarla).
- Un error en la extensión se ejecuta dentro de `gnome-shell`: puede afectar
  a toda la sesión. De ahí la insistencia en limpieza estricta en `disable()`
  y en pruebas headless.
- Se pierde el soporte X11 sin GNOME y el selector Tkinter.
- Depender de código derivado obliga a mantener la atribución
  (`NOTICE.md`, cabeceras SPDX).
- Otros entornos (KDE, X11 sin GNOME, otros compositores) quedan como ideas
  futuras no implementadas ([`../FUTURE.md`](../FUTURE.md)).
