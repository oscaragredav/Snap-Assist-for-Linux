// SPDX-License-Identifier: GPL-3.0-only
// SPDX-FileCopyrightText: 2026 SnapAssist contributors

import {convertLegacyDocument, convertLegacyShortcut} from '../extension/migrate.js';

const eq = (a, b, msg) => {
    if (JSON.stringify(a) !== JSON.stringify(b))
        throw new Error(`${msg}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
};

eq(convertLegacyShortcut('super+alt+tab'), '<Super><Alt>Tab', 'tab');
eq(convertLegacyShortcut('Super+Z'), '<Super>z', 'letra');
eq(convertLegacyShortcut('ctrl+shift+super+slash'), '<Super><Control><Shift>slash', 'orden');
eq(convertLegacyShortcut('z'), null, 'sin modificador');
eq(convertLegacyShortcut('hyper+z'), null, 'modificador desconocido');
eq(convertLegacyShortcut(5), null, 'tipo');

const zones = [{x: 0, y: 0, w: 0.5, h: 1}, {x: 0.5, y: 0, w: 0.5, h: 1}];
const out = convertLegacyDocument({
    version: 1,
    shortcuts: {layout_menu: 'super+l', snap_groups: 'super+alt+g', help: 'super+h'},
    custom_layouts: [{id: 'custom:a', name: 'A', zones}, {basura: 1}],
    layout_order: ['custom:a', 'builtin:half-half'],
    disabled_layouts: ['builtin:grid-2x2'],
});
eq(out['show-snap-layouts'], ['<Super>l'], 'layout_menu');
eq(out['focus-group'], ['<Super><Alt>g'], 'snap_groups');
eq(JSON.parse(out['custom-layouts']), [{id: 'custom:a', name: 'A', zones}], 'custom');
eq(out['layout-order'], ['custom:a', 'builtin:half-half'], 'orden');
eq(out['disabled-layouts'], ['builtin:grid-2x2'], 'disabled');
if ('help' in out)
    throw new Error('help debe ignorarse');
eq(convertLegacyDocument({version: 1}), {}, 'vacío');
let threw = false;
try { convertLegacyDocument({version: 2}); } catch { threw = true; }
if (!threw)
    throw new Error('versión 2 debe fallar');
print('migrate.test.js OK');
