// shared/destructibles.js

export const DESTRUCTIBLE_OBJECTS = {
    PALISADE_WALL:       { maxHp: 80,  width: 1, height: 1, ruinType: 'wood',       label: 'Palisade Wall' },
    PALISADE_GATE:       { maxHp: 60,  width: 1, height: 1, ruinType: 'wood',       label: 'Palisade Gate' },
    OUTPOST:             { maxHp: 140, width: 2, height: 2, ruinType: 'wood_2x2',   label: 'Outpost' },
    WELL_OBJECT:         { maxHp: 120, width: 2, height: 2, ruinType: 'stone_2x2',  label: 'Stone Well' },
    WOOD_CHOPPING_BLOCK: { maxHp: 50,  width: 1, height: 1, ruinType: 'wood',       label: 'Chopping Block' },
    BUTCHER_SPOT:        { maxHp: 50,  width: 1, height: 1, ruinType: 'desecrated', label: 'Butcher Spot' },
    CAMPFIRE:            { maxHp: 40,  width: 1, height: 1, ruinType: 'scorch',     label: 'Campfire' },
    chopping_block:      { maxHp: 50,  width: 1, height: 1, ruinType: 'wood',       label: 'Chopping Block' },
    wall:                { maxHp: 50,  width: 1, height: 1, ruinType: 'wood',       label: 'Wood Wall' },
    door:                { maxHp: 40,  width: 1, height: 1, ruinType: 'wood',       label: 'Wood Door' }
};

export function getDestructibleConfig(type) {
    return DESTRUCTIBLE_OBJECTS[type] || null;
}

export function getObjectFootprintTiles(gx, gy, width = 1, height = 1) {
    const tiles = [];
    for (let ox = 0; ox < width; ox++) {
        for (let oy = -(height - 1); oy <= 0; oy++) {
            tiles.push({ tx: gx + ox, ty: gy + oy });
        }
    }
    return tiles;
}

export function getDebugCompoundObjects() {
    const list = [
        { gx: 1049, gy: 1049, type: 'WELL_OBJECT',         meta: {} },
        { gx: 1042, gy: 1045, type: 'OUTPOST',             meta: {} },
        { gx: 1052, gy: 1047, type: 'WOOD_CHOPPING_BLOCK', meta: {} },
        { gx: 1052, gy: 1049, type: 'BUTCHER_SPOT',        meta: {} },
        { gx: 1053, gy: 1052, type: 'CAMPFIRE',            meta: {} }
    ];

    const minX = 1041;
    const maxX = 1059;
    const minY = 1043;
    const maxY = 1054;

    for (let x = minX; x <= maxX; x++) {
        for (const y of [minY, maxY]) {
            if (x === minX || x === maxX || x === 1049 || x === 1051) {
                list.push({ gx: x, gy: y, type: 'PALISADE_WALL', meta: { wallType: 'C' } });
            } else if (x === 1050) {
                list.push({ gx: x, gy: y, type: 'PALISADE_GATE', meta: { open: false } });
            } else {
                list.push({ gx: x, gy: y, type: 'PALISADE_WALL', meta: { wallType: 'H' } });
            }
        }
    }

    for (let y = minY + 1; y <= maxY - 1; y++) {
        list.push({ gx: minX, gy: y, type: 'PALISADE_WALL', meta: { wallType: 'V' } });
        list.push({ gx: maxX, gy: y, type: 'PALISADE_WALL', meta: { wallType: 'V' } });
    }

    return list;
}