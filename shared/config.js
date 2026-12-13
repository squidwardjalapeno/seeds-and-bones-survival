// shared/config.js

export const CONFIG = {

    // 🛠️ DEBUG TOGGLE: Set to true for a single test island at chunk (10,10), false for normal world
    DEBUG_MODE: true,
    
    ZOOM: 2,

    // --- World Dimensions ---
    MAP_SIZE: 20,           // 20x20 chunks (2000x2000 tiles) for fast dev boots; bump to 100 later
    CELL_SIZE: 100,         // 100x100 tiles per chunk
    TILE_SIZE: 16,          // Pixel size of one tile

    // --- Terrain ---
    LAND_THRESHOLD: 55,
    WOBBLE_MAX: 30,

    // --- Player Baseline ---
    HERO_HP: 100,
    HERO_ENERGY: 100,
    ENERGY_DRAIN_RATE: 0,   // Disabled in v0.1 until food sources are re-added
    HERO_ATTACK: 10,
    HERO_ARMOR: 0,
    HERO_SPEED: 100,

    // --- Visuals ---
    FONT_STYLE: '6px "Press Start 2P"',
    UI_COLOR: "rgb(250, 25, 250)",

    
};