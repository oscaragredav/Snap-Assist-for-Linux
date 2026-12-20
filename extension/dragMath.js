// SPDX-License-Identifier: GPL-2.0-or-later
// SPDX-FileCopyrightText: 2026 Jire
//
// Pure hit-testing for drag snapping (no gi:// imports, so it can be tested
// with plain gjs). All distances in the thresholds are logical px *before*
// scaling; `scale` is the effective scale factor of the monitor under the
// pointer.

// With "snap before reaching the edge" on, this close counts.
export const EDGE_NEAR = 32;
// With it off the pointer has to touch the edge, except on an edge shared
// with another monitor, where it can't stop: allow this much there.
export const EDGE_SHARED = 8;
// Corner zones reach this far along each edge (fraction of the monitor's
// shorter side, clamped).
export const CORNER_FRACTION = 0.12;
export const CORNER_MIN = 72;
export const CORNER_MAX = 240;

/**
 * Is this point of monitor `index`'s edge shared with another monitor?
 * Only the part of the edge actually touching a neighbour counts, so monitors
 * of different sizes or vertical offsets keep a hard edge where nothing is
 * next to them.
 */
export function sharedEdge(monitors, index, side, x, y) {
    const mon = monitors[index];
    if (!mon)
        return false;
    for (const [i, m] of monitors.entries()) {
        if (i === index)
            continue;
        const spansY = y >= m.y && y < m.y + m.height;
        const spansX = x >= m.x && x < m.x + m.width;
        if (side === 'left' && m.x + m.width === mon.x && spansY)
            return true;
        if (side === 'right' && m.x === mon.x + mon.width && spansY)
            return true;
        if (side === 'top' && m.y + m.height === mon.y && spansX)
            return true;
        if (side === 'bottom' && m.y === mon.y + mon.height && spansX)
            return true;
    }
    return false;
}

/**
 * Which snap zone is the pointer on? Returns 'left', 'right', 'maximize',
 * 'top-left', 'top-right', 'bottom-left', 'bottom-right' or null.
 *  monitors: [{x, y, width, height}], index: monitor under the pointer.
 *  opts: {near: bool, scale: number, allowTop: bool}
 */
export function edgeName(monitors, index, x, y, {near, scale, allowTop = true}) {
    const mon = monitors[index];
    if (!mon)
        return null;
    const s = scale || 1;
    const side = name => {
        if (near)
            return EDGE_NEAR * s;
        return sharedEdge(monitors, index, name, x, y) ? EDGE_SHARED * s : 0;
    };
    const short = Math.min(mon.width, mon.height);
    const corner = Math.min(Math.max(short * CORNER_FRACTION, CORNER_MIN * s), CORNER_MAX * s);

    const edges = {
        left: x <= mon.x + side('left'),
        right: x >= mon.x + mon.width - 1 - side('right'),
        top: y <= mon.y + side('top'),
        bottom: y >= mon.y + mon.height - 1 - side('bottom'),
    };
    const nearTop = y <= mon.y + corner, nearBottom = y >= mon.y + mon.height - 1 - corner;
    const nearLeft = x <= mon.x + corner, nearRight = x >= mon.x + mon.width - 1 - corner;

    if ((edges.left && nearTop) || (edges.top && nearLeft))
        return 'top-left';
    if ((edges.right && nearTop) || (edges.top && nearRight))
        return 'top-right';
    if ((edges.left && nearBottom) || (edges.bottom && nearLeft))
        return 'bottom-left';
    if ((edges.right && nearBottom) || (edges.bottom && nearRight))
        return 'bottom-right';
    if (edges.left)
        return 'left';
    if (edges.right)
        return 'right';
    if (edges.top && allowTop)
        return 'maximize';
    return null;
}
