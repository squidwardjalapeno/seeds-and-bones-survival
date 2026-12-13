// src/spriteInspector.js
import { SPRITE_REGISTRY } from '../shared/sprites/registry.js';
import { getBakedSprite, DIRECTION_ANGLES } from './spriteCompiler.js';

let panel = null;
let animTimer = null;
let stepIdx = 0;
let lockedDir = null; // null = auto-spin
let selectedKey = null;
const DIRS = Object.keys(DIRECTION_ANGLES);

function makePreviewCanvas(baked, scale) {
    const c = document.createElement('canvas');
    c.width = baked.width * scale;
    c.height = baked.height * scale;
    c.style.cssText = `
        position: static;
        width: ${c.width}px;
        height: ${c.height}px;
        image-rendering: pixelated;
        display: block;
    `;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(baked.canvas, 0, 0, c.width, c.height);
    return c;
}

function renderInspector() {
    if (!panel) return;
    const grid = panel.querySelector('#si-grid');
    const stage = panel.querySelector('#si-stage');
    if (!grid || !stage) return;

    const dir = lockedDir || DIRS[stepIdx % DIRS.length];
    panel.querySelector('#si-angle').innerText = `${dir} (${DIRECTION_ANGLES[dir]}°)`;

    const keys = Object.keys(SPRITE_REGISTRY);
    if (!selectedKey || !SPRITE_REGISTRY[selectedKey]) selectedKey = keys[0];

    // Top spotlight view (8x zoom)
    stage.innerHTML = '';
    const spotBaked = getBakedSprite(selectedKey, dir);
    if (spotBaked) {
        const spotCanvas = makePreviewCanvas(spotBaked, 8);
        const info = document.createElement('div');
        info.style.cssText = 'font-size:10px;color:#eaddcf;margin-top:8px;';
        info.innerText = `INSPECTING: ${selectedKey} (${spotBaked.width}x${spotBaked.height}px)`;
        stage.appendChild(spotCanvas);
        stage.appendChild(info);
    }

    // Card grid (4x zoom)
    grid.innerHTML = '';
    for (const key of keys) {
        const baked = getBakedSprite(key, dir);
        if (!baked) continue;

        const isSelected = (key === selectedKey);
        const card = document.createElement('div');
        card.style.cssText = `
            background:#1c161d;
            border:3px solid ${isSelected ? '#8a9a5b' : '#f4b41b'};
            padding:10px;
            display:flex;
            flex-direction:column;
            align-items:center;
            justify-content:center;
            cursor:pointer;
        `;
        card.onclick = () => {
            selectedKey = key;
            renderInspector();
        };

        card.appendChild(makePreviewCanvas(baked, 4));

        const label = document.createElement('div');
        label.style.cssText = 'font-size:8px;color:#eaddcf;margin-top:8px;';
        label.innerText = key;
        card.appendChild(label);

        grid.appendChild(card);
    }
}

export function initSpriteInspector() {
    window.addEventListener('keydown', (e) => {
        if (e.code !== 'F9') return;
        e.preventDefault();

        if (!panel) {
            panel = document.createElement('div');
            panel.style.cssText = 'position:fixed;inset:30px;background:rgba(20,16,22,0.96);border:4px solid #f4b41b;z-index:50000;padding:16px;overflow:auto;color:#fff;';
            panel.innerHTML = `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
                    <span style="color:#f4b41b;font-size:12px;">PIXEL DB INSPECTOR (F9 TO CLOSE)</span>
                    <div id="si-controls" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                        <button data-dir="AUTO" class="pixel-btn" style="padding:4px 8px;font-size:8px;">SPIN</button>
                        <button data-dir="South" class="pixel-btn" style="padding:4px 8px;font-size:8px;">0°</button>
                        <button data-dir="SouthWest" class="pixel-btn" style="padding:4px 8px;font-size:8px;">45°</button>
                        <button data-dir="West" class="pixel-btn" style="padding:4px 8px;font-size:8px;">90°</button>
                        <button data-dir="North" class="pixel-btn" style="padding:4px 8px;font-size:8px;">180°</button>
                        <button data-dir="East" class="pixel-btn" style="padding:4px 8px;font-size:8px;">270°</button>
                        <span id="si-angle" style="font-size:9px;color:#8a9a5b;margin-left:8px;"></span>
                    </div>
                </div>
                <div id="si-stage" style="background:#120e14;border:2px solid #444;padding:16px;margin-bottom:14px;display:flex;flex-direction:column;align-items:center;min-height:180px;justify-content:center;"></div>
                <div id="si-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px;"></div>
            `;

            panel.querySelectorAll('#si-controls button').forEach(btn => {
                btn.onclick = () => {
                    const d = btn.dataset.dir;
                    lockedDir = (d === 'AUTO') ? null : d;
                    renderInspector();
                };
            });

            document.body.appendChild(panel);
            renderInspector();
            animTimer = setInterval(() => {
                if (!lockedDir) {
                    stepIdx++;
                    renderInspector();
                }
            }, 450);
        } else {
            panel.remove();
            panel = null;
            clearInterval(animTimer);
            animTimer = null;
        }
    });
}