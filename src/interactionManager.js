// src/interactionManager.js

import { hero } from './entities.js';
import { getTileData, getFacingTile } from './physics.js';
import { inputState } from './input.js';
import {
    socket,
    droppedItems,
    placedBlocks,
    doorStates,
    wildlifeEntities,
    houseBlockDamage,
    objectDamage,
    destroyedObjects,
    syncInventoryWithServer,
    setPlayerRequestedChestId
} from './multiplayer.js';
import {
    openMapTableMenu,
    openCraftingTableMenu,
    openDoorControlMenu,
    openButcherMenu,
    openChoppingMenu,
    openWellMenu,
    activeHouseJob
} from './uiManager.js';
import { roomMetadata } from './cellDecorator.js';
import { getObjectAt, getObjectFootprintAt } from './staticObjects.js';
import { CONFIG } from '../shared/config.js';
import { DESTRUCTIBLE_OBJECTS } from '../shared/destructibles.js';
import { currentTarget, scanForTarget, setLockedTarget } from './combat.js';
import { emitHitSparks } from './particles.js';

if (typeof window !== 'undefined' && window.logStep) {
    window.logStep("interactionManager.js loaded");
}

const INTERACTIVE_OBJ_TYPES = new Set([
    'WELL_OBJECT', 'SMELTER', 'ANVIL', 'CRAFTING_TABLE',
    'BUTCHER_SPOT', 'WOOD_CHOPPING_BLOCK', 'BEDROLL',
    'STORE_COUNTER', 'CHEST_STORAGE', 'MAP_TABLE', 'STAIRS_TOGGLE'
]);

function findNearbyFriendlyHobbit(hero, bx, by) {
    const heroX = hero.x + 8;
    const heroY = hero.y + 12;
    const faceX = heroX + bx * 12;
    const faceY = heroY + by * 12;

    let best = null;
    let bestScore = Infinity;

    wildlifeEntities.forEach((w) => {
        if (!w || w.type !== 'hobbit' || !w.isFriendly || w.hp <= 0) return;
        const wx = w.x + 8;
        const wy = w.y + 12;
        const distToHero = Math.hypot(wx - heroX, wy - heroY);
        if (distToHero > 28) return;

        const distToFace = Math.hypot(wx - faceX, wy - faceY);
        const score = distToFace * 0.7 + distToHero * 0.3;
        if (score < bestScore) {
            bestScore = score;
            best = w;
        }
    });

    return best;
}

export function giveItemToHero(newItem) {
    if (!newItem) return false;

    let success = false;

    if (newItem.maxStack > 1) {
        const existing = hero.inventory.find(i => i.seedType === newItem.seedType && i.count < newItem.maxStack);
        if (existing) {
            const space = newItem.maxStack - existing.count;
            if (newItem.count <= space) {
                existing.count += newItem.count;
                success = true;
            } else {
                existing.count = newItem.maxStack;
                newItem.count -= space;
            }
        }
    }

    if (!success && hero.inventory.length < hero.maxSlots) {
        hero.inventory.push(newItem);
        success = true;
    }

    if (success) {
        syncInventoryWithServer();
    } else {
        console.log("🎒 Backpack is full!");
    }

    return success;
}

function findAdjacentTree(tx, ty, feetTX, feetTY) {
    const candidates = [
        { gx: tx, gy: ty },
        { gx: tx - 1, gy: ty },
        { gx: feetTX, gy: feetTY },
        { gx: feetTX - 1, gy: feetTY },
        { gx: feetTX, gy: feetTY - 1 },
        { gx: feetTX - 1, gy: feetTY - 1 },
        { gx: feetTX + 1, gy: feetTY },
        { gx: feetTX - 1, gy: feetTY },
        { gx: feetTX, gy: feetTY + 1 },
        { gx: feetTX - 1, gy: feetTY + 1 }
    ];

    for (const c of candidates) {
        const obj = getObjectAt(c.gx, c.gy);
        if (obj && obj.type === 'FOREST_TREE') return c;
    }
    return null;
}

