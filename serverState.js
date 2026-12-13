// serverState.js
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { CONFIG } from './shared/config.js';
import {
    DESTRUCTIBLE_OBJECTS,
    getDebugCompoundObjects,
    getObjectFootprintTiles
} from './shared/destructibles.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

// ==========================================
// 1. WORKSTATION CONFIGURATIONS
// ==========================================
export const WORKSTATION_CONFIGS = {
    smelter: {
        maxWork: 200,
        inputItem: 'iron_ore',
        inputCount: 1,
        outputItem: 'iron_ingot'
    },
    anvil: {
        maxWork: 300,
        inputItem: 'iron_ingot',
        inputCount: 1,
        outputItem: 'weapon_dagger'
    }
};

// ==========================================
// 2. IN-MEMORY LIVE STATE
// ==========================================
export const worldSeed = Math.floor(Math.random() * 999999);
export const players = {};
export const droppedItems = new Map(); // key: "tx_ty", value: { tx, ty, item }
export const activeJobs = new Map();   // key: jobId, value: { workLeft, maxWork, active, ready }

// Modular Building, Destructible Objects & Resource State
export const placedBlocks = new Map();          // key: "tx_ty", value: { tx, ty, type: 'wall'|'door'|'chopping_block', owner }
export const builtHouses = new Map();           // key: houseId, value: { id, tiles, doors, meta }
export const collapsedHouses = new Map();       // key: houseId, value: { id, tiles }
export const finishedHouseTiles = new Map();    // key: "tx_ty", value: houseId
export const houseBlockDamage = new Map();      // key: "tx_ty", value: { tx, ty, houseId, hp, maxHp, broken }
export const objectDamage = new Map();          // key: "gx_gy", value: { gx, gy, type, hp, maxHp, destroyed }
export const destroyedObjects = new Map();      // key: "gx_gy", value: { gx, gy, type, ruinType, width, height, source }
export const debugStaticObjects = new Map();    // key: "gx_gy", value: { gx, gy, type, meta }
export const debugObjectFootprints = new Map(); // key: "tx_ty", value: "gx_gy"
export const houseJobs = new Map();             // key: "doorX_doorY", value: job progress
export const treeHealth = new Map();            // key: "gx_gy", value: remaining hits
export const choppedTrees = new Map();          // key: "gx_gy", value: respawnTimestamp

export const wildlife = new Map();              // key: id, value: squirrel entity
export const pendingWildlifeRespawns = [];      // timestamps for respawning killed squirrels

let nextWildlifeId = 1;
export function allocateWildlifeId() {
    return `sq_${nextWildlifeId++}`;
}

// RimWorld-Inspired Colony State
export const colonies = new Map(); // key: colonyId, value: colony record
let nextColonyId = 1;
export function allocateColonyId() {
    return `colony_${nextColonyId++}`;
}

if (CONFIG.DEBUG_MODE) {
    for (const obj of getDebugCompoundObjects()) {
        const anchorKey = `${obj.gx}_${obj.gy}`;
        debugStaticObjects.set(anchorKey, obj);

        const cfg = DESTRUCTIBLE_OBJECTS[obj.type];
        const width = cfg?.width || 1;
        const height = cfg?.height || 1;

        for (const { tx, ty } of getObjectFootprintTiles(obj.gx, obj.gy, width, height)) {
            debugObjectFootprints.set(`${tx}_${ty}`, anchorKey);
        }
    }
}

export function isHousePerimeterTile(tx, ty) {
    const houseId = finishedHouseTiles.get(`${tx}_${ty}`);
    if (!houseId) return false;

    const neighbors = [
        `${tx - 1}_${ty}`,
        `${tx + 1}_${ty}`,
        `${tx}_${ty - 1}`,
        `${tx}_${ty + 1}`
    ];
    return neighbors.some(nKey => finishedHouseTiles.get(nKey) !== houseId);
}

