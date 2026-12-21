// SPDX-License-Identifier: GPL-2.0-or-later
// SPDX-FileCopyrightText: 2026 Jire

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import * as Layouts from './layouts.js';

// Extensions that also take over window snapping or tiling.
const CONFLICTS = {
    'tiling-assistant@ubuntu.com': 'Ubuntu Tiling Assistant',
    'tiling-assistant@leleat-on-github': 'Tiling Assistant',
    'tilingshell@ferrarodomenico.com': 'Tiling Shell',
    'pop-shell@system76.com': 'Pop Shell',
    'forge@jmmaranan.com': 'Forge',
    'gTile@vibou': 'gTile',
    'wintile@nowsci.com': 'WinTile',
    'paperwm@paperwm.github.com': 'PaperWM',
    'material-shell@papyelgringo': 'Material Shell',
    'snaptile@muse83': 'SnapTile',
};

/** A little picture of what the extension does, in the system accent colour. */
function illustration() {
    const style = Adw.StyleManager.get_default();
    const area = new Gtk.DrawingArea({
        content_width: 380,
        content_height: 190,
        halign: Gtk.Align.CENTER,
        margin_top: 6,
        margin_bottom: 12,
    });
    const round = (cr, x, y, w, h, r) => {
        cr.newSubPath();
        cr.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
        cr.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
        cr.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
        cr.arc(x + r, y + r, r, Math.PI, 1.5 * Math.PI);
        cr.closePath();
    };
    area.set_draw_func((a, cr, width, height) => {
        const dark = style.dark;
        const accent = style.get_accent_color_rgba?.() ?? null;
        const [ar, ag, ab] = accent ? [accent.red, accent.green, accent.blue] : [0.21, 0.52, 0.89];
        const W = 360, H = 180;
        const ox = (width - W) / 2, oy = (height - H) / 2;
        // Screen
        round(cr, ox, oy, W, H, 12);
        cr.setSourceRGB(...(dark ? [0.16, 0.16, 0.18] : [0.88, 0.89, 0.92]));
        cr.fillPreserve();
        cr.setSourceRGBA(...(dark ? [1, 1, 1, 0.10] : [0, 0, 0, 0.10]));
        cr.setLineWidth(1);
        cr.stroke();
        const pad = 6, top = oy + pad, left = ox + pad, w = W - 2 * pad, h = H - 2 * pad;
        const win = (x, y, ww, hh, shadow) => {
            if (shadow) {
                round(cr, x + 1, y + 3, ww, hh, 6);
                cr.setSourceRGBA(0, 0, 0, dark ? 0.45 : 0.18);
                cr.fill();
            }
            round(cr, x, y, ww, hh, 6);
            cr.setSourceRGB(...(dark ? [0.24, 0.24, 0.27] : [0.99, 0.99, 1]));
            cr.fill();
            cr.rectangle(x, y + 12, ww, 0.8);
            cr.setSourceRGBA(...(dark ? [1, 1, 1, 0.08] : [0, 0, 0, 0.08]));
            cr.fill();
            for (let i = 0; i < 3; i++) {
                round(cr, x + 8, y + 22 + i * 12, ww * (0.7 - i * 0.15), 5, 2.5);
                cr.setSourceRGBA(...(dark ? [1, 1, 1, 0.13] : [0, 0, 0, 0.10]));
                cr.fill();
            }
        };
        // Everything on the screen is clipped to it.
        cr.save();
        round(cr, ox, oy, W, H, 12);
        cr.clip();
        // A window snapped to the left half.
        win(left, top, w / 2 - 2, h, false);
        // The frosted preview: top-right quarter.
        const px = left + w / 2 + 4, py = top + 4, pw = w / 2 - 8, ph = h / 2 - 6;
        round(cr, px, py, pw, ph, 7);
        cr.setSourceRGBA(ar, ag, ab, 0.28);
        cr.fillPreserve();
        cr.setSourceRGBA(ar, ag, ab, 0.9);
        cr.setLineWidth(1.2);
        cr.stroke();
        // The window being dragged into that corner.
        const dx = px + pw - 70, dy = py + 18;
        win(dx, dy, 96, 64, true);
        // Pointer on its title bar.
        const cx = dx + 60, cy = dy + 6;
        cr.moveTo(cx, cy);
        cr.lineTo(cx, cy + 15);
        cr.lineTo(cx + 4, cy + 11);
        cr.lineTo(cx + 7, cy + 17);
        cr.lineTo(cx + 9.5, cy + 16);
        cr.lineTo(cx + 6.5, cy + 10);
        cr.lineTo(cx + 11, cy + 10);
        cr.closePath();
        cr.setSourceRGB(1, 1, 1);
        cr.fillPreserve();
        cr.setSourceRGB(0.1, 0.1, 0.1);
        cr.setLineWidth(1);
        cr.stroke();
        cr.restore();
        // The snap bar peeking from the top.
        round(cr, ox + W / 2 - 44, oy - 3, 88, 9, 4.5);
        cr.setSourceRGBA(...(dark ? [0.32, 0.32, 0.36, 1] : [0.99, 0.99, 1, 1]));
        cr.fillPreserve();
        cr.setSourceRGBA(...(dark ? [1, 1, 1, 0.12] : [0, 0, 0, 0.14]));
        cr.setLineWidth(1);
        cr.stroke();
        cr.$dispose();
    });
    style.connect('notify::dark', () => area.queue_draw());
    style.connect('notify::accent-color-rgba', () => area.queue_draw());
    return area;
}


