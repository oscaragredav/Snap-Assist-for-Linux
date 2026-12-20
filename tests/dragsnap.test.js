// SPDX-License-Identifier: GPL-3.0-only
// SPDX-FileCopyrightText: 2026 SnapAssist contributors

import {edgeName, sharedEdge} from '../extension/dragMath.js';

function assert(c, m) {
    if (!c)
        throw new Error(m);
}
const eq = (a, b, m) => assert(a === b, `${m}: got ${a}, expected ${b}`);

// Two monitors, different sizes, vertically offset: A 1920x1080 at 0,0; B 2560x1440 at 1920,-200.
const mons = [{x: 0, y: 0, width: 1920, height: 1080}, {x: 1920, y: -200, width: 2560, height: 1440}];

eq(edgeName(mons, 0, 0, 540, {near: false, scale: 1}), 'left', 'touch left edge');
eq(edgeName(mons, 0, 5, 540, {near: false, scale: 1}), null, 'not touching, near off');
eq(edgeName(mons, 0, 20, 540, {near: true, scale: 1}), 'left', 'near on');
eq(edgeName(mons, 0, 40, 540, {near: true, scale: 1}), null, 'beyond near');
eq(edgeName(mons, 0, 40, 540, {near: true, scale: 2}), 'left', 'near scales with monitor scale');
eq(edgeName(mons, 0, 900, 0, {near: false, scale: 1}), 'maximize', 'top maximizes');
eq(edgeName(mons, 0, 900, 0, {near: false, scale: 1, allowTop: false}), null, 'top blocked');
eq(edgeName(mons, 0, 0, 0, {near: false, scale: 1}), 'top-left', 'corner');
eq(edgeName(mons, 0, 1919, 1079, {near: false, scale: 1}), 'bottom-right', 'corner br');

// Shared edge: right of A touches B across y in [0,1080): pointer 1px short still counts (8px slack).
eq(sharedEdge(mons, 0, 'right', 1919, 500), true, 'A right shared');
eq(edgeName(mons, 0, 1915, 500, {near: false, scale: 1}), 'right', 'shared edge slack');
// B's left edge is shared only where A exists (y 0..1080); above A (y<0) it is a hard edge.
eq(sharedEdge(mons, 1, 'left', 1920, -100), false, 'B left above A is hard');
eq(edgeName(mons, 1, 1925, -100, {near: false, scale: 1}), null, 'no slack on hard part');
eq(edgeName(mons, 1, 1925, 500, {near: false, scale: 1}), 'left', 'slack on shared part');
// Scaled slack on a 2x monitor.
eq(edgeName(mons, 1, 1935, 500, {near: false, scale: 2}), 'left', 'shared slack scales');
print('dragsnap tests ok');
