// src/uiManager.js

import { hero, safeSpawn } from './entities.js';
import {
    socket,
    playerWallet,
    setPlayerWallet,
    syncInventoryWithServer,
    chestCache,
    storeDbCache,
    playerRequestedChestId,
    setPlayerRequestedChestId,
    doorStates,
    remotePlayers,
    colonies,
    destroyedObjects,
    activeWorldMatrix,
    activeRoomMatrix
} from './multiplayer.js';
import { getTileData } from './physics.js';
import { CONFIG } from '../shared/config.js';
import { ITEM_TYPES, CRAFTING_RECIPES, WOODCHOPPING_RECIPES, createItem } from '../shared/items.js';
import { getSpriteIconData } from './spriteCompiler.js';
import { mapCanvas } from './renderer.js';

if (typeof window !== 'undefined' && window.logStep) {
    window.logStep("uiManager.js loaded");
}

export let activeDoorCoords = null;
export let activeHouseJob = null;
export let activeChoppingContext = null; // { sourceType: 'block'|'stump', tx, ty, isMakeshift }
export let activeWellCoords = null;

const COLONY_NAME_PREFIXES = ['Oak', 'Iron', 'Bramble', 'Ash', 'Sun', 'Frost', 'River', 'Stone', 'Timber', 'Star'];
const COLONY_NAME_SUFFIXES = ['hold', 'haven', 'watch', 'stead', 'vale', 'crest', 'ford', 'hearth', 'garde', 'fall'];

function generateRandomColonyName() {
    const p = COLONY_NAME_PREFIXES[Math.floor(Math.random() * COLONY_NAME_PREFIXES.length)];
    const s = COLONY_NAME_SUFFIXES[Math.floor(Math.random() * COLONY_NAME_SUFFIXES.length)];
    return `${p}${s}`;
}

export function closeModalsForHouse(houseId) {
    if (activeDoorCoords && activeDoorCoords.roomID === houseId) {
        document.getElementById('door-menu')?.classList.add('hidden');
        activeDoorCoords = null;
    }
}

// ==========================================
// 🛠️ WORKSTATION CONFIGS (SMELTER & ANVIL)
// ==========================================
export const WORKSTATION_CONFIGS = {
    smelter: {
        maxWork: 200,
        inputItem: 'iron_ore',
        inputCount: 1,
        outputItem: 'iron_ingot',
        startLabel: 'SMELT (1x Iron Ore)',
        collectLabel: 'COLLECT INGOT'
    },
    anvil: {
        maxWork: 300,
        inputItem: 'iron_ingot',
        inputCount: 1,
        outputItem: 'weapon_dagger',
        startLabel: 'FORGE DAGGER (1x Iron Ingot)',
        collectLabel: 'COLLECT DAGGER'
    }
};

export let activeJobId = null;
export let activeJobData = null;

// ==========================================
// 📦 CHEST & HOBBIT STORAGE STATE
// ==========================================
export let activeChestContext = {
    type: 'chest', // 'chest' | 'hobbit'
    id: null,
    title: '📦 STORAGE CHEST',
    paneTitle: 'CHEST',
    maxSlots: 8,
    items: []
};

export const uiState = {
    isOpen: false,
    currentTab: 'inventory'
};

// ==========================================
// 🎛️ MAIN UI INITIALIZATION
// ==========================================
export function initUI() {
    // Tabbed Hero Menu
    const tabs = document.querySelectorAll('#menu-tabs button');
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            uiState.currentTab = tab.dataset.tab;
            renderTabContent();
        });
    });

    document.getElementById('close-menu').addEventListener('click', toggleMenu);

    // Help Menu
    const helpBtn = document.getElementById('hud-help-btn');
    if (helpBtn) {
        helpBtn.onclick = () => document.getElementById('help-menu').classList.remove('hidden');
    }
    const closeHelpBtn = document.getElementById('close-help-btn');
    if (closeHelpBtn) {
        closeHelpBtn.onclick = () => document.getElementById('help-menu').classList.add('hidden');
    }

    // --- WELL / COLONY MENU ---
    const closeColonyBtn = document.getElementById('close-colony-btn');
    if (closeColonyBtn) {
        closeColonyBtn.addEventListener('click', () => {
            document.getElementById('colony-menu')?.classList.add('hidden');
            activeWellCoords = null;
        });
    }

    const colonyBadge = document.getElementById('colony-hud-badge');
    if (colonyBadge) {
        colonyBadge.addEventListener('click', () => {
            if (!hero.colonyId) {
                alert('Interact (E) with a Well to form or join a colony!');
                return;
            }
            const col = colonies.get(hero.colonyId);
            if (col) openWellMenu(col.wellGX, col.wellGY);
        });
    }

    // --- CHEST / HOBBIT STORAGE LISTENERS ---
    document.getElementById('close-storage-btn').addEventListener('click', () => {
        closeStorageMenu(true);
    });

    document.getElementById('storage-unload-btn').addEventListener('click', () => {
        if (!activeChestContext.id || hero.inventory.length === 0) return;

        if (activeChestContext.type === 'hobbit') {
            if (socket) socket.emit('requestHobbitUnloadAll', { hobbitId: activeChestContext.id });
            return;
        }

        const spaceLeft = activeChestContext.maxSlots - activeChestContext.items.length;
        if (spaceLeft <= 0) {
            alert(`This chest is full! (${activeChestContext.maxSlots} slots max)`);
            return;
        }

        const toMove = hero.inventory.splice(0, spaceLeft);
        activeChestContext.items.push(...toMove);

        if (socket) {
            socket.emit('updateChest', {
                chestId: activeChestContext.id,
                items: activeChestContext.items
            });
        }
        syncInventoryWithServer();
        renderStorageUI();
    });

    const storageHeroPane = document.getElementById('storage-hero-inv');
    const storageBoxPane = document.getElementById('storage-box-inv');

    [storageHeroPane, storageBoxPane].forEach(pane => {
        pane.addEventListener('dragover', (e) => e.preventDefault());
    });
    storageHeroPane.addEventListener('drop', (e) => handleStorageDrop(e, 'hero'));
    storageBoxPane.addEventListener('drop', (e) => handleStorageDrop(e, 'storage'));

    // --- MAP TABLE ---
    document.getElementById('close-maptable-btn').addEventListener('click', () => {
        document.getElementById('maptable-menu').classList.add('hidden');
    });

    // --- DOOR CONTROL ---
    document.getElementById('close-door-btn').onclick = () => {
        document.getElementById('door-menu').classList.add('hidden');
        activeDoorCoords = null;
    };

    document.getElementById('door-lock-btn').onclick = () => {
        if (activeDoorCoords && socket) {
            socket.emit('setDoorLock', { gx: activeDoorCoords.gx, gy: activeDoorCoords.gy, locked: true });
        }
    };

    document.getElementById('door-unlock-btn').onclick = () => {
        if (activeDoorCoords && socket) {
            socket.emit('setDoorLock', { gx: activeDoorCoords.gx, gy: activeDoorCoords.gy, locked: false });
        }
    };

    // --- AUTHENTICATION (WEB2 & GUEST) ---
    const loginBtn = document.getElementById('login-btn');
    const registerBtn = document.getElementById('register-btn');
    const guestBtn = document.getElementById('guest-btn');

    const handleAuth = (type) => {
        const user = document.getElementById('login-username').value;
        const pass = document.getElementById('login-password').value;
        if (!user || !pass) {
            alert("Please enter a username and password.");
            return;
        }
        if (socket) socket.emit(type, { username: user, password: pass });
    };

    if (loginBtn) loginBtn.onclick = () => handleAuth('loginUser');
    if (registerBtn) registerBtn.onclick = () => handleAuth('registerUser');

    if (guestBtn) {
        guestBtn.onclick = () => {
            const guestID = "Guest_" + Math.floor(Math.random() * 999999);
            setPlayerWallet(guestID);
            if (socket) {
                socket.emit('identifyWallet', {
                    address: guestID,
                    spawnX: hero.x,
                    spawnY: hero.y
                });
            }
        };
    }

    // --- WORKSTATIONS (SMELTER & ANVIL) ---
    document.getElementById('ws-close-btn').addEventListener('click', () => {
        document.getElementById('workstation-menu').classList.add('hidden');
        activeJobId = null;
        activeJobData = null;
    });

    document.getElementById('ws-action-btn').addEventListener('click', () => {
        if (!activeJobData || !activeJobId) return;

        const tableType = activeJobId.split('_')[0];
        const config = WORKSTATION_CONFIGS[tableType];
        if (!config) return;

        if (activeJobData.ready) {
            if (socket) socket.emit('collect_job', { jobId: activeJobId });
        } else if (!activeJobData.active) {
            const itemIdx = hero.inventory.findIndex(item => item.seedType === config.inputItem);
            if (itemIdx === -1 || hero.inventory[itemIdx].count < config.inputCount) {
                alert(`You need ${config.inputCount}x ${config.inputItem.replace('_', ' ')} to start!`);
                return;
            }
            if (socket) socket.emit('start_job', { jobId: activeJobId });
        }
    });

    // --- BUTCHERING SPOT ---
    const closeButcherBtn = document.getElementById('close-butcher-btn');
    if (closeButcherBtn) {
        closeButcherBtn.addEventListener('click', () => {
            document.getElementById('butcher-menu').classList.add('hidden');
        });
    }

    const butcherActionBtn = document.getElementById('butcher-action-btn');
    if (butcherActionBtn) {
        butcherActionBtn.addEventListener('click', () => {
            if (socket) socket.emit('butcherSquirrel');
        });
    }

    // --- WOODCHOPPING BLOCK ---
    const closeChoppingBtn = document.getElementById('close-chopping-btn');
    if (closeChoppingBtn) {
        closeChoppingBtn.addEventListener('click', () => {
            document.getElementById('chopping-menu').classList.add('hidden');
            activeChoppingContext = null;
        });
    }

    // --- MODULAR HOUSE CONSTRUCTION MODAL ---
    const closeHouseBuildBtn = document.getElementById('hb-close-btn');
    if (closeHouseBuildBtn) {
        closeHouseBuildBtn.onclick = () => {
            document.getElementById('house-build-menu').classList.add('hidden');
            activeHouseJob = null;
        };
    }

    const strikeHouseBuildBtn = document.getElementById('hb-strike-btn');
    if (strikeHouseBuildBtn) {
        strikeHouseBuildBtn.onclick = () => {
            if (activeHouseJob && socket) {
                socket.emit('workHouseBuild', {
                    doorX: activeHouseJob.doorX,
                    doorY: activeHouseJob.doorY
                });
            }
        };
    }
}

