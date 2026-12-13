// shared/sprites/terrain.js

export const BORDER_TILE_IDS = new Set([
    302, 303, 304, 313, 315, 331, 335, 350, 351, 353, 354, 367
]);

export const SAND_WATER_BORDER_IDS = new Set([
    500, 501, 502, 503, 504, 505, 506, 507, 508, 509, 510, 511
]);

export const GRASS_WATER_BORDER_IDS = new Set([
    600, 601, 602, 603, 604, 605, 606, 607, 608, 609, 610, 611
]);

// Maps numeric worldMatrix tile IDs to Pixel DB sprite keys
export const TILE_ID_MAP = {
    0:   'terrain_sand',
    1:   'tile_stone_building_wall',
    3:   'tile_plaster_wall',
    5:   'tile_barn_wall',
    6:   'terrain_gate_stone',
    8:   'terrain_castle_road',
    11:  'tile_fort_wall',
    12:  'terrain_bridge',
    13:  'terrain_bridge',
    17:  'terrain_water',
    27:  'tile_void',
    30:  'tile_castle_nw',
    31:  'tile_castle_ne',
    35:  'tile_door_open',
    38:  'tile_castle_sw',
    39:  'tile_castle_se',
    40:  'tile_roof',
    41:  'tile_interior_wall',
    42:  'tile_wood_floor',
    44:  'terrain_nesting_box',
    48:  'tile_wood_siding',
    49:  'tile_door_closed',
    50:  'tile_house_wall',
    52:  'tile_house_window',
    63:  'terrain_grass',
    208: 'terrain_cobble',

    // Cabin Vertical Plank Roof, Ridge Log & Log Transitions
    70:  'tile_roof_top_mid',
    75:  'tile_roof_eaves',
    76:  'tile_roof_eaves_left',
    77:  'tile_roof_eaves_right',
    78:  'tile_house_wall_left',
    79:  'tile_house_wall_right',

    // Grass to Land (Sand, Dirt, Cobble)
    302: 'border_nw',
    303: 'border_n',
    304: 'border_ne',
    313: 'border_inner_nw',
    315: 'border_inner_ne',
    331: 'border_w',
    335: 'border_e',
    337: 'terrain_dirt',
    350: 'border_sw',
    351: 'border_inner_sw',
    353: 'border_inner_se',
    354: 'border_se',
    367: 'border_s',

    // Sand to Water Shorelines
    500: 'sand_water_nw',
    501: 'sand_water_n',
    502: 'sand_water_ne',
    503: 'sand_water_inner_nw',
    504: 'sand_water_inner_ne',
    505: 'sand_water_w',
    506: 'sand_water_e',
    507: 'sand_water_sw',
    508: 'sand_water_inner_sw',
    509: 'sand_water_inner_se',
    510: 'sand_water_se',
    511: 'sand_water_s',

    // Grass to Water (Direct River/Lake/Ocean Edge)
    600: 'grass_water_nw',
    601: 'grass_water_n',
    602: 'grass_water_ne',
    603: 'grass_water_inner_nw',
    604: 'grass_water_inner_ne',
    605: 'grass_water_w',
    606: 'grass_water_e',
    607: 'grass_water_sw',
    608: 'grass_water_inner_sw',
    609: 'grass_water_inner_se',
    610: 'grass_water_se',
    611: 'grass_water_s'
};

const GRASS_BASE = [
    "gggggggggggggggg",
    "ggGggggggggggggg",
    "ggggggggggggGggg",
    "gggggggggggggggg",
    "ggggggdggggggggg",
    "gggggggggggggggg",
    "gggggggggggGgggg",
    "ggGggggggggggggg",
    "gggggggggggggggg",
    "gggggggggggggggg",
    "gggggdgggggggggg",
    "ggggggggggGggggg",
    "gggggggggggggggg",
    "ggggggggggggggGg",
    "gggGgggggggggggg",
    "gggggggggggggggg"
];

// Reusable Fern & Grass Frond Layers (Without dark seam lines)
const BORDER_N_ROWS = [
    "....L.....L.....",
    "...gLg...gGg..L.",
    "..ggGgd.ggGg.gLd",
    ".gggggdggggdgGd.",
    "gggggggggggggggg",
    "ggggGgggggGggggg",
    "ggGggggggggggggg",
    "ggggggggggGggggg",
    "gggggdgggggggggg",
    "gggggggggggggggg",
    "gggggggggggGgggg",
    "ggGggggggggggggg",
    "gggggggggggggggg",
    "ggggggdggggggggg",
    "gggGgggggggggggg",
    "gggggggggggggggg"
];

const BORDER_S_ROWS = [
    "gggggggggggggggg",
    "ggGggggggggggggg",
    "gggggggggggGgggg",
    "gggggdgggggggggg",
    "gggggggggggggggg",
    "ggggggggggGggggg",
    "ggGggggggggggggg",
    "gggggggggggggggg",
    "ggggggggdggggggg",
    "gggggggggggggggg",
    "ggggGgggggGggggg",
    "gggggggggggggggg",
    ".gGgdgggggdgGGd.",
    "..Lg..ggGd.gLg..",
    ".......gL...L...",
    ".......L........"
];

const BORDER_W_ROWS = [
    "....gGgggggggggg",
    "..LggGggggGggggg",
    ".gGggggggggggggg",
    "LgGgggggggdggggg",
    ".ggGgggggggggggg",
    "...gggggggggGggg",
    "..gGggggGggggggg",
    ".Lgggggggggggggg",
    "ggGggggggggggggg",
    ".LgGgggggdgggggg",
    "..gGgggggggggggg",
    "...ggggggggggggg",
    ".gLggggggGgggggg",
    "..gGgggggggggggg",
    "...ggggggggggggg",
    "....gGgggggggggg"
];

const BORDER_E_ROWS = [
    "ggggggggggGg....",
    "ggGggggggggGgL..",
    "gggggggggggGLg..",
    "ggggdggggggGgd..",
    "gggggggggggdgL..",
    "gggggggGggggg...",
    "ggGggggggggGgL..",
    "gggggggggggdgGg.",
    "gggggggggggGGL..",
    "ggggdggggggGgd..",
    "gggggggggggdg...",
    "gggggggggggg....",
    "gggGgggggggGGL..",
    "gggggggggggdGg..",
    "ggggggggggggg...",
    "ggggggggggGg...."
];

const BORDER_NW_ROWS = [
    "................",
    "..........L.....",
    ".......L.gLg..L.",
    ".....ggGgGGgdgGd",
    "....ggGggggggggg",
    "...LgGggggGggggg",
    "..gggGgggggggggg",
    ".LgGgggggGgggggg",
    "..gggGgggggdgggg",
    "...ggggggggggggg",
    ".gLgggggggggGggg",
    "..gggGgggggggggg",
    "...ggggggGgggggg",
    "..Lggggggggggggg",
    "...ggggggggggggg",
    "....gGgggggggggg"
];

const BORDER_NE_ROWS = [
    "................",
    ".....L..........",
    ".L..gLg.L.......",
    "dGgdgGGgGgg.....",
    "gggggggggGgg....",
    "ggggGgggggGgg...",
    "gggggggggggGgg..",
    "ggGggggggggggGL.",
    "ggggdggggggGgg..",
    "ggggggggggggg...",
    "gggGgggggggGgLg.",
    "gggggggggggGgg..",
    "ggGgggggggggg...",
    "gggggggggggGgL..",
    "ggggggggggggg...",
    "ggggggggggGg...."
];