export function resolveServerDestructibleObject(
    tx,
    ty,
    clientType = null,
    clientAnchorGX = null,
    clientAnchorGY = null
) {
    const tileKey = `${tx}_${ty}`;

    // 1. Player-placed destructible blocks (e.g. placed Wood Chopping Block)
    const placed = placedBlocks.get(tileKey);
    if (placed && DESTRUCTIBLE_OBJECTS[placed.type]) {
        return {
            gx: tx,
            gy: ty,
            type: placed.type,
            source: 'placed',
            config: DESTRUCTIBLE_OBJECTS[placed.type]
        };
    }

    // 2. Debug compound static objects (palisade walls, gates, outpost, well, stations)
    const debugAnchorKey = debugObjectFootprints.get(tileKey);
    if (debugAnchorKey && !destroyedObjects.has(debugAnchorKey)) {
        const obj = debugStaticObjects.get(debugAnchorKey);
        const cfg = obj ? DESTRUCTIBLE_OBJECTS[obj.type] : null;
        if (obj && cfg) {
            return {
                gx: obj.gx,
                gy: obj.gy,
                type: obj.type,
                source: 'static',
                config: cfg
            };
        }
    }

    // 3. Procedural-world static objects (e.g. village/town wells when DEBUG_MODE is false)
    if (!CONFIG.DEBUG_MODE && clientType && DESTRUCTIBLE_OBJECTS[clientType]) {
        const cfg = DESTRUCTIBLE_OBJECTS[clientType];
        const gx = Number.isInteger(clientAnchorGX) ? clientAnchorGX : tx;
        const gy = Number.isInteger(clientAnchorGY) ? clientAnchorGY : ty;
        const anchorKey = `${gx}_${gy}`;

        if (!destroyedObjects.has(anchorKey)) {
            const insideFootprint = getObjectFootprintTiles(gx, gy, cfg.width, cfg.height)
                .some(t => t.tx === tx && t.ty === ty);
            if (insideFootprint) {
                return {
                    gx,
                    gy,
                    type: clientType,
                    source: 'static',
                    config: cfg
                };
            }
        }
    }

    return null;
}

// ==========================================
// 3. PERSISTENCE & JSON DATABASE I/O
// ==========================================
const FILES = {
    users:     path.join(DATA_DIR, 'persistence.json'),
    auth:      path.join(DATA_DIR, 'auth.json'),
    chests:    path.join(DATA_DIR, 'chests.json'),
    stores:    path.join(DATA_DIR, 'stores.json'),
    doors:     path.join(DATA_DIR, 'doors.json'),
    buildings: path.join(DATA_DIR, 'buildings.json'),
    colonies:  path.join(DATA_DIR, 'colonies.json')
};

