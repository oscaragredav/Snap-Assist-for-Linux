# Arquitectura

Este documento describe cómo está construido SnapAssist en el árbol `dev`
(`2.0.0.dev0`). Para la ubicación de cada archivo véase
[`CODE_MAP.md`](CODE_MAP.md); para lo que está verificado,
[`STATUS.md`](STATUS.md).

## Principios

Las decisiones vienen de [`PLAN_EVOLUCION_1.1_A_2.0.md`](../PLAN_EVOLUCION_1.1_A_2.0.md)
y del [ADR 0001](adr/0001-gnome-mutter-spike.md):

- **Dos runtimes, un dominio.** Layouts, configuración, selección de zonas,
  grupos y transacciones se mantienen en Python. La plataforma (X11 o GNOME)
  solo aporta ventanas, eventos, atajos y presentación.
- **Handles opacos.** El core 2.x nunca interpreta IDs nativos de X11 o Mutter
  (`mutter:<id>`, `monitor:<n>`, `workspace:<n>`).
- **Un único dueño del estado.** `State` / `NativeState` pertenecen a un solo
  hilo (`bind_to_current_thread`); no se usan locks. Cruzar de hilo requiere
  una cola.
- **Coordenadas lógicas.** `LogicalRect` usa píxeles lógicos; cada monitor
  expone geometría, área de trabajo y escala.
- **Operaciones idempotentes e identificadas** entre el daemon y GNOME Shell.
- **Fallar sin dejar residuos:** cada flujo guarda un snapshot del estado y
  revierte si una operación se rechaza de forma no recuperable.

## Vista general

```
                    ┌────────────────────────── Sesión de usuario (systemd --user) ─────────────────────────┐
                    │                                                                                         │
 Runtime X11        │  snapassist.main ──► Daemon (select X11 + colas) ──► SnapFlow ──► SnapEngine/GroupManager│
 (1.1.0 y           │        │                 ▲                │              │                  │          │
  diagnóstico)      │   HotkeyManager      pointer/UI queues    UIManager     LayoutEngine     X11Backend     │
                    │   (pynput/XRecord)                      (Tkinter, hilo)                  (python-xlib)  │
                    │                                                                                         │
 Runtime GNOME      │  snapassist.gnome_main ──► NativeSnapCoordinator ──► PlatformRuntime                    │
 (2.x)              │        │  (GLib.MainLoop)        │  (reglas neutrales)   ├ WindowController            │
                    │        │                         │                       ├ PresentationPort            │
                    │   GnomeProtocolClient ◄──────────┘                       ├ ShortcutProvider            │
                    │        │  JSON sobre D-Bus                               └ EventSource                 │
                    └────────┼────────────────────────────────────────────────────────────────────────────────┘
                             ▼
              org.snapassist.Shell1  (bus de sesión)
                             ▲
        ┌────────────────────┴──────────── GNOME Shell 46 (Mutter) ────────────────────────┐
        │ extension.js: SpikeService (D-Bus) · SnapshotProvider · OperationStore             │
        │ MoveResize con confirmación · eventos · keybindings · NativePresentation (St)      │
        │ prefs.js: editor gráfico de layouts y atajos (libadwaita)                          │
        └─────────────────────────────────────────────────────────────────────────────────────┘
```

`snapassist.main` elige el backend por `XDG_SESSION_TYPE`; `WaylandBackend`
es un stub que lanza `NotImplementedError`, por lo que **Wayland solo funciona
mediante el runtime GNOME**.

## Capas del paquete `snapassist`

