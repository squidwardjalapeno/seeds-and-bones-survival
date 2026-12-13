// src/entities.js
import { CONFIG } from '../shared/config.js';
import { setWorldSeed } from './mapGenerator.js';

if (typeof window !== 'undefined' && window.logStep) {
    window.logStep("entities.js loaded");
}

// ==========================================
// 🛡️ HERO DATA PROFILE
// ==========================================
export const hero = {
    x: 500,
    y: 500,
    z: 0,
    climbingOutpost: null,
    onOutpost: null,
    outpostGY: undefined,
    floor: 1,
    dir: 'South',
    animState: 'idle',
    animTimer: 0,
    frame: 0,
    isMoving: false,

    energy: CONFIG.HERO_ENERGY,
    maxEnergy: CONFIG.HERO_ENERGY,

    hp: CONFIG.HERO_HP,
    maxHp: CONFIG.HERO_HP,

    baseAd: CONFIG.HERO_ATTACK,
    ad: CONFIG.HERO_ATTACK,
    armor: CONFIG.HERO_ARMOR,
    speed: CONFIG.HERO_SPEED,

    equipment: {
        mainHand: null
    },

    target: null,
    isAttacking: false,
    isWindingUp: false,
    attackTimer: 0,
    attackSpeed: 1.0,
    attackRange: 24,

    buildCooldown: 0,
    chopCooldown: 0,

    // In src/entities.js -> inside `export const hero = { ... }` (right after workTimer)
    isWorking: false,
    workingObj: null,
    workTimer: 0,

    isRepairing: false,
    repairTarget: null,
    repairTimer: 0,
    repairDuration: 1.0,

    inventory: [],
    maxSlots: 10,
    selectedSlot: 0
};

export const safeSpawn = { x: 800, y: 800 };

// ==========================================
// 🌍 GLOBAL GAMESTATE
// ==========================================
export const gameState = {
    lastLoggedCell: null
};

export function getFocusCoordinates() {
    return { x: hero.x, y: hero.y, floor: hero.floor || 1 };
}

function isTileDryLand(gx, gy, worldMatrix, roomMatrix) {
    if (!worldMatrix) return true;
    const cx = Math.floor(gx / 100);
    const cy = Math.floor(gy / 100);
    const chunk = worldMatrix[cx]?.[cy];
    if (!chunk) return false;
    const lx = ((gx % 100) + 100) % 100;
    const ly = ((gy % 100) + 100) % 100;
    const idx = ly * 100 + lx;
    const tID = chunk[idx];
    const rID = roomMatrix?.[cx]?.[cy]?.[idx] || 0;
    return tID !== undefined && tID !== 17 && rID === 0;
}

// ==========================================
// 🌲 SHARED WILDERNESS SPAWNING
// ==========================================
// In src/entities.js

export function resetEntities(worldMap, worldMatrix = null, roomMatrix = null) {
    if (CONFIG.DEBUG_MODE) {
    hero.x = 1050 * 16;
    hero.y = 1052 * 16;
        safeSpawn.x = hero.x;
        safeSpawn.y = hero.y;
        hero.hp = hero.maxHp;
        hero.energy = hero.maxEnergy;
        hero.target = null;
        console.log("🛠️ DEBUG_MODE: Hero spawned on path at [1012, 1000]");
        return;
    }
    // ...

    const mapWidth = CONFIG.MAP_SIZE;
    // ... keep the rest of your original resetEntities search below
    const mapHeight = CONFIG.MAP_SIZE;

    setWorldSeed(window.worldSeed || 12345);

    const midX = Math.floor(mapWidth / 2);
    const midY = Math.floor(mapHeight / 2);

    let spawnGX = midX * 100 + 50;
    let spawnGY = midY * 100 + 50;
    let foundDryTile = false;

    // Spiral outward from center chunk to find a verified dry land tile
    for (let radius = 0; radius < Math.max(mapWidth, mapHeight) && !foundDryTile; radius++) {
        for (let dy = -radius; dy <= radius && !foundDryTile; dy++) {
            for (let dx = -radius; dx <= radius && !foundDryTile; dx++) {
                if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
                const cx = midX + dx;
                const cy = midY + dy;
                if (cx <= 0 || cx >= mapWidth - 1 || cy <= 0 || cy >= mapHeight - 1) continue;

                const val = worldMap[(cy * mapWidth) + cx];
                if (val >= CONFIG.LAND_THRESHOLD && val !== 12) {
                    const centerGX = cx * 100 + 50;
                    const centerGY = cy * 100 + 50;

                    for (let ty = -20; ty <= 20 && !foundDryTile; ty += 2) {
                        for (let tx = -20; tx <= 20 && !foundDryTile; tx += 2) {
                            if (isTileDryLand(centerGX + tx, centerGY + ty, worldMatrix, roomMatrix)) {
                                spawnGX = centerGX + tx;
                                spawnGY = centerGY + ty;
                                foundDryTile = true;
                            }
                        }
                    }
                }
            }
        }
    }

    hero.x = spawnGX * 16;
    hero.y = spawnGY * 16;
    safeSpawn.x = hero.x;
    safeSpawn.y = hero.y;
    hero.hp = hero.maxHp;
    hero.target = null;
    hero.energy = hero.maxEnergy;

    console.log(`🌲 Hero Spawned on Land Tile: [${spawnGX}, ${spawnGY}]`);
}