function loadJson(filePath, fallback = {}) {
    if (!fs.existsSync(filePath)) return fallback;
    try {
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (err) {
        console.error(`❌ Failed to load ${path.basename(filePath)}:`, err.message);
        return fallback;
    }
}

function writeJson(filePath, data) {
    try {
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
    } catch (err) {
        console.error(`❌ Failed to save ${path.basename(filePath)}:`, err.message);
    }
}

export let userDb  = loadJson(FILES.users, {});
export let authDb  = loadJson(FILES.auth, {});
export let chestDb = loadJson(FILES.chests, {});
export let storeDb = loadJson(FILES.stores, {});
export let doorDb  = loadJson(FILES.doors, {});
const buildingDb   = loadJson(FILES.buildings, {
    nextHouseId: 2,
    placedBlocks: [],
    builtHouses: [],
    collapsedHouses: [],
    houseBlockDamage: [],
    objectDamage: [],
    destroyedObjects: []
});
const colonyDb     = loadJson(FILES.colonies, {
    nextColonyId: 1,
    list: []
});

export let nextHouseId = Math.max(2, buildingDb.nextHouseId || 2);
export function allocateHouseId() {
    return nextHouseId++;
}

nextColonyId = Math.max(1, colonyDb.nextColonyId || 1);
if (Array.isArray(colonyDb.list)) {
    for (const c of colonyDb.list) {
        colonies.set(c.id, c);
    }
}

export const DEBUG_HOUSE = {
    id: 1,
    tiles: [
        // Row 1045: Roof Top (Darkened rear planks + ridge log + vertical planks)
        { tx: 1053, ty: 1045, tileID: 70, isDoor: false },
        { tx: 1054, ty: 1045, tileID: 70, isDoor: false },
        { tx: 1055, ty: 1045, tileID: 70, isDoor: false },
        { tx: 1056, ty: 1045, tileID: 70, isDoor: false },
        { tx: 1057, ty: 1045, tileID: 70, isDoor: false },
        { tx: 1058, ty: 1045, tileID: 70, isDoor: false },

        // Row 1046: Main Roof Slope (2px vertical planks)
        { tx: 1053, ty: 1046, tileID: 40, isDoor: false },
        { tx: 1054, ty: 1046, tileID: 40, isDoor: false },
        { tx: 1055, ty: 1046, tileID: 40, isDoor: false },
        { tx: 1056, ty: 1046, tileID: 40, isDoor: false },
        { tx: 1057, ty: 1046, tileID: 40, isDoor: false },
        { tx: 1058, ty: 1046, tileID: 40, isDoor: false },

        // Row 1047: Lower Roof Eaves (Log cut ends going across + log walls)
        { tx: 1053, ty: 1047, tileID: 76, isDoor: false },
        { tx: 1054, ty: 1047, tileID: 75, isDoor: false },
        { tx: 1055, ty: 1047, tileID: 75, isDoor: false },
        { tx: 1056, ty: 1047, tileID: 75, isDoor: false },
        { tx: 1057, ty: 1047, tileID: 75, isDoor: false },
        { tx: 1058, ty: 1047, tileID: 77, isDoor: false },

        // Row 1048: Upper Log Wall
        { tx: 1053, ty: 1048, tileID: 78, isDoor: false },
        { tx: 1054, ty: 1048, tileID: 48, isDoor: false },
        { tx: 1055, ty: 1048, tileID: 48, isDoor: false },
        { tx: 1056, ty: 1048, tileID: 48, isDoor: false },
        { tx: 1057, ty: 1048, tileID: 48, isDoor: false },
        { tx: 1058, ty: 1048, tileID: 79, isDoor: false },

        // Row 1049: Front Facade (Door centered at 1055, 1049)
        { tx: 1053, ty: 1049, tileID: 78, isDoor: false },
        { tx: 1054, ty: 1049, tileID: 50, isDoor: false },
        { tx: 1055, ty: 1049, tileID: 49, isDoor: true },
        { tx: 1056, ty: 1049, tileID: 50, isDoor: false },
        { tx: 1057, ty: 1049, tileID: 52, isDoor: false },
        { tx: 1058, ty: 1049, tileID: 79, isDoor: false }
    ],
    doors: [
        { tx: 1055, ty: 1049 }
    ],
    meta: {
        type: 'MODULAR_HOUSE',
        frontX: 1053,
        frontY: 1049,
        minX: 1053,
        maxX: 1058,
        minY: 1045,
        maxY: 1049
    }
};

if (Array.isArray(buildingDb.placedBlocks)) {
    for (const b of buildingDb.placedBlocks) {
        placedBlocks.set(`${b.tx}_${b.ty}`, b);
    }
}
if (Array.isArray(buildingDb.builtHouses)) {
    for (const h of buildingDb.builtHouses) {
        builtHouses.set(h.id, h);
        for (const t of h.tiles) {
            finishedHouseTiles.set(`${t.tx}_${t.ty}`, h.id);
        }
    }
}
if (Array.isArray(buildingDb.collapsedHouses)) {
    for (const ch of buildingDb.collapsedHouses) {
        collapsedHouses.set(ch.id, ch);
    }
}

if (Array.isArray(buildingDb.houseBlockDamage)) {
    for (const d of buildingDb.houseBlockDamage) {
        if (finishedHouseTiles.has(`${d.tx}_${d.ty}`)) {
            houseBlockDamage.set(`${d.tx}_${d.ty}`, d);
        }
    }
}

// Ensure debug house exists at the active top-right fort coordinates (unless already collapsed)
const existingDebugHouse = builtHouses.get(1);
if ((!existingDebugHouse && !collapsedHouses.has(1)) ||
    existingDebugHouse?.meta?.frontX === 1010 ||
    existingDebugHouse?.meta?.frontX === 1048) {
    for (const [k, id] of finishedHouseTiles.entries()) {
        if (id === 1) finishedHouseTiles.delete(k);
    }
    for (const [k, d] of houseBlockDamage.entries()) {
        if (d.houseId === 1) houseBlockDamage.delete(k);
    }
    delete doorDb["1050_1050"];
    builtHouses.set(1, DEBUG_HOUSE);
    for (const t of DEBUG_HOUSE.tiles) {
        finishedHouseTiles.set(`${t.tx}_${t.ty}`, 1);
    }
}
if (!collapsedHouses.has(1) && !doorDb["1055_1049"]) {
    doorDb["1055_1049"] = { locked: false, claimed: false };
}

if (Array.isArray(buildingDb.objectDamage)) {
    for (const d of buildingDb.objectDamage) {
        objectDamage.set(`${d.gx}_${d.gy}`, d);
    }
}

if (Array.isArray(buildingDb.destroyedObjects)) {
    for (const r of buildingDb.destroyedObjects) {
        destroyedObjects.set(`${r.gx}_${r.gy}`, r);
    }
}

console.log(
    `✅ Loaded ${Object.keys(userDb).length} player profile(s), ` +
    `${placedBlocks.size} placed block(s), ${builtHouses.size} house(s), ` +
    `${destroyedObjects.size} destroyed object(s), ${colonies.size} colonie(s).`
);

export const saveUsers     = () => writeJson(FILES.users, userDb);
export const saveAuth      = () => writeJson(FILES.auth, authDb);
export const saveChests    = () => writeJson(FILES.chests, chestDb);
export const saveStores    = () => writeJson(FILES.stores, storeDb);
export const saveDoors     = () => writeJson(FILES.doors, doorDb);
export const saveBuildings = () => writeJson(FILES.buildings, {
    nextHouseId,
    placedBlocks: Array.from(placedBlocks.values()),
    builtHouses: Array.from(builtHouses.values()),
    collapsedHouses: Array.from(collapsedHouses.values()),
    houseBlockDamage: Array.from(houseBlockDamage.values()),
    objectDamage: Array.from(objectDamage.values()),
    destroyedObjects: Array.from(destroyedObjects.values())
});
export const saveColonies = () => writeJson(FILES.colonies, {
    nextColonyId,
    list: Array.from(colonies.values())
});

export function getColonyByWell(gx, gy) {
    for (const col of colonies.values()) {
        if (col.wellGX === gx && col.wellGY === gy) return col;
    }
    return null;
}

export function getColonyByMember(wallet) {
    if (!wallet) return null;
    for (const col of colonies.values()) {
        if (Array.isArray(col.members) && col.members.includes(wallet)) return col;
    }
    return null;
}

export function syncPlayerAndSave(socketId) {
    const p = players[socketId];
    if (!p || !p.wallet || p.wallet.startsWith('Guest_')) return;

    userDb[p.wallet] = {
        ...p,
        id: undefined,
        target: null
    };

    saveUsers();
}

// ==========================================
// 4. INVENTORY & WORKSTATION HELPERS
// ==========================================
export function giveItemToServerInventory(player, newItem) {
    if (!newItem) return false;
    if (!player.inventory) player.inventory = [];

    const maxSlots = 10;
    const maxStack = newItem.maxStack || 1;

    if (maxStack > 1) {
        const existing = player.inventory.find(
            i => i.seedType === newItem.seedType && i.count < maxStack
        );
        if (existing) {
            const space = maxStack - existing.count;
            if (newItem.count <= space) {
                existing.count += newItem.count;
                return true;
            } else {
                existing.count = maxStack;
                newItem.count -= space;
            }
        }
    }

    if (player.inventory.length < maxSlots) {
        player.inventory.push(newItem);
        return true;
    }

    return false;
}

export function getJobConfig(jobId) {
    const tableType = jobId.split('_')[0];
    return WORKSTATION_CONFIGS[tableType] || null;
}