const BORDER_SW_ROWS = [
    "....gGgggggggggg",
    "...ggggggGgggggg",
    ".Lgggggggggggggg",
    "..gggGgggggdgggg",
    "...ggggggggggggg",
    "..LgggggggggGggg",
    ".gGggggggGgggggg",
    "..gggGgggggggggg",
    "...ggggggggggggg",
    "..gggGgggggdgggg",
    "...gggggggGggggg",
    "....gGgggggggggg",
    ".....gGgGGgdgGGd",
    ".......L.gLg..L.",
    "..........L.....",
    "................"
];

const BORDER_SE_ROWS = [
    "ggggggggggGg....",
    "ggGgggggggggg...",
    "gggggggggggGGL..",
    "ggggdggggggGgg..",
    "ggggggggggggg...",
    "gggGgggggggGgL..",
    "ggGggggggggggGd.",
    "gggggggggggGgg..",
    "ggggggggggggg...",
    "ggggdggggggGgd..",
    "ggggGgggggggg...",
    "ggggggggggGd....",
    "dGGgdgGGgGgg....",
    ".L..gLg.L.......",
    ".....L..........",
    "................"
];

const BORDER_INNER_NW_ROWS = [
    "....gGgggggggggg",
    "..LggGgggGgggggg",
    ".gGggggggggggggg",
    "..gggGgggggdgggg",
    "gggggggggggggggg",
    "gggggggggggggGgg",
    "gggggggggggggggg",
    "ggGggggggggggggg",
    "gggggggggggggggg",
    "gggggdgggggggggg",
    "gggggggggggggggg",
    "ggggggggggGggggg",
    "gggggggggggggggg",
    "ggGggggggggggggg",
    "gggggggggggggggg",
    "gggggggggggggggg"
];

const BORDER_INNER_NE_ROWS = [
    "ggggggggggGg....",
    "ggGgggggggggg...",
    "gggggggggggGGG..",
    "ggggdggggggGgg..",
    "gggggggggggggggg",
    "gggggggGgggggggg",
    "gggggggggggggggg",
    "ggGggggggggggggg",
    "gggggggggggggggg",
    "gggggdgggggggggg",
    "gggggggggggggggg",
    "ggggggggggGggggg",
    "gggggggggggggggg",
    "ggGggggggggggggg",
    "gggggggggggggggg",
    "gggggggggggggggg"
];

const BORDER_INNER_SW_ROWS = [
    "gggggggggggggggg",
    "ggGggggggggggggg",
    "gggggggggggggggg",
    "gggggdgggggggggg",
    "gggggggggggggggg",
    "ggggggggggGggggg",
    "gggggggggggggggg",
    "ggGggggggggggggg",
    "gggggggggggggggg",
    "gggggggggggggggg",
    "gggggggggggggggg",
    "gggggggggggggggg",
    "..gggGgggggdgggg",
    ".gGggggggggggggg",
    "..LggGgggGgggggg",
    "....gGgggggggggg"
];

const BORDER_INNER_SE_ROWS = [
    "gggggggggggggggg",
    "ggGggggggggggggg",
    "gggggggggggggggg",
    "gggggdgggggggggg",
    "gggggggggggggggg",
    "ggggggggggGggggg",
    "gggggggggggggggg",
    "ggGggggggggggggg",
    "gggggggggggggggg",
    "gggggggggggggggg",
    "gggggggggggggggg",
    "gggggggggggggggg",
    "ggggdggggggGgd..",
    "gggggggggggGGG..",
    "ggGgggggggggg...",
    "ggggggggggGg...."
];