// ==========================================
// 🏕️ COLONY & WELL UI (RIMWORLD-INSPIRED)
// ==========================================
export function updateColonyHUD() {
    const nameEl = document.getElementById('colony-hud-name');
    if (!nameEl) return;

    const col = hero.colonyId ? colonies.get(hero.colonyId) : null;
    if (col) {
        nameEl.innerText = `${col.name.toUpperCase()} (${col.members?.length || 1})`;
        nameEl.style.color = 'var(--highlight)';
    } else {
        nameEl.innerText = 'NONE (USE WELL)';
        nameEl.style.color = 'var(--banana)';
    }
}

export function pushColonyLetter(evt) {
    const feed = document.getElementById('colony-event-feed');
    if (!feed || !evt) return;

    const isThreat = evt.severity === 'threat';
    const isPositive = evt.severity === 'positive';
    const borderColor = isThreat
        ? '#c94a4a'
        : isPositive
            ? '#4a9e4a'
            : 'var(--banana)';
    const bgColor = isThreat
        ? '#f8c4c4'
        : isPositive
            ? '#c8f0c8'
            : 'var(--bg-panel)';
    const titleColor = isThreat
        ? '#8c1d1d'
        : isPositive
            ? '#1d5e1d'
            : 'var(--banana-dark)';
    const textColor = isThreat
        ? '#3b1111'
        : isPositive
            ? '#113311'
            : 'var(--text-dark)';

    const card = document.createElement('div');
    card.style.cssText = `
        pointer-events: auto;
        cursor: pointer;
        background: ${bgColor};
        color: ${textColor};
        border: 4px solid ${borderColor};
        box-shadow: 4px 4px 0 rgba(0,0,0,0.65);
        padding: 10px;
        font-size: 8px;
        line-height: 1.5;
    `;
    card.innerHTML = `
        <div style="color:${titleColor}; font-size:9px; margin-bottom:4px; text-transform:uppercase;">
            ${isThreat ? '⚠️' : isPositive ? '🌿' : '✉️'} ${evt.title || 'Colony Event'}
        </div>
        <div>${evt.message || ''}</div>
    `;
    card.onclick = () => card.remove();

    feed.prepend(card);
    while (feed.children.length > 4) {
        feed.lastChild.remove();
    }
    setTimeout(() => card.remove(), (isThreat || isPositive) ? 12000 : 9000);
}

export function openWellMenu(gx, gy) {
    activeWellCoords = { gx, gy };
    document.getElementById('colony-menu')?.classList.remove('hidden');
    renderColonyUI();
}

export function refreshColonyModal() {
    const modal = document.getElementById('colony-menu');
    if (modal && !modal.classList.contains('hidden')) {
        renderColonyUI();
    }
}

