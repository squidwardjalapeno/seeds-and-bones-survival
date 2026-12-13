// serverSimulation.js
import { CONFIG } from './shared/config.js';
import { ITEM_TYPES, createItem } from './shared/items.js';
import { DESTRUCTIBLE_OBJECTS, getObjectFootprintTiles } from './shared/destructibles.js';
import {
    players,
    userDb,
    choppedTrees,
    treeHealth,
    wildlife,
    pendingWildlifeRespawns,
    allocateWildlifeId,
    placedBlocks,
    builtHouses,
    finishedHouseTiles,
    houseBlockDamage,
    objectDamage,
    destroyedObjects,
    debugStaticObjects,
    debugObjectFootprints,
    colonies,
    isHousePerimeterTile,
    resolveServerDestructibleObject,
    saveUsers,
    saveColonies,
    syncPlayerAndSave
} from './serverState.js';
import {
    damageHouseBlock,
    damageDestructibleObject,
    repairHouseBlock,
    repairDestructibleObject
} from './serverWorldActions.js';

const DIRS = [
    { name: 'East',      dx: 1,  dy: 0 },
    { name: 'SouthEast', dx: 1,  dy: 1 },
    { name: 'South',     dx: 0,  dy: 1 },
    { name: 'SouthWest', dx: -1, dy: 1 },
    { name: 'West',      dx: -1, dy: 0 },
    { name: 'NorthWest', dx: -1, dy: -1 },
    { name: 'North',     dx: 0,  dy: -1 },
    { name: 'NorthEast', dx: 1,  dy: -1 }
];

const CARDINALS = [
    [0, 1], [0, -1], [1, 0], [-1, 0]
];

function getCompassDir(dx, dy) {
    const angle = Math.atan2(dy, dx);
    const idx = Math.round(angle / (Math.PI / 4));
    return DIRS[((idx % 8) + 8) % 8].name;
}

function isTileBlockedForWildlife(tx, ty) {
    const key = `${tx}_${ty}`;
    if (placedBlocks.has(key) || finishedHouseTiles.has(key)) return true;

    if (CONFIG.DEBUG_MODE) {
        if (tx < 1002 || tx > 1097 || ty < 1002 || ty > 1097) return true;
        if (tx >= 1040 && tx <= 1060 && ty >= 1042 && ty <= 1055) return true;
    }
    return false;
}

function spawnSquirrelNear(px, py, minTiles = 4, maxTiles = 16) {
    for (let attempt = 0; attempt < 25; attempt++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = (minTiles + Math.random() * (maxTiles - minTiles)) * CONFIG.TILE_SIZE;
        const x = Math.round(px + Math.cos(angle) * dist);
        const y = Math.round(py + Math.sin(angle) * dist);
        const tx = Math.floor((x + 8) / CONFIG.TILE_SIZE);
        const ty = Math.floor((y + 8) / CONFIG.TILE_SIZE);

        if (isTileBlockedForWildlife(tx, ty)) continue;

        const id = allocateWildlifeId();
        wildlife.set(id, {
            id,
            type: 'squirrel',
            x,
            y,
            homeX: x,
            homeY: y,
            targetX: x,
            targetY: y,
            dir: DIRS[Math.floor(Math.random() * DIRS.length)].name,
            animFrame: 0,
            animTimer: 0,
            isMoving: false,
            hp: 10,
            maxHp: 10,
            speed: 44 + Math.random() * 14,
            stateTimer: 0.5 + Math.random() * 2.0
        });
        return true;
    }
    return false;
}

function ensureWildlifePopulation() {
    const onlinePlayers = Object.values(players).filter(p => p && !p.isOffline);
    if (onlinePlayers.length === 0) return;

    const targetCount = CONFIG.DEBUG_MODE
        ? Math.max(0, 14 - pendingWildlifeRespawns.length)
        : Math.max(0, Math.min(20, onlinePlayers.length * 4) - pendingWildlifeRespawns.length);

    const squirrelCount = Array.from(wildlife.values()).filter(w => w.type === 'squirrel').length;
    if (squirrelCount >= targetCount) return;

    if (CONFIG.DEBUG_MODE) {
        const anchor = squirrelCount < 5
            ? { x: 1050 * CONFIG.TILE_SIZE, y: 1052 * CONFIG.TILE_SIZE, min: 12, max: 22 }
            : { x: 1050 * CONFIG.TILE_SIZE, y: 1052 * CONFIG.TILE_SIZE, min: 15, max: 42 };
        spawnSquirrelNear(anchor.x, anchor.y, anchor.min, anchor.max);
    } else {
        const landPlayers = onlinePlayers.filter(p => p.currentTileID !== 17);
        if (landPlayers.length === 0) return;
        const p = landPlayers[Math.floor(Math.random() * landPlayers.length)];
        spawnSquirrelNear(p.x, p.y, 6, 16);
    }
}

function updateWildlifeAI(dt) {
    for (const s of wildlife.values()) {
        if (s.type !== 'squirrel') continue;

        s.stateTimer -= dt;

        if (s.isMoving) {
            const dx = s.targetX - s.x;
            const dy = s.targetY - s.y;
            const dist = Math.hypot(dx, dy);

            if (dist <= 1.5 || s.stateTimer <= 0) {
                s.isMoving = false;
                s.animFrame = 0;
                s.stateTimer = 1.0 + Math.random() * 2.5;
                continue;
            }

            const step = Math.min(dist, s.speed * dt);
            const nextX = s.x + (dx / dist) * step;
            const nextY = s.y + (dy / dist) * step;
            const ntx = Math.floor((nextX + 8) / CONFIG.TILE_SIZE);
            const nty = Math.floor((nextY + 8) / CONFIG.TILE_SIZE);

            if (isTileBlockedForWildlife(ntx, nty)) {
                s.isMoving = false;
                s.animFrame = 0;
                s.stateTimer = 0.8 + Math.random() * 1.4;
                continue;
            }

            s.x = nextX;
            s.y = nextY;
            s.dir = getCompassDir(dx, dy);
            s.animTimer += dt * 9;
            s.animFrame = Math.floor(s.animTimer) % 4;
        } else if (s.stateTimer <= 0) {
            const angle = Math.random() * Math.PI * 2;
            const dist = (2 + Math.random() * 5) * CONFIG.TILE_SIZE;

            const candX = s.homeX + Math.cos(angle) * dist;
            const candY = s.homeY + Math.sin(angle) * dist;
            const tx = Math.floor((candX + 8) / CONFIG.TILE_SIZE);
            const ty = Math.floor((candY + 8) / CONFIG.TILE_SIZE);

            if (!isTileBlockedForWildlife(tx, ty)) {
                s.targetX = candX;
                s.targetY = candY;
                s.isMoving = true;
                s.stateTimer = 2.0 + Math.random() * 2.0;
            } else {
                s.stateTimer = 0.5 + Math.random();
            }
        }
    }
}

