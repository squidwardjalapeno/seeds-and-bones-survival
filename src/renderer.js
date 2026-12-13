// src/renderer.js
import { viewport } from './viewport.js';
import { CONFIG } from '../shared/config.js';
import { hero, getFocusCoordinates } from './entities.js';
import { inputState, getUIButtons } from './input.js';
import {
    droppedItems,
    placedBlocks,
    wildlifeEntities,
    houseBlockDamage,
    objectDamage,
    destroyedObjects,
    destroyedObjectTiles,
    objectHitFlash
} from './multiplayer.js';
import { getObjectAt, getObjectFootprintAt } from './staticObjects.js';
import { roomMetadata } from './cellDecorator.js';
import { getCharacterPose } from './animations.js';
import { getBakedSprite, getAnimatedTileFrame, getWindSprite, getContourFoamFrame } from './spriteCompiler.js';
import { TILE_ID_MAP, BORDER_TILE_IDS, SAND_WATER_BORDER_IDS, GRASS_WATER_BORDER_IDS } from '../shared/sprites/terrain.js';
import { tileHash, getWaveFrame, getWindSway, getOceanPhase } from './environment.js';
import { getActiveParticles } from './particles.js';
import { getFacingTile } from './physics.js';
import { renderCampfireFire, getCampfireGlow } from './campfireFire.js';

if (typeof window !== 'undefined' && window.logStep) {
    window.logStep("renderer.js loaded");
}

export const canvas2 = document.getElementById("myCanvas2");
export const canvas3 = document.getElementById("myCanvas3");

export const ctx2 = canvas2.getContext("2d");
export const ctx3 = canvas3.getContext("2d");

const PROP_KEY_MAP = {
    'WELL_OBJECT':         'prop_well',
    'FOREST_TREE':         'prop_tree',
    'OUTPOST':             'prop_outpost',
    'CHEST_STORAGE':       'prop_chest',
    'STORE_COUNTER':       'prop_store_counter',
    'STAIRS_TOGGLE':       'prop_stairs',
    'MAP_TABLE':           'prop_map_table',
    'ARMORY':              'prop_armory',
    'MILITARY_STORAGE':    'prop_armory',
    'SMELTER':             'prop_smelter',
    'ANVIL':               'prop_anvil',
    'CRAFTING_TABLE':      'prop_crafting_table',
    'BEDROLL':             'prop_bedroll',
    'BUTCHER_SPOT':        'prop_butcher_spot',
    'CAMPFIRE':            'prop_campfire',
    'WOOD_CHOPPING_BLOCK': 'prop_wood_chopping_block'
};

const RUIN_SPRITE_MAP = {
    wood:         'ruin_wood_1x1',
    scorch:       'ruin_scorch_1x1',
    desecrated:   'ruin_desecrated_1x1',
    wood_2x2:     'ruin_wood_2x2',
    stone_2x2:    'ruin_stone_2x2',
    house_logs:   'ruin_house_logs',
    house_beams:  'ruin_house_beams',
    house_rubble: 'ruin_house_rubble'
};

export function initRenderer() {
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
}

export function clearAll() {
    ctx2.clearRect(0, 0, canvas2.width, canvas2.height);
    ctx3.clearRect(0, 0, canvas3.width, canvas3.height);
}

function getCrackSpriteKey(dmg) {
    if (!dmg || dmg.broken || dmg.destroyed || dmg.hp >= dmg.maxHp) return null;
    const ratio = dmg.hp / dmg.maxHp;
    if (ratio > 0.75) return 'overlay_crack_1';
    if (ratio > 0.50) return 'overlay_crack_2';
    if (ratio > 0.25) return 'overlay_crack_3';
    return 'overlay_crack_4';
}

function drawBlockDamageBar(ctx, sX, sY, dmg) {
    if (!dmg || dmg.broken || dmg.destroyed || dmg.hp >= dmg.maxHp) return;

    const barW = 12;
    const barH = 2;
    const startX = sX + 2;
    const startY = sY + 15;

    ctx.fillStyle = "#111111";
    ctx.fillRect(startX - 1, startY - 1, barW + 2, barH + 2);

    const ratio = Math.max(0, Math.min(1, dmg.hp / (dmg.maxHp || 1)));
    ctx.fillStyle = ratio > 0.6 ? "#2ecc71" : ratio > 0.3 ? "#f4b41b" : "#e74c3c";
    ctx.fillRect(startX, startY, Math.max(1, Math.floor(barW * ratio)), barH);
}

function drawPixelTile(key, sX, sY) {
    const baked = getBakedSprite(key, 0);
    if (!baked) return false;
    ctx2.drawImage(baked.canvas, sX + 8 - baked.anchorX, sY + 8 - baked.anchorY);
    return true;
}

function drawObjectCracks(k, l, sX, sY, is2x2 = false) {
    const dmg = objectDamage.get(`${k}_${l}`);
    const crackKey = getCrackSpriteKey(dmg);
    if (!crackKey) return;

    if (is2x2) {
        drawPixelTile(crackKey, sX, sY - 8);
        drawPixelTile(crackKey, sX + 16, sY - 8);
    } else {
        drawPixelTile(crackKey, sX, sY - 2);
    }
}