export function renderColonyUI() {
    if (!activeWellCoords) return;

    if (destroyedObjects.has(`${activeWellCoords.gx}_${activeWellCoords.gy}`)) {
        document.getElementById('colony-menu')?.classList.add('hidden');
        activeWellCoords = null;
        return;
    }

    const titleEl = document.getElementById('colony-modal-title');
    const subEl = document.getElementById('colony-modal-subtitle');
    const bodyEl = document.getElementById('colony-modal-body');
    if (!titleEl || !subEl || !bodyEl) return;

    const wellColony = Array.from(colonies.values()).find(
        c => c.wellGX === activeWellCoords.gx && c.wellGY === activeWellCoords.gy
    );
    const myColony = hero.colonyId ? colonies.get(hero.colonyId) : null;

    if (!wellColony) {
        titleEl.innerText = '⛲ VILLAGE WELL';
        subEl.innerText = myColony
            ? `You are already a member of ${myColony.name}.`
            : 'Found a colony around this well to begin receiving events.';

        if (myColony) {
            bodyEl.innerHTML = `
                <div style="background:#fff;border:4px solid var(--bg-dark);padding:12px;font-size:8px;text-align:center;">
                    Leave <strong>${myColony.name}</strong> first if you want to start a new settlement here.
                </div>
            `;
            return;
        }

        const defaultName = generateRandomColonyName();
        bodyEl.innerHTML = `
            <div style="background:#fff;border:4px solid var(--bg-dark);padding:12px;">
                <label style="font-size:8px;display:block;margin-bottom:6px;">SETTLEMENT NAME:</label>
                <div style="display:flex;gap:6px;margin-bottom:12px;">
                    <input type="text" id="colony-name-input" class="pixel-input" maxlength="24" value="${defaultName}" style="flex:1;font-size:10px;padding:8px;">
                    <button id="colony-rand-btn" class="pixel-btn" style="padding:8px 10px;font-size:8px;">DICE</button>
                </div>
                <div style="font-size:8px;color:#555;margin-bottom:12px;line-height:1.6;">
                    • Establishes your settlement around this well<br>
                    • Enables RimWorld-style colony events &amp; threats<br>
                    • Allows other survivors to join at this well
                </div>
                <button id="form-colony-btn" class="pixel-btn safe" style="width:100%;">FORM COLONY</button>
            </div>
        `;

        document.getElementById('colony-rand-btn').onclick = () => {
            const inp = document.getElementById('colony-name-input');
            if (inp) inp.value = generateRandomColonyName();
        };

        document.getElementById('form-colony-btn').onclick = () => {
            const inp = document.getElementById('colony-name-input');
            const name = inp ? inp.value.trim() : '';
            if (socket) {
                socket.emit('formColony', {
                    wellGX: activeWellCoords.gx,
                    wellGY: activeWellCoords.gy,
                    name
                });
            }
        };
        return;
    }

    const isMember = myColony && myColony.id === wellColony.id;
    const onlineSet = new Set([playerWallet]);
    remotePlayers.forEach(p => {
        if (!p.isOffline && p.wallet) onlineSet.add(p.wallet);
    });

    const daysOld = Math.max(1, Math.floor((Date.now() - (wellColony.createdAt || Date.now())) / 86400000) + 1);
    const rankLabel = (wellColony.members?.length || 1) >= 4
        ? 'Settlement'
        : (wellColony.members?.length || 1) >= 2
            ? 'Hamlet'
            : 'Outpost';

    titleEl.innerText = `🏕️ ${wellColony.name.toUpperCase()}`;
    subEl.innerText = `${rankLabel} • Day ${daysOld} • Storyteller Events: ACTIVE`;

    const membersHtml = (wellColony.members || []).map(m => {
        const isOnline = onlineSet.has(m);
        const isFounder = m === wellColony.founder;
        return `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0;border-bottom:2px solid #eee;font-size:8px;">
                <span>${m}${isFounder ? ' ★' : ''}</span>
                <span style="color:${isOnline ? 'var(--highlight)' : '#888'};">${isOnline ? 'ONLINE' : 'AWAY'}</span>
            </div>
        `;
    }).join('');

    const logsHtml = (wellColony.eventLog || []).slice(0, 6).map(e => `
        <div style="padding:5px 0;border-bottom:2px solid #eee;font-size:8px;line-height:1.4;">
            <strong style="color:${e.severity === 'threat' ? '#c0392b' : e.severity === 'positive' ? '#2e8b57' : 'var(--banana-dark)'};">${e.title}:</strong> ${e.message}
        </div>
    `).join('') || '<div style="font-size:8px;color:#777;">No events recorded yet.</div>';
    bodyEl.innerHTML = `
        <div style="background:#fff;border:4px solid var(--bg-dark);padding:10px;margin-bottom:10px;">
            <div style="font-size:9px;margin-bottom:6px;color:var(--highlight);">COLONISTS (${wellColony.members?.length || 0})</div>
            <div style="max-height:95px;overflow-y:auto;">${membersHtml}</div>
        </div>
        <div style="background:#fff;border:4px solid var(--bg-dark);padding:10px;margin-bottom:10px;">
            <div style="font-size:9px;margin-bottom:6px;color:var(--banana-dark);">CHRONICLE &amp; EVENTS</div>
            <div style="max-height:110px;overflow-y:auto;">${logsHtml}</div>
        </div>
        ${isMember
            ? `<button id="leave-colony-btn" class="pixel-btn cancel" style="width:100%;">LEAVE COLONY</button>`
            : (!myColony
                ? `<button id="join-colony-btn" class="pixel-btn safe" style="width:100%;">JOIN COLONY</button>`
                : `<div style="font-size:8px;text-align:center;color:#555;">You belong to ${myColony.name}.</div>`)
        }
    `;

    const joinBtn = document.getElementById('join-colony-btn');
    if (joinBtn) {
        joinBtn.onclick = () => {
            if (socket) socket.emit('joinColony', { colonyId: wellColony.id });
        };
    }

    const leaveBtn = document.getElementById('leave-colony-btn');
    if (leaveBtn) {
        leaveBtn.onclick = () => {
            if (confirm(`Leave ${wellColony.name}?`) && socket) {
                socket.emit('leaveColony');
            }
        };
    }
}

// ==========================================
// 📦 CHEST & HOBBIT STORAGE UI
// ==========================================
export function closeStorageMenu(notifyServer = true) {
    if (notifyServer && activeChestContext.type === 'hobbit' && activeChestContext.id && socket) {
        socket.emit('closeHobbitInventory', { hobbitId: activeChestContext.id });
    }
    document.getElementById('storage-menu')?.classList.add('hidden');
    activeChestContext.type = 'chest';
    activeChestContext.id = null;
    activeChestContext.title = '📦 STORAGE CHEST';
    activeChestContext.paneTitle = 'CHEST';
    activeChestContext.maxSlots = 8;
    activeChestContext.items = [];
}

export function openChestMenu(chestId, items) {
    activeChestContext.type = 'chest';
    activeChestContext.id = chestId;
    activeChestContext.title = '📦 STORAGE CHEST';
    activeChestContext.paneTitle = 'CHEST';
    activeChestContext.maxSlots = 8;
    activeChestContext.items = items || [];
    document.getElementById('storage-menu').classList.remove('hidden');
    renderStorageUI();
}

export function openHobbitInventoryMenu(hobbitId, name, items, maxSlots = 8) {
    activeChestContext.type = 'hobbit';
    activeChestContext.id = hobbitId;
    activeChestContext.title = `🧑‍🌾 ${(name || 'HOBBIT').toUpperCase()}`;
    activeChestContext.paneTitle = 'HOBBIT PACK';
    activeChestContext.maxSlots = maxSlots;
    activeChestContext.items = items || [];
    document.getElementById('storage-menu').classList.remove('hidden');
    renderStorageUI();
}

export function handleRemoteChestUpdate(chestId, items) {
    if (activeChestContext.type === 'chest' && activeChestContext.id === chestId) {
        activeChestContext.items = items || [];
        renderStorageUI();
    }
}

export function handleRemoteHobbitInventoryUpdate(hobbitId, items) {
    if (activeChestContext.type === 'hobbit' && activeChestContext.id === hobbitId) {
        activeChestContext.items = items || [];
        renderStorageUI();
    }
}

export function renderStorageUI() {
    if (!activeChestContext.id) return;

    const titleEl = document.getElementById('storage-title');
    const paneTitleEl = document.getElementById('storage-pane-title');
    const subEl = document.getElementById('storage-subtitle');
    if (titleEl) titleEl.innerText = activeChestContext.title;
    if (paneTitleEl) paneTitleEl.innerText = activeChestContext.paneTitle;
    if (subEl) {
        subEl.innerText = activeChestContext.type === 'hobbit'
            ? 'Click or drag items to swap with your backpack.'
            : 'Click or drag items to transfer.';
    }

    const heroInv = document.getElementById('storage-hero-inv');
    const storageInv = document.getElementById('storage-box-inv');

    heroInv.innerHTML = hero.inventory.map((item, i) => `
        <div class="inv-item draggable-item" draggable="true" data-index="${i}" data-source="hero">
            <div class="item-icon" style="line-height: 0;">${getItemIcon(item, 2)}</div>
            <strong>${item.name}</strong>
            ${item.count > 1 ? `<br><span style="color:var(--banana-dark); font-size:8px;">(x${item.count})</span>` : ''}
        </div>
    `).join('');

    storageInv.innerHTML = activeChestContext.items.map((item, i) => `
        <div class="inv-item draggable-item" draggable="true" data-index="${i}" data-source="storage">
            <div class="item-icon" style="line-height: 0;">${getItemIcon(item, 2)}</div>
            <strong>${item.name}</strong>
            ${item.count > 1 ? `<br><span style="color:var(--banana-dark); font-size:8px;">(x${item.count})</span>` : ''}
        </div>
    `).join('');

    const items = document.querySelectorAll('#storage-menu .draggable-item');
    items.forEach(item => {
        item.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('index', item.dataset.index);
            e.dataTransfer.setData('source', item.dataset.source);
        });
        item.addEventListener('click', () => {
            transferStorageItem(parseInt(item.dataset.index), item.dataset.source);
        });
    });
}

function handleStorageDrop(e, targetSource) {
    const index = parseInt(e.dataTransfer.getData('index'));
    const source = e.dataTransfer.getData('source');
    if (source && source !== targetSource) {
        transferStorageItem(index, source);
    }
}

function canFitItem(targetItems, maxSlots, item) {
    if (!item) return false;
    if (targetItems.length < maxSlots) return true;
    const maxStack = item.maxStack || 1;
    return maxStack > 1 && targetItems.some(i => i.seedType === item.seedType && i.count < maxStack);
}

