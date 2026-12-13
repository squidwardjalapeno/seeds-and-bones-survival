// src/combat.js
import { remotePlayers, wildlifeEntities, houseBlockDamage } from './multiplayer.js';
import { getTileData } from './physics.js';

export let currentTarget = null;
export let lockedTarget = null;

export function setLockedTarget(target) {
    lockedTarget = target;
}

if (typeof window !== 'undefined' && window.logStep) {
    window.logStep("combat.js loaded");
}

function canEngageAcrossDoorOrBreach(heroTile, entTile, distSq) {
    if (distSq > 36 * 36) return false;
    const isOpenOrBroken = (t) =>
        t && (t.tileID === 35 || !!houseBlockDamage.get(`${t.gx}_${t.gy}`)?.broken);
    return isOpenOrBroken(heroTile) || isOpenOrBroken(entTile);
}

export function scanForTarget(hero, range = 150, worldMatrix, roomMatrix) {
    if (lockedTarget) {
        currentTarget = lockedTarget;
        return;
    }

    let bestTarget = null;
    let nearestDist = Infinity;

    const heroTile = getTileData(hero.x + 8, hero.y + 15, worldMatrix, roomMatrix);
    const heroRoomRaw = heroTile ? (heroTile.roomID || 0) : 0;
    const heroHouseId = (heroRoomRaw === 9999) ? 0 : heroRoomRaw;

    const checkEntity = (entity, maxRange) => {
        if (!entity || entity.hp <= 0 || entity.isOffline || entity.isFriendly) return;

        const dx = (entity.x + 8) - (hero.x + 8);
        const dy = (entity.y + 8) - (hero.y + 8);
        const distSq = dx * dx + dy * dy;

        if (worldMatrix && roomMatrix) {
            const entTile = getTileData(entity.x + 8, entity.y + 15, worldMatrix, roomMatrix);
            const entRoomRaw = entTile ? (entTile.roomID || 0) : 0;
            const entHouseId = (entRoomRaw === 9999) ? 0 : entRoomRaw;
            if (heroHouseId !== entHouseId && !canEngageAcrossDoorOrBreach(heroTile, entTile, distSq)) {
                return;
            }
        }

        if (distSq < maxRange * maxRange && distSq < nearestDist) {
            nearestDist = distSq;
            bestTarget = entity;
        }
    };

    remotePlayers.forEach(p => checkEntity(p, range));
    wildlifeEntities.forEach(w => checkEntity(w, w.type === 'hobbit' ? range : Math.min(range, 96)));

    currentTarget = bestTarget;
}

export function validateTarget(hero, range = 250, worldMatrix, roomMatrix) {
    if (!lockedTarget) return;

    if (lockedTarget.isWildlife && !wildlifeEntities.has(lockedTarget.id)) {
        lockedTarget = null;
        hero.isAttacking = false;
        hero.target = null;
        hero.isWindingUp = false;
        return;
    }

    const dx = lockedTarget.x - hero.x;
    const dy = lockedTarget.y - hero.y;
    const distSq = dx * dx + dy * dy;

    let sameRoom = true;
    if (worldMatrix && roomMatrix) {
        const heroTile = getTileData(hero.x + 8, hero.y + 15, worldMatrix, roomMatrix);
        const entTile = getTileData(lockedTarget.x + 8, lockedTarget.y + 15, worldMatrix, roomMatrix);
        const heroHouse = (heroTile?.roomID === 9999) ? 0 : (heroTile?.roomID || 0);
        const entHouse = (entTile?.roomID === 9999) ? 0 : (entTile?.roomID || 0);
        sameRoom = (heroHouse === entHouse) || canEngageAcrossDoorOrBreach(heroTile, entTile, distSq);
    }

    if (lockedTarget.hp <= 0 || distSq > range * range || !sameRoom) {
        lockedTarget = null;
        hero.isAttacking = false;
        hero.target = null;
        hero.isWindingUp = false;
    }
}