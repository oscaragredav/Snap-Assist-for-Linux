"""Pruebas unitarias de Fase 8: Snap Groups y tamaños mínimos."""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from snapassist.config import LAYOUT_TEMPLATES, Rect, WindowGeometry
from snapassist.core.state import State
from snapassist.layout.engine import LayoutEngine
from snapassist.snap.group_manager import GroupManager
from snapassist.snap.snapper import SnapEngine
from snapassist.core.hotkeys import parse_hotkey
from snapassist.wm.x11_backend import X11Backend
from Xlib import Xutil


class MockWM:
    def __init__(self):
        self.windows = {1, 2, 3, 4}
        self.focuses = []

    def window_exists(self, wid):
        return wid in self.windows

    def get_all_windows(self):
        return list(self.windows)

    def focus_window(self, wid):
        self.focuses.append(wid)


def test_exclusive_membership_dissolves_previous_singleton():
    state = State()
    wm = MockWM()
    manager = GroupManager(state, wm)

    first = manager.create_group({0: 1, 1: 2}, LAYOUT_TEMPLATES[0], 0)
    second = manager.create_group({0: 1, 1: 3}, LAYOUT_TEMPLATES[0], 0)

    assert first.group_id not in state.active_groups
    assert second.group_id in state.active_groups
    assert manager.get_group_for_window(1) is second
    assert manager.get_group_for_window(3) is second
    assert not state.is_snapped(2)


def test_destroying_member_of_pair_dissolves_group():
    state = State()
    manager = GroupManager(state, MockWM())
    group = manager.create_group({0: 1, 1: 2}, LAYOUT_TEMPLATES[0], 0)

    manager.on_window_destroyed(1)

    assert group.group_id not in state.active_groups
    assert not state.is_snapped(1)
    assert not state.is_snapped(2)


def test_validate_removes_invalid_references_and_dissolves_when_needed():
    state = State()
    wm = MockWM()
    manager = GroupManager(state, wm)
    group = manager.create_group({0: 1, 1: 2, 2: 3}, LAYOUT_TEMPLATES[4], 0)

    wm.windows.remove(3)
    validated = manager.validate_group(group.group_id)
    assert validated is group
    assert set(group.zones.values()) == {1, 2}

    wm.windows.remove(2)
    assert manager.validate_group(group.group_id) is None
    assert group.group_id not in state.active_groups
    assert not state.is_snapped(1)


def test_group_focus_leaves_primary_zone_active():
    state = State()
    wm = MockWM()
    manager = GroupManager(state, wm)
    group = manager.create_group({0: 1, 1: 2, 2: 3}, LAYOUT_TEMPLATES[4], 0)

    assert manager.focus_group_for_window(2) is group
    assert wm.focuses == [3, 2, 1]


def test_spotify_like_minimum_size_is_centered_but_stays_groupable():
    class SizeWM:
        def __init__(self):
            self.moves = []

        def get_window_geometry(self, _wid):
            return WindowGeometry(Rect(100, 100, 1200, 800))

        def get_window_min_size(self, _wid):
            return (800, 700)

        def set_window_maximized(self, _wid, _maximized):
            pass

        def move_resize_window(self, wid, rect):
            self.moves.append((wid, rect))

        def focus_window(self, _wid):
            pass

    state = State()
    wm = SizeWM()
    snapper = SnapEngine(wm, state, LayoutEngine())
    quarter_zone = Rect(960, 0, 960, 520)

    snapper.snap_window_to_rect(
        99,
        LAYOUT_TEMPLATES[3],
        1,
        quarter_zone,
        "spotify-group",
    )

    assert wm.moves == [(99, Rect(960, -90, 960, 700))]
    assert state.is_snapped(99)
    assert state.get_zone_ref(99).group_id == "spotify-group"


def test_phase8_hotkeys_are_parseable():
    assert parse_hotkey("super+alt+tab") == "<cmd>+<alt>+<tab>"
    assert parse_hotkey("super+slash") == "<cmd>+/"


def test_negative_x11_coordinates_are_encoded_as_card32():
    assert X11Backend._to_card32(-1) == 0xFFFFFFFF
    assert X11Backend._to_card32(-47) == 0xFFFFFFD1
    assert X11Backend._to_card32(960) == 960


def test_snap_hints_disable_size_quantization_but_keep_minimum():
    original_flags = (
        Xutil.PMinSize
        | Xutil.PMaxSize
        | Xutil.PResizeInc
        | Xutil.PAspect
        | Xutil.PBaseSize
    )
    original = {
        "flags": original_flags,
        "min_width": 417,
        "min_height": 184,
        "max_width": 1600,
        "max_height": 1000,
        "width_inc": 8,
        "height_inc": 18,
        "base_width": 110,
        "base_height": 140,
    }

    normalized = X11Backend._normalize_snap_hints(original)

    assert normalized["flags"] & Xutil.PMinSize
    assert not normalized["flags"] & Xutil.PMaxSize
    assert not normalized["flags"] & Xutil.PResizeInc
    assert not normalized["flags"] & Xutil.PAspect
    assert not normalized["flags"] & Xutil.PBaseSize
    assert (normalized["width_inc"], normalized["height_inc"]) == (1, 1)
    assert (original["width_inc"], original["height_inc"]) == (8, 18)


def test_csd_extents_are_compensated_for_every_declaring_client():
    zone = Rect(1281, 0, 639, 1036)

    assert X11Backend._compensate_csd_rect(
        zone, (47, 47, 37, 57)
    ) == Rect(1234, -37, 733, 1130)
    assert X11Backend._compensate_csd_rect(
        zone, (0, 0, 0, 0)
    ) == zone
    buffer_rect = Rect(1234, -37, 733, 1130)
    assert X11Backend._visible_rect_from_buffer(
        buffer_rect, (47, 47, 37, 57)
    ) == zone