function transferStorageItem(index, source) {
    if (!activeChestContext.id) return;

    if (source === 'hero') {
        const item = hero.inventory[index];
        if (!item) return;
        if (!canFitItem(activeChestContext.items, activeChestContext.maxSlots, item)) {
            const label = activeChestContext.type === 'hobbit' ? "This hobbit's pack" : "This chest";
            alert(`${label} is full! Maximum ${activeChestContext.maxSlots} slots.`);
            return;
        }
    } else {
        const item = activeChestContext.items[index];
        if (!item) return;
        if (!canFitItem(hero.inventory, hero.maxSlots, item)) {
            alert("Your backpack is full!");
            return;
        }
    }

    if (!socket) return;

    if (activeChestContext.type === 'hobbit') {
        socket.emit('requestHobbitTransfer', {
            hobbitId: activeChestContext.id,
            index,
            direction: (source === 'hero') ? 'to_hobbit' : 'to_hero'
        });
    } else {
        socket.emit('requestChestTransfer', {
            chestId: activeChestContext.id,
            index,
            direction: (source === 'hero') ? 'to_chest' : 'to_hero'
        });
    }
}

// ==========================================
// 🛠️ WORKSTATIONS UI
// ==========================================
export function openCraftingTableMenu() {
    document.getElementById('workshop-menu').classList.remove('hidden');
}

export function renderWorkstationUI() {
    if (!activeJobData || !activeJobId) return;

    const tableType = activeJobId.split('_')[0];
    const config = WORKSTATION_CONFIGS[tableType];
    if (!config) return;

    const titleEl = document.getElementById('ws-title');
    const progressBar = document.getElementById('ws-progress-bar');
    const progressText = document.getElementById('ws-progress-text');
    const actionBtn = document.getElementById('ws-action-btn');

    titleEl.innerText = tableType.toUpperCase();

    const pct = ((activeJobData.maxWork - activeJobData.workLeft) / activeJobData.maxWork) * 100;
    progressBar.style.width = `${pct}%`;
    progressText.innerText = activeJobData.ready
        ? "COMPLETE"
        : `${activeJobData.workLeft} / ${activeJobData.maxWork}`;

    if (activeJobData.ready) {
        actionBtn.innerText = config.collectLabel;
        actionBtn.className = "pixel-btn safe";
        actionBtn.disabled = false;
    } else if (activeJobData.active) {
        actionBtn.innerText = "WORKING (PRESS F NEARBY)";
        actionBtn.className = "pixel-btn";
        actionBtn.disabled = true;
    } else {
        actionBtn.innerText = config.startLabel;
        actionBtn.className = "pixel-btn";
        actionBtn.disabled = false;
    }
}

// ==========================================
// 🥩 BUTCHERING SPOT UI
// ==========================================
export function openButcherMenu() {
    const feedbackEl = document.getElementById('butcher-feedback');
    if (feedbackEl) feedbackEl.innerText = '';
    document.getElementById('butcher-menu').classList.remove('hidden');
    renderButcherUI();
}

