// src/game.js

if (typeof window !== 'undefined' && window.logStep) {
    window.logStep("Modules Loaded & Parsed");
}

import { compileAllSprites, DIRECTION_ANGLES } from './spriteCompiler.js';
import { initSpriteInspector } from './spriteInspector.js';
import { generateWorld, setWorldSeed } from './mapGenerator.js';
import {
    populateWorld,
    generateGlobalShorelines,
    linkLakes,
    ensureLocalCells,
    spawnDebugHouse
} from './cellDecorator.js';
import { initInput, handleHeroUpdate } from './input.js';
import { viewport } from './viewport.js';
import {
    ctx2, ctx3, canvas2, canvas3,
    drawMap, drawStackedWorld,
    drawTargetCircle, drawWorkingIndicator, drawRepairIndicator, drawHeroRange,
    drawHealthBar, drawJoystick, drawActionButtons,
    initRenderer, clearAll, preRenderMinimap
} from './renderer.js';
import { updateParticles, emitWalkDust, emitWorkSparks, emitRepairSparks } from './particles.js';
import { updateWind } from './environment.js';
import { hero, resetEntities, gameState, getFocusCoordinates } from './entities.js';
import { CONFIG } from '../shared/config.js';
import { getTileData, updateProximityGates } from './physics.js';
import { validateTarget } from './combat.js';
import {
    socket,
    initMultiplayer,
    remotePlayers,
    wildlifeEntities,
    interpolateEntities,
    setWorldMatrix,
    flushPendingWorldBuildings
} from './multiplayer.js';
import {
    handleInteractions,
    updateHeroStats,
    handlePvPCombat
} from './interactionManager.js';
import { initUI, updateHUD, triggerLocationBanner } from './uiManager.js';

let worldMap = [];
export let worldMatrix = [];
export let roomMatrix = [];
export let fertilityMatrix = [];

let logicTick = 0;
let frameCount = 0;
let lastFpsUpdate = 0;
let currentFps = 0;
let lastTimestamp = Date.now();
export let isGameRunning = false;

// ==========================================
// 🔄 REAL-TIME UPDATE LOOP
// ==========================================
function update(modifier) {
    if (!isGameRunning) return;
    logicTick++;

    updateProximityGates();
    updateParticles(modifier);

    const focus = getFocusCoordinates();
    updateWind(performance.now(), focus.x + 8, focus.y + 8);

    if (hero.hp <= 0) {
        hero.isMoving = false;
        hero.isAttacking = false;
        hero.isWindingUp = false;
        hero.isRepairing = false;
        hero.repairTarget = null;
        hero.repairTimer = 0;
        return;
    }

    const hud = document.getElementById('hud');
    const isLoggedIn = hud && hud.style.display !== 'none';

    const currentCX = Math.floor(focus.x / 1600);
    const currentCY = Math.floor(focus.y / 1600);

    // Only fire banners once logged in
    if (isLoggedIn && (!gameState.lastLoggedCell || gameState.lastLoggedCell.cx !== currentCX || gameState.lastLoggedCell.cy !== currentCY)) {
        gameState.lastLoggedCell = { cx: currentCX, cy: currentCY };
        const globalIdx = currentCY * CONFIG.MAP_SIZE + currentCX;
        triggerLocationBanner(currentCX, currentCY, worldMap[globalIdx]);
    }

    // High-frequency (60+ FPS)
    ensureLocalCells(hero, worldMatrix, roomMatrix, fertilityMatrix, worldMap);
    handleHeroUpdate(modifier, worldMatrix, roomMatrix);
    interpolateEntities(modifier);

    // Ambient 2.5D movement, workstation & repair particles
    if (isLoggedIn && hero.isMoving && logicTick % 10 === 0) {
        emitWalkDust(hero.x + 8, hero.y + 14);
    }
    if (isLoggedIn && hero.isWorking && hero.workingObj && logicTick % 20 === 0) {
        emitWorkSparks(hero.workingObj.tx * 16 + 8, hero.workingObj.ty * 16 + 8, hero.workingObj.type);
    }
    if (isLoggedIn && hero.isRepairing && hero.repairTarget) {
        const nowMs = performance.now();
        const strikeIdx = Math.floor(nowMs / 400);
        const phase = (nowMs % 400) / 400;
        if (phase >= 0.65 && hero._lastRepairStrikeIdx !== strikeIdx) {
            hero._lastRepairStrikeIdx = strikeIdx;
            emitRepairSparks(hero.repairTarget.tx * 16 + 8, hero.repairTarget.ty * 16 + 8);
        }
    }
    if (isLoggedIn) {
        const nowMs = performance.now();
        const strikeIdx = Math.floor(nowMs / 400);
        const phase = (nowMs % 400) / 400;

        wildlifeEntities.forEach((w) => {
            if (w.type === 'hobbit' && w.isFriendly && w.isRepairing) {
                if (phase >= 0.65 && w._lastRepairStrikeIdx !== strikeIdx) {
                    w._lastRepairStrikeIdx = strikeIdx;
                    const angleDeg = DIRECTION_ANGLES[w.dir || 'South'] ?? 0;
                    const rad = ((angleDeg + 90) * Math.PI) / 180;
                    emitRepairSparks(w.x + 8 + Math.cos(rad) * 12, w.y + 12 + Math.sin(rad) * 12);
                }
            }
        });
    }

    // Medium-frequency (Every 3 frames) - only active when survivor is in-game
    if (isLoggedIn && logicTick % 3 === 0) {
        updateHeroStats(modifier * 3, hero);
        validateTarget(hero, 250, worldMatrix, roomMatrix);
        handlePvPCombat(modifier * 3, worldMatrix, roomMatrix, hero, remotePlayers);
        handleInteractions(modifier * 3, worldMatrix, roomMatrix, fertilityMatrix);

        if (socket && socket.connected) {
            const tileInfo = getTileData(hero.x + 8, hero.y + 8, worldMatrix, roomMatrix);
            socket.emit('movement', {
                x: hero.x,
                y: hero.y,
                z: hero.z || 0,
                outpostGY: hero.outpostGY,
                dir: hero.dir,
                animFrame: hero.frame,
                isMoving: hero.isMoving,
                isWindingUp: hero.isWindingUp,
                isRepairing: !!hero.isRepairing,
                currentTileID: tileInfo.tileID
            });
        }
    }

    // Low-frequency HUD refresh
    if (isLoggedIn && logicTick % 60 === 0) {
        updateHUD();
    }
}