def test_group_resize_50_50_to_66_34_adjusts_remaining_window():
    class ResizeWM(MockWM):
        def __init__(self):
            super().__init__()
            self.moves = []
            self.work_area = Rect(0, 0, 1000, 800)
            self.geometries = {
                1: WindowGeometry(Rect(0, 0, 500, 800)),
                2: WindowGeometry(Rect(500, 0, 500, 800)),
            }

        def get_work_area(self, _monitor_idx):
            return self.work_area

        def get_window_geometry(self, wid):
            return self.geometries.get(wid, WindowGeometry(Rect(0, 0, 100, 100)))

        def move_resize_window(self, wid, rect):
            self.moves.append((wid, rect))
            self.geometries[wid] = WindowGeometry(rect)
            return True

    state = State()
    wm = ResizeWM()
    manager = GroupManager(state, wm)
    group = manager.create_group({0: 1, 1: 2}, LAYOUT_TEMPLATES[0], 0)

    # Window 1 is resized to 66% width: 660px
    new_rect_w1 = Rect(0, 0, 660, 800)
    success = manager.adjust_group_for_window_resize(1, new_rect_w1)
    assert success is True
    assert wm.moves[-1] == (2, Rect(660, 0, 340, 800))
    assert manager.get_group_for_window(1) is group
    assert manager.get_group_for_window(2) is group


def test_group_resize_with_minimum_size_constraint_stays_grouped_and_clamps():
    class MinSizeWM(MockWM):
        def __init__(self):
            super().__init__()
            self.moves = []
            self.work_area = Rect(0, 0, 1000, 800)
            self.geometries = {
                1: WindowGeometry(Rect(0, 0, 500, 800)),
                2: WindowGeometry(Rect(500, 0, 500, 800)),
            }

        def get_work_area(self, _monitor_idx):
            return self.work_area

        def get_window_geometry(self, wid):
            return self.geometries.get(wid, WindowGeometry(Rect(0, 0, 100, 100)))

        def get_window_min_size(self, wid):
            if wid == 2:
                # Window 2 requires minimum 400px width
                return (400, 600)
            return (1, 1)

        def move_resize_window(self, wid, rect):
            self.moves.append((wid, rect))
            self.geometries[wid] = WindowGeometry(rect)
            return True

    state = State()
    wm = MinSizeWM()
    manager = GroupManager(state, wm)
    group = manager.create_group({0: 1, 1: 2}, LAYOUT_TEMPLATES[0], 0)

    # Window 1 is resized to 80% width (800px), leaving only 200px for Window 2.
    # Window 2 min_size is 400px, so it shrinks to 400px and clamps within work_area (x=600).
    new_rect_w1 = Rect(0, 0, 800, 800)
    success = manager.adjust_group_for_window_resize(1, new_rect_w1)
    assert success is True
    assert wm.moves[-1] == (2, Rect(600, 0, 400, 800))
    # Window 2 remains in the group
    assert manager.get_group_for_window(2) is group
    assert manager.get_group_for_window(1) is group


def test_group_resize_three_column_and_stacked_layouts():
    class MultiWM(MockWM):
        def __init__(self):
            super().__init__()
            self.moves = []
            self.work_area = Rect(0, 0, 1200, 900)
            self.geometries = {}

        def get_work_area(self, _monitor_idx):
            return self.work_area

        def get_window_geometry(self, wid):
            return self.geometries.get(wid, WindowGeometry(Rect(0, 0, 100, 100)))

        def move_resize_window(self, wid, rect):
            self.moves.append((wid, rect))
            self.geometries[wid] = WindowGeometry(rect)
            return True

    state = State()
    wm = MultiWM()
    manager = GroupManager(state, wm)
    # Layout 4: 1/2 : 1/4 : 1/4 (zone 0: Left 50%, zone 1: Right Top 25%, zone 2: Right Bottom 25%)
    group = manager.create_group({0: 1, 1: 2, 2: 3}, LAYOUT_TEMPLATES[4], 0)

    # Window 1 (Left) resized to 800px (2/3 of 1200px)
    new_rect_w1 = Rect(0, 0, 800, 900)
    assert manager.adjust_group_for_window_resize(1, new_rect_w1) is True
    # Windows 2 and 3 should move to x=800 with width=400
    assert (2, Rect(800, 0, 400, 450)) in wm.moves
    assert (3, Rect(800, 450, 400, 450)) in wm.moves


def run_all_tests():
    tests = [
        test_exclusive_membership_dissolves_previous_singleton,
        test_destroying_member_of_pair_dissolves_group,
        test_validate_removes_invalid_references_and_dissolves_when_needed,
        test_group_focus_leaves_primary_zone_active,
        test_spotify_like_minimum_size_is_centered_but_stays_groupable,
        test_group_resize_50_50_to_66_34_adjusts_remaining_window,
        test_group_resize_with_minimum_size_constraint_stays_grouped_and_clamps,
        test_group_resize_three_column_and_stacked_layouts,
        test_phase8_hotkeys_are_parseable,
        test_negative_x11_coordinates_are_encoded_as_card32,
        test_snap_hints_disable_size_quantization_but_keep_minimum,
        test_csd_extents_are_compensated_for_every_declaring_client,
    ]
    for test in tests:
        test()
        print(f"  ✓ {test.__name__}")


if __name__ == "__main__":
    run_all_tests()