export function renderButcherUI() {
    const contentEl = document.getElementById('butcher-content');
    const actionBtn = document.getElementById('butcher-action-btn');
    if (!contentEl || !actionBtn) return;

    const deadCount = hero.inventory
        .filter(i => i.seedType === 'squirrel_dead')
        .reduce((sum, i) => sum + (i.count || 1), 0);

    contentEl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-around;gap:8px;margin-bottom:10px;">
            <div style="text-align:center;">
                <div>${getItemIcon(ITEM_TYPES.SQUIRREL_DEAD, 2)}</div>
                <div style="font-size:8px;margin-top:6px;">Dead Squirrel</div>
                <div style="font-size:9px;color:${deadCount > 0 ? 'var(--highlight)' : '#d95757'};margin-top:2px;">Have: ${deadCount}</div>
            </div>
            <div style="font-size:16px;">&rarr;</div>
            <div style="display:flex;gap:14px;">
                <div style="text-align:center;">
                    <div>${getItemIcon(ITEM_TYPES.SQUIRREL_LEATHER, 2)}</div>
                    <div style="font-size:8px;margin-top:6px;">Leather x1</div>
                </div>
                <div style="text-align:center;">
                    <div>${getItemIcon(ITEM_TYPES.SQUIRREL_MEAT, 2)}</div>
                    <div style="font-size:8px;margin-top:6px;">Meat x3</div>
                </div>
            </div>
        </div>
    `;

    if (deadCount > 0) {
        actionBtn.disabled = false;
        actionBtn.className = 'pixel-btn safe';
        actionBtn.innerText = 'BUTCHER SQUIRREL';
    } else {
        actionBtn.disabled = true;
        actionBtn.className = 'pixel-btn cancel';
        actionBtn.innerText = 'NEED DEAD SQUIRREL';
    }
}

// ==========================================
// 🪓 WOODCHOPPING BLOCK / MAKESHIFT STUMP UI
// ==========================================
export function openChoppingMenu(context) {
    activeChoppingContext = context;
    const titleEl = document.getElementById('chop-title');
    const subEl = document.getElementById('chop-subtitle');
    const feedbackEl = document.getElementById('chop-feedback');

    if (titleEl) {
        titleEl.innerText = context.isMakeshift ? '🪵 MAKESHIFT CHOPPING BLOCK' : '🪓 WOODCHOPPING BLOCK';
    }
    if (subEl) {
        subEl.innerText = context.isMakeshift
            ? 'Using tree stump to craft planks, walls, and doors.'
            : 'Shape logs into planks, walls, and doors.';
    }
    if (feedbackEl) feedbackEl.innerText = '';

    document.getElementById('chopping-menu').classList.remove('hidden');
    renderChoppingUI();
}

export function renderChoppingUI() {
    const contentEl = document.getElementById('chop-content');
    if (!contentEl) return;

    contentEl.innerHTML = WOODCHOPPING_RECIPES.map(recipe => {
        const outItem = ITEM_TYPES[recipe.outputKey];
        const canCraft = recipe.ingredients.every(ing => {
            const owned = hero.inventory
                .filter(i => i.seedType === ing.seedType)
                .reduce((sum, i) => sum + (i.count || 1), 0);
            return owned >= ing.count;
        });
        const ingText = recipe.ingredients.map(ing => {
            const owned = hero.inventory
                .filter(i => i.seedType === ing.seedType)
                .reduce((sum, i) => sum + (i.count || 1), 0);
            return `${ing.count}x ${ing.name} (Have: ${owned})`;
        }).join(', ');

        return `
            <div style="background:#fff;border:4px solid var(--bg-dark);padding:10px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <div style="display:flex;align-items:center;gap:10px;">
                    <div>${getItemIcon(outItem, 2)}</div>
                    <div>
                        <div style="font-size:9px;">${outItem.name} (x${recipe.outputCount})</div>
                        <div style="font-size:8px;color:#555;margin-top:4px;">${ingText}</div>
                    </div>
                </div>
                <button onclick="window.craftChoppingRecipe('${recipe.id}')" class="pixel-btn ${canCraft ? 'safe' : 'cancel'}" ${canCraft ? '' : 'disabled'} style="padding:8px 10px;font-size:8px;">CRAFT</button>
            </div>
        `;
    }).join('');
}

window.craftChoppingRecipe = (recipeId) => {
    if (!socket || !activeChoppingContext) return;
    socket.emit('craftAtChoppingBlock', {
        recipeId,
        sourceType: activeChoppingContext.sourceType,
        tx: activeChoppingContext.tx,
        ty: activeChoppingContext.ty
    });
};

// ==========================================
// 🎒 TABBED HERO MENU
// ==========================================
export function toggleMenu() {
    uiState.isOpen = !uiState.isOpen;
    document.getElementById('menu-overlay').classList.toggle('hidden', !uiState.isOpen);
    if (uiState.isOpen) renderTabContent();
}

function getItemIcon(item, scale = 2) {
    if (!item) return "❓";
    const spriteKey = item.spriteKey || item.seedType;
    const icon = spriteKey ? getSpriteIconData(spriteKey) : null;
    if (icon && icon.url) {
        const effectiveScale = icon.width <= 8 ? scale * 2 : scale;
        const w = icon.width * effectiveScale;
        const h = icon.height * effectiveScale;
        return `<img src="${icon.url}" alt="${item.name}" style="width:${w}px;height:${h}px;image-rendering:pixelated;display:inline-block;vertical-align:middle;">`;
    }
    if (item.isKey) return "🔑";
    return "📦";
}

export function renderTabContent() {
    const container = document.getElementById('tab-content');
    if (!container) return;
    container.innerHTML = "";

    switch (uiState.currentTab) {
        case 'inventory': {
            container.innerHTML = `<h3 style="margin-top:0;">Backpack</h3><div class="inv-grid">` +
                hero.inventory.map((item, index) => `
                    <div class="inv-item draggable-item" draggable="true" data-index="${index}" data-source="hero"
                         onclick="window.equipItem(${index})">
                        <div class="item-icon" style="line-height: 0; margin-bottom: 4px;">${getItemIcon(item, 2)}</div>
                        <span>${item.name}</span>
                        ${item.count > 1 ? `<br><span style="color:var(--banana-dark);">(x${item.count})</span>` : ''}
                    </div>
                `).join('') + `</div>
                <p style="font-size: 8px; text-align: center; margin-top: 10px; color: #555;">Click to equip in Main Hand. Drag outside to drop.</p>`;

            setTimeout(() => {
                document.querySelectorAll('#tab-content .draggable-item').forEach(item => {
                    item.addEventListener('dragstart', (e) => {
                        e.dataTransfer.setData('index', item.dataset.index);
                        e.dataTransfer.setData('source', item.dataset.source);
                    });
                });
            }, 50);
            break;
        }

        case 'craft': {
            container.innerHTML = `<h3 style="margin-top:0;">CRAFTING</h3>` +
                CRAFTING_RECIPES.map(recipe => {
                    const outItem = ITEM_TYPES[recipe.outputKey];
                    const canCraft = recipe.ingredients.every(ing => {
                        const owned = hero.inventory
                            .filter(i => i.seedType === ing.seedType)
                            .reduce((sum, i) => sum + (i.count || 1), 0);
                        return owned >= ing.count;
                    });
                    const ingText = recipe.ingredients.map(ing => {
                        const owned = hero.inventory
                            .filter(i => i.seedType === ing.seedType)
                            .reduce((sum, i) => sum + (i.count || 1), 0);
                        return `${ing.count}x ${ing.name} (Have: ${owned})`;
                    }).join(', ');

                    return `
                        <div style="background:#fff;border:4px solid var(--bg-dark);padding:10px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
                            <div style="display:flex;align-items:center;gap:10px;">
                                <div>${getItemIcon(outItem, 2)}</div>
                                <div>
                                    <div style="font-size:10px;">${outItem.name} (x${recipe.outputCount})</div>
                                    <div style="font-size:8px;color:#555;margin-top:4px;">${ingText}</div>
                                </div>
                            </div>
                            <button onclick="window.craftRecipe('${recipe.id}')" class="pixel-btn ${canCraft ? 'safe' : 'cancel'}" ${canCraft ? '' : 'disabled'} style="padding:8px 10px;font-size:8px;">CRAFT</button>
                        </div>
                    `;
                }).join('');
            break;
        }

        case 'stats': {
            container.innerHTML = `
                <h3 style="margin-top:0; color: var(--highlight);">SURVIVOR</h3>
                <div class="stat-row"><span>HP:</span> <span>${Math.floor(hero.hp)}/${hero.maxHp}</span></div>
                <div class="stat-row"><span>EN:</span> <span style="color:var(--banana-dark);">${Math.floor(hero.energy)}/${hero.maxEnergy}</span></div>
                <div class="stat-row"><span>ATK:</span> <span>${hero.ad}</span></div>
                <div class="stat-row"><span>DEF:</span> <span>${hero.armor}</span></div>
                <div class="stat-row"><span>SPD:</span> <span>${hero.speed}</span></div>
            `;
            break;
        }

        case 'map': {
            container.innerHTML = `
                <h3 style="margin-top:0; text-align:center;">WORLD MAP</h3>
                <p style="font-size: 8px; text-align:center; margin-top:15px; color:#555;">(Find a Map Table inside a Village Hall to view the chart.)</p>
            `;
            break;
        }

        case 'equipment': {
            const held = hero.equipment?.mainHand;
            container.innerHTML = `
                <h3 style="margin-top:0; text-align: center;">GEAR</h3>
                <div style="display: flex; flex-direction: column; gap: 15px; align-items: center; margin-top: 20px;">
                    <div style="text-align: center;">
                        <span style="font-size: 10px; color: #555;">MAIN HAND</span>
                        <div class="inv-item" style="width: 80px; height: 80px; margin-top: 5px;" ${held ? `onclick="window.unequipMainHand()"` : ''}>
                            <div style="font-size: 32px; line-height: 0;">${held ? getItemIcon(held, 2) : '🤚'}</div>
                            <span style="font-size: 8px;">${held ? held.name : 'Empty (Fists)'}</span>
                            ${held && held.count > 1 ? `<br><span style="color:var(--banana-dark); font-size:8px;">(x${held.count})</span>` : ''}
                        </div>
                    </div>
                </div>
                <p style="font-size: 8px; text-align: center; margin-top: 15px; color: #555;">Click an equipped item to unequip.</p>
            `;
            break;
        }
    }
}

// ==========================================
// 🏪 GENERAL STORE UI
// ==========================================
export let activeStoreId = null;
let activeStoreData = null;
let currentStoreTab = 'market';

const typeNames = {
    "iron_ingot": "Iron Ingot",
    // In src/uiManager.js -> inside typeNames
    "weapon_dagger": "Rusty Dagger",
    "hammer": "Hammer",
    "key": "House Key",
    "wood_log": "Wood Log",
    "wood_plank": "Wood Plank",
    "wood_wall": "Wood Wall",
    "wood_door": "Wood Door",
    "wood_chopping_block": "Wood Chopping Block",
    "squirrel_dead": "Squirrel (Dead)",
    "squirrel_leather": "Squirrel Leather",
    "squirrel_meat": "Squirrel Meat"
};

export function openStoreMenu(storeId, data) {
    activeStoreId = storeId;
    activeStoreData = data;
    document.getElementById('store-menu').classList.remove('hidden');

    document.getElementById('tab-market').onclick = () => switchStoreTab('market');
    document.getElementById('tab-ledger').onclick = () => switchStoreTab('ledger');
    document.getElementById('tab-lockbox').onclick = () => switchStoreTab('lockbox');
    document.getElementById('close-store-btn').onclick = () => {
        document.getElementById('store-menu').classList.add('hidden');
        activeStoreId = null;
    };

    switchStoreTab(currentStoreTab);
}

export function handleRemoteStoreUpdate(storeId, data) {
    if (activeStoreId === storeId) {
        activeStoreData = data;
        renderStoreUI();
    }
}

export function processClaimedStorage(items) {
    items.forEach(item => {
        if (hero.inventory.length < hero.maxSlots) hero.inventory.push(item);
    });
    alert("Items successfully retrieved!");
    syncInventoryWithServer();
}

function switchStoreTab(tab) {
    currentStoreTab = tab;
    document.getElementById('tab-market').className = tab === 'market' ? 'pixel-btn' : 'pixel-btn cancel';
    document.getElementById('tab-ledger').className = tab === 'ledger' ? 'pixel-btn' : 'pixel-btn cancel';
    document.getElementById('tab-lockbox').className = tab === 'lockbox' ? 'pixel-btn' : 'pixel-btn cancel';
    renderStoreUI();
}

export function renderStoreUI() {
    const content = document.getElementById('store-content');
    if (!content || !activeStoreData) return;

    if (currentStoreTab === 'market') {
        const activeListings = activeStoreData.listings || [];
        if (activeListings.length === 0) {
            content.innerHTML = `<p style="font-size:10px; text-align:center; margin-top:50px; color:#555;">NO ACTIVE MARKET OFFERS</p>`;
            return;
        }

        content.innerHTML = activeListings.map(listing => {
            const hasPayment = hero.inventory.some(i => i.seedType === listing.wantedType);
            const isMyListing = listing.seller === playerWallet;

            return `
                <div style="background: white; border: 4px solid var(--bg-dark); padding: 10px; margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <strong>OFFER:</strong> ${getItemIcon(listing.offeredItem, 1)} ${listing.offeredItem.name} (x${listing.offeredItem.count})<br>
                        <span style="font-size:8px; color:#555;">SELLER: ${listing.seller}</span>
                    </div>
                    <div style="text-align: right;">
                        <span style="font-size:8px;">WANTS: ${typeNames[listing.wantedType] || listing.wantedType}</span><br>
                        ${isMyListing ?
                            `<button onclick="window.cancelListing('${listing.id}')" class="pixel-btn cancel" style="padding:4px; font-size:6px; margin-top:5px;">CANCEL</button>` :
                            `<button onclick="window.buyListing('${listing.id}', '${listing.wantedType}')" class="pixel-btn ${hasPayment ? 'safe' : 'cancel'}" ${!hasPayment ? 'disabled' : ''} style="padding:4px; font-size:6px; margin-top:5px;">FULFILL</button>`
                        }
                    </div>
                </div>
            `;
        }).join('');
    } else if (currentStoreTab === 'ledger') {
        const inventoryOptions = hero.inventory.map((item, idx) =>
            `<option value="${idx}">${item.name} (x${item.count})</option>`
        ).join('');
        const wantedOptions = Object.keys(typeNames).map(key =>
            `<option value="${key}">${typeNames[key]}</option>`
        ).join('');

        content.innerHTML = `
            <div style="background: var(--bg-panel); border: 4px solid var(--bg-dark); padding: 10px; margin-bottom: 15px;">
                <h3 style="margin: 0 0 10px 0; font-size: 10px; text-align: center;">POST NEW OFFER</h3>
                <div style="display: flex; flex-direction: column; gap: 8px;">
                    <div>
                        <label style="font-size: 8px;">SELECT ITEM TO SELL:</label><br>
                        <select id="offer-select" class="pixel-input" style="width: 100%; font-size: 8px; padding: 4px;">${inventoryOptions}</select>
                    </div>
                    <div>
                        <label style="font-size: 8px;">SELECT REQUESTED ITEM:</label><br>
                        <select id="wanted-select" class="pixel-input" style="width: 100%; font-size: 8px; padding: 4px;">${wantedOptions}</select>
                    </div>
                    <button onclick="window.createListing()" class="pixel-btn safe" style="width:100%; font-size:8px; padding:8px;">POST LISTING</button>
                </div>
            </div>
        `;
    } else if (currentStoreTab === 'lockbox') {
        const stored = activeStoreData.storage[playerWallet] || [];
        if (stored.length === 0) {
            content.innerHTML = `<p style="font-size:10px; text-align:center; margin-top:50px; color:#555;">YOUR LOCKBOX IS EMPTY</p>`;
            return;
        }

        content.innerHTML = `
            <div class="inv-grid">
                ${stored.map((item, idx) => `
                    <div class="inv-item click-claim-item" data-index="${idx}" style="cursor: pointer;">
                        <div class="item-icon" style="line-height: 0;">${getItemIcon(item, 2)}</div>
                        <span style="font-size: 6px;">${item.name}</span>
                        ${item.count > 1 ? `<span style="font-size:6px; color:var(--banana-dark);">(x${item.count})</span>` : ''}
                    </div>
                `).join('')}
            </div>
            <button onclick="window.claimStorage()" class="pixel-btn safe" style="width: 100%; margin-top: 15px; font-size: 8px;">CLAIM ALL ITEMS</button>
        `;

        setTimeout(() => {
            document.querySelectorAll('#store-menu .click-claim-item').forEach(el => {
                el.onclick = () => window.claimStoredItem(parseInt(el.dataset.index));
            });
        }, 50);
    }
}

window.createListing = () => {
    const invIdx = document.getElementById('offer-select').value;
    const wantedType = document.getElementById('wanted-select').value;
    if (invIdx !== "" && wantedType && socket) {
        const itemToOffer = hero.inventory.splice(invIdx, 1)[0];
        socket.emit('createListing', { storeId: activeStoreId, wallet: playerWallet, offeredItem: itemToOffer, wantedType });
        syncInventoryWithServer();
        renderStoreUI();
    }
};

window.buyListing = (listingId, wantedType) => {
    const itemIdx = hero.inventory.findIndex(i => i.seedType === wantedType);
    if (itemIdx !== -1 && socket) {
        const paymentItem = hero.inventory.splice(itemIdx, 1)[0];
        socket.emit('buyListing', { storeId: activeStoreId, listingId, buyerWallet: playerWallet, paymentItem });
        syncInventoryWithServer();
        alert("Trade complete! Check your Lockbox to retrieve your item.");
        switchStoreTab('lockbox');
    }
};

window.cancelListing = (listingId) => {
    if (confirm("Cancel this listing and return the item to your Lockbox?") && socket) {
        socket.emit('cancelListing', { storeId: activeStoreId, listingId, wallet: playerWallet });
    }
};

window.claimStorage = () => {
    const slotsAvailable = hero.maxSlots - hero.inventory.length;
    const waitingItems = activeStoreData.storage[playerWallet] ? activeStoreData.storage[playerWallet].length : 0;
    if (slotsAvailable < waitingItems) {
        alert(`You only have ${slotsAvailable} empty slots! Clear space in your backpack first.`);
        return;
    }
    if (socket) socket.emit('claimStorage', { storeId: activeStoreId, wallet: playerWallet });
};

window.claimStoredItem = (index) => {
    if (hero.inventory.length >= hero.maxSlots) {
        alert("Backpack is full!");
        return;
    }
    const items = activeStoreData.storage[playerWallet];
    if (items && items[index]) {
        const claimed = items.splice(index, 1)[0];
        hero.inventory.push(claimed);
        if (socket) socket.emit('updateStoreStorage', { storeId: activeStoreId, wallet: playerWallet, items });
        syncInventoryWithServer();
        renderStoreUI();
    }
};

// ==========================================
// 🗺️ MAP TABLE & 🚪 DOOR CONTROL
// ==========================================
export function openMapTableMenu() {
    document.getElementById('maptable-menu').classList.remove('hidden');

    const mapCanvasEl = document.getElementById('ui-map-canvas');
    const ctx = mapCanvasEl.getContext('2d');

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, mapCanvasEl.width, mapCanvasEl.height);
    ctx.drawImage(mapCanvas, 0, 0, mapCanvasEl.width, mapCanvasEl.height);

    const totalTiles = CONFIG.MAP_SIZE * 100;
    const pX = (hero.x / 16) / totalTiles * mapCanvasEl.width;
    const pY = (hero.y / 16) / totalTiles * mapCanvasEl.height;

    ctx.fillStyle = "#FFD700";
    ctx.strokeStyle = "white";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(pX, pY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
}

export function openDoorControlMenu(gx, gy, roomID) {
    activeDoorCoords = { gx, gy, roomID };
    document.getElementById('door-menu-title').innerText = `🚪 ROOM #${roomID}`;
    document.getElementById('door-menu').classList.remove('hidden');

    if (socket) socket.emit('requestDoorState', { gx, gy });
}

