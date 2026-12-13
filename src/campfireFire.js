// src/campfireFire.js
import { getContinuousWind } from './environment.js';

const GRID_W = 24;
const GRID_H = 24;

const fireInstances = new Map(); // key: "gx_gy" -> sim state

// [R, G, B, A] color bands for heat 0..1
function heatToRgba(h) {
    if (h < 0.14) return [0, 0, 0, 0];
    if (h < 0.28) return [158, 36, 22, 220];   // dying ember red (lone sparks fizzle here)
    if (h < 0.48) return [217, 72, 20, 245];   // fiery red-orange
    if (h < 0.68) return [255, 123, 0, 255];   // bright orange
    if (h < 0.85) return [255, 208, 0, 255];   // golden yellow
    return [255, 246, 188, 255];               // white-hot oxygenated core
}

function createSimulation() {
    const canvas = document.createElement('canvas');
    canvas.width = GRID_W;
    canvas.height = GRID_H;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    return {
        heat: new Float32Array(GRID_W * GRID_H),
        next: new Float32Array(GRID_W * GRID_H),
        canvas,
        ctx,
        imgData: ctx.createImageData(GRID_W, GRID_H),
        lastTimeMs: null,
        accumMs: 0,
        lastIntensity: 0.5,
        lastWindNorm: 0
    };
}

function stepCampfire(sim, wind) {
    const { heat, next } = sim;
    next.fill(0);

    const absWind = Math.min(4, Math.abs(wind));
    const wNorm = absWind / 4.0;

    // 1. Seed bottom ember bed (rows 20..21, centered at x = 9..14)
    // Wind increases oxygen supply -> hotter, brighter combustion in either direction
    for (let x = 9; x <= 14; x++) {
        const centerWeight = (x >= 10 && x <= 13) ? 1.0 : 0.78;
        const baseFuel = (0.64 + wNorm * 0.28) * centerWeight;
        const flicker = (Math.random() - 0.30) * (0.28 + wNorm * 0.16);
        next[21 * GRID_W + x] = Math.max(0.25, Math.min(1.0, baseFuel + flicker));
    }

    const bedShift = Math.round(wind * 0.25);
    for (let x = 10; x <= 13; x++) {
        const tx = Math.max(2, Math.min(GRID_W - 3, x + bedShift));
        const boost = 0.54 + Math.random() * 0.28 + wNorm * 0.18;
        next[20 * GRID_W + tx] = Math.max(next[20 * GRID_W + tx], Math.min(1.0, boost));
    }

    // 2. Upward CA propagation + wind advection + lone-spark fizzle rule
    for (let y = 0; y <= 20; y++) {
        const heightFrac = (20 - y) / 20;

        for (let x = 1; x < GRID_W - 1; x++) {
            // Pull heat from upwind-below so the plume bends in the wind direction
            const windPull = wind * (0.20 + heightFrac * 0.18);
            const jitter = (Math.random() - 0.5) * (0.95 + wNorm * 0.45);
            const sx = Math.max(1, Math.min(GRID_W - 2, x - Math.round(windPull + jitter)));

            const belowIdx = (y + 1) * GRID_W + sx;
            const below = heat[belowIdx];
            const belowL = heat[belowIdx - 1];
            const belowR = heat[belowIdx + 1];
            const here = heat[y * GRID_W + x];

            // Neighbor count around source cell: dense core sustains heat, lone sparks fizzle out
            let neighbors = 0;
            if (belowL > 0.18) neighbors++;
            if (belowR > 0.18) neighbors++;
            if (heat[y * GRID_W + sx] > 0.18) neighbors++;
            if (y + 2 >= GRID_H || heat[(y + 2) * GRID_W + sx] > 0.18) neighbors++;

            let advected = below * 0.68 + (belowL + belowR) * 0.12 + here * 0.08;

            // Wind oxygen accelerates combustion inside active flame tongues
            if (advected > 0.30) {
                advected += wNorm * (0.045 * Math.random());
            }

            let cool = 0.048 + heightFrac * 0.036;
            cool *= (1.0 - wNorm * 0.24); // gusts let bright flames reach higher

            // Isolation penalty: lone sparks naturally cool down and extinguish
            if (neighbors === 0) cool += 0.18;
            else if (neighbors === 1) cool += 0.075;
            else if (neighbors >= 3) cool -= 0.012;

            cool += Math.random() * 0.042;

            const out = Math.max(0, Math.min(1.0, advected - cool));
            const idx = y * GRID_W + x;
            next[idx] = (y === 20) ? Math.max(next[idx], out) : out;
        }
    }

    // 3. Occasional wind-sheared spark that drifts downwind and fizzles via CA
    if (absWind >= 1.2 && Math.random() < 0.30 * wNorm) {
        const sy = 12 + Math.floor(Math.random() * 5);
        const sx = Math.max(1, Math.min(
            GRID_W - 2,
            12 + Math.round(wind * 1.1) + Math.floor(Math.random() * 3 - 1)
        ));
        const sIdx = sy * GRID_W + sx;
        next[sIdx] = Math.max(next[sIdx], 0.55 + Math.random() * 0.25);
    }

    sim.heat = next;
    sim.next = heat;
}

function updateAndRasterize(sim, gx, gy, nowMs) {
    const wind = getContinuousWind(gx, gy, nowMs * 0.001);
    const wNorm = Math.min(1, Math.abs(wind) / 4.0);

    if (sim.lastTimeMs === null) {
        sim.lastTimeMs = nowMs;
        for (let i = 0; i < 18; i++) stepCampfire(sim, wind);
    } else {
        const dtMs = Math.min(100, Math.max(0, nowMs - sim.lastTimeMs));
        sim.lastTimeMs = nowMs;
        sim.accumMs += dtMs;

        // Wind accelerates combustion step rate (18 Hz calm -> 34 Hz heavy gust)
        const stepMs = 1000 / (18 + wNorm * 16);
        let steps = 0;
        while (sim.accumMs >= stepMs && steps < 4) {
            sim.accumMs -= stepMs;
            stepCampfire(sim, wind);
            steps++;
        }
        if (steps === 0) return;
    }

    const pixels = sim.imgData.data;
    const heat = sim.heat;
    let totalHeat = 0;

    for (let i = 0; i < heat.length; i++) {
        const h = heat[i];
        totalHeat += h;
        const [r, g, b, a] = heatToRgba(h);
        const p = i * 4;
        pixels[p] = r;
        pixels[p + 1] = g;
        pixels[p + 2] = b;
        pixels[p + 3] = a;
    }

    sim.ctx.putImageData(sim.imgData, 0, 0);
    sim.lastIntensity = Math.min(1, totalHeat / 48);
    sim.lastWindNorm = wNorm;
}

export function getCampfireGlow(gx, gy, nowMs) {
    const key = `${gx}_${gy}`;
    let sim = fireInstances.get(key);
    if (!sim) {
        sim = createSimulation();
        fireInstances.set(key, sim);
    }
    updateAndRasterize(sim, gx, gy, nowMs);
    return {
        intensity: sim.lastIntensity,
        windNorm: sim.lastWindNorm
    };
}

export function renderCampfireFire(ctx, gx, gy, sX, sY, nowMs) {
    const key = `${gx}_${gy}`;
    let sim = fireInstances.get(key);
    if (!sim) {
        sim = createSimulation();
        fireInstances.set(key, sim);
    }
    updateAndRasterize(sim, gx, gy, nowMs);

    // Aligns CA ember bed (row 21, x=9..14) directly onto prop_campfire's z=2 coals
    ctx.drawImage(sim.canvas, sX - 4, sY - 15);
}