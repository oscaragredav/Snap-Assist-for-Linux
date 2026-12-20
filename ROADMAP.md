# Hoja de ruta

Estado verificado al detalle en [`docs/STATUS.md`](docs/STATUS.md). Ideas sin
compromiso en [`docs/FUTURE.md`](docs/FUTURE.md).

## Hecho

- Reescritura de SnapAssist como **única extensión de GNOME Shell 46 en GJS**
  ([ADR 0002](docs/adr/0002-solo-extension.md)), basada en window-snapping de
  Jire, con atribución en [`NOTICE.md`](NOTICE.md) y conjunto GPL-3.0-only.
- Arrastre a bordes/esquinas con vista previa, barra de plantillas sin espera,
  Snap Assist con miniaturas en vivo, `Super`+flechas, `Super+Z`.
- Plantillas integradas y personalizadas, orden y ocultación, editor visual.
- Grupos de ventanas y `Super+Alt+Tab`.
- Colocación fiable en terminales (confirmación con retícula/tamaño mínimo).
- Multi-monitor y escala por monitor.
- Preferencias (General, Plantillas, Atajos) y esquema GSettings.
- Migración única desde el `settings.json` del daemon.
- CLI `snapassist`, instalador de un comando y construcción reproducible.
- Pruebas `gjs` y harness headless aislado ([`docs/TESTING.md`](docs/TESTING.md)).
- Documentación reescrita en español.

## Próximo

1. **Publicar la release v2.0.0**: ejecutar `bash scripts/build.sh`, crear el
   tag `v2.0.0` y publicar en GitHub los activos
   `snapassist@oscaragredav.shell-extension.zip` y `snapassist-cli.tar.gz`.
2. **Verificar la instalación real por `curl`** con la release ya publicada.
3. **Probar en sesión real**: lo listado como no verificado en
   [`docs/STATUS.md`](docs/STATUS.md) (Esc/botón en arrastres, `resize.js`,
   otras terminales, uso prolongado).
4. **Escala fraccional**: probar en pantallas reales (125 %/150 %) y corregir.
5. **Linters**: ejecutar `eslint` y `shellcheck` y corregir lo que reporten.
6. **Más versiones de GNOME (47–51)**: `compat.js` ya contempla diferencias
   conocidas; cada versión se añade a `metadata.json` solo **después de
   probarla**.

## Más adelante (ideas, sin compromiso)

- **X11**: verificar la extensión en sesiones X11 de GNOME.
- **KDE/Plasma** y **otros compositores**: ver [`docs/FUTURE.md`](docs/FUTURE.md).
  El código del daemon anterior está en el tag `legacy/python-daemon`.