// ==========================================
// ⚔️ HOBBIT RAID EVENT & SAPPER AI
// ==========================================
function isPalisadeGateOpenForPlayer(gx, gy) {
    const gateX = gx * 16 + 8;
    const gateY = gy * 16 + 8;
    for (const p of Object.values(players)) {
        if (!p || p.isOffline || p.hp <= 0) continue;
        if (Math.hypot((p.x + 8) - gateX, (p.y + 15) - gateY) <= 32) {
            return true;
        }
    }
    return false;
}

function getWellFootprintAt(tx, ty) {
    for (const col of colonies.values()) {
        const key = `${col.wellGX}_${col.wellGY}`;
        if (destroyedObjects.has(key)) continue;
        if ((tx === col.wellGX || tx === col.wellGX + 1) &&
            (ty === col.wellGY - 1 || ty === col.wellGY)) {
            return {
                gx: col.wellGX,
                gy: col.wellGY,
                type: 'WELL_OBJECT',
                source: 'static',
                config: DESTRUCTIBLE_OBJECTS.WELL_OBJECT
            };
        }
    }
    return null;
}

function inspectTileForRaider(tx, ty) {
    if (CONFIG.DEBUG_MODE) {
        if (tx < 1001 || tx > 1098 || ty < 1001 || ty > 1098) {
            return { passable: false, cost: Infinity, destructible: null };
        }
    } else {
        const limit = CONFIG.MAP_SIZE * 100;
        if (tx < 1 || tx >= limit - 1 || ty < 1 || ty >= limit - 1) {
            return { passable: false, cost: Infinity, destructible: null };
        }
    }

    const key = `${tx}_${ty}`;

    // 1. Player-placed blocks (walls, doors, chopping blocks)
    const placed = placedBlocks.get(key);
    if (placed && DESTRUCTIBLE_OBJECTS[placed.type] && !destroyedObjects.has(key)) {
        const isDoor = placed.type === 'door';
        return {
            passable: false,
            cost: isDoor ? 4 : 14,
            destructible: {
                kind: 'object',
                tx,
                ty,
                target: {
                    gx: tx,
                    gy: ty,
                    type: placed.type,
                    source: 'placed',
                    config: DESTRUCTIBLE_OBJECTS[placed.type]
                }
            }
        };
    }

    // 2. Finished house perimeter walls & doors
    const houseId = finishedHouseTiles.get(key);
    if (houseId) {
        if (isHousePerimeterTile(tx, ty)) {
            if (!houseBlockDamage.get(key)?.broken) {
                const house = builtHouses.get(houseId);
                const tileRec = house?.tiles?.find(t => t.tx === tx && t.ty === ty);
                const isDoor = !!(tileRec?.isDoor || tileRec?.tileID === 49 || tileRec?.tileID === 35);
                return {
                    passable: false,
                    cost: isDoor ? 4 : 16,
                    destructible: { kind: 'houseBlock', tx, ty }
                };
            }
        }
        return { passable: true, cost: 1, destructible: null };
    }

    // 3. Fort / debug compound objects (palisades, gates, outpost, well, stations)
    const debugAnchor = debugObjectFootprints.get(key);
    if (debugAnchor && !destroyedObjects.has(debugAnchor)) {
        const obj = debugStaticObjects.get(debugAnchor);
        const cfg = obj ? DESTRUCTIBLE_OBJECTS[obj.type] : null;
        if (obj && cfg) {
            if (obj.type === 'PALISADE_GATE' && isPalisadeGateOpenForPlayer(obj.gx, obj.gy)) {
                return { passable: true, cost: 1, destructible: null };
            }
            const cost = obj.type === 'PALISADE_GATE' ? 4 : obj.type === 'PALISADE_WALL' ? 16 : 12;
            return {
                passable: false,
                cost,
                destructible: {
                    kind: 'object',
                    tx,
                    ty,
                    target: {
                        gx: obj.gx,
                        gy: obj.gy,
                        type: obj.type,
                        source: 'static',
                        config: cfg
                    }
                }
            };
        }
    }

    // 4. Colony well in procedural mode
    const wellTarget = getWellFootprintAt(tx, ty);
    if (wellTarget) {
        return {
            passable: false,
            cost: 12,
            destructible: {
                kind: 'object',
                tx,
                ty,
                target: wellTarget
            }
        };
    }

    return { passable: true, cost: 1, destructible: null };
}

function findWalkablePath(startTX, startTY, goalTX, goalTY, maxRadius = 48, maxNodes = 5000) {
    if (startTX === goalTX && startTY === goalTY) return [];

    const minX = Math.min(startTX, goalTX) - maxRadius;
    const maxX = Math.max(startTX, goalTX) + maxRadius;
    const minY = Math.min(startTY, goalTY) - maxRadius;
    const maxY = Math.max(startTY, goalTY) + maxRadius;

    const startKey = `${startTX}_${startTY}`;
    const goalKey = `${goalTX}_${goalTY}`;
    const visited = new Set([startKey]);
    const parent = new Map();
    const queue = [{ tx: startTX, ty: startTY, key: startKey }];
    let head = 0;

    while (head < queue.length && visited.size < maxNodes) {
        const curr = queue[head++];
        if (curr.key === goalKey) {
            const path = [];
            let trace = goalKey;
            while (trace && trace !== startKey) {
                const [tx, ty] = trace.split('_').map(Number);
                path.push({ tx, ty });
                trace = parent.get(trace);
            }
            path.reverse();
            return path;
        }

        for (const [dx, dy] of CARDINALS) {
            const nx = curr.tx + dx;
            const ny = curr.ty + dy;
            if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;

            const nKey = `${nx}_${ny}`;
            if (visited.has(nKey)) continue;

            if (!inspectTileForRaider(nx, ny).passable) continue;

            visited.add(nKey);
            parent.set(nKey, curr.key);
            queue.push({ tx: nx, ty: ny, key: nKey });
        }
    }

    return null;
}

