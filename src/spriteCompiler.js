// src/spriteCompiler.js
import { PALETTES } from '../shared/palettes.js';
import { SPRITE_REGISTRY } from '../shared/sprites/registry.js';

export const MAX_WIND_SWAY = 4;

export const DIRECTION_ANGLES = {
    South:     0,
    SouthWest: 45,
    West:      90,
    NorthWest: 135,
    North:     180,
    NorthEast: 225,
    East:      270,
    SouthEast: 315
};

const compiledSlices = new Map();
const bakedStacks = new Map();
const dataUrlCache = new Map();
const animatedScrollCache = new Map(); // key -> HTMLCanvasElement[]
const windStackCache = new Map();      // `${key}_${sway}` -> baked stack
const contourFoamCache = new Map(); // key -> HTMLCanvasElement[]

function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return { c, ctx };
}

function expandLayers(def) {
    const out = [];
    for (const layer of def.layers || []) {
        if (Array.isArray(layer)) {
            out.push(layer);
        } else if (layer && Array.isArray(layer.rows)) {
            const count = layer.repeat || 1;
            for (let i = 0; i < count; i++) out.push(layer.rows);
        }
    }
    return out;
}

function compileLayerToCanvas(rows, size, palette) {
    const { c, ctx } = makeCanvas(size, size);
    const offsetY = Math.floor((size - rows.length) / 2);

    for (let y = 0; y < rows.length && y + offsetY < size; y++) {
        const row = rows[y];
        const offsetX = Math.floor((size - row.length) / 2);

        for (let x = 0; x < row.length && x + offsetX < size; x++) {
            const ch = row[x];
            const color = palette[ch];
            if (!color) continue;

            ctx.fillStyle = color;
            ctx.fillRect(x + offsetX, y + offsetY, 1, 1);
        }
    }
    return c;
}

function compileScrollFrames(key, def, baseSlice) {
    const { frames = 8, dx = 1, dy = 1 } = def.scrollAnimation;
    const size = def.size || 16;
    const out = [];

    for (let f = 0; f < frames; f++) {
        const { c, ctx } = makeCanvas(size, size);
        const shiftX = ((f * dx) % size + size) % size;
        const shiftY = ((f * dy) % size + size) % size;

        // Tile 2x2 wrap so the ocean/river current loops seamlessly
        for (let ox = -size; ox <= 0; ox += size) {
            for (let oy = -size; oy <= 0; oy += size) {
                ctx.drawImage(baseSlice, shiftX + ox, shiftY + oy);
            }
        }
        out.push(c);
    }

    animatedScrollCache.set(key, out);
}

