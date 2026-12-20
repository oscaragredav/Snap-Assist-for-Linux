# Estado del proyecto

Última revisión: **2026-12-20**, rama `dev`, commit `bd6ec79`
(versión en el árbol: `2.0.0.dev0`).

Este documento describe lo que existe y lo que está verificado. Es una foto
del estado, no un plan; para el plan véase [`ROADMAP.md`](../ROADMAP.md) y
[`PLAN_EVOLUCION_1.1_A_2.0.md`](../PLAN_EVOLUCION_1.1_A_2.0.md).

## Resumen

SnapAssist es un daemon de usuario que reproduce Snap Assist de Windows en
Linux: `Super+Z` muestra layouts, coloca la ventana activa en una zona y
sugiere otras ventanas para rellenar las zonas libres. Existen dos
implementaciones que comparten configuración y reglas de dominio:

| Runtime | Estado | Sesiones | UI |
|---|---|---|---|
| **X11 directo** (`snapassist.main`) | Funcional; línea 1.1.0 | Solo X11/Xorg | Tkinter |
| **GNOME nativo** (`snapassist.gnome_main` + extensión) | Funcional en canal `test`; sin release | GNOME Shell 46, X11 y Wayland (incluido XWayland) | St/Clutter dentro de GNOME Shell |

La versión 2.0 (GNOME nativo) está **implementada de extremo a extremo en el
árbol de desarrollo, pero no liberada ni promovida a `stable`**.

## Ramas, versiones y releases

| Elemento | Situación |
|---|---|
| `main` (`9e941cf`) | Baseline X11 1.1.0. Su `snapassist/__init__.py` no define `__version__`. |
| `dev` (`bd6ec79`, también `origin/dev`) | Todo el trabajo 2.0: runtime GNOME, extensión, canales, herramientas. |
| Tags Git | **Ninguno**. Los commits `4c18176` («inicializacion v.1.1.0») y `bf11429` («v2.0.0») son solo mensajes; no hay tags `v1.1.0` ni `v2.0.0`. |
| Releases en GitHub | No verificado desde este entorno. `snapassist-channel download-release` consulta la API de releases `latest`. |
| Baseline recuperable | `77a6e66`, referenciado en el roadmap y en el manifest de release. |

Consecuencia práctica: en `dev`, `bash install.sh` (canal `stable`) **se
niega a instalar** una versión `*dev*`; hay que usar `--channel test`
(o `--promote`, reservado a una promoción aprobada).

## Qué funciona (por implementación)

### X11 (Tkinter)

- Selector de layouts con teclado (flechas, `Enter`, dígitos, keypad con y sin
  NumLock), línea «Organizando» con aplicación y ventana.
- Snap Assist con sugerencias por aplicación y atajos por letra, orden MRU,
  ventanas minimizadas y de otros escritorios.
- Grupos de ventanas con reajuste dinámico de costuras al redimensionar,
  tolerancia a tamaños mínimos y desacople por arrastre
  (véase [`SNAP_GROUPS.md`](SNAP_GROUPS.md)).
- Multi-monitor, ventanas transitorias, restauración de la geometría previa,
  transacciones con rollback si el flujo falla.
- Atajos globales mediante `pynput` (XRecord).

### GNOME nativo (canal `test`)

- Extensión GNOME Shell 46 (ESM) que exporta `org.snapassist.Shell1` por D-Bus
  de sesión, con operaciones idempotentes, snapshots, eventos con secuencia y
  confirmación asíncrona de `MoveResize`
  ([`protocol.md`](protocol.md)).
- Daemon Python (`snapassist.gnome_main`) con `NativeSnapCoordinator`,
  heartbeat de 2 s para recuperar la conexión y recarga de configuración cada
  segundo.
- UI nativa (St/Clutter): selector de layouts, selector de zona, lista de
  sugerencias, ayuda `Super+/`, overlay de zona y animación.
- Snap lateral de Mutter (`Super+←/→`) detectado por la extensión: abre las
  sugerencias para la mitad libre.
- Preferencias gráficas (libadwaita) para crear, duplicar, dividir, ordenar,
  activar y eliminar layouts, y para editar los tres atajos.
- Grupos nativos con reajuste de costuras tras redimensionar.
- Recuperación: reconexión tras recargar la extensión, restauraciones
  diferidas hasta que el runtime vuelve.

### Herramientas de operación

