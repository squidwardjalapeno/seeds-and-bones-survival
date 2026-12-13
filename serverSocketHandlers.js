// serverSocketHandlers.js
import { CONFIG } from './shared/config.js';
import { ITEM_TYPES, CRAFTING_RECIPES, WOODCHOPPING_RECIPES, createItem } from './shared/items.js';
import { detectEnclosedStructure, computeHouseLayout } from './shared/buildingUtils.js';
import {
    players,
    droppedItems,
    activeJobs,
    placedBlocks,
    builtHouses,
    collapsedHouses,
    finishedHouseTiles,
    houseBlockDamage,
    objectDamage,
    destroyedObjects,
    debugStaticObjects,
    colonies,
    allocateColonyId,
    getColonyByWell,
    getColonyByMember,
    saveColonies,
    houseJobs,
    treeHealth,
    choppedTrees,
    wildlife,
    pendingWildlifeRespawns,
    allocateHouseId,
    resolveServerDestructibleObject,
    userDb,
    chestDb,
    storeDb,
    doorDb,
    authDb,
    saveUsers,
    saveChests,
    saveStores,
    saveDoors,
    saveAuth,
    saveBuildings,
    syncPlayerAndSave,
    giveItemToServerInventory,
    getJobConfig
} from './serverState.js';
import {
    damageHouseBlock,
    damageDestructibleObject,
    repairHouseBlock,
    repairDestructibleObject
} from './serverWorldActions.js';

function getDirectionToward(from, to) {
    const dx = (to.x || 0) - (from.x || 0);
    const dy = (to.y || 0) - (from.y || 0);
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return from.dir || 'South';
    const dirs = ['East', 'SouthEast', 'South', 'SouthWest', 'West', 'NorthWest', 'North', 'NorthEast'];
    const angle = Math.atan2(dy, dx);
    const idx = Math.round(angle / (Math.PI / 4));
    return dirs[((idx % 8) + 8) % 8];
}

function addItemToContainer(container, maxSlots, incomingItem) {
    const item = { ...incomingItem };
    const maxStack = item.maxStack || 1;
    let movedAny = false;

    if (maxStack > 1) {
        for (const existing of container) {
            if (existing.seedType === item.seedType && existing.count < maxStack) {
                const space = maxStack - existing.count;
                const add = Math.min(space, item.count);
                existing.count += add;
                item.count -= add;
                movedAny = true;
                if (item.count <= 0) return { movedAny: true, remaining: 0 };
            }
        }
    }

    if (item.count > 0 && container.length < maxSlots) {
        container.push(item);
        return { movedAny: true, remaining: 0 };
    }

    return { movedAny, remaining: item.count };
}