// Atajos configurables: [clave, título, descripción, valor predeterminado].
const SHORTCUT_ROWS = [
    ['show-snap-layouts', 'Mostrar layouts', 'Abre las plantillas para la ventana activa; luego pulsa los números', '<Super>z'],
    ['focus-group', 'Traer el grupo de ventanas al frente', 'Sube a primer plano todas las ventanas ajustadas junto a la activa', '<Super><Alt>Tab'],
    ['maximize-window', 'Maximizar la ventana', 'GNOME usa Super + Alt + ↑ para recorrer la vista de actividades', '<Super><Alt>Up'],
    ['minimize-window', 'Minimizar la ventana', 'GNOME usa Super + Alt + ↓ para recorrer la vista de actividades', '<Super><Alt>Down'],
];

// Combinaciones fijas del modo «Super + flechas».
const FIXED_SHORTCUTS = [
    ['<Super>Left', ['Super', '←'], 'Mitad izquierda · otra vez, pasa al monitor de la izquierda'],
    ['<Super>Right', ['Super', '→'], 'Mitad derecha · otra vez, pasa al monitor de la derecha'],
    ['<Super>Up', ['Super', '↑'], 'Maximizar · desde una mitad, el cuarto superior de ese lado'],
    ['<Super>Down', ['Super', '↓'], 'Restaurar · desde una mitad, el cuarto inferior · luego minimizar'],
];

// Esquemas de GNOME donde buscar combinaciones ya usadas (solo avisa).
const GNOME_KEYBINDING_SCHEMAS = [
    'org.gnome.desktop.wm.keybindings',
    'org.gnome.shell.keybindings',
    'org.gnome.mutter.keybindings',
    'org.gnome.settings-daemon.plugins.media-keys',
];

const PRESETS = [
    ['1/2 : 1/2 ↔', 'columns-2'],
    ['1/3 : 1/3 : 1/3 ↔', 'columns-3'],
    ['1/2 : 1/2 ↕', 'rows-2'],
    ['1/4 : 1/4 : 1/4 : 1/4', 'grid-2x2'],
    ['1/2 : 1/4 : 1/4 ↔', 'main-left'],
    ['1/2 : 1/4 : 1/4 ↕', 'main-top'],
];

const MIN_ZONE = 0.05;
const EPS = 1e-6;
const clone = value => JSON.parse(JSON.stringify(value));

/** Etiqueta legible («Super + Alt + Tab») de un acelerador GTK. */
function accelLabel(accel) {
    const [ok, key, mods] = Gtk.accelerator_parse(accel);
    return ok ? Gtk.accelerator_get_label(key, mods) : accel;
}

const MOD_ORDER = ['Super', 'Ctrl', 'Alt', 'Shift'];

/** Partes de la etiqueta con los modificadores en orden estable (Super primero). */
function accelParts(accel) {
    const parts = accelLabel(accel).split('+').map(part => part.trim());
    const key = parts.pop();
    const mods = parts.sort((a, b) => MOD_ORDER.indexOf(a) - MOD_ORDER.indexOf(b));
    return [...mods, key];
}

function keycaps(keys) {
    const box = new Gtk.Box({spacing: 4, valign: Gtk.Align.CENTER});
    keys.forEach((key, i) => {
        if (i > 0)
            box.append(new Gtk.Label({label: '+', css_classes: ['dim-label']}));
        box.append(new Gtk.Label({label: key, css_classes: ['keycap']}));
    });
    return box;
}

function accelKeycaps(accel) {
    if (!accel)
        return new Gtk.Label({label: 'Desactivado', css_classes: ['dim-label'], valign: Gtk.Align.CENTER});
    return keycaps(accelParts(accel));
}

/** Combinaciones de GNOME que ya usan este acelerador (nombres técnicos del esquema). */
function gnomeUsersOf(accel) {
    const found = [];
    const source = Gio.SettingsSchemaSource.get_default();
    for (const id of GNOME_KEYBINDING_SCHEMAS) {
        const schema = source?.lookup(id, true);
        if (!schema)
            continue;
        const settings = new Gio.Settings({settings_schema: schema});
        for (const key of schema.list_keys()) {
            try {
                if (schema.get_key(key).get_value_type().dup_string() === 'as' &&
                    settings.get_strv(key).includes(accel))
                    found.push(key);
            } catch (_e) { /* clave ilegible: se ignora */ }
        }
    }
    return found;
}

// ---------------------------------------------------------------------------
// Modelo de plantillas sobre GSettings
// ---------------------------------------------------------------------------

/** Construye el documento de layouts.js a partir de las claves GSettings. */
function loadDocument(settings) {
    const doc = Layouts.defaultDocument();
    let custom = [];
    try {
        const parsed = JSON.parse(settings.get_string('custom-layouts'));
        if (Array.isArray(parsed))
            custom = parsed;
    } catch (e) {
        console.warn(`SnapAssist: custom-layouts ilegible: ${e.message}`);
    }
    const ids = new Set(Layouts.BUILTIN_LAYOUTS.map(([id]) => id));
    doc.custom_layouts = [];
    for (const layout of custom) {
        try {
            if (!layout || ids.has(layout.id))
                throw new Error('id repetido');
            const candidate = {id: layout.id, name: String(layout.name ?? '').trim() || layout.id, zones: layout.zones};
            Layouts.validateDocument({...doc, custom_layouts: [...doc.custom_layouts, candidate],
                layout_order: [...ids, candidate.id, ...doc.custom_layouts.map(l => l.id)]});
            doc.custom_layouts.push(candidate);
            ids.add(candidate.id);
        } catch (e) {
            console.warn(`SnapAssist: plantilla descartada (${layout?.id}): ${e.message}`);
        }
    }
    const stored = settings.get_strv('layout-order').filter((id, i, all) => ids.has(id) && all.indexOf(id) === i);
    doc.layout_order = [...stored, ...[...ids].filter(id => !stored.includes(id))];
    doc.disabled_layouts = settings.get_strv('disabled-layouts').filter(id => ids.has(id));
    if (doc.disabled_layouts.length >= ids.size)
        doc.disabled_layouts = [];
    return doc;
}