function findBreachPath(startTX, startTY, goalTX, goalTY, maxRadius = 48, maxNodes = 6000) {
    if (startTX === goalTX && startTY === goalTY) return null;

    const minX = Math.min(startTX, goalTX) - maxRadius;
    const maxX = Math.max(startTX, goalTX) + maxRadius;
    const minY = Math.min(startTY, goalTY) - maxRadius;
    const maxY = Math.max(startTY, goalTY) + maxRadius;

    const startKey = `${startTX}_${startTY}`;
    const goalKey = `${goalTX}_${goalTY}`;

    const gScore = new Map([[startKey, 0]]);
    const parent = new Map();
    const tileInfoCache = new Map();
    const closed = new Set();

    const heap = [{
        tx: startTX,
        ty: startTY,
        key: startKey,
        g: 0,
        f: Math.abs(goalTX - startTX) + Math.abs(goalTY - startTY)
    }];

    const pushHeap = (node) => {
        heap.push(node);
        let i = heap.length - 1;
        while (i > 0) {
            const p = (i - 1) >> 1;
            if (heap[p].f <= heap[i].f) break;
            [heap[p], heap[i]] = [heap[i], heap[p]];
            i = p;
        }
    };

    const popHeap = () => {
        const top = heap[0];
        const last = heap.pop();
        if (heap.length > 0) {
            heap[0] = last;
            let i = 0;
            while (true) {
                let smallest = i;
                const l = 2 * i + 1;
                const r = 2 * i + 2;
                if (l < heap.length && heap[l].f < heap[smallest].f) smallest = l;
                if (r < heap.length && heap[r].f < heap[smallest].f) smallest = r;
                if (smallest === i) break;
                [heap[i], heap[smallest]] = [heap[smallest], heap[i]];
                i = smallest;
            }
        }
        return top;
    };

    let explored = 0;
    while (heap.length > 0 && explored < maxNodes) {
        const curr = popHeap();
        if (closed.has(curr.key)) continue;
        closed.add(curr.key);
        explored++;

        if (curr.key === goalKey) {
            const fullPath = [];
            let traceKey = goalKey;
            while (traceKey && traceKey !== startKey) {
                const [tx, ty] = traceKey.split('_').map(Number);
                fullPath.push({ tx, ty, info: tileInfoCache.get(traceKey) });
                traceKey = parent.get(traceKey);
            }
            fullPath.reverse();

            const approachPath = [];
            let breachTile = null;
            for (const step of fullPath) {
                if (!step.info.passable && step.info.destructible) {
                    breachTile = {
                        tx: step.tx,
                        ty: step.ty,
                        destructible: step.info.destructible
                    };
                    break;
                }
                approachPath.push({ tx: step.tx, ty: step.ty });
            }

            if (!breachTile) return null;
            return { approachPath, breachTile };
        }

        for (const [dx, dy] of CARDINALS) {
            const nx = curr.tx + dx;
            const ny = curr.ty + dy;
            if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;

            const nKey = `${nx}_${ny}`;
            if (closed.has(nKey)) continue;

            let info = tileInfoCache.get(nKey);
            if (!info) {
                info = inspectTileForRaider(nx, ny);
                tileInfoCache.set(nKey, info);
            }

            if (!info.passable && !info.destructible) continue;

            const tentativeG = curr.g + info.cost;
            if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
                gScore.set(nKey, tentativeG);
                parent.set(nKey, curr.key);
                const h = Math.abs(goalTX - nx) + Math.abs(goalTY - ny);
                pushHeap({ tx: nx, ty: ny, key: nKey, g: tentativeG, f: tentativeG + h });
            }
        }
    }

    return null;
}

function findNearestStructureGoal(hTX, hTY) {
    const candidates = [];

    for (const [key, obj] of debugStaticObjects.entries()) {
        if (!destroyedObjects.has(key) && DESTRUCTIBLE_OBJECTS[obj.type]) {
            candidates.push({ tx: obj.gx, ty: obj.gy });
        }
    }

    for (const [key, block] of placedBlocks.entries()) {
        if (!destroyedObjects.has(key) && DESTRUCTIBLE_OBJECTS[block.type]) {
            candidates.push({ tx: block.tx, ty: block.ty });
        }
    }

    for (const house of builtHouses.values()) {
        for (const t of house.tiles) {
            if (isHousePerimeterTile(t.tx, t.ty) && !houseBlockDamage.get(`${t.tx}_${t.ty}`)?.broken) {
                candidates.push({ tx: t.tx, ty: t.ty });
            }
        }
    }

    for (const col of colonies.values()) {
        if (!destroyedObjects.has(`${col.wellGX}_${col.wellGY}`)) {
            candidates.push({ tx: col.wellGX, ty: col.wellGY });
        }
    }

    let best = null;
    let bestDist = Infinity;
    for (const c of candidates) {
        const d = Math.hypot(c.tx - hTX, c.ty - hTY);
        if (d < bestDist) {
            bestDist = d;
            best = c;
        }
    }
    return best;
}

function findHobbitSpawnTile(colony) {
    for (let attempt = 0; attempt < 80; attempt++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 14 + Math.random() * 8;
        const tx = Math.round(colony.wellGX + Math.cos(angle) * radius);
        const ty = Math.round(colony.wellGY + Math.sin(angle) * radius);

        if (CONFIG.DEBUG_MODE) {
            if (tx < 1005 || tx > 1094 || ty < 1005 || ty > 1094) continue;
            if (tx >= 1040 && tx <= 1060 && ty >= 1042 && ty <= 1055) continue;
        }

        if (finishedHouseTiles.has(`${tx}_${ty}`)) continue;
        if (inspectTileForRaider(tx, ty).passable) {
            return { tx, ty };
        }
    }

    return {
        tx: colony.wellGX,
        ty: colony.wellGY + 11
    };
}

function spawnHobbitRaider(colony) {
    const spawnTile = findHobbitSpawnTile(colony);
    const id = allocateWildlifeId();

    wildlife.set(id, {
        id,
        type: 'hobbit',
        name: 'Hobbit Raider',
        isFriendly: false,
        colonyId: colony.id,
        x: spawnTile.tx * CONFIG.TILE_SIZE,
        y: spawnTile.ty * CONFIG.TILE_SIZE,
        z: 0,
        dir: 'South',
        animFrame: 0,
        animTimer: 0,
        isMoving: false,
        isWindingUp: false,
        attackTimer: 0,
        attackCooldown: 0,
        windUpTimer: 0,
        pendingAction: null,
        hp: 40,
        maxHp: 40,
        ad: 12,
        speed: 78,
        equipment: { mainHand: createItem(ITEM_TYPES.DAGGER, 1) },
        mode: 'chase',
        path: null,
        breachTile: null,
        repathTimer: 0
    });
}

function triggerColonyRaid(io, colony) {
    colony.pendingRaidAt = null;
    colony.hasHadInitialRaid = true;

    const raidEvt = {
        id: `evt_raid_${Date.now()}`,
        type: 'RAID',
        severity: 'threat',
        title: 'Raid',
        message: `A hobbit raider is attacking ${colony.name}!`,
        timestamp: Date.now()
    };

    if (!Array.isArray(colony.eventLog)) colony.eventLog = [];
    colony.eventLog.unshift(raidEvt);
    colony.eventLog = colony.eventLog.slice(0, 20);
    saveColonies();

    io.emit('colonyUpdated', colony);
    for (const [id, p] of Object.entries(players)) {
        if (p && !p.isOffline && p.colonyId === colony.id) {
            io.to(id).emit('colonyEvent', { colonyId: colony.id, event: raidEvt });
        }
    }

    spawnHobbitRaider(colony);
}

