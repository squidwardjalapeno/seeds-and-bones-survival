// src/input.js
import { hero } from './entities.js';
import { moveEntity } from './physics.js';
import { toggleMenu, uiState, closeStorageMenu } from './uiManager.js';
import { CONFIG } from '../shared/config.js';
import { outposts } from './staticObjects.js';

if (typeof window !== 'undefined' && window.logStep) {
    window.logStep("input.js loaded");
}

const keysDown = {};

export const inputState = {
    inputType: 'keyboard',

    moveX: 0,
    moveY: 0,
    action: false,
    interact: false,
    drop: false,
    keyC: false,
    keyF: false,
    keyR: false,
    mainBtn: false,
    leftJoystick: { active: false, startX: 0, startY: 0, currX: 0, currY: 0 }
};

/**
 * Mobile / Touch Survival Button Layout
 */
export function getUIButtons() {
    const W = Math.floor(window.innerWidth / CONFIG.ZOOM);
    const H = Math.floor(window.innerHeight / CONFIG.ZOOM);

    return {
        MAIN:     { x: W - 32,  y: H - 32, r: 22 },
        INTERACT: { x: W - 82,  y: H - 28, r: 15 },
        WORK:     { x: W - 74,  y: H - 68, r: 15 },
        DROP:     { x: W - 36,  y: H - 82, r: 15 },
        INV:      { x: W - 118, y: H - 28, r: 14 }
    };
}

/**
 * Initialize Keyboard, Chat, and Touch Input
 */