export function updateDoorControlUI(gx, gy, locked) {
    if (activeDoorCoords && activeDoorCoords.gx === gx && activeDoorCoords.gy === gy) {
        const label = document.getElementById('door-status-label');
        if (label) {
            label.innerText = locked ? "LOCKED" : "UNLOCKED";
            label.style.color = locked ? "#d95757" : "var(--highlight)";
        }
    }
}

// ==========================================
// 🔄 HUD & LOCATION BANNER
// ==========================================
const prefixes = ["Oak", "Pine", "River", "Stone", "Iron", "Gold", "Silver", "Wind", "Storm", "High", "Low", "Dark", "Light", "Ash", "Thorn", "Green", "Red", "Blue", "Dawn", "Dusk"];
const suffixes = ["wood", "ford", "bridge", "mont", "ville", "town", "bury", "ton", "vale", "dale", "peak", "haven", "keep", "watch", "fall", "stead", "moor", "marsh", "gate", "run", "brook"];

export function getZoneName(seed1, seed2) {
    const hash = Math.sin(seed1 * 12.9898 + seed2 * 78.233) * 43758.5453;
    const rand1 = Math.floor(Math.abs(hash) * 100);
    const rand2 = Math.floor(Math.abs(hash * 10) * 100);
    return prefixes[rand1 % prefixes.length] + suffixes[rand2 % suffixes.length];
}

