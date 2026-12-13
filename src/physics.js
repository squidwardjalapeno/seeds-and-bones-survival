// src/physics.js
import { solidTiles, getObjectAt, setGateState, staticObjects } from './staticObjects.js';
import { roomMetadata } from './cellDecorator.js';
import { hero } from './entities.js';
import { socket, remotePlayers, wildlifeEntities, doorStates, placedBlocks, houseBlockDamage } from './multiplayer.js';

const DOOR_TRANSITIONS = {
    35: 49, // Opened House -> Closed House
    13: 12  // Opened Barn -> Closed Barn
};

export function isDoorUnlocked(gx, gy) {
    const state = doorStates.get(`${gx}_${gy}`);
    return state ? !state.locked : true;
}

export function isTileBroken(gx, gy) {
    return !!houseBlockDamage.get(`${gx}_${gy}`)?.broken;
}

export function getFacingTile(entity) {
    const feetTX = Math.floor((entity.x + 8) / 16);
    const feetTY = Math.floor((entity.y + 15) / 16);
    let bx = 0, by = 0;
    const dir = entity.dir || 'South';
    if (dir.includes('North')) by = -1;
    if (dir.includes('South')) by = 1;
    if (dir.includes('West'))  bx = -1;
    if (dir.includes('East'))  bx = 1;
    return { tx: feetTX + bx, ty: feetTY + by, feetTX, feetTY };
}

function isAnyPlayerNearDoor(doorGX, doorGY) {
    const doorX = doorGX * 16 + 8;
    const doorY = doorGY * 16 + 8;

    if (Math.hypot((hero.x + 8) - doorX, (hero.y + 8) - doorY) <= 24) {
        return true;
    }

    let near = false;
    if (remotePlayers) {
        remotePlayers.forEach(p => {
            if (Math.hypot((p.x + 8) - doorX, (p.y + 8) - doorY) <= 24) {
                near = true;
            }
        });
    }

    return near;
}

export function getTileData(pxX, pxY, worldMatrix, roomMatrix) {
    const gx = Math.floor(pxX / 16);
    const gy = Math.floor(pxY / 16);
    const cx = Math.floor(gx / 100);
    const cy = Math.floor(gy / 100);
    const lx = ((gx % 100) + 100) % 100;
    const ly = ((gy % 100) + 100) % 100;
    const cellIdx = (ly * 100) + lx;

    const cell = worldMatrix[cx]?.[cy];
    const room = roomMatrix[cx]?.[cy];

    return {
        tileID: cell ? cell[cellIdx] : undefined,
        roomID: room ? room[cellIdx] : 0,
        gx, gy, cx, cy, lx, ly
    };
}

export function updateProximityGates() {
    for (let [key, obj] of staticObjects) {
        const isGate = obj.type === 'PALISADE_GATE' || (obj.type === 'RANCH_FENCE' && obj.fenceType === 'G');
        if (isGate) {
            const gx = Math.floor(key / 10000);
            const gy = key % 10000;
            const gateX = gx * 16 + 8;
            const gateY = gy * 16 + 8;

            let someoneNear = false;
            const checkDistance = 32;

            if (hero && hero.hp > 0) {
                if (Math.hypot((hero.x + 8) - gateX, (hero.y + 15) - gateY) <= checkDistance) {
                    someoneNear = true;
                }
            }

            if (!someoneNear && remotePlayers) {
                remotePlayers.forEach(p => {
                    if (p.hp > 0 && Math.hypot((p.x + 8) - gateX, (p.y + 15) - gateY) <= checkDistance) {
                        someoneNear = true;
                    }
                });
            }

            if (!someoneNear && wildlifeEntities) {
                wildlifeEntities.forEach(w => {
                    if (w.type === 'hobbit' && w.isFriendly && w.hp > 0 &&
                        Math.hypot((w.x + 8) - gateX, (w.y + 15) - gateY) <= checkDistance) {
                        someoneNear = true;
                    }
                });
            }

            if (someoneNear && !obj.open) {
                setGateState(gx, gy, true);
            } else if (!someoneNear && obj.open) {
                setGateState(gx, gy, false);
            }
        }
    }
}

