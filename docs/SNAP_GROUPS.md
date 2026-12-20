# Especificación y Guía de Snap Groups y Reajuste Dinámico

Este documento detalla la arquitectura, el modelo matemático de costuras (seams),
el comportamiento de redimensión continua, el tratamiento de tamaños mínimos y la
resolución de conflictos de experiencia de usuario (UX) para los **Snap Groups** en SnapAssist.

---

## 1. Concepto de Snap Groups

Un **Snap Group** es una agrupación lógica y visual de dos o más ventanas que fueron
acopladas de forma coordinada a las zonas de una plantilla de distribución (*Layout Template*)
dentro del área de trabajo (*work area*) de un monitor.

### Principios Fundamentales
1. **Pertenencia exclusiva:** Cada ventana pertenece a lo sumo a un grupo activo.
2. **Sincronización de bordes (Costuras continuas):** Los límites compartidos entre ventanas
   adyacentes actúan como divisores interactivos. Modificar el tamaño de una ventana ajusta
   automáticamente a sus compañeras para preservar la cobertura del espacio de trabajo.
3. **Persistencia y tolerancia:** Una ventana que no puede reducirse completamente debido a sus
   restricciones de tamaño mínimo (`min_size` / `WM_NORMAL_HINTS`) **no es expulsada del grupo**.
   Se reduce hasta su límite permitido y, cuando el usuario la enfoca (primer plano), se despliega
   ocupando todo el espacio que necesita.

---

## 2. Algoritmo de Ajuste Dinámico de Zonas (`adjust_layout_for_zone_resize`)

Cuando una ventana miembro $k$ en la zona $k$ cambia su geometría a un nuevo rectángulo
absoluto $R_k = (x_k, y_k, w_k, h_k)$, el motor `LayoutEngine` recalcula todas las zonas
del layout mediante el siguiente procedimiento:

### 2.1 Normalización y Clamping
1. El rectángulo modificado se limita estrictamente dentro del área de trabajo del monitor:
   $$\text{clamped\_w} = \max(1, \min(w_k, W_{\text{total}}))$$
   $$\text{clamped\_h} = \max(1, \min(h_k, H_{\text{total}}))$$
   $$\text{clamped\_x} = \max(X_0, \min(x_k, X_0 + W_{\text{total}} - \text{clamped\_w}))$$
   $$\text{clamped\_y} = \max(Y_0, \min(y_k, Y_0 + H_{\text{total}} - \text{clamped\_h}))$$

2. Se calculan las proporciones relativas en el intervalo $[0.0, 1.0]$:
   $$x_{\text{rel}} = \frac{\text{clamped\_x} - X_0}{W_{\text{total}}}, \quad y_{\text{rel}} = \frac{\text{clamped\_y} - Y_0}{H_{\text{total}}}$$
   $$w_{\text{rel}} = \frac{\text{clamped\_w}}{W_{\text{total}}}, \quad h_{\text{rel}} = \frac{\text{clamped\_h}}{H_{\text{total}}}$$
   $$r_{\text{rel}} = x_{\text{rel}} + w_{\text{rel}}, \quad b_{\text{rel}} = y_{\text{rel}} + h_{\text{rel}}$$

### 2.2 Propagación de Costuras (Seam Propagation)
Para cada zona $i \neq k$ en la plantilla:
- **Costura derecha:** Si el borde izquierdo original de la zona $i$ coincidía con el borde
  derecho original de la zona modificada $k$, su nuevo inicio $x$ pasa a ser $r_{\text{rel}}$ y
  su ancho se ajusta a $\text{borde\_derecho\_original}_i - r_{\text{rel}}$.
- **Costura izquierda:** Si el borde derecho original de la zona $i$ coincidía con el borde
  izquierdo original de $k$, su nuevo borde derecho pasa a ser $x_{\text{rel}}$ y su ancho
  se recalcula como $x_{\text{rel}} - \text{inicio\_original}_i$.
- **Costuras verticales:** De forma análoga en el eje Y para las zonas superior e inferior.
- **Alineaciones de columna/fila:** Las zonas que compartían columna o fila con la zona
  modificada mantienen su continuidad visual y proporciones internas.