export function registerSocketHandlers(io, socket) {
    // Sync persistent doors, ground items, buildings, colonies, damage, ruins, and chopped trees
    socket.emit('initDoorStates', doorDb);
    socket.emit('initDroppedItems', Array.from(droppedItems.values()));
    socket.emit('initWorldBuildings', {
        placedBlocks: Array.from(placedBlocks.values()),
        builtHouses: Array.from(builtHouses.values()),
        collapsedHouses: Array.from(collapsedHouses.values()),
        choppedTrees: Array.from(choppedTrees.keys()),
        houseBlockDamage: Array.from(houseBlockDamage.values()),
        objectDamage: Array.from(objectDamage.values()),
        destroyedObjects: Array.from(destroyedObjects.values())
    });
    socket.emit('initColonies', Array.from(colonies.values()));

    // ==========================================
    // 🕹️ MOVEMENT
    // ==========================================
    socket.on('movement', (data) => {
        const player = players[socket.id];
        if (!player) return;

        player.x = data.x;
        player.y = data.y;
        player.z = data.z || 0;
        player.outpostGY = data.outpostGY;
        player.dir = data.dir;
        player.animFrame = data.animFrame;
        player.isMoving = data.isMoving;
        player.isWindingUp = data.isWindingUp;
        player.isRepairing = !!data.isRepairing;
        player.currentTileID = data.currentTileID;
    });

    // ==========================================
    // 🔐 AUTHENTICATION (WEB2 & GUEST)
    // ==========================================
    socket.on('registerUser', (data) => {
        const { username, password } = data || {};
        const safeUser = (username || '').trim().toLowerCase();

        if (!safeUser || !password) {
            socket.emit('authResponse', { success: false, message: "Enter a username and password." });
            return;
        }
        if (authDb[safeUser]) {
            socket.emit('authResponse', { success: false, message: "Username already taken." });
            return;
        }

        authDb[safeUser] = password;
        saveAuth();
        socket.emit('authResponse', { success: true, wallet: `User_${safeUser}` });
    });

    socket.on('loginUser', (data) => {
        const { username, password } = data || {};
        const safeUser = (username || '').trim().toLowerCase();

        if (authDb[safeUser] && authDb[safeUser] === password) {
            socket.emit('authResponse', { success: true, wallet: `User_${safeUser}` });
        } else {
            socket.emit('authResponse', { success: false, message: "Invalid username or password." });
        }
    });

    socket.on('identifyWallet', (data) => {
        const address = (typeof data === 'object') ? data.address : data;
        if (!address) return;

        socket.wallet = address;
        const existingColony = getColonyByMember(address);

        if (CONFIG.DEBUG_MODE) {
            players[socket.id].x = 1050 * CONFIG.TILE_SIZE;
            players[socket.id].y = 1052 * CONFIG.TILE_SIZE;
            players[socket.id].spawnX = 1050 * CONFIG.TILE_SIZE;
            players[socket.id].spawnY = 1052 * CONFIG.TILE_SIZE;
            players[socket.id].wallet = address;
            players[socket.id].colonyId = existingColony ? existingColony.id : null;
            syncPlayerAndSave(socket.id);
            socket.emit('restoreHero', players[socket.id]);
            return;
        }

        if (userDb[address]) {
            console.log(`💾 Restore: ${address} (${userDb[address].inventory?.length || 0} items)`);
            players[socket.id] = {
                ...players[socket.id],
                ...userDb[address],
                id: socket.id,
                isOffline: false,
                colonyId: existingColony ? existingColony.id : null
            };
        } else {
            // New player / guest: use the safe wilderness spawn coordinates selected by client
            if (typeof data === 'object' && data.spawnX !== undefined && data.spawnY !== undefined) {
                players[socket.id].x = data.spawnX;
                players[socket.id].y = data.spawnY;
                players[socket.id].spawnX = data.spawnX;
                players[socket.id].spawnY = data.spawnY;
            }
            players[socket.id].wallet = address;
            players[socket.id].inventory = [];
            players[socket.id].colonyId = existingColony ? existingColony.id : null;
            syncPlayerAndSave(socket.id);
        }

        socket.emit('restoreHero', players[socket.id]);
    });

    // ==========================================
    // 🏕️ COLONY SYSTEM (RIMWORLD-INSPIRED)
    // ==========================================
    socket.on('formColony', (data) => {
        const { wellGX, wellGY, name } = data || {};
        const player = players[socket.id];
        if (!player || !socket.wallet || wellGX === undefined || wellGY === undefined) return;

        const px = Math.floor((player.x + 8) / CONFIG.TILE_SIZE);
        const py = Math.floor((player.y + 15) / CONFIG.TILE_SIZE);
        if (Math.abs(px - wellGX) > 4 || Math.abs(py - wellGY) > 4) {
            socket.emit('serverMessage', 'Move closer to the well to found a colony.');
            return;
        }

        const wellKey = `${wellGX}_${wellGY}`;
        if (destroyedObjects.has(wellKey)) {
            socket.emit('serverMessage', 'That well is ruined and cannot sustain a colony.');
            return;
        }

        if (getColonyByMember(socket.wallet)) {
            socket.emit('serverMessage', 'You already belong to a colony.');
            return;
        }

        if (getColonyByWell(wellGX, wellGY)) {
            socket.emit('serverMessage', 'A colony is already established at this well.');
            return;
        }

        const cleanName = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 24);
        if (cleanName.length < 2) {
            socket.emit('serverMessage', 'Colony name must be at least 2 characters.');
            return;
        }

        const colonyId = allocateColonyId();
        const foundedEvt = {
            id: `evt_${Date.now()}`,
            type: 'FOUNDED',
            severity: 'positive',
            title: `${cleanName} Founded`,
            message: `${socket.wallet} established ${cleanName} around the well. Storyteller events are now active.`,
            timestamp: Date.now()
        };

        const colony = {
            id: colonyId,
            name: cleanName,
            wellGX,
            wellGY,
            founder: socket.wallet,
            members: [socket.wallet],
            createdAt: Date.now(),
            eventsEnabled: true,
            pendingWandererAt: Date.now() + 3000,
            eventLog: [foundedEvt]
        };

        colonies.set(colonyId, colony);
        player.colonyId = colonyId;
        syncPlayerAndSave(socket.id);
        saveColonies();

        io.emit('colonyUpdated', colony);
        socket.emit('colonyEvent', { colonyId, event: foundedEvt });
    });

    socket.on('joinColony', (data) => {
        const { colonyId } = data || {};
        const player = players[socket.id];
        const colony = colonies.get(colonyId);
        if (!player || !socket.wallet || !colony) return;

        const px = Math.floor((player.x + 8) / CONFIG.TILE_SIZE);
        const py = Math.floor((player.y + 15) / CONFIG.TILE_SIZE);
        if (Math.abs(px - colony.wellGX) > 4 || Math.abs(py - colony.wellGY) > 4) {
            socket.emit('serverMessage', 'Move closer to the colony well to join.');
            return;
        }

        if (getColonyByMember(socket.wallet)) {
            socket.emit('serverMessage', 'You already belong to a colony.');
            return;
        }

        const joinEvt = {
            id: `evt_${Date.now()}`,
            type: 'COLONIST_JOINED',
            severity: 'positive',
            title: 'New Colonist',
            message: `${socket.wallet} joined ${colony.name}.`,
            timestamp: Date.now()
        };

        colony.members.push(socket.wallet);
        colony.eventLog.unshift(joinEvt);
        colony.eventLog = colony.eventLog.slice(0, 20);

        player.colonyId = colony.id;
        syncPlayerAndSave(socket.id);
        saveColonies();

        io.emit('colonyUpdated', colony);
        for (const [id, p] of Object.entries(players)) {
            if (p && p.colonyId === colony.id) {
                io.to(id).emit('colonyEvent', { colonyId: colony.id, event: joinEvt });
            }
        }
    });

    socket.on('leaveColony', () => {
        const player = players[socket.id];
        if (!player || !socket.wallet) return;

        const colony = getColonyByMember(socket.wallet);
        if (!colony) return;

        colony.members = colony.members.filter(m => m !== socket.wallet);
        player.colonyId = null;
        syncPlayerAndSave(socket.id);

        if (colony.members.length === 0) {
            colonies.delete(colony.id);
            saveColonies();
            io.emit('colonyDisbanded', {
                colonyId: colony.id,
                reason: `${colony.name} was abandoned.`
            });
            return;
        }

        if (colony.founder === socket.wallet) {
            colony.founder = colony.members[0];
        }

        const leaveEvt = {
            id: `evt_${Date.now()}`,
            type: 'COLONIST_LEFT',
            severity: 'neutral',
            title: 'Colonist Departed',
            message: `${socket.wallet} left ${colony.name}.`,
            timestamp: Date.now()
        };
        colony.eventLog.unshift(leaveEvt);
        colony.eventLog = colony.eventLog.slice(0, 20);

        saveColonies();
        io.emit('colonyUpdated', colony);
    });

    // ==========================================
    // 💬 CHAT
    // ==========================================
    socket.on('chatMessage', (data) => {
        if (!data || !data.message) return;
        const senderName = socket.wallet || `Guest_${socket.id.substring(0, 4)}`;
        io.emit('chatMessage', { sender: senderName, message: data.message });
    });

    // ==========================================
    // 🪓 TREE CHOPPING, STUMPS & CRAFTING
    // ==========================================
    socket.on('chopTree', (data) => {
        const { gx, gy } = data || {};
        const player = players[socket.id];
        if (!player || gx === undefined || gy === undefined) return;

        const px = Math.floor((player.x + 8) / 16);
        const py = Math.floor((player.y + 15) / 16);
        if (Math.abs(px - gx) > 3 || Math.abs(py - gy) > 3) return;

        const key = `${gx}_${gy}`;
        if (choppedTrees.has(key)) return;

        const nextHp = (treeHealth.get(key) ?? 3) - 1;
        if (nextHp > 0) {
            treeHealth.set(key, nextHp);
            socket.emit('treeHit', { gx, gy, hp: nextHp });
            return;
        }

        treeHealth.delete(key);
        choppedTrees.set(key, Date.now() + 300000); // Stump persists 5 minutes before regrowing
        io.emit('treeChopped', { gx, gy });

        const logs = createItem(ITEM_TYPES.WOOD_LOG, 3);
        const dropOffsets = [
            [0, 0], [1, 0], [0, 1], [-1, 0], [0, -1],
            [1, 1], [-1, 1], [1, -1], [-1, -1]
        ];

        for (const [ox, oy] of dropOffsets) {
            const tx = gx + ox;
            const ty = gy + oy;
            const dropKey = `${tx}_${ty}`;
            if (!droppedItems.has(dropKey) && !placedBlocks.has(dropKey)) {
                const dropEntry = { tx, ty, item: logs };
                droppedItems.set(dropKey, dropEntry);
                io.emit('itemDropped', dropEntry);
                break;
            }
        }
    });

    socket.on('craftItem', (data) => {
        const { recipeId } = data || {};
        const player = players[socket.id];
        if (!player || !player.inventory) return;

        const recipe = CRAFTING_RECIPES.find(r => r.id === recipeId);
        if (!recipe) return;

        for (const ing of recipe.ingredients) {
            const totalOwned = player.inventory
                .filter(i => i.seedType === ing.seedType)
                .reduce((sum, i) => sum + (i.count || 1), 0);
            if (totalOwned < ing.count) {
                socket.emit('serverMessage', `Need ${ing.count}x ${ing.name} to craft this!`);
                return;
            }
        }

        const template = ITEM_TYPES[recipe.outputKey];
        const crafted = createItem(template, recipe.outputCount);
        const testCopy = player.inventory.map(i => ({ ...i }));
        const testPlayer = { inventory: testCopy };

        for (const ing of recipe.ingredients) {
            let remaining = ing.count;
            for (let i = testPlayer.inventory.length - 1; i >= 0 && remaining > 0; i--) {
                if (testPlayer.inventory[i].seedType === ing.seedType) {
                    const take = Math.min(remaining, testPlayer.inventory[i].count);
                    testPlayer.inventory[i].count -= take;
                    remaining -= take;
                    if (testPlayer.inventory[i].count <= 0) testPlayer.inventory.splice(i, 1);
                }
            }
        }

        if (!giveItemToServerInventory(testPlayer, crafted)) {
            socket.emit('inventoryFull');
            return;
        }

        player.inventory = testPlayer.inventory;
        syncPlayerAndSave(socket.id);
        socket.emit('updateInventory', player.inventory);
    });

    socket.on('craftAtChoppingBlock', (data) => {
        const { recipeId, sourceType, tx, ty } = data || {};
        const player = players[socket.id];
        if (!player || !player.inventory || tx === undefined || ty === undefined) return;

        const px = Math.floor((player.x + 8) / 16);
        const py = Math.floor((player.y + 15) / 16);
        if (Math.abs(px - tx) > 4 || Math.abs(py - ty) > 4) return;

        if (sourceType === 'stump') {
            if (!choppedTrees.has(`${tx}_${ty}`)) {
                socket.emit('serverMessage', 'That tree stump is no longer there!');
                return;
            }
        } else {
            const isPlacedBlock = placedBlocks.get(`${tx}_${ty}`)?.type === 'chopping_block';
            const isDebugBlock = CONFIG.DEBUG_MODE &&
                debugStaticObjects.get(`${tx}_${ty}`)?.type === 'WOOD_CHOPPING_BLOCK' &&
                !destroyedObjects.has(`${tx}_${ty}`);
            if (!isPlacedBlock && !isDebugBlock) {
                socket.emit('serverMessage', 'You must be next to a Wood Chopping Block!');
                return;
            }
        }

        const recipe = WOODCHOPPING_RECIPES.find(r => r.id === recipeId);
        if (!recipe) return;

        for (const ing of recipe.ingredients) {
            const totalOwned = player.inventory
                .filter(i => i.seedType === ing.seedType)
                .reduce((sum, i) => sum + (i.count || 1), 0);
            if (totalOwned < ing.count) {
                socket.emit('serverMessage', `Need ${ing.count}x ${ing.name} to craft this!`);
                return;
            }
        }

        const template = ITEM_TYPES[recipe.outputKey];
        const crafted = createItem(template, recipe.outputCount);
        const testCopy = player.inventory.map(i => ({ ...i }));
        const testPlayer = { inventory: testCopy };

        for (const ing of recipe.ingredients) {
            let remaining = ing.count;
            for (let i = testPlayer.inventory.length - 1; i >= 0 && remaining > 0; i--) {
                if (testPlayer.inventory[i].seedType === ing.seedType) {
                    const take = Math.min(remaining, testPlayer.inventory[i].count);
                    testPlayer.inventory[i].count -= take;
                    remaining -= take;
                    if (testPlayer.inventory[i].count <= 0) testPlayer.inventory.splice(i, 1);
                }
            }
        }

        if (!giveItemToServerInventory(testPlayer, crafted)) {
            socket.emit('inventoryFull');
            return;
        }

        player.inventory = testPlayer.inventory;
        syncPlayerAndSave(socket.id);
        socket.emit('updateInventory', player.inventory);
        socket.emit('choppingComplete', { name: template.name, count: recipe.outputCount });
    });

    // ==========================================
    // 🥩 BUTCHERING SPOT
    // ==========================================
    socket.on('butcherSquirrel', () => {
        const player = players[socket.id];
        if (!player || !player.inventory) return;

        const hasActiveDebugButcher = Array.from(debugStaticObjects.values())
            .some(o => o.type === 'BUTCHER_SPOT' && !destroyedObjects.has(`${o.gx}_${o.gy}`));
        if (CONFIG.DEBUG_MODE && !hasActiveDebugButcher) {
            socket.emit('serverMessage', 'That butchering spot has been destroyed!');
            return;
        }

        const deadIdx = player.inventory.findIndex(
            i => i.seedType === 'squirrel_dead' && i.count > 0
        );
        if (deadIdx === -1) {
            socket.emit('serverMessage', 'You need a dead squirrel to butcher!');
            return;
        }

        const testCopy = player.inventory.map(i => ({ ...i }));
        testCopy[deadIdx].count -= 1;
        if (testCopy[deadIdx].count <= 0) {
            testCopy.splice(deadIdx, 1);
        }

        const testPlayer = { inventory: testCopy };
        const leather = createItem(ITEM_TYPES.SQUIRREL_LEATHER, 1);
        const meat = createItem(ITEM_TYPES.SQUIRREL_MEAT, 3);

        if (!giveItemToServerInventory(testPlayer, leather) ||
            !giveItemToServerInventory(testPlayer, meat)) {
            socket.emit('inventoryFull');
            return;
        }

        player.inventory = testPlayer.inventory;
        syncPlayerAndSave(socket.id);
        socket.emit('updateInventory', player.inventory);
        socket.emit('butcherComplete', { leather: 1, meat: 3 });
    });

    // ==========================================
    // 🧱 MODULAR RIMWORLD-STYLE BUILDING & OBJECT SIEGE DAMAGE / REPAIR
    // ==========================================
    socket.on('attackBuildingBlock', (data) => {
        const { tx, ty } = data || {};
        const player = players[socket.id];
        if (!player || player.hp <= 0 || tx === undefined || ty === undefined) return;

        const px = Math.floor((player.x + 8) / 16);
        const py = Math.floor((player.y + 15) / 16);
        if (Math.abs(px - tx) > 3 || Math.abs(py - ty) > 3) return;

        const damage = Math.max(1, player.ad || CONFIG.HERO_ATTACK);
        damageHouseBlock(io, tx, ty, damage);
    });

    socket.on('attackObject', (data) => {
        const { tx, ty, type, anchorGX, anchorGY } = data || {};
        const player = players[socket.id];
        if (!player || player.hp <= 0 || tx === undefined || ty === undefined) return;

        const px = Math.floor((player.x + 8) / 16);
        const py = Math.floor((player.y + 15) / 16);
        if (Math.abs(px - tx) > 3 || Math.abs(py - ty) > 3) return;

        const target = resolveServerDestructibleObject(tx, ty, type, anchorGX, anchorGY);
        if (!target) return;

        const damage = Math.max(1, player.ad || CONFIG.HERO_ATTACK);
        damageDestructibleObject(io, target, damage);
    });

    socket.on('repairTarget', (data) => {
        const { kind, tx, ty, anchorGX, anchorGY, type } = data || {};
        const player = players[socket.id];
        if (!player || player.hp <= 0 || (player.z || 0) >= 20 || tx === undefined || ty === undefined) return;

        const held = player.equipment?.mainHand;
        if (!held || (held.toolType !== 'hammer' && held.seedType !== 'hammer')) {
            socket.emit('serverMessage', 'Equip a Hammer to repair!');
            return;
        }

        const now = Date.now();
        if (player.lastRepairAt && now - player.lastRepairAt < 750) return;

        const px = Math.floor((player.x + 8) / 16);
        const py = Math.floor((player.y + 15) / 16);
        if (Math.abs(px - tx) > 3 || Math.abs(py - ty) > 3) {
            socket.emit('serverMessage', 'Move closer to repair that.');
            return;
        }

        const plankIdx = Array.isArray(player.inventory)
            ? player.inventory.findIndex(i => i.seedType === 'wood_plank' && i.count > 0)
            : -1;
        if (plankIdx === -1) {
            socket.emit('serverMessage', 'You need 1x Wood Plank to repair!');
            return;
        }

        let result;
        if (kind === 'houseBlock') {
            result = repairHouseBlock(io, tx, ty, 40);
        } else if (kind === 'object') {
            const target = resolveServerDestructibleObject(tx, ty, type, anchorGX, anchorGY);
            result = target
                ? repairDestructibleObject(io, target, 40)
                : { ok: false, reason: 'Object could not be repaired.' };
        } else {
            return;
        }

        if (!result.ok) {
            socket.emit('serverMessage', result.reason);
            return;
        }

        player.lastRepairAt = now;
        player.inventory[plankIdx].count -= 1;
        if (player.inventory[plankIdx].count <= 0) {
            player.inventory.splice(plankIdx, 1);
        }

        syncPlayerAndSave(socket.id);
        socket.emit('updateInventory', player.inventory);
        socket.emit('repairComplete', {
            tx,
            ty,
            hp: result.state.hp,
            maxHp: result.state.maxHp,
            fullyRepaired: result.state.hp >= result.state.maxHp
        });
    });

    socket.on('placeBlock', (data) => {
        const { tx, ty, blockType } = data || {};
        const player = players[socket.id];
        if (!player || tx === undefined || ty === undefined) return;

        const px = Math.floor((player.x + 8) / 16);
        const py = Math.floor((player.y + 15) / 16);
        if (Math.abs(px - tx) > 3 || Math.abs(py - ty) > 3) return;

        const key = `${tx}_${ty}`;
        if (placedBlocks.has(key) || finishedHouseTiles.has(key)) return;

        const seedByBlockType = {
            door: 'wood_door',
            wall: 'wood_wall',
            chopping_block: 'wood_chopping_block'
        };
        const expectedSeed = seedByBlockType[blockType];
        if (!expectedSeed) return;

        let source = null;
        let fromMainHand = false;
        let invIndex = -1;

        if (player.equipment?.mainHand?.seedType === expectedSeed && player.equipment.mainHand.count > 0) {
            source = player.equipment.mainHand;
            fromMainHand = true;
        } else if (player.inventory) {
            invIndex = player.inventory.findIndex(i => i.seedType === expectedSeed && i.count > 0);
            if (invIndex !== -1) source = player.inventory[invIndex];
        }

        if (!source) return;

        source.count -= 1;
        if (source.count <= 0) {
            if (fromMainHand) player.equipment.mainHand = null;
            else player.inventory.splice(invIndex, 1);
        }

        const block = {
            tx,
            ty,
            type: blockType === 'door' ? 'door' : blockType === 'chopping_block' ? 'chopping_block' : 'wall',
            owner: socket.wallet || socket.id
        };
        placedBlocks.set(key, block);
        objectDamage.delete(key);
        destroyedObjects.delete(key);
        saveBuildings();
        syncPlayerAndSave(socket.id);

        if (fromMainHand) socket.emit('updateEquipment', player.equipment);
        else socket.emit('updateInventory', player.inventory);

        io.emit('blockPlaced', block);
    });

    socket.on('dismantleBlock', (data) => {
        const { tx, ty } = data || {};
        const player = players[socket.id];
        if (!player || tx === undefined || ty === undefined) return;

        const px = Math.floor((player.x + 8) / 16);
        const py = Math.floor((player.y + 15) / 16);
        if (Math.abs(px - tx) > 3 || Math.abs(py - ty) > 3) return;

        const key = `${tx}_${ty}`;
        const block = placedBlocks.get(key);
        if (!block) return;

        placedBlocks.delete(key);
        objectDamage.delete(key);
        houseJobs.delete(key);
        saveBuildings();

        const refundTemplate = block.type === 'door'
            ? ITEM_TYPES.WOOD_DOOR
            : block.type === 'chopping_block'
                ? ITEM_TYPES.WOOD_CHOPPING_BLOCK
                : ITEM_TYPES.WOOD_WALL;
        const refund = createItem(refundTemplate, 1);
        if (giveItemToServerInventory(player, refund)) {
            syncPlayerAndSave(socket.id);
            socket.emit('updateInventory', player.inventory);
        } else if (!droppedItems.has(key)) {
            const dropEntry = { tx, ty, item: refund };
            droppedItems.set(key, dropEntry);
            io.emit('itemDropped', dropEntry);
        }

        io.emit('blockRemoved', { tx, ty });
    });

    socket.on('requestHouseBuild', (data) => {
        const { doorX, doorY } = data || {};
        const player = players[socket.id];
        if (!player || doorX === undefined || doorY === undefined) return;

        const px = Math.floor((player.x + 8) / 16);
        const py = Math.floor((player.y + 15) / 16);
        if (Math.abs(px - doorX) > 4 || Math.abs(py - doorY) > 4) return;

        const check = detectEnclosedStructure(
            doorX,
            doorY,
            (x, y) => placedBlocks.get(`${x}_${y}`) || null,
            (x, y) => finishedHouseTiles.has(`${x}_${y}`)
        );

        if (!check.enclosed) {
            socket.emit('houseBuildStatus', {
                enclosed: false,
                doorX,
                doorY,
                message: check.reason
            });
            return;
        }

        const layout = computeHouseLayout(check);
        const jobKey = `${doorX}_${doorY}`;
        if (!houseJobs.has(jobKey)) {
            houseJobs.set(jobKey, {
                jobId: `house_${jobKey}`,
                doorX,
                doorY,
                workLeft: 100,
                maxWork: 100,
                width: layout.width,
                height: layout.height,
                tileCount: layout.tiles.length,
                interiorCount: check.interior.length
            });
        }

        socket.emit('houseJobData', houseJobs.get(jobKey));
    });

    socket.on('workHouseBuild', (data) => {
        const { doorX, doorY } = data || {};
        const player = players[socket.id];
        if (!player || doorX === undefined || doorY === undefined) return;

        const px = Math.floor((player.x + 8) / 16);
        const py = Math.floor((player.y + 15) / 16);
        if (Math.abs(px - doorX) > 4 || Math.abs(py - doorY) > 4) return;

        const jobKey = `${doorX}_${doorY}`;
        const job = houseJobs.get(jobKey);
        if (!job) return;

        const check = detectEnclosedStructure(
            doorX,
            doorY,
            (x, y) => placedBlocks.get(`${x}_${y}`) || null,
            (x, y) => finishedHouseTiles.has(`${x}_${y}`)
        );

        if (!check.enclosed) {
            houseJobs.delete(jobKey);
            io.emit('houseJobCancelled', { jobId: job.jobId, message: check.reason });
            return;
        }

        job.workLeft = Math.max(0, job.workLeft - 25);

        if (job.workLeft > 0) {
            io.emit('houseJobUpdated', job);
            return;
        }

        houseJobs.delete(jobKey);

        const layout = computeHouseLayout(check);
        const houseId = allocateHouseId();

        for (const p of check.perimeter) {
            placedBlocks.delete(`${p.tx}_${p.ty}`);
            io.emit('blockRemoved', { tx: p.tx, ty: p.ty });
        }

        const houseRecord = {
            id: houseId,
            tiles: layout.tiles,
            doors: layout.doors,
            meta: layout.meta
        };

        builtHouses.set(houseId, houseRecord);
        for (const t of layout.tiles) {
            finishedHouseTiles.set(`${t.tx}_${t.ty}`, houseId);
            houseBlockDamage.delete(`${t.tx}_${t.ty}`);
        }

        for (const d of layout.doors) {
            const dKey = `${d.tx}_${d.ty}`;
            doorDb[dKey] = { locked: false, claimed: false };
            io.emit('doorStateUpdated', { gx: d.tx, gy: d.ty, locked: false, claimed: false });
        }

        saveDoors();
        saveBuildings();

        io.emit('houseJobCompleted', { jobId: job.jobId, houseId });
        io.emit('houseBuilt', houseRecord);
    });

    // ==========================================
    // 🎒 INVENTORY, EQUIPMENT & GROUND DROPS
    // ==========================================
    socket.on('syncInventory', (data) => {
        const player = players[socket.id];
        if (!player) return;

        player.inventory = data.inventory || [];
        player.equipment = data.equipment || { mainHand: null };
        syncPlayerAndSave(socket.id);
    });

    socket.on('requestEquip', (data) => {
        const { index, currentEnergy } = data || {};
        const player = players[socket.id];
        if (!player || !player.inventory) return;

        if (currentEnergy !== undefined && !Number.isNaN(Number(currentEnergy))) {
            player.energy = Number(currentEnergy);
        }

        if (!player.equipment) player.equipment = { mainHand: null };
        const itemToEquip = player.inventory[index];
        if (!itemToEquip) return;

        if (player.equipment.mainHand) {
            const currentInHand = player.equipment.mainHand;
            player.equipment.mainHand = itemToEquip;
            player.inventory[index] = currentInHand;
        } else {
            player.equipment.mainHand = itemToEquip;
            player.inventory.splice(index, 1);
        }

        player.ad = CONFIG.HERO_ATTACK;
        if (player.equipment.mainHand && player.equipment.mainHand.isWeapon) {
            player.ad += (player.equipment.mainHand.ad || 0);
        }

        syncPlayerAndSave(socket.id);
        socket.emit('updateInventory', player.inventory);
        socket.emit('updateEquipment', player.equipment);
        socket.emit('updateHeroStats', {
            ad: player.ad,
            armor: player.armor,
            speed: player.speed,
            energy: player.energy
        });
    });

    socket.on('requestUnequip', (data) => {
        const { currentEnergy } = data || {};
        const player = players[socket.id];
        if (!player || !player.inventory || !player.equipment || !player.equipment.mainHand) return;

        if (player.inventory.length >= 10) {
            socket.emit('inventoryFull');
            return;
        }

        if (currentEnergy !== undefined && !Number.isNaN(Number(currentEnergy))) {
            player.energy = Number(currentEnergy);
        }

        player.inventory.push(player.equipment.mainHand);
        player.equipment.mainHand = null;
        player.ad = CONFIG.HERO_ATTACK;

        syncPlayerAndSave(socket.id);
        socket.emit('updateInventory', player.inventory);
        socket.emit('updateEquipment', player.equipment);
        socket.emit('updateHeroStats', {
            ad: player.ad,
            armor: player.armor,
            speed: player.speed,
            energy: player.energy
        });
    });

    socket.on('requestDrop', (data) => {
        const { index, amount, tx, ty, fromMainHand } = data || {};
        const player = players[socket.id];
        if (!player) return;

        const px = Math.floor(player.x / 16);
        const py = Math.floor(player.y / 16);
        if (Math.abs(px - tx) + Math.abs(py - ty) > 5) return;

        const key = `${tx}_${ty}`;
        if (droppedItems.has(key)) return; // One item stack per tile

        let sourceItem = null;
        if (fromMainHand) {
            sourceItem = player.equipment?.mainHand;
        } else if (player.inventory) {
            sourceItem = player.inventory[index];
        }

        const dropAmt = Math.max(1, amount || 1);
        if (!sourceItem || sourceItem.count < dropAmt) return;

        const dropEntry = {
            tx,
            ty,
            item: { ...sourceItem, count: dropAmt }
        };
        droppedItems.set(key, dropEntry);

        sourceItem.count -= dropAmt;
        if (sourceItem.count <= 0) {
            if (fromMainHand) {
                player.equipment.mainHand = null;
                player.ad = CONFIG.HERO_ATTACK;
                socket.emit('updateEquipment', player.equipment);
            } else {
                player.inventory.splice(index, 1);
            }
        } else if (fromMainHand) {
            socket.emit('updateEquipment', player.equipment);
        }

        syncPlayerAndSave(socket.id);
        socket.emit('updateInventory', player.inventory);
        io.emit('itemDropped', dropEntry);
    });

    socket.on('requestPickup', (data) => {
        const { tx, ty } = data || {};
        const player = players[socket.id];
        if (!player || !player.inventory) return;

        const px = Math.floor(player.x / 16);
        const py = Math.floor(player.y / 16);
        if (Math.abs(px - tx) + Math.abs(py - ty) > 5) return;

        const key = `${tx}_${ty}`;
        const dropEntry = droppedItems.get(key);
        if (!dropEntry || !dropEntry.item) return;

        const success = giveItemToServerInventory(player, { ...dropEntry.item });
        if (success) {
            droppedItems.delete(key);
            syncPlayerAndSave(socket.id);
            socket.emit('updateInventory', player.inventory);
            io.emit('itemPickedUp', { tx, ty });
        } else {
            socket.emit('inventoryFull');
        }
    });

    // ==========================================
    // 🚪 DOORS
    // ==========================================
    socket.on('syncTile', (data) => {
        socket.broadcast.emit('syncTile', data);
    });

    socket.on('requestDoorState', (data) => {
        const key = `${data.gx}_${data.gy}`;
        const door = doorDb[key] || { locked: false, claimed: false };
        socket.emit('doorState', { gx: data.gx, gy: data.gy, locked: door.locked, claimed: !!door.claimed });
    });

    socket.on('setDoorLock', (data) => {
        const key = `${data.gx}_${data.gy}`;
        const existing = doorDb[key] || {};
        doorDb[key] = { ...existing, locked: data.locked };
        saveDoors();
        io.emit('doorStateUpdated', { gx: data.gx, gy: data.gy, locked: data.locked, claimed: !!doorDb[key].claimed });
    });

    socket.on('claimDoorKey', (data) => {
        const { gx, gy, houseId } = data || {};
        const player = players[socket.id];
        if (!player || !houseId) return;

        const key = `${gx}_${gy}`;
        const door = doorDb[key] || { locked: false, claimed: false };
        if (door.claimed) {
            socket.emit('serverMessage', "This door is already claimed!");
            return;
        }

        const keyItem = {
            ...createItem(ITEM_TYPES.KEY, 1),
            houseId,
            name: `Key to House #${houseId}`
        };

        if (!giveItemToServerInventory(player, keyItem)) {
            socket.emit('inventoryFull');
            return;
        }

        doorDb[key] = { ...door, claimed: true };
        saveDoors();
        syncPlayerAndSave(socket.id);
        socket.emit('updateInventory', player.inventory);
        io.emit('doorStateUpdated', { gx, gy, locked: door.locked, claimed: true });
    });

    // ==========================================
    // 📦 CHEST STORAGE
    // ==========================================
    socket.on('requestChest', (chestId) => {
        if (!chestDb[chestId]) {
            chestDb[chestId] = [];
        }
        socket.emit('chestData', { chestId, items: chestDb[chestId] });
    });

    socket.on('updateChest', (data) => {
        if (data.items && data.items.length > 8) {
            data.items = data.items.slice(0, 8);
        }
        chestDb[data.chestId] = data.items || [];
        saveChests();
        socket.broadcast.emit('chestUpdated', data);
    });

    socket.on('requestChestTransfer', (data) => {
        const { chestId, index, direction } = data || {};
        const player = players[socket.id];
        if (!player || !player.inventory || !chestId) return;

        const cx = Math.floor(player.x / 16);
        const cy = Math.floor(player.y / 16);
        const coords = chestId.split('_');
        const tx = parseInt(coords[1]);
        const ty = parseInt(coords[2]);
        if (Math.abs(cx - tx) + Math.abs(cy - ty) > 5) return;

        if (!chestDb[chestId]) chestDb[chestId] = [];
        const chestItems = chestDb[chestId];

        if (direction === 'to_chest') {
            const item = player.inventory[index];
            if (!item) return;

            if (chestItems.length >= 8) {
                socket.emit('serverMessage', "This chest is full!");
                return;
            }

            player.inventory.splice(index, 1);
            let merged = false;
            if (item.maxStack > 1) {
                const existing = chestItems.find(i => i.seedType === item.seedType && i.count < item.maxStack);
                if (existing) {
                    const space = item.maxStack - existing.count;
                    if (item.count <= space) {
                        existing.count += item.count;
                        merged = true;
                    } else {
                        existing.count = item.maxStack;
                        item.count -= space;
                    }
                }
            }
            if (!merged) chestItems.push(item);
        } else if (direction === 'to_hero') {
            const item = chestItems[index];
            if (!item) return;
            chestItems.splice(index, 1);

            const success = giveItemToServerInventory(player, item);
            if (!success) {
                chestItems.push(item);
                socket.emit('inventoryFull');
                return;
            }
        }

        saveChests();
        syncPlayerAndSave(socket.id);
        socket.emit('updateInventory', player.inventory);
        io.emit('chestUpdated', { chestId, items: chestItems });
    });

    // ==========================================
    // 🧑‍🌾 FRIENDLY HOBBIT INVENTORY
    // ==========================================
    socket.on('requestHobbitInventory', (data) => {
        const { hobbitId } = data || {};
        const player = players[socket.id];
        const hobbit = wildlife.get(hobbitId);
        if (!player || player.hp <= 0 || (player.z || 0) >= 20) return;
        if (!hobbit || hobbit.type !== 'hobbit' || !hobbit.isFriendly || hobbit.hp <= 0) return;

        const dist = Math.hypot((hobbit.x + 8) - (player.x + 8), (hobbit.y + 15) - (player.y + 15));
        if (dist > 48) return;

        // In serverSocketHandlers.js -> inside socket.on('requestHobbitInventory', ...)
        if (!Array.isArray(hobbit.inventory)) hobbit.inventory = [];
        if (!hobbit.interactingSockets) hobbit.interactingSockets = new Set();

        hobbit.isRepairing = false;
        hobbit.repairTimer = 0;
        hobbit.repairTarget = null;
        hobbit.path = null;
        hobbit.mode = 'wander';

        if (
            hobbit.equipment?.mainHand &&
            (hobbit.equipment.mainHand.toolType === 'hammer' || hobbit.equipment.mainHand.seedType === 'hammer') &&
            hobbit.inventory.length < (hobbit.maxSlots || 8)
        ) {
            hobbit.inventory.push(hobbit.equipment.mainHand);
            hobbit.equipment.mainHand = null;
        }

        hobbit.interactingSockets.add(socket.id);
        hobbit.isMoving = false;
        hobbit.animFrame = 0;
        hobbit.dir = getDirectionToward(hobbit, player);

        socket.emit('hobbitInventoryData', {
            hobbitId: hobbit.id,
            name: hobbit.name,
            items: hobbit.inventory,
            maxSlots: hobbit.maxSlots || 8
        });
    });

    socket.on('closeHobbitInventory', (data) => {
        const { hobbitId } = data || {};
        const hobbit = wildlife.get(hobbitId);
        if (hobbit && hobbit.interactingSockets) {
            hobbit.interactingSockets.delete(socket.id);
        }
    });

    socket.on('requestHobbitTransfer', (data) => {
        const { hobbitId, index, direction } = data || {};
        const player = players[socket.id];
        const hobbit = wildlife.get(hobbitId);
        if (!player || player.hp <= 0 || (player.z || 0) >= 20 || !player.inventory) return;
        if (!hobbit || hobbit.type !== 'hobbit' || !hobbit.isFriendly || hobbit.hp <= 0) return;

        const dist = Math.hypot((hobbit.x + 8) - (player.x + 8), (hobbit.y + 15) - (player.y + 15));
        if (dist > 56) return;

        if (!Array.isArray(hobbit.inventory)) hobbit.inventory = [];
        const hobbitMaxSlots = hobbit.maxSlots || 8;

        if (!Number.isInteger(index) || index < 0) return;

        if (direction === 'to_hobbit') {
            if (index >= player.inventory.length) return;
            const item = player.inventory[index];
            const res = addItemToContainer(hobbit.inventory, hobbitMaxSlots, item);
            if (!res.movedAny) {
                socket.emit('serverMessage', `${hobbit.name}'s pack is full!`);
                return;
            }
            if (res.remaining <= 0) player.inventory.splice(index, 1);
            else item.count = res.remaining;
        } else if (direction === 'to_hero') {
            if (index >= hobbit.inventory.length) return;
            const item = hobbit.inventory[index];
            const res = addItemToContainer(player.inventory, 10, item);
            if (!res.movedAny) {
                socket.emit('inventoryFull');
                return;
            }
            if (res.remaining <= 0) hobbit.inventory.splice(index, 1);
            else item.count = res.remaining;
        } else {
            return;
        }

        syncPlayerAndSave(socket.id);
        socket.emit('updateInventory', player.inventory);
        io.emit('hobbitInventoryUpdated', { hobbitId: hobbit.id, items: hobbit.inventory });
    });

    socket.on('requestHobbitUnloadAll', (data) => {
        const { hobbitId } = data || {};
        const player = players[socket.id];
        const hobbit = wildlife.get(hobbitId);
        if (!player || player.hp <= 0 || (player.z || 0) >= 20 || !player.inventory) return;
        if (!hobbit || hobbit.type !== 'hobbit' || !hobbit.isFriendly || hobbit.hp <= 0) return;

        const dist = Math.hypot((hobbit.x + 8) - (player.x + 8), (hobbit.y + 15) - (player.y + 15));
        if (dist > 56) return;

        if (!Array.isArray(hobbit.inventory)) hobbit.inventory = [];
        const hobbitMaxSlots = hobbit.maxSlots || 8;
        let anyMoved = false;

        for (let i = 0; i < player.inventory.length; ) {
            const item = player.inventory[i];
            const res = addItemToContainer(hobbit.inventory, hobbitMaxSlots, item);
            if (res.movedAny) anyMoved = true;
            if (res.movedAny && res.remaining <= 0) {
                player.inventory.splice(i, 1);
            } else {
                if (res.movedAny) item.count = res.remaining;
                i++;
            }
        }

        if (!anyMoved) {
            socket.emit('serverMessage', `${hobbit.name}'s pack is full!`);
            return;
        }

        syncPlayerAndSave(socket.id);
        socket.emit('updateInventory', player.inventory);
        io.emit('hobbitInventoryUpdated', { hobbitId: hobbit.id, items: hobbit.inventory });
    });

    // ==========================================
    // 🏪 GENERAL STORE MARKET
    // ==========================================
    socket.on('requestStore', (storeId) => {
        if (!storeDb[storeId]) {
            storeDb[storeId] = { listings: [], storage: {} };
        }
        socket.emit('storeData', { storeId, data: storeDb[storeId] });
    });

    socket.on('createListing', (data) => {
        const { storeId, wallet, offeredItem, wantedType } = data || {};
        if (!storeId || !wallet || !offeredItem) return;
        if (!storeDb[storeId]) storeDb[storeId] = { listings: [], storage: {} };

        storeDb[storeId].listings.push({
            id: Date.now().toString(),
            seller: wallet,
            offeredItem,
            wantedType
        });
        saveStores();
        io.emit('storeUpdated', { storeId, data: storeDb[storeId] });
    });

    socket.on('buyListing', (data) => {
        const { storeId, listingId, buyerWallet, paymentItem } = data || {};
        const store = storeDb[storeId];
        if (!store) return;

        const listIdx = store.listings.findIndex(l => l.id === listingId);
        if (listIdx !== -1) {
            const listing = store.listings[listIdx];
            if (!store.storage[buyerWallet]) store.storage[buyerWallet] = [];
            store.storage[buyerWallet].push(listing.offeredItem);

            if (!store.storage[listing.seller]) store.storage[listing.seller] = [];
            store.storage[listing.seller].push(paymentItem);

            store.listings.splice(listIdx, 1);
            saveStores();
            io.emit('storeUpdated', { storeId, data: store });
        }
    });

    socket.on('cancelListing', (data) => {
        const { storeId, listingId, wallet } = data || {};
        const store = storeDb[storeId];
        if (!store) return;

        const listIdx = store.listings.findIndex(l => l.id === listingId);
        if (listIdx !== -1) {
            const listing = store.listings[listIdx];
            if (!store.storage[wallet]) store.storage[wallet] = [];
            store.storage[wallet].push(listing.offeredItem);

            store.listings.splice(listIdx, 1);
            saveStores();
            io.emit('storeUpdated', { storeId, data: store });
        }
    });

    socket.on('claimStorage', (data) => {
        const { storeId, wallet } = data || {};
        const store = storeDb[storeId];
        if (store && store.storage[wallet]) {
            socket.emit('storageClaimed', { items: store.storage[wallet] });
            store.storage[wallet] = [];
            saveStores();
            io.emit('storeUpdated', { storeId, data: store });
        }
    });

    socket.on('updateStoreStorage', (data) => {
        const { storeId, wallet, items } = data || {};
        const store = storeDb[storeId];
        if (store) {
            store.storage[wallet] = items || [];
            saveStores();
            io.emit('storeUpdated', { storeId, data: store });
        }
    });

    // ==========================================
    // 🛠️ WORKSTATIONS (SMELTER & ANVIL)
    // ==========================================
    socket.on('request_job', (jobId) => {
        const config = getJobConfig(jobId);
        if (!config) return;

        if (!activeJobs.has(jobId)) {
            activeJobs.set(jobId, {
                workLeft: config.maxWork,
                maxWork: config.maxWork,
                active: false,
                ready: false
            });
        }
        socket.emit('job_data', { jobId, data: activeJobs.get(jobId) });
    });

    socket.on('start_job', (data) => {
        const { jobId } = data || {};
        const player = players[socket.id];
        const job = activeJobs.get(jobId);
        if (!player || !job || job.active || job.ready) return;

        const config = getJobConfig(jobId);
        if (!config) return;

        const itemIdx = player.inventory.findIndex(item => item.seedType === config.inputItem);
        if (itemIdx === -1 || player.inventory[itemIdx].count < config.inputCount) return;

        player.inventory[itemIdx].count -= config.inputCount;
        if (player.inventory[itemIdx].count <= 0) player.inventory.splice(itemIdx, 1);

        job.maxWork = config.maxWork;
        job.workLeft = config.maxWork;
        job.active = true;
        job.ready = false;

        syncPlayerAndSave(socket.id);
        io.emit('job_updated', { jobId, data: job });
        socket.emit('updateInventory', player.inventory);
    });

    socket.on('work_job_strike', (data) => {
        const job = activeJobs.get(data?.jobId);
        if (job && job.active && job.workLeft > 0) {
            job.workLeft = Math.max(0, job.workLeft - 10);
            if (job.workLeft <= 0) job.ready = true;
            io.emit('job_updated', { jobId: data.jobId, data: job });
        }
    });

    socket.on('collect_job', (data) => {
        const { jobId } = data || {};
        const player = players[socket.id];
        const job = activeJobs.get(jobId);
        if (!player || !job || !job.ready) return;

        if ((player.inventory?.length || 0) >= 10) {
            socket.emit('inventoryFull');
            return;
        }

        const config = getJobConfig(jobId);
        if (!config) return;

        job.active = false;
        job.ready = false;
        job.workLeft = config.maxWork;

        io.emit('job_updated', { jobId, data: job });
        socket.emit('receive_job_loot', { tableType: jobId.split('_')[0] });
    });

    // ==========================================
    // ⚔️ BASIC MELEE PVP & WILDLIFE COMBAT
    // ==========================================
    socket.on('attackWildlife', (data) => {
        const attacker = players[socket.id];
        const creature = wildlife.get(data?.targetId);
        if (!attacker || !creature || attacker.hp <= 0 || creature.hp <= 0) return;

        const dist = Math.hypot((creature.x + 8) - (attacker.x + 8), (creature.y + 8) - (attacker.y + 8));
        if (dist > 56) return;

        const damage = Math.max(1, Number(data?.damage) || attacker.ad || CONFIG.HERO_ATTACK);
        creature.hp = Math.max(0, creature.hp - damage);

        if (creature.hp <= 0) {
            wildlife.delete(creature.id);
            io.emit('wildlifeKilled', { id: creature.id });

            if (creature.type === 'squirrel') {
                pendingWildlifeRespawns.push(Date.now() + 15000);

                const baseTX = Math.floor((creature.x + 8) / 16);
                const baseTY = Math.floor((creature.y + 8) / 16);
                const dropOffsets = [
                    [0, 0], [1, 0], [0, 1], [-1, 0], [0, -1],
                    [1, 1], [-1, 1], [1, -1], [-1, -1]
                ];

                const deadItem = createItem(ITEM_TYPES.SQUIRREL_DEAD, 1);
                for (const [ox, oy] of dropOffsets) {
                    const tx = baseTX + ox;
                    const ty = baseTY + oy;
                    const dropKey = `${tx}_${ty}`;
                    if (!droppedItems.has(dropKey) && !placedBlocks.has(dropKey)) {
                        const dropEntry = { tx, ty, item: deadItem };
                        droppedItems.set(dropKey, dropEntry);
                        io.emit('itemDropped', dropEntry);
                        break;
                    }
                }
            }
        } else {
            io.emit('wildlifeHit', { id: creature.id, newHp: creature.hp });
        }
    });

    socket.on('pvpAttack', (data) => {
        const attacker = players[socket.id];
        const victim = players[data?.targetId];
        if (!attacker || !victim || attacker.hp <= 0 || victim.hp <= 0) return;

        const victimArmor = Math.max(1, victim.armor || 1);
        const armorReduction = Math.pow(0.5, Math.log10(victimArmor));
        const finalDamage = Math.max(1, Math.floor((attacker.ad || CONFIG.HERO_ATTACK) * armorReduction));

        victim.hp = Math.max(0, victim.hp - finalDamage);

        io.emit('playerHit', {
            victimId: victim.id,
            newHp: victim.hp,
            attackerId: attacker.id
        });

        if (victim.hp <= 0) {
            victim.hp = 0;
            if (victim.wallet && userDb[victim.wallet]) {
                userDb[victim.wallet].hp = 0;
                saveUsers();
            }
            io.emit('playerKilled', {
                victimId: victim.id,
                killerId: attacker.id
            });
        }
    });

    socket.on('updateStats', (data) => {
        const p = players[socket.id];
        if (!p || !data) return;
        if (data.inventory) delete data.inventory;
        Object.assign(p, data);
        syncPlayerAndSave(socket.id);
    });

    // ==========================================
    // 🚪 DISCONNECT CLEANUP
    // ==========================================
    socket.on('disconnect', () => {
        for (const w of wildlife.values()) {
            if (w.interactingSockets) {
                w.interactingSockets.delete(socket.id);
            }
        }
        syncPlayerAndSave(socket.id);
        delete players[socket.id];
        io.emit('playerLeft', socket.id);
    });
}