function compileContourFoamFrames(key, def, rows) {
    const size = def.size || 16;
    const palette = typeof def.palette === 'string' ? PALETTES[def.palette] : def.palette;
    if (!rows || !palette) return;

    const isSand = Array.from({ length: size }, (_, y) =>
        Array.from({ length: size }, (_, x) => Boolean(palette[rows[y]?.[x]]))
    );

    // Distance from curved sand contour:
    //  0 = wet sand lip, 1..3 = surf zone in water
    const distMap = Array.from({ length: size }, () => new Int8Array(size).fill(-1));

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            if (isSand[y][x]) {
                const touchesWater =
                    (y > 0 && !isSand[y - 1][x]) ||
                    (y < size - 1 && !isSand[y + 1][x]) ||
                    (x > 0 && !isSand[y][x - 1]) ||
                    (x < size - 1 && !isSand[y][x + 1]);
                if (touchesWater) distMap[y][x] = 0;
                continue;
            }

            let minDist = 99;
            for (let dy = -3; dy <= 3; dy++) {
                const ny = y + dy;
                if (ny < 0 || ny >= size) continue;
                for (let dx = -3; dx <= 3; dx++) {
                    const nx = x + dx;
                    if (nx < 0 || nx >= size) continue;
                    if (isSand[ny][nx]) {
                        const d = Math.hypot(dx, dy);
                        if (d < minDist) minDist = d;
                    }
                }
            }

            if (minDist <= 1.2) distMap[y][x] = 1;
            else if (minDist <= 2.2) distMap[y][x] = 2;
            else if (minDist <= 3.2) distMap[y][x] = 3;
        }
    }

    const frames = [];
    for (let f = 0; f < 8; f++) {
        const { c, ctx } = makeCanvas(size, size);

        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const d = distMap[y][x];
                if (d < 0) continue;

                // Broken organic froth clusters (mod-4 & mod-8 wrap seamlessly across tiles)
                const clusterA = ((x + y * 2 + f) & 3) !== 0;
                const clusterB = ((x * 3 + y + f * 2) & 3) < 2;
                const bubble = ((x * 5 + y * 3 + f) & 7) < 2;

                if (f >= 2 && f <= 3) {
                    // Wave crest surging onto wet sand lip (d=0) + frothy wash (d=1..2)
                    if (d === 0 && ((x * 2 + y + f) & 3) !== 0) {
                        ctx.fillStyle = 'rgba(242, 252, 255, 0.85)';
                        ctx.fillRect(x, y, 1, 1);
                    } else if (d === 1 && clusterA) {
                        ctx.fillStyle = 'rgba(220, 245, 255, 0.85)';
                        ctx.fillRect(x, y, 1, 1);
                    } else if (d === 2 && clusterB) {
                        ctx.fillStyle = 'rgba(175, 228, 250, 0.50)';
                        ctx.fillRect(x, y, 1, 1);
                    }
                } else if (f >= 4 && f <= 5) {
                    // Receding wash: trailing lacy froth out to d=2..3
                    if (d === 1 && clusterB) {
                        ctx.fillStyle = 'rgba(215, 242, 255, 0.60)';
                        ctx.fillRect(x, y, 1, 1);
                    } else if (d === 2 && clusterA) {
                        ctx.fillStyle = 'rgba(230, 248, 255, 0.65)';
                        ctx.fillRect(x, y, 1, 1);
                    } else if (d === 3 && bubble) {
                        ctx.fillStyle = 'rgba(190, 234, 252, 0.35)';
                        ctx.fillRect(x, y, 1, 1);
                    }
                } else {
                    // Ebbed state: delicate broken foam hugging d=1..2
                    if (d === 1 && clusterB) {
                        ctx.fillStyle = 'rgba(225, 246, 255, 0.65)';
                        ctx.fillRect(x, y, 1, 1);
                    } else if (d === 2 && bubble) {
                        ctx.fillStyle = 'rgba(205, 240, 255, 0.35)';
                        ctx.fillRect(x, y, 1, 1);
                    }
                }
            }
        }

        frames.push(c);
    }

    contourFoamCache.set(key, frames);
}

function compileWindFrames(key, def, slices) {
    const size = def.size || 16;
    const sliceStep = def.sliceStep ?? 1;
    const startZ = def.windStartZ ?? 0;
    const maxZ = Math.max(1, slices.length - 1);
    const padX = MAX_WIND_SWAY + 1;
    const w = size + padX * 2;
    const h = size + Math.ceil(maxZ * sliceStep);

    for (let sway = -MAX_WIND_SWAY; sway <= MAX_WIND_SWAY; sway++) {
        const { c, ctx } = makeCanvas(w, h);
        const baseCenterY = Math.floor(h - size / 2);

        for (let z = 0; z < slices.length; z++) {
            const windRatio = z >= startZ
                ? (z - startZ) / Math.max(1, maxZ - startZ)
                : 0;
            const shiftX = Math.round(sway * windRatio);
            const yPos = Math.round(baseCenterY - z * sliceStep);
            ctx.drawImage(slices[z], padX + shiftX, yPos - Math.floor(size / 2));
        }

        windStackCache.set(`${key}_${sway}`, {
            canvas: c,
            width: w,
            height: h,
            anchorX: Math.floor(w / 2),
            anchorY: baseCenterY
        });
    }
}

