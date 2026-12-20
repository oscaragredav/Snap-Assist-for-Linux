# Protocolo GNOME `org.snapassist.Shell1`

La definición canónica está en `protocol/org.snapassist.Shell1.xml`. El canal
de prueba usa el bus `org.snapassist.Shell.Test` y el objeto
`/org/snapassist/Shell/Test`. La integración promovida usa
`org.snapassist.Shell` y `/org/snapassist/Shell`; el cliente selecciona el
endpoint mediante `SNAPASSIST_CHANNEL`.

## Reglas

- `GetProtocolInfo` precede a cualquier otra llamada y valida versión, interfaz
  e identificador de sesión Shell.
- Snapshots, eventos, ventanas, monitores y workspaces usan handles opacos.
- Cada evento incluye `sessionId` y una secuencia estrictamente creciente. El
  cliente ignora duplicados, eventos atrasados y sesiones ajenas.
- Las operaciones y sus señales incluyen el `sessionId` vigente y llevan un
  `operationId` globalmente único. Repetir exactamente
  la misma operación devuelve el resultado almacenado sin ejecutarla de nuevo.
- Reutilizar el ID con argumentos distintos produce `operation-id-conflict`.
- El servicio conserva como máximo 256 resultados para acotar memoria.
- Si se pierde el bus, el cliente reconecta, repite el handshake y reintenta una
  vez con el mismo ID. Esto mantiene la operación idempotente.
- Ventanas o workspaces desaparecidos producen resultados clasificados, no
  excepciones sin contrato.
- `MoveResize` se completa de forma asíncrona en GNOME Shell. La extensión
  libera maximización/mosaico, mueve al monitor de destino y espera dos
  muestras consecutivas del frame exterior con una tolerancia máxima de un
  píxel lógico. El daemon no realiza pausas ni sondeo adicional.
- El resultado de `MoveResize` incluye `status` (`confirmed`,
  `constraint-rejected`, `window-gone` o `cancelled`), las geometrías
  solicitada y observada, la restricción detectada, el número de intentos y el
  tiempo de confirmación. Solo `confirmed` se considera aceptado.
- Una restricción restaura únicamente la ventana afectada. El core conserva
  las colocaciones confirmadas, registra la zona vacía y solo crea un grupo si
  quedan al menos dos miembros.
- Las operaciones de presentación (`ShowLayouts`, `ShowSuggestions`,
  `ShowHelp`, `HidePresentation`) conservan `flowId`; `UiAction` incluye sesión
  y secuencia.
- `ConfigureShortcuts` recibe siempre las tres acciones públicas y aplica la
  actualización solo después de validar el conjunto completo.

## Eventos, acciones y capacidades

`PlatformEvent` transporta `kind` (`active-window-changed`, `window-opened`,
`window-closed`, `window-changed`, `window-dragged`, `window-resized`,
`window-snapped`, `monitors-changed`, `workspace-changed`) con `sessionId`,
`sequence`, ventana opcional y `payload`. `window-snapped` incluye
`{"side": "left" | "right"}` cuando Mutter coloca una ventana en una mitad
(`Super+←/→`) por una acción del usuario; las colocaciones pedidas por
SnapAssist no la emiten. El cliente añade localmente `runtime-disconnected` y
`runtime-reconnected`.

`UiAction` lleva `flowId`, `action` (`layout-selected`, `suggestion-selected`,
`cancel`, `shortcut-invoked`, …) y `value`, con su propia secuencia. Los
atajos globales llegan como `shortcut-invoked` con el nombre de la acción
(`layout_menu`, `snap_groups`, `help`).

`GetProtocolInfo` anuncia `protocolVersion` (actualmente `1`),
`minimumClientVersion`, `sessionId` y las capacidades candidatas; el cliente
conserva solo las que reconoce.

El daemon sondea la conexión cada 2 s (`ensure_connected`: handshake +
snapshot, sin mutar ventanas) para recuperarse tras recargar la extensión.

El XML canónico es `protocol/org.snapassist.Shell1.xml`; la extensión carga
una copia con formato compacto en `gnome-extension/protocol/`, que debe seguir
siendo equivalente (lo verifica `tests/test_gnome_extension.py`). Arquitectura
completa en [`ARCHITECTURE.md`](ARCHITECTURE.md).

## Smoke read-only

Con la extensión experimental habilitada:

```bash
python3 scripts/check-gnome-protocol.py --json
python3 -m snapassist.health --timeout 3
snapassist-doctor
```

Todos ejecutan solo handshake y snapshot. No mueven ventanas.
