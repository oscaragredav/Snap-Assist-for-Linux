# SnapAssist para Linux

SnapAssist ayuda a ordenar las ventanas abiertas en tu pantalla. Al pulsar
`Super+Z`, muestra varios diseños y permite colocar una ventana en una mitad,
un tercio u otra zona de la pantalla. Después propone otras aplicaciones para
rellenar los espacios libres, de forma parecida a Snap Assist de Windows.

No necesitas saber programar para instalarlo ni para usarlo.

> **Importante:** la versión estable **1.1.0** funciona en sesiones **X11
> (Xorg)** de Zorin OS, Ubuntu y distribuciones similares. El soporte de
> **Wayland** existe solo en la versión de desarrollo **2.0.0.dev0**, que se
> instala en el canal de prueba y requiere **GNOME Shell 46**.

Se distribuye bajo GPL-3.0-only. Para saber qué está implementado y qué está
verificado, consulta [docs/STATUS.md](docs/STATUS.md).

## Estado de las versiones

| Versión | Dónde está | Sesiones | Estado |
|---|---|---|---|
| **1.1.0** | rama `main` | X11/Xorg | Estable |
| **2.0.0.dev0** | rama `dev` | GNOME Shell 46 en X11 y Wayland (y X11 directo) | En desarrollo; se instala solo en el canal `test` |

Si descargas la rama `dev`, `bash install.sh` sin opciones se **niega** a
sobrescribir la instalación estable con una versión de desarrollo: usa
`bash install.sh --channel test` (véase más abajo).

## Qué puedes hacer

- Elegir visualmente cómo dividir la pantalla.
- Colocar varias ventanas con el teclado, sin arrastrarlas una por una.
- Ver qué aplicación estás organizando antes de elegir su posición.
- Completar los espacios con sugerencias fáciles de identificar, como
  `Mozilla Firefox - Wikipedia` o `Archivos - Descargas`.
- Usar ventanas de otros escritorios o que estén minimizadas (X11).
- Ordenar las sugerencias por uso reciente.
- Recuperar el tamaño anterior de una ventana al separarla de su zona.
- Volver a mostrar juntas las ventanas de un mismo grupo.
- Trabajar con más de un monitor.
- *(2.0, GNOME)* Completar con sugerencias el snap lateral nativo
  (`Super+←` / `Super+→`), personalizar layouts y atajos con un editor gráfico y
  usar Wayland.

## Requisitos

- Una distribución Linux basada en Ubuntu, como Zorin OS o Ubuntu.
- Una sesión gráfica X11/Xorg.
- Python 3.11 o posterior.
- Una cuenta con permiso para instalar paquetes mediante `sudo`.
- Conexión a Internet durante la instalación.

Si no sabes si usas X11, abre una terminal y ejecuta:

```bash
echo $XDG_SESSION_TYPE
```

El resultado debe ser `x11`. Si aparece `wayland`, cierra la sesión y, en la
pantalla de acceso, selecciona una opción que incluya **Xorg** o **X11** antes
de volver a entrar.

## Instalación

Abre una terminal, copia estas instrucciones y ejecútalas una línea a la vez:

```bash
sudo apt update
sudo apt install git python3 python3-venv python3-tk libnotify-bin
git clone https://github.com/oscaragredav/Snap-Assist-for-Linux.git
cd Snap-Assist-for-Linux
bash install.sh
```

Cuando aparezca `Estado: estable activo.`, la instalación habrá terminado. Puedes cerrar
la terminal: SnapAssist queda funcionando en segundo plano y se inicia
automáticamente al entrar en tu sesión.

Si ya lo tenías instalado y descargaste una versión nueva, ejecuta otra vez
`bash install.sh` desde la carpeta del proyecto para actualizarlo.

### Probar una versión sin reemplazar la estable

La instalación de pruebas usa código, configuración, logs y servicio separados:

```bash
bash install.sh --channel test
snapassist-channel test
```

Al activar `test`, SnapAssist detiene el canal estable para evitar que dos
procesos registren los mismos atajos o manipulen las mismas ventanas. Para
volver a la instalación estable:

```bash
snapassist-channel stable
```

Consulta ambos estados con `snapassist-channel status` (o `snapassist-status`,
que además admite `--json`). Ejecutado sin argumentos, `snapassist-channel`
abre un menú para activar un canal, instalar desde una carpeta local, descargar
la última release de GitHub (`snapassist-channel download-release stable|test`)
o lanzar el diagnóstico. Si el canal solicitado
no puede arrancar, el selector intenta restaurar el servicio y la extensión
que estaban activos. En runtime GNOME solo confirma el cambio después de un
handshake y snapshot D-Bus de solo lectura.

En GNOME, el canal de prueba instala además la extensión experimental y usa el
runtime nativo tanto en X11 como en Wayland. Actívala una vez y abre sus
preferencias con:

```bash
gnome-extensions enable snapassist-test@oscaragredav
gnome-extensions prefs snapassist-test@oscaragredav
```

Desde Preferencias puedes crear, duplicar, ordenar, activar y editar layouts,
además de cambiar los tres atajos. Los cambios se aplican automáticamente en
pocos segundos, sin reiniciar el servicio (si el archivo contiene errores, se
conserva la configuración anterior y aparece un aviso). Estas funciones
experimentales no cambian el soporte declarado de la versión estable 1.1.0,
que continúa siendo solo X11.

Para comprobar que todo está en orden usa el diagnóstico de solo lectura:

```bash
snapassist-doctor
```

## Cómo se usa

1. Haz clic en la ventana que quieres organizar.
2. Pulsa `Super+Z`. La tecla `Super` suele tener el logotipo de Windows.
3. Comprueba la línea **Organizando**, que indica la aplicación y la ventana
   seleccionadas.
