// src/multiplayer.js
import { hero } from './entities.js';
import {
    setupMultiplayerListeners,
    activeChoppingContext,
    activeChestContext,
    closeStorageMenu,
    closeModalsForHouse,
    updateColonyHUD,
    refreshColonyModal,
    pushColonyLetter
} from './uiManager.js';
import { setGlobalTile, roomMetadata } from './cellDecorator.js';
import { removeObject, registerObject, solidTiles } from './staticObjects.js';
import { getObjectFootprintTiles } from '../shared/destructibles.js';
import { emitDestructionBurst, emitHouseCollapseBurst, emitHitSparks, emitRepairSparks } from './particles.js';

export const remotePlayers = new Map();
export const wildlifeEntities = new Map();
export const droppedItems = new Map();         // key: "tx_ty", value: { tx, ty, item }
export const placedBlocks = new Map();         // key: "tx_ty", value: { tx, ty, type, owner }
export const choppedTrees = new Set();         // key: "gx_gy"
export const houseBlockDamage = new Map();     // key: "tx_ty", value: { tx, ty, houseId, hp, maxHp, broken }
export const objectDamage = new Map();         // key: "gx_gy", value: { gx, gy, type, hp, maxHp, destroyed }
export const destroyedObjects = new Map();     // key: "gx_gy", value: { gx, gy, type, ruinType, width, height }
export const destroyedObjectTiles = new Set(); // key: "tx_ty" (suppresses grass tufts on ruined land)
export const objectHitFlash = new Map();       // key: "gx_gy", value: timestampMs
export const colonies = new Map();             // key: colonyId, value: colony record

export let socket = null;
export let myID = null;
export let playerWallet = null;

export const doorStates = new Map();
export const storeDbCache = new Map();
export const chestCache = new Map();

if (typeof window !== 'undefined') {
    window.doorStates = doorStates;
    window.storeDbCache = storeDbCache;
    window.chestCache = chestCache;
}

export let playerRequestedChestId = null;
export function setPlayerRequestedChestId(id) {
    playerRequestedChestId = id;
}

export let activeWorldMatrix = null;
export let activeRoomMatrix = null;
export let activeFertilityMatrix = null;
export let activeWorldMap = null;

export function setWorldMatrix(matrix, rMatrix = null, fMatrix = null, wMap = null) {
    activeWorldMatrix = matrix;
    if (rMatrix) activeRoomMatrix = rMatrix;
    if (fMatrix) activeFertilityMatrix = fMatrix;
    if (wMap) activeWorldMap = wMap;
}

export function setPlayerWallet(address) {
    playerWallet = address;
    if (typeof window !== 'undefined') {
        window.playerWallet = address;
    }
}

function markRuinRecord(ruin) {
    if (!ruin) return;
    const anchorKey = `${ruin.gx}_${ruin.gy}`;
    destroyedObjects.set(anchorKey, ruin);

    for (const { tx, ty } of getObjectFootprintTiles(ruin.gx, ruin.gy, ruin.width || 1, ruin.height || 1)) {
        destroyedObjectTiles.add(`${tx}_${ty}`);
    }

    removeObject(ruin.gx, ruin.gy);
    placedBlocks.delete(anchorKey);
    solidTiles.delete(anchorKey);

    // Safely drop hero if climbing or standing atop a destroyed Outpost
    if (ruin.type === 'OUTPOST') {
        if ((hero.climbingOutpost && hero.climbingOutpost.gx === ruin.gx && hero.climbingOutpost.gy === ruin.gy) ||
            (hero.onOutpost && hero.onOutpost.gx === ruin.gx && hero.onOutpost.gy === ruin.gy)) {
            hero.climbingOutpost = null;
            hero.onOutpost = null;
            hero.z = 0;
            hero.outpostGY = undefined;
            hero.y = ruin.gy * 16 + 9;
        }
    }

    // Close open workstation modals if their object was just destroyed
    if (activeChoppingContext && activeChoppingContext.sourceType === 'block' &&
        activeChoppingContext.tx === ruin.gx && activeChoppingContext.ty === ruin.gy) {
        document.getElementById('chopping-menu')?.classList.add('hidden');
    }
    if (ruin.type === 'BUTCHER_SPOT') {
        document.getElementById('butcher-menu')?.classList.add('hidden');
    }
}

