// serverWorldActions.js
import { CONFIG } from './shared/config.js';
import {
    players,
    placedBlocks,
    builtHouses,
    collapsedHouses,
    finishedHouseTiles,
    houseBlockDamage,
    objectDamage,
    destroyedObjects,
    debugObjectFootprints,
    colonies,
    getColonyByWell,
    userDb,
    doorDb,
    saveUsers,
    saveDoors,
    saveBuildings,
    saveColonies,
    syncPlayerAndSave,
    isHousePerimeterTile
} from './serverState.js';

function isTileSafeForExit(tx, ty, houseTileKeys) {
    const key = `${tx}_${ty}`;
    if (houseTileKeys.has(key)) return false;
    if (finishedHouseTiles.has(key)) return false;
    if (placedBlocks.has(key)) return false;
    const debugAnchor = debugObjectFootprints.get(key);
    if (debugAnchor && !destroyedObjects.has(debugAnchor)) return false;
    if (CONFIG.DEBUG_MODE && (tx < 1002 || tx > 1097 || ty < 1002 || ty > 1097)) return false;
    return true;
}

function findSafeHouseExitTile(house, houseTileKeys) {
    const candidates = [];

    for (const d of (house.doors || [])) {
        candidates.push({ tx: d.tx, ty: d.ty + 1 });
        candidates.push({ tx: d.tx, ty: d.ty + 2 });
        candidates.push({ tx: d.tx - 1, ty: d.ty });
        candidates.push({ tx: d.tx + 1, ty: d.ty });
        candidates.push({ tx: d.tx, ty: d.ty - 1 });
    }

    for (const t of house.tiles) {
        candidates.push(
            { tx: t.tx, ty: t.ty + 1 },
            { tx: t.tx, ty: t.ty - 1 },
            { tx: t.tx - 1, ty: t.ty },
            { tx: t.tx + 1, ty: t.ty }
        );
    }

    for (const c of candidates) {
        if (isTileSafeForExit(c.tx, c.ty, houseTileKeys)) return c;
    }

    const minX = house.meta?.minX ?? house.tiles[0].tx;
    const maxX = house.meta?.maxX ?? house.tiles[0].tx;
    const minY = house.meta?.minY ?? house.tiles[0].ty;
    const maxY = house.meta?.maxY ?? house.tiles[0].ty;

    for (let x = minX - 2; x <= maxX + 2; x++) {
        for (let y = minY - 2; y <= maxY + 2; y++) {
            if (isTileSafeForExit(x, y, houseTileKeys)) return { tx: x, ty: y };
        }
    }

    return { tx: minX, ty: maxY + 1 };
}

