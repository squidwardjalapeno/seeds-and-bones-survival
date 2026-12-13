// src/animations.js
import { DIRECTION_ANGLES } from './spriteCompiler.js';

if (typeof window !== 'undefined' && window.logStep) {
    window.logStep("animations.js loaded");
}

const STRIDE_KEYS = ['idle', 'left', 'idle', 'right'];

export function getCharacterPose(entity, nowMs) {
    const dir = entity.dir || 'South';
    const baseAngle = DIRECTION_ANGLES[dir] ?? 0;

    const frame = entity.isMoving ? ((entity.frame ?? entity.animFrame ?? 0) % 4) : 0;
    const stride = STRIDE_KEYS[frame];
    const walkBobZ = (entity.isMoving && (frame === 1 || frame === 3)) ? 1 : 0;
    const armSwing = stride === 'left' ? 1 : stride === 'right' ? -1 : 0;

    let lungeX = 0;
    let lungeY = 0;
    let torsoTwist = 0;
    let weaponSweep = 0;
    let crouchZ = 0;
    let leanForward = 0;
    let handForward = 0;
    let isRepairing = false;

    if (entity.isRepairing) {
        isRepairing = true;
        const cycleMs = 400;
        const phase = (((nowMs % cycleMs) + cycleMs) % cycleMs) / cycleMs;
        const rad = ((baseAngle + 90) * Math.PI) / 180;

        if (phase < 0.45) {
            // Raise hammer back & twist shoulder back
            const t = phase / 0.45;
            const ease = 1 - Math.pow(1 - t, 2);
            crouchZ = 3 - ease * 1;           // 3px -> 2px crouch
            leanForward = 0.5;
            handForward = 1;
            torsoTwist = -18 * ease;
            weaponSweep = 10 - 85 * ease;     // +10 -> -75 deg (cocked back)
        } else if (phase < 0.68) {
            // Fast hammer strike down onto the wall/object
            const t = (phase - 0.45) / 0.23;
            const snap = t * t;
            crouchZ = 2 + snap * 2;           // 2px -> 4px dip into strike
            leanForward = 0.5 + snap * 1.5;
            handForward = 1 + snap * 2;
            lungeX = Math.cos(rad) * 1.5 * snap;
            lungeY = Math.sin(rad) * 1.5 * snap;
            torsoTwist = -18 + 36 * snap;     // -18 -> +18 deg
            weaponSweep = -75 + 110 * snap;   // -75 -> +35 deg (slam down)
        } else {
            // Impact recoil & settle back into crouch
            const t = (phase - 0.68) / 0.32;
            const settle = 1 - Math.pow(1 - t, 2);
            crouchZ = 4 - settle * 1;         // 4px -> 3px crouch
            leanForward = 2 - settle * 1.5;
            handForward = 3 - settle * 2;
            lungeX = Math.cos(rad) * 1.5 * (1 - settle);
            lungeY = Math.sin(rad) * 1.5 * (1 - settle);
            torsoTwist = 18 * (1 - settle);
            weaponSweep = 35 - 25 * settle;   // +35 -> +10 deg
        }
    } else if (entity.isWindingUp) {
        lungeX = (Math.random() * 2 - 1);
        lungeY = (Math.random() * 2 - 1);
        torsoTwist = -25;
        weaponSweep = -45;
    } else if (entity.attackTimer < 0) {
        const progress = 1 - Math.abs(entity.attackTimer) / 0.25;
        const rad = ((baseAngle + 90) * Math.PI) / 180;
        lungeX = Math.cos(rad) * 4;
        lungeY = Math.sin(rad) * 4;
        torsoTwist = 25;
        weaponSweep = -45 + progress * 110;
    } else if (entity.isWorking) {
        weaponSweep = Math.sin(nowMs * 0.015) * 35;
    }

    return {
        dir,
        baseAngle,
        stride,
        walkBobZ,
        armSwing,
        lungeX,
        lungeY,
        torsoTwist,
        weaponSweep,
        crouchZ,
        leanForward,
        handForward,
        isRepairing
    };
}