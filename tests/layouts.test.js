// SPDX-License-Identifier: GPL-3.0-only
// SPDX-FileCopyrightText: 2026 SnapAssist contributors

import {
    defaultDocument,
    effectiveLayouts,
    parseCustomLayouts,
    duplicateLayout,
    inferPreset,
    layoutZones,
    mutateDocument,
    nextCustomId,
    normalizeDocument,
    presetZones,
    previewRectangles,
    resizeZone,
    splitZone,
    splitColumns,
    validateDocument,
} from '../extension/layouts.js';

const document = defaultDocument();
duplicateLayout(document, 'builtin:halves', 'custom:copy', 'Copia');
if (document.custom_layouts[0].zones.length !== 2)
    throw new Error('duplicate failed');
if (layoutZones(document, 'builtin:half-and-quarters').length !== 3)
    throw new Error('builtin geometry does not match runtime layout');
if (nextCustomId(document, 'Cópia Fácil') !== 'custom:copia-facil')
    throw new Error('automatic custom id failed');
document.custom_layouts.push({id: 'custom:copia-facil', name: 'Una', zones: splitColumns([1])});
document.layout_order.push('custom:copia-facil');
if (nextCustomId(document, 'Copia facil') !== 'custom:copia-facil-2')
    throw new Error('automatic custom id collision failed');
const weighted = presetZones('columns-2', 0.7);
if (weighted[0].w !== 0.7 || Math.abs(weighted[1].w - 0.3) > 1e-9)
    throw new Error('visual preset ratio failed');
if (presetZones('main-top', 0.6).length !== 3)
    throw new Error('visual main preset failed');
const inferredPreset = inferPreset(presetZones('main-left', 0.65));
if (inferredPreset?.preset !== 'main-left' || inferredPreset.ratio !== 0.65)
    throw new Error('visual preset inference failed');
document.custom_layouts.push({id: 'custom:three', name: 'Tres', zones: splitColumns([1, 1, 1])});
document.layout_order.push('custom:three');
validateDocument(document);
normalizeDocument(JSON.parse(JSON.stringify(document)));
const preview = previewRectangles(splitColumns([1, 2]), 900, 600);
if (preview[0].width !== 300 || preview[1].x !== 300 || preview[1].width !== 600)
    throw new Error('preview geometry does not match normalized zones');
const divided = splitZone([{x: 0, y: 0, w: 1, h: 1}], 0, 'vertical');
if (divided.length !== 2 || divided[1].x !== 0.5)
    throw new Error('graphical split geometry failed');
const resized = resizeZone(divided, 0, {x: 0, y: 0, w: 0.4, h: 1});
if (resized[0].w !== 0.4)
    throw new Error('graphical resize geometry failed');

const duplicateShortcuts = defaultDocument();
duplicateShortcuts.shortcuts.help = duplicateShortcuts.shortcuts.layout_menu;
try {
    validateDocument(duplicateShortcuts);
    throw new Error('duplicate shortcut accepted');
} catch (error) {
    if (!error.message.includes('duplicados')) throw error;
}

const transactional = defaultDocument();
const beforeInvalidMutation = JSON.stringify(transactional);
try {
    mutateDocument(transactional, candidate => {
        candidate.shortcuts.help = candidate.shortcuts.layout_menu;
    });
    throw new Error('invalid transactional mutation accepted');
} catch (error) {
    if (!error.message.includes('duplicados')) throw error;
}
if (JSON.stringify(transactional) !== beforeInvalidMutation)
    throw new Error('invalid mutation changed the original document');

const beforeInvalidDuplicate = JSON.stringify(transactional);
try {
    duplicateLayout(transactional, 'builtin:halves', 'INVALID', 'Copia inválida');
    throw new Error('invalid duplicate accepted');
} catch (error) {
    if (!error.message.includes('inválido')) throw error;
}
if (JSON.stringify(transactional) !== beforeInvalidDuplicate)
    throw new Error('invalid duplicate changed the original document');

// -- effectiveLayouts ---------------------------------------------------------
const fake = (values = {}) => ({
    get_string: k => values[k] ?? '[]',
    get_strv: k => values[k] ?? [],
});
const wide = {x: 0, y: 0, width: 1920, height: 1080};
const ids = list => list.map(l => l.id);
const base = effectiveLayouts(wide, fake());
if (base.length !== 6 || base[0].id !== 'builtin:halves')
    throw new Error('default effective layouts');
const custom = JSON.stringify([
    {id: 'custom:ide', name: 'IDE', zones: [{x: 0, y: 0, w: 0.7, h: 1}, {x: 0.7, y: 0, w: 0.3, h: 1}]},
    {id: 'custom:bad', name: 'Bad', zones: [{x: 0, y: 0, w: 0.5, h: 1}]},
    {id: 'nope', name: 'Bad id', zones: [{x: 0, y: 0, w: 1, h: 1}]},
    {id: 'custom:noname', name: ' ', zones: [{x: 0, y: 0, w: 1, h: 1}]},
]);
const withCustom = effectiveLayouts(wide, fake({'custom-layouts': custom}));
if (withCustom.length !== 7 || withCustom[6].id !== 'custom:ide')
    throw new Error('custom layout appended / invalid dropped');
const ordered = effectiveLayouts(wide, fake({
    'custom-layouts': custom,
    'layout-order': ['custom:ide', 'builtin:quarters'],
    'disabled-layouts': ['builtin:halves', 'builtin:half-half'],
}));
if (ids(ordered).slice(0, 2).join() !== 'custom:ide,builtin:quarters' || ids(ordered).includes('builtin:halves'))
    throw new Error(`order/disabled: ${ids(ordered)}`);
const allOff = effectiveLayouts(wide, fake({'disabled-layouts': base.map(l => l.id)}));
if (allOff.length !== base.length)
    throw new Error('never empty');
const legacy = effectiveLayouts(wide, fake({'layout-order': ['builtin:grid-2x2']}));
if (legacy[0].id !== 'builtin:quarters')
    throw new Error('legacy ids mapped');
if (parseCustomLayouts('not json').length || parseCustomLayouts('{}').length)
    throw new Error('garbage JSON must give []');
if (effectiveLayouts({x: 0, y: 0, width: 1080, height: 1920}, fake())[0].id !== 'builtin:rows-halves')
    throw new Error('portrait built-ins');
if (effectiveLayouts(wide, {get_string() { throw new Error('x'); }, get_strv() { throw new Error('x'); }}).length !== 6)
    throw new Error('settings errors tolerated');

print('GNOME settings document tests passed');

// Small screens get every built-in too (the user hides what they do not want).
const small = effectiveLayouts({x: 0, y: 0, width: 1366, height: 768}, fake());
if (small.length !== 6)
    throw new Error(`pantalla pequeña: se esperaban 6 layouts, hay ${small.length}`);
console.log('small-screen layouts ok');