| Capa | Paquete | Responsabilidad | Depende de |
|---|---|---|---|
| Dominio y configuración | `config`, `settings`, `layout/` | Tipos base, layouts predeterminados, validación y edición de `settings.json`, cálculo de zonas y reajuste de costuras | nada de plataforma |
| Contratos | `runtime/contracts.py` | Snapshots inmutables y puertos `Protocol`; sin X11/Mutter/GJS/Tkinter | dominio |
| Cliente de protocolo | `runtime/gnome_client.py` | Handshake, sesión Shell, secuencias, reconexión, parseo JSON | contratos |
| Core 2.x | `core/native_coordinator.py`, `core/native_state.py` | Flujo layout → zona → sugerencias, grupos, MRU, rollback | contratos |
| Adaptadores | `adapters/` | Traducen el protocolo GNOME (`gnome_runtime`, `gnome_dbus`) y el backend X11 heredado (`x11_runtime`) a los puertos | contratos, transporte |
| Runtime X11 heredado | `main`, `core/daemon`, `core/hotkeys`, `core/state`, `snap/`, `ui/`, `wm/` | Daemon X11 completo con Tkinter | python-xlib, pynput, tkinter |
| Entrypoints | `main`, `gnome_main`, `health`, `wait_for_x11` | Wiring, logging, señales, health-check | todo lo anterior |

Una prueba (`test_runtime_contracts`) exige que el paquete `runtime/` no importe `Xlib`, `pynput`, `tkinter` ni `gi`; `native_coordinator` y `native_state` solo dependen de esos contratos por convención de diseño.

## Runtime GNOME (2.x)

### Daemon (`gnome_main.py`)

Proceso de usuario con Python **del sistema** (`/usr/bin/python3`; requiere
`python3-dbus` y `python3-gi`). Un único `GLib.MainLoop` atiende:

- las señales D-Bus (`PlatformEvent`, `OperationCompleted`, `UiAction`),
- un **heartbeat de 2 s** (`ensure_connected`) que reconecta si la extensión
  desaparece o se recarga,
- una **recarga de configuración cada 1 s** (compara `mtime` de
  `settings.json`; si es válido, actualiza atajos y layouts y notifica),
- `SIGTERM`/`SIGINT` para un apagado ordenado.

Al arrancar hace el handshake, registra los tres atajos con
`ConfigureShortcuts` (si GNOME rechaza el conjunto, el daemon termina con
error) y se suscribe a las acciones de UI.

### Coordinador (`NativeSnapCoordinator`)

Máquina de estados con fases `idle → layout → zone → suggestion`, identificada
por un `flow_id` incremental; las acciones de UI con otro `flow_id` se
descartan.

1. **Atajo `layout_menu`** → `start()`: toma un snapshot, resuelve la ventana
   activa (si es un diálogo usa su ventana padre), comprueba elegibilidad y
   área de trabajo, guarda un snapshot del estado y pide `ShowLayouts`.
2. **`layout-selected`** → calcula las zonas sobre el `work_area` del monitor y
   muestra las zonas del layout.
3. **Zona elegida** → mueve la ventana activa (`MoveResize` confirmado),
   ajusta a tamaños mínimos y pasa a sugerencias.
4. **Sugerencias** (`ShowSuggestions`): candidatas elegibles del escritorio
   activo, no ya colocadas ni rechazadas, **ordenadas por MRU**. Una zona sin
   candidatas se registra como vacía y se continúa con la siguiente.
5. **Fin / `Esc`** (`cancel`): oculta la presentación; si hay ventanas
   colocadas, confirma un `NativeSnapGroup` (solo con ≥ 2 miembros) y lo trae
   al frente.
6. **Rechazo por restricción** (`constraint-rejected`, p. ej. mínimo de la
   aplicación): se restaura solo esa ventana, se anota la zona vacía y el
   flujo sigue. Cualquier otro error revierte todo el flujo al snapshot previo.

Reacciones a eventos de plataforma:

| Evento | Efecto |
|---|---|
| `active-window-changed` | actualiza el orden MRU |
| `window-snapped` (snap lateral de Mutter, `Super+←/→`) | abre sugerencias para la otra mitad |
| `window-dragged` | desacopla la ventana donde el usuario la soltó (no la teletransporta) |
| `window-resized` | reajusta el grupo (`_adjust_native_group_for_resize`) o desacopla |
| `window-closed` | cancela el flujo si era la activa; olvida la ventana |
| `monitors-changed` | cancela el flujo y descarta grupos de monitores ausentes |
| `runtime-disconnected` / `runtime-reconnected` | revierte con restauraciones diferidas / las reintenta |