export function compileAllSprites() {
    compiledSlices.clear();
    bakedStacks.clear();
    dataUrlCache.clear();
    animatedScrollCache.clear();
    contourFoamCache.clear();
    windStackCache.clear();

    for (const [key, def] of Object.entries(SPRITE_REGISTRY)) {
        const size = def.size || 16;
        const palette = typeof def.palette === 'string' ? PALETTES[def.palette] : def.palette;
        if (!palette) {
            console.warn(`⚠️ Missing palette "${def.palette}" for sprite "${key}"`);
            continue;
        }

        const rawLayers = expandLayers(def);
        const slices = rawLayers.map(rows => compileLayerToCanvas(rows, size, palette));
        compiledSlices.set(key, slices);

        bakeStackForAngle(key, 0);

        if (def.scrollAnimation && slices[0]) {
            compileScrollFrames(key, def, slices[0]);
        }
        if (def.contourFoam && rawLayers[0]) {
            compileContourFoamFrames(key, def, rawLayers[0]);
        }
        if (def.windSway && slices.length > 0) {
            compileWindFrames(key, def, slices);
        }
    }

    console.log(`🎨 Compiled ${compiledSlices.size} pixel-DB sprites.`);
}

export function getContourFoamFrame(key, frameIndex = 0) {
    const frames = contourFoamCache.get(key);
    if (!frames || frames.length === 0) return null;
    return frames[((frameIndex % frames.length) + frames.length) % frames.length];
}

export function bakeStackForAngle(key, angleDeg = 0) {
    const cacheKey = `${key}_${angleDeg}`;
    if (bakedStacks.has(cacheKey)) return bakedStacks.get(cacheKey);

    const def = SPRITE_REGISTRY[key];
    const slices = compiledSlices.get(key);
    if (!def || !slices || slices.length === 0) return null;

    const size = def.size || 16;
    const sliceStep = def.sliceStep ?? 1;
    const isCardinal = (angleDeg % 90 === 0);

    const footprint = isCardinal ? size : Math.ceil(size * 1.5);
    const stackLift = Math.ceil((slices.length - 1) * sliceStep);
    const w = footprint;
    const h = footprint + stackLift;

    const { c, ctx } = makeCanvas(w, h);
    const centerX = Math.floor(w / 2);
    const baseCenterY = Math.floor(h - footprint / 2);
    const rad = (angleDeg * Math.PI) / 180;

    for (let z = 0; z < slices.length; z++) {
        const yPos = Math.round(baseCenterY - z * sliceStep);
        ctx.save();
        ctx.translate(centerX, yPos);
        if (rad !== 0) ctx.rotate(rad);
        ctx.drawImage(slices[z], -Math.floor(size / 2), -Math.floor(size / 2));
        ctx.restore();
    }

    const baked = {
        canvas: c,
        width: w,
        height: h,
        anchorX: centerX,
        anchorY: baseCenterY
    };

    bakedStacks.set(cacheKey, baked);
    return baked;
}

export function getBakedSprite(key, dirOrAngle = 0) {
    const angle = typeof dirOrAngle === 'string'
        ? (DIRECTION_ANGLES[dirOrAngle] ?? 0)
        : dirOrAngle;
    return bakeStackForAngle(key, angle);
}

export function getAnimatedTileFrame(key, frameIndex = 0) {
    const frames = animatedScrollCache.get(key);
    if (!frames || frames.length === 0) return null;
    return frames[((frameIndex % frames.length) + frames.length) % frames.length];
}

export function getWindSprite(key, swayInt = 0) {
    const clamped = Math.max(-MAX_WIND_SWAY, Math.min(MAX_WIND_SWAY, Math.round(swayInt)));
    return windStackCache.get(`${key}_${clamped}`) || windStackCache.get(`${key}_0`) || null;
}

export function getSpriteDataURL(key) {
    if (dataUrlCache.has(key)) return dataUrlCache.get(key);
    const baked = getBakedSprite(key, 0);
    if (!baked) return '';
    const url = baked.canvas.toDataURL();
    dataUrlCache.set(key, url);
    return url;
}

export function getSpriteIconData(key) {
    const baked = getBakedSprite(key, 0);
    if (!baked) return null;
    return {
        url: getSpriteDataURL(key),
        width: baked.width,
        height: baked.height
    };
}