function isClientHousePerimeterTile(gx, gy, worldMatrix, roomMatrix) {
    const tile = getTileData(gx * 16 + 8, gy * 16 + 8, worldMatrix, roomMatrix);
    const houseId = tile?.roomID || 0;
    if (!houseId || houseId === 9999) return false;

    const meta = roomMetadata[houseId];
    if (!meta || meta.type !== 'MODULAR_HOUSE') return false;
    if (houseBlockDamage.get(`${gx}_${gy}`)?.broken) return false;

    return [
        [1, 0], [-1, 0], [0, 1], [0, -1]
    ].some(([dx, dy]) => {
        const n = getTileData((gx + dx) * 16 + 8, (gy + dy) * 16 + 8, worldMatrix, roomMatrix);
        return (n?.roomID || 0) !== houseId;
    });
}

function findAttackableHouseBlock(facing, worldMatrix, roomMatrix) {
    const candidates = [
        { tx: facing.tx, ty: facing.ty },
        { tx: facing.tx, ty: facing.feetTY },
        { tx: facing.feetTX, ty: facing.ty }
    ];

    for (const c of candidates) {
        if (isClientHousePerimeterTile(c.tx, c.ty, worldMatrix, roomMatrix)) {
            return c;
        }
    }

    // If standing inside on a perimeter edge facing outward, allow breaking out
    const facingTile = getTileData(facing.tx * 16 + 8, facing.ty * 16 + 8, worldMatrix, roomMatrix);
    if ((facingTile?.roomID || 0) === 0 && isClientHousePerimeterTile(facing.feetTX, facing.feetTY, worldMatrix, roomMatrix)) {
        return { tx: facing.feetTX, ty: facing.feetTY };
    }

    return null;
}

function findAttackableDestructibleObject(facing) {
    const candidates = [
        { tx: facing.tx, ty: facing.ty },
        { tx: facing.tx, ty: facing.feetTY },
        { tx: facing.feetTX, ty: facing.ty },
        { tx: facing.feetTX, ty: facing.feetTY } // handles standing inside an open Palisade Gate
    ];

    for (const c of candidates) {
        const bp = placedBlocks.get(`${c.tx}_${c.ty}`);
        if (bp && DESTRUCTIBLE_OBJECTS[bp.type]) {
            return {
                tx: c.tx,
                ty: c.ty,
                anchorGX: c.tx,
                anchorGY: c.ty,
                type: bp.type
            };
        }

        const fp = getObjectFootprintAt(c.tx, c.ty);
        if (fp && DESTRUCTIBLE_OBJECTS[fp.type] && !destroyedObjects.has(`${fp.gx}_${fp.gy}`)) {
            return {
                tx: c.tx,
                ty: c.ty,
                anchorGX: fp.gx,
                anchorGY: fp.gy,
                type: fp.type
            };
        }
    }

    return null;
}

function isHammerEquipped(entity) {
    const held = entity.equipment?.mainHand;
    return !!(held && (held.toolType === 'hammer' || held.seedType === 'hammer'));
}

function hasWoodPlank(entity) {
    return Array.isArray(entity.inventory) && entity.inventory.some(
        i => i.seedType === 'wood_plank' && i.count > 0
    );
}