### Estado (`NativeState`)

Memoria únicamente (no se persiste): geometrías y maximización previas,
pertenencia a zonas y grupos. Ofrece `snapshot()`/`restore()` para rollback y
verifica la afinidad de hilo.

### Protocolo y transporte

`GnomeProtocolClient` implementa el contrato descrito en
[`protocol.md`](protocol.md): valida versión, sesión Shell y secuencias,
ignora duplicados/atrasados, y ante `ProtocolDisconnected` reconecta, repite
el handshake y reintenta **una vez** con el mismo `operationId`.
`GnomeDbusTransport` es una capa fina sobre `dbus-python` y lanza
`DbusUnavailable` si no hay bus o extensión. `snapassist.health` y
`scripts/check-gnome-protocol.py` usan solo handshake + snapshot (sin mover
ventanas).

### Extensión GNOME Shell

- `extension.js`: clase `SnapAssistTestExtension` (nombre histórico) y
  `SpikeService`. Exporta el objeto D-Bus, registra keybindings desde el
  esquema GSettings, conecta señales de `global.display`, `layoutManager`,
  workspaces y de cada ventana, y limpia todo en `disable()` (señales, atajos,
  actores, nombre D-Bus).
- `lib/protocol.js`: versión, endpoints por canal, capacidades y
  conversión de atajos a aceleradores GNOME.
- `lib/snapshot.js`: `SnapshotProvider` (ventanas, monitores, work areas,
  escala, límites de tamaño, mosaico).
- `lib/operation-store.js`: caché de 256 resultados para idempotencia y
  detección de conflictos de `operationId`.
- `lib/move-resize-confirmation.js`: máquina pura de confirmación
  (dos muestras consecutivas del frame exterior, tolerancia de 1 px,
  reintentos, coincidencia por retícula para terminales).
- `lib/native-presentation.js`: selector de layouts, de zonas y de
  sugerencias, ayuda y overlay (St/Clutter), con navegación por teclado,
  clic fuera para cancelar y scroll.
- `lib/settings-document.js` + `prefs.js`: modelo puro del documento de
  configuración y editor gráfico; el modelo duplica en JS las reglas de
  `settings.py` (el modelo JS se prueba con `tests/settings-document.test.js`;
  no hay una prueba automática de paridad entre ambas implementaciones).
- **Canales**: el canal se lee de `metadata.json` (`snapassist-channel`) y fija
  el bus (`org.snapassist.Shell[.Test]`), el objeto D-Bus y la ruta de
  configuración. El instalador transforma la extensión de `test` en la de
  `stable` (UUID, esquema GSettings, ruta).

## Runtime X11 (heredado, 1.1.0)

Tres tipos de hilos:

| Hilo | Contenido |
|---|---|
| Principal (daemon) | `Daemon.run()`: `select` sobre el socket X11 y un pipe de despertar; procesa `PropertyNotify`, `Map/Unmap/Destroy/Configure`, RandR, y vacía las colas de UI, puntero y control. **Es el dueño de `State`.** |
| UI | `UIManager` ejecuta Tkinter; recibe comandos por cola y devuelve respuestas con su `flow_id` por `ui_callback_queue`. |
| Listeners `pynput` | `HotkeyManager` (XRecord) coloca atajos y clics/movimientos del puntero en colas `WakeableQueue`. El seguimiento del puntero solo se activa mientras haya ventanas acopladas. |

