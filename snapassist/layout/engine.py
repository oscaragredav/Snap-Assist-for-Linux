"""
layout/engine.py — Motor de cálculo de geometría de zonas.

Traduce las proporciones lógicas de las plantillas (0.0 a 1.0) 
a coordenadas absolutas (píxeles) del monitor, tomando en cuenta 
el work area y un margen opcional.
"""

from typing import List

from snapassist.config import LayoutTemplate, Rect, ZoneRef, ZoneTemplate


class LayoutEngine:
    """
    Motor matemático puro para cálculo de áreas en pantalla.
    No interactúa con X11 ni con el estado, solo hace transformaciones de Rect.
    """

    def __init__(self, gap_px: int = 0) -> None:
        """
        Args:
            gap_px: Separación en píxeles entre zonas y bordes.
                    Por defecto 0 para probar la funcionalidad cruda.
        """
        self.gap_px = gap_px

    def calculate_zone_rect(self, work_area: Rect, zone: ZoneTemplate) -> Rect:
        """
        Calcula el rectángulo absoluto de una zona específica dentro de un área de trabajo.
        
        Aplica los márgenes (gaps) configurados, asegurando que las zonas adyacentes 
        tengan una separación uniforme y no se salgan del monitor.

        Args:
            work_area: Rectángulo disponible del monitor (excluyendo paneles).
            zone: Plantilla con proporciones normalizadas [0.0, 1.0].

        Returns:
            Rect: Geometría absoluta (píxeles enteros) donde debe ir la ventana.
        """
        # Calcular dimensiones absolutas base (sin gap)
        abs_x = work_area.x + (work_area.w * zone.x)
        abs_y = work_area.y + (work_area.h * zone.y)
        abs_w = work_area.w * zone.w
        abs_h = work_area.h * zone.h

        # Aplicar el gap. 
        # Reducimos el ancho y alto, e incrementamos x, y
        final_x = int(round(abs_x + self.gap_px))
        final_y = int(round(abs_y + self.gap_px))
        
        # Para evitar problemas de redondeo que dejan huecos entre zonas, 
        # calculamos el right/bottom base y aplicamos el gap allí, 
        # luego obtenemos w/h finales.
        abs_right = abs_x + abs_w
        abs_bottom = abs_y + abs_h
        
        final_right = int(round(abs_right - self.gap_px))
        final_bottom = int(round(abs_bottom - self.gap_px))
        
        final_w = max(1, final_right - final_x)
        final_h = max(1, final_bottom - final_y)

        return Rect(x=final_x, y=final_y, w=final_w, h=final_h)

    def calculate_layout(self, work_area: Rect, template: LayoutTemplate) -> List[Rect]:
        """
        Calcula todos los rectángulos de un layout completo.
        
        Útil para el overlay visual.
        """
        return [
            self.calculate_zone_rect(work_area, zone)
            for zone in template.zones
        ]

    def adjust_layout_for_zone_resize(
        self,
        work_area: Rect,
        template: LayoutTemplate,
        resized_zone_index: int,
        new_rect: Rect,
    ) -> List[Rect]:
        """Recalcula las geometrías de todas las zonas de un layout tras el redimensionamiento
        de una de sus ventanas miembro.

        Ajusta de forma continua las costuras (seams) compartidas entre las zonas adyacentes
        para que el conjunto se adapte proporcionalmente al área de trabajo disponible.
        """
        if not template.zones or not (0 <= resized_zone_index < len(template.zones)):
            return self.calculate_layout(work_area, template)

        if work_area.w <= 0 or work_area.h <= 0:
            return [new_rect for _ in template.zones]

        # Clamping de new_rect dentro del work_area
        clamped_w = max(1, min(new_rect.w, work_area.w))
        clamped_h = max(1, min(new_rect.h, work_area.h))
        clamped_x = max(work_area.x, min(new_rect.x, work_area.right - clamped_w))
        clamped_y = max(work_area.y, min(new_rect.y, work_area.bottom - clamped_h))

        # Proporciones normalizadas relativas [0.0, 1.0]
        x_rel = (clamped_x - work_area.x) / work_area.w
        y_rel = (clamped_y - work_area.y) / work_area.h
        w_rel = clamped_w / work_area.w
        h_rel = clamped_h / work_area.h
        r_rel = x_rel + w_rel
        b_rel = y_rel + h_rel

        k = resized_zone_index
        orig_k = template.zones[k]
        ox_k, oy_k, ow_k, oh_k = orig_k.x, orig_k.y, orig_k.w, orig_k.h
        or_k, ob_k = ox_k + ow_k, oy_k + oh_k

        eps = 0.02
        adjusted_zones = []

        for i, zone in enumerate(template.zones):
            if i == k:
                adjusted_zones.append((x_rel, y_rel, w_rel, h_rel))
                continue

            ox_i, oy_i, ow_i, oh_i = zone.x, zone.y, zone.w, zone.h
            or_i, ob_i = ox_i + ow_i, oy_i + oh_i

            cur_x_i = ox_i
            cur_r_i = or_i
            cur_y_i = oy_i
            cur_b_i = ob_i

            # Costuras horizontales (eje X)
            if abs(ox_i - or_k) < eps:
                cur_x_i = r_rel
            if abs(or_i - ox_k) < eps:
                cur_r_i = x_rel
            if abs(ox_i - ox_k) < eps:
                cur_x_i = x_rel
            if abs(or_i - or_k) < eps:
                cur_r_i = r_rel

            # Costuras verticales (eje Y)
            if abs(oy_i - ob_k) < eps:
                cur_y_i = b_rel
            if abs(ob_i - oy_k) < eps:
                cur_b_i = y_rel
            if abs(oy_i - oy_k) < eps:
                cur_y_i = y_rel
            if abs(ob_i - ob_k) < eps:
                cur_b_i = b_rel

            adj_x = max(0.0, min(1.0, cur_x_i))
            adj_r = max(adj_x, min(1.0, cur_r_i))
            adj_w = max(0.0, adj_r - adj_x)

            adj_y = max(0.0, min(1.0, cur_y_i))
            adj_b = max(adj_y, min(1.0, cur_b_i))
            adj_h = max(0.0, adj_b - adj_y)

            adjusted_zones.append((adj_x, adj_y, adj_w, adj_h))

        result_rects = []
        for i, (ax, ay, aw, ah) in enumerate(adjusted_zones):
            if i == k:
                result_rects.append(Rect(clamped_x, clamped_y, clamped_w, clamped_h))
            else:
                abs_x = int(round(work_area.x + work_area.w * ax))
                abs_y = int(round(work_area.y + work_area.h * ay))
                abs_r = int(round(work_area.x + work_area.w * (ax + aw)))
                abs_b = int(round(work_area.y + work_area.h * (ay + ah)))
                abs_w = max(1, abs_r - abs_x)
                abs_h = max(1, abs_b - abs_y)
                result_rects.append(Rect(abs_x, abs_y, abs_w, abs_h))

        return result_rects

    @staticmethod
    def apply_minimum_size_constraints(
        rect: Rect,
        min_size: tuple[int, int],
        bounds: Rect | None = None,
    ) -> Rect:
        """Ajusta un rectángulo para respetar el tamaño mínimo requerido,
        manteniéndose dentro de los límites del área de trabajo (bounds).
        """
        w = max(rect.w, min_size[0])
        h = max(rect.h, min_size[1])
        x = rect.x
        y = rect.y
        if bounds:
            if x + w > bounds.right:
                x = max(bounds.x, bounds.right - w)
            if y + h > bounds.bottom:
                y = max(bounds.y, bounds.bottom - h)
            x = max(bounds.x, x)
            y = max(bounds.y, y)
        return Rect(x=x, y=y, w=w, h=h)

    @staticmethod
    def center_minimum_size(
        min_size: tuple[int, int], zone_rect: Rect, bounds: Rect | None = None
    ) -> Rect:
        """Centra una ventana grande, conservando un marco accesible.

        El centrado matemático puede dejar la barra de título fuera de un
        monitor cuando una aplicación rebasa una zona superior. Si se recibe
        ``bounds`` se limita el resultado al área de trabajo real: se preserva
        el centrado en cuanto el gestor de ventanas lo permite y se prioriza
        que la ventana siga siendo manipulable.
        """
        width = max(zone_rect.w, min_size[0])
        height = max(zone_rect.h, min_size[1])
        x = zone_rect.x + (zone_rect.w - width) // 2
        y = zone_rect.y + (zone_rect.h - height) // 2
        if bounds:
            x = min(max(x, bounds.x), max(bounds.x, bounds.right - width))
            y = min(max(y, bounds.y), max(bounds.y, bounds.bottom - height))
        return Rect(
            x=x,
            y=y,
            w=width,
            h=height,
        )