export function collapseHouse(io, houseId) {
    const house = builtHouses.get(houseId);
    if (!house || !house.tiles || house.tiles.length === 0) return;

    const houseTileKeys = new Set(house.tiles.map(t => `${t.tx}_${t.ty}`));
    const exitTile = findSafeHouseExitTile(house, houseTileKeys);
    const exitX = exitTile.tx * CONFIG.TILE_SIZE;
    const exitY = exitTile.ty * CONFIG.TILE_SIZE;

    const relocatedPlayers = [];
    for (const [id, p] of Object.entries(players)) {
        if (!p) continue;
        const feetTX = Math.floor((p.x + 8) / CONFIG.TILE_SIZE);
        const feetTY = Math.floor((p.y + 15) / CONFIG.TILE_SIZE);
        const centerTX = Math.floor((p.x + 8) / CONFIG.TILE_SIZE);
        const centerTY = Math.floor((p.y + 8) / CONFIG.TILE_SIZE);

        if (houseTileKeys.has(`${feetTX}_${feetTY}`) || houseTileKeys.has(`${centerTX}_${centerTY}`)) {
            p.x = exitX;
            p.y = exitY;
            p.z = 0;
            p.dir = 'South';
            p.isMoving = false;
            p.isWindingUp = false;
            syncPlayerAndSave(id);
            relocatedPlayers.push({ id, x: exitX, y: exitY });
        }
    }

    let userDbChanged = false;
    for (const wallet of Object.keys(userDb)) {
        const u = userDb[wallet];
        if (!u || u.x === undefined || u.y === undefined) continue;
        const uFeetTX = Math.floor((u.x + 8) / CONFIG.TILE_SIZE);
        const uFeetTY = Math.floor((u.y + 15) / CONFIG.TILE_SIZE);
        const uCenterTX = Math.floor((u.x + 8) / CONFIG.TILE_SIZE);
        const uCenterTY = Math.floor((u.y + 8) / CONFIG.TILE_SIZE);

        if (houseTileKeys.has(`${uFeetTX}_${uFeetTY}`) || houseTileKeys.has(`${uCenterTX}_${uCenterTY}`)) {
            u.x = exitX;
            u.y = exitY;
            u.z = 0;
            userDbChanged = true;
        }
    }
    if (userDbChanged) saveUsers();

    const plainTiles = house.tiles.map(t => ({ tx: t.tx, ty: t.ty }));
    collapsedHouses.set(houseId, { id: houseId, tiles: plainTiles });
    builtHouses.delete(houseId);

    for (const d of (house.doors || [])) {
        delete doorDb[`${d.tx}_${d.ty}`];
    }

    const RUIN_VARIANTS = ['house_logs', 'house_beams', 'house_rubble', 'wood'];
    const ruins = [];

    for (const { tx, ty } of plainTiles) {
        const key = `${tx}_${ty}`;
        finishedHouseTiles.delete(key);
        houseBlockDamage.delete(key);

        const hash = Math.abs((tx * 73856093) ^ (ty * 19349663));
        const ruinType = RUIN_VARIANTS[hash % RUIN_VARIANTS.length];
        const ruin = {
            gx: tx,
            gy: ty,
            type: 'HOUSE_WRECKAGE',
            ruinType,
            width: 1,
            height: 1,
            source: 'house'
        };
        destroyedObjects.set(key, ruin);
        ruins.push(ruin);
    }

    saveDoors();
    saveBuildings();

    io.emit('houseCollapsed', {
        houseId,
        tiles: plainTiles,
        ruins,
        exitTile,
        relocatedPlayers
    });
}

export function damageHouseBlock(io, tx, ty, damage) {
    if (!isHousePerimeterTile(tx, ty)) return false;

    const key = `${tx}_${ty}`;
    const houseId = finishedHouseTiles.get(key);
    const house = builtHouses.get(houseId);
    const tileRec = house?.tiles?.find(t => t.tx === tx && t.ty === ty);
    const isDoor = !!(tileRec?.isDoor || tileRec?.tileID === 49 || tileRec?.tileID === 35);

    let state = houseBlockDamage.get(key);
    if (state && state.broken) return false;

    if (!state) {
        const maxHp = isDoor ? 50 : 80;
        state = { tx, ty, houseId, hp: maxHp, maxHp, broken: false };
    }

    state.hp = Math.max(0, state.hp - Math.max(1, damage));
    if (state.hp <= 0) {
        state.hp = 0;
        state.broken = true;
    }

    houseBlockDamage.set(key, state);

    if (state.broken && house) {
        const perimeterTiles = house.tiles.filter(t => isHousePerimeterTile(t.tx, t.ty));
        const allWallsBroken = perimeterTiles.length > 0 && perimeterTiles.every(
            t => houseBlockDamage.get(`${t.tx}_${t.ty}`)?.broken
        );
        if (allWallsBroken) {
            collapseHouse(io, houseId);
            return true;
        }
    }

    saveBuildings();
    io.emit('buildingBlockDamaged', state);
    return true;
}