// ==========================================
// 🌿 WANDERER JOINS EVENT & FRIENDLY AI
// ==========================================
function isInsideColonyFort(tx, ty, colony) {
    if (!colony) return false;
    if (CONFIG.DEBUG_MODE) {
        return tx >= 1042 && tx <= 1058 && ty >= 1044 && ty <= 1053;
    }
    return Math.hypot(tx - colony.wellGX, ty - colony.wellGY) <= 8;
}

function inspectTileForFriendly(tx, ty) {
    if (CONFIG.DEBUG_MODE) {
        if (tx < 1001 || tx > 1098 || ty < 1001 || ty > 1098) return false;
    } else {
        const limit = CONFIG.MAP_SIZE * 100;
        if (tx < 1 || tx >= limit - 1 || ty < 1 || ty >= limit - 1) return false;
    }

    const key = `${tx}_${ty}`;

    const placed = placedBlocks.get(key);
    if (placed && !destroyedObjects.has(key)) {
        if (placed.type === 'wall' || placed.type === 'chopping_block') return false;
    }

    if (finishedHouseTiles.has(key)) return false;

    const debugAnchor = debugObjectFootprints.get(key);
    if (debugAnchor && !destroyedObjects.has(debugAnchor)) {
        const obj = debugStaticObjects.get(debugAnchor);
        if (obj && obj.type !== 'PALISADE_GATE' && !(obj.type === 'RANCH_FENCE' && obj.fenceType === 'G')) {
            return false;
        }
    }

    if (getWellFootprintAt(tx, ty)) return false;

    return true;
}

function findFriendlyPath(startTX, startTY, goalTX, goalTY, maxRadius = 48, maxNodes = 5000, colony = null, stayInsideColony = false) {
    if (startTX === goalTX && startTY === goalTY) return [];

    const minX = Math.min(startTX, goalTX) - maxRadius;
    const maxX = Math.max(startTX, goalTX) + maxRadius;
    const minY = Math.min(startTY, goalTY) - maxRadius;
    const maxY = Math.max(startTY, goalTY) + maxRadius;

    const startKey = `${startTX}_${startTY}`;
    const goalKey = `${goalTX}_${goalTY}`;
    const visited = new Set([startKey]);
    const parent = new Map();
    const queue = [{ tx: startTX, ty: startTY, key: startKey }];
    let head = 0;

    while (head < queue.length && visited.size < maxNodes) {
        const curr = queue[head++];
        if (curr.key === goalKey) {
            const path = [];
            let trace = goalKey;
            while (trace && trace !== startKey) {
                const [tx, ty] = trace.split('_').map(Number);
                path.push({ tx, ty });
                trace = parent.get(trace);
            }
            path.reverse();
            return path;
        }

        for (const [dx, dy] of CARDINALS) {
            const nx = curr.tx + dx;
            const ny = curr.ty + dy;
            if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;

            const nKey = `${nx}_${ny}`;
            if (visited.has(nKey)) continue;

            if (stayInsideColony && colony && !isInsideColonyFort(nx, ny, colony)) continue;
            if (!inspectTileForFriendly(nx, ny)) continue;

            visited.add(nKey);
            parent.set(nKey, curr.key);
            queue.push({ tx: nx, ty: ny, key: nKey });
        }
    }

    return null;
}

function findFortTile(colony) {
    for (let attempt = 0; attempt < 50; attempt++) {
        let tx, ty;
        if (CONFIG.DEBUG_MODE) {
            tx = 1042 + Math.floor(Math.random() * 17);
            ty = 1044 + Math.floor(Math.random() * 10);
        } else {
            const angle = Math.random() * Math.PI * 2;
            const r = 2 + Math.random() * 6;
            tx = Math.round(colony.wellGX + Math.cos(angle) * r);
            ty = Math.round(colony.wellGY + Math.sin(angle) * r);
        }

        if (inspectTileForFriendly(tx, ty)) {
            return { tx, ty };
        }
    }
    return { tx: colony.wellGX, ty: colony.wellGY + 2 };
}

function spawnHobbitWanderer(colony) {
    const spawnTile = findHobbitSpawnTile(colony);
    const id = allocateWildlifeId();

    wildlife.set(id, {
        id,
        type: 'hobbit',
        name: 'Hobbit Wanderer',
        isFriendly: true,
        colonyId: colony.id,
        x: spawnTile.tx * CONFIG.TILE_SIZE,
        y: spawnTile.ty * CONFIG.TILE_SIZE,
        z: 0,
        dir: 'South',
        animFrame: 0,
        animTimer: 0,
        isMoving: false,
        isWindingUp: false,
        isRepairing: false,
        attackTimer: 0,
        hp: 40,
        maxHp: 40,
        speed: 62,
        equipment: { mainHand: null },
        inventory: [],
        maxSlots: 8,
        interactingSockets: new Set(),
        mode: 'entering',
        path: null,
        repairTarget: null,
        repairTimer: 0,
        repathTimer: 0,
        stateTimer: 0
    });
}

function triggerWandererJoins(io, colony) {
    colony.pendingWandererAt = null;
    colony.hasHadInitialWanderer = true;

    const joinEvt = {
        id: `evt_wanderer_${Date.now()}`,
        type: 'WANDERER_JOINS',
        severity: 'positive',
        title: 'Wanderer Joins',
        message: `A wandering hobbit has arrived and joined ${colony.name}!`,
        timestamp: Date.now()
    };

    if (!Array.isArray(colony.eventLog)) colony.eventLog = [];
    colony.eventLog.unshift(joinEvt);
    colony.eventLog = colony.eventLog.slice(0, 20);
    saveColonies();

    io.emit('colonyUpdated', colony);
    for (const [id, p] of Object.entries(players)) {
        if (p && !p.isOffline && p.colonyId === colony.id) {
            io.to(id).emit('colonyEvent', { colonyId: colony.id, event: joinEvt });
        }
    }

    spawnHobbitWanderer(colony);
}

function findTargetPlayerForHobbit(h) {
    const alive = Object.values(players).filter(p => p && !p.isOffline && p.hp > 0);
    if (alive.length === 0) return null;

    const colonyMembers = alive.filter(p => p.colonyId === h.colonyId);
    const pool = colonyMembers.length > 0 ? colonyMembers : alive;

    let best = null;
    let bestDist = Infinity;
    for (const p of pool) {
        const d = Math.hypot((p.x + 8) - (h.x + 8), (p.y + 15) - (h.y + 15));
        if (d < bestDist) {
            bestDist = d;
            best = p;
        }
    }
    return best;
}

