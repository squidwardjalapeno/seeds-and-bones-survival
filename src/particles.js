// src/particles.js
import { getWindSway } from './environment.js';

const MAX_PARTICLES = 360;
const pool = [];

export function spawnParticle({
    x, y, z = 2,
    vx = 0, vy = 0, vz = 20,
    gravity = 90,
    life = 0.5,
    size = 1,
    color = '#ffffff',
    windScale = 0
}) {
    if (pool.length >= MAX_PARTICLES) pool.shift();
    pool.push({
        x, y, z,
        vx, vy, vz,
        gravity,
        life,
        maxLife: life,
        size,
        color,
        windScale
    });
}

export function emitWalkDust(x, y) {
    spawnParticle({
        x: x + (Math.random() * 6 - 3),
        y: y + (Math.random() * 2 - 1),
        z: 1,
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 8,
        vz: 14 + Math.random() * 10,
        gravity: 50,
        life: 0.35,
        size: 1,
        color: '#dfd0a5'
    });
}

export function emitWorkSparks(x, y, type) {
    const isSmelter = type === 'SMELTER';
    const count = isSmelter ? 3 : 6;
    for (let i = 0; i < count; i++) {
        spawnParticle({
            x: x + (Math.random() * 6 - 3),
            y: y + (Math.random() * 4 - 2),
            z: isSmelter ? 8 : 5,
            vx: (Math.random() - 0.5) * (isSmelter ? 12 : 45),
            vy: (Math.random() - 0.5) * (isSmelter ? 10 : 35),
            vz: isSmelter ? (22 + Math.random() * 15) : (35 + Math.random() * 35),
            gravity: isSmelter ? -8 : 140,
            life: isSmelter ? 0.7 : 0.4,
            size: isSmelter ? 2 : 1,
            color: i % 2 === 0 ? '#ffd000' : '#ff6a00',
            windScale: isSmelter ? 6 : 0
        });
    }
}

export function emitHitSparks(x, y) {
    for (let i = 0; i < 8; i++) {
        spawnParticle({
            x, y, z: 6,
            vx: (Math.random() - 0.5) * 60,
            vy: (Math.random() - 0.5) * 50,
            vz: 30 + Math.random() * 30,
            gravity: 160,
            life: 0.35,
            size: 2,
            color: i % 2 === 0 ? '#ffffff' : '#ff4d4d'
        });
    }
}

export function emitDestructionBurst(x, y, ruinType = 'wood') {
    const paletteByType = {
        wood:       ['#784b2c', '#9c6844', '#4a2c18'],
        wood_2x2:   ['#784b2c', '#9c6844', '#4a2c18'],
        stone_2x2:  ['#858a96', '#565963', '#2b5b78'],
        scorch:     ['#ff7b00', '#332b2d', '#4a2c18'],
        desecrated: ['#784b2c', '#6e2624', '#cfc4b4']
    };
    const colors = paletteByType[ruinType] || paletteByType.wood;
    const count = ruinType.includes('2x2') ? 18 : 12;

    for (let i = 0; i < count; i++) {
        spawnParticle({
            x: x + (Math.random() * 10 - 5),
            y: y + (Math.random() * 8 - 4),
            z: 6 + Math.random() * 8,
            vx: (Math.random() - 0.5) * 85,
            vy: (Math.random() - 0.5) * 65,
            vz: 45 + Math.random() * 45,
            gravity: 190,
            life: 0.45 + Math.random() * 0.25,
            size: i % 3 === 0 ? 2 : 1,
            color: colors[i % colors.length]
        });
    }
}

export function emitHouseCollapseBurst(tiles) {
    if (!Array.isArray(tiles)) return;
    const colors = ['#784b2c', '#9c6844', '#d49b6a', '#4a2c18', '#944438', '#664a34'];

    for (const t of tiles) {
        const cx = t.tx * 16 + 8;
        const cy = t.ty * 16 + 8;
        for (let i = 0; i < 4; i++) {
            spawnParticle({
                x: cx + (Math.random() * 12 - 6),
                y: cy + (Math.random() * 10 - 5),
                z: 10 + Math.random() * 16,
                vx: (Math.random() - 0.5) * 95,
                vy: (Math.random() - 0.5) * 75,
                vz: 35 + Math.random() * 65,
                gravity: 190,
                life: 0.55 + Math.random() * 0.35,
                size: i % 2 === 0 ? 2 : 1,
                color: colors[(t.tx + t.ty + i) % colors.length]
            });
        }
    }
}

// In src/particles.js
export function emitRepairSparks(x, y) {
    const colors = ['#d49b6a', '#9c6844', '#ffd000', '#ffffff'];
    for (let i = 0; i < 6; i++) {
        spawnParticle({
            x: x + (Math.random() * 8 - 4),
            y: y + (Math.random() * 6 - 3),
            z: 6,
            vx: (Math.random() - 0.5) * 45,
            vy: (Math.random() - 0.5) * 35,
            vz: 28 + Math.random() * 25,
            gravity: 140,
            life: 0.35 + Math.random() * 0.15,
            size: i % 2 === 0 ? 2 : 1,
            color: colors[i % colors.length]
        });
    }
}

export function updateParticles(dt) {
    const now = performance.now();
    for (let i = pool.length - 1; i >= 0; i--) {
        const p = pool[i];
        p.life -= dt;
        if (p.life <= 0) {
            pool.splice(i, 1);
            continue;
        }

        if (p.windScale !== 0) {
            p.vx += getWindSway(Math.floor(p.x / 16), Math.floor(p.y / 16), now) * p.windScale * dt;
        }

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vz -= p.gravity * dt;
        p.z += p.vz * dt;

        if (p.z < 0) {
            p.z = 0;
            p.vz *= -0.4;
            p.vx *= 0.6;
            p.vy *= 0.6;
        }
    }
}

export function getActiveParticles() {
    return pool;
}