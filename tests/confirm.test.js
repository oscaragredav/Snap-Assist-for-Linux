// SPDX-License-Identifier: GPL-3.0-only
// SPDX-FileCopyrightText: 2026 SnapAssist contributors

import {
    ConfirmationAction,
    MoveResizeConfirmation,
    rectMatches,
} from '../extension/confirm.js';

function assert(condition, message) {
    if (!condition)
        throw new Error(message);
}

const target = {x: -960, y: 24, width: 960, height: 1056};
const originalRect = {x: 0, y: 24, width: 1920, height: 1056};
const sample = (geometry, overrides = {}) => ({
    geometry,
    monitor: 1,
    maximizedHorizontally: false,
    maximizedVertically: false,
    tiled: false,
    windowGone: false,
    ...overrides,
});
const machine = () => new MoveResizeConfirmation({
    target,
    originalRect,
    targetMonitor: 1,
});

assert(rectMatches({...target, x: target.x + 1}, target), 'one pixel must match');
assert(!rectMatches({...target, x: target.x + 2}, target), 'two pixels must fail');

let confirmation = machine();
assert(confirmation.observe(sample(target), 50).action === ConfirmationAction.WAIT,
    'first stable sample confirmed too early');
assert(confirmation.observe(sample(target), 100).status === 'confirmed',
    'second stable sample did not confirm');

confirmation = machine();
assert(confirmation.observe(sample(originalRect), 50).action === ConfirmationAction.RETRY,
    'return to previous tile did not request retry');
assert(confirmation.observe(sample(originalRect), 100).action === ConfirmationAction.WAIT,
    'previous tile retried more than once');
assert(confirmation.observe(sample(target), 150).action === ConfirmationAction.WAIT,
    'late configure confirmed without stability');
assert(confirmation.observe(sample(target), 200).status === 'confirmed',
    'late configure never stabilized');
assert(confirmation.attempts === 2, 'retry count is incorrect');

confirmation = machine();
assert(confirmation.observe(sample(target, {maximizedHorizontally: true}), 50).action ===
    ConfirmationAction.WAIT, 'partial maximization was accepted');
assert(confirmation.observe(sample(target, {tiled: true}), 1_000).status ===
    'constraint-rejected', 'tiled state was accepted at timeout');

confirmation = machine();
assert(confirmation.observe(sample(target, {monitor: 0}), 1_000).status ===
    'constraint-rejected', 'wrong monitor was accepted');

confirmation = machine();
assert(confirmation.observe({windowGone: true}, 50).status === 'window-gone',
    'closed window was not classified');

confirmation = machine();
// Pruebas de convergencia con cuadrícula discreta (Terminal / Editor)
const gridSample = {x: target.x, y: target.y, width: target.width - 8, height: target.height - 12};
confirmation = machine();
assert(confirmation.observe(sample(gridSample), 50).action === ConfirmationAction.WAIT,
    'first grid sample confirmed too early');
const gridResult = confirmation.observe(sample(gridSample), 100);
assert(gridResult.status === 'confirmed', 'grid sample must confirm after stability');
assert(gridResult.constraint === 'size-increments', 'grid sample must be classified as size-increments');

// Pruebas de convergencia con tamaño mínimo (Spotify / Electron)
const minSizeSample = {x: target.x, y: target.y, width: target.width + 160, height: target.height};
confirmation = machine();
assert(confirmation.observe(sample(minSizeSample), 50).action === ConfirmationAction.WAIT,
    'first min-size sample confirmed too early');
const minSizeResult = confirmation.observe(sample(minSizeSample), 100);
assert(minSizeResult.status === 'confirmed', 'min-size sample must confirm after stability');
assert(minSizeResult.constraint === 'minimum-size', 'min-size sample must be classified as minimum-size');

// Terminal con retícula de caracteres (celda 9x18) en una zona de 960x1056:
// queda 3 px / 6 px corta y debe aceptarse sin reintentos tras dos muestras.
const cell = {x: target.x, y: target.y, width: 954, height: 1050};
confirmation = machine();
assert(confirmation.observe(sample(cell), 50).action === ConfirmationAction.WAIT,
    'terminal grid accepted after a single sample');
const cellResult = confirmation.observe(sample(cell), 100);
assert(cellResult.status === 'confirmed' && cellResult.constraint === 'size-increments',
    'terminal grid not accepted as size-increments');
assert(confirmation.attempts === 1, 'terminal grid must not trigger a retry');

// La app salta de la geometría anterior a la retícula: se reintenta una vez y
// se acepta lo estable.
confirmation = machine();
assert(confirmation.observe(sample(originalRect), 50).action === ConfirmationAction.RETRY,
    'bounce to previous geometry must retry');
confirmation.observe(sample(cell), 100);
assert(confirmation.observe(sample(cell), 150).status === 'confirmed',
    'grid after retry not accepted');
assert(confirmation.attempts === 2, 'exactly one retry expected');

// Una muestra inestable (aún cambiando) no confirma.
confirmation = machine();
confirmation.observe(sample({...cell, width: 900}), 50);
assert(confirmation.observe(sample(cell), 100).action === ConfirmationAction.WAIT,
    'changing geometry confirmed');

// Tras cancelar no se puede observar.
confirmation = machine();
confirmation.cancel();
let threw = false;
try {
    confirmation.observe(sample(target), 10);
} catch {
    threw = true;
}
assert(threw, 'observe after cancel must throw');

print('GNOME move-resize confirmation tests passed');