function executeHobbitStrike(io, h) {
    const action = h.pendingAction;
    h.pendingAction = null;
    if (!action) return;

    if (action.kind === 'player') {
        const victim = players[action.id];
        if (!victim || victim.isOffline || victim.hp <= 0 || (victim.z || 0) >= 20) return;

        const dist = Math.hypot((victim.x + 8) - (h.x + 8), (victim.y + 15) - (h.y + 15));
        if (dist > 34) return;

        const victimArmor = Math.max(1, victim.armor || 1);
        const armorReduction = Math.pow(0.5, Math.log10(victimArmor));
        const finalDamage = Math.max(1, Math.floor((h.ad || 12) * armorReduction));

        victim.hp = Math.max(0, victim.hp - finalDamage);
        io.emit('playerHit', {
            victimId: victim.id,
            newHp: victim.hp,
            attackerId: h.id
        });

        if (victim.hp <= 0) {
            victim.hp = 0;
            if (victim.wallet && userDb[victim.wallet]) {
                userDb[victim.wallet].hp = 0;
                saveUsers();
            }
            io.emit('playerKilled', {
                victimId: victim.id,
                killerId: h.id
            });
        }
        return;
    }

    if (action.kind === 'houseBlock') {
        const dist = Math.hypot((action.tx * 16 + 8) - (h.x + 8), (action.ty * 16 + 8) - (h.y + 15));
        if (dist <= 34) {
            damageHouseBlock(io, action.tx, action.ty, h.ad || 12);
            h.repathTimer = 0;
        }
        return;
    }

    if (action.kind === 'object') {
        const dist = Math.hypot((action.tx * 16 + 8) - (h.x + 8), (action.ty * 16 + 8) - (h.y + 15));
        if (dist <= 34) {
            damageDestructibleObject(io, action.target, h.ad || 12);
            h.repathTimer = 0;
        }
    }
}

function followRaiderPath(h, dt) {
    if (!h.path || h.path.length === 0) {
        h.isMoving = false;
        h.animFrame = 0;
        return;
    }

    const nextTile = h.path[0];
    const targetX = nextTile.tx * CONFIG.TILE_SIZE;
    const targetY = nextTile.ty * CONFIG.TILE_SIZE;
    const dx = targetX - h.x;
    const dy = targetY - h.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= 1.5) {
        h.x = targetX;
        h.y = targetY;
        h.path.shift();
        if (h.path.length === 0) {
            h.isMoving = false;
            h.animFrame = 0;
        }
        return;
    }

    const step = Math.min(dist, h.speed * dt);
    h.x += (dx / dist) * step;
    h.y += (dy / dist) * step;
    h.dir = getCompassDir(dx, dy);
    h.isMoving = true;
    h.animTimer += dt * 9;
    h.animFrame = Math.floor(h.animTimer) % 4;
}

function updateHobbitRaiders(io, dt) {
    for (const h of wildlife.values()) {
        if (h.type !== 'hobbit' || h.isFriendly || h.hp <= 0) continue;

        if (h.attackTimer < 0) {
            h.attackTimer = Math.min(0, h.attackTimer + dt);
        }
        if (h.attackCooldown > 0) {
            h.attackCooldown = Math.max(0, h.attackCooldown - dt);
        }

        if (h.isWindingUp) {
            h.isMoving = false;
            h.animFrame = 0;
            h.windUpTimer += dt;
            if (h.windUpTimer >= 0.35) {
                executeHobbitStrike(io, h);
                h.isWindingUp = false;
                h.windUpTimer = 0;
                h.attackTimer = -0.25;
                h.attackCooldown = 0.55;
            }
            continue;
        }

        const hTX = Math.floor((h.x + 8) / CONFIG.TILE_SIZE);
        const hTY = Math.floor((h.y + 15) / CONFIG.TILE_SIZE);
        const targetPlayer = findTargetPlayerForHobbit(h);

        h.repathTimer -= dt;
        if (h.repathTimer <= 0) {
            h.repathTimer = 0.35;
            h.breachTile = null;

            if (targetPlayer) {
                const pTX = Math.floor((targetPlayer.x + 8) / CONFIG.TILE_SIZE);
                const pTY = Math.floor((targetPlayer.y + 15) / CONFIG.TILE_SIZE);
                const onGround = (targetPlayer.z || 0) < 20;

                const walkPath = onGround ? findWalkablePath(hTX, hTY, pTX, pTY) : null;
                if (walkPath !== null) {
                    h.mode = 'chase';
                    h.path = walkPath;
                } else {
                    const breach = findBreachPath(hTX, hTY, pTX, pTY);
                    if (breach) {
                        h.mode = 'breach';
                        h.path = breach.approachPath;
                        h.breachTile = breach.breachTile;
                    } else {
                        const structGoal = findNearestStructureGoal(hTX, hTY);
                        const structBreach = structGoal
                            ? findBreachPath(hTX, hTY, structGoal.tx, structGoal.ty)
                            : null;
                        if (structBreach) {
                            h.mode = 'breach';
                            h.path = structBreach.approachPath;
                            h.breachTile = structBreach.breachTile;
                        } else {
                            h.mode = 'idle';
                            h.path = null;
                        }
                    }
                }
            } else {
                const structGoal = findNearestStructureGoal(hTX, hTY);
                const structBreach = structGoal
                    ? findBreachPath(hTX, hTY, structGoal.tx, structGoal.ty)
                    : null;
                if (structBreach) {
                    h.mode = 'breach';
                    h.path = structBreach.approachPath;
                    h.breachTile = structBreach.breachTile;
                } else {
                    h.mode = 'idle';
                    h.path = null;
                }
            }
        }

        if (h.mode === 'chase' && targetPlayer) {
            const dx = (targetPlayer.x + 8) - (h.x + 8);
            const dy = (targetPlayer.y + 15) - (h.y + 15);
            const dist = Math.hypot(dx, dy);

            if (dist <= 22) {
                h.isMoving = false;
                h.animFrame = 0;
                h.dir = getCompassDir(dx, dy);
                if (h.attackCooldown <= 0) {
                    h.isWindingUp = true;
                    h.windUpTimer = 0;
                    h.pendingAction = { kind: 'player', id: targetPlayer.id };
                }
                continue;
            }

            if (h.path && h.path.length > 0) {
                followRaiderPath(h, dt);
            } else {
                const step = Math.min(dist, h.speed * dt);
                h.x += (dx / dist) * step;
                h.y += (dy / dist) * step;
                h.dir = getCompassDir(dx, dy);
                h.isMoving = true;
                h.animTimer += dt * 9;
                h.animFrame = Math.floor(h.animTimer) % 4;
            }
            continue;
        }

        if (h.mode === 'breach' && h.breachTile) {
            const bCenterX = h.breachTile.tx * CONFIG.TILE_SIZE + 8;
            const bCenterY = h.breachTile.ty * CONFIG.TILE_SIZE + 8;
            const dx = bCenterX - (h.x + 8);
            const dy = bCenterY - (h.y + 15);
            const dist = Math.hypot(dx, dy);

            if (dist <= 26 && (!h.path || h.path.length === 0)) {
                h.isMoving = false;
                h.animFrame = 0;
                h.dir = getCompassDir(dx, dy);
                if (h.attackCooldown <= 0) {
                    h.isWindingUp = true;
                    h.windUpTimer = 0;
                    h.pendingAction = h.breachTile.destructible;
                }
                continue;
            }

            followRaiderPath(h, dt);
            continue;
        }

        h.isMoving = false;
        h.animFrame = 0;
    }
}

