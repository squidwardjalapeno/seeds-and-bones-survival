// server.js
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import { CONFIG } from './shared/config.js';
import { players, worldSeed } from './serverState.js';
import { tickCombat, tickWorld } from './serverSimulation.js';
import { registerSocketHandlers } from './serverSocketHandlers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ==========================================
// 1. APP & SOCKET.IO SERVER INITIALIZATION
// ==========================================
const app = express();
const http = createServer(app);
const io = new Server(http, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// Serve root, shared, src, and images cleanly
app.use(express.static(__dirname));
app.use('/shared', express.static(path.join(__dirname, 'shared')));
app.use('/src', express.static(path.join(__dirname, 'src')));
app.use('/js', express.static(path.join(__dirname, 'src')));

app.get('/', (req, res) => {
    const indexPath = fs.existsSync(path.join(__dirname, 'public', 'index.html'))
        ? path.join(__dirname, 'public', 'index.html')
        : path.join(__dirname, 'index.html');
    res.sendFile(indexPath);
});

// ==========================================
// 2. SIMULATION LOOPS
// ==========================================

// 30 Hz Core Loop (Movement & Position Sync)
setInterval(() => tickCombat(io), 33.33);

// 1 Hz Survival World Loop (Ready for future survival ticks)
setInterval(() => tickWorld(io), 1000);

// ==========================================
// 3. PLAYER CONNECTION ROUTER
// ==========================================
io.on('connection', (socket) => {
    console.log(`✨ Player Connected: ${socket.id}`);

    const defaultSpawnX = 1050 * CONFIG.TILE_SIZE;
const defaultSpawnY = 1052 * CONFIG.TILE_SIZE;

    players[socket.id] = {
        id: socket.id,
        x: defaultSpawnX,
        y: defaultSpawnY,
        // ...
        hp: CONFIG.HERO_HP,
        maxHp: CONFIG.HERO_HP,
        energy: CONFIG.HERO_ENERGY ?? 100,
        maxEnergy: CONFIG.HERO_ENERGY ?? 100,
        ad: CONFIG.HERO_ATTACK,
        armor: CONFIG.HERO_ARMOR ?? 0,
        speed: CONFIG.HERO_SPEED,
        inventory: [],
        equipment: { mainHand: null },
        dir: 'South',
        animFrame: 0,
        isMoving: false,
        isWindingUp: false,
        isOffline: false
    };

    // Send world seed and socket ID handshake to client
    socket.emit('secret', { seed: worldSeed, myId: socket.id });

    // Register modular survival socket listeners
    registerSocketHandlers(io, socket);
});

// ==========================================
// 4. START HTTP SERVER
// ==========================================
const PORT = process.env.PORT || 10000;
http.listen(PORT, () => {
    console.log(`
    🌲 Seeds & Bones Survival Server Active!
    🔗 URL: http://localhost:${PORT}
    🛠  Press Ctrl+C to stop
    `);
});