export function initInput(canvas) {
    const chatSendBtn = document.getElementById('chat-send-btn');
    const chatInput = document.getElementById('chat-input');

    if (chatSendBtn && chatInput) {
        chatSendBtn.addEventListener('click', () => {
            const msg = chatInput.value.trim();
            if (msg.length > 0) {
                import('./multiplayer.js').then(m => m.sendChatMessage(msg));
            }
            chatInput.value = '';
            chatInput.blur();
        });
    }

    // --- ⌨️ KEYBOARD DOWN ---
    window.addEventListener("keydown", (e) => {
        const activeEl = document.activeElement;
        if (activeEl && activeEl.id === 'chat-input') {
            if (e.code === 'Enter') {
                const msg = activeEl.value.trim();
                if (msg.length > 0) {
                    import('./multiplayer.js').then(m => m.sendChatMessage(msg));
                }
                activeEl.value = '';
                activeEl.blur();
            }
            return;
        }

        // Ignore all game keys while typing in login fields or modal inputs/selects
        if (activeEl && ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName)) {
            return;
        }

        const hud = document.getElementById('hud');
        if (!hud || hud.style.display === 'none') {
            return;
        }

        if (e.code === 'Enter') {
            if (chatInput) chatInput.focus();
            return;
        }

        inputState.inputType = 'keyboard';
        keysDown[e.code] = true;
        updateKeyboardVectors();

        if (e.code === 'Space') {
            inputState.action = true;
            inputState.mainBtn = true;
        }
        if (e.code === 'KeyE') inputState.interact = true;
        if (e.code === 'KeyC') inputState.keyC = true;
        if (e.code === 'KeyG') inputState.drop = true;
        if (e.code === 'KeyF') inputState.keyF = true;
        if (e.code === 'KeyR' && !e.repeat) inputState.keyR = true;

        if (e.code === 'KeyI') toggleMenu();
        if (e.code === 'Tab') { e.preventDefault(); toggleMenu(); }
        if (e.code === 'Escape') {
            if (uiState.isOpen) toggleMenu();
            const storageMenu = document.getElementById('storage-menu');
            if (storageMenu && !storageMenu.classList.contains('hidden')) {
                closeStorageMenu(true);
            }
        }
    });

    // --- ⌨️ KEYBOARD UP ---
    window.addEventListener("keyup", (e) => {
        delete keysDown[e.code];
        updateKeyboardVectors();

        if (e.code === 'Space') {
            inputState.action = false;
            inputState.mainBtn = false;
        }
        if (e.code === 'KeyE') inputState.interact = false;
        if (e.code === 'KeyC') inputState.keyC = false;
        if (e.code === 'KeyG') inputState.drop = false;
        if (e.code === 'KeyF') inputState.keyF = false;
    });

    function updateKeyboardVectors() {
        if (inputState.leftJoystick.active) return;
        let vx = 0, vy = 0;
        if (keysDown['KeyW'] || keysDown['ArrowUp']) vy -= 1;
        if (keysDown['KeyS'] || keysDown['ArrowDown']) vy += 1;
        if (keysDown['KeyA'] || keysDown['ArrowLeft']) vx -= 1;
        if (keysDown['KeyD'] || keysDown['ArrowRight']) vx += 1;
        if (vx !== 0 && vy !== 0) { vx *= 0.707; vy *= 0.707; }
        inputState.moveX = vx;
        inputState.moveY = vy;
    }

    // --- 📱 MOBILE TOUCH ENGINE ---
    const handleTouch = (e) => {
        e.preventDefault();
        inputState.inputType = 'touch';

        let leftSideActive = false;
        const btns = getUIButtons();
        const middleScreenX = Math.floor(window.innerWidth / CONFIG.ZOOM) / 2;

        for (let i = 0; i < e.touches.length; i++) {
            const tx = e.touches[i].clientX / CONFIG.ZOOM;
            const ty = e.touches[i].clientY / CONFIG.ZOOM;
            const hit = (btn) => Math.hypot(tx - btn.x, ty - btn.y) < btn.r + 5;

            if (tx < middleScreenX) {
                leftSideActive = true;
                if (!inputState.leftJoystick.active) {
                    inputState.leftJoystick.active = true;
                    inputState.leftJoystick.startX = tx;
                    inputState.leftJoystick.startY = ty;
                }
                const dx = tx - inputState.leftJoystick.startX;
                const dy = ty - inputState.leftJoystick.startY;
                const dist = Math.hypot(dx, dy);

                if (dist > 6) {
                    inputState.moveX = dx / dist;
                    inputState.moveY = dy / dist;
                } else {
                    inputState.moveX = 0;
                    inputState.moveY = 0;
                }

                if (dist > 25) {
                    inputState.leftJoystick.currX = inputState.leftJoystick.startX + (dx / dist) * 25;
                    inputState.leftJoystick.currY = inputState.leftJoystick.startY + (dy / dist) * 25;
                } else {
                    inputState.leftJoystick.currX = tx;
                    inputState.leftJoystick.currY = ty;
                }
            } else {
                if (hit(btns.MAIN)) {
                    inputState.mainBtn = true;
                    inputState.action = true;
                }
                if (e.type === 'touchstart') {
                    if (hit(btns.INTERACT)) { inputState.interact = true; inputState.action = true; }
                    if (hit(btns.WORK)) inputState.keyF = true;
                    if (hit(btns.DROP)) inputState.drop = true;
                    if (hit(btns.INV)) toggleMenu();
                }
            }
        }

        if (!leftSideActive) {
            inputState.leftJoystick.active = false;
            if (Object.keys(keysDown).length === 0) {
                inputState.moveX = 0;
                inputState.moveY = 0;
            }
        }
    };

    canvas.addEventListener('touchstart', handleTouch, { passive: false });
    canvas.addEventListener('touchmove', handleTouch, { passive: false });
    canvas.addEventListener('touchend', (e) => {
        let leftStillActive = false;
        let rightStillActive = false;

        for (let i = 0; i < e.touches.length; i++) {
            if (e.touches[i].clientX < window.innerWidth / 2) leftStillActive = true;
            else rightStillActive = true;
        }

        if (!leftStillActive) {
            inputState.leftJoystick.active = false;
            if (Object.keys(keysDown).length === 0) {
                inputState.moveX = 0;
                inputState.moveY = 0;
            }
        }

        if (!rightStillActive) {
            inputState.mainBtn = false;
            inputState.action = false;
        }
    });
}