export function triggerLocationBanner(cx, cy, cellType) {
    const locationBanner = document.getElementById('location-banner');
    const locationName = document.getElementById('location-name');
    const locationType = document.getElementById('location-type');
    if (!locationBanner || !locationName || !locationType) return;

    let typeStr = "WILDERNESS";
    let nameStr = getZoneName(cx, cy);

    if (cellType === 101) typeStr = "VILLAGE";
    else if (cellType === 102) typeStr = "TRADING TOWN";
    else if (cellType === 103) { typeStr = "CITADEL CASTLE"; nameStr = "Castle"; }

    locationName.innerText = nameStr;
    locationType.innerText = typeStr;
    locationBanner.style.opacity = '1';

    setTimeout(() => {
        locationBanner.style.opacity = '0';
    }, 4000);
}

export function updateHUD() {
    const playerCount = document.getElementById('player-count');
    if (playerCount) {
        let onlineCount = 1;
        remotePlayers.forEach(p => {
            if (!p.isOffline) onlineCount++;
        });
        playerCount.innerText = `PLAYERS: ${onlineCount}`;
    }
    updateColonyHUD();
}

window.equipItem = (invIndex) => {
    if (socket) socket.emit('requestEquip', { index: invIndex, currentEnergy: hero.energy });
};

window.unequipMainHand = () => {
    if (socket) socket.emit('requestUnequip', { currentEnergy: hero.energy });
};

window.craftRecipe = (recipeId) => {
    if (socket) socket.emit('craftItem', { recipeId });
};

function renderHouseBuildModal() {
    if (!activeHouseJob) return;
    const modal = document.getElementById('house-build-menu');
    if (!modal) return;
    modal.classList.remove('hidden');

    const infoEl = document.getElementById('hb-info');
    const barEl = document.getElementById('hb-progress-bar');
    const textEl = document.getElementById('hb-progress-text');

    if (infoEl) {
        infoEl.innerText = `${activeHouseJob.width}x${activeHouseJob.height} Enclosed Frame (${activeHouseJob.tileCount} tiles)`;
    }
    const pct = ((activeHouseJob.maxWork - activeHouseJob.workLeft) / activeHouseJob.maxWork) * 100;
    if (barEl) barEl.style.width = `${pct}%`;
    if (textEl) textEl.innerText = `${activeHouseJob.workLeft} / ${activeHouseJob.maxWork}`;
}

// Drag outside inventory modal to drop
document.getElementById('menu-overlay').addEventListener('dragover', (e) => e.preventDefault());
document.getElementById('menu-overlay').addEventListener('drop', (e) => {
    if (e.target.id === 'menu-overlay' || e.target.id === 'menu-container') {
        const index = parseInt(e.dataTransfer.getData('index'));
        const source = e.dataTransfer.getData('source');
        if (source === 'hero') {
            const item = hero.inventory[index];
            if (!item) return;
            if (item.count > 1) openSplitMenu(index, item);
            else dropItemToWorld(index, 1);
        }
    }
});

let pendingDropIndex = -1;

function openSplitMenu(index, item) {
    pendingDropIndex = index;
    const slider = document.getElementById('split-slider');
    const label = document.getElementById('split-amount-label');

    slider.max = item.count;
    slider.value = item.count;
    label.innerText = item.count;

    document.getElementById('split-item-icon').innerHTML = getItemIcon(item, 2);
    document.getElementById('split-item-name').innerText = item.name;
    slider.oninput = () => label.innerText = slider.value;

    document.getElementById('split-stack-menu').classList.remove('hidden');
}

document.getElementById('confirm-split-btn').onclick = () => {
    const amount = parseInt(document.getElementById('split-slider').value);
    dropItemToWorld(pendingDropIndex, amount);
    document.getElementById('split-stack-menu').classList.add('hidden');
};

document.getElementById('cancel-split-btn').onclick = () => {
    document.getElementById('split-stack-menu').classList.add('hidden');
};

function dropItemToWorld(index, amount) {
    const originTX = Math.floor((hero.x + 8) / 16);
    const originTY = Math.floor((hero.y + 15) / 16);
    if (socket) socket.emit('requestDrop', { index, amount, tx: originTX, ty: originTY });
}

// ==========================================
// 📱 TOUCH DRAG & TOOLTIP ENGINE
// ==========================================
const tooltip = document.getElementById('item-tooltip');
let touchTimer = null;
let dragClone = null;
let dragData = null;

function showTooltip(itemEl, x, y) {
    const item = getItemFromDOM(itemEl.dataset.source, parseInt(itemEl.dataset.index));
    if (!item) return;

    document.getElementById('tt-name').innerText = item.name;
    document.getElementById('tt-type').innerText = item.typeLabel || "Item";
    document.getElementById('tt-stats').innerText = item.ad ? `Damage: +${item.ad} ATK` : "";
    document.getElementById('tt-desc').innerText = item.description || "No description available.";

    tooltip.style.display = 'block';
    let px = x + 15, py = y + 15;
    if (px + 160 > window.innerWidth) px = x - 175;
    if (py + 100 > window.innerHeight) py = y - 115;
    tooltip.style.left = px + 'px';
    tooltip.style.top = py + 'px';
}

function getItemFromDOM(source, index) {
    if (!source) return null;
    if (source === 'hero') return hero.inventory[index];
    if (source === 'storage') return activeChestContext.items[index];
    return null;
}

document.body.addEventListener('mouseover', (e) => {
    const itemEl = e.target.closest('.inv-item');
    const isInsideMenu = e.target.closest('.pixel-panel') || e.target.closest('#hud');
    if (itemEl && isInsideMenu && itemEl.dataset.index) showTooltip(itemEl, e.clientX, e.clientY);
});

document.body.addEventListener('mouseout', (e) => {
    if (e.target.closest('.inv-item')) tooltip.style.display = 'none';
});

document.body.addEventListener('touchstart', (e) => {
    const itemEl = e.target.closest('.draggable-item');
    if (!itemEl) return;

    touchTimer = setTimeout(() => {
        showTooltip(itemEl, e.touches[0].clientX, e.touches[0].clientY);
    }, 400);

    dragData = { index: itemEl.dataset.index, source: itemEl.dataset.source, element: itemEl };
}, { passive: false });

document.body.addEventListener('touchmove', (e) => {
    if (!dragData) return;

    clearTimeout(touchTimer);
    tooltip.style.display = 'none';

    if (!dragClone) {
        dragClone = dragData.element.cloneNode(true);
        dragClone.style.position = 'fixed';
        dragClone.style.zIndex = '99999';
        dragClone.style.opacity = '0.8';
        dragClone.style.pointerEvents = 'none';
        document.body.appendChild(dragClone);
    }

    e.preventDefault();
    const touch = e.touches[0];
    dragClone.style.left = (touch.clientX - 25) + 'px';
    dragClone.style.top = (touch.clientY - 25) + 'px';
}, { passive: false });

document.body.addEventListener('touchend', (e) => {
    clearTimeout(touchTimer);
    tooltip.style.display = 'none';

    if (dragClone) {
        dragClone.remove();
        dragClone = null;

        const touch = e.changedTouches[0];
        const dropTarget = document.elementFromPoint(touch.clientX, touch.clientY);
        if (dropTarget) {
            const dropEvent = new Event('drop', { bubbles: true });
            dropEvent.dataTransfer = { getData: (key) => dragData[key] };
            dropTarget.dispatchEvent(dropEvent);
        }
    }
    dragData = null;
});