const WALL_PRIORITY_TYPES = new Set([
    'PALISADE_WALL', 'PALISADE_GATE', 'wall', 'door', 'houseBlock'
]);

function isHammerItem(item) {
    return !!(item && (item.toolType === 'hammer' || item.seedType === 'hammer'));
}

function hobbitHasHammer(h) {
    if (isHammerItem(h.equipment?.mainHand)) return true;
    return Array.isArray(h.inventory) && h.inventory.some(isHammerItem);
}

function hobbitHasPlank(h) {
    return Array.isArray(h.inventory) && h.inventory.some(
        i => i.seedType === 'wood_plank' && i.count > 0
    );
}

function equipHobbitHammer(h) {
    if (!h.equipment) h.equipment = { mainHand: null };
    if (isHammerItem(h.equipment.mainHand)) return true;
    if (!Array.isArray(h.inventory)) return false;

    const idx = h.inventory.findIndex(isHammerItem);
    if (idx === -1) return false;

    const hammer = h.inventory.splice(idx, 1)[0];
    if (h.equipment.mainHand) {
        h.inventory.push(h.equipment.mainHand);
    }
    h.equipment.mainHand = hammer;
    return true;
}

function unequipHobbitHammer(h) {
    if (!h.equipment || !isHammerItem(h.equipment.mainHand)) return false;
    if (!Array.isArray(h.inventory)) h.inventory = [];
    if (h.inventory.length >= (h.maxSlots || 8)) return false;

    h.inventory.push(h.equipment.mainHand);
    h.equipment.mainHand = null;
    return true;
}

function isHobbitRepairTargetValid(target) {
    if (!target) return false;

    if (target.kind === 'houseBlock') {
        if (!isHousePerimeterTile(target.tx, target.ty)) return false;
        const dmg = houseBlockDamage.get(`${target.tx}_${target.ty}`);
        return !!(dmg && !dmg.broken && dmg.hp < dmg.maxHp);
    }

    if (target.kind === 'object') {
        const anchorKey = `${target.anchorGX}_${target.anchorGY}`;
        if (destroyedObjects.has(anchorKey)) return false;
        const dmg = objectDamage.get(anchorKey);
        return !!(dmg && !dmg.destroyed && dmg.hp < dmg.maxHp);
    }

    return false;
}

function getHobbitStandTiles(target) {
    const footprint = target.kind === 'houseBlock'
        ? [{ tx: target.tx, ty: target.ty }]
        : getObjectFootprintTiles(target.anchorGX, target.anchorGY, target.width || 1, target.height || 1);

    const footprintSet = new Set(footprint.map(t => `${t.tx}_${t.ty}`));
    const orthogonal = [];
    const diagonal = [];
    const seen = new Set();

    for (const ft of footprint) {
        for (const [dx, dy] of CARDINALS) {
            const nx = ft.tx + dx;
            const ny = ft.ty + dy;
            const key = `${nx}_${ny}`;
            if (seen.has(key) || footprintSet.has(key)) continue;
            seen.add(key);
            if (inspectTileForFriendly(nx, ny)) orthogonal.push({ tx: nx, ty: ny });
        }
    }

    if (orthogonal.length > 0) return orthogonal;

    for (const ft of footprint) {
        for (const dx of [-1, 1]) {
            for (const dy of [-1, 1]) {
                const nx = ft.tx + dx;
                const ny = ft.ty + dy;
                const key = `${nx}_${ny}`;
                if (seen.has(key) || footprintSet.has(key)) continue;
                seen.add(key);
                if (inspectTileForFriendly(nx, ny)) diagonal.push({ tx: nx, ty: ny });
            }
        }
    }

    return diagonal;
}

function findNearestRepairJobForHobbit(h, colony) {
    if (!colony) return null;

    const hTX = Math.floor((h.x + 8) / CONFIG.TILE_SIZE);
    const hTY = Math.floor((h.y + 15) / CONFIG.TILE_SIZE);
    const candidates = [];

    for (const state of objectDamage.values()) {
        if (!state || state.destroyed || state.hp >= state.maxHp) continue;
        if (destroyedObjects.has(`${state.gx}_${state.gy}`)) continue;
        if (Math.hypot(state.gx - colony.wellGX, state.gy - colony.wellGY) > 35) continue;

        const resolved = resolveServerDestructibleObject(state.gx, state.gy, state.type, state.gx, state.gy);
        if (!resolved || !resolved.config) continue;

        candidates.push({
            kind: 'object',
            tx: resolved.gx,
            ty: resolved.gy,
            anchorGX: resolved.gx,
            anchorGY: resolved.gy,
            type: resolved.type,
            width: resolved.config.width || 1,
            height: resolved.config.height || 1,
            isWall: WALL_PRIORITY_TYPES.has(resolved.type),
            dist: Math.hypot(resolved.gx - hTX, resolved.gy - hTY)
        });
    }

    for (const state of houseBlockDamage.values()) {
        if (!state || state.broken || state.hp >= state.maxHp) continue;
        if (!isHousePerimeterTile(state.tx, state.ty)) continue;
        if (Math.hypot(state.tx - colony.wellGX, state.ty - colony.wellGY) > 35) continue;

        candidates.push({
            kind: 'houseBlock',
            tx: state.tx,
            ty: state.ty,
            width: 1,
            height: 1,
            isWall: true,
            dist: Math.hypot(state.tx - hTX, state.ty - hTY)
        });
    }

    if (candidates.length === 0) return null;

    // Prioritize walls/gates/doors first, then closest target
    candidates.sort((a, b) => {
        if (a.isWall !== b.isWall) return a.isWall ? -1 : 1;
        return a.dist - b.dist;
    });

    for (const cand of candidates) {
        const standTiles = getHobbitStandTiles(cand);
        standTiles.sort((a, b) => Math.hypot(a.tx - hTX, a.ty - hTY) - Math.hypot(b.tx - hTX, b.ty - hTY));

        for (const st of standTiles) {
            if (hTX === st.tx && hTY === st.ty) {
                return { target: { ...cand, standTX: st.tx, standTY: st.ty }, path: [] };
            }
            const path = findFriendlyPath(hTX, hTY, st.tx, st.ty, 48, 5000, colony, false);
            if (path !== null) {
                return { target: { ...cand, standTX: st.tx, standTY: st.ty }, path };
            }
        }
    }

    return null;
}

