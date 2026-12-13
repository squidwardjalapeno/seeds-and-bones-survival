// shared/sprites/items.js

export const ITEM_SPRITES = {
    wood_log: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            [
                "................",
                "................",
                "................",
                "................",
                "....kkkkkkkk....",
                "...kWWWWWWWWk...",
                "...kLwwwwwwWk...",
                "...kwwwwwwwwk...",
                "....kkkkkkkk...."
            ],
            [
                "................",
                "................",
                "................",
                "................",
                "....kkkkkkkk....",
                "...kLLLLLLLLk...",
                "...kLWLLLLWLk...",
                "....kkkkkkkk...."
            ]
        ]
    },

    wood_wall: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            [
                "................",
                "................",
                "................",
                "...kkkkkkkkkk...",
                "...kWWWWWWWWk...",
                "...kwwwwwwwwk...",
                "...kWWWWWWWWk...",
                "...kwwwwwwwwk...",
                "...kkkkkkkkkk..."
            ],
            [
                "................",
                "................",
                "................",
                "...kkkkkkkkkk...",
                "...kLLLLLLLLk...",
                "...kWWWWWWWWk...",
                "...kLLLLLLLLk...",
                "...kkkkkkkkkk..."
            ]
        ]
    },

    wood_door: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            [
                "................",
                "....kkkkkkkk....",
                "....kWWWWWWk....",
                "....kWLLLLWk....",
                "....kWLLLLWk....",
                "....kWLLLgWk....",
                "....kWLLLLWk....",
                "....kWwwwwWk....",
                "....kkkkkkkk...."
            ],
            [
                "................",
                "....kkkkkkkk....",
                "....kLLLLLLk....",
                "....kLWWWWLk...."
            ]
        ]
    },

    iron_ore: {
        size: 16,
        palette: 'ore',
        sliceStep: 1,
        layers: [
            [
                "................",
                "................",
                "................",
                ".....kkkkkk.....",
                "....ksSSSSsk....",
                "...ksSRrSSssk...",
                "...kssSSrrssk...",
                "...ksSRRSSssk...",
                "....kssssssk....",
                ".....kkkkkk.....",
                "................"
            ],
            [
                "................",
                "................",
                "................",
                "......kkkk......",
                ".....kSSRRk.....",
                "....ksSRRSSk....",
                "....kssSSssk....",
                ".....kssssk.....",
                "......kkkk......"
            ],
            [
                "................",
                "................",
                "................",
                "................",
                "......kkkk......",
                ".....kSShhk.....".replace(/h/g, 'R'),
                "......kkkk......"
            ]
        ]
    },

    iron_ingot: {
        size: 16,
        palette: 'metal',
        sliceStep: 1,
        layers: [
            {
                repeat: 2,
                rows: [
                    "................",
                    "................",
                    "................",
                    "................",
                    "....kkkkkkkk....",
                    "...kddddddddk...",
                    "...kddddddddk...",
                    "....kkkkkkkk...."
                ]
            },
            {
                repeat: 2,
                rows: [
                    "................",
                    "................",
                    "................",
                    "................",
                    ".....kkkkkk.....",
                    "....kmmmmhhk....",
                    "....kmmmmmmk....",
                    ".....kkkkkk....."
                ]
            }
        ]
    },

    weapon_dagger: {
        size: 16,
        palette: 'metal',
        sliceStep: 1,
        hilt: { x: 8, y: 12, z: 1 },
        layers: [
            [
                ".......kk.......",
                "......khhk......",
                "......kmhk......",
                "......dmhk......",
                "......dmhk......",
                "......dmhk......",
                ".....ddmmdd.....",
                "....kggggggk....",
                ".......ww.......",
                ".......ww.......",
                ".......kk......."
            ],
            [
                "................",
                ".......hh.......",
                ".......mh.......",
                ".......mh.......",
                ".......mh.......",
                ".......mh.......",
                "......dmmh......",
                ".....kggggk.....",
                ".......ww.......",
                ".......ww......."
            ]
        ]
    },

    key: {
        size: 16,
        palette: 'gold',
        sliceStep: 1,
        layers: [
            [
                ".....kkkkkk.....",
                "....kmmhhmmk....",
                "...kmhk..khm....",
                "...kmhk..khm....",
                "....kmmddmmk....",
                ".....kkmmkk.....",
                ".......mm.......",
                ".......mmhh.....",
                ".......mm.......",
                ".......mmh......",
                ".......kk......."
            ]
        ]
    },

    squirrel_dead: {
        size: 8,
        palette: 'wildlife',
        sliceStep: 1,
        layers: [[
            "xxxxxxxx",
            "xxxxxxxx",
            "xxxgxgxx",
            "xxdodxxx",
            "xxdooxxx",
            "xxdxboxx",
            "xxxxxxxx",
            "xxxxxxxx"
        ]]
    },
    squirrel_leather: {
        size: 16,
        palette: 'butcher',
        sliceStep: 1,
        layers: [
            [
                "................",
                "....kk....kk....",
                "...kddk..kddk...",
                "...kddkkkkddk...",
                "....kddddddk....",
                "....kddddddk....",
                "...kddddddddk...",
                "...kddddddddk...",
                "....kddddddk....",
                "...kddkddkddk...",
                "...kdk....kdk...",
                "....k......k...."
            ],
            [
                "................",
                "....kk....kk....",
                "...kOOk..kOOk...",
                "...kOOkkkkOOk...",
                "....kOOOOOOk....",
                "....kOOooOOk....",
                "...kOOooooOOk...",
                "...kOooooooOk...",
                "....kooddook....",
                "...kOoddddoOk...",
                "...kOk....kOk...",
                "....k......k...."
            ]
        ]
    },

    squirrel_meat: {
        size: 16,
        palette: 'butcher',
        sliceStep: 1,
        layers: [
            [
                "................",
                ".....kkkkkk.....",
                "...kkrrrrrrkk...",
                "..krrrrrrrrrrk..",
                "..krrrrwrrrrrk..",
                "..krrrrrrrrrk...",
                "...krrrrrrrrk...",
                "....kkkkkWWk....",
                ".......kWWwk....",
                "........kkkk...."
            ],
            [
                "................",
                ".....kkkkkk.....",
                "...kkRRRRRRkk...",
                "..kRRppRppRRRk..",
                "..kRRRRwRRRRrk..",
                "..kRRRrwrrrrk...",
                "...krrrrrrrrk...",
                "....kkkkkwwk....",
                ".......kwwWk....",
                "........kkkk...."
            ]
        ]
    },
    wood_plank: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            [
                "................",
                "................",
                "................",
                "....kkkkkkkkk...",
                "...kWWWWWWWWk...",
                "...kWwwwwwwWk...",
                "...kWWWWWWWWk...",
                "....kkkkkkkkk...",
                "...kkkkkkkkk....",
                "..kWWWWWWWWk....",
                "..kwwwwwwwwk....",
                "...kkkkkkkkk...."
            ],
            [
                "................",
                "................",
                "................",
                "....kkkkkkkkk...",
                "...kLLLLLLLLk...",
                "...kLWLLLLWLk...",
                "....kkkkkkkkk...",
                "...kkkkkkkkk....",
                "..kLLLLLLLLk....",
                "..kLLWLLLLLk....",
                "...kkkkkkkkk...."
            ]
        ]
    },
    // In shared/sprites/items.js -> inside ITEM_SPRITES
    hammer: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        hilt: { x: 8, y: 12, z: 1 },
        layers: [
            [
                "................",
                "....kkkkkkkk....",
                "...kIIIIIIIIk...",
                "...kIiiiiiiIk...",
                "...kiiiiiiiik...",
                "....kkkWWkkk....",
                "......kWWk......",
                "......kWLk......",
                "......kWWk......",
                "......kWLk......",
                "......kWWk......",
                "......kWWk......",
                "......kdwk......",
                ".......kk.......",
                "................",
                "................"
            ],
            [
                "................",
                "................",
                "....IIIIIIII....",
                "....IiiiiiiI....",
                "....iiiiiiii....",
                ".......LL.......",
                ".......LW.......",
                ".......LL.......",
                ".......LW.......",
                ".......LL.......",
                ".......LW.......",
                ".......WW.......",
                "................",
                "................",
                "................",
                "................"
            ]
        ]
    }
};