Flujo: `Super+Z` → `SnapFlow.trigger()` → `UIManager` muestra `LayoutMenu` →
selección (`confirm_selection`) → `SnapEngine.snap_window_to_zone` con
`AnimationEngine` (60 fps, 200 ms) → fase Snap Assist (`SnapAssistMenu`) para
cada zona libre → `GroupManager.create_group`. Toda la transición es una
transacción (`_begin_transaction`/`_rollback_transaction`).

`X11Backend` implementa la interfaz abstracta `WindowManager` con EWMH
(`_NET_*`), resuelve nombres de aplicación vía `.desktop` y
`StartupWMClass` (`DesktopEntryResolver`) y reconcilia geometrías que la
aplicación ajusta. `X11WindowController` adapta este backend a los
contratos neutrales para comparar con GNOME.

## Configuración

`settings.json` versionado (`version: 1`) en
`~/.config/snapassist[-test]/`. `RuntimeSettings.load()` devuelve defaults si
el archivo falta o es inválido (conservándolo y reportando `error`);
`SettingsEditor` aplica operaciones puras y valida antes de guardar. Reglas y
formato en [`configuration.md`](configuration.md). Los dos runtimes leen la
misma configuración; solo GNOME la recarga en caliente.

## Canales, instalación y operación

| Canal | Servicio | Código | Config | Logs |
|---|---|---|---|---|
| `stable` | `snapassist.service` | `~/.local/share/snapassist` | `~/.config/snapassist` | `…/snapassist/logs` |
| `test` | `snapassist-test.service` | `~/.local/share/snapassist-test` | `~/.config/snapassist-test` | `…/snapassist-test/logs` |

- Las unidades `Conflicts=` entre sí: **nunca corren a la vez**.
- `install.sh` es idempotente, copia el paquete, renderiza la unidad desde
  `snapassist.service`, instala los comandos en `~/.local/bin`, la extensión
  (canal `test` o runtime GNOME), crea un `install-manifest` y, antes de
  sobrescribir, guarda una copia en `~/.local/share/snapassist-backups/<canal>/`.
- Elige runtime `gnome` automáticamente en canal `test` (y en `stable` de
  versión 2.x) cuando la sesión es Wayland o GNOME; si no, `x11` con un venv
  propio. Rechaza instalar versiones `dev/a/b/rc` en `stable` sin `--promote`.
- `snapassist-channel stable|test` apaga el otro canal y su extensión, activa el
  elegido y, en GNOME, exige un health-check D-Bus; si falla, revierte al
  estado anterior.
- `snapassist-status`, `snapassist-doctor` (solo lectura), `snapassist-manage`
  (`rollback`, `migrate`, `uninstall`) completan la operación.
- `scripts/build-release.sh` genera un bundle reproducible (wheel, fuente,
  extensiones, manifest, `SHA256SUMS`); ver [`release.md`](release.md).

## Pruebas

| Nivel | Dónde | Qué cubre |
|---|---|---|
| Unitarias del core | `test_native_*`, `test_settings`, `test_runtime_contracts` | Reglas, estado, configuración, contratos inmutables |
| Contrato/Protocolo | `test_gnome_protocol_client`, `test_gnome_dbus_adapter`, `test_gnome_runtime_adapters`, `test_wayland_geometry_contract` | Cliente, adaptadores, geometría confirmada |
| Extensión | `test_gnome_extension` + `gnome-extension/tests/*.test.js` (GJS) | Metadata, esquema, limpieza, módulos puros, XML |
| X11 heredado | `test_phase1…10`, `test_qa_regressions`, `test_geometry_reconciliation`, `test_x11_runtime_adapter` | Daemon, UI, grupos, transacciones, instalador |
| Sistema | `test_gnome_nested_smoke` / `scripts/run-gnome-nested-smoke.sh`, `scripts/run-soak.py`, `tests/measure_idle.py` | GNOME 46 headless, estrés del cliente IPC, consumo en reposo |

Las pruebas que requieren compositor real son manuales. Instrucciones de
ejecución en [`CONTRIBUTING.md`](../CONTRIBUTING.md).