function updateFriendlyHobbits(io, dt) {
    for (const h of wildlife.values()) {
        if (h.type !== 'hobbit' || !h.isFriendly || h.hp <= 0) continue;

        if (h.interactingSockets && h.interactingSockets.size > 0) {
            let activeViewer = null;
            for (const sockId of Array.from(h.interactingSockets)) {
                const viewer = players[sockId];
                const dist = viewer
                    ? Math.hypot((viewer.x + 8) - (h.x + 8), (viewer.y + 15) - (h.y + 15))
                    : Infinity;
                if (!viewer || viewer.isOffline || viewer.hp <= 0 || dist > 64) {
                    h.interactingSockets.delete(sockId);
                    if (viewer && io) {
                        io.to(sockId).emit('hobbitInventoryClosed', { hobbitId: h.id });
                    }
                } else if (!activeViewer) {
                    activeViewer = viewer;
                }
            }

            if (h.interactingSockets.size > 0) {
                h.isMoving = false;
                h.animFrame = 0;
                h.isRepairing = false;
                h.repairTimer = 0;
                h.repairTarget = null;
                h.path = null;
                if (activeViewer) {
                    const dx = (activeViewer.x + 8) - (h.x + 8);
                    const dy = (activeViewer.y + 15) - (h.y + 15);
                    if (Math.hypot(dx, dy) > 1) {
                        h.dir = getCompassDir(dx, dy);
                    }
                }
                continue;
            }
        }

        const colony = colonies.get(h.colonyId);
        if (!colony) {
            h.isMoving = false;
            h.animFrame = 0;
            h.isRepairing = false;
            continue;
        }

        const hTX = Math.floor((h.x + 8) / CONFIG.TILE_SIZE);
        const hTY = Math.floor((h.y + 15) / CONFIG.TILE_SIZE);

        if (h.mode === 'entering') {
            if (!h.path || h.path.length === 0) {
                if (isInsideColonyFort(hTX, hTY, colony)) {
                    h.mode = 'wander';
                    h.speed = 44;
                    h.stateTimer = 0.2;
                    h.isMoving = false;
                    h.animFrame = 0;
                    continue;
                }

                h.stateTimer -= dt;
                if (h.stateTimer <= 0) {
                    const dest = findFortTile(colony);
                    const path = findFriendlyPath(hTX, hTY, dest.tx, dest.ty);
                    if (path && path.length > 0) {
                        h.path = path;
                    } else {
                        h.stateTimer = 0.5;
                    }
                }
            }

            if (h.path && h.path.length > 0) {
                followRaiderPath(h, dt);
                if (h.path.length === 0) {
                    const newTX = Math.floor((h.x + 8) / CONFIG.TILE_SIZE);
                    const newTY = Math.floor((h.y + 15) / CONFIG.TILE_SIZE);
                    if (isInsideColonyFort(newTX, newTY, colony)) {
                        h.mode = 'wander';
                        h.speed = 44;
                        h.stateTimer = 0.2;
                    } else {
                        h.stateTimer = 0.3;
                    }
                }
            }
            continue;
        }

        // ==========================================
        // 🔧 REPAIR MOVE: WALK TO DAMAGED WALL / OBJECT
        // ==========================================
        if (h.mode === 'repair_move') {
            h.isRepairing = false;

            if (!hobbitHasHammer(h) || !hobbitHasPlank(h) || !isHobbitRepairTargetValid(h.repairTarget)) {
                h.repairTarget = null;
                h.path = null;
                h.repairTimer = 0;
                h.repathTimer = 0;
                h.mode = 'wander';
                h.speed = 44;
                h.stateTimer = 0.2;
                continue;
            }

            equipHobbitHammer(h);
            h.speed = 62;

            if (h.path && h.path.length > 0 && !inspectTileForFriendly(h.path[0].tx, h.path[0].ty)) {
                h.path = findFriendlyPath(hTX, hTY, h.repairTarget.standTX, h.repairTarget.standTY, 48, 5000, colony, false);
                if (!h.path) {
                    h.repairTarget = null;
                    h.mode = 'wander';
                    h.speed = 44;
                    h.stateTimer = 0.4;
                    continue;
                }
            }

            if (h.path && h.path.length > 0) {
                followRaiderPath(h, dt);
                continue;
            }

            // Arrived at stand tile
            const targetCenterX = h.repairTarget.tx * CONFIG.TILE_SIZE + 8;
            const targetCenterY = h.repairTarget.ty * CONFIG.TILE_SIZE + 8;
            const dx = targetCenterX - (h.x + 8);
            const dy = targetCenterY - (h.y + 15);
            if (Math.hypot(dx, dy) > 40) {
                h.repairTarget = null;
                h.repathTimer = 0;
                h.mode = 'wander';
                h.speed = 44;
                h.stateTimer = 0.3;
                continue;
            }

            h.mode = 'repairing';
            h.isMoving = false;
            h.animFrame = 0;
            h.isRepairing = true;
            h.repairTimer = 0;
            h.dir = getCompassDir(dx, dy);
            continue;
        }

        // ==========================================
        // 🔨 REPAIRING: STATIONARY HAMMERING (1 PLANK / 1.0s)
        // ==========================================
        if (h.mode === 'repairing') {
            if (!hobbitHasHammer(h) || !hobbitHasPlank(h) || !isHobbitRepairTargetValid(h.repairTarget)) {
                h.isRepairing = false;
                h.repairTarget = null;
                h.repairTimer = 0;
                h.repathTimer = 0;
                h.mode = 'wander';
                h.speed = 44;
                h.stateTimer = 0.2;
                continue;
            }

            equipHobbitHammer(h);
            h.isMoving = false;
            h.animFrame = 0;
            h.isRepairing = true;

            const target = h.repairTarget;
            const targetCenterX = target.tx * CONFIG.TILE_SIZE + 8;
            const targetCenterY = target.ty * CONFIG.TILE_SIZE + 8;
            h.dir = getCompassDir(targetCenterX - (h.x + 8), targetCenterY - (h.y + 15));

            h.repairTimer += dt;
            if (h.repairTimer >= 1.0) {
                h.repairTimer = 0;

                const plankIdx = h.inventory.findIndex(i => i.seedType === 'wood_plank' && i.count > 0);
                if (plankIdx === -1) {
                    h.isRepairing = false;
                    h.repairTarget = null;
                    h.repathTimer = 0;
                    h.mode = 'wander';
                    h.speed = 44;
                    continue;
                }

                let result;
                if (target.kind === 'houseBlock') {
                    result = repairHouseBlock(io, target.tx, target.ty, 40);
                } else {
                    const resolved = resolveServerDestructibleObject(
                        target.tx, target.ty, target.type, target.anchorGX, target.anchorGY
                    );
                    result = resolved
                        ? repairDestructibleObject(io, resolved, 40)
                        : { ok: false };
                }

                if (result && result.ok) {
                    h.inventory[plankIdx].count -= 1;
                    if (h.inventory[plankIdx].count <= 0) {
                        h.inventory.splice(plankIdx, 1);
                    }

                    io.emit('hobbitInventoryUpdated', { hobbitId: h.id, items: h.inventory });
                    io.emit('repairComplete', {
                        tx: target.tx,
                        ty: target.ty,
                        hp: result.state.hp,
                        maxHp: result.state.maxHp,
                        fullyRepaired: result.state.hp >= result.state.maxHp
                    });

                    if (result.state.hp >= result.state.maxHp || !hobbitHasPlank(h)) {
                        h.isRepairing = false;
                        h.repairTarget = null;
                        h.repathTimer = 0;
                        h.mode = 'wander';
                        h.speed = 44;
                        h.stateTimer = 0.2;
                    }
                } else {
                    h.isRepairing = false;
                    h.repairTarget = null;
                    h.repathTimer = 0;
                    h.mode = 'wander';
                    h.speed = 44;
                    h.stateTimer = 0.2;
                }
            }
            continue;
        }

        // ==========================================
        // 🌿 WANDER & SCAN FOR DAMAGED WALLS
        // ==========================================
        h.isRepairing = false;
        h.repathTimer = (h.repathTimer || 0) - dt;

        if (h.repathTimer <= 0) {
            h.repathTimer = 0.35;
            if (hobbitHasHammer(h) && hobbitHasPlank(h)) {
                const job = findNearestRepairJobForHobbit(h, colony);
                if (job) {
                    equipHobbitHammer(h);
                    h.repairTarget = job.target;
                    h.path = job.path;
                    h.repairTimer = 0;
                    h.speed = 62;
                    h.mode = (job.path.length === 0) ? 'repairing' : 'repair_move';
                    if (h.mode === 'repairing') {
                        h.isMoving = false;
                        h.animFrame = 0;
                        h.isRepairing = true;
                    }
                    continue;
                }
            }
            unequipHobbitHammer(h);
        }

        // Wandering inside the fort
        if (h.path && h.path.length > 0) {
            h.speed = 44;
            followRaiderPath(h, dt);
            if (h.path.length === 0) {
                h.stateTimer = 1.2 + Math.random() * 2.5;
            }
        } else {
            h.isMoving = false;
            h.animFrame = 0;
            h.stateTimer -= dt;

            if (h.stateTimer <= 0) {
                const dest = findFortTile(colony);
                const stayInside = isInsideColonyFort(hTX, hTY, colony);
                const path = findFriendlyPath(hTX, hTY, dest.tx, dest.ty, 32, 3000, colony, stayInside);
                if (path && path.length > 0) {
                    h.path = path;
                } else {
                    h.stateTimer = 0.6 + Math.random();
                }
            }
        }
    }
}