function getRepairableAtTile(tx, ty, worldMatrix, roomMatrix) {
    if (isClientHousePerimeterTile(tx, ty, worldMatrix, roomMatrix)) {
        const dmg = houseBlockDamage.get(`${tx}_${ty}`);
        if (dmg && !dmg.broken && dmg.hp < dmg.maxHp) {
            return { kind: 'houseBlock', tx, ty, hp: dmg.hp, maxHp: dmg.maxHp };
        }
    }

    const bp = placedBlocks.get(`${tx}_${ty}`);
    if (bp && DESTRUCTIBLE_OBJECTS[bp.type]) {
        const dmg = objectDamage.get(`${tx}_${ty}`);
        if (dmg && !dmg.destroyed && dmg.hp < dmg.maxHp) {
            return {
                kind: 'object',
                tx,
                ty,
                anchorGX: tx,
                anchorGY: ty,
                type: bp.type,
                hp: dmg.hp,
                maxHp: dmg.maxHp
            };
        }
    }

    const fp = getObjectFootprintAt(tx, ty);
    if (fp && DESTRUCTIBLE_OBJECTS[fp.type] && !destroyedObjects.has(`${fp.gx}_${fp.gy}`)) {
        const dmg = objectDamage.get(`${fp.gx}_${fp.gy}`);
        if (dmg && !dmg.destroyed && dmg.hp < dmg.maxHp) {
            return {
                kind: 'object',
                tx,
                ty,
                anchorGX: fp.gx,
                anchorGY: fp.gy,
                type: fp.type,
                hp: dmg.hp,
                maxHp: dmg.maxHp
            };
        }
    }

    return null;
}

