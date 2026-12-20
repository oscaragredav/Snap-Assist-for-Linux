// SPDX-License-Identifier: GPL-2.0-or-later
// SPDX-FileCopyrightText: 2026 Jire
//
// Windows 11's "snap bar": drag a window near the top centre of a screen and a
// strip peeks down; touch the top edge within its width and it opens into the
// snap layouts; hover a zone to preview it full size, drop to snap. The rest
// of the top edge (outside the bar's width) maximizes. An optional delay
// (snap-bar-delay-ms) makes the bar wait for the pointer to rest first.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Acrylic} from './acrylic.js';
import {styleVariant} from './compat.js';
import * as G from './geometry.js';
import * as Layouts from './layouts.js';
import {LayoutPicker} from './layoutPicker.js';
import {monitorScale} from './preview.js';

const PEEK = 10; // px of the collapsed bar showing below the top edge
const OPEN_TOP = 10; // gap above the open bar
const PADDING = 12;
const SLIDE_MS = 220;
// The open bar stays open while the pointer is this close to it.
const KEEP_SIDE = 28;
const KEEP_BELOW = 64;
// With snap-bar-delay-ms > 0 the bar shows once the pointer has rested near
// the top that long (default 0: it shows as soon as the pointer is in the top
// centre). Moving more than REST_SLOP (logical px) starts the wait over.
const REST_SLOP = 10;

export class SnapBar {
    constructor(ext, controller) {
        this._ext = ext;
        this._controller = controller;
        this._monitor = -1;
        this._monitorRect = null; // that monitor's geometry when the bar was built
        this._state = 'hidden'; // 'hint' | 'open'
        this._x = 0; // left edge of the bar on the stage
        this._clip = null;
        this._actor = null;
        this._panel = null;
        this._picker = null;
        this._size = [0, 0];
        this._revealed = false; // shown during this visit to the top
        this._rest = null; // {x, y, since}: where and when the pointer came to rest
        this._restTimer = 0;
        this._scaleUsed = 1;
        this._layoutsKey = '';
    }

    destroy() {
        this._forgetRest();
        this._destroyActor();
    }

    _forgetRest() {
        this._revealed = false;
        this._rest = null;
        if (this._restTimer) {
            GLib.source_remove(this._restTimer);
            this._restTimer = 0;
        }
    }

    _delay() {
        const ms = this._ext.settings.get_int('snap-bar-delay-ms');
        return Math.max(0, Math.min(ms, 2000));
    }