export function drawMap(worldMatrix, roomMatrix) {
    const w = canvas2.width;
    const h = canvas2.height;

    const startX = viewport.startTile[0];
    const endX = viewport.endTile[0];
    const startY = viewport.startTile[1];
    const endY = viewport.endTile[1];

    const focus = getFocusCoordinates();
    const hTX = Math.floor((focus.x + 8) / 16);
    const hTY = Math.floor((focus.y + 15) / 16);
    const hCX = Math.floor(hTX / 100);
    const hCY = Math.floor(hTY / 100);
    const hLX = ((hTX % 100) + 100) % 100;
    const hLY = ((hTY % 100) + 100) % 100;

    const hHouseId = roomMatrix[hCX]?.[hCY]?.[(hLY * 100) + hLX] || 0;
    const now = performance.now();
    const heroCenterX = hero.x + 8;
    const heroCenterY = hero.y + 14;

    const renderQueue = [];

    const getTileSafe = (gx, gy) => {
        const nCX = Math.floor(gx / 100);
        const nCY = Math.floor(gy / 100);
        const chunk = worldMatrix[nCX]?.[nCY];
        if (!chunk) return 17;
        const nLX = ((gx % 100) + 100) % 100;
        const nLY = ((gy % 100) + 100) % 100;
        return chunk[nLY * 100 + nLX];
    };

    if (hHouseId === 0 || hHouseId === 9999) {
        ctx2.fillStyle = "black";
        ctx2.fillRect(0, 0, w, h);

        const grassTufts = [];

        for (let k = startX; k <= endX; k++) {
            const cx = Math.floor(k / 100);
            const wCol = worldMatrix[cx];
            const rCol = roomMatrix[cx];
            const lx = ((k % 100) + 100) % 100;
            const sX = Math.floor((k * 16) + viewport.offset[0]);

            for (let l = startY; l <= endY + 2; l++) {
                const cy = Math.floor(l / 100);
                const wChunk = wCol?.[cy];
                if (!wChunk) continue;

                const ly = ((l % 100) + 100) % 100;
                const idx = (ly * 100) + lx;
                const tID = wChunk[idx];
                const rID = rCol?.[cy]?.[idx] || 0;
                const sY = Math.floor((l * 16) + viewport.offset[1]);

                const obj = getObjectAt(k, l);
                if (obj && (
                    obj.type === 'WELL_OBJECT' ||
                    obj.type === 'FOREST_TREE' ||
                    obj.type === 'TREE_STUMP' ||
                    obj.type === 'RANCH_FENCE' ||
                    obj.type === 'OUTPOST' ||
                    obj.type === 'PALISADE_WALL' ||
                    obj.type === 'PALISADE_GATE' ||
                    obj.type === 'BUTCHER_SPOT' ||
                    obj.type === 'CAMPFIRE' ||
                    obj.type === 'WOOD_CHOPPING_BLOCK'
                )) {
                    let sortY = (l + 2) * 16;
                    if (obj.type === 'FOREST_TREE' || obj.type === 'TREE_STUMP') sortY = l * 16 + 8;
                    if (obj.type === 'OUTPOST' || obj.type === 'WELL_OBJECT') sortY = (l + 1) * 16;
                    if (obj.type === 'PALISADE_WALL' || obj.type === 'PALISADE_GATE') sortY = l * 16 + 10;
                    if (obj.type === 'BUTCHER_SPOT' || obj.type === 'CAMPFIRE' || obj.type === 'WOOD_CHOPPING_BLOCK') sortY = l * 16 + 12;

                    renderQueue.push({
                        kind: 'prop',
                        sortY,
                        k, l, sX, sY, obj
                    });

                    const oDmg = objectDamage.get(`${k}_${l}`);
                    if (oDmg && !oDmg.destroyed && oDmg.hp < oDmg.maxHp) {
                        const is2x2 = (obj.type === 'WELL_OBJECT' || obj.type === 'OUTPOST');
                        renderQueue.push({
                            kind: 'block_bar',
                            sortY: (l + 1) * 16 + 1,
                            sX: is2x2 ? sX + 8 : sX,
                            sY,
                            dmg: oDmg
                        });
                    }
                }

                // Queue placed modular blueprint walls, doors, & chopping blocks
                const bp = placedBlocks.get(`${k}_${l}`);
                if (bp) {
                    renderQueue.push({
                        kind: 'blueprint',
                        sortY: (l + 1) * 16,
                        k, l, sX, sY, block: bp
                    });

                    const bDmg = objectDamage.get(`${k}_${l}`);
                    if (bDmg && !bDmg.destroyed && bDmg.hp < bDmg.maxHp) {
                        renderQueue.push({
                            kind: 'block_bar',
                            sortY: (l + 1) * 16 + 1,
                            sX,
                            sY,
                            dmg: bDmg
                        });
                    }
                }

                if (l > endY) continue;

                const dmg = (rID !== 0) ? houseBlockDamage.get(`${k}_${l}`) : null;
                if (dmg?.broken) {
                    drawPixelTile('tile_wood_floor', sX, sY);
                    drawPixelTile('tile_wall_breach', sX, sY);
                    continue;
                }

                if (tID === 63) {
                    const hash = tileHash(k, l);
                    const grassKey = (hash % 19 === 0) ? 'terrain_grass_flower' : 'terrain_grass';
                    drawPixelTile(grassKey, sX, sY);
                    if (rID === 0 && !destroyedObjectTiles.has(`${k}_${l}`) && (hash % 6 === 0)) {
                        grassTufts.push({ k, l, sX, sY });
                    }
                    continue;
                }

                if (tID === 44) {
                    drawPixelTile('terrain_grass', sX, sY);
                    drawPixelTile('terrain_nesting_box', sX, sY);
                    continue;
                }

                if (tID === 17) {
                    const frame = getWaveFrame(k, l, now, 8);
                    const waterCanvas = getAnimatedTileFrame('terrain_water', frame);
                    if (waterCanvas) ctx2.drawImage(waterCanvas, sX, sY);

                    const foamAlpha = 0.40 + 0.20 * Math.sin(getOceanPhase() + k * 0.7 + l * 0.5);
                    ctx2.fillStyle = `rgba(225, 245, 255, ${foamAlpha.toFixed(2)})`;
                    const isBank = (t) => t !== 17 && t !== 12 && t !== 13 && !SAND_WATER_BORDER_IDS.has(t);

                    const nT = (ly > 0) ? wChunk[idx - 100] : getTileSafe(k, l - 1);
                    const sT = (ly < 99) ? wChunk[idx + 100] : getTileSafe(k, l + 1);
                    const wT = (lx > 0) ? wChunk[idx - 1] : getTileSafe(k - 1, l);
                    const eT = (lx < 99) ? wChunk[idx + 1] : getTileSafe(k + 1, l);

                    if (isBank(nT)) { ctx2.fillRect(sX + 1, sY, 5, 1); ctx2.fillRect(sX + 9, sY + 1, 5, 1); }
                    if (isBank(sT)) { ctx2.fillRect(sX + 2, sY + 15, 5, 1); ctx2.fillRect(sX + 10, sY + 14, 4, 1); }
                    if (isBank(wT)) { ctx2.fillRect(sX, sY + 2, 1, 5); ctx2.fillRect(sX + 1, sY + 10, 1, 4); }
                    if (isBank(eT)) { ctx2.fillRect(sX + 15, sY + 1, 1, 5); ctx2.fillRect(sX + 14, sY + 9, 1, 5); }
                    continue;
                }

                if (SAND_WATER_BORDER_IDS.has(tID)) {
                    const frame = getWaveFrame(k, l, now, 8);
                    const waterCanvas = getAnimatedTileFrame('terrain_water', frame);
                    if (waterCanvas) ctx2.drawImage(waterCanvas, sX, sY);

                    const spriteKey = TILE_ID_MAP[tID];
                    drawPixelTile(spriteKey, sX, sY);

                    const foamCanvas = getContourFoamFrame(spriteKey, frame);
                    if (foamCanvas) ctx2.drawImage(foamCanvas, sX, sY);
                    continue;
                }

                if (BORDER_TILE_IDS.has(tID)) {
                    const cyBelow = Math.floor((l + 1) / 100);
                    const lyBelow = (((l + 1) % 100) + 100) % 100;
                    const belowTile = wCol?.[cyBelow]?.[lyBelow * 100 + lx];

                    if (belowTile === 48) {
                        drawPixelTile('tile_roof', sX, sY);
                    } else {
                        let underlay = 'terrain_dirt';
                        for (let ox = -1; ox <= 1; ox++) {
                            for (let oy = -1; oy <= 1; oy++) {
                                const nTID = getTileSafe(k + ox, l + oy);
                                if (nTID === 208) { underlay = 'terrain_cobble'; ox = 2; break; }
                                if (nTID === 0 || nTID === 17 || SAND_WATER_BORDER_IDS.has(nTID)) {
                                    underlay = 'terrain_sand';
                                }
                            }
                        }
                        drawPixelTile(underlay, sX, sY);
                    }

                    drawPixelTile(TILE_ID_MAP[tID], sX, sY);
                    continue;
                }

                if (tID === 12 || tID === 13) {
                    const key = (rID !== 0)
                        ? (tID === 12 ? 'tile_barn_door_closed' : 'tile_barn_door_open')
                        : 'terrain_bridge';
                    drawPixelTile(key, sX, sY);
                    continue;
                }

                const mappedKey = TILE_ID_MAP[tID];
                if (mappedKey && drawPixelTile(mappedKey, sX, sY)) {
                    if (dmg && dmg.hp < dmg.maxHp) {
                        const crackKey = getCrackSpriteKey(dmg);
                        if (crackKey) drawPixelTile(crackKey, sX, sY);
                        renderQueue.push({
                            kind: 'block_bar',
                            sortY: (l + 1) * 16 + 1,
                            sX, sY, dmg
                        });
                    }
                    continue;
                }

                ctx2.fillStyle = "#333";
                ctx2.fillRect(sX, sY, 16, 16);
            }
        }

        // Ruined & desecrated ground decals beneath destroyed objects / palisades
        destroyedObjects.forEach((ruin) => {
            if (ruin.gx < startX - 2 || ruin.gx > endX + 1 || ruin.gy < startY - 1 || ruin.gy > endY + 2) return;
            const spriteKey = RUIN_SPRITE_MAP[ruin.ruinType] || 'ruin_wood_1x1';
            const baked = getBakedSprite(spriteKey, 0);
            if (!baked) return;

            const rSX = Math.floor(ruin.gx * 16 + viewport.offset[0]);
            const rSY = Math.floor(ruin.gy * 16 + viewport.offset[1]);
            if (ruin.width === 2) {
                ctx2.drawImage(baked.canvas, rSX, rSY - 16);
            } else {
                ctx2.drawImage(baked.canvas, rSX, rSY);
            }
        });

        for (let i = 0; i < grassTufts.length; i++) {
            const tuft = grassTufts[i];
            let sway = getWindSway(tuft.k, tuft.l, now);
            const dx = (tuft.sX + 8) - (viewport.offset[0] + heroCenterX);
            const dy = (tuft.sY + 10) - (viewport.offset[1] + heroCenterY);
            if (Math.abs(dx) < 14 && Math.abs(dy) < 12) {
                const brush = dx >= 0 ? 3 : -3;
                if (Math.abs(brush) > Math.abs(sway)) sway = brush;
            }

            const bakedTuft = getWindSprite('foliage_grass_tuft', sway);
            if (bakedTuft) {
                ctx2.drawImage(
                    bakedTuft.canvas,
                    tuft.sX + 8 - bakedTuft.anchorX,
                    tuft.sY + 8 - bakedTuft.anchorY
                );
            }
        }
    } else {
        ctx2.fillStyle = "#2d232e";
        ctx2.fillRect(0, 0, w, h);

        for (let k = startX; k <= endX; k++) {
            const cx = Math.floor(k / 100);
            const lx = ((k % 100) + 100) % 100;
            const sX = Math.floor((k * 16) + viewport.offset[0]);
            const wCol = worldMatrix[cx];
            const rCol = roomMatrix[cx];

            for (let l = startY; l <= endY; l++) {
                const cy = Math.floor(l / 100);
                const wChunk = wCol?.[cy];
                if (!wChunk) continue;

                const ly = ((l % 100) + 100) % 100;
                const idx = (ly * 100) + lx;
                const rID = rCol?.[cy]?.[idx] || 0;
                const meta = roomMetadata[hHouseId];

                let isInsideCellarTop = false;
                if (rID === 0 && wChunk[idx] === 367) {
                    const lyBelow = (ly + 1) % 100;
                    const idxBelow = (lyBelow * 100) + lx;
                    const rIDBelow = rCol?.[cy]?.[idxBelow] || 0;
                    if (rIDBelow === hHouseId && hHouseId !== 0) isInsideCellarTop = true;
                }

                const isCellarWall = (meta && meta.type === 'CELLAR' && l - meta.frontY === -2 && k >= meta.frontX && k < meta.frontX + 3);

                if (rID === hHouseId || isInsideCellarTop || isCellarWall) {
                    const sY = Math.floor((l * 16) + viewport.offset[1]);
                    const dmg = (meta && meta.type === 'MODULAR_HOUSE' && rID === hHouseId)
                        ? houseBlockDamage.get(`${k}_${l}`)
                        : null;
                    let base = 42;

                    if (meta && meta.type === 'MODULAR_HOUSE') {
                        if (dmg?.broken) {
                            base = 42;
                        } else {
                            const cyAbove = Math.floor((l - 1) / 100);
                            const lyAbove = (((l - 1) % 100) + 100) % 100;
                            const rIDAbove = rCol?.[cyAbove]?.[(lyAbove * 100) + lx] || 0;
                            base = (rIDAbove !== hHouseId) ? 41 : 42;
                        }
                    } else if (meta && meta.type === 'LARGE_BARN') {
                        const ox = k - meta.frontX;
                        const oy = l - meta.frontY;
                        if (hero.floor === 1) {
                            if (oy <= -6) base = 27; else if (oy === -5) base = 41;
                        } else {
                            if ((ox !== 2 && ox !== 3) || oy === 0 || oy === -1) base = 27; else if (oy === -7) base = 41;
                        }
                    } else if (meta && meta.type === 'TWO_STORY') {
                        const oy = l - meta.frontY;
                        if (hero.floor === 1) {
                            if (oy === meta.maxOffset) base = 27; else if (oy === meta.maxOffset + 1) base = 41;
                        } else {
                            if (oy === 0) base = 27; else if (oy === meta.maxOffset) base = 41;
                        }
                    } else if (meta && meta.type === 'CELLAR') {
                        const oy = l - meta.frontY;
                        base = (oy === -2) ? 41 : 42;
                    } else {
                        if (isInsideCellarTop) {
                            base = 41;
                        } else {
                            const lyAbove = (ly - 1 + 100) % 100;
                            const idxAbove = (lyAbove * 100) + lx;
                            if (wChunk[idxAbove] === 367) base = 42;
                            else if (ly > 0 && rCol[cy][idx - 100] !== rID) base = 41;
                        }
                    }

                    const baseKey = TILE_ID_MAP[base] || 'tile_wood_floor';
                    drawPixelTile(baseKey, sX, sY);

                    // Draw door threshold inside modular houses so exits remain visible
                    if (!dmg?.broken && meta && meta.type === 'MODULAR_HOUSE' && rID === hHouseId && (wChunk[idx] === 35 || wChunk[idx] === 49)) {
                        ctx2.save();
                        ctx2.globalAlpha = 0.75;
                        drawPixelTile(wChunk[idx] === 35 ? 'tile_door_open' : 'tile_door_closed', sX, sY);
                        ctx2.restore();
                    }

                    if (dmg?.broken) {
                        drawPixelTile('overlay_breach_interior', sX, sY);
                    } else if (dmg && dmg.hp < dmg.maxHp) {
                        const crackKey = getCrackSpriteKey(dmg);
                        if (crackKey) drawPixelTile(crackKey, sX, sY);
                        renderQueue.push({
                            kind: 'block_bar',
                            sortY: (l + 1) * 16 + 1,
                            sX, sY, dmg
                        });
                    }

                    if (rID === hHouseId) {
                        const obj = getObjectAt(k, l);
                        if (obj) {
                            if (obj.type === 'INT_WALL') {
                                drawPixelTile('tile_interior_wall', sX, sY);
                            } else if (PROP_KEY_MAP[obj.type]) {
                                renderQueue.push({
                                    kind: 'prop',
                                    sortY: (l + 1) * 16,
                                    k, l, sX, sY, obj
                                });
                            }
                        }
                    }
                }
            }
        }
    }

    return renderQueue;
}