// ==========================================
// 🎨 CANVAS RENDER PIPELINE
// ==========================================
function render() {
    clearAll();

    const focus = getFocusCoordinates();
    viewport.update(focus.x + 8, focus.y + 8 - (hero.z || 0));

    const renderQueue = drawMap(worldMatrix, roomMatrix);
    drawStackedWorld(renderQueue, remotePlayers, roomMatrix, worldMatrix);

    if (hero.target) drawTargetCircle(ctx2, hero.target);
    drawWorkingIndicator(ctx2, hero.workingObj);
    drawRepairIndicator(ctx2, hero);
    drawHeroRange(ctx2, hero);

    drawJoystick(ctx3);
    drawActionButtons(ctx3);
    drawHealthBar(ctx3, hero, "#00FF00");

    ctx3.fillStyle = CONFIG.UI_COLOR;
    ctx3.font = CONFIG.FONT_STYLE;
    ctx3.textAlign = "right";

    const tileX = Math.floor((hero.x + 8) / 16);
    const tileY = Math.floor((hero.y + 8) / 16);
    ctx3.fillText(`SURVIVAL | X: ${tileX}, Y: ${tileY}`, canvas3.width - 10, 20);
    ctx3.textAlign = "left";
}

// ==========================================
// 🚀 BOOT SEQUENCE
// ==========================================
async function mainInit() {
    try {
        logStep("1. Init Input...");
        initInput(canvas3);

        logStep("2. Waiting on Multiplayer...");
        await initMultiplayer();

        logStep("3. Compiling Pixel Database...");
        compileAllSprites();
        initSpriteInspector();

        logStep("4. Init Renderer...");
        initRenderer();

        logStep("5. Generating World...");
        // Synchronize seeded procedural generation with the server seed
        setWorldSeed(window.worldSeed || 1);
        const rawShape = generateWorld(CONFIG.MAP_SIZE, CONFIG.MAP_SIZE, 15);
        worldMap = rawShape;
        window.worldMap = worldMap;

        const worldData = populateWorld(worldMap);
        worldMatrix = worldData.worldMatrix;
        roomMatrix = worldData.roomMatrix;
        fertilityMatrix = worldData.fertilityMatrix;
        setWorldMatrix(worldMatrix, roomMatrix, fertilityMatrix, worldMap);

        const measureStep = async (name, fn) => {
            logStep(name + "...");
            await new Promise(resolve => setTimeout(resolve, 20));
            const t0 = performance.now();
            await fn();
            const t1 = performance.now();
            logStep("--> DONE [" + ((t1 - t0) / 1000).toFixed(2) + "s]");
        };

        await measureStep("6. Drawing Shorelines", () => {
            generateGlobalShorelines(worldMatrix, roomMatrix, fertilityMatrix, worldMap);
        });

        await measureStep("7. Drawing Rivers", () => {
            linkLakes(worldMap, worldMatrix, roomMatrix, fertilityMatrix);
        });

        logStep("8. Restoring Player Buildings & Spawn...");
        spawnDebugHouse(worldMatrix, roomMatrix, fertilityMatrix, worldMap);
        flushPendingWorldBuildings();
        preRenderMinimap(worldMap);

        resetEntities(worldMap, worldMatrix, roomMatrix);
        ensureLocalCells(hero, worldMatrix, roomMatrix, fertilityMatrix, worldMap);

        logStep("9. Init UI...");
        initUI();

        const term = document.getElementById('debug-terminal');
        if (term) term.style.display = 'none';

        isGameRunning = true;
        lastTimestamp = Date.now();
        main();
    } catch (err) {
        logStep("CRASH: " + err.message);
        console.error(err);
    }
}

window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const zoom = CONFIG.ZOOM;

    [canvas2, canvas3].forEach(c => {
        c.width = Math.floor(w / zoom);
        c.height = Math.floor(h / zoom);
        c.style.width = w + 'px';
        c.style.height = h + 'px';
    });

    viewport.screen = [Math.floor(w / zoom), Math.floor(h / zoom)];

    [ctx2, ctx3].forEach(c => {
        c.imageSmoothingEnabled = false;
        c.webkitImageSmoothingEnabled = false;
        c.mozImageSmoothingEnabled = false;
    });
});

function main() {
    const ts = Date.now();
    const delta = (ts - lastTimestamp) / 1000;
    lastTimestamp = ts;

    frameCount++;
    if (ts - lastFpsUpdate > 1000) {
        currentFps = frameCount;
        frameCount = 0;
        lastFpsUpdate = ts;
    }

    const safeDelta = Math.min(delta, 0.1);
    update(safeDelta);
    render();

    ctx3.fillStyle = "white";
    ctx3.font = "12px 'Press Start 2P'";
    ctx3.textAlign = "center";
    ctx3.fillText("FPS: " + currentFps, canvas3.width / 2, 20);
    ctx3.textAlign = "left";

    window.requestAnimationFrame(main);
}

mainInit();