function saveDocument(settings, doc) {
    Layouts.validateDocument(doc);
    settings.set_string('custom-layouts', JSON.stringify(doc.custom_layouts));
    settings.set_strv('layout-order', doc.layout_order);
    settings.set_strv('disabled-layouts', doc.disabled_layouts);
}

function layoutTitle(doc, id) {
    return doc.custom_layouts.find(l => l.id === id)?.name ??
        Layouts.BUILTIN_LAYOUTS.find(([builtin]) => builtin === id)?.[1] ?? id;
}

// ---------------------------------------------------------------------------
// Divisiones movibles
// ---------------------------------------------------------------------------

/**
 * Busca la división (línea compartida) más cercana al punto (fx, fy), en
 * fracciones. Devuelve {axis, value, members} o null; `members` son los índices
 * de las zonas pegadas a esa línea y conectadas con la zona bajo el cursor.
 */
function findDivision(zones, fx, fy, tolerance) {
    let best = null;
    for (const axis of ['x', 'y']) {
        const size = axis === 'x' ? 'w' : 'h';
        const cross = axis === 'x' ? 'y' : 'x';
        const crossSize = axis === 'x' ? 'h' : 'w';
        const pos = axis === 'x' ? fx : fy;
        const along = axis === 'x' ? fy : fx;
        const values = new Set();
        for (const z of zones) {
            for (const v of [z[axis], z[axis] + z[size]]) {
                if (v > EPS && v < 1 - EPS)
                    values.add(Math.round(v * 1e6) / 1e6);
            }
        }
        for (const value of values) {
            const distance = Math.abs(value - pos);
            if (distance > tolerance || (best && distance >= best.distance))
                continue;
            const touching = zones.map((z, i) => i)
                .filter(i => Math.abs(zones[i][axis] - value) < EPS ||
                    Math.abs(zones[i][axis] + zones[i][size] - value) < EPS);
            // Zona tocando la línea justo donde está el cursor.
            const seed = touching.filter(i => along >= zones[i][cross] - tolerance &&
                along <= zones[i][cross] + zones[i][crossSize] + tolerance);
            if (!seed.length)
                continue;
            // Cierre por contigüidad a lo largo de la línea.
            const members = new Set(seed);
            let grew = true;
            while (grew) {
                grew = false;
                for (const i of touching) {
                    if (members.has(i))
                        continue;
                    for (const j of members) {
                        const a = zones[i], b = zones[j];
                        if (Math.abs(a[cross] + a[crossSize] - b[cross]) < EPS ||
                            Math.abs(b[cross] + b[crossSize] - a[cross]) < EPS) {
                            members.add(i);
                            grew = true;
                            break;
                        }
                    }
                }
            }
            best = {axis, value, members: [...members], distance};
        }
    }
    return best;
}

/** Mueve la división a `value` (recortado para no aplastar ninguna zona). */
function moveDivision(zones, division, value) {
    const {axis, members} = division;
    const size = axis === 'x' ? 'w' : 'h';
    const before = [], after = [];
    for (const i of members) {
        (Math.abs(zones[i][axis] + zones[i][size] - division.value) < EPS ? before : after).push(i);
    }
    let lo = 0, hi = 1;
    for (const i of before)
        lo = Math.max(lo, zones[i][axis] + MIN_ZONE);
    for (const i of after)
        hi = Math.min(hi, zones[i][axis] + zones[i][size] - MIN_ZONE);
    const next = Math.min(hi, Math.max(lo, value));
    const result = clone(zones);
    for (const i of before)
        result[i][size] = next - result[i][axis];
    for (const i of after) {
        const end = zones[i][axis] + zones[i][size];
        result[i][axis] = next;
        result[i][size] = end - next;
    }
    return result;
}

