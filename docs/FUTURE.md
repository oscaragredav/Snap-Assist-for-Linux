# Ideas futuras

> **Nada de este documento está implementado.** Son direcciones posibles, sin
> compromiso ni fechas. Lo que sí está planificado vive en
> [`../ROADMAP.md`](../ROADMAP.md).

SnapAssist 2.0 es solo una extensión de GNOME Shell 46 en GJS
([ADR 0002](adr/0002-solo-extension.md)). Cualquier otro entorno exigiría
trabajo nuevo.

## KDE / Plasma

Idea: un equivalente para KWin. Los conceptos del dominio (zonas en fracciones,
plantillas con ids, grupos, confirmación de colocación) son independientes de
Mutter, pero hoy viven dentro de módulos de GJS que dependen de la API de
Mutter/Shell en el mismo archivo. Un posible camino sería un *script* o efecto
de KWin (JavaScript/QML) que reutilice las ideas, no el código. No hay
prototipo.

## X11

La extensión se ha probado solo en Wayland. En X11, GNOME Shell carga la misma
extensión; faltaría verificar el arrastre, la recarga (`Alt+F2` → `r`) y el
manejo de terminales. El antiguo daemon tenía un selector Tkinter para X11
sin GNOME; **ese camino se abandonó** en 2.0.

## Otros compositores

Sway/Hyprland/wlroots y otros gestores no ofrecen extensiones en proceso como
GNOME Shell; requerirían un programa externo o un plugin por compositor.
Sería un proyecto aparte.

## Código del daemon anterior

El daemon Python (X11 con Tkinter, runtime GNOME por D-Bus, canales
stable/test, `snapassist-channel`, `snapassist-doctor`, etc.) está en el tag git
**`legacy/python-daemon`**:

```bash
git show legacy/python-daemon --stat
git worktree add ../snapassist-legacy legacy/python-daemon
```

Cualquier retorno a una arquitectura con proceso externo debería justificarse
frente a las razones del [ADR 0002](adr/0002-solo-extension.md).