export function applyBuiltHouseToWorld(house) {
    if (!house || !activeWorldMatrix || !activeRoomMatrix) return;

    roomMetadata[house.id] = {
        ...(house.meta || { type: 'MODULAR_HOUSE' }),
        type: 'MODULAR_HOUSE'
    };

    for (const t of house.tiles) {
        placedBlocks.delete(`${t.tx}_${t.ty}`);
        solidTiles.delete(`${t.tx}_${t.ty}`);
        houseBlockDamage.delete(`${t.tx}_${t.ty}`);
        setGlobalTile(
            t.tx,
            t.ty,
            t.tileID,
            house.id,
            activeWorldMatrix,
            activeRoomMatrix,
            activeFertilityMatrix,
            activeWorldMap
        );
    }
}

export function applyCollapsedHouseToWorld(collapsed) {
    if (!collapsed || !activeWorldMatrix || !activeRoomMatrix) return;

    delete roomMetadata[collapsed.id];
    closeModalsForHouse(collapsed.id);

    for (const t of (collapsed.tiles || [])) {
        const key = `${t.tx}_${t.ty}`;
        placedBlocks.delete(key);
        solidTiles.delete(key);
        houseBlockDamage.delete(key);
        doorStates.delete(key);
        removeObject(t.tx, t.ty);

        setGlobalTile(
            t.tx,
            t.ty,
            63,
            0,
            activeWorldMatrix,
            activeRoomMatrix,
            activeFertilityMatrix,
            activeWorldMap
        );
    }
}

let pendingBuildingsPayload = null;
export function flushPendingWorldBuildings() {
    if (!pendingBuildingsPayload) return;
    applyWorldBuildingsPayload(pendingBuildingsPayload);
    pendingBuildingsPayload = null;
}

function applyWorldBuildingsPayload(payload) {
    if (!payload) return;

    placedBlocks.clear();
    if (Array.isArray(payload.placedBlocks)) {
        for (const b of payload.placedBlocks) {
            placedBlocks.set(`${b.tx}_${b.ty}`, b);
            if (b.type === 'wall' || b.type === 'chopping_block') {
                solidTiles.add(`${b.tx}_${b.ty}`);
            }
        }
    }

    if (Array.isArray(payload.choppedTrees)) {
        for (const key of payload.choppedTrees) {
            choppedTrees.add(key);
            const [gx, gy] = key.split('_').map(Number);
            removeObject(gx, gy);
            registerObject(gx, gy, 'TREE_STUMP');
        }
    }

    if (Array.isArray(payload.builtHouses)) {
        for (const house of payload.builtHouses) {
            applyBuiltHouseToWorld(house);
        }
    }

    if (Array.isArray(payload.collapsedHouses)) {
        for (const ch of payload.collapsedHouses) {
            applyCollapsedHouseToWorld(ch);
        }
    }

    houseBlockDamage.clear();
    if (Array.isArray(payload.houseBlockDamage)) {
        for (const d of payload.houseBlockDamage) {
            houseBlockDamage.set(`${d.tx}_${d.ty}`, d);
        }
    }

    objectDamage.clear();
    if (Array.isArray(payload.objectDamage)) {
        for (const d of payload.objectDamage) {
            objectDamage.set(`${d.gx}_${d.gy}`, d);
        }
    }

    destroyedObjects.clear();
    destroyedObjectTiles.clear();
    if (Array.isArray(payload.destroyedObjects)) {
        for (const ruin of payload.destroyedObjects) {
            markRuinRecord(ruin);
        }
    }
}