function renderStackedProp(item, now) {
    const { obj, k, l, sX: rawSX, sY } = item;
    const flashUntil = objectHitFlash.get(`${k}_${l}`) || 0;
    const shakeX = (flashUntil > now) ? (Math.sin(now * 0.15) >= 0 ? 1 : -1) : 0;
    const sX = rawSX + shakeX;

    if (obj.type === 'FOREST_TREE') {
        const sway = getWindSway(k, l, now);
        const bakedTree = getWindSprite('prop_tree', sway);
        if (bakedTree) {
            ctx2.drawImage(
                bakedTree.canvas,
                sX + 16 - bakedTree.anchorX,
                sY + 4 - bakedTree.anchorY
            );
        }
        return;
    }

    if (obj.type === 'TREE_STUMP') {
        const baked = getBakedSprite('prop_tree_stump', 0);
        if (baked) {
            ctx2.drawImage(
                baked.canvas,
                sX + 16 - baked.anchorX,
                sY + 4 - baked.anchorY
            );
        }
        return;
    }

    if (obj.type === 'WELL_OBJECT') {
        const baked = getBakedSprite('prop_well', 0);
        if (baked) {
            ctx2.drawImage(
                baked.canvas,
                sX + 8 - (baked.anchorX / 2),
                sY - 24 - (baked.anchorY / 2)
            );
        }
        drawObjectCracks(k, l, sX, sY, true);
        return;
    }

    if (obj.type === 'OUTPOST') {
        const baked = getBakedSprite('prop_outpost', 0);
        if (baked) {
            ctx2.drawImage(
                baked.canvas,
                sX + 16 - baked.anchorX,
                sY - baked.anchorY
            );
        }
        drawObjectCracks(k, l, sX, sY, true);
        return;
    }

    if (obj.type === 'CAMPFIRE') {
        const glow = getCampfireGlow(k, l, now);
        const cx = sX + 8;
        const cy = sY + 8;
        const radius = Math.floor(14 + glow.intensity * 6 + glow.windNorm * 6);
        const alpha = Math.min(0.45, 0.16 + glow.intensity * 0.14 + glow.windNorm * 0.14);

        const grad = ctx2.createRadialGradient(cx, cy, 2, cx, cy, radius);
        grad.addColorStop(0, `rgba(255, 190, 60, ${alpha.toFixed(2)})`);
        grad.addColorStop(0.55, `rgba(255, 100, 20, ${(alpha * 0.5).toFixed(2)})`);
        grad.addColorStop(1, 'rgba(255, 80, 0, 0)');
        ctx2.fillStyle = grad;
        ctx2.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

        const baked = getBakedSprite('prop_campfire', 0);
        if (baked) {
            ctx2.drawImage(
                baked.canvas,
                sX + 8 - baked.anchorX,
                sY + 8 - baked.anchorY
            );
        }

        renderCampfireFire(ctx2, k, l, sX, sY, now);
        drawObjectCracks(k, l, sX, sY, false);
        return;
    }

    if (obj.type === 'PALISADE_WALL') {
        let key = 'prop_palisade_h';
        if (obj.wallType === 'V') {
            key = 'prop_palisade_v';
        } else if (obj.wallType === 'C') {
            const isPalisade = (gx, gy) => {
                const n = getObjectAt(gx, gy);
                return n && (n.type === 'PALISADE_WALL' || n.type === 'PALISADE_GATE');
            };
            const hasN = isPalisade(k, l - 1);
            const hasS = isPalisade(k, l + 1);
            const hasW = isPalisade(k - 1, l);
            const hasE = isPalisade(k + 1, l);

            if (hasE && hasS && !hasW && !hasN) key = 'prop_palisade_c_nw';
            else if (hasW && hasS && !hasE && !hasN) key = 'prop_palisade_c_ne';
            else if (hasE && hasN && !hasW && !hasS) key = 'prop_palisade_c_sw';
            else if (hasW && hasN && !hasE && !hasS) key = 'prop_palisade_c_se';
            else if (hasW && hasE) key = 'prop_palisade_c_we';
            else if (hasN && hasS) key = 'prop_palisade_c_ns';
            else key = 'prop_palisade_c';
        }

        const baked = getBakedSprite(key, 0);
        if (baked) {
            ctx2.drawImage(
                baked.canvas,
                sX + 8 - baked.anchorX,
                sY + 8 - baked.anchorY
            );
        }
        drawObjectCracks(k, l, sX, sY, false);
        return;
    }

    if (obj.type === 'PALISADE_GATE') {
        const key = obj.open ? 'prop_palisade_gate_open' : 'prop_palisade_gate_closed';
        const baked = getBakedSprite(key, 0);
        if (baked) {
            ctx2.drawImage(
                baked.canvas,
                sX + 8 - baked.anchorX,
                sY + 8 - baked.anchorY
            );
        }
        drawObjectCracks(k, l, sX, sY, false);
        return;
    }

    if (obj.type === 'RANCH_FENCE') {
        let key = 'prop_fence_h';
        let angle = 0;
        if (obj.fenceType === 'V') key = 'prop_fence_v';
        else if (obj.fenceType === 'C') key = 'prop_fence_c';
        else if (obj.fenceType === 'G') {
            key = 'prop_fence_gate';
            if (obj.open) angle = 90;
        }
        const baked = getBakedSprite(key, angle);
        if (baked) {
            const openShift = (obj.fenceType === 'G' && obj.open) ? -6 : 0;
            ctx2.drawImage(
                baked.canvas,
                sX + 8 - baked.anchorX + openShift,
                sY + 8 - baked.anchorY
            );
        }
        return;
    }

    const key = PROP_KEY_MAP[obj.type];
    if (key) {
        const baked = getBakedSprite(key, 0);
        if (baked) {
            ctx2.fillStyle = "rgba(0, 0, 0, 0.25)";
            ctx2.fillRect(sX + 2, sY + 11, 12, 3);
            ctx2.drawImage(
                baked.canvas,
                sX + 8 - baked.anchorX,
                sY + 8 - baked.anchorY
            );
        }
        drawObjectCracks(k, l, sX, sY, false);
    }
}