    /** Has the pointer rested at (x, y) long enough? Checks again when it would have. */
    _rested(x, y, delay) {
        const now = GLib.get_monotonic_time() / 1000;
        const slop = REST_SLOP * this._scale();
        const r = this._rest;
        if (!r || Math.abs(x - r.x) > slop || Math.abs(y - r.y) > slop) {
            this._rest = {x, y, since: now};
            if (this._restTimer)
                GLib.source_remove(this._restTimer);
            // The pointer may not move again: look again once the wait is over.
            this._restTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delay, () => {
                this._restTimer = 0;
                this._controller.refresh();
                return GLib.SOURCE_REMOVE;
            });
            return false;
        }
        return now - r.since >= delay;
    }

    updateColors() {
        this._picker?.updateColors();
        this._applyStyle();
    }

    _scale() {
        return monitorScale(this._monitor >= 0 ? this._monitor : global.display.get_current_monitor());
    }

    _layoutsFor(wa) {
        return Layouts.effectiveLayouts?.(wa, this._ext.settings) ?? G.layoutsFor(wa);
    }

    _build(monitor) {
        this._destroyActor();
        this._monitor = monitor;
        const wa = this._ext.snapper.workArea(monitor);
        const layouts = this._layoutsFor(wa);
        this._layoutsKey = JSON.stringify([wa, layouts]);
        const s = this._scale();
        this._scaleUsed = s;

        // The bar slides out from behind the top edge of its screen. Clip it
        // to that screen, so none of it shows on a screen above this one.
        const mon = Main.layoutManager.monitors[monitor];
        this._monitorRect = G.rect(mon.x, mon.y, mon.width, mon.height);
        this._clip = new St.Widget({
            reactive: false,
            clip_to_allocation: true,
            x: mon.x,
            y: mon.y,
            width: mon.width,
            height: mon.height,
        });
        this._actor = new St.Widget({reactive: false, visible: false});
        this._panel = new Acrylic({radius: 16, styleClass: 'snapassist-bar'});
        this._picker = new LayoutPicker({layouts, aspect: wa.width / wa.height, reactive: false});
        this._actor.add_child(this._panel);
        this._actor.add_child(this._picker);
        this._clip.add_child(this._actor);
        Main.layoutManager.uiGroup.add_child(this._clip);

        const [, natW] = this._picker.get_preferred_width(-1);
        const [, natH] = this._picker.get_preferred_height(natW);
        const w = Math.round(natW + 2 * PADDING * s), h = Math.round(natH + 2 * PADDING * s);
        this._size = [w, h];
        this._actor.set_size(w, h);
        this._panel.set_size(w, h);
        this._picker.set_position(Math.round(PADDING * s), Math.round(PADDING * s));
        this._picker.set_size(natW, natH);
        this._applyStyle();

        this._x = mon.x + Math.round((mon.width - w) / 2);
        this._actor.set_position(this._x - mon.x, 0);
        this._actor.translation_y = -h;
        this._state = 'hidden';
    }

    _applyStyle() {
        if (!this._actor)
            return;
        const light = styleVariant(Main) === 'light';
        for (const a of [this._actor, this._picker])
            a[light ? 'add_style_class_name' : 'remove_style_class_name']('snapassist-light');
        this._panel.setTint(light
            ? 'background-color: rgba(250, 250, 251, 0.78);'
            : 'background-color: rgba(38, 38, 42, 0.74);');
    }

    _destroyActor() {
        this._clip?.destroy();
        this._clip = null;
        this._actor = null;
        this._panel = null;
        this._picker = null;
        this._monitor = -1;
        this._state = 'hidden';
    }

    _setState(state) {
        if (this._state === state || !this._actor)
            return;
        this._state = state;
        const s = this._scale();
        const [, h] = this._size;
        const motion = this._ext.motion;
        let y, pickerOpacity;
        switch (state) {
        case 'hint':
            y = -h + PEEK * s;
            pickerOpacity = 0;
            break;
        case 'open':
            y = OPEN_TOP * s;
            pickerOpacity = 255;
            break;
        default:
            y = -h;
            pickerOpacity = 0;
        }
        if (state !== 'hidden')
            this._actor.show();
        if (state !== 'open')
            this._picker.setHover(-1, -1);
        motion.ease(this._actor, {
            translation_y: y,
            duration: SLIDE_MS,
            mode: Clutter.AnimationMode.EASE_OUT_EXPO,
            onStopped: () => {
                if (this._state === 'hidden')
                    this._actor?.hide();
            },
        });
        motion.ease(this._picker, {
            opacity: pickerOpacity,
            duration: state === 'open' ? SLIDE_MS : 90,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
    }

    /** Bar geometry in stage coordinates for the open state. */
    _openRect() {
        const [w, h] = this._size;
        const mon = Main.layoutManager.monitors[this._monitor];
        return G.rect(this._x, mon.y + OPEN_TOP * this._scale(), w, h);
    }

    /**
     * Follow the pointer during a drag. Returns null when the bar isn't
     * involved, {blocksTop: true} when the pointer is on the bar (so the top
     * edge must not maximize), or a layout zone target when one is hovered.
     */
    update(x, y, monitor, _win) {
        const mon = Main.layoutManager.monitors[monitor];
        if (!mon)
            return null;
        const s = monitorScale(monitor);
        // (Re)build for this monitor: it changed, its geometry or scale
        // changed, or the layouts did (custom templates edited meanwhile).
        const wa = this._ext.snapper.workArea(monitor);
        const key = JSON.stringify([wa, this._layoutsFor(wa)]);
        if (monitor !== this._monitor || !G.rectsEqual(this._monitorRect, mon) ||
            s !== this._scaleUsed || key !== this._layoutsKey) {
            if (this._state !== 'open' || monitor !== this._monitor)
                this._forgetRest();
            this._build(monitor);
        }

        const [w] = this._size;
        const hintZone = Math.min(Math.max(mon.height * 0.16, 120 * s), 220 * s);
        const inSpan = x >= this._x - KEEP_SIDE * s && x < this._x + w + KEEP_SIDE * s;

        if (this._state === 'open') {
            const r = this._openRect();
            const keep = x >= r.x - KEEP_SIDE * s && x < r.x + r.width + KEEP_SIDE * s &&
                y >= mon.y && y < r.y + r.height + KEEP_BELOW * s;
            if (keep) {
                const hit = this._picker.zoneAt(x, y);
                this._picker.setHover(...(hit ?? [-1, -1]));
                if (!hit)
                    return {blocksTop: true};
                const layout = this._picker.layouts[hit[0]];
                return {
                    blocksTop: true,
                    monitor,
                    layout,
                    zoneIndex: hit[1],
                    zone: layout.zones[hit[1]],
                };
            }
        }

        if (y - mon.y > hintZone) {
            this._forgetRest();
            this._setState('hidden');
            return null;
        }
        const delay = this._delay();
        if (delay > 0) {
            if (!this._revealed) {
                if (!this._rested(x, y, delay))
                    return null;
                this._revealed = true;
            }
        } else if (!inSpan) {
            // No wait: the bar only shows in the top centre, so the rest of
            // the top edge stays a plain maximize.
            this._setState('hidden');
            return null;
        }
        // Touching the top edge on the bar opens it.
        if (inSpan && y <= mon.y + Math.max(PEEK + 14, 24) * s) {
            this._setState('open');
            return {blocksTop: true};
        }
        this._setState('hint');
        return null;
    }

    /** Hide at the end of a drag. */
    hide(animate = true) {
        this._forgetRest();
        if (!this._actor)
            return;
        if (!animate) {
            this._destroyActor();
            return;
        }
        this._setState('hidden');
    }
}