export default class SnapAssistPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        this._window = window;
        this._settings = settings;
        window._settings = settings;
        const css = new Gtk.CssProvider();
        css.load_from_string('.keycap { padding: 1px 8px; border-radius: 6px; font-size: 0.9em; ' +
            'background: alpha(currentColor, 0.1); border: 1px solid alpha(currentColor, 0.15); }');
        Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), css,
            Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
        window.set_default_size(700, 820);
        window.set_search_enabled?.(true);

        window.add(this._generalPage());
        window.add(this._templatesPage());
        window.add(this._shortcutsPage());
    }

    _toast(title) {
        this._window.add_toast(new Adw.Toast({title, timeout: 2}));
    }

    _alert(heading, body) {
        const dialog = new Adw.AlertDialog({heading, body});
        dialog.add_response('ok', 'Aceptar');
        dialog.present(this._window);
    }

    _bindSwitch(group, key, title, subtitle) {
        const row = new Adw.SwitchRow({title, subtitle});
        this._settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
        group.add(row);
        return row;
    }

    // ------------------------------------------------------------------ General

    _generalPage() {
        const settings = this._settings;
        const page = new Adw.PreferencesPage({
            title: 'General',
            icon_name: 'view-grid-symbolic',
        });

        const hero = new Adw.PreferencesGroup();
        hero.add(illustration());
        page.add(hero);

        this._addConflicts(page);

        const snap = new Adw.PreferencesGroup({
            title: 'Ajuste de ventanas',
            description: 'Arrastra una ventana a un lado de la pantalla para ocupar la mitad, a una esquina para un cuarto, ' +
                'o arriba para maximizar. El ajuste a bordes de GNOME se desactiva mientras esto esté activo.',
        });
        page.add(snap);
        this._bindSwitch(snap, 'snap-on-drag', 'Ajustar al arrastrar',
            'Arrastra una ventana por su barra de título a un borde o esquina de la pantalla');
        const near = this._bindSwitch(snap, 'snap-before-edge',
            'Ajustar sin llegar hasta el borde de la pantalla',
            'También facilita ajustar en un borde compartido con otro monitor');
        const bar = this._bindSwitch(snap, 'snap-layouts-on-drag',
            'Mostrar los layouts al arrastrar una ventana a la parte superior',
            'Suelta la ventana sobre una zona del layout para ajustarla ahí');
        const delay = new Adw.SpinRow({
            title: 'Retardo de la barra de layouts',
            subtitle: 'En milisegundos. 0 la muestra al instante, sin esperar',
            adjustment: new Gtk.Adjustment({lower: 0, upper: 2000, step_increment: 50, page_increment: 250}),
        });
        settings.bind('snap-bar-delay-ms', delay, 'value', Gio.SettingsBindFlags.DEFAULT);
        snap.add(delay);
        this._bindSwitch(snap, 'snap-assist', 'Sugerir qué ajustar al lado al ajustar una ventana',
            'Las sugerencias muestran tus otras ventanas en el espacio que queda libre');
        this._bindSwitch(snap, 'snap-fill', 'Rellenar el espacio disponible al ajustar una ventana',
            'Si la ventana vecina cambió de tamaño, la nueva ocupa exactamente lo que queda');
        this._bindSwitch(snap, 'joint-resize', 'Redimensionar juntas las ventanas ajustadas contiguas',
            'Arrastra la línea entre ventanas ajustadas para cambiarlas a la vez');
        for (const row of [near, bar])
            settings.bind('snap-on-drag', row, 'sensitive', Gio.SettingsBindFlags.GET);
        settings.bind('snap-layouts-on-drag', delay, 'sensitive', Gio.SettingsBindFlags.GET);

        const look = new Adw.PreferencesGroup({title: 'Aspecto'});
        page.add(look);
        const gap = new Adw.SpinRow({
            title: 'Separación entre ventanas ajustadas',
            subtitle: 'En píxeles. Windows 11 no deja ninguna: las ventanas se tocan y tienen esquinas cuadradas',
            adjustment: new Gtk.Adjustment({lower: 0, upper: 48, step_increment: 2, page_increment: 8}),
        });
        settings.bind('window-gap', gap, 'value', Gio.SettingsBindFlags.DEFAULT);
        look.add(gap);

        const modes = ['system', 'always', 'never'];
        const anim = new Adw.ComboRow({
            title: 'Animaciones',
            model: Gtk.StringList.new(['Seguir la configuración del sistema', 'Siempre', 'Nunca']),
        });
        const syncAnim = () => {
            anim.selected = Math.max(0, modes.indexOf(settings.get_string('animations')));
            const iface = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
            anim.subtitle = iface.get_boolean('enable-animations')
                ? 'El ajuste se anima como el resto de GNOME'
                : 'Las animaciones de GNOME están desactivadas: el ajuste es instantáneo salvo que elijas «Siempre»';
        };
        syncAnim();
        anim.connect('notify::selected', () => {
            settings.set_string('animations', modes[anim.selected] ?? 'system');
        });
        settings.connect('changed::animations', syncAnim);
        look.add(anim);

        const debug = new Adw.PreferencesGroup({
            title: 'Solución de problemas',
            description: 'Con el registro de depuración activo, síguelo con: journalctl --user -f -g snapassist',
        });
        page.add(debug);
        this._bindSwitch(debug, 'debug', 'Registro de depuración', 'Registra cada ajuste, arrastre y tecla');

        const about = new Adw.PreferencesGroup();
        page.add(about);
        const repo = this.metadata.url ?? 'https://github.com/oscaragredav/Snap-Assist-for-Linux';
        const link = (title, subtitle, uri) => {
            const row = new Adw.ActionRow({title, subtitle, activatable: true});
            row.add_suffix(new Gtk.Image({icon_name: 'adw-external-link-symbolic'}));
            row.connect('activated', () => {
                if (Gtk.UriLauncher)
                    new Gtk.UriLauncher({uri}).launch(this._window, null, null);
                else
                    Gtk.show_uri(this._window, uri, 0);
            });
            about.add(row);
        };
        link('Informar de un problema o sugerir una función', `${repo}/issues`, `${repo}/issues`);
        link('Código fuente', repo, repo);
        return page;
    }

    // ---------------------------------------------------------------- Plantillas

    _templatesPage() {
        const page = new Adw.PreferencesPage({
            title: 'Plantillas',
            icon_name: 'view-dual-symbolic',
        });
        this._doc = loadDocument(this._settings);
        this._layoutRows = [];

        this._layoutGroup = new Adw.PreferencesGroup({
            title: 'Layouts disponibles',
            description: 'En la barra superior y con Super + Z, en este orden.',
        });
        const create = new Gtk.Button({label: 'Nueva plantilla', css_classes: ['suggested-action'], valign: Gtk.Align.CENTER});
        create.connect('clicked', () => this._editorDialog(null));
        this._layoutGroup.set_header_suffix(create);
        page.add(this._layoutGroup);
        this._renderLayouts();

        for (const key of ['custom-layouts', 'layout-order', 'disabled-layouts']) {
            this._settings.connect(`changed::${key}`, () => {
                if (this._saving)
                    return;
                this._doc = loadDocument(this._settings);
                this._renderLayouts();
            });
        }
        return page;
    }

    /**
     * Layouts that apply to this setup: stacked built-ins (rows-*) only exist
     * for portrait screens, so they are listed only when one is connected.
     * Custom templates are always listed.
     */
    _visibleLayoutIds() {
        let portrait = false;
        try {
            const monitors = Gdk.Display.get_default().get_monitors();
            for (let i = 0; i < monitors.get_n_items(); i++) {
                const g = monitors.get_item(i).get_geometry();
                if (g.height > g.width)
                    portrait = true;
            }
        } catch (e) {
            portrait = false;
        }
        return this._doc.layout_order.filter(id =>
            portrait || !id.startsWith('builtin:rows-') ||
            this._doc.custom_layouts.some(l => l.id === id));
    }

    _renderLayouts() {
        for (const row of this._layoutRows)
            this._layoutGroup.remove(row);
        this._layoutRows = [];
        const doc = this._doc;
        const visible = this._visibleLayoutIds();
        const enabledCount = visible.filter(id => !doc.disabled_layouts.includes(id)).length;
        visible.forEach((id, index) => {
            const custom = doc.custom_layouts.find(l => l.id === id);
            const zones = Layouts.layoutZones(doc, id);
            const row = new Adw.ActionRow({
                title: layoutTitle(doc, id),
                subtitle: `${zones.length} zonas${custom ? ' · personalizada' : ''}`,
            });
            row.add_prefix(this._thumbnail(zones));
            const enabled = !doc.disabled_layouts.includes(id);
            const toggle = new Gtk.Switch({
                active: enabled,
                valign: Gtk.Align.CENTER,
                tooltip_text: 'Mostrar este layout',
                sensitive: !enabled || enabledCount > 1,
            });
            toggle.connect('notify::active', () => this._toggleLayout(id, toggle.active));
            row.add_suffix(toggle);
            const button = (icon, tooltip, sensitive, action) => {
                const b = new Gtk.Button({icon_name: icon, tooltip_text: tooltip, sensitive,
                    valign: Gtk.Align.CENTER, css_classes: ['flat']});
                b.connect('clicked', action);
                row.add_suffix(b);
            };
            button('go-up-symbolic', 'Subir', index > 0, () => this._moveLayout(id, -1));
            button('go-down-symbolic', 'Bajar', index < visible.length - 1, () => this._moveLayout(id, 1));
            if (custom) {
                button('document-edit-symbolic', 'Editar', true, () => this._editorDialog(custom));
                button('edit-copy-symbolic', 'Duplicar', true, () => this._editorDialog(id, true));
                button('user-trash-symbolic', 'Eliminar', true, () => this._confirmDelete(custom));
            } else {
                button('edit-copy-symbolic', 'Duplicar para personalizar', true, () => this._editorDialog(id, true));
            }
            this._layoutGroup.add(row);
            this._layoutRows.push(row);
        });
    }

    _thumbnail(zones) {
        const area = new Gtk.DrawingArea({content_width: 48, content_height: 30, valign: Gtk.Align.CENTER});
        const style = Adw.StyleManager.get_default();
        area.set_draw_func((_a, cr, width, height) => {
            const accent = style.get_accent_color_rgba?.();
            const [r, g, b] = accent ? [accent.red, accent.green, accent.blue] : [0.21, 0.52, 0.89];
            for (const rect of Layouts.previewRectangles(zones, width, height)) {
                cr.rectangle(rect.x + 1, rect.y + 1, Math.max(0, rect.width - 2), Math.max(0, rect.height - 2));
                cr.setSourceRGBA(r, g, b, 0.55);
                cr.fill();
            }
            cr.$dispose();
        });
        return area;
    }

    /** Aplica un cambio al documento: valida, guarda en GSettings y redibuja. */
    _commit(mutation) {
        try {
            Layouts.mutateDocument(this._doc, mutation);
            this._saving = true;
            try {
                saveDocument(this._settings, this._doc);
            } finally {
                this._saving = false;
            }
            this._renderLayouts();
            return true;
        } catch (e) {
            this._alert('No se pudo guardar', e.message);
            this._doc = loadDocument(this._settings);
            this._renderLayouts();
            return false;
        }
    }

    _toggleLayout(id, active) {
        this._commit(doc => {
            const disabled = new Set(doc.disabled_layouts);
            if (active)
                disabled.delete(id);
            else
                disabled.add(id);
            doc.disabled_layouts = doc.layout_order.filter(item => disabled.has(item));
        });
    }

    _moveLayout(id, offset) {
        this._commit(doc => {
            // Swap with the neighbour that is actually listed, skipping hidden ones.
            const visible = this._visibleLayoutIds();
            const neighbour = visible[visible.indexOf(id) + offset];
            if (neighbour === undefined)
                return;
            const from = doc.layout_order.indexOf(id);
            const to = doc.layout_order.indexOf(neighbour);
            [doc.layout_order[from], doc.layout_order[to]] = [doc.layout_order[to], doc.layout_order[from]];
        });
    }

    _confirmDelete(layout) {
        const dialog = new Adw.AlertDialog({
            heading: `¿Eliminar «${layout.name}»?`,
            body: 'Esta plantilla se borrará y no se puede deshacer.',
        });
        dialog.add_response('cancel', 'Cancelar');
        dialog.add_response('delete', 'Eliminar');
        dialog.set_response_appearance('delete', Adw.ResponseAppearance.DESTRUCTIVE);
        dialog.connect('response', (_d, response) => {
            if (response !== 'delete')
                return;
            this._commit(doc => {
                doc.custom_layouts = doc.custom_layouts.filter(item => item.id !== layout.id);
                doc.layout_order = doc.layout_order.filter(item => item !== layout.id);
                doc.disabled_layouts = doc.disabled_layouts.filter(item => item !== layout.id);
            });
        });
        dialog.present(this._window);
    }

    /**
     * Editor visual. `source`: null (nueva), objeto de plantilla (editar) o, con
     * `duplicate`, el id de un layout a copiar.
     */
    _editorDialog(source, duplicate = false) {
        const editing = source !== null && !duplicate ? source : null;
        const initialName = editing ? editing.name
            : duplicate ? `Copia de ${layoutTitle(this._doc, source)}` : 'Mi layout';
        let zones = editing ? clone(editing.zones)
            : duplicate ? Layouts.layoutZones(this._doc, source) : Layouts.presetZones('columns-3', 1 / 3);
        let selected = 0;
        const history = [];

        const dialog = new Adw.AlertDialog({
            heading: editing ? 'Editar plantilla' : duplicate ? 'Duplicar plantilla' : 'Nueva plantilla',
            body: 'Elige una forma base, selecciona una zona para dividirla o arrastra las líneas para cambiar su tamaño.',
        });
        const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 12});
        const name = new Gtk.Entry({text: initialName, placeholder_text: 'Nombre de la plantilla'});
        const style = Adw.StyleManager.get_default();

        const preview = new Gtk.DrawingArea({content_width: 420, content_height: 240, hexpand: true});
        const status = new Gtk.Label({xalign: 0, css_classes: ['dim-label']});
        const buttons = {};
        const refresh = () => {
            selected = Math.min(selected, zones.length - 1);
            status.label = `Zona ${selected + 1} de ${zones.length} seleccionada`;
            buttons.undo.sensitive = history.length > 0;
            buttons.vertical.sensitive = buttons.horizontal.sensitive = zones.length < 10;
            preview.queue_draw();
        };
        const apply = next => {
            history.push(zones);
            zones = next;
            selected = Math.min(selected, zones.length - 1);
            refresh();
        };

        preview.set_draw_func((_a, cr, width, height) => {
            const dark = style.dark;
            const accent = style.get_accent_color_rgba?.();
            const [r, g, b] = accent ? [accent.red, accent.green, accent.blue] : [0.21, 0.52, 0.89];
            cr.setSourceRGBA(...(dark ? [0.12, 0.12, 0.14, 1] : [0.88, 0.89, 0.92, 1]));
            cr.paint();
            Layouts.previewRectangles(zones, width, height).forEach((rect, i) => {
                cr.rectangle(rect.x + 3, rect.y + 3, Math.max(0, rect.width - 6), Math.max(0, rect.height - 6));
                cr.setSourceRGBA(r, g, b, i === selected ? 0.55 : 0.22);
                cr.fillPreserve();
                cr.setSourceRGBA(r, g, b, i === selected ? 1 : 0.6);
                cr.setLineWidth(i === selected ? 2 : 1);
                cr.stroke();
                cr.setSourceRGBA(...(dark ? [1, 1, 1, 0.9] : [0, 0, 0, 0.75]));
                cr.selectFontFace('Sans', 0, 1);
                cr.setFontSize(18);
                cr.moveTo(rect.x + rect.width / 2 - 5, rect.y + rect.height / 2 + 6);
                cr.showText(String(i + 1));
            });
            cr.$dispose();
        });

        // Seleccionar con clic y mover divisiones arrastrando.
        const drag = new Gtk.GestureDrag();
        let active = null;
        const fraction = (x, y) => [x / Math.max(1, preview.get_width()), y / Math.max(1, preview.get_height())];
        drag.connect('drag-begin', (_g, x, y) => {
            // Que el gesto sea nuestro y no mueva la ventana.
            drag.set_state(Gtk.EventSequenceState.CLAIMED);
            const [fx, fy] = fraction(x, y);
            active = null;
            const division = findDivision(zones, fx, fy, 0.03);
            if (division) {
                active = {division, snapshot: zones, start: division.axis === 'x' ? fx : fy, pushed: false};
                return;
            }
            const index = zones.findIndex(z => fx >= z.x && fx <= z.x + z.w && fy >= z.y && fy <= z.y + z.h);
            if (index >= 0) {
                selected = index;
                refresh();
            }
        });
        drag.connect('drag-update', (_g, dx, dy) => {
            if (!active)
                return;
            const {division, snapshot} = active;
            const delta = division.axis === 'x' ? dx / Math.max(1, preview.get_width())
                : dy / Math.max(1, preview.get_height());
            const next = moveDivision(snapshot, division, division.value + delta);
            if (!active.pushed) {
                history.push(snapshot);
                active.pushed = true;
            }
            zones = next;
            refresh();
        });
        drag.connect('drag-end', () => { active = null; });
        preview.add_controller(drag);
        const motion = new Gtk.EventControllerMotion();
        motion.connect('motion', (_c, x, y) => {
            const [fx, fy] = fraction(x, y);
            const division = findDivision(zones, fx, fy, 0.03);
            preview.set_cursor_from_name(division ? (division.axis === 'x' ? 'col-resize' : 'row-resize') : null);
        });
        preview.add_controller(motion);

        const forms = new Gtk.FlowBox({
            selection_mode: Gtk.SelectionMode.NONE,
            max_children_per_line: 3,
            min_children_per_line: 2,
            column_spacing: 6,
            row_spacing: 6,
        });
        for (const [label, preset] of PRESETS) {
            const button = new Gtk.Button({label});
            button.connect('clicked', () => {
                selected = 0;
                apply(Layouts.presetZones(preset));
            });
            forms.insert(button, -1);
        }

        const actions = new Gtk.Box({spacing: 6, homogeneous: true});
        for (const [axis, label] of [['vertical', 'Dividir en columnas'], ['horizontal', 'Dividir en filas']]) {
            const button = new Gtk.Button({label});
            button.connect('clicked', () => {
                try {
                    const next = Layouts.splitZone(zones, selected, axis);
                    apply(next);
                } catch (e) {
                    this._toast(e.message);
                }
            });
            buttons[axis] = button;
            actions.append(button);
        }
        buttons.undo = new Gtk.Button({label: 'Deshacer'});
        buttons.undo.connect('clicked', () => {
            const previous = history.pop();
            if (previous) {
                zones = previous;
                refresh();
            }
        });
        actions.append(buttons.undo);

        box.append(name);
        box.append(forms);
        box.append(preview);
        box.append(status);
        box.append(actions);
        refresh();
        dialog.set_extra_child(box);
        dialog.add_response('cancel', 'Cancelar');
        dialog.add_response('save', 'Guardar');
        dialog.set_response_appearance('save', Adw.ResponseAppearance.SUGGESTED);
        dialog.set_default_response('save');
        dialog.connect('response', (_d, response) => {
            if (response !== 'save')
                return;
            const title = name.text.trim();
            if (!title) {
                this._alert('Falta el nombre', 'Escribe un nombre para la plantilla.');
                return;
            }
            const finalZones = clone(zones);
            this._commit(doc => {
                if (editing) {
                    const target = doc.custom_layouts.find(item => item.id === editing.id);
                    if (!target)
                        throw new Error('La plantilla ya no existe.');
                    target.name = title;
                    target.zones = finalZones;
                } else {
                    const id = Layouts.nextCustomId(doc, title);
                    doc.custom_layouts.push({id, name: title, zones: finalZones});
                    doc.layout_order.push(id);
                }
            });
        });
        dialog.present(this._window);
    }

    // -------------------------------------------------------------------- Atajos

    _shortcutsPage() {
        const settings = this._settings;
        const page = new Adw.PreferencesPage({
            title: 'Atajos',
            icon_name: 'preferences-desktop-keyboard-shortcuts-symbolic',
        });

        const mode = new Adw.PreferencesGroup({title: 'Teclado'});
        page.add(mode);
        this._bindSwitch(mode, 'keyboard-snapping', 'Super + flechas al estilo Windows',
            'Mitades, cuartos, maximizar, restaurar, minimizar y mover entre monitores, igual que Win + flechas');
        const cheat = new Adw.ExpanderRow({
            title: 'Combinaciones con Super + flechas',
            subtitle: 'Mantén Super y pulsa las flechas varias veces: al soltar se abren las sugerencias',
        });
        for (const [, combo, text] of FIXED_SHORTCUTS) {
            const row = new Adw.ActionRow({title: text});
            row.add_suffix(keycaps(combo));
            cheat.add_row(row);
        }
        mode.add(cheat);

        const group = new Adw.PreferencesGroup({
            title: 'Atajos personalizables',
            description: 'Pulsa un atajo para cambiarlo. No puede repetirse ni coincidir con Super + flechas.',
        });
        page.add(group);
        const reset = new Gtk.Button({label: 'Restaurar valores', valign: Gtk.Align.CENTER});
        group.set_header_suffix(reset);

        const rows = [];

        for (const [key, title, subtitle, def] of SHORTCUT_ROWS) {
            const row = new Adw.ActionRow({title, subtitle, activatable: true});
            const holder = new Gtk.Box({valign: Gtk.Align.CENTER});
            const undo = new Gtk.Button({
                icon_name: 'edit-undo-symbolic', tooltip_text: 'Restaurar el valor predeterminado',
                valign: Gtk.Align.CENTER, css_classes: ['flat'],
            });
            undo.connect('clicked', () => this._setShortcut(key, def, title));
            row.add_suffix(holder);
            row.add_suffix(undo);
            row.connect('activated', () => this._captureShortcut(key, title));
            group.add(row);
            const sync = () => {
                let child;
                while ((child = holder.get_first_child()))
                    holder.remove(child);
                const [accel] = settings.get_strv(key);
                holder.append(accelKeycaps(accel));
                undo.sensitive = (accel ?? '') !== def;
                const others = this._conflictsFor(key, accel);
                row.subtitle = others.length ? `Atención: ${others}` : subtitle;
                row.css_classes = others.length ? ['warning'] : [];
            };
            settings.connect(`changed::${key}`, sync);
            rows.push({sync});
            sync();
        }
        this._shortcutRows = rows;
        reset.connect('clicked', () => {
            for (const [key, , , def] of SHORTCUT_ROWS)
                settings.set_strv(key, [def]);
            this._toast('Atajos restaurados');
        });
        return page;
    }

    /** Texto de aviso si `accel` choca con otro atajo (propio o de GNOME). */
    _conflictsFor(key, accel) {
        if (!accel)
            return '';
        const own = this._ownConflict(key, accel);
        if (own)
            return `se repite con «${own}»`;
        const gnome = gnomeUsersOf(accel);
        return gnome.length ? `GNOME también lo usa (${gnome.slice(0, 2).join(', ')})` : '';
    }

    /** Nombre del atajo propio o fijo que ya usa `accel`, o null. */
    _ownConflict(key, accel) {
        const norm = a => {
            const [ok, k, m] = Gtk.accelerator_parse(a);
            return ok ? Gtk.accelerator_name(k, m) : a;
        };
        const wanted = norm(accel);
        for (const [other, title] of SHORTCUT_ROWS) {
            if (other !== key && this._settings.get_strv(other).some(a => norm(a) === wanted))
                return title;
        }
        for (const [fixed, , text] of FIXED_SHORTCUTS) {
            if (norm(fixed) === wanted)
                return text.split(' · ')[0];
        }
        return null;
    }

    _setShortcut(key, accel, title) {
        if (accel) {
            const conflict = this._ownConflict(key, accel);
            if (conflict) {
                this._alert('Atajo repetido', `«${accelLabel(accel)}» ya lo usa «${conflict}». Elige otra combinación.`);
                return false;
            }
        }
        this._settings.set_strv(key, accel ? [accel] : []);
        this._toast(accel ? `${title}: ${accelLabel(accel)}` : `${title}: desactivado`);
        return true;
    }

    _captureShortcut(key, title) {
        const dialog = new Adw.AlertDialog({
            heading: title,
            body: 'Pulsa la nueva combinación.\nEsc cancela · Retroceso desactiva el atajo.',
        });
        dialog.add_response('cancel', 'Cancelar');
        const controller = new Gtk.EventControllerKey({propagation_phase: Gtk.PropagationPhase.CAPTURE});
        controller.connect('key-pressed', (_c, keyval, _keycode, state) => {
            const mods = state & Gtk.accelerator_get_default_mod_mask();
            const lower = Gdk.keyval_to_lower(keyval);
            if (!mods && keyval === Gdk.KEY_Escape) {
                dialog.close();
                return true;
            }
            if (!mods && keyval === Gdk.KEY_BackSpace) {
                this._setShortcut(key, null, title);
                dialog.close();
                return true;
            }
            if (!Gtk.accelerator_valid(lower, mods))
                return true; // solo un modificador: seguir esperando
            const needed = Gdk.ModifierType.SUPER_MASK | Gdk.ModifierType.CONTROL_MASK | Gdk.ModifierType.ALT_MASK;
            if (!(mods & needed)) {
                dialog.body = 'El atajo debe incluir Super, Ctrl o Alt.\nPulsa otra combinación.';
                return true;
            }
            const accel = Gtk.accelerator_name(lower, mods);
            const conflict = this._ownConflict(key, accel);
            if (conflict) {
                dialog.body = `«${accelLabel(accel)}» ya lo usa «${conflict}».\nPulsa otra combinación.`;
                return true;
            }
            this._setShortcut(key, accel, title);
            dialog.close();
            return true;
        });
        dialog.add_controller(controller);
        dialog.present(this._window);
    }

    /** Avisa si otra extensión de tiling/snapping está activa a la vez. */
    _addConflicts(page) {
        const shell = new Gio.Settings({schema_id: 'org.gnome.shell'});
        const enabled = shell.get_strv('enabled-extensions');
        const found = Object.keys(CONFLICTS).filter(uuid => enabled.includes(uuid));
        if (!found.length)
            return;
        const group = new Adw.PreferencesGroup({
            title: 'Hay otra extensión de tiling activada',
            description: 'También gestiona el arrastre de ventanas a los bordes y las teclas Super + flecha, ' +
                'así que las dos se pelean en cada ajuste. Desactívala para usar SnapAssist.',
        });
        page.add(group);
        for (const uuid of found) {
            const row = new Adw.ActionRow({title: CONFLICTS[uuid], subtitle: uuid});
            row.add_prefix(new Gtk.Image({icon_name: 'dialog-warning-symbolic', css_classes: ['warning']}));
            const button = new Gtk.Button({
                label: 'Desactivar',
                valign: Gtk.Align.CENTER,
                css_classes: ['destructive-action'],
            });
            button.connect('clicked', () => {
                Gio.DBus.session.call(
                    'org.gnome.Shell.Extensions', '/org/gnome/Shell/Extensions',
                    'org.gnome.Shell.Extensions', 'DisableExtension',
                    new GLib.Variant('(s)', [uuid]), null, Gio.DBusCallFlags.NONE, -1, null,
                    (conn, res) => {
                        try {
                            conn.call_finish(res);
                            row.subtitle = 'Desactivada';
                            button.sensitive = false;
                        } catch (e) {
                            row.subtitle = `No se pudo desactivar: ${e.message}`;
                        }
                    });
            });
            row.add_suffix(button);
            group.add(row);
        }
    }
}