function getCharacterRenderSpec(entity, isLocal) {
    if (entity.type === 'hobbit') {
        return {
            prefix: 'char_hobbit',
            feetY: 13,
            torsoY: 11,
            headY: 7 // 2px lower than human because hobbit torso is 4 layers instead of 6
        };
    }

    return {
        prefix: isLocal ? 'char_hero' : 'char_remote',
        feetY: 13,
        torsoY: 11,
        headY: 5
    };
}

// In src/renderer.js -> replace renderStackedCharacter(entity, isLocal, now)
function renderStackedCharacter(entity, isLocal, now) {
    const pose = getCharacterPose(entity, now);
    const spec = getCharacterRenderSpec(entity, isLocal);

    const drawZ = entity.z || 0;
    const drawX = Math.floor(entity.x + viewport.offset[0] + pose.lungeX);
    const drawY = Math.floor(entity.y - drawZ + viewport.offset[1] + pose.lungeY);

    if (entity.isOffline) ctx2.globalAlpha = 0.5;

    const crouchZ = Math.round(pose.crouchZ || 0);
    const radFwd = ((pose.baseAngle + 90) * Math.PI) / 180;
    const leanX = Math.round(Math.cos(radFwd) * (pose.leanForward || 0));
    const leanY = Math.round(Math.sin(radFwd) * (pose.leanForward || 0));

    // Held weapon depth check using 3D hand socket rotation
    const wpn = entity.equipment ? entity.equipment.mainHand : null;
    const bodyAngle = pose.baseAngle;
    const rad = (bodyAngle * Math.PI) / 180;
    // In src/renderer.js -> inside renderStackedCharacter(...)
    const localHandX = entity.type === 'hobbit' ? -4 : -5;
    const localHandY = 2 + (pose.armSwing || 0) + (pose.handForward || 0);
    const rotHandX = localHandX * Math.cos(rad) - localHandY * Math.sin(rad);
    const rotHandY = localHandX * Math.sin(rad) + localHandY * Math.cos(rad);
    const isWeaponBehind = rotHandY < 0;

    const drawHeldWeapon = () => {
        if (!wpn) return;
        const spriteKey = wpn.spriteKey || wpn.seedType;
        const bakedWpn = spriteKey ? getBakedSprite(spriteKey, 0) : null;
        if (!bakedWpn) return;

        ctx2.save();
        ctx2.translate(
            drawX + 8 + Math.round(rotHandX + leanX * 0.5),
            drawY + spec.torsoY + crouchZ - pose.walkBobZ + Math.round(rotHandY * 0.35 + leanY * 0.5)
        );
        ctx2.rotate(((bodyAngle + 150 + pose.weaponSweep + (pose.armSwing || 0) * 8) * Math.PI) / 180);

        const drawSize = wpn.drawSize || 14;
        const scale = drawSize / 16.0;
        ctx2.scale(scale, scale);

        const hiltX = wpn.hilt ? wpn.hilt.x : bakedWpn.anchorX;
        const hiltY = wpn.hilt ? wpn.hilt.y : bakedWpn.anchorY;
        ctx2.drawImage(bakedWpn.canvas, -hiltX, -hiltY);
        ctx2.restore();
    };

    if (isWeaponBehind) drawHeldWeapon();

    // 1. Feet (kneeling or walking stride)
    const feetKey = pose.isRepairing
        ? `${spec.prefix}_feet_kneel`
        : `${spec.prefix}_feet_${pose.stride}`;
    const feet = getBakedSprite(feetKey, bodyAngle)
        || getBakedSprite(`${spec.prefix}_feet_${pose.stride}`, bodyAngle);
    if (feet) {
        ctx2.drawImage(feet.canvas, drawX + 8 - feet.anchorX, drawY + spec.feetY - feet.anchorY);
    }

    // 2. Torso + Swinging Arms (lowered and leaned slightly forward when kneeling)
    const torsoAngle = ((bodyAngle + pose.torsoTwist) % 360 + 360) % 360;
    const torsoKey = pose.isRepairing
        ? `${spec.prefix}_torso_kneel`
        : `${spec.prefix}_torso_${pose.stride}`;
    const torso = getBakedSprite(torsoKey, torsoAngle)
        || getBakedSprite(`${spec.prefix}_torso_${pose.stride}`, torsoAngle);
    if (torso) {
        ctx2.drawImage(
            torso.canvas,
            drawX + 8 + Math.round(leanX * 0.5) - torso.anchorX,
            drawY + spec.torsoY + crouchZ - pose.walkBobZ + Math.round(leanY * 0.5) - torso.anchorY
        );
    }

    // 3. Head + Face (hunched/lowered with crouch)
    const head = getBakedSprite(`${spec.prefix}_head`, bodyAngle);
    if (head) {
        ctx2.drawImage(
            head.canvas,
            drawX + 8 + leanX - head.anchorX,
            drawY + spec.headY + crouchZ - pose.walkBobZ + leanY - head.anchorY
        );
    }

    if (!isWeaponBehind) drawHeldWeapon();

    // Slash arc effect on impact
    if (entity.attackTimer < 0) {
        ctx2.strokeStyle = "rgba(255, 255, 255, 0.85)";
        ctx2.lineWidth = 2;
        ctx2.beginPath();
        const swooshX = drawX + 8;
        const swooshY = drawY + 8;
        const r = 10;
        if (pose.dir.includes('North')) ctx2.arc(swooshX, swooshY - 6, r, Math.PI, 0);
        else if (pose.dir.includes('South')) ctx2.arc(swooshX, swooshY + 6, r, 0, Math.PI);
        else if (pose.dir.includes('East')) ctx2.arc(swooshX + 6, swooshY, r, -Math.PI / 2, Math.PI / 2);
        else if (pose.dir.includes('West')) ctx2.arc(swooshX - 6, swooshY, r, Math.PI / 2, -Math.PI / 2);
        ctx2.stroke();
    }

    ctx2.globalAlpha = 1.0;
}

