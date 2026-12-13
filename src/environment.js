// src/environment.js
import { MAX_WIND_SWAY } from './spriteCompiler.js';

export function tileHash(gx, gy) {
    let h = Math.imul(gx, 374761393) + Math.imul(gy, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
}

// Reusable wind pattern presets (all durations in seconds)
export const WIND_PATTERNS = {
    // 0 -> flutter(0..1) -> swoosh to 4 -> flutter(3..4) -> slow release back to calm breeze
    HEAVY_GUST: {
        weight: 0.35,
        peak: 4.0,
        flutterInDur: 1.2,
        swooshDur: 0.35,
        peakDur: 1.4,
        releaseDur: 2.5,
        travelSpeed: 28 // tiles per second across the world
    },
    // Soft rolling breeze: calm -> rise to 2 -> flutter(1..2) -> release
    LIGHT_BREEZE: {
        weight: 0.50,
        peak: 2.0,
        flutterInDur: 1.0,
        swooshDur: 0.6,
        peakDur: 1.6,
        releaseDur: 2.0,
        travelSpeed: 18
    },
    // Sudden micro-squall: quick snap to 3..4, quick fade
    SQUALL: {
        weight: 0.15,
        peak: 3.8,
        flutterInDur: 0.4,
        swooshDur: 0.25,
        peakDur: 0.9,
        releaseDur: 1.8,
        travelSpeed: 36
    }
};

let activeGust = null;
let nextGustAtSec = 1.5; // First gust starts 1.5s after boot

// Ocean current integration state
const BASE_OCEAN_SPEED = 4.0; // Matches original timeMs * 0.004
let lastWindMs = null;
let oceanPhase = 0;
let currentOceanSpeed = BASE_OCEAN_SPEED;

function pickRandomPattern() {
    const entries = Object.values(WIND_PATTERNS);
    const total = entries.reduce((sum, p) => sum + p.weight, 0);
    let roll = Math.random() * total;

    for (const p of entries) {
        roll -= p.weight;
        if (roll <= 0) return p;
    }
    return WIND_PATTERNS.HEAVY_GUST;
}

export function triggerWindGust(nowSec, focusTileX, focusTileY, pattern = pickRandomPattern()) {
    // Blow mostly East (+1), occasionally West (-1)
    const dirSign = Math.random() < 0.70 ? 1 : -1;
    const dirX = dirSign;
    const dirY = (Math.random() - 0.5) * 0.4; // slight diagonal sweep

    // Start the wave 30 tiles upwind of the camera center
    const originCoord = (focusTileX * dirX + focusTileY * dirY) - 30;
    const patternDur = pattern.flutterInDur + pattern.swooshDur + pattern.peakDur + pattern.releaseDur;
    const screenSweepSec = 80 / pattern.travelSpeed;

    activeGust = {
        ...pattern,
        startSec: nowSec,
        endSec: nowSec + patternDur + screenSweepSec,
        dirSign,
        dirX,
        dirY,
        originCoord
    };
}

// Slow natural downtime breeze oscillating gently across -1, 0, 1
function getCalmBreezeFloat(gx, gy, nowSec) {
    const seed = (tileHash(gx, gy) & 1023) * 0.013;
    const rolling = Math.sin(nowSec * 1.4 + gx * 0.25 + gy * 0.14);
    const shimmer = Math.sin(nowSec * 2.9 + seed) * 0.45;
    return Math.max(-1, Math.min(1, rolling * 0.75 + shimmer));
}

// Continuous wind value at a tile, blending calm breeze and active gusts
export function getContinuousWind(gx, gy, nowSec) {
    const calm = getCalmBreezeFloat(gx, gy, nowSec);
    if (!activeGust) return calm;

    const g = activeGust;
    const coord = gx * g.dirX + gy * g.dirY;
    const distDownwind = Math.max(0, coord - g.originCoord);
    const age = (nowSec - g.startSec) - (distDownwind / g.travelSpeed);

    if (age <= 0 || age >= g.flutterInDur + g.swooshDur + g.peakDur + g.releaseDur) {
        return calm;
    }

    const seed = (tileHash(gx, gy) & 1023) * 0.013;
    const flutter =
        Math.sin(nowSec * 14.0 + seed) * 0.55 +
        Math.sin(nowSec * 23.0 + seed * 1.7) * 0.45;

    const t1 = g.flutterInDur;
    const t2 = t1 + g.swooshDur;
    const t3 = t2 + g.peakDur;
    const t4 = t3 + g.releaseDur;

    if (age < t1) {
        // 1. Blend smoothly from calm breeze into directional 0..1 pre-gust flutter
        const p = age / t1;
        const gustFlutterIn = ((0.25 + p * 0.30) + flutter * 0.48) * g.dirSign;
        return calm * (1 - p) + gustFlutterIn * p;
    }

    if (age < t2) {
        // 2. Fast swoosh from 1 up to peak (e.g. 4)
        const p = (age - t1) / g.swooshDur;
        const eased = 1 - Math.pow(1 - p, 2);
        return (1.0 + (g.peak - 1.0) * eased) * g.dirSign;
    }

    if (age < t3) {
        // 3. Peak flutter between (peak - 1) and peak (e.g. 3 <-> 4)
        return ((g.peak - 0.4) + flutter * 0.5) * g.dirSign;
    }

    // 4. Slow ease-out release, blending back into calm breeze near the end
    const p = (age - t3) / g.releaseDur;
    const decay = g.peak * Math.pow(1 - p, 1.6);
    const gustRelease = (decay + flutter * 0.35 * (1 - p)) * g.dirSign;
    const calmBlend = p > 0.6 ? (p - 0.6) / 0.4 : 0;
    return gustRelease * (1 - calmBlend) + calm * calmBlend;
}

// Smooth macro gust strength at the camera center (for ocean current inertia)
function getCameraWindForOcean(focusTileX, focusTileY, nowSec) {
    if (!activeGust) return 0;

    const g = activeGust;
    const coord = focusTileX * g.dirX + focusTileY * g.dirY;
    const distDownwind = Math.max(0, coord - g.originCoord);
    const age = (nowSec - g.startSec) - (distDownwind / g.travelSpeed);

    const t1 = g.flutterInDur;
    const t2 = t1 + g.swooshDur;
    const t3 = t2 + g.peakDur;
    const t4 = t3 + g.releaseDur;

    if (age <= 0 || age >= t4) return 0;
    if (age < t1) return (age / t1) * 0.8 * g.dirSign;
    if (age < t2) {
        const p = (age - t1) / g.swooshDur;
        return (1.0 + (g.peak - 1.0) * (1 - Math.pow(1 - p, 2))) * g.dirSign;
    }
    if (age < t3) return (g.peak - 0.3) * g.dirSign;

    const p = (age - t3) / g.releaseDur;
    return g.peak * Math.pow(1 - p, 1.6) * g.dirSign;
}

// Call once per frame from game.js inside update()
export function updateWind(nowMs, focusPxX, focusPxY) {
    const dt = lastWindMs === null ? 0 : Math.min(0.1, Math.max(0, (nowMs - lastWindMs) * 0.001));
    lastWindMs = nowMs;

    const nowSec = nowMs * 0.001;
    const focusTileX = Math.floor(focusPxX / 16);
    const focusTileY = Math.floor(focusPxY / 16);

    if (activeGust && nowSec >= activeGust.endSec) {
        activeGust = null;
        // Calm downtime of 3 to 7 seconds before the next large gust
        nextGustAtSec = nowSec + 3 + Math.random() * 4;
    }

    if (!activeGust && nowSec >= nextGustAtSec) {
        triggerWindGust(nowSec, focusTileX, focusTileY);
    }

    // Drive ocean current speed from regional wind (+ accelerates right, - slows down)
    const macroWind = getCameraWindForOcean(focusTileX, focusTileY, nowSec);
    const targetOceanSpeed = macroWind >= 0
        ? BASE_OCEAN_SPEED + macroWind * 2.0
        : Math.max(0.5, BASE_OCEAN_SPEED + macroWind * 0.875);

    // Smooth water inertia
    currentOceanSpeed += (targetOceanSpeed - currentOceanSpeed) * Math.min(1, dt * 3.5);
    oceanPhase += currentOceanSpeed * dt;
}

export function getOceanPhase() {
    return oceanPhase;
}

export function getWaveFrame(gx, gy, timeMs, frameCount = 8) {
    const phase = oceanPhase + (gx * 0.35) + (gy * 0.22);
    return ((Math.floor(phase) % frameCount) + frameCount) % frameCount;
}

export function getWindSway(gx, gy, timeMs) {
    const val = getContinuousWind(gx, gy, timeMs * 0.001);
    const rounded = Math.round(val);
    const clamped = Math.max(-MAX_WIND_SWAY, Math.min(MAX_WIND_SWAY, rounded));
    return clamped === 0 ? 0 : clamped;
}