function findRepairableTarget(entity, worldMatrix, roomMatrix) {
    const facing = getFacingTile(entity);
    const candidates = [
        { tx: facing.tx, ty: facing.ty },
        { tx: facing.tx, ty: facing.feetTY },
        { tx: facing.feetTX, ty: facing.ty },
        { tx: facing.feetTX, ty: facing.feetTY },
        { tx: facing.feetTX, ty: facing.feetTY - 1 },
        { tx: facing.feetTX, ty: facing.feetTY + 1 },
        { tx: facing.feetTX - 1, ty: facing.feetTY },
        { tx: facing.feetTX + 1, ty: facing.feetTY }
    ];

    const seen = new Set();
    for (const c of candidates) {
        const key = `${c.tx}_${c.ty}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const found = getRepairableAtTile(c.tx, c.ty, worldMatrix, roomMatrix);
        if (found) return found;
    }

    return null;
}

function isRepairTargetStillValid(target, worldMatrix, roomMatrix) {
    if (!target) return false;
    const feetTX = Math.floor((hero.x + 8) / 16);
    const feetTY = Math.floor((hero.y + 15) / 16);
    if (Math.abs(feetTX - target.tx) > 3 || Math.abs(feetTY - target.ty) > 3) return false;

    if (target.kind === 'houseBlock') {
        if (!isClientHousePerimeterTile(target.tx, target.ty, worldMatrix, roomMatrix)) return false;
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

function tryPlaceEquippedBlock(worldMatrix, roomMatrix) {
    const held = hero.equipment?.mainHand;
    if (!held || !held.isBuildable || !socket) return false;

    const { tx, ty } = getFacingTile(hero);
    const tileInfo = getTileData(tx * 16 + 8, ty * 16 + 8, worldMatrix, roomMatrix);

    if (!tileInfo || tileInfo.tileID === undefined || tileInfo.tileID === 17) return false;
    if (tileInfo.roomID !== 0) return false;
    if (placedBlocks.has(`${tx}_${ty}`) || getObjectAt(tx, ty) || getObjectFootprintAt(tx, ty)) return false;

    const leftObj = getObjectAt(tx - 1, ty);
    if (leftObj && (leftObj.type === 'FOREST_TREE' || leftObj.type === 'TREE_STUMP')) return false;

    socket.emit('placeBlock', {
        tx,
        ty,
        blockType: held.blockType || 'wall'
    });
    return true;
}

export function handleInteractions(modifier, worldMatrix, roomMatrix, fertilityMatrix) {
    if (hero.buildCooldown > 0) hero.buildCooldown = Math.max(0, hero.buildCooldown - modifier);
    if (hero.chopCooldown > 0) hero.chopCooldown = Math.max(0, hero.chopCooldown - modifier);

    let bx = 0, by = 0;
    if (hero.dir.includes('North')) by = -1;
    if (hero.dir.includes('South')) by = 1;
    if (hero.dir.includes('West'))  bx = -1;
    if (hero.dir.includes('East'))  bx = 1;

    const currentTX = Math.floor((hero.x + 8) / 16);
    const currentTY = Math.floor((hero.y + 15) / 16);

    const tilesToCheck = [
        { tx: currentTX + bx, ty: currentTY + by },
        { tx: currentTX, ty: currentTY }
    ];

    if (bx !== 0 && by !== 0) {
        tilesToCheck.push({ tx: currentTX + bx, ty: currentTY });
        tilesToCheck.push({ tx: currentTX, ty: currentTY + by });
    }

    let tx = currentTX + bx;
    let ty = currentTY + by;
    let obj = null;
    let objGX = tx;
    let objGY = ty;
    let blueprint = null;
    let target = getTileData(tx * 16, ty * 16, worldMatrix, roomMatrix);

    for (const t of tilesToCheck) {
        let foundObj = getObjectAt(t.tx, t.ty);
        let foundGX = t.tx;
        let foundGY = t.ty;

        if (!foundObj) {
            const fp = getObjectFootprintAt(t.tx, t.ty);
            if (fp) {
                foundObj = getObjectAt(fp.gx, fp.gy);
                foundGX = fp.gx;
                foundGY = fp.gy;
            }
        }

        if (foundObj && foundObj.type === 'TREE_STUMP') {
            foundObj = null;
        }

        const foundBp = placedBlocks.get(`${t.tx}_${t.ty}`);
        const tgt = getTileData(t.tx * 16, t.ty * 16, worldMatrix, roomMatrix);
        if (foundObj || foundBp || (tgt && [49, 12, 35, 13].includes(tgt.tileID) && tgt.roomID !== 0)) {
            tx = t.tx;
            ty = t.ty;
            obj = foundObj;
            objGX = foundGX;
            objGY = foundGY;
            blueprint = foundBp;
            target = tgt;
            break;
        }
    }

    const feetTX = Math.floor((hero.x + 8) / 16);
    const feetTY = Math.floor((hero.y + 15) / 16);

    // ==========================================
    // 🧱 STEP 1: PLACE WALL / DOOR / CHOPPING BLOCK WITH SPACE / ATK
    // ==========================================
    if ((inputState.mainBtn || inputState.action) && hero.equipment?.mainHand?.isBuildable) {
        inputState.action = false;
        if (hero.buildCooldown <= 0) {
            if (tryPlaceEquippedBlock(worldMatrix, roomMatrix)) {
                hero.buildCooldown = 0.22;
            }
        }
    }

    // ==========================================
    // 🏛️ INTERACTIONS, HOBBITS, BLUEPRINTS, WORKSTATIONS & DOORS (Key E)
    // ==========================================
    if (inputState.interact) {
        const playerRoom = getTileData(hero.x + 8, hero.y + 15, worldMatrix, roomMatrix).roomID;
        const isOutdoors = (playerRoom === 0 || playerRoom === 9999);
        const nearbyHobbit = (isOutdoors && (hero.z || 0) < 20)
            ? findNearbyFriendlyHobbit(hero, bx, by)
            : null;

        const hasInteractiveObj = obj && INTERACTIVE_OBJ_TYPES.has(obj.type);
        const hasDoorTarget = target && [49, 12, 35, 13].includes(target.tileID) && target.roomID !== 0;

        if (nearbyHobbit && !blueprint) {
            const faceX = (hero.x + 8) + bx * 12;
            const faceY = (hero.y + 12) + by * 12;
            const hobbitDist = Math.hypot((nearbyHobbit.x + 8) - faceX, (nearbyHobbit.y + 12) - faceY);
            const targetDist = (hasInteractiveObj || hasDoorTarget)
                ? Math.hypot((tx * 16 + 8) - faceX, (ty * 16 + 8) - faceY)
                : Infinity;

            if ((!hasInteractiveObj && !hasDoorTarget) || hobbitDist <= targetDist) {
                if (socket) socket.emit('requestHobbitInventory', { hobbitId: nearbyHobbit.id });
                inputState.interact = false;
                return;
            }
        }

        // Step 2: Interact with a placed blueprint Door to start/finish house build
        if (blueprint && blueprint.type === 'door') {
            if (socket) socket.emit('requestHouseBuild', { doorX: tx, doorY: ty });
            inputState.interact = false;
            return;
        }
        if (blueprint && blueprint.type === 'chopping_block') {
            openChoppingMenu({ sourceType: 'block', tx, ty, isMakeshift: false });
            inputState.interact = false;
            return;
        }

        if (obj) {
            const objRoom = obj.houseId || 0;
            const roomRestrictedTypes = ['CHEST_STORAGE', 'BEDROLL'];

            if (roomRestrictedTypes.includes(obj.type) && playerRoom !== objRoom) {
                console.log("🔒 You cannot reach this through the wall!");
                inputState.interact = false;
                return;
            }

            if (obj.type === 'WELL_OBJECT') {
                openWellMenu(objGX, objGY);
                inputState.interact = false;
                return;
            }
            if (obj.type === 'SMELTER') {
                if (socket) socket.emit('request_job', `smelter_${tx}_${ty}`);
                inputState.interact = false;
                return;
            }
            if (obj.type === 'ANVIL') {
                if (socket) socket.emit('request_job', `anvil_${tx}_${ty}`);
                inputState.interact = false;
                return;
            }
            if (obj.type === 'CRAFTING_TABLE') {
                openCraftingTableMenu();
                inputState.interact = false;
                return;
            }
            if (obj.type === 'BUTCHER_SPOT') {
                openButcherMenu();
                inputState.interact = false;
                return;
            }
            if (obj.type === 'WOOD_CHOPPING_BLOCK') {
                openChoppingMenu({ sourceType: 'block', tx: objGX, ty: objGY, isMakeshift: false });
                inputState.interact = false;
                return;
            }
            if (obj.type === 'BEDROLL') {
                if (confirm("🛌 Do you want to sleep here and safely log out?")) {
                    if (socket) socket.emit('updateStats', { hp: hero.hp, energy: hero.energy });
                    setTimeout(() => { window.location.reload(); }, 300);
                }
                inputState.interact = false;
                return;
            }
            if (obj.type === 'STORE_COUNTER') {
                if (socket) {
                    window.isManualStoreRequest = true;
                    socket.emit('requestStore', `store_${tx}_${ty}`);
                }
                inputState.interact = false;
                return;
            }
            if (obj.type === 'CHEST_STORAGE') {
                if (socket) {
                    const chestId = `chest_${tx}_${ty}`;
                    setPlayerRequestedChestId(chestId);
                    socket.emit('requestChest', chestId);
                }
                inputState.interact = false;
                return;
            }
            if (obj.type === 'MAP_TABLE') {
                openMapTableMenu();
                inputState.interact = false;
                return;
            }
            if (obj.type === 'STAIRS_TOGGLE') {
                hero.floor = (hero.floor === 1) ? 2 : 1;
                inputState.interact = false;
                return;
            }
        }

        // Finished House Doors & Key Claiming
        let doorTarget = null;
        if (target && [49, 12, 35, 13].includes(target.tileID) && target.roomID !== 0) {
            doorTarget = target;
        } else {
            const feetTile = getTileData(hero.x + 8, hero.y + 15, worldMatrix, roomMatrix);
            if (feetTile && [35, 13].includes(feetTile.tileID) && feetTile.roomID !== 0) {
                doorTarget = feetTile;
            }
        }

        if (doorTarget) {
            const hasKey = hero.inventory.some(item => item.isKey && item.houseId === doorTarget.roomID);
            const doorMeta = doorStates.get(`${doorTarget.gx}_${doorTarget.gy}`);
            const isClaimed = doorMeta?.claimed;

            if (!hasKey && !isClaimed) {
                if (socket) {
                    socket.emit('claimDoorKey', {
                        gx: doorTarget.gx,
                        gy: doorTarget.gy,
                        houseId: doorTarget.roomID
                    });
                }
                inputState.interact = false;
                return;
            } else if (hasKey) {
                openDoorControlMenu(doorTarget.gx, doorTarget.gy, doorTarget.roomID);
                inputState.interact = false;
                return;
            }
        }

        // Pickup Ground Items
        const centerTX = Math.floor((hero.x + 8) / 16);
        const centerTY = Math.floor((hero.y + 8) / 16);

        let picked = processPickup(centerTX, centerTY);
        if (!picked && (feetTX !== centerTX || feetTY !== centerTY)) {
            picked = processPickup(feetTX, feetTY);
        }
        if (!picked) {
            picked = processPickup(currentTX + bx, currentTY + by);
        }
        if (picked) {
            inputState.interact = false;
            return;
        }

        // Convenience: E also places an equipped wall/door/chopping block if facing an empty valid tile
        if (hero.equipment?.mainHand?.isBuildable) {
            tryPlaceEquippedBlock(worldMatrix, roomMatrix);
        }

        inputState.interact = false;
        return;
    }

    // ==========================================
    // 🔨 WORK / CONSTRUCT / DISMANTLE (Key F)
    // ==========================================
    if (inputState.keyF) {
        inputState.keyF = false;

        if (activeHouseJob) {
            if (socket) {
                socket.emit('workHouseBuild', {
                    doorX: activeHouseJob.doorX,
                    doorY: activeHouseJob.doorY
                });
            }
            return;
        }

        if (blueprint) {
            if (socket) socket.emit('dismantleBlock', { tx, ty });
            return;
        }

        if (obj && (obj.type === 'SMELTER' || obj.type === 'ANVIL')) {
            hero.isWorking = true;
            hero.workingObj = { tx, ty, type: obj.type };
            hero.workTimer = 0;
        }
    }

    if (hero.isWorking && hero.workingObj) {
        const isManualMove = (
            inputState.moveX !== 0 ||
            inputState.moveY !== 0 ||
            (inputState.inputType === 'touch' && inputState.leftJoystick.active)
        );
        if (isManualMove) {
            hero.isWorking = false;
            hero.workingObj = null;
            hero.workTimer = 0;
        } else {
            hero.isMoving = false;
            hero.workTimer += modifier;
            if (hero.workTimer >= 1.0) {
                hero.workTimer -= 1.0;
                if (socket) {
                    socket.emit('work_job_strike', {
                        jobId: `${hero.workingObj.type.toLowerCase()}_${hero.workingObj.tx}_${hero.workingObj.ty}`
                    });
                }
            }
        }
    }

    // ==========================================
    // 🔧 REPAIR DAMAGED WALL / OBJECT (Key R)
    // ==========================================
    if (inputState.keyR) {
        inputState.keyR = false;

        if (!hero.isRepairing && (hero.z || 0) < 20 && isHammerEquipped(hero)) {
            const repairable = findRepairableTarget(hero, worldMatrix, roomMatrix);
            if (repairable) {
                if (!hasWoodPlank(hero)) {
                    alert("You need at least 1x Wood Plank to repair!");
                } else {
                    const dx = (repairable.tx * 16 + 8) - (hero.x + 8);
                    const dy = (repairable.ty * 16 + 8) - (hero.y + 15);
                    if (Math.hypot(dx, dy) > 1) {
                        hero.dir = Math.abs(dx) > Math.abs(dy)
                            ? (dx > 0 ? 'East' : 'West')
                            : (dy > 0 ? 'South' : 'North');
                    }

                    hero.isWorking = false;
                    hero.workingObj = null;
                    hero.isAttacking = false;
                    hero.isWindingUp = false;
                    hero.isMoving = false;
                    hero.isRepairing = true;
                    hero.repairTarget = repairable;
                    hero.repairTimer = 0;
                    hero.repairDuration = 1.0;
                }
            }
        }
    }

    if (hero.isRepairing) {
        const isManualMove = (
            inputState.moveX !== 0 ||
            inputState.moveY !== 0 ||
            (inputState.inputType === 'touch' && inputState.leftJoystick.active)
        );

        if (
            isManualMove ||
            hero.hp <= 0 ||
            (hero.z || 0) >= 20 ||
            !isHammerEquipped(hero) ||
            !hasWoodPlank(hero) ||
            !isRepairTargetStillValid(hero.repairTarget, worldMatrix, roomMatrix)
        ) {
            hero.isRepairing = false;
            hero.repairTarget = null;
            hero.repairTimer = 0;
        } else {
            hero.isMoving = false;
            hero.repairTimer += modifier;
            if (hero.repairTimer >= (hero.repairDuration || 1.0)) {
                const targetToRepair = hero.repairTarget;
                hero.isRepairing = false;
                hero.repairTarget = null;
                hero.repairTimer = 0;

                if (socket) {
                    socket.emit('repairTarget', {
                        kind: targetToRepair.kind,
                        tx: targetToRepair.tx,
                        ty: targetToRepair.ty,
                        anchorGX: targetToRepair.anchorGX,
                        anchorGY: targetToRepair.anchorGY,
                        type: targetToRepair.type
                    });
                }
            }
        }
    }

    // ==========================================
    // ⏬ DROP HELD ITEM (Key G)
    // ==========================================
    if (inputState.drop) {
        inputState.drop = false;
        if (hero.equipment.mainHand && socket) {
            socket.emit('requestDrop', {
                fromMainHand: true,
                amount: 1,
                tx: feetTX,
                ty: feetTY
            });
        }
    }
}

function processPickup(tx, ty) {
    if (hero.inventory.length >= hero.maxSlots) return false;
    const key = `${tx}_${ty}`;
    if (!droppedItems.has(key)) return false;

    if (socket) {
        socket.emit('requestPickup', { tx, ty });
    }
    return true;
}

export function recalculateStats() {
    hero.baseAd = CONFIG.HERO_ATTACK;
    hero.ad = hero.baseAd;

    if (hero.equipment?.mainHand?.isWeapon) {
        hero.ad += (hero.equipment.mainHand.ad || 0);
    }

    hero.speed = CONFIG.HERO_SPEED;

    if (typeof window !== 'undefined' && socket) {
        socket.emit('updateStats', {
            baseAd: hero.baseAd,
            ad: hero.ad,
            speed: hero.speed
        });
    }
}

export function updateHeroStats(modifier, hero) {
    if (hero.attackTimer < 0) {
        hero.attackTimer = Math.min(0, hero.attackTimer + modifier);
    } else if (!hero.isWindingUp) {
        hero.attackTimer = Math.max(0, hero.attackTimer - modifier);
    }

    if (hero.hp > 0 && CONFIG.ENERGY_DRAIN_RATE > 0) {
        hero.energy = Math.max(0, hero.energy - (CONFIG.ENERGY_DRAIN_RATE * modifier));
    }
}

export function handlePvPCombat(modifier, worldMatrix, roomMatrix, hero, remotePlayers) {
    if (hero.isRepairing || hero.equipment?.mainHand?.isBuildable) {
        hero.isAttacking = false;
        hero.isWindingUp = false;
        return;
    }

    if (hero.target) {
        const live = hero.target.isWildlife
            ? wildlifeEntities.get(hero.target.id)
            : remotePlayers.get(hero.target.id);
        if (live) {
            hero.target.x = live.x;
            hero.target.y = live.y;
            hero.target.hp = live.hp;
        }
    }

    const isManualMove = (
        inputState.moveX !== 0 ||
        inputState.moveY !== 0 ||
        (inputState.inputType === 'touch' && inputState.leftJoystick.active)
    );

    if (inputState.mainBtn || inputState.action) {
        inputState.action = false;
        scanForTarget(hero, 150, worldMatrix, roomMatrix);

        const facing = getFacingTile(hero);
        const tree = !isManualMove ? findAdjacentTree(facing.tx, facing.ty, facing.feetTX, facing.feetTY) : null;
        const houseBlock = !isManualMove ? findAttackableHouseBlock(facing, worldMatrix, roomMatrix) : null;
        const destructibleObj = !isManualMove ? findAttackableDestructibleObject(facing) : null;
        const targetDist = currentTarget
            ? Math.hypot((currentTarget.x + 8) - (hero.x + 8), (currentTarget.y + 8) - (hero.y + 8))
            : Infinity;

        // Chop/smash adjacent tree, house block, or destructible object unless a target is in melee range (<= 28px)
        if (tree && (!currentTarget || (currentTarget.isWildlife && targetDist > 28))) {
            setLockedTarget(null);
            hero.target = null;
            hero.isAttacking = false;
            if (hero.chopCooldown <= 0 && socket) {
                hero.chopCooldown = 0.35;
                hero.attackTimer = -0.25;
                emitHitSparks(tree.gx * 16 + 16, tree.gy * 16 + 8);
                socket.emit('chopTree', { gx: tree.gx, gy: tree.gy });
            }
        } else if (houseBlock && (!currentTarget || (currentTarget.isWildlife && targetDist > 28))) {
            setLockedTarget(null);
            hero.target = null;
            hero.isAttacking = false;
            if (hero.chopCooldown <= 0 && socket) {
                hero.chopCooldown = 0.35;
                hero.attackTimer = -0.25;
                emitHitSparks(houseBlock.tx * 16 + 8, houseBlock.ty * 16 + 8);
                socket.emit('attackBuildingBlock', { tx: houseBlock.tx, ty: houseBlock.ty });
            }
        } else if (destructibleObj && (!currentTarget || (currentTarget.isWildlife && targetDist > 28))) {
            setLockedTarget(null);
            hero.target = null;
            hero.isAttacking = false;
            if (hero.chopCooldown <= 0 && socket) {
                hero.chopCooldown = 0.35;
                hero.attackTimer = -0.25;
                emitHitSparks(destructibleObj.tx * 16 + 8, destructibleObj.ty * 16 + 8);
                socket.emit('attackObject', destructibleObj);
            }
        } else if (currentTarget) {
            hero.target = currentTarget;
            setLockedTarget(currentTarget);
            if (!isManualMove) hero.isAttacking = true;
        }
    } else if (!hero.isAttacking) {
        hero.target = null;
        setLockedTarget(null);
    }

    if (hero.hp <= 0 || isManualMove) {
        hero.isAttacking = false;
        hero.isWindingUp = false;
        return;
    }

    if (hero.isAttacking && hero.target) {
        if (hero.isWindingUp) {
            hero.attackTimer += modifier;
            const windUpLimit = 0.3 / (hero.attackSpeed || 1.0);

            if (hero.attackTimer >= windUpLimit) {
                if (socket) {
                    if (hero.target.isWildlife) {
                        emitHitSparks(hero.target.x + 8, hero.target.y + 8);
                        socket.emit('attackWildlife', {
                            targetId: hero.target.id,
                            damage: hero.ad
                        });
                    } else {
                        socket.emit('pvpAttack', {
                            targetId: hero.target.id,
                            damage: hero.ad
                        });
                    }
                }

                hero.isWindingUp = false;
                hero.attackTimer = -0.25;

                if (hero.target && hero.target.hp <= 0) {
                    hero.isAttacking = false;
                    hero.target = null;
                    setLockedTarget(null);
                }
            }
        } else {
            const dx = (hero.target.x + 8) - (hero.x + 8);
            const dy = (hero.target.y + 8) - (hero.y + 8);
            const attackRange = hero.attackRange || 24;

            if ((dx * dx) + (dy * dy) <= attackRange * attackRange) {
                hero.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'East' : 'West') : (dy > 0 ? 'South' : 'North');
                if (hero.attackTimer >= 0) hero.isWindingUp = true;
            }
        }
    }
}