function renderWildlife(entity) {
    const dir = entity.dir || 'East';
    if (dir.includes('West')) entity._facingLeft = true;
    else if (dir.includes('East')) entity._facingLeft = false;

    const isLeft = !!entity._facingLeft;
    const isStep = entity.isMoving && (entity.animFrame % 2 === 1);

    const spriteKey = isLeft
        ? (isStep ? 'squirrel_left_move' : 'squirrel_left_idle')
        : (isStep ? 'squirrel_right_move' : 'squirrel_right_idle');

    const baked = getBakedSprite(spriteKey, 0);
    if (!baked) return;

    const drawX = Math.floor(entity.x + viewport.offset[0]);
    const drawY = Math.floor(entity.y + viewport.offset[1]);

    ctx2.fillStyle = "rgba(0, 0, 0, 0.25)";
    ctx2.fillRect(drawX + 6, drawY + 10, 4, 1);

    ctx2.drawImage(
        baked.canvas,
        drawX + 8 - baked.anchorX,
        drawY + 8 - baked.anchorY
    );
}

export function drawStackedWorld(renderQueue, remotePlayersData, roomMatrix, worldMatrix) {
    const w = canvas2.width;
    const h = canvas2.height;
    const now = performance.now();

    // 1. Add visible dropped items to queue
    if (droppedItems && droppedItems.size > 0) {
        droppedItems.forEach(({ tx, ty, item }) => {
            if (!item) return;
            const sX = Math.floor(viewport.offset[0] + (tx * 16));
            const sY = Math.floor(viewport.offset[1] + (ty * 16));
            if (sX < -16 || sX > w + 16 || sY < -16 || sY > h + 16) return;
            renderQueue.push({
                kind: 'drop',
                sortY: ty * 16 + 12,
                sX, sY, item
            });
        });
    }

    // 2. Add visible remote players (respecting room occlusion)
    const focus = getFocusCoordinates();
    const hTX = Math.floor((focus.x + 8) / 16);
    const hTY = Math.floor((focus.y + 15) / 16);
    const rCol = roomMatrix[Math.floor(hTX / 100)]?.[Math.floor(hTY / 100)];
    const heroHouseId = rCol ? rCol[((hTY % 100 + 100) % 100 * 100) + ((hTX % 100 + 100) % 100)] : 0;

    const visibleRemotes = [];
    remotePlayersData.forEach(p => {
        const pTX = Math.floor((p.x + 8) / 16);
        const pTY = Math.floor((p.y + 8) / 16);
        const pCol = roomMatrix[Math.floor(pTX / 100)]?.[Math.floor(pTY / 100)];
        const wCol = worldMatrix?.[Math.floor(pTX / 100)]?.[Math.floor(pTY / 100)] || null;

        const localIdx = (((pTY % 100 + 100) % 100) * 100) + ((pTX % 100 + 100) % 100);
        let pRoomId = pCol ? pCol[localIdx] : 0;
        const currentTileID = wCol ? wCol[localIdx] : 0;
        const pMeta = roomMetadata[pRoomId];

        if ((!pMeta || pMeta.type !== 'MODULAR_HOUSE') && [40, 48, 50, 52, 1, 3, 5, 27, 46, 47].includes(currentTileID)) {
            pRoomId = 0;
        }

        if (heroHouseId !== 0 && heroHouseId !== 9999) {
            if (pRoomId !== heroHouseId) return;
        } else {
            if (pRoomId !== 0 && pRoomId !== 9999) return;
        }

        const sx = Math.floor(p.x + viewport.offset[0]);
        const sy = Math.floor(p.y + viewport.offset[1]);
        if (sx < -32 || sx > w + 32 || sy < -32 || sy > h + 32) return;

        const remoteSortY = (p.z || 0) > 0 && p.outpostGY !== undefined
            ? (p.outpostGY + 1) * 16 + 0.5
            : p.y + 15;

        visibleRemotes.push(p);
        renderQueue.push({
            kind: 'remote',
            sortY: remoteSortY,
            entity: p
        });
    });

    // 2b. Add visible outdoor wildlife (squirrels) & room-aware hobbit raiders
    const visibleHobbits = [];
    wildlifeEntities.forEach(creature => {
        const isHobbit = creature.type === 'hobbit';
        if (isHobbit) {
            const cTX = Math.floor((creature.x + 8) / 16);
            const cTY = Math.floor((creature.y + 15) / 16);
            const cCol = roomMatrix[Math.floor(cTX / 100)]?.[Math.floor(cTY / 100)];
            const wCol = worldMatrix?.[Math.floor(cTX / 100)]?.[Math.floor(cTY / 100)] || null;
            const localIdx = (((cTY % 100 + 100) % 100) * 100) + ((cTX % 100 + 100) % 100);
            let cRoomId = cCol ? cCol[localIdx] : 0;
            const currentTileID = wCol ? wCol[localIdx] : 0;
            const cMeta = roomMetadata[cRoomId];

            if ((!cMeta || cMeta.type !== 'MODULAR_HOUSE') && [40, 48, 50, 52, 1, 3, 5, 27, 46, 47].includes(currentTileID)) {
                cRoomId = 0;
            }

            const onBreach = !!houseBlockDamage.get(`${cTX}_${cTY}`)?.broken;
            if (heroHouseId !== 0 && heroHouseId !== 9999) {
                if (cRoomId !== heroHouseId) return;
            } else {
                if (cRoomId !== 0 && cRoomId !== 9999 && !onBreach) return;
            }
        } else if (heroHouseId !== 0 && heroHouseId !== 9999) {
            return;
        }

        const sx = Math.floor(creature.x + viewport.offset[0]);
        const sy = Math.floor(creature.y + viewport.offset[1]);
        const margin = isHobbit ? 32 : 16;
        if (sx < -margin || sx > w + margin || sy < -margin || sy > h + margin) return;

        if (isHobbit) visibleHobbits.push(creature);
        renderQueue.push({
            kind: isHobbit ? 'hobbit' : 'wildlife',
            sortY: isHobbit ? creature.y + 15 : creature.y + 10,
            entity: creature
        });
    });

    // 3. Add local hero
    const heroSortY = (hero.z || 0) > 0 && hero.outpostGY !== undefined
        ? (hero.outpostGY + 1) * 16 + 0.5
        : hero.y + 15;
    renderQueue.push({
        kind: 'hero',
        sortY: heroSortY,
        entity: hero
    });

    // 4. Add active 2.5D particles
    const particles = getActiveParticles();
    for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        renderQueue.push({
            kind: 'particle',
            sortY: p.y,
            particle: p
        });
    }

    // 5. Y-Sort back-to-front (Painter's Algorithm)
    renderQueue.sort((a, b) => a.sortY - b.sortY);

    // 6. Draw everything in depth order
    const blockBars = [];
    for (let i = 0; i < renderQueue.length; i++) {
        const item = renderQueue[i];

        if (item.kind === 'block_bar') {
            blockBars.push(item);
        } else if (item.kind === 'prop') {
            renderStackedProp(item, now);
        } else if (item.kind === 'blueprint') {
            const flashUntil = objectHitFlash.get(`${item.k}_${item.l}`) || 0;
            const shakeX = (flashUntil > now) ? (Math.sin(now * 0.15) >= 0 ? 1 : -1) : 0;
            const bSX = item.sX + shakeX;

            const key = item.block.type === 'door'
                ? 'prop_wood_door'
                : item.block.type === 'chopping_block'
                    ? 'prop_wood_chopping_block'
                    : 'prop_wood_wall';
            const baked = getBakedSprite(key, 0);
            if (baked) {
                ctx2.fillStyle = "rgba(0, 0, 0, 0.25)";
                ctx2.fillRect(bSX + 1, item.sY + 12, 14, 3);
                ctx2.drawImage(baked.canvas, bSX + 8 - baked.anchorX, item.sY + 8 - baked.anchorY);
            }
            drawObjectCracks(item.k, item.l, bSX, item.sY, false);
        } else if (item.kind === 'drop') {
            const spriteKey = item.item.spriteKey || item.item.seedType;
            const baked = spriteKey ? getBakedSprite(spriteKey, 0) : null;
            if (baked) {
                ctx2.fillStyle = "rgba(0, 0, 0, 0.35)";
                ctx2.fillRect(item.sX + 4, item.sY + 11, 8, 2);
                ctx2.drawImage(baked.canvas, item.sX + 8 - baked.anchorX, item.sY + 8 - baked.anchorY);
            }
        } else if (item.kind === 'wildlife') {
            renderWildlife(item.entity);
        } else if (item.kind === 'hobbit') {
            renderStackedCharacter(item.entity, false, now);
        } else if (item.kind === 'remote') {
            renderStackedCharacter(item.entity, false, now);
        } else if (item.kind === 'hero') {
            renderStackedCharacter(item.entity, true, now);
        } else if (item.kind === 'particle') {
            const p = item.particle;
            const px = Math.floor(p.x + viewport.offset[0]);
            const py = Math.floor(p.y + viewport.offset[1]);
            ctx2.fillStyle = "rgba(0,0,0,0.25)";
            ctx2.fillRect(px, py, p.size, 1);
            ctx2.fillStyle = p.color;
            ctx2.fillRect(px, Math.floor(py - p.z), p.size, p.size);
        }
    }

    // 7. Post-world overlays (unit plates & RimWorld-style block/object damage bars)
    for (let i = 0; i < visibleRemotes.length; i++) {
        const p = visibleRemotes[i];
        const isTargeted = (hero.target && hero.target.id === p.id);
        const displayName = p.wallet ? p.wallet : p.id.substring(0, 6);
        drawUnitPlate(ctx2, p, {
            name: displayName,
            hp: p.hp || 100,
            maxHp: p.maxHp || 100,
            energy: p.energy !== undefined ? p.energy : 100,
            maxEnergy: 100,
            isTargeted,
            hpColor: "#e74c3c"
        });
    }

    for (let i = 0; i < visibleHobbits.length; i++) {
        const hob = visibleHobbits[i];
        const isTargeted = (hero.target && hero.target.id === hob.id);
        drawUnitPlate(ctx2, hob, {
            name: hob.name || "Hobbit",
            hp: hob.hp,
            maxHp: hob.maxHp || 40,
            isTargeted,
            hpColor: hob.isFriendly ? "#2ecc71" : "#e74c3c"
        });
    }

    for (let i = 0; i < blockBars.length; i++) {
        const bar = blockBars[i];
        drawBlockDamageBar(ctx2, bar.sX, bar.sY, bar.dmg);
    }

    // 8. Placement ghost preview when holding a wall, door, or chopping block
    const held = hero.equipment?.mainHand;
    if (held && held.isBuildable && hero.hp > 0) {
        const { tx, ty } = getFacingTile(hero);
        const sX = Math.floor(viewport.offset[0] + tx * 16);
        const sY = Math.floor(viewport.offset[1] + ty * 16);

        const cx = Math.floor(tx / 100);
        const cy = Math.floor(ty / 100);
        const lx = ((tx % 100) + 100) % 100;
        const ly = ((ty % 100) + 100) % 100;
        const tID = worldMatrix?.[cx]?.[cy]?.[ly * 100 + lx];
        const rID = roomMatrix?.[cx]?.[cy]?.[ly * 100 + lx] || 0;
        const leftObj = getObjectAt(tx - 1, ty);
        const blockedByLeftTrunk = leftObj && (leftObj.type === 'FOREST_TREE' || leftObj.type === 'TREE_STUMP');

        const isValid =
            tID !== undefined &&
            tID !== 17 &&
            rID === 0 &&
            !placedBlocks.has(`${tx}_${ty}`) &&
            !getObjectAt(tx, ty) &&
            !getObjectFootprintAt(tx, ty) &&
            !blockedByLeftTrunk;

        ctx2.save();
        ctx2.fillStyle = isValid ? "rgba(46, 204, 113, 0.35)" : "rgba(231, 76, 60, 0.35)";
        ctx2.fillRect(sX, sY, 16, 16);
        ctx2.strokeStyle = isValid ? "#2ecc71" : "#e74c3c";
        ctx2.lineWidth = 1;
        ctx2.strokeRect(sX + 0.5, sY + 0.5, 15, 15);
        ctx2.restore();
    }
}