export function checkCollision(x, y, worldMatrix, roomMatrix, entity) {
    let target = getTileData(x, y, worldMatrix, roomMatrix);
    const current = getTileData(entity.x + 8, entity.y + 15, worldMatrix, roomMatrix);

    if (target.tileID === undefined) return false;

    const tx = target.gx;
    const ty = target.gy;

    // Placed blueprint walls & chopping blocks block movement (placed blueprint doors are passable)
    const blueprintBlock = placedBlocks.get(`${tx}_${ty}`);
    if (blueprintBlock && (blueprintBlock.type === 'wall' || blueprintBlock.type === 'chopping_block')) return false;

    const gateObj = getObjectAt(tx, ty);
    if (gateObj && (gateObj.type === 'PALISADE_GATE' || (gateObj.type === 'RANCH_FENCE' && gateObj.fenceType === 'G'))) {
        if (!gateObj.open) setGateState(tx, ty, true);
    }

    if (solidTiles.has(`${tx}_${ty}`)) return false;

    for (let ox = -1; ox <= 0; ox++) {
        const anchorX = tx + ox;
        const obj = getObjectAt(anchorX, ty);

        if (obj && (obj.type === 'FOREST_TREE' || obj.type === 'TREE_STUMP')) {
            const treeMinX = (anchorX * 16) + 12;
            const treeMaxX = (anchorX * 16) + 20;
            const treeMinY = ty * 16;
            const treeMaxY = (ty * 16) + 8;
            if (x >= treeMinX && x <= treeMaxX && y >= treeMinY && y <= treeMaxY) {
                return false;
            }
        }
    }

    // ==========================================
    // DOOR LAYER (Synchronized)
    // ==========================================
    if (entity.floor === 1) {
        const isNearClosedDoor = (
            [49, 12].includes(target.tileID) ||
            [49, 12].includes(current.tileID)
        );

        if (isNearClosedDoor) {
            for (let dx = -1; dx <= 1; dx++) {
                for (let dy = -1; dy <= 1; dy++) {
                    const near = getTileData(x + (dx * 8), y + (dy * 8), worldMatrix, roomMatrix);
                    const nearIdx = (near.ly * 100) + near.lx;

                    if (near.tileID === 49 || near.tileID === 12) {
                        if (isTileBroken(near.gx, near.gy)) continue;
                        const hasKey = entity.inventory && entity.inventory.some(item => item.isKey && item.houseId === near.roomID);
                        const unlocked = isDoorUnlocked(near.gx, near.gy);

                        if (hasKey || unlocked) {
                            const newTile = (near.tileID === 49) ? 35 : 13;
                            worldMatrix[near.cx][near.cy][nearIdx] = newTile;

                            if (socket && socket.connected) {
                                socket.emit('syncTile', { gx: near.gx, gy: near.gy, traits: newTile });
                            }
                        }
                    }
                }
            }

            target = getTileData(x, y, worldMatrix, roomMatrix);
        }

        const doorCheckX = entity.x + 8;
        const doorCheckY = entity.y + 8;

        for (let dx = -2; dx <= 2; dx++) {
            for (let dy = -2; dy <= 2; dy++) {
                const near = getTileData(doorCheckX + (dx * 16), doorCheckY + (dy * 16), worldMatrix, roomMatrix);

                if ([35, 13].includes(near.tileID) && !isTileBroken(near.gx, near.gy)) {
                    const dist = Math.hypot((near.gx * 16 + 8) - doorCheckX, (near.gy * 16 + 8) - doorCheckY);

                    if (dist > 24 && !isAnyPlayerNearDoor(near.gx, near.gy)) {
                        const nearIdx = (near.ly * 100) + near.lx;
                        const closedTile = DOOR_TRANSITIONS[near.tileID];

                        if (closedTile !== undefined) {
                            worldMatrix[near.cx][near.cy][nearIdx] = closedTile;

                            if (socket && socket.connected) {
                                socket.emit('syncTile', { gx: near.gx, gy: near.gy, traits: closedTile });
                            }
                        }
                    }
                }
            }
        }

        if ([35, 13, 54, 55].includes(target.tileID) || [35, 13, 54, 55].includes(current.tileID)) return true;
    }

    // ==========================================
    // GENERAL COLLISION LAYER
    // ==========================================
    const objAtTarget = getObjectAt(target.gx, target.gy);
    if (objAtTarget && objAtTarget.type === 'INT_WALL') return false;

    // Indoor Room Logic
    if (current.roomID !== 0 && current.roomID !== 9999) {
        const meta = roomMetadata[current.roomID];

        // RimWorld-style Modular House: walls disappear inside, full floor is walkable
        if (meta && meta.type === 'MODULAR_HOUSE') {
            if (target.roomID === current.roomID) {
                if (isTileBroken(target.gx, target.gy)) return true;
                if (target.tileID === 49) {
                    const hasKey = entity.inventory && entity.inventory.some(item => item.isKey && item.houseId === current.roomID);
                    return hasKey || isDoorUnlocked(target.gx, target.gy);
                }
                if (target.tileID === 35) return true;
                const above = getTileData(target.gx * 16 + 8, (target.gy - 1) * 16 + 8, worldMatrix, roomMatrix);
                if (above.roomID !== current.roomID) return false;
                return true;
            }
            if (target.roomID === 0 && (isTileBroken(target.gx, current.gy) || isTileBroken(current.gx, target.gy))) {
                return true;
            }
            return false;
        }

        if (meta && meta.type === 'TWO_STORY') {
            const offsetY = target.gy - meta.frontY;
            const top = meta.maxOffset;

            if (entity.floor === 1 && (offsetY === top || offsetY === top + 1)) return false;
            if (entity.floor === 2 && (offsetY === 0 || offsetY === top)) return false;

            if (target.roomID === current.roomID) return true;
        }

        if (meta && meta.type === 'LARGE_BARN') {
            const ox = target.gx - meta.frontX;
            const oy = target.gy - meta.frontY;
            const isMidCol = (ox === 2 || ox === 3);

            if (entity.floor === 1 && oy <= -6) return false;
            if (entity.floor !== 1 && (!isMidCol || oy === 0 || oy === -1)) return false;

            if (target.roomID === current.roomID) return true;
        }

        const hardSolids = [40, 41, 43, 27, 46, 47, 48, 50, 52, 1, 3, 5, 49, 12, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79];

        if (target.roomID === current.roomID) return true;
        return false;
    }

    // World / Exterior solid tiles
    const worldSolids = [40, 48, 50, 52, 17, 27, 1, 3, 5, 46, 47, 49, 12, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79];

    const cRoom = (current.roomID === 9999) ? 0 : current.roomID;
    const tRoom = (target.roomID === 9999) ? 0 : target.roomID;

    if (cRoom !== tRoom) {
        if (isTileBroken(target.gx, target.gy)) return true;
        if (tRoom === 0 && (isTileBroken(target.gx, current.gy) || isTileBroken(current.gx, target.gy))) {
            return true;
        }

        const openDoors = [35, 13];
        const hasKeyCurrent = entity.inventory && entity.inventory.some(item => item.isKey && item.houseId === current.roomID);
        const hasKeyTarget = entity.inventory && entity.inventory.some(item => item.isKey && item.houseId === target.roomID);
        const isCurrentUnlocked = isDoorUnlocked(current.gx, current.gy);
        const isTargetUnlocked = isDoorUnlocked(target.gx, target.gy);

        const allowedDoors = [...openDoors];
        if (hasKeyCurrent || isCurrentUnlocked) allowedDoors.push(49, 12);
        if (hasKeyTarget || isTargetUnlocked) allowedDoors.push(49, 12);

        if (!allowedDoors.includes(target.tileID) && !allowedDoors.includes(current.tileID)) {
            return false;
        }
    }

    return true;
}