4. Elige un diseño con `←` y `→`, y pulsa `Enter`. También puedes pulsar el
   número mostrado junto al diseño.
5. Elige la posición con las flechas y `Enter`, o con el número de la zona.
6. Para cada espacio restante, selecciona una aplicación de la lista. Usa
   `↑`/`↓` y `Enter`, o pulsa la letra que aparece a su izquierda.

Pulsa `Esc` cuando quieras cerrar el selector sin añadir más ventanas. Las que
ya hayas colocado conservarán su posición.

### Atajos

| Atajo | Acción |
|---|---|
| `Super+Z` | Abrir o cerrar el selector de diseños |
| `Super+Alt+Tab` | Traer al frente el último grupo de ventanas |
| `Super+/` | Mostrar ayuda y comprobar si SnapAssist está activo |
| `Esc` | Volver atrás o cerrar el selector |

## Redimensión y desacople en grupos de ventanas (Snap Groups)

Detalles técnicos en [docs/SNAP_GROUPS.md](docs/SNAP_GROUPS.md).

- **Reajuste dinámico de grupo:** Al tener un grupo de ventanas acopladas (por ejemplo, dos ventanas al 50%:50%) y redimensionar una de ellas (arrastrando su borde a 66%), las ventanas restantes del grupo se acomodan automáticamente (por ejemplo, al 34%) para llenar de forma continua el espacio de trabajo.
- **Tolerancia a tamaños mínimos:** Si una aplicación impone un tamaño mínimo y no puede reducirse tanto como exige la nueva partición, se reduce lo máximo posible manteniéndose dentro del grupo. Al traer esa ventana al primer plano (haciendo clic o enfocándola), se visualiza ocupando todo el espacio requerido sin romper la pertenencia al grupo.
- **Desacoplar por arrastre:** Arrastrar una ventana desde su barra de título fuera de su zona asignada la desacopla del grupo y recupera el tamaño y la posición flotante que tenía antes.

## Solución de problemas

### `Super+Z` no muestra nada

Comprueba que el servicio esté activo:

```bash
systemctl --user status snapassist
```

Si aparece detenido, reinícialo:

```bash
systemctl --user restart snapassist
```

También puedes pulsar `Super+/` para ver un aviso con el estado. Si usas la
versión estable y tu sesión es Wayland, cambia a X11/Xorg como se explica en
la sección de requisitos. Con el canal `test` en GNOME, ejecuta
`snapassist-doctor` y revisa que la extensión esté habilitada
(`gnome-extensions list --enabled`).

### El instalador muestra un error

Lee el último mensaje de la terminal: normalmente indicará si falta un paquete,
si la sesión no es X11 o si el servicio no pudo arrancar. Para consultar sus
mensajes recientes usa:

```bash
journalctl --user -u snapassist -n 30 --no-pager
```

Después de corregir el problema puedes repetir `bash install.sh` sin desinstalar
nada primero.

### Una aplicación no encaja exactamente

Algunas aplicaciones imponen un tamaño mínimo. SnapAssist intentará mantenerlas
visibles y centradas, aunque no puedan ocupar exactamente una zona pequeña.

## Desinstalación

Abre una terminal y ejecuta:

```bash
snapassist-manage uninstall stable
```

La configuración se conserva. Añade `--purge-config` si también deseas
eliminarla. Para desinstalar solamente la versión de prueba usa
`snapassist-manage uninstall test`.

Esto detiene SnapAssist, elimina su inicio automático y borra sus archivos y
configuración. La carpeta que descargaste con `git clone` no se elimina; puedes
borrarla desde el administrador de archivos si ya no la necesitas.

## Privacidad

SnapAssist funciona localmente en tu equipo. Lee los nombres y la posición de
las ventanas para mostrarlas y organizarlas; no necesita una cuenta ni envía
esa información a un servicio en línea.

## Limitaciones conocidas

- La versión estable 1.1.0 no soporta Wayland; el canal experimental 2.x lo
  implementa mediante GNOME Shell 46. No se soportan otras versiones de GNOME
  ni KDE/KWin.
- Algunas aplicaciones pueden ajustar ligeramente el tamaño solicitado.
- Los atajos pueden entrar en conflicto con combinaciones ya reservadas por el
  escritorio u otra aplicación.

## Ayuda y colaboración

Si encuentras un problema o quieres proponer una mejora, abre un *issue* en el
[repositorio de SnapAssist](https://github.com/oscaragredav/Snap-Assist-for-Linux/issues)
e incluye tu distribución de Linux, si usas X11 y qué ocurrió.

Los diagnósticos de `scratch/` son herramientas para mantenedores y no forman
parte del paquete instalado. Consulta [CONTRIBUTING.md](CONTRIBUTING.md) para
ejecutar las comprobaciones de desarrollo.

## Documentación

| Documento | Contenido |
|---|---|
| [docs/STATUS.md](docs/STATUS.md) | Estado actual, verificación y problemas conocidos |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Arquitectura, hilos, flujos y canales |
| [docs/CODE_MAP.md](docs/CODE_MAP.md) | Qué hace cada archivo |
| [docs/configuration.md](docs/configuration.md) | Configuración de layouts y atajos |
| [docs/protocol.md](docs/protocol.md) | Protocolo D-Bus con GNOME Shell |
| [docs/SNAP_GROUPS.md](docs/SNAP_GROUPS.md) | Snap Groups y reajuste dinámico |
| [docs/release.md](docs/release.md) | Construcción, actualización y rollback |
| [ROADMAP.md](ROADMAP.md) · [PLAN_EVOLUCION_1.1_A_2.0.md](PLAN_EVOLUCION_1.1_A_2.0.md) | Plan y puertas de validación |
| [CHANGELOG.md](CHANGELOG.md) | Historial de cambios |