export function drawUnitPlate(ctx, entity, options = {}) {
    const {
        name = "Player",
        hp = 100,
        maxHp = 100,
        energy = null,
        maxEnergy = 100,
        isTargeted = false,
        hpColor = "#2ecc71"
    } = options;

    const screenX = Math.floor(entity.x) + viewport.offset[0] + 8;
    const screenY = Math.floor(entity.y - (entity.z || 0)) + viewport.offset[1];

    const barW = 24;
    const barH = 3.0;
    const startX = screenX - Math.floor(barW / 2);
    const startY = screenY - 8;

    if (isTargeted) {
        ctx.font = '6px "Press Start 2P"';
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = "#000000";
        ctx.fillText(name, screenX + 1, startY - 4);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(name, screenX, startY - 5);
    }

    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#555555";
    ctx.fillRect(startX - 1, startY - 1, barW + 2, barH + 2);
    ctx.fillStyle = "#111111";
    ctx.fillRect(startX, startY, barW, barH);

    const hpRatio = Math.max(0, Math.min(1.0, hp / (maxHp || 100)));
    ctx.fillStyle = hpColor;
    ctx.fillRect(startX, startY, Math.floor(barW * hpRatio), barH);

    if (energy !== null && energy !== undefined) {
        const energyY = startY + barH + 1.5;
        const energyH = 1.8;

        ctx.fillStyle = "#555555";
        ctx.fillRect(startX - 1, energyY - 0.5, barW + 2, energyH + 1);
        ctx.fillStyle = "#111111";
        ctx.fillRect(startX, energyY, barW, energyH);

        const energyRatio = Math.max(0, Math.min(1.0, energy / (maxEnergy || 100)));
        ctx.fillStyle = "#f4b41b";
        ctx.fillRect(startX, energyY, Math.floor(barW * energyRatio), energyH);
    }
}