// ==========================================
// 1. REAL-TIME POSITION SYNC (30 Hz / 33.33ms)
// ==========================================
export function tickCombat(io) {
    if (!io || Object.keys(players).length === 0) return;

    const now = Date.now();
    for (const colony of colonies.values()) {
        if (colony.pendingWandererAt && now >= colony.pendingWandererAt) {
            triggerWandererJoins(io, colony);
        }
        if (colony.pendingRaidAt && now >= colony.pendingRaidAt) {
            triggerColonyRaid(io, colony);
        }
    }

    ensureWildlifePopulation();
    updateWildlifeAI(1 / 30);
    updateHobbitRaiders(io, 1 / 30);
    updateFriendlyHobbits(io, 1 / 30);

    const wildlifeObj = {};
    for (const [id, s] of wildlife.entries()) {
        wildlifeObj[id] = {
            id: s.id,
            type: s.type,
            name: s.name,
            isFriendly: !!s.isFriendly,
            x: s.x,
            y: s.y,
            z: s.z || 0,
            dir: s.dir,
            animFrame: s.animFrame,
            isMoving: s.isMoving,
            isWindingUp: !!s.isWindingUp,
            isRepairing: !!s.isRepairing,
            attackTimer: s.attackTimer || 0,
            equipment: s.equipment || null,
            hp: s.hp,
            maxHp: s.maxHp
        };
    }

    io.emit('position', {
        playerbase: players,
        wildlife: wildlifeObj
    });
}

// ==========================================
// 2. SURVIVAL WORLD LOOP (1 Hz / 1000ms)
// ==========================================
export function tickWorld(io) {
    const now = Date.now();

    for (let i = pendingWildlifeRespawns.length - 1; i >= 0; i--) {
        if (now >= pendingWildlifeRespawns[i]) {
            pendingWildlifeRespawns.splice(i, 1);
        }
    }

    if (!CONFIG.DEBUG_MODE) {
        const onlinePlayers = Object.values(players).filter(p => p && !p.isOffline);
        for (const [id, s] of wildlife.entries()) {
            if (s.type !== 'squirrel') continue;
            const nearAny = onlinePlayers.some(p => Math.hypot(p.x - s.x, p.y - s.y) < 900);
            if (!nearAny) wildlife.delete(id);
        }
    }

    for (const [key, respawnAt] of choppedTrees.entries()) {
        if (now >= respawnAt) {
            choppedTrees.delete(key);
            treeHealth.delete(key);
            const [gx, gy] = key.split('_').map(Number);
            if (io) io.emit('treeRespawned', { gx, gy });
        }
    }

    for (const id in players) {
        const p = players[id];
        if (!p || p.isOffline) continue;

        if (p.hp <= 0) {
            if (!p.respawnAt) {
                p.respawnAt = now + 5000;
            } else if (now >= p.respawnAt) {
                const defaultSpawn =
                    Math.floor(CONFIG.MAP_SIZE / 2) * CONFIG.CELL_SIZE * CONFIG.TILE_SIZE + 800;

                p.hp = p.maxHp || CONFIG.HERO_HP;
                p.energy = p.maxEnergy || CONFIG.HERO_ENERGY || 100;
                p.x = p.spawnX ?? defaultSpawn;
                p.y = p.spawnY ?? defaultSpawn;
                p.respawnAt = null;

                syncPlayerAndSave(id);

                if (io) {
                    io.emit('playerRespawn', {
                        id: p.id,
                        hp: p.hp,
                        energy: p.energy,
                        x: p.x,
                        y: p.y
                    });
                }
            }
        }
    }
}