### Ejemplo de Comportamiento
- **Diseño 1/2 : 1/2 (50% : 50%):** Si la ventana A (izquierda) se extiende al **66%**,
  la ventana B (derecha) se contrae automáticamente al **34%**.
- **Diseño 1/2 : 1/4 : 1/4:** Si la columna izquierda se expande a **66%**, las dos ventanas
  apiladas de la derecha reducen su ancho a **34%** manteniendo su división vertical al 50% cada una.
- **Diseño 2×2 (4 cuadrantes):** Mover el divisor vertical u horizontal sincroniza a los
  cuatro cuadrantes manteniendo la cuadrícula limpia.

---

## 3. Manejo de Restricciones y Tamaños Mínimos

Algunas aplicaciones (por ejemplo, terminales con celdas de caracteres, clientes de música o navegadores complejos) imponen un tamaño mínimo físico no negociable.

### Estrategia de UX y Resiliencia
1. **Reducción máxima posible:** La ventana acompañante se reduce hasta su `min_size` permitido.
2. **Permanencia en el grupo:** La ventana **no se desacopla ni se destruye el grupo**.
3. **Superposición elegante y Z-Order:**
   - Mientras el usuario interactúa con la ventana que se expandió, ésta permanece en primer plano.
   - Cuando el usuario hace clic en la ventana con tamaño mínimo restringido o la enfoca mediante
     `Super+Alt+Tab` / atajos de ventana, ésta sube al primer plano y muestra su contenido
     completo sin deformaciones.
4. **Clamping de coordenadas:** La ventana restringida siempre se mantiene contenida dentro
   de los bordes físicos del monitor, evitando que su barra de título o botones queden fuera de pantalla.

---

## 4. Matriz de Análisis y Resolución de Conflictos

| Escenario de Conflicto | Riesgo de UX | Solución Implementada |
|---|---|---|
| **Arrastre de título (tear-off) vs Redimensión de borde** | Confundir el deseo de mover una ventana libremente con un ajuste de grupo. | - **Arrastre de borde / Resize:** Ajusta dinámicamente las ventanas del grupo.<br>- **Arrastre de barra de título fuera de la zona:** Desacopla la ventana y restaura su geometría flotante previa. |
| **Ventana A se expande más allá del área total** | Expulsar o aplastar a 0px a las ventanas restantes. | Las dimensiones de todas las ventanas se acotan con clamping garantizando que ninguna zona tenga ancho o alto inferior a 1px o su mínimo accesible. |
| **Cierre o destrucción de una ventana del grupo** | Dejar referencias rotas o colgar el layout. | Si una ventana de un grupo de 2 se cierra, el grupo se disuelve limpiamente y la ventana restante se mantiene en su posición actual. |
| **Ventana maximizada dentro de un grupo** | Superposición no deseada o desajuste forzado. | Maximizar una ventana acoplada la desacopla del grupo de manera transparente; las demás ventanas conservan sus posiciones. |
| **Desconexión o cambio de monitor (XRandR / Wayland)** | Ventanas huérfanas en monitores inexistentes. | Los grupos en monitores desconectados se suspenden y se descartan de forma segura al cambiar la topología. |
| **Ventana secundaria con diálogos modales (Transients)** | Modales desplazados o invisibles. | El reposicionamiento de una ventana arrastra y centra automáticamente sus diálogos transitorios asociados. |

---

## 5. Compatibilidad Multi-Plataforma (X11 y GNOME/Wayland)

> Estado: ambos caminos están implementados y cubiertos por pruebas unitarias
> (`tests/test_phase8.py`, `tests/test_native_coordinator.py`,
> `tests/test_native_state.py`). La validación manual sobre un escritorio real
> sigue pendiente; véase [`STATUS.md`](STATUS.md).

La arquitectura de ajuste dinámico está implementada de manera simétrica:
- **En X11 (Backend clásico):** `GroupManager.adjust_group_for_window_resize` + `LayoutEngine` en `snapassist/snap/group_manager.py`.
- **En Wayland / GNOME 46+ (Runtime nativo):** `NativeSnapCoordinator._adjust_native_group_for_resize` + `LogicalRect` en `snapassist/core/native_coordinator.py`.