`snapassist-channel` (menú, `stable|test`, `status`, `download-release`),
`snapassist-status [--json]`, `snapassist-doctor`, `snapassist-manage`
(`rollback`, `migrate`, `uninstall`) e `install.sh`. Detalle en
[`ARCHITECTURE.md`](ARCHITECTURE.md#canales-instalación-y-operación).

## Verificación realizada en esta revisión

Entorno: Zorin/Ubuntu con Python 3.12.3, GNOME Shell 46.0, sesión
**Wayland**, `gjs` 1.80.2, **sin `tkinter` ni `pytest` del sistema**
(se usó un venv aislado con `pytest`, `ruff`, `python-xlib`, `pynput`, `ewmh`).

| Comprobación | Resultado |
|---|---|
| `python -m compileall -q snapassist tests` | OK |
| `ruff check snapassist tests` (reglas `E9,F63,F7,F82`) | OK |
| `pytest` sin los 5 módulos que importan `tkinter` | **137 aprobadas, 6 fallidas** (la sexta, `test_release_artifacts`, ya se corrigió: ver abajo) |
| Pruebas GJS (`gnome-extension/tests/*.test.js`) | 4 de 5 aprobadas; `introspection.test.js` exige `SNAPASSIST_DBUS_XML` (lo define la prueba Python que lo invoca) |

Los 5 módulos no ejecutados (`test_phase4/5/7/9`, `test_qa_regressions`)
importan `tkinter` y no pudieron recolectarse en este equipo.

Cinco fallos se explican por el entorno. El sexto, `test_release_artifacts`, era un defecto del repositorio: `scripts/build-release.sh` copiaba `.github` (eliminado en `bd6ec79`) y omitía `snapassist-status` y `snapassist-doctor`. Se corrigió el 2026-12-20 y la prueba pasa. Los cinco restantes:

| Prueba | Causa |
|---|---|
| `test_phase10` ×3 (instalador, aislamiento de canales, rollback/migración) | `install.sh` con runtime X11 exige `tkinter` y aquí no está instalado |
| `test_phase2::test_imports_phase2` | Falta `tkinter` |
| `test_roadmap_validator` | Ejecuta `tests/run_all.py`, que falla por lo anterior |

Instalación en la máquina de pruebas (solo lectura): canal `test`
`2.0.0.dev0`, runtime `gnome`, commit instalado `9b5d6ea`; ambos servicios
(`snapassist`, `snapassist-test`) están **inactivos** y la extensión no
aparece habilitada. No se ejecutó ninguna prueba manual sobre el escritorio.

## Puertas de validación manual (U0–U8)

El roadmap define puertas manuales por etapa. Los documentos de evidencia
(`docs/validation/*`) y `scripts/manual-gate.py` **se eliminaron en `bd6ec79`**
junto con el CI de GitHub. No hay evidencia archivada en el repositorio de
que ninguna puerta U0–U8 haya sido aprobada; deben tratarse como **pendientes**
hasta registrarlas de nuevo.

## Problemas y deudas conocidas

1. **Sin CI**: se retiró `.github/workflows/ci.yml`. Las pruebas solo se
   ejecutan localmente.
2. **Roadmap desfasado** respecto al código en lo que toca a puertas y
   validadores (actualizado en esta revisión; véase `ROADMAP.md`).
3. **Dos copias del XML D-Bus**: `protocol/` (canónica) y
   `gnome-extension/protocol/` (copia compacta). Una prueba exige que sean
   equivalentes; hay que mantenerlas sincronizadas.
4. **Nombres heredados**: la clase de la extensión se llama
   `SnapAssistTestExtension` y el servicio D-Bus `SpikeService`, aunque
   también sirven al canal `stable`.
5. **Pruebas nombradas por fase** (`test_phase1…10`) en lugar de por
   módulo; `tests/run_all.py` mantiene la lista manualmente.
6. **Reglas de `ruff` mínimas** (`E9,F63,F7,F82`): no detectan estilo ni
   imports sin uso.
7. **`scratch/`** contiene diagnósticos X11 de mantenedor; no forman parte del
   paquete.
8. **Wayland sin extensión** no es posible: el backend `WaylandBackend` es un
   stub que lanza `NotImplementedError`; Wayland solo se soporta mediante la
   extensión GNOME.
9. **KDE/KWin** y otras versiones de GNOME distintas de 46 no están
    soportadas (`metadata.json` declara solo `"46"`).

## Próximos pasos razonables

- Ejecutar la suite completa en un equipo con `python3-tk`.
- Decidir si se restablece un CI mínimo y dónde se registra la evidencia de
  las puertas manuales.
- Registrar las puertas U0–U8 que se aprueben, con commit, sesión y logs.
- Crear los tags `v1.1.0` y, cuando corresponda, `v2.0.0`.
- Mantener esta página y el `CHANGELOG.md` al día en cada cambio relevante.