// ==========================================
// 📡 MULTIPLAYER UI LISTENERS
// ==========================================
export function setupMultiplayerListeners(s) {
    s.on('authResponse', (res) => {
        if (res.success) {
            setPlayerWallet(res.wallet);
            s.emit('identifyWallet', {
                address: res.wallet,
                spawnX: hero.x,
                spawnY: hero.y
            });
        } else {
            alert(res.message);
        }
    });

    s.on('updateEquipment', (serverEquipment) => {
        hero.equipment = serverEquipment;
        renderTabContent();
    });

    s.on('updateInventory', (serverInventory) => {
        hero.inventory = serverInventory;
        renderTabContent();

        const storageMenu = document.getElementById('storage-menu');
        if (storageMenu && !storageMenu.classList.contains('hidden')) {
            renderStorageUI();
        }

        const butcherMenu = document.getElementById('butcher-menu');
        if (butcherMenu && !butcherMenu.classList.contains('hidden')) {
            renderButcherUI();
        }

        const choppingMenu = document.getElementById('chopping-menu');
        if (choppingMenu && !choppingMenu.classList.contains('hidden')) {
            renderChoppingUI();
        }
    });

    s.on('updateHeroStats', (stats) => {
        if (stats.ad !== undefined) hero.ad = stats.ad;
        if (stats.armor !== undefined) hero.armor = stats.armor;
        if (stats.speed !== undefined) hero.speed = stats.speed;
        if (stats.energy !== undefined) hero.energy = stats.energy;
        updateHUD();
        renderTabContent();
    });

    s.on('inventoryFull', () => {
        alert("Your backpack is full!");
    });

    s.on('restoreHero', (data) => {
        hero.hp = data.hp ?? CONFIG.HERO_HP;
        hero.maxHp = data.maxHp ?? CONFIG.HERO_HP;
        hero.energy = data.energy ?? CONFIG.HERO_ENERGY;
        hero.maxEnergy = data.maxEnergy ?? CONFIG.HERO_ENERGY;
        hero.ad = data.ad ?? CONFIG.HERO_ATTACK;
        hero.armor = data.armor ?? CONFIG.HERO_ARMOR;
        hero.speed = data.speed ?? CONFIG.HERO_SPEED;
        hero.inventory = data.inventory || [];
        hero.equipment = data.equipment || { mainHand: null };
        hero.colonyId = data.colonyId || null;

        if (data.x !== undefined && data.y !== undefined) {
            const tile = getTileData(data.x + 8, data.y + 15, activeWorldMatrix, activeRoomMatrix);
            if (tile && tile.tileID !== undefined && tile.tileID !== 17) {
                hero.x = data.x;
                hero.y = data.y;
            } else {
                hero.x = safeSpawn.x;
                hero.y = safeSpawn.y;
            }
        } else {
            hero.x = safeSpawn.x;
            hero.y = safeSpawn.y;
        }
        hero.dir = data.dir || 'South';

        updateHUD();
        renderTabContent();

        document.getElementById('main-menu').classList.add('hidden');
        document.getElementById('hud').style.display = 'block';
    });

    s.on('chestData', (data) => {
        chestCache.set(data.chestId, data.items);
        if (data.chestId === playerRequestedChestId) {
            openChestMenu(data.chestId, data.items);
            setPlayerRequestedChestId(null);
        }
    });

    s.on('chestUpdated', (data) => {
        chestCache.set(data.chestId, data.items);
        handleRemoteChestUpdate(data.chestId, data.items);
    });

    s.on('hobbitInventoryData', (data) => {
        if (!data) return;
        openHobbitInventoryMenu(data.hobbitId, data.name, data.items, data.maxSlots);
    });

    s.on('hobbitInventoryUpdated', (data) => {
        if (!data) return;
        handleRemoteHobbitInventoryUpdate(data.hobbitId, data.items);
    });

    s.on('hobbitInventoryClosed', (data) => {
        if (!data) return;
        if (activeChestContext.type === 'hobbit' && activeChestContext.id === data.hobbitId) {
            closeStorageMenu(false);
        }
    });

    s.on('storeData', (data) => {
        storeDbCache.set(data.storeId, data.data);
        if (window.isManualStoreRequest) {
            window.isManualStoreRequest = false;
            openStoreMenu(data.storeId, data.data);
        }
    });

    s.on('storeUpdated', (data) => {
        storeDbCache.set(data.storeId, data.data);
        handleRemoteStoreUpdate(data.storeId, data.data);
    });

    s.on('storageClaimed', (data) => processClaimedStorage(data.items));

    // Workstations (Smelter & Anvil)
    s.on('job_data', (data) => {
        activeJobId = data.jobId;
        activeJobData = data.data;
        document.getElementById('workstation-menu').classList.remove('hidden');
        renderWorkstationUI();
    });

    s.on('job_updated', (data) => {
        if (activeJobId === data.jobId) {
            activeJobData = data.data;
            renderWorkstationUI();
        }
    });

    s.on('receive_job_loot', (data) => {
        const config = WORKSTATION_CONFIGS[data.tableType];
        if (!config) return;

        const template = Object.values(ITEM_TYPES).find(t => t.seedType === config.outputItem);
        const lootItem = createItem(template);
        if (!lootItem) return;

        import('./interactionManager.js').then(im => {
            if (im.giveItemToHero(lootItem)) {
                alert(`Crafted: ${lootItem.name}!`);
                renderTabContent();
                syncInventoryWithServer();
            } else {
                alert("Backpack full! Make space first.");
            }
        });
    });

    // Butchering Spot
    s.on('butcherComplete', ({ leather, meat }) => {
        const feedbackEl = document.getElementById('butcher-feedback');
        if (feedbackEl) {
            feedbackEl.innerText = `Butchered! +${leather} Squirrel Leather, +${meat} Squirrel Meat`;
        }
        renderButcherUI();
    });

    // Woodchopping Block / Stump
    s.on('choppingComplete', ({ name, count }) => {
        const feedbackEl = document.getElementById('chop-feedback');
        if (feedbackEl) {
            feedbackEl.innerText = `Crafted +${count} ${name}!`;
        }
        renderChoppingUI();
    });

    // Modular House Construction
    s.on('houseBuildStatus', (res) => {
        if (!res.enclosed) alert(res.message || "Structure is not enclosed!");
    });

    s.on('houseJobData', (job) => {
        activeHouseJob = job;
        renderHouseBuildModal();
    });

    s.on('houseJobUpdated', (job) => {
        if (activeHouseJob && activeHouseJob.jobId === job.jobId) {
            activeHouseJob = job;
            renderHouseBuildModal();
        }
    });

    s.on('houseJobCancelled', ({ jobId, message }) => {
        if (activeHouseJob && activeHouseJob.jobId === jobId) {
            activeHouseJob = null;
            document.getElementById('house-build-menu')?.classList.add('hidden');
            alert(message || "House construction cancelled.");
        }
    });

    s.on('houseJobCompleted', ({ jobId }) => {
        if (activeHouseJob && activeHouseJob.jobId === jobId) {
            activeHouseJob = null;
            document.getElementById('house-build-menu')?.classList.add('hidden');
        }
    });

    // Server alerts
    s.on('serverMessage', (msg) => alert(msg));

    // Doors
    s.on('initDoorStates', (allDoors) => {
        if (!allDoors) return;
        Object.entries(allDoors).forEach(([k, v]) => doorStates.set(k, v));
    });

    s.on('doorState', (data) => {
        doorStates.set(`${data.gx}_${data.gy}`, { locked: data.locked, claimed: !!data.claimed });
        updateDoorControlUI(data.gx, data.gy, data.locked);
    });

    s.on('doorStateUpdated', (data) => {
        doorStates.set(`${data.gx}_${data.gy}`, { locked: data.locked, claimed: !!data.claimed });
        updateDoorControlUI(data.gx, data.gy, data.locked);
    });
}