export function initMultiplayer() {
    return new Promise((resolve) => {
        if (typeof io === 'undefined' && (typeof window === 'undefined' || typeof window.io === 'undefined')) {
            if (window.logStep) window.logStep("OFFLINE MODE: No Socket.io");
            resolve();
            return;
        }

        const socketIoFunc = typeof io !== 'undefined' ? io : window.io;
        socket = socketIoFunc(window.location.origin, {
            transports: ['websocket']
        });

        setupMultiplayerListeners(socket);

        socket.on('secret', (data) => {
            myID = data.myId;
            window.worldSeed = data.seed;

            socket.emit('updateStats', {
                maxHp: hero.maxHp,
                ad: hero.ad,
                armor: hero.armor,
                speed: hero.speed
            });
            resolve();
        });

        socket.on('chatMessage', (data) => {
            const chatBox = document.getElementById('chat-messages');
            if (!chatBox) return;

            const msgDiv = document.createElement('div');
            msgDiv.innerHTML = `<span style="color: var(--banana);">${data.sender}:</span> <span style="color: white;">${data.message}</span>`;
            chatBox.appendChild(msgDiv);
            chatBox.scrollTop = chatBox.scrollHeight;

            if (chatBox.children.length > 15) {
                chatBox.removeChild(chatBox.firstChild);
            }
        });

        // ==========================================
        // 🧱 MODULAR BUILDING, OBJECT DAMAGE & TREE SYNC
        // ==========================================
        socket.on('initWorldBuildings', (payload) => {
            if (!activeWorldMatrix) {
                pendingBuildingsPayload = payload;
            } else {
                applyWorldBuildingsPayload(payload);
            }
        });

        socket.on('blockPlaced', (block) => {
            if (!block) return;
            const key = `${block.tx}_${block.ty}`;
            placedBlocks.set(key, block);
            objectDamage.delete(key);
            destroyedObjects.delete(key);
            destroyedObjectTiles.delete(key);
            if (block.type === 'wall' || block.type === 'chopping_block') {
                solidTiles.add(key);
            }
        });

        socket.on('blockRemoved', ({ tx, ty }) => {
            const key = `${tx}_${ty}`;
            placedBlocks.delete(key);
            solidTiles.delete(key);
            objectDamage.delete(key);
        });

        socket.on('houseBuilt', (house) => {
            applyBuiltHouseToWorld(house);
        });

        socket.on('houseCollapsed', ({ houseId, tiles, ruins, exitTile, relocatedPlayers }) => {
            applyCollapsedHouseToWorld({ id: houseId, tiles });

            if (Array.isArray(ruins)) {
                for (const ruin of ruins) {
                    markRuinRecord(ruin);
                }
            }

            const tileSet = new Set((tiles || []).map(t => `${t.tx}_${t.ty}`));
            const relocatedMap = new Map((relocatedPlayers || []).map(p => [p.id, p]));

            const myReloc = relocatedMap.get(myID);
            const heroFeetTX = Math.floor((hero.x + 8) / 16);
            const heroFeetTY = Math.floor((hero.y + 15) / 16);
            const heroCenterTX = Math.floor((hero.x + 8) / 16);
            const heroCenterTY = Math.floor((hero.y + 8) / 16);
            const isHeroInside = tileSet.has(`${heroFeetTX}_${heroFeetTY}`) || tileSet.has(`${heroCenterTX}_${heroCenterTY}`);

            if (myReloc || (isHeroInside && exitTile)) {
                hero.x = myReloc ? myReloc.x : exitTile.tx * 16;
                hero.y = myReloc ? myReloc.y : exitTile.ty * 16;
                hero.z = 0;
                hero.floor = 1;
                hero.dir = 'South';
                hero.isMoving = false;
                hero.isWorking = false;
                hero.workingObj = null;
                hero.isRepairing = false;
                hero.repairTarget = null;
                hero.repairTimer = 0;
                hero.isAttacking = false;
                hero.isWindingUp = false;
                hero.target = null;

                if (socket && socket.connected) {
                    socket.emit('movement', {
                        x: hero.x,
                        y: hero.y,
                        z: 0,
                        outpostGY: hero.outpostGY,
                        dir: hero.dir,
                        animFrame: 0,
                        isMoving: false,
                        isWindingUp: false,
                        isRepairing: false,
                        currentTileID: 63
                    });
                }
            }

            for (const [id, pos] of relocatedMap.entries()) {
                if (id === myID) continue;
                const rp = remotePlayers.get(id);
                if (rp) {
                    rp.x = pos.x;
                    rp.y = pos.y;
                    rp.targetX = pos.x;
                    rp.targetY = pos.y;
                    rp.z = 0;
                }
            }

            emitHouseCollapseBurst(tiles);
        });

        socket.on('buildingBlockDamaged', (state) => {
            if (!state) return;
            const key = `${state.tx}_${state.ty}`;
            if (!state.broken && state.hp >= state.maxHp) {
                houseBlockDamage.delete(key);
            } else {
                houseBlockDamage.set(key, state);
            }
        });

        socket.on('objectDamaged', (state) => {
            if (!state) return;
            const key = `${state.gx}_${state.gy}`;
            const prev = objectDamage.get(key);
            const isDamageHit = !prev || state.hp < prev.hp;

            if (!state.destroyed && state.hp >= state.maxHp) {
                objectDamage.delete(key);
            } else {
                objectDamage.set(key, state);
            }

            if (isDamageHit) {
                objectHitFlash.set(key, performance.now() + 140);
            }
        });

        socket.on('repairComplete', ({ tx, ty }) => {
            if (tx !== undefined && ty !== undefined) {
                emitRepairSparks(tx * 16 + 8, ty * 16 + 8);
            }
        });

        socket.on('objectDestroyed', (ruin) => {
            if (!ruin) return;
            const key = `${ruin.gx}_${ruin.gy}`;
            objectDamage.set(key, {
                gx: ruin.gx,
                gy: ruin.gy,
                type: ruin.type,
                hp: 0,
                maxHp: objectDamage.get(key)?.maxHp || 1,
                destroyed: true
            });
            markRuinRecord(ruin);

            const burstX = ruin.gx * 16 + (ruin.width === 2 ? 16 : 8);
            const burstY = ruin.gy * 16 + (ruin.height === 2 ? 0 : 8);
            emitDestructionBurst(burstX, burstY, ruin.ruinType);
        });

        socket.on('treeChopped', ({ gx, gy }) => {
            choppedTrees.add(`${gx}_${gy}`);
            removeObject(gx, gy);
            registerObject(gx, gy, 'TREE_STUMP');
        });

        socket.on('treeRespawned', ({ gx, gy }) => {
            choppedTrees.delete(`${gx}_${gy}`);
            removeObject(gx, gy);
            if (placedBlocks.has(`${gx}_${gy}`) || placedBlocks.has(`${gx + 1}_${gy}`)) return;
            if (activeRoomMatrix) {
                const cx = Math.floor(gx / 100), cy = Math.floor(gy / 100);
                const lx = ((gx % 100) + 100) % 100, ly = ((gy % 100) + 100) % 100;
                if ((activeRoomMatrix[cx]?.[cy]?.[ly * 100 + lx] || 0) !== 0) return;
            }
            registerObject(gx, gy, 'FOREST_TREE');
        });

        // ==========================================
        // 🏕️ COLONY SYNC & EVENTS
        // ==========================================
        socket.on('initColonies', (list) => {
            colonies.clear();
            if (Array.isArray(list)) {
                for (const c of list) colonies.set(c.id, c);
            }
            const myCol = Array.from(colonies.values()).find(
                c => playerWallet && c.members?.includes(playerWallet)
            );
            hero.colonyId = myCol ? myCol.id : null;
            updateColonyHUD();
            refreshColonyModal();
        });

        socket.on('colonyUpdated', (colony) => {
            if (!colony) return;
            colonies.set(colony.id, colony);
            if (playerWallet && colony.members?.includes(playerWallet)) {
                hero.colonyId = colony.id;
            } else if (hero.colonyId === colony.id) {
                hero.colonyId = null;
            }
            updateColonyHUD();
            refreshColonyModal();
        });

        socket.on('colonyDisbanded', ({ colonyId, reason }) => {
            const wasMine = hero.colonyId === colonyId;
            colonies.delete(colonyId);
            if (wasMine) {
                hero.colonyId = null;
                pushColonyLetter({
                    title: 'Colony Fallen',
                    message: reason || 'Your colony has fallen.',
                    severity: 'threat'
                });
            }
            updateColonyHUD();
            refreshColonyModal();
        });

        socket.on('colonyEvent', ({ colonyId, event }) => {
            if (event && (!hero.colonyId || hero.colonyId === colonyId)) {
                pushColonyLetter(event);
            }
        });

        // ==========================================
        // 📦 GROUND DROPS & DOORS
        // ==========================================
        socket.on('initDroppedItems', (items) => {
            droppedItems.clear();
            if (Array.isArray(items)) {
                items.forEach(entry => {
                    droppedItems.set(`${entry.tx}_${entry.ty}`, entry);
                });
            }
        });

        socket.on('itemDropped', (entry) => {
            if (entry) droppedItems.set(`${entry.tx}_${entry.ty}`, entry);
        });

        socket.on('itemPickedUp', ({ tx, ty }) => {
            droppedItems.delete(`${tx}_${ty}`);
        });

        socket.on('wildlifeHit', (data) => {
            const w = wildlifeEntities.get(data.id);
            if (w) w.hp = data.newHp;
        });

        socket.on('wildlifeKilled', (data) => {
            wildlifeEntities.delete(data.id);
            if (activeChestContext.type === 'hobbit' && activeChestContext.id === data.id) {
                closeStorageMenu(false);
            }
            if (hero.target && hero.target.id === data.id) {
                hero.isAttacking = false;
                hero.target = null;
                hero.isWindingUp = false;
                hero.attackTimer = 0;
            }
        });

        socket.on('syncTile', (data) => {
            const { gx, gy, traits } = data;
            if (traits > 0 && traits < 1000 && activeWorldMatrix) {
                const cx = Math.floor(gx / 100);
                const cy = Math.floor(gy / 100);
                if (activeWorldMatrix[cx]?.[cy]) {
                    const lx = ((gx % 100) + 100) % 100;
                    const ly = ((gy % 100) + 100) % 100;
                    activeWorldMatrix[cx][cy][(ly * 100) + lx] = traits;
                }
            }
        });

        // ==========================================
        // ⚔️ BASIC PVP COMBAT & POSITION SYNC
        // ==========================================
        socket.on('playerHit', (data) => {
            const victim = (data.victimId === myID) ? hero : remotePlayers.get(data.victimId);
            if (victim) {
                victim.hp = data.newHp;
                emitHitSparks(victim.x + 8, victim.y + 8);
                if (hero.target && data.victimId === hero.target.id && data.newHp <= 0) {
                    hero.isAttacking = false;
                    hero.target = null;
                    hero.isWindingUp = false;
                    hero.attackTimer = 0;
                }
            }
        });

        socket.on('playerKilled', (data) => {
            if (hero.target && data.victimId === hero.target.id) {
                hero.isAttacking = false;
                hero.target = null;
                hero.isWindingUp = false;
                hero.attackTimer = 0;
            }
        });

        socket.on('playerRespawn', (data) => {
            const p = (data.id === myID) ? hero : remotePlayers.get(data.id);
            if (p) {
                p.hp = data.hp;
                p.z = 0;
                p.outpostGY = undefined;
                if (data.id === myID) {
                    p.climbingOutpost = null;
                    p.onOutpost = null;
                    p.isRepairing = false;
                    p.repairTarget = null;
                    p.repairTimer = 0;
                }
                if (data.energy !== undefined) p.energy = data.energy;
                if (data.x !== undefined) p.x = data.x;
                if (data.y !== undefined) p.y = data.y;
                if (data.id !== myID) {
                    p.targetX = data.x;
                    p.targetY = data.y;
                }
            }
        });

        socket.on('position', (data) => {
            const { playerbase } = data;
            if (!playerbase) return;

            for (const localId of remotePlayers.keys()) {
                if (!playerbase[localId]) {
                    remotePlayers.delete(localId);
                }
            }

            for (const id in playerbase) {
                if (id === myID) continue;

                const serverP = playerbase[id];
                const localP = remotePlayers.get(id);

                if (!localP) {
                    serverP.targetX = serverP.x;
                    serverP.targetY = serverP.y;
                    serverP.z = serverP.z || 0;
                    serverP.isRepairing = !!serverP.isRepairing;
                    remotePlayers.set(id, serverP);
                } else {
                    localP.targetX = serverP.x;
                    localP.targetY = serverP.y;
                    localP.z = serverP.z || 0;
                    localP.outpostGY = serverP.outpostGY;
                    localP.dir = serverP.dir;
                    localP.animFrame = serverP.animFrame;
                    localP.isMoving = serverP.isMoving;
                    localP.isWindingUp = serverP.isWindingUp;
                    localP.isRepairing = !!serverP.isRepairing;
                    localP.hp = serverP.hp;
                    localP.maxHp = serverP.maxHp;
                    localP.energy = serverP.energy;
                    localP.isOffline = serverP.isOffline;
                }
            }

            const serverWildlife = data.wildlife || {};
            for (const localId of wildlifeEntities.keys()) {
                if (!serverWildlife[localId]) {
                    wildlifeEntities.delete(localId);
                }
            }

            for (const id in serverWildlife) {
                const sw = serverWildlife[id];
                const lw = wildlifeEntities.get(id);
                if (!lw) {
                    sw.targetX = sw.x;
                    sw.targetY = sw.y;
                    sw.isWildlife = true;
                    sw.isRepairing = !!sw.isRepairing;
                    wildlifeEntities.set(id, sw);
                } else {
                    lw.targetX = sw.x;
                    lw.targetY = sw.y;
                    lw.z = sw.z || 0;
                    lw.name = sw.name;
                    lw.isFriendly = !!sw.isFriendly;
                    lw.dir = sw.dir;
                    lw.animFrame = sw.animFrame;
                    lw.isMoving = sw.isMoving;
                    lw.isWindingUp = !!sw.isWindingUp;
                    lw.isRepairing = !!sw.isRepairing;
                    lw.attackTimer = sw.attackTimer || 0;
                    lw.equipment = sw.equipment || null;
                    lw.hp = sw.hp;
                    lw.maxHp = sw.maxHp;
                }
            }
        });

        socket.on('playerLeft', (id) => {
            remotePlayers.delete(id);
        });
    });
}

export function sendChatMessage(msg) {
    if (socket) socket.emit('chatMessage', { message: msg });
}

export function syncInventoryWithServer() {
    if (socket && socket.connected) {
        socket.emit('syncInventory', {
            inventory: hero.inventory,
            equipment: hero.equipment
        });
    }
}

export function interpolateEntities(delta) {
    const step = (entity) => {
        if (entity.targetX !== undefined && entity.targetY !== undefined) {
            const dx = entity.targetX - entity.x;
            const dy = entity.targetY - entity.y;
            const dist = Math.hypot(dx, dy);

            if (dist > 250) {
                entity.x = entity.targetX;
                entity.y = entity.targetY;
            } else if (dist > 0.1) {
                entity.x += dx * 15 * delta;
                entity.y += dy * 15 * delta;
            } else {
                entity.x = entity.targetX;
                entity.y = entity.targetY;
            }
        }
    };

    remotePlayers.forEach(step);
    wildlifeEntities.forEach(step);
}