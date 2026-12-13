// src/staticObjects.js

export const staticObjects = new Map();
export const solidTiles = new Set();
export const outposts = new Map();
export const objectFootprints = new Map(); // key: "tx_ty", value: { gx, gy, type }

export function registerObject(gx, gy, type, metadata = {}) {
    const key = (gx * 10000) + gy;
    staticObjects.set(key, { type, ...metadata });

    if (type === 'WELL_OBJECT' || type === 'OUTPOST') {
        if (type === 'OUTPOST') outposts.set(`${gx}_${gy}`, { gx, gy });
        for (let ox = 0; ox < 2; ox++) {
            for (let oy = -1; oy <= 0; oy++) {
                solidTiles.add(`${gx + ox}_${gy + oy}`);
                objectFootprints.set(`${gx + ox}_${gy + oy}`, { gx, gy, type });
            }
        }
        return;
    }

    objectFootprints.set(`${gx}_${gy}`, { gx, gy, type });

    if (type === 'RANCH_FENCE') {
        if (metadata.fenceType !== 'G' || !metadata.open) {
            solidTiles.add(`${gx}_${gy}`);
        }
    }

    if (type === 'PALISADE_WALL' || type === 'BUTCHER_SPOT' || type === 'CAMPFIRE' || type === 'WOOD_CHOPPING_BLOCK') {
        solidTiles.add(`${gx}_${gy}`);
    }

    if (type === 'PALISADE_GATE' && !metadata.open) {
        solidTiles.add(`${gx}_${gy}`);
    }
}

export function removeObject(gx, gy) {
    const key = (gx * 10000) + gy;
    const existing = staticObjects.get(key);

    staticObjects.delete(key);
    outposts.delete(`${gx}_${gy}`);
    solidTiles.delete(`${gx}_${gy}`);
    objectFootprints.delete(`${gx}_${gy}`);

    if (existing && (existing.type === 'OUTPOST' || existing.type === 'WELL_OBJECT')) {
        for (let ox = 0; ox < 2; ox++) {
            for (let oy = -1; oy <= 0; oy++) {
                solidTiles.delete(`${gx + ox}_${gy + oy}`);
                objectFootprints.delete(`${gx + ox}_${gy + oy}`);
            }
        }
    }
}

export function setGateState(gx, gy, open) {
    const key = (gx * 10000) + gy;
    const obj = staticObjects.get(key);
    const isGate = obj && (
        (obj.type === 'RANCH_FENCE' && obj.fenceType === 'G') ||
        obj.type === 'PALISADE_GATE'
    );
    if (isGate) {
        obj.open = open;
        if (open) solidTiles.delete(`${gx}_${gy}`);
        else solidTiles.add(`${gx}_${gy}`);
    }
}

export function getObjectAt(gx, gy) {
    if (staticObjects.size === 0) return null;
    return staticObjects.get((gx * 10000) + gy);
}

export function getObjectFootprintAt(tx, ty) {
    return objectFootprints.get(`${tx}_${ty}`) || null;
}