export function drawTargetCircle(ctx2, target) {
    if (!target || target.hp <= 0) return;

    const screenX = viewport.offset[0] + target.x + 8;
    const screenY = viewport.offset[1] + target.y - (target.z || 0) + 8;
    const isSmallCritter = target.isWildlife && target.type !== 'hobbit';
    const baseRadius = isSmallCritter ? 7 : 11;
    const radius = baseRadius + Math.sin(Date.now() / 150) * (isSmallCritter ? 1.5 : 2);

    ctx2.strokeStyle = "rgba(255, 0, 0, 0.8)";
    ctx2.lineWidth = isSmallCritter ? 1 : 2;
    ctx2.beginPath();
    ctx2.arc(screenX, screenY, radius, 0, Math.PI * 2);
    ctx2.stroke();
}

export function drawWorkingIndicator(ctx2, workingObj) {
    if (!workingObj) return;

    const screenX = viewport.offset[0] + (workingObj.tx * 16) + 8;
    const screenY = viewport.offset[1] + (workingObj.ty * 16) + 8;
    const radius = 12 + Math.sin(Date.now() / 100) * 2;

    ctx2.strokeStyle = "rgba(255, 50, 50, 0.9)";
    ctx2.fillStyle = "rgba(255, 50, 50, 0.3)";
    ctx2.lineWidth = 2;
    ctx2.beginPath();
    ctx2.arc(screenX, screenY, radius, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.stroke();
}

// In src/renderer.js
export function drawRepairIndicator(ctx2, hero) {
    if (!hero.isRepairing || !hero.repairTarget) return;

    const screenX = viewport.offset[0] + (hero.repairTarget.tx * 16) + 8;
    const screenY = viewport.offset[1] + (hero.repairTarget.ty * 16) + 8;
    const radius = 11 + Math.sin(Date.now() / 100) * 1.5;

    ctx2.strokeStyle = "rgba(46, 204, 113, 0.95)";
    ctx2.fillStyle = "rgba(46, 204, 113, 0.22)";
    ctx2.lineWidth = 1.5;
    ctx2.beginPath();
    ctx2.arc(screenX, screenY, radius, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.stroke();

    // Small repair channel bar above target
    const barW = 14;
    const barH = 2;
    const barX = Math.floor(screenX - barW / 2);
    const barY = Math.floor(screenY - 14);
    const pct = Math.max(0, Math.min(1, (hero.repairTimer || 0) / (hero.repairDuration || 1.0)));

    ctx2.fillStyle = "#111111";
    ctx2.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
    ctx2.fillStyle = "#2ecc71";
    ctx2.fillRect(barX, barY, Math.floor(barW * pct), barH);
}

export function drawHeroRange(ctx2, hero) {
    if (!inputState.mainBtn && !hero.isAttacking) return;

    const screenX = viewport.offset[0] + hero.x + 8;
    const screenY = viewport.offset[1] + hero.y - (hero.z || 0) + 8;
    const range = hero.attackRange || 24;

    ctx2.beginPath();
    ctx2.arc(screenX, screenY, range, 0, Math.PI * 2);

    if (hero.target) {
        ctx2.fillStyle = "rgba(0, 150, 255, 0.15)";
        ctx2.strokeStyle = "rgba(0, 150, 255, 0.5)";
    } else {
        ctx2.fillStyle = "rgba(255, 0, 0, 0.15)";
        ctx2.strokeStyle = "rgba(255, 0, 0, 0.5)";
    }

    ctx2.fill();
    ctx2.lineWidth = 1;
    ctx2.stroke();
}

export function drawHealthBar(ctx, entity, color = "#00FF00") {
    drawUnitPlate(ctx, entity, {
        name: entity.wallet || "Hero",
        hp: entity.hp || 100,
        maxHp: entity.maxHp || 100,
        energy: entity.energy !== undefined ? entity.energy : 100,
        maxEnergy: entity.maxEnergy || 100,
        isTargeted: false,
        hpColor: color
    });
}

export function drawJoystick(ctxUI) {
    if (inputState.inputType === 'keyboard' || !inputState.leftJoystick.active) return;

    const { startX, startY, currX, currY } = inputState.leftJoystick;

    ctxUI.save();
    if (ctxUI.setLineDash) ctxUI.setLineDash([]);

    ctxUI.beginPath();
    ctxUI.arc(startX, startY, 50, 0, Math.PI * 2);
    ctxUI.strokeStyle = "rgba(255, 255, 255, 0.2)";
    ctxUI.lineWidth = 4;
    ctxUI.stroke();

    ctxUI.beginPath();
    ctxUI.arc(currX, currY, 25, 0, Math.PI * 2);
    ctxUI.fillStyle = "rgba(255, 255, 255, 0.4)";
    ctxUI.fill();
    ctxUI.restore();
}

export function drawHUDButton(ctx, x, y, radius, label, icon, isPressed) {
    const size = radius * 2;
    const rectX = x - radius;
    const rectY = y - radius;

    ctx.fillStyle = "#000000";
    ctx.fillRect(rectX, rectY, size, size);

    ctx.fillStyle = isPressed ? "#ffffff" : "#eaddcf";
    ctx.fillRect(rectX + 2, rectY + 2, size - 4, size - 4);

    if (!isPressed) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
        ctx.fillRect(rectX + 2, rectY + 2, size - 4, 2);
        ctx.fillRect(rectX + 2, rectY + 2, 2, size - 4);
    }

    ctx.fillStyle = "#000";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    if (icon) {
        ctx.font = `${radius}px Arial`;
        ctx.fillText(icon, x, y + 1);
    } else {
        ctx.font = '6px "Press Start 2P"';
        ctx.fillText(label, x, y);
    }
}

export function drawActionButtons(ctxUI) {
    if (inputState.inputType === 'keyboard') return;

    const btns = getUIButtons();
    drawHUDButton(ctxUI, btns.MAIN.x,     btns.MAIN.y,     btns.MAIN.r,     "ATK",  "🗡️", inputState.mainBtn);
    drawHUDButton(ctxUI, btns.INTERACT.x, btns.INTERACT.y, btns.INTERACT.r, "USE",  "🖐️", inputState.interact);
    drawHUDButton(ctxUI, btns.WORK.x,     btns.WORK.y,     btns.WORK.r,     "WORK", "🔨", inputState.keyF);
    drawHUDButton(ctxUI, btns.DROP.x,     btns.DROP.y,     btns.DROP.r,     "DROP", "⏬", inputState.drop);
    drawHUDButton(ctxUI, btns.INV.x,      btns.INV.y,      btns.INV.r,      "INV",  "🎒", false);
}

export const mapCanvas = document.createElement('canvas');
const MAP_SCALE = 1;
mapCanvas.width = CONFIG.MAP_SIZE * MAP_SCALE;
mapCanvas.height = CONFIG.MAP_SIZE * MAP_SCALE;
const mapCtx = mapCanvas.getContext('2d');

export function preRenderMinimap(worldMap) {
    const size = CONFIG.MAP_SIZE;
    mapCanvas.width = size * MAP_SCALE;
    mapCanvas.height = size * MAP_SCALE;
    mapCtx.clearRect(0, 0, mapCanvas.width, mapCanvas.height);

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const val = worldMap[y * size + x];

            if (val === 103) mapCtx.fillStyle = "#1b0218";
            else if (val === 102) mapCtx.fillStyle = "#a32192";
            else if (val === 101) mapCtx.fillStyle = "#e74c3c";
            else if (val === 106) mapCtx.fillStyle = "#723d01";
            else if (val === 105) mapCtx.fillStyle = "#f1c40f";
            else if (val === 104 || val === 12) mapCtx.fillStyle = "#1e6b30";
            else if (val >= CONFIG.LAND_THRESHOLD) mapCtx.fillStyle = "#2ecc71";
            else if (val === 11) mapCtx.fillStyle = "#00FFFF";
            else mapCtx.fillStyle = "#3498db";

            mapCtx.fillRect(x, y, 1, 1);
        }
    }

    if (window.geography && window.geography.lakes && window.geography.lakes.length >= 2) {
        const lakes = window.geography.lakes;
        const lakeCenters = lakes.map(lake => {
            let sumX = 0, sumY = 0;
            for (const idx of lake) {
                sumX += idx % size;
                sumY += Math.floor(idx / size);
            }
            return { x: Math.floor(sumX / lake.length), y: Math.floor(sumY / lake.length) };
        });

        mapCtx.strokeStyle = "rgba(255, 255, 255, 0.9)";
        mapCtx.lineWidth = 1;

        for (let i = 0; i < lakeCenters.length; i++) {
            const lakeA = lakeCenters[i];
            let closestLake = null;
            let shortestDist = Infinity;

            for (let j = 0; j < lakeCenters.length; j++) {
                if (i === j) continue;
                const dist = Math.abs(lakeA.x - lakeCenters[j].x) + Math.abs(lakeA.y - lakeCenters[j].y);
                if (dist < shortestDist) {
                    shortestDist = dist;
                    closestLake = lakeCenters[j];
                }
            }

            if (closestLake) {
                mapCtx.beginPath();
                mapCtx.moveTo((lakeA.x * MAP_SCALE) + 0.5, (lakeA.y * MAP_SCALE) + 0.5);
                mapCtx.lineTo((closestLake.x * MAP_SCALE) + 0.5, (closestLake.y * MAP_SCALE) + 0.5);
                mapCtx.stroke();
            }
        }
    }

    console.log("🗺️ Global Minimap baked to buffer!");
}