/**
 * Update local hero movement and walk animation
 */
export function handleHeroUpdate(modifier, worldMatrix, roomMatrix) {
    const hud = document.getElementById('hud');
    if (!hud || hud.style.display === 'none') return;

    // ==========================================
    // 🪜 1. CLIMBING OUTPOST LADDER
    // ==========================================
    if (hero.climbingOutpost) {
        const { gx, gy } = hero.climbingOutpost;
        const ladderHeroX = gx * 16 + 8;

        // Smoothly center hero onto the ladder rails
        hero.x += (ladderHeroX - hero.x) * Math.min(1, modifier * 18);

        // Allow stepping off horizontally near the very bottom
        if (hero.z <= 3 && Math.abs(inputState.moveX) > 0.3 && Math.abs(inputState.moveY) < 0.3) {
            hero.z = 0;
            hero.y = gy * 16 + 9;
            hero.climbingOutpost = null;
            hero.outpostGY = undefined;
            return;
        }

        const climbSpeed = hero.speed * 0.75 * modifier;
        if (inputState.moveY < -0.15) {
            hero.z = Math.min(34, hero.z + climbSpeed);
            hero.dir = 'North';
            hero.isMoving = true;
            hero.animState = 'walking';
            hero.animTimer += modifier * 10;
            hero.frame = Math.floor(hero.animTimer) % 4;
        } else if (inputState.moveY > 0.15) {
            hero.z = Math.max(0, hero.z - climbSpeed);
            hero.dir = 'North';
            hero.isMoving = true;
            hero.animState = 'walking';
            hero.animTimer += modifier * 10;
            hero.frame = Math.floor(hero.animTimer) % 4;
        } else {
            hero.isMoving = false;
            hero.animState = 'idle';
            hero.frame = 0;
            hero.animTimer = 0;
        }

        // Slide smoothly along the leaned ladder from ground base to top edge
        hero.y = (gy * 16 + 8) - (hero.z / 34) * 14;

        if (hero.z >= 34 && inputState.moveY < -0.15) {
            hero.z = 34;
            hero.y = gy * 16 - 11;
            hero.onOutpost = { gx, gy };
            hero.climbingOutpost = null;
        } else if (hero.z <= 0 && inputState.moveY > 0.15) {
            hero.z = 0;
            hero.y = gy * 16 + 9;
            hero.climbingOutpost = null;
            hero.outpostGY = undefined;
        }
        return;
    }

    // ==========================================
    // 🗼 2. WALKING ON OUTPOST PLATFORM (z = 34)
    // ==========================================
    if (hero.onOutpost) {
        const { gx, gy } = hero.onOutpost;
        const moveX = inputState.moveX * hero.speed * modifier;
        const moveY = inputState.moveY * hero.speed * modifier;
        const oldX = hero.x;
        const oldY = hero.y;

        const minY = gy * 16 - 20;
        const maxY = gy * 16 - 10;

        // Climb back down when holding Down at the front ladder gap
        if (hero.y >= maxY - 1 && inputState.moveY > 0.25 && Math.abs((hero.x + 8) - (gx * 16 + 16)) <= 7) {
            hero.onOutpost = null;
            hero.climbingOutpost = { gx, gy };
            hero.z = 33;
            hero.dir = 'North';
            return;
        }

        const nextY = Math.max(minY, Math.min(maxY, hero.y + moveY));
        const t = (nextY - minY) / (maxY - minY);
        const minX = gx * 16 + 2 - t * 4;
        const maxX = gx * 16 + 13 + t * 4;

        hero.y = nextY;
        hero.x = Math.max(minX, Math.min(maxX, hero.x + moveX));
        hero.z = 34;
        hero.outpostGY = gy;

        hero.isMoving = (hero.x !== oldX || hero.y !== oldY);
        if (hero.isMoving) {
            hero.animState = 'walking';
            if (moveX > 0 && moveY < 0) hero.dir = 'NorthEast';
            else if (moveX < 0 && moveY < 0) hero.dir = 'NorthWest';
            else if (moveX > 0 && moveY > 0) hero.dir = 'SouthEast';
            else if (moveX < 0 && moveY > 0) hero.dir = 'SouthWest';
            else if (moveX > 0) hero.dir = 'East';
            else if (moveX < 0) hero.dir = 'West';
            else if (moveY > 0) hero.dir = 'South';
            else if (moveY < 0) hero.dir = 'North';

            hero.animTimer += modifier * 10;
            hero.frame = Math.floor(hero.animTimer) % 4;
        } else {
            hero.animState = 'idle';
            hero.frame = 0;
            hero.animTimer = 0;
        }
        return;
    }

    // ==========================================
    // 🔨 2b. STATIONARY REPAIRING
    // ==========================================
    if (hero.isRepairing) {
        const isManualMove = (
            inputState.moveX !== 0 ||
            inputState.moveY !== 0 ||
            (inputState.inputType === 'touch' && inputState.leftJoystick.active)
        );
        if (!isManualMove) {
            hero.isMoving = false;
            hero.animState = 'idle';
            hero.frame = 0;
            hero.animTimer = 0;
            return;
        }
        hero.isRepairing = false;
        hero.repairTarget = null;
        hero.repairTimer = 0;
    }

    // ==========================================
    // 🚶 3. NORMAL GROUND MOVEMENT & LADDER ENTRY
    // ==========================================
    if (inputState.moveY < -0.25) {
        for (const o of outposts.values()) {
            const alignedX = Math.abs((hero.x + 8) - (o.gx * 16 + 16)) <= 9;
            const atFront = hero.y >= o.gy * 16 + 5 && hero.y <= o.gy * 16 + 14;
            if (alignedX && atFront) {
                hero.climbingOutpost = { gx: o.gx, gy: o.gy };
                hero.outpostGY = o.gy;
                hero.z = 0;
                hero.dir = 'North';
                return;
            }
        }
    }

    let velX = inputState.moveX * hero.speed;
    let velY = inputState.moveY * hero.speed;

    const isManualMove = (inputState.moveX !== 0 || inputState.moveY !== 0);

    if (hero.isAttacking && hero.target && !hero.isWindingUp && !isManualMove) {
        const hx = hero.x + 8;
        const hy = hero.y + 8;
        const tx = hero.target.x + 8;
        const ty = hero.target.y + 8;
        const dist = Math.hypot(tx - hx, ty - hy);
        const attackRange = hero.attackRange || 24;

        if (dist > attackRange) {
            velX = ((tx - hx) / dist) * hero.speed;
            velY = ((ty - hy) / dist) * hero.speed;
        } else {
            velX = 0;
            velY = 0;
        }
    }

    const moveX = velX * modifier;
    const moveY = velY * modifier;
    const oldX = hero.x;
    const oldY = hero.y;

    moveEntity(hero, moveX, moveY, worldMatrix, roomMatrix);

    hero.isMoving = (hero.x !== oldX || hero.y !== oldY);

    if (hero.isMoving) {
        hero.animState = 'walking';
        if (moveX > 0 && moveY < 0) hero.dir = 'NorthEast';
        else if (moveX < 0 && moveY < 0) hero.dir = 'NorthWest';
        else if (moveX > 0 && moveY > 0) hero.dir = 'SouthEast';
        else if (moveX < 0 && moveY > 0) hero.dir = 'SouthWest';
        else if (moveX > 0) hero.dir = 'East';
        else if (moveX < 0) hero.dir = 'West';
        else if (moveY > 0) hero.dir = 'South';
        else if (moveY < 0) hero.dir = 'North';

        hero.animTimer += modifier * 10;
        hero.frame = Math.floor(hero.animTimer) % 4;
    } else {
        hero.animState = 'idle';
        hero.frame = 0;
        hero.animTimer = 0;
    }
}