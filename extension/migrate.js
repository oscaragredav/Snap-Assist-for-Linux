// SPDX-License-Identifier: GPL-2.0-or-later
// SPDX-FileCopyrightText: 2026 Jire
//
// Importa una sola vez la configuración del antiguo daemon de SnapAssist
// (~/.config/snapassist[-test]/settings.json) a las claves GSettings.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const LEGACY_DIRS = ['snapassist', 'snapassist-test'];
const MODIFIERS = {
    super: '<Super>', win: '<Super>', meta: '<Super>',
    alt: '<Alt>', ctrl: '<Control>', control: '<Control>', shift: '<Shift>',
};
const MODIFIER_ORDER = ['<Super>', '<Control>', '<Alt>', '<Shift>'];

/** `super+alt+tab` → `<Super><Alt>Tab`. Devuelve null si no es convertible. */
export function convertLegacyShortcut(text) {
    if (typeof text !== 'string')
        return null;
    const parts = text.trim().split('+').map(part => part.trim().toLowerCase());
    if (parts.length < 2 || parts.some(part => !part))
        return null;
    const key = parts.pop();
    const mods = new Set();
    for (const part of parts) {
        if (!MODIFIERS[part])
            return null;
        mods.add(MODIFIERS[part]);
    }
    const name = /^(tab|up|down|left|right|return|escape|home|end|insert|delete|page_up|page_down|backspace|f\d+)$/.test(key)
        ? key.replace(/(^|_)(.)/g, (_m, sep, c) => sep + c.toUpperCase()) : key;
    return MODIFIER_ORDER.filter(mod => mods.has(mod)).join('') + name;
}

/**
 * Convierte el documento legacy a un objeto `{clave-gsettings: valor}` con los
 * tipos de GSettings (cadenas JSON, listas de cadenas). Pura, sin gi. Lanza si
 * el documento no es la versión 1.
 */
export function convertLegacyDocument(doc) {
    if (!doc || typeof doc !== 'object' || doc.version !== 1)
        throw new Error('settings.json legacy: versión no soportada');
    const out = {};
    const shortcuts = doc.shortcuts ?? {};
    const layoutMenu = convertLegacyShortcut(shortcuts.layout_menu);
    if (layoutMenu)
        out['show-snap-layouts'] = [layoutMenu];
    const focusGroup = convertLegacyShortcut(shortcuts.snap_groups);
    if (focusGroup)
        out['focus-group'] = [focusGroup];
    const strings = value => Array.isArray(value) ? value.filter(item => typeof item === 'string') : [];
    if (Array.isArray(doc.custom_layouts)) {
        const layouts = doc.custom_layouts
            .filter(item => item && typeof item.id === 'string' && Array.isArray(item.zones))
            .map(({id, name, zones}) => ({id, name: String(name ?? id), zones}));
        if (layouts.length)
            out['custom-layouts'] = JSON.stringify(layouts);
    }
    const order = strings(doc.layout_order);
    if (order.length)
        out['layout-order'] = order;
    const disabled = strings(doc.disabled_layouts);
    if (disabled.length)
        out['disabled-layouts'] = disabled;
    return out;
}

function readLegacy() {
    for (const dir of LEGACY_DIRS) {
        const path = GLib.build_filenamev([GLib.get_user_config_dir(), dir, 'settings.json']);
        if (!GLib.file_test(path, GLib.FileTest.EXISTS))
            continue;
        try {
            const [ok, bytes] = GLib.file_get_contents(path);
            if (ok)
                return {path, doc: JSON.parse(new TextDecoder().decode(bytes))};
        } catch (e) {
            console.warn(`SnapAssist: no se pudo leer ${path}: ${e.message}`);
        }
    }
    return null;
}

/** Migración única e idempotente. Nunca lanza. */
export function migrateLegacySettings(settings) {
    try {
        if (settings.get_boolean('migrated-from-legacy'))
            return false;
        const legacy = readLegacy();
        if (legacy) {
            const values = convertLegacyDocument(legacy.doc);
            for (const [key, value] of Object.entries(values)) {
                // No pisa lo que el usuario ya haya cambiado en la versión nueva.
                if (settings.get_user_value(key) !== null)
                    continue;
                if (typeof value === 'string')
                    settings.set_string(key, value);
                else
                    settings.set_strv(key, value);
            }
            console.log(`SnapAssist: configuración importada de ${legacy.path}`);
        }
        settings.set_boolean('migrated-from-legacy', true);
        Gio.Settings.sync();
        return Boolean(legacy);
    } catch (e) {
        console.warn(`SnapAssist: migración de la configuración anterior fallida: ${e.message}`);
        return false;
    }
}
