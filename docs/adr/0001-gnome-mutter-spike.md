> **HISTÓRICO — reemplazado por [ADR 0002](0002-solo-extension.md).**
> Este ADR describe la arquitectura de transición (extensión GJS + daemon
> Python por D-Bus, UUID y bus de prueba `snapassist-test`) que ya no existe en
> SnapAssist 2.0. Se conserva solo como registro de la decisión de entonces; el
> código correspondiente está en el tag git `legacy/python-daemon`.

# ADR 0001 — Integración GNOME/Mutter para SnapAssist 2.0

- Estado: propuesto; **implementado** en el árbol `dev` (2.0.0.dev0), pero la puerta U2 no tiene evidencia archivada
- Fecha: 2026-08-12
- Plataforma de referencia: Zorin OS 18.1, GNOME Shell 46

## Decisión

La integración principal de SnapAssist 2.0 será una extensión GNOME Shell ESM.
GJS poseerá objetos Mutter, eventos, input, overlay y presentación. Python
conservará layouts, selección, grupos y transacciones. La comunicación usará un
protocolo D-Bus versionado y handles opacos.

El spike usa exclusivamente:

- UUID `snapassist-test@oscaragredav`.
- Bus `org.snapassist.Shell.Test`.
- Objeto `/org/snapassist/Shell/Test`.
- Interfaz inicial `org.snapassist.Shell1`.

La identidad pública estable (`org.snapassist.Shell`, UUID
`snapassist@oscaragredav`) no se utilizará hasta la promoción de un release. El
instalador ya sabe derivarla del canal `test`, pero está bloqueada para
versiones de desarrollo.

## Actualización (2026-12-20)

La decisión se ejecutó: existen la extensión GNOME 46, el protocolo
versionado, el cliente y el core neutral en Python, y la UI nativa. El ADR
sigue formalmente pendiente de U2; los documentos de validación
(`docs/validation/`) se retiraron en `bd6ec79`, por lo que la matriz de
capacidades × sesión (X11, Wayland, XWayland) debe volver a documentarse antes
de aceptarlo. Ver [`../STATUS.md`](../STATUS.md).

## Condiciones para aceptar

La puerta U2 debe demostrar en GNOME X11, Wayland y XWayland todas las
capacidades esenciales de la matriz. Una capacidad ausente debe provocar una
redefinición explícita del contrato antes de comenzar alpha.2.

## Consecuencias

- El core no podrá almacenar ni interpretar IDs nativos de X11 o Mutter.
- La extensión debe retirar señales, atajos, actores y nombres D-Bus al
  deshabilitarse.
- Tkinter y el backend X11 directo se mantienen durante la migración y como
  referencia de paridad, pero no serán la UI principal de 2.0.