export function damageDestructibleObject(io, target, damage) {
    if (!target || !target.config) return false;

    const anchorKey = `${target.gx}_${target.gy}`;
    if (destroyedObjects.has(anchorKey)) return false;

    let state = objectDamage.get(anchorKey);
    if (state && state.destroyed) return false;

    if (!state) {
        state = {
            gx: target.gx,
            gy: target.gy,
            type: target.type,
            hp: target.config.maxHp,
            maxHp: target.config.maxHp,
            destroyed: false
        };
    }

    state.hp = Math.max(0, state.hp - Math.max(1, damage));

    if (state.hp > 0) {
        objectDamage.set(anchorKey, state);
        saveBuildings();
        io.emit('objectDamaged', state);
        return true;
    }

    state.hp = 0;
    state.destroyed = true;
    objectDamage.set(anchorKey, state);

    const ruinRecord = {
        gx: target.gx,
        gy: target.gy,
        type: target.type,
        ruinType: target.config.ruinType,
        width: target.config.width,
        height: target.config.height,
        source: target.source
    };
    destroyedObjects.set(anchorKey, ruinRecord);

    if (target.source === 'placed') {
        placedBlocks.delete(anchorKey);
        io.emit('blockRemoved', { tx: target.gx, ty: target.gy });
    }

    // Safely drop any player standing atop a destroyed Outpost
    if (ruinRecord.type === 'OUTPOST') {
        for (const [id, p] of Object.entries(players)) {
            if (p && (p.z || 0) > 0 && p.outpostGY === ruinRecord.gy) {
                p.z = 0;
                p.outpostGY = undefined;
                p.y = ruinRecord.gy * CONFIG.TILE_SIZE + 9;
                syncPlayerAndSave(id);
            }
        }
    }

    saveBuildings();
    io.emit('objectDestroyed', ruinRecord);

    if (ruinRecord.type === 'WELL_OBJECT') {
        const col = getColonyByWell(ruinRecord.gx, ruinRecord.gy);
        if (col) {
            for (const [id, p] of Object.entries(players)) {
                if (p && p.colonyId === col.id) {
                    p.colonyId = null;
                    syncPlayerAndSave(id);
                }
            }
            let usersChanged = false;
            for (const wallet of col.members) {
                if (userDb[wallet] && userDb[wallet].colonyId === col.id) {
                    userDb[wallet].colonyId = null;
                    usersChanged = true;
                }
            }
            if (usersChanged) saveUsers();

            colonies.delete(col.id);
            saveColonies();
            io.emit('colonyDisbanded', {
                colonyId: col.id,
                reason: `${col.name}'s well was destroyed! The colony has fallen.`
            });
        }
    }

    return true;
}

export function repairHouseBlock(io, tx, ty, amount = 40) {
    if (!isHousePerimeterTile(tx, ty)) {
        return { ok: false, reason: 'No repairable house block here.' };
    }

    const key = `${tx}_${ty}`;
    const state = houseBlockDamage.get(key);
    if (!state || state.broken) {
        return { ok: false, reason: 'That block is already broken or undamaged.' };
    }
    if (state.hp >= state.maxHp) {
        return { ok: false, reason: 'That block is already at full health.' };
    }

    state.hp = Math.min(state.maxHp, state.hp + Math.max(1, amount));
    if (state.hp >= state.maxHp) {
        houseBlockDamage.delete(key);
    } else {
        houseBlockDamage.set(key, state);
    }

    saveBuildings();
    io.emit('buildingBlockDamaged', { ...state });
    return { ok: true, state };
}

export function repairDestructibleObject(io, target, amount = 40) {
    if (!target || !target.config) {
        return { ok: false, reason: 'No repairable object found.' };
    }

    const anchorKey = `${target.gx}_${target.gy}`;
    if (destroyedObjects.has(anchorKey)) {
        return { ok: false, reason: 'That object is already destroyed.' };
    }

    const state = objectDamage.get(anchorKey);
    if (!state || state.destroyed) {
        return { ok: false, reason: 'That object is already destroyed or undamaged.' };
    }
    if (state.hp >= state.maxHp) {
        return { ok: false, reason: 'That object is already at full health.' };
    }

    state.hp = Math.min(state.maxHp, state.hp + Math.max(1, amount));
    if (state.hp >= state.maxHp) {
        objectDamage.delete(anchorKey);
    } else {
        objectDamage.set(anchorKey, state);
    }

    saveBuildings();
    io.emit('objectDamaged', { ...state });
    return { ok: true, state };
}