export function moveEntity(entity, dx, dy, worldMatrix, roomMatrix) {
    const left = entity.hitboxLeft !== undefined ? entity.hitboxLeft : 2;
    const right = entity.hitboxRight !== undefined ? entity.hitboxRight : 14;
    const top = entity.hitboxTop !== undefined ? entity.hitboxTop : 8;
    const bottom = entity.hitboxBottom !== undefined ? entity.hitboxBottom : 15;

    let movedX = false;
    let movedY = false;

    if (dx !== 0) {
        const nextX = entity.x + dx;
        const sideToCheck = (dx < 0) ? nextX + left : nextX + right;

        if (checkCollision(sideToCheck, entity.y + top, worldMatrix, roomMatrix, entity) &&
            checkCollision(sideToCheck, entity.y + bottom, worldMatrix, roomMatrix, entity)) {
            entity.x = nextX;
            movedX = true;
        }
    }

    if (dy !== 0) {
        const nextY = entity.y + dy;
        const sideToCheck = (dy < 0) ? nextY + top : nextY + bottom;
        const midX = (left + right) / 2;

        if (checkCollision(entity.x + left, sideToCheck, worldMatrix, roomMatrix, entity) &&
            checkCollision(entity.x + midX, sideToCheck, worldMatrix, roomMatrix, entity) &&
            checkCollision(entity.x + right, sideToCheck, worldMatrix, roomMatrix, entity)) {
            entity.y = nextY;
            movedY = true;
        }
    }

    return movedX || movedY;
}