export const TERRAIN_SPRITES = {
    terrain_grass: {
        size: 16,
        palette: 'nature',
        layers: [GRASS_BASE]
    },

    terrain_grass_flower: {
        size: 16,
        palette: 'nature',
        layers: [[
            "gggggggggggggggg",
            "ggGggggggggggggg",
            "gggggLggggggGggg",
            "ggggLfLggggggggg",
            "gggggdgggggggggg",
            "gggggggggggggggg",
            "gggggggggggGgggg",
            "ggGggggggggggggg",
            "gggggggggggggggg",
            "ggggggggggggLggg",
            "gggggdgggggLfLgg",
            "ggggggggggggdggg",
            "gggggggggggggggg",
            "ggggggggggggggGg",
            "gggGgggggggggggg",
            "gggggggggggggggg"
        ]]
    },

    foliage_grass_tuft: {
        size: 16,
        palette: 'nature',
        sliceStep: 1,
        windSway: true,
        layers: [
            [
                "................",
                "................",
                "................",
                "................",
                "................",
                "................",
                "................",
                ".....d....d.....",
                "......d..d......",
                ".......dd.......",
                "................"
            ],
            [
                "................",
                "................",
                "................",
                "................",
                "................",
                "................",
                ".....g....g.....",
                "....g.g..g.g....",
                ".......gg.......",
                "................"
            ],
            [
                "................",
                "................",
                "................",
                "................",
                "................",
                "....G......G....",
                "....G..GG..G....",
                ".......GG.......",
                "................"
            ],
            [
                "................",
                "................",
                "................",
                "................",
                "....L......L....",
                ".......LL.......",
                "................"
            ]
        ]
    },

    terrain_water: {
        size: 16,
        palette: 'water',
        scrollAnimation: { frames: 8, dx: 2, dy: 1 },
        layers: [[
            "0000111221100000",
            "0001122321000000",
            "0000111100000000",
            "0000000000111000",
            "0000000001122100",
            "0110000000111000",
            "1121000000000000",
            "0110000000000011",
            "0000011122100001",
            "0000112232110000",
            "0000011111000000",
            "0000000000001100",
            "0111000000011210",
            "1222100000001100",
            "0111000000000000",
            "0000001110000000"
        ]]
    },

    terrain_sand: {
        size: 16,
        palette: 'earth',
        layers: [[
            "ssssssssssssssss",
            "ssSsssssssssssss",
            "sssssssssssspsss",
            "ssssssssssssssss",
            "sssspsssssssssss",
            "ssssssssssSsssss",
            "ssssssssssssssss",
            "ssSsssssssssssss",
            "ssssssssssssssps",
            "ssssssSsssssssss",
            "ssssssssssssssss",
            "spssssssssssssss",
            "sssssssssspsssss",
            "ssssssssssssSsss",
            "ssssSsssssssssss",
            "ssssssssssssssss"
        ]]
    },

    terrain_dirt: {
        size: 16,
        palette: 'earth',
        layers: [[
            "rrrrrrrrrrrrrrrr",
            "rrRrrrrrrrrrrrrr",
            "rrrrrrrrrrrrkrrr",
            "rrrrrkrrrrrrrrrr",
            "rrrrrrrrrrRrrrrr",
            "rrrrrrrrrrrrrrrr",
            "rRrrrrrrrrrrrrrr",
            "rrrrrrrrkrrrrrrr",
            "rrrrrrrrrrrrrRrr",
            "rrrrRrrrrrrrrrrr",
            "rrrrrrrrrrrrrrrr",
            "rrkrrrrrrrrrrrrr",
            "rrrrrrrrrrrRrrrr",
            "rrrrrrkrrrrrrrrr",
            "rrrrrrrrrrrrrrrr",
            "rrrrrrrrrrrrrrrr"
        ]]
    },

    terrain_cobble: {
        size: 16,
        palette: 'stone',
        layers: [[
            "kssssskssssssssk",
            "sSSSSSksSSSSSSSk",
            "sSsssdkdsSssssdk",
            "kdddddkkdddddddk",
            "ssskssssssksssss",
            "SSSkSSSSSSkSSSSS",
            "ssdksssssdkssssd",
            "dddkddddddkddddd",
            "kssssskssssssssk",
            "sSSSSSksSSSSSSSk",
            "sSsssdkdsSssssdk",
            "kdddddkkdddddddk",
            "ssskssssssksssss",
            "SSSkSSSSSSkSSSSS",
            "ssdksssssdkssssd",
            "dddkddddddkddddd"
        ]]
    },

    terrain_castle_road: {
        size: 16,
        palette: 'stone',
        layers: [[
            "aaaaaaaaaaaaaaaa",
            "aSSSSSSdkSSSSSSa",
            "aSsssssdkSsssssa",
            "addddddkkdddddda",
            "kssssssksssssssk",
            "sSSSSSSksSSSSSSk",
            "ssssssdkssssssdk",
            "dddddddkdddddddk",
            "aSSSSSSdkSSSSSSa",
            "aSsssssdkSsssssa",
            "addddddkkdddddda",
            "kssssssksssssssk",
            "sSSSSSSksSSSSSSk",
            "ssssssdkssssssdk",
            "dddddddkdddddddk",
            "aaaaaaaaaaaaaaaa"
        ]]
    },

    terrain_gate_stone: {
        size: 16,
        palette: 'stone',
        layers: [[
            "kdddddddddddddak",
            "dssssssssssssssd",
            "dskkkkkkkkkkkksd",
            "dskSSSSSSSSSSksd",
            "dskSssssssssSksd",
            "dsksddddddddsksd",
            "dsksddddddddsksd",
            "dsksddddddddsksd",
            "dsksddddddddsksd",
            "dsksddddddddsksd",
            "dsksddddddddsksd",
            "dskSSSSSSSSSSksd",
            "dskkkkkkkkkkkksd",
            "dssssssssssssssd",
            "dssssssssssssssd",
            "kddddddddddddddk"
        ]]
    },

    terrain_bridge: {
        size: 16,
        palette: 'earth',
        layers: [[
            "kkkkkkkkkkkkkkkk",
            "RRRRRRRRRRRRRRRR",
            "rrrrrrrrrrrrrrrr",
            "kkkkkkkkkkkkkkkk",
            "krrrrrrrrrrrrrrk",
            "kRRRRRRRRRRRRRRk",
            "krrrrrrrrrrrrrrk",
            "kkkkkkkkkkkkkkkk",
            "krrrrrrrrrrrrrrk",
            "kRRRRRRRRRRRRRRk",
            "krrrrrrrrrrrrrrk",
            "kkkkkkkkkkkkkkkk",
            "RRRRRRRRRRRRRRRR",
            "rrrrrrrrrrrrrrrr",
            "kkkkkkkkkkkkkkkk",
            "kkkkkkkkkkkkkkkk"
        ]]
    },

    terrain_nesting_box: {
        size: 16,
        palette: 'earth',
        layers: [[
            "................",
            "................",
            "....kkkkkkkk....",
            "...kRRRRRRRRk...",
            "...kRssssssRk...",
            "...krsSssSsrk...",
            "...krsSSSSsrk...",
            "...krrrrrrrrk...",
            "....kkkkkkkk....",
            "................"
        ]]
    },

    // === 12 GRASS-TO-LAND BORDER AUTOTILES (NO SEAM LINE) ===
    border_n: { size: 16, palette: 'nature', layers: [BORDER_N_ROWS] },
    border_s: { size: 16, palette: 'nature', layers: [BORDER_S_ROWS] },
    border_w: { size: 16, palette: 'nature', layers: [BORDER_W_ROWS] },
    border_e: { size: 16, palette: 'nature', layers: [BORDER_E_ROWS] },
    border_nw: { size: 16, palette: 'nature', layers: [BORDER_NW_ROWS] },
    border_ne: { size: 16, palette: 'nature', layers: [BORDER_NE_ROWS] },
    border_sw: { size: 16, palette: 'nature', layers: [BORDER_SW_ROWS] },
    border_se: { size: 16, palette: 'nature', layers: [BORDER_SE_ROWS] },
    border_inner_nw: { size: 16, palette: 'nature', layers: [BORDER_INNER_NW_ROWS] },
    border_inner_ne: { size: 16, palette: 'nature', layers: [BORDER_INNER_NE_ROWS] },
    border_inner_sw: { size: 16, palette: 'nature', layers: [BORDER_INNER_SW_ROWS] },
    border_inner_se: { size: 16, palette: 'nature', layers: [BORDER_INNER_SE_ROWS] },

    // === 12 GRASS-TO-WATER BORDER AUTOTILES (WITH CONTOUR FOAM) ===
    grass_water_n: { size: 16, palette: 'nature', contourFoam: true, layers: [BORDER_N_ROWS] },
    grass_water_s: { size: 16, palette: 'nature', contourFoam: true, layers: [BORDER_S_ROWS] },
    grass_water_w: { size: 16, palette: 'nature', contourFoam: true, layers: [BORDER_W_ROWS] },
    grass_water_e: { size: 16, palette: 'nature', contourFoam: true, layers: [BORDER_E_ROWS] },
    grass_water_nw: { size: 16, palette: 'nature', contourFoam: true, layers: [BORDER_NW_ROWS] },
    grass_water_ne: { size: 16, palette: 'nature', contourFoam: true, layers: [BORDER_NE_ROWS] },
    grass_water_sw: { size: 16, palette: 'nature', contourFoam: true, layers: [BORDER_SW_ROWS] },
    grass_water_se: { size: 16, palette: 'nature', contourFoam: true, layers: [BORDER_SE_ROWS] },
    grass_water_inner_nw: { size: 16, palette: 'nature', contourFoam: true, layers: [BORDER_INNER_NW_ROWS] },
    grass_water_inner_ne: { size: 16, palette: 'nature', contourFoam: true, layers: [BORDER_INNER_NE_ROWS] },
    grass_water_inner_sw: { size: 16, palette: 'nature', contourFoam: true, layers: [BORDER_INNER_SW_ROWS] },
    grass_water_inner_se: { size: 16, palette: 'nature', contourFoam: true, layers: [BORDER_INNER_SE_ROWS] },

    // === 12 SMOOTH WET-SAND SHORELINE AUTOTILES ===
    sand_water_n: {
        size: 16,
        palette: 'earth',
        contourFoam: true,
        layers: [[
            "................",
            "................",
            "................",
            ".....MMMMMM.....",
            "MMMMMmmmmmmMMMMM",
            "mmmmppppppppmmmm",
            "pppppssssssppppp",
            "ssssssssssssssss",
            "ssssspssssssssss",
            "ssssssssssSsssss",
            "ssssssssssssssss",
            "ssSsssssssssssss",
            "ssssssssssssssss",
            "sssssspsssssssss",
            "sssSssssssssssss",
            "ssssssssssssssss"
        ]]
    },
    sand_water_s: {
        size: 16,
        palette: 'earth',
        contourFoam: true,
        layers: [[
            "ssssssssssssssss",
            "ssSsssssssssssss",
            "sssssssssssSssss",
            "ssssspssssssssss",
            "ssssssssssssssss",
            "ssssssssssSsssss",
            "ssSsssssssssssss",
            "ssssssssssssssss",
            "sssssspsssssssss",
            "pppppssssssppppp",
            "mmmmppppppppmmmm",
            "MMMMMmmmmmmMMMMM",
            ".....MMMMMM.....",
            "................",
            "................",
            "................"
        ]]
    },
    sand_water_w: {
        size: 16,
        palette: 'earth',
        contourFoam: true,
        layers: [[
            "....Mmpsssssssss",
            "....MmpsSsssssss",
            "....Mmpsssssssss",
            "....Mmpssspsssss",
            "...Mmpssssssssss",
            "...MmpssssssSsss",
            "...MmpssSsssssss",
            "...Mmpssssssssss",
            "...Mmpssssssssss",
            "...Mmpsssspsssss",
            "...Mmpssssssssss",
            "...Mmpssssssssss",
            "....MmpsssSsssss",
            "....Mmpsssssssss",
            "....Mmpsssssssss",
            "....Mmpsssssssss"
        ]]
    },
    sand_water_e: {
        size: 16,
        palette: 'earth',
        contourFoam: true,
        layers: [[
            "ssssssssspmM....",
            "ssSsssssspmM....",
            "ssssssssspmM....",
            "sssspsssspmM....",
            "sssssssssspmM...",
            "sssssssSsspmM...",
            "ssSssssssspmM...",
            "sssssssssspmM...",
            "sssssssssspmM...",
            "sssspssssspmM...",
            "sssssssssspmM...",
            "sssssssssspmM...",
            "sssSssssspmM....",
            "ssssssssspmM....",
            "ssssssssspmM....",
            "ssssssssspmM...."
        ]]
    },
    sand_water_nw: {
        size: 16,
        palette: 'earth',
        contourFoam: true,
        layers: [[
            "................",
            "................",
            "................",
            "................",
            ".......MMMMMMMMM",
            ".....MMmmmmmmmmm",
            "....Mmpppppppppp",
            "....Mmpsssssssss",
            "....Mmpssspsssss",
            "....Mmpsssssssss",
            "....MmpsssssSsss",
            "....Mmpsssssssss",
            "....MmpsSsssssss",
            "....Mmpsssssssss",
            "....Mmpsssssssss",
            "....Mmpsssssssss"
        ]]
    },
    sand_water_ne: {
        size: 16,
        palette: 'earth',
        contourFoam: true,
        layers: [[
            "................",
            "................",
            "................",
            "................",
            "MMMMMMMMM.......",
            "mmmmmmmmmMM.....",
            "ppppppppppmM....",
            "ssssssssspmM....",
            "sssspsssspmM....",
            "ssssssssspmM....",
            "sssSssssspmM....",
            "ssssssssspmM....",
            "ssSsssssspmM....",
            "ssssssssspmM....",
            "ssssssssspmM....",
            "ssssssssspmM...."
        ]]
    },
    sand_water_sw: {
        size: 16,
        palette: 'earth',
        contourFoam: true,
        layers: [[
            "....Mmpsssssssss",
            "....MmpsSsssssss",
            "...Mmpssssssssss",
            "....Mmpsssspsssss",
            "....Mmpsssssssss",
            "....MmpssssssSsss",
            "...MmpssSsssssss",
            "....Mmpsssssssss",
            "....Mmpsssssssss",
            "....Mmpsssspsssss",
            ".....wpppssssssp",
            "......wspssssssw",
            ".......w.pwp....",
            "..........w.....",
            "................",
            "................"
        ]]
    },
    sand_water_se: {
        size: 16,
        palette: 'earth',
        contourFoam: true,
        layers: [[
            "ssssssssspmM....",
            "ssSsssssspmM....",
            "sssssssssspsw...",
            "sssspssssspmM....",
            "sssssssssspmM....",
            "sssSsssssspmM....",
            "ssSssssssspsw...",
            "sssssssssspmM....",
            "sssssssssspmM....",
            "sssspssssspmM....",
            "ppppppppppmM....",
            "mmmmmmmmmMM.....",
            "MMMMMMMMM.......",
            "................",
            "................",
            "................"
        ]]
    },
    sand_water_inner_nw: {
        size: 16,
        palette: 'earth',
        contourFoam: true,
        layers: [[
            "....Mmpsssssssss",
            "....MmpsSsssssss",
            "...Mmpssssssssss",
            "..Mmppssssssssss",
            "MMmppsssssssssss",
            "mmpppssssssssSss",
            "pppsssssssssssss",
            "ssSsssssssssssss",
            "ssssssssssssssss",
            "ssssspssssssssss",
            "ssssssssssssssss",
            "ssssssssssSsssss",
            "ssssssssssssssss",
            "ssSsssssssssssss",
            "ssssssssssssssss",
            "ssssssssssssssss"
        ]]
    },
    sand_water_inner_ne: {
        size: 16,
        palette: 'earth',
        contourFoam: true,
        layers: [[
            "ssssssssspmM....",
            "ssSsssssspmM....",
            "sssssssssspmM...",
            "ssssssssssppmM..",
            "sssssssssssppmMM",
            "sssssssSssspppmm",
            "sssssssssssssppp",
            "ssSsssssssssssss",
            "ssssssssssssssss",
            "ssssspssssssssss",
            "ssssssssssssssss",
            "ssssssssssSsssss",
            "ssssssssssssssss",
            "ssSsssssssssssss",
            "ssssssssssssssss",
            "ssssssssssssssss"
        ]]
    },
    sand_water_inner_sw: {
        size: 16,
        palette: 'earth',
        contourFoam: true,
        layers: [[
            "ssssssssssssssss",
            "ssSsssssssssssss",
            "ssssssssssssssss",
            "ssssspssssssssss",
            "ssssssssssssssss",
            "ssssssssssSsssss",
            "ssssssssssssssss",
            "ssSsssssssssssss",
            "ssssssssssssssss",
            "pppsssssssssssss",
            "mmpppsssssssssss",
            "MMmppsssssssssss",
            "..Mmppssssssssss",
            "...Mmpssssssssss",
            "....MmpsSsssssss",
            "....Mmpsssssssss"
        ]]
    },
    sand_water_inner_se: {
        size: 16,
        palette: 'earth',
        contourFoam: true,
        layers: [[
            "ssssssssssssssss",
            "ssSsssssssssssss",
            "ssssssssssssssss",
            "ssssspssssssssss",
            "ssssssssssssssss",
            "ssssssssssSsssss",
            "ssssssssssssssss",
            "ssSsssssssssssss",
            "ssssssssssssssss",
            "sssssssssssssppp",
            "ssssssssssspppmm",
            "sssssssssssppmMM",
            "ssssssssssppmM..",
            "sssssssssspmM...",
            "ssSsssssspmM....",
            "ssssssssspmM...."
        ]]
    },

    // Building & Interior Tiles
    tile_void: {
        size: 16,
        palette: 'building',
        layers: [new Array(16).fill("vvvvvvvvvvvvvvvv")]
    },
    tile_wood_floor: {
        size: 16,
        palette: 'building',
        layers: [[
            "dddddddddddddddd",
            "WWWWWWWWWWWWWWWW",
            "wwwwwwwwwwwwwwww",
            "wwwwwwwdwwwwwwww",
            "dddddddddddddddd",
            "WWWWWWWWWWWWWWWW",
            "wwwwwwwwwwwwwwww",
            "wwdwwwwwwwwwwwww",
            "dddddddddddddddd",
            "WWWWWWWWWWWWWWWW",
            "wwwwwwwwwwwwwwww",
            "wwwwwwwwwwwwdwww",
            "dddddddddddddddd",
            "WWWWWWWWWWWWWWWW",
            "wwwwwwwwwwwwwwww",
            "wwwwdwwwwwwwwwww"
        ]]
    },
    tile_interior_wall: {
        size: 16,
        palette: 'building',
        layers: [[
            "kkkkkkkkkkkkkkkk",
            "PPPPPPPPPPPPPPPP",
            "pppppppppppppppp",
            "pppppppppppppppp",
            "pppppppppppppppp",
            "pppppppppppppppp",
            "pppppppppppppppp",
            "pppppppppppppppp",
            "kkkkkkkkkkkkkkkk",
            "dddddddddddddddd",
            "wwwwwwwwwwwwwwww",
            "wwwwwwwwwwwwwwww",
            "dddddddddddddddd",
            "WWWWWWWWWWWWWWWW",
            "wwwwwwwwwwwwwwww",
            "kkkkkkkkkkkkkkkk"
        ]]
    },

    // === 1. TOP ROOF TILE (15% DARKENED REAR PLANKS + 10% RIDGE LOG + START OF 75% FRONT PLANKS) ===
    tile_roof_top_mid: {
        size: 16,
        palette: 'building',
        layers: [[
            // Top 15% (5px): Darkened rear vertical planks (behind ridge)
            "wwkwwkwwkwwkwwkk",
            "wdkwdkwdkwdkwdkk",
            "wwkwwkwwkwwkwwkk",
            "wdkwdkwdkwdkwdkk",
            "kkkkkkkkkkkkkkkk",

            // Next 10% (3px): Top horizontal ridge log (bottom edge brightened for sun!)
            "kkkkkkkkkkkkkkkk", // Dark top bark edge
            "wwwwwwwwwwwwwwww", // Warm log core
            "LLLLLLLLLLLLLLLL", // Lowest part brightened (sun shining down!)

            // Start of lower 75% front roof: 2px-wide vertical planks
            "WwkWwkWwkWwkWwkk",
            "WwkWwkWwkWwkWwkk",
            "WwkWwkWwkWwkWwkk",
            "WwkWwkWwkWwkWwkk",
            "WwkWwkWwkWwkWwkk",
            "WwkWwkWwkWwkWwkk",
            "WwkWwkWwkWwkWwkk",
            "WwkWwkWwkWwkWwkk"
        ]]
    },

    // === 2. MAIN FRONT ROOF SLOPE (FULL 16PX OF 2PX-WIDE VERTICAL PLANKS) ===
    tile_roof: {
        size: 16,
        palette: 'building',
        layers: [[
            "WwkWwkWwkWwkWwkk",
            "WwkWwkWwkWwkWwkk",
            "LwkWwkWwkWLkWwkk",
            "WwkWwkWdkWwkWwkk",
            "WwkWLkWwkWwkWwkk",
            "WwkWwkWwkWwkWwkk",
            "WdkWwkWwkWwkWLkk",
            "WwkWwkWwkWwkWwkk",
            "WwkWwkWLkWwkWwkk",
            "WwkWwkWwkWwkWwkk",
            "WLkWwkWwkWdkWwkk",
            "WwkWwkWwkWwkWwkk",
            "WwkWdkWwkWwkWwkk",
            "WwkWwkWwkWLkWwkk",
            "WwkWwkWwkWwkWwkk",
            "kkkkkkkkkkkkkkkk" // Drip-edge shadow line at base of planks
        ]]
    },

    // === 3. LOWER ROOF SECTION: LOG CUT ENDS ACROSS + LOG WALL CONTINUATION ===
    tile_roof_eaves: {
        size: 16,
        palette: 'building',
        layers: [[
            // Top 4px: 4x4 log cut ends (2x2 light wood core + dark bark) going across
            "kddkkddkkddkkddk",
            "dLLddLLddLLddLLd",
            "dLLddLLddLLddLLd",
            "kddkkddkkddkkddk",

            // Bottom 12px: Seamless continuation of the horizontal log walls
            "kkkkkkkkkkkkkkkk",
            "WWWWWWWWWWWWWWWW", // Log: Sunlit top
            "wwwwwwwwwwwwwwww", // Log: Shaded bottom
            "kkkkkkkkkkkkkkkk",
            "kkkkkkkkkkkkkkkk",
            "WWWLWWWWWWWWWWWW", // Log: Sunlit top
            "wwwdwwwwwwwwwwww", // Log: Shaded bottom
            "kkkkkkkkkkkkkkkk",
            "kkkkkkkkkkkkkkkk",
            "WWWWWWWWWWWWLWWW", // Log: Sunlit top
            "wwwwwwwwwwwwdwww", // Log: Shaded bottom
            "kkkkkkkkkkkkkkkk"
        ]]
    },

    // === 4. LOWER ROOF SECTION (LEFT CORNER): LOG CUT ENDS ACROSS + VERTICAL CORNER ENDS ===
    tile_roof_eaves_left: {
        size: 16,
        palette: 'building',
        layers: [[
            // Top 4px: Cut log ends going across
            "kddkkddkkddkkddk",
            "dLLddLLddLLddLLd",
            "dLLddLLddLLddLLd",
            "kddkkddkkddkkddk",

            // Bottom 12px: Left corner continues vertical cut ends, right continues horizontal logs
            "kddkkkkkkkkkkkkk",
            "dLLdWWWWWWWWLWWW",
            "dLLdwwwwwwwwdwww",
            "kddkkkkkkkkkkkkk",
            "kddkkkkkkkkkkkkk",
            "dLLdWWWLWWWWWWWW",
            "dLLdwwwdwwwwwwww",
            "kddkkkkkkkkkkkkk",
            "kddkkkkkkkkkkkkk",
            "dLLdWWWWWWWWWWLW",
            "dLLdwwwwwwwwwwdw",
            "kddkkkkkkkkkkkkk"
        ]]
    },

    // === 5. LOWER ROOF SECTION (RIGHT CORNER): LOG CUT ENDS ACROSS + VERTICAL CORNER ENDS ===
    tile_roof_eaves_right: {
        size: 16,
        palette: 'building',
        layers: [[
            // Top 4px: Cut log ends going across
            "kddkkddkkddkkddk",
            "dLLddLLddLLddLLd",
            "dLLddLLddLLddLLd",
            "kddkkddkkddkkddk",

            // Bottom 12px: Right corner continues vertical cut ends, left continues horizontal logs
            "kkkkkkkkkkkkkddk",
            "WWWWWWWWLWWWdLLd",
            "wwwwwwwwdwwwdLLd",
            "kkkkkkkkkkkkkddk",
            "kkkkkkkkkkkkkddk",
            "WWWLWWWWWWWWdLLd",
            "wwwdwwwwwwwwdLLd",
            "kkkkkkkkkkkkkddk",
            "kkkkkkkkkkkkkddk",
            "WWWWWWWWWWLWdLLd",
            "wwwwwwwwwwdwdLLd",
            "kkkkkkkkkkkkkddk"
        ]]
    },

    // === UPPER LOG WALL / SIDING (STACKS VERTICALLY WITH 2PX JOINTS) ===
    tile_wood_siding: {
        size: 16,
        palette: 'building',
        layers: [[
            "kkkkkkkkkkkkkkkk",
            "WWWWWWWWWWWWLWWW",
            "wwwwwwwwwwwwdwww",
            "kkkkkkkkkkkkkkkk",
            "kkkkkkkkkkkkkkkk",
            "WWWWWLWWWWWWWWWW",
            "wwwwwdwwwwwwwwww",
            "kkkkkkkkkkkkkkkk",
            "kkkkkkkkkkkkkkkk",
            "WWWWWWWWWWWWWWWW",
            "wwwwwwwwwwwwwwww",
            "kkkkkkkkkkkkkkkk",
            "kkkkkkkkkkkkkkkk",
            "WWLWWWWWWWWWWWWW",
            "wwdwwwwwwwwwwwww",
            "kkkkkkkkkkkkkkkk"
        ]]
    },

    // === CABIN LOG WALL ===
    tile_house_wall: {
        size: 16,
        palette: 'building',
        layers: [[
            "kkkkkkkkkkkkkkkk",
            "WWWWWWWWLWWWWWWW",
            "wwwwwwwwdwwwwwww",
            "kkkkkkkkkkkkkkkk",
            "kkkkkkkkkkkkkkkk",
            "WWWLWWWWWWWWWWWW",
            "wwwdwwwwwwwwwwww",
            "kkkkkkkkkkkkkkkk",
            "kkkkkkkkkkkkkkkk",
            "WWWWWWWWWWWWLWWW",
            "wwwwwwwwwwwwdwww",
            "kkkkkkkkkkkkkkkk",
            "kkkkkkkkkkkkkkkk",
            "WWWWWWLWWWWWWWWW",
            "wwwwwwdwwwwwwwww",
            "kkkkkkkkkkkkkkkk"
        ]]
    },

    // === LEFTMOST WALL: 4x4 CUT LOG ENDS (2x2 LIGHT WOOD CORE + DARK BARK) ===
    tile_house_wall_left: {
        size: 16,
        palette: 'building',
        layers: [[
            "kddkkkkkkkkkkkkk",
            "dLLdWWWWWWWWLWWW",
            "dLLdwwwwwwwwdwww",
            "kddkkkkkkkkkkkkk",
            "kddkkkkkkkkkkkkk",
            "dLLdWWWLWWWWWWWW",
            "dLLdwwwdwwwwwwww",
            "kddkkkkkkkkkkkkk",
            "kddkkkkkkkkkkkkk",
            "dLLdWWWWWWWWWWLW",
            "dLLdwwwwwwwwwwdw",
            "kddkkkkkkkkkkkkk",
            "kddkkkkkkkkkkkkk",
            "dLLdWWWWWWLWWWWW",
            "dLLdwwwwwwdwwwww",
            "kddkkkkkkkkkkkkk"
        ]]
    },

    // === RIGHTMOST WALL: 4x4 CUT LOG ENDS (2x2 LIGHT WOOD CORE + DARK BARK) ===
    tile_house_wall_right: {
        size: 16,
        palette: 'building',
        layers: [[
            "kkkkkkkkkkkkkddk",
            "WWWWWWWWLWWWdLLd",
            "wwwwwwwwdwwwdLLd",
            "kkkkkkkkkkkkkddk",
            "kkkkkkkkkkkkkddk",
            "WWWLWWWWWWWWdLLd",
            "wwwdwwwwwwwwdLLd",
            "kkkkkkkkkkkkkddk",
            "kkkkkkkkkkkkkddk",
            "WWWWWWWWWWLWdLLd",
            "wwwwwwwwwwdwdLLd",
            "kkkkkkkkkkkkkddk",
            "kkkkkkkkkkkkkddk",
            "WWWWWWLWWWWWdLLd",
            "wwwwwwdwwwwwdLLd",
            "kkkkkkkkkkkkkddk"
        ]]
    },

    // === CABIN LOG WINDOW ===
    tile_house_window: {
        size: 16,
        palette: 'building',
        layers: [[
            "kkkkkkkkkkkkkkkk",
            "WWWWWWWWWWWWWWWW",
            "wwwwwwwwwwwwwwww",
            "kkkkkkkkkkkkkkkk",
            "kkkWWWWWWWWWWkkk",
            "WWkkGGGkkGGGkkWW",
            "wwkkgGgkkgggkkww",
            "kkkkkkkkkkkkkkkk",
            "kkkkkkkkkkkkkkkk",
            "WWkkgGgkkgggkkWW",
            "wwkkgggkkgggkkww",
            "kkkddddddddddkkk",
            "kkkkkkkkkkkkkkkk",
            "WWWWWWLWWWWWWWWW",
            "wwwwwwdwwwwwwwww",
            "kkkkkkkkkkkkkkkk"
        ]]
    },

    tile_plaster_wall: {
        size: 16,
        palette: 'building',
        layers: [[
            "kkkkkkkkkkkkkkkk",
            "PPPPPPPPPPPPPPPP",
            "pppppppppppppppp",
            "pppppppppppppppp",
            "pppppppppppppppp",
            "pppppppppppppppp",
            "pppppppppppppppp",
            "pppppppppppppppp",
            "pppppppppppppppp",
            "pppppppppppppppp",
            "pppppppppppppppp",
            "pppppppppppppppp",
            "pppppppppppppppp",
            "dddddddddddddddd",
            "dddddddddddddddd",
            "kkkkkkkkkkkkkkkk"
        ]]
    },

    tile_stone_building_wall: {
        size: 16,
        palette: 'stone',
        layers: [[
            "kkkkkkkkkkkkkkkk",
            "SSSSSSSkSSSSSSSS",
            "ssssssskssssssss",
            "dddddddkdddddddd",
            "ssskssssssskssss",
            "SSSkSSSSSSSkSSSS",
            "dddkdddddddkdddd",
            "kkkkkkkkkkkkkkkk",
            "SSSSSSSkSSSSSSSS",
            "ssssssskssssssss",
            "dddddddkdddddddd",
            "ssskssssssskssss",
            "SSSkSSSSSSSkSSSS",
            "dddkdddddddkdddd",
            "dddddddddddddddd",
            "kkkkkkkkkkkkkkkk"
        ]]
    },

    tile_fort_wall: {
        size: 16,
        palette: 'stone',
        layers: [[
            "kaaaakaaaaakaaak",
            "kSSSSkSSSSSkSSSk",
            "kssssksssssksssk",
            "kkkkkkkkkkkkkkkk",
            "SSSSSSSkSSSSSSSS",
            "ssssssskssssssss",
            "dddddddkdddddddd",
            "ssskssssssskssss",
            "SSSkSSSSSSSkSSSS",
            "dddkdddddddkdddd",
            "kkkkkkkkkkkkkkkk",
            "SSSSSSSkSSSSSSSS",
            "ssssssskssssssss",
            "dddddddddddddddd",
            "dddddddddddddddd",
            "kkkkkkkkkkkkkkkk"
        ]]
    },

    tile_barn_wall: {
        size: 16,
        palette: 'building',
        layers: [[
            "kkkkkkkkkkkkkkkk",
            "RRRRRRRRRRRRRRRR",
            "rrrrrrrrrrrrrrrr",
            "rWrrrrrrrrrrrrWr",
            "rrWrrrrrrrrrrWrr",
            "rrrWrrrrrrrrWrrr",
            "rrrrWrrrrrrWrrrr",
            "rrrrrWrrrrWrrrrr",
            "rrrrrrWrrWrrrrrr",
            "rrrrrWrrrrWrrrrr",
            "rrrrWrrrrrrWrrrr",
            "rrrWrrrrrrrrWrrr",
            "rrWrrrrrrrrrrWrr",
            "rWrrrrrrrrrrrrWr",
            "rrrrrrrrrrrrrrrr",
            "kkkkkkkkkkkkkkkk"
        ]]
    },

    tile_door_closed: {
        size: 16,
        palette: 'building',
        layers: [[
            "kkkkkkkkkkkkkkkk",
            "kddddddddddddddk",
            "kdWWWWWWWWWWWWdk",
            "kdWwwwwwwwwwwWdk",
            "kdWwwwwwwwwwwWdk",
            "kdWwwwwwwwwwwWdk",
            "kdWwwwwwwwwwwWdk",
            "kdWwwwwwwwwPPWdk",
            "kdWwwwwwwwwPPWdk",
            "kdWwwwwwwwwwwWdk",
            "kdWwwwwwwwwwwWdk",
            "kdWwwwwwwwwwwWdk",
            "kdWwwwwwwwwwwWdk",
            "kdWwwwwwwwwwwWdk",
            "kdWddddddddddWdk",
            "kkkkkkkkkkkkkkkk"
        ]]
    },

    tile_door_open: {
        size: 16,
        palette: 'building',
        layers: [[
            "kkkkkkkkkkkkkkkk",
            "kddWWWWWWWWWWddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddkkkkkkkkkkddk"
        ]]
    },

    tile_barn_door_closed: {
        size: 16,
        palette: 'building',
        layers: [[
            "kkkkkkkkkkkkkkkk",
            "kdRRRRRRRRRRRRdk",
            "kdRrrWrrrrWrrRdk",
            "kdRrrrWrrWrrrRdk",
            "kdRrrrrWWrrrrRdk",
            "kdRrrrrWWrrrrRdk",
            "kdRrrrWrrWrrrRdk",
            "kdRrrWrrrrWrrRdk",
            "kdRrrrrrrrrrrRdk",
            "kdRrrWrrrrWrrRdk",
            "kdRrrrWrrWrrrRdk",
            "kdRrrrrWWrrrrRdk",
            "kdRrrrrWWrrrrRdk",
            "kdRrrrWrrWrrrRdk",
            "kdRddddddddddRdk",
            "kkkkkkkkkkkkkkkk"
        ]]
    },

    tile_barn_door_open: {
        size: 16,
        palette: 'building',
        layers: [[
            "kddkkkkkkkkkkddk",
            "kddWWWWWWWWWWddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddwwwwwwwwwwddk",
            "kddkkkkkkkkkkddk"
        ]]
    },

    // === DESTRUCTIBLE HOUSE CRACKS & BREACH HOLES ===
    overlay_crack_1: {
        size: 16,
        palette: 'building',
        layers: [[
            "................",
            "................",
            "................",
            "................",
            "......k.........",
            ".......kk.......",
            "........k..k....",
            ".......kLk......",
            "......k.k.......",
            ".....k..k.......",
            "........k.......",
            "................",
            "................",
            "................",
            "................",
            "................"
        ]]
    },

    overlay_crack_2: {
        size: 16,
        palette: 'building',
        layers: [[
            "................",
            "................",
            "....k.......k...",
            ".....k.....k....",
            ".....kk...k.....",
            "......kk.k......",
            "....k..kLk..k...",
            ".....kkLkLkk....",
            "......k.kk......",
            ".....k..k.k.....",
            "....k...k..k....",
            "...k....k...k...",
            "........k.......",
            "................",
            "................",
            "................"
        ]]
    },

    overlay_crack_3: {
        size: 16,
        palette: 'building',
        layers: [[
            "................",
            "..k..........k..",
            "...k...k....k...",
            "...kk..k...k....",
            "....kk.kk.kk....",
            ".k...kkLkkL.....",
            "..kk.kLkkd.k.k..",
            "....kkdkkLkk....",
            "...k.kkLkk..k...",
            "..k.kk.k.kk..k..",
            "....k..k..kk....",
            "...k..kk...kk...",
            "..k...k.....kk..",
            "......k......k..",
            "................",
            "................"
        ]]
    },

    overlay_crack_4: {
        size: 16,
        palette: 'building',
        layers: [[
            ".k....k....k....",
            "..k...k...k...k.",
            "...kk.kk.kk..k..",
            "k...kkdkkk..kk..",
            ".kk.kLkkkLkkk...",
            "..kkkkkdkkLkk.k.",
            "...kkLkkkkdkkk..",
            "k..kdkkkkkkLkk..",
            ".kkkLkkkdkkkk.k.",
            "..kk.kkkkLkkk...",
            "...k.kkLkk.kkk..",
            "..kk.k.kk...kk..",
            ".k..kk..k....kk.",
            "....k...kk....k.",
            "...k.....k......",
            "................"
        ]]
    },

    tile_wall_breach: {
        size: 16,
        palette: 'building',
        layers: [[
            "kkkkkkkkkkkkkkkk",
            "WWWWkkWWWWkkWWWW",
            "wwwkLLkwwkLLkwww",
            "kkdkdddkkdddkdkk",
            "WWk..........kWW",
            "wLk..........kLw",
            "kdk..........kdk",
            "Wk............kW",
            "wk............kw",
            "kdk..........kdk",
            "WWLk........kLWW",
            "wwdk........kdww",
            "kkk..........kkk",
            "WLk..........kLW",
            "wdk..........kdw",
            "kkk..........kkk"
        ]]
    },

    overlay_breach_interior: {
        size: 16,
        palette: 'building',
        layers: [[
            "kkkk........kkkk",
            "kddk........kddk",
            "kWWL........LWWk",
            "kwwk........kwwk",
            "kkk..L.......kkk",
            "kL............Lk",
            "kd............dk",
            "k..............k",
            "k..............k",
            "kd.....d......dk",
            "kL............Lk",
            "kkk.......L..kkk",
            "kWWk........kWWk",
            "kwwL........Lwwk",
            "kddk........kddk",
            "kkkk........kkkk"
        ]]
    },

    tile_castle_nw: {
        size: 16,
        palette: 'stone',
        layers: [[
            "kkkkkkkkkkkkkkkk",
            "ksssssssssssssss",
            "ksSSSSSSSkSSSSSS",
            "ksSsssssskssssss",
            "kskkkkkkkkaaaaaa",
            "kskSSSSSSSSSSSSS",
            "kskSssssssssssss",
            "ksksdddddddddddd",
            "ksksdddddddddddd",
            "ksksdddddddddddd",
            "ksksdddddddddddd",
            "ksksdddddddddddd",
            "ksksdddddddddddd",
            "ksksdddddddddddd",
            "ksksdddddddddddd",
            "ksksdddddddddddd"
        ]]
    },

    tile_castle_ne: {
        size: 16,
        palette: 'stone',
        layers: [[
            "kkkkkkkkkkkkkkkk",
            "sssssssssssssssk",
            "SSSSSSSkSSSSSSsk",
            "sssssssksssssssk",
            "aaaaaakkkkkkkkkk",
            "SSSSSSSSSSSSSksk",
            "ssssssssssssSksk",
            "ddddddddddddsksk",
            "ddddddddddddsksk",
            "ddddddddddddsksk",
            "ddddddddddddsksk",
            "ddddddddddddsksk",
            "ddddddddddddsksk",
            "ddddddddddddsksk",
            "ddddddddddddsksk",
            "ddddddddddddsksk"
        ]]
    },

    tile_castle_sw: {
        size: 16,
        palette: 'stone',
        layers: [[
            "ksksdddddddddddd",
            "ksksdddddddddddd",
            "ksksdddddddddddd",
            "ksksdddddddddddd",
            "ksksdddddddddddd",
            "ksksdddddddddddd",
            "ksksdddddddddddd",
            "ksksdddddddddddd",
            "ksksdddddddddddd",
            "ksksdddddddddddd",
            "kskSSSSSSSSSSSSS",
            "kskkkkkkkkaaaaaa",
            "ksSsssssskssssss",
            "ksSSSSSSSkSSSSSS",
            "ksssssssssssssss",
            "kkkkkkkkkkkkkkkk"
        ]]
    },

    tile_castle_se: {
        size: 16,
        palette: 'stone',
        layers: [[
            "ddddddddddddsksk",
            "ddddddddddddsksk",
            "ddddddddddddsksk",
            "ddddddddddddsksk",
            "ddddddddddddsksk",
            "ddddddddddddsksk",
            "ddddddddddddsksk",
            "ddddddddddddsksk",
            "ddddddddddddsksk",
            "ddddddddddddsksk",
            "SSSSSSSSSSSSSksk",
            "aaaaaakkkkkkkkkk",
            "sssssssksssssssk",
            "SSSSSSSkSSSSSSsk",
            "sssssssssssssssk",
            "kkkkkkkkkkkkkkkk"
        ]]
    },
    // === RUINED & DESECRATED GROUND DECALS ===
    ruin_wood_1x1: {
        size: 16,
        palette: 'ruin',
        layers: [[
            "...eEe....eEe...",
            "..eEEee..eeEEe..",
            ".eEdwWee.eEeeEe.",
            "eEedWdekeeEwdEe.",
            "eEeeeaaeeeedwEee",
            ".eEeakaeEeEeeEe.",
            "..eEdwWkeEdwEe..",
            ".eEedWdeeEdWde..",
            "eEeekaaeEeeeeEee",
            "eEedwEeakaeEdwe.",
            ".eEedWdeEeedWde.",
            "..eEeeeeeEdwEe..",
            "...eEeeEeeeEe...",
            "....eeE.eEee....",
            "......e..e......",
            "................"
        ]]
    },

    ruin_scorch_1x1: {
        size: 16,
        palette: 'ruin',
        layers: [[
            "....e......e....",
            "..eeaa....aaee..",
            ".eaAAaa..aaAAae.",
            ".eaakAAaaAAkaae.",
            "eAakdkAaaAkaAae.",
            "eAaakkkAAkkkaAe.",
            ".eaakwkkkkwkaae.",
            ".eAaakkkkkkaAae.",
            ".eaakkkdAkkkAae.",
            "eAakdwkkkkkaAae.",
            ".eaAkaakAAkaaae.",
            "..eaaaAAAAaaae..",
            "...eeaa..aaee...",
            "....e......e....",
            "................",
            "................"
        ]]
    },

    ruin_desecrated_1x1: {
        size: 16,
        palette: 'ruin',
        layers: [[
            "...ee......ee...",
            "..eEre....eEre..",
            ".eErrree.eErre..",
            "eErkrrreeeEbwde.",
            "eEerrraaaeeedwe.",
            ".eErakrrreEerre.",
            "..eErrrrkrreee..",
            ".eEbdeerrkrrEe..",
            "eEedweerrrrrre..",
            "eEerrraaarrrEee.",
            ".eErkrrreeEbwde.",
            "..eErre..eErre..",
            "...eEe....eEe...",
            "....e......e....",
            "................",
            "................"
        ]]
    },

    ruin_wood_2x2: {
        size: 32,
        palette: 'ruin',
        layers: [[
            "......ee..........ee............",
            "....eeEEee......eeEEee..........",
            "...eEEeeEEe....eEEdeEEe.........",
            "..eEedwWWdeee.eEedwWdeEe........",
            ".eEeekdddeEEeeEEeeaaeeEEe.......",
            ".eEeeEaaeeedwWWdeEakaeEEee......",
            "eEEedwWdeEeedddkEedwWdeEEee.....",
            "eEeedddkeeEEaaeeEeedddeeEEe.....",
            ".eEEeaaeEedwWWdeEEeaaeEedwEe....",
            ".eEedwWdeEeedddkeEaaeeEedWde....",
            "eEEedddkeeEekkaeEedwWdeEedde....",
            "eEeeEaaeEEedwWWdeEedddkeEEee....",
            ".eEeeaaeeEeedddkeEeaakeeEEe.....",
            "..eEedwWdeEEaaeeEedwWdeEEe......",
            "..eEedddkeeEedwWdeEedddke.......",
            ".eEEeaaeEEeedddkEEeaaeEEe.......",
            ".eEedwWdeEeeaaeeEedwWdeEEe......",
            "eEEedddkeEedwWdeEeedddkEEee.....",
            "eEeeEaaeEEedddkeEEaaeeEedwEe....",
            ".eEEeaaeEeeaaeeEedwWdeEedWde....",
            "..eEedwWdeEedwWdeEedddkeEde.....",
            "..eEedddkeEedddkEEeaaeEEee......",
            ".eEEeeaaeEEeaaeEedwWdeEEe.......",
            ".eEedwWdeEedwWdeEedddkeEe.......",
            "..eEedddkeEedddkeEEaaee.........",
            "...eEEaaeEEeaaeEedwWde..........",
            "....eeEEeeEEeeEeeddde...........",
            "......eeE.eeEEeeEee.............",
            "........e....eeEe...............",
            "................................",
            "................................",
            "................................"
        ]]
    },

    ruin_stone_2x2: {
        size: 32,
        palette: 'ruin',
        layers: [[
            ".......eee........eee...........",
            ".....eeEEee.....eeEEee..........",
            "....eEekSSeEe..eEeSskEe.........",
            "...eEekSSskEEeeEekSSskEe........",
            "..eEeeksskeEEeeEeeksskeEe.......",
            "..eEeeEaaeeekSSskeeaaeeEEe......",
            ".eEEekSSskEeeksskeEkSSskEEe.....",
            ".eEeeksskeEeeccccEeeksskeEe.....",
            "eEEeeEaaeeEccccccccEeeaaeeEe....",
            "eEekSSskeEcccccccccccEkSSskEe...",
            ".eEeksskeccccccccccccceeksske...",
            ".eEeEaaecccccSSsccccccceEaaee...",
            "eEEekSSscccccSSskcccccckSSske...",
            "eEeeksskeccccccccccccceksske....",
            ".eEeeaaeeccccccccccccceEaaee....",
            "..eEekSSsccccccccccccckSSskEe...",
            "..eEeksskecccccccccccceksskeEe..",
            ".eEEeEaaeeEcccccccccEeEaaeeEEe..",
            ".eEekSSskEeEcccccccEeekSSskEEe..",
            "eEEeksskeEEeeEaaeeEEeeksskeEe...",
            "eEeeEaaeeEkSSskEekSSskEaaeeEe...",
            ".eEEekSSskeeksskeeksskeEkSSke...",
            "..eEeksskeEEeaaeEEeaaeEeksske...",
            "..eEeeaaeeEkSSskeEkSSskEeaaee...",
            "...eEEkSSskeeksskeeksskeEEe.....",
            "....eEeksskeEEaaeeEEaaeeEe......",
            ".....eeEEaaeeEEeeEEeeEEe........",
            ".......eeEEee..eeEEee...........",
            ".........ee......ee.............",
            "................................",
            "................................",
            "................................"
        ]]
    },
    ruin_house_logs: {
        size: 16,
        palette: 'ruin',
        layers: [[
            "...eEe....eEe...",
            "..eEkdde.eeEEe..",
            ".eEdLLdeeeEeeEe.",
            "eEedLLdekeedwEee",
            "eEeddddeeeedwWde",
            ".eEeaakWWWWwddke",
            "..eEedLLLLLLwde.",
            ".eEedwWWWWWWdde.",
            "eEeeekddddddkaae",
            "eEedwWeEaaeeEee.",
            ".eEedWdeeekddk..",
            "..eEeedwWedLLd..",
            "...eEedWdedLLd..",
            "....eeEEeedddk..",
            "......e..e..e...",
            "................"
        ]]
    },

    ruin_house_beams: {
        size: 16,
        palette: 'ruin',
        layers: [[
            "..eEe......eEe..",
            ".eEEeekd..eeEEe.",
            "eEedWWLdeeeEdwEe",
            "eEedwwWdekeedWde",
            ".eEeekddkaeeedde",
            "..eEeaaeeedWLLde",
            ".eEedwWWdedwWWde",
            "eEeedWLLdeekddke",
            "eEeeekddkeeaaee.",
            ".eEedWdeEedwWee.",
            "..eEedwdeEedWde.",
            ".eEedWdeeeeedde.",
            "..eEeddeEedwWee.",
            "...eEeEEeeEee...",
            ".....e..e..e....",
            "................"
        ]]
    },

    ruin_house_rubble: {
        size: 16,
        palette: 'ruin',
        layers: [[
            "...eEe...eEe....",
            "..eEEee.eeAAe...",
            ".eEaakeedwWLee..",
            "eEeaAkaedWwwde..",
            "eEeeaaeekdddkEe.",
            ".eEdwWeeeaakEEe.",
            "..edWLLwdeEeaAe.",
            ".eEedwwWdeeEaaee",
            "eEeeekddkeedwWee",
            "eEeaaeeEeedWLLde",
            ".eEakaeEeedwwde.",
            "..eEaaeeEedddke.",
            "...eEEeeEedwEe..",
            "....eeE..eEEe...",
            "......e...ee....",
            "................"
        ]]
    }
};