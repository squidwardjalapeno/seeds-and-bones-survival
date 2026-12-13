// shared/sprites/characters.js

const EMPTY = "................";
const EMPTY_12 = "............";

function pad16(topCount, rows) {
    const out = [];
    for (let i = 0; i < topCount; i++) out.push(EMPTY);
    for (const r of rows) out.push(r);
    while (out.length < 16) out.push(EMPTY);
    return out;
}

function pad12(topCount, rows) {
    const out = [];
    for (let i = 0; i < topCount; i++) out.push(EMPTY_12);
    for (const r of rows) out.push(r);
    while (out.length < 12) out.push(EMPTY_12);
    return out;
}

function buildCharParts(paletteName) {
    const suffix = paletteName === 'hero' ? 'hero' : 'remote';

    const sharedShoulders = pad16(4, [
        ".....cccccc.....",
        "....kcccccck....",
        "...tktTTTTtkt...",
        "...tktTTTTtkt...",
        "...tktTTTTtkt...",
        "...tktTTTTtkt...",
        "....ktTTTTtk....",
        "....kTTTTTTk...."
    ]);

    const sharedCollar = pad16(4, [
        "................",
        "....kcccccck....",
        "....kttttttk....",
        "....ktTTTTtk....",
        "....ktTTTTtk....",
        "....ktTTTTtk....",
        "....kTTTTTTk....",
        "................"
    ]);

    return {
        [`char_${suffix}_feet_idle`]: {
            size: 16,
            palette: paletteName,
            sliceStep: 1,
            layers: [
                pad16(5, [
                    "....kkk..kkk....",
                    "....kll..llk....",
                    "....kll..llk....",
                    "....kll..llk....",
                    "....kll..llk....",
                    "....kkk..kkk...."
                ]),
                pad16(5, [
                    "....lll..lll....",
                    "....lll..lll....",
                    "....lll..lll....",
                    "....lll..lll....",
                    "....lll..lll....",
                    "....lll..lll...."
                ])
            ]
        },

        [`char_${suffix}_feet_left`]: {
            size: 16,
            palette: paletteName,
            sliceStep: 1,
            layers: [
                pad16(5, [
                    ".........kkk....",
                    ".........kllk...",
                    "....kkk..kllk...",
                    "....kllk.kkk....",
                    "....kllk........",
                    "....kkk........."
                ]),
                pad16(5, [
                    ".........lll....",
                    ".........lll....",
                    "....lll..lll....",
                    "....lll..lll....",
                    "....lll.........",
                    "....lll........."
                ])
            ]
        },

        [`char_${suffix}_feet_right`]: {
            size: 16,
            palette: paletteName,
            sliceStep: 1,
            layers: [
                pad16(5, [
                    "....kkk.........",
                    "...kllk.........",
                    "...kllk..kkk....",
                    "....kkk.kllk....",
                    "........kllk....",
                    ".........kkk...."
                ]),
                pad16(5, [
                    "....lll.........",
                    "....lll.........",
                    "....lll..lll....",
                    "....lll..lll....",
                    ".........lll....",
                    ".........lll...."
                ])
            ]
        },

        [`char_${suffix}_torso_idle`]: {
            size: 16,
            palette: paletteName,
            sliceStep: 1,
            layers: [
                pad16(4, [
                    "................",
                    ".....kkkkkk.....",
                    "....kttttttk....",
                    "...kttttttttk...",
                    "...kttttttttk...",
                    "...kttttttttk...",
                    "....kkkkkkkk....",
                    "................"
                ]),
                pad16(4, [
                    ".....cccccc.....",
                    "....kcccccck....",
                    "....ktTTTTtk....",
                    "...sktTTTTtks...",
                    "...sktTTTTtks...",
                    "...sktTTTTtks...",
                    "....kllggllk....",
                    "................"
                ]),
                pad16(4, [
                    ".....cccccc.....",
                    "....kcccccck....",
                    "..llktTTTTtkll..",
                    "..llktTTTTtkll..",
                    "..llktTTTTtkll..",
                    "..llktTTTTtkll..",
                    "....ktTTTTtk....",
                    "................"
                ]),
                pad16(4, [
                    ".....cccccc.....",
                    "....kcccccck....",
                    "..tTktTTTTtkTt..",
                    "..tTktTTTTtkTt..",
                    "..tTktTTTTtkTt..",
                    "..tTktTTTTtkTt..",
                    "....ktTTTTtk....",
                    "....ktTTTTtk...."
                ]),
                sharedShoulders,
                sharedCollar
            ]
        },

        // Left foot forward -> right arm swings forward (+1px), left arm swings back (-1px)
        [`char_${suffix}_torso_left`]: {
            size: 16,
            palette: paletteName,
            sliceStep: 1,
            layers: [
                pad16(4, [
                    "................",
                    ".....kkkkkk.k...",
                    "....kttttttkk...",
                    "...kttttttttk...",
                    "...kttttttttk...",
                    "...kkttttttk....",
                    "...kkkkkkkkk....",
                    "................"
                ]),
                pad16(4, [
                    ".....cccccc.....",
                    "....kccccccks...",
                    "....ktTTTTtks...",
                    "...sktTTTTtks...",
                    "...sktTTTTtks...",
                    "...sktTTTTtk....",
                    "...skllggllk....",
                    "................"
                ]),
                pad16(4, [
                    ".....cccccc.....",
                    "....kcccccckll..",
                    "....ktTTTTtkll..",
                    "..llktTTTTtkll..",
                    "..llktTTTTtkll..",
                    "..llktTTTTtk....",
                    "..llktTTTTtk....",
                    "................"
                ]),
                pad16(4, [
                    ".....cccccc.....",
                    "....kcccccckTt..",
                    "....ktTTTTtkTt..",
                    "..tTktTTTTtkTt..",
                    "..tTktTTTTtkTt..",
                    "..tTktTTTTtk....",
                    "..tTktTTTTtk....",
                    "....ktTTTTtk...."
                ]),
                sharedShoulders,
                sharedCollar
            ]
        },

        // Right foot forward -> left arm swings forward (+1px), right arm swings back (-1px)
        [`char_${suffix}_torso_right`]: {
            size: 16,
            palette: paletteName,
            sliceStep: 1,
            layers: [
                pad16(4, [
                    "................",
                    "...k.kkkkkk.....",
                    "...kkttttttk....",
                    "...kttttttttk...",
                    "...kttttttttk...",
                    "....kttttttkk...",
                    "....kkkkkkkkk...",
                    "................"
                ]),
                pad16(4, [
                    ".....cccccc.....",
                    "...skcccccck....",
                    "...sktTTTTtk....",
                    "...sktTTTTtks...",
                    "...sktTTTTtks...",
                    "....ktTTTTtks...",
                    "....kllggllks...",
                    "................"
                ]),
                pad16(4, [
                    ".....cccccc.....",
                    "..llkcccccck....",
                    "..llktTTTTtk....",
                    "..llktTTTTtkll..",
                    "..llktTTTTtkll..",
                    "....ktTTTTtkll..",
                    "....ktTTTTtkll..",
                    "................"
                ]),
                pad16(4, [
                    ".....cccccc.....",
                    "..tTkcccccck....",
                    "..tTktTTTTtk....",
                    "..tTktTTTTtkTt..",
                    "..tTktTTTTtkTt..",
                    "....ktTTTTtkTt..",
                    "....ktTTTTtkTt..",
                    "....ktTTTTtk...."
                ]),
                sharedShoulders,
                sharedCollar
            ]
        },

        [`char_${suffix}_head`]: {
            size: 16,
            palette: paletteName,
            sliceStep: 1,
            layers: [
                // z=0: chin outline (drawY + 7)
                pad16(6, [
                    ".....kkkkkk.....",
                    "....kssssssk....",
                    "....kssssssk....",
                    "....kssssssk....",
                    ".....kkkkkk....."
                ]),
                // z=1: cheeks / mouth + full hair back (drawY + 6)
                pad16(5, [
                    ".....hhhhhh.....",
                    "....hhhhhhhh....",
                    "....hssssssh....",
                    "....SssssssS....",
                    "....SssssssS....",
                    "....SssssssS...."
                ]),
                // z=2: forehead (drawY + 4) + 1px-tall eyes (drawY + 5)
                pad16(5, [
                    ".....hhhhhh.....",
                    "....hhhhhhhh....",
                    "....hssssssh....",
                    "....SssssssS....",
                    "....SssssssS....",
                    "....SsessesS...."
                ]),
                // z=3: bangs / hair crown (drawY + 2..3)
                pad16(6, [
                    "....khhhhhhk....",
                    "....hhHHHHhh....",
                    "....hhhhhhhh....",
                    "....khhhhhhk...."
                ]),
                // z=4: top hair dome (drawY + 0..1)
                pad16(7, [
                    ".....khhhhk.....",
                    ".....kHHHHk....."
                ])
            ]
        },
        // In shared/sprites/characters.js -> inside buildCharParts(paletteName) return object:
        [`char_${suffix}_feet_kneel`]: {
            size: 16,
            palette: paletteName,
            sliceStep: 1,
            layers: [
                pad16(4, [
                    "....kkk.........",
                    "....kllk........",
                    "....kllk........",
                    "....kllk.kkk....",
                    ".....kkk.kllk...",
                    ".........kllk...",
                    ".........kllk...",
                    ".........kkk...."
                ]),
                pad16(4, [
                    "....lll.........",
                    "....lll.........",
                    "....lll.........",
                    "....lll..lll....",
                    ".........lll....",
                    ".........lll....",
                    ".........lll....",
                    ".........lll...."
                ])
            ]
        },

        [`char_${suffix}_torso_kneel`]: {
            size: 16,
            palette: paletteName,
            sliceStep: 1,
            layers: [
                pad16(5, [
                    "................",
                    ".....kkkkkk.....",
                    "....kttttttk....",
                    "...kttttttttk...",
                    "...kttttttttk...",
                    "....kkkkkkkk...."
                ]),
                pad16(5, [
                    ".....cccccc.....",
                    "....kcccccck....",
                    "....ktTTTTtk....",
                    "...sktTTTTtks...",
                    "...sktTTTTtks...",
                    "...skllggllk....",
                    "...s............"
                ]),
                pad16(5, [
                    ".....cccccc.....",
                    "....kcccccck....",
                    "..llktTTTTtkll..",
                    "..llktTTTTtkll..",
                    "..llktTTTTtkll..",
                    "..llktTTTTtk....",
                    "..ll............"
                ]),
                pad16(5, [
                    ".....cccccc.....",
                    "....kcccccck....",
                    "..tTktTTTTtkTt..",
                    "..tTktTTTTtkTt..",
                    "..tTktTTTTtkTt..",
                    "....ktTTTTtk...."
                ]),
                pad16(5, [
                    ".....cccccc.....",
                    "....kcccccck....",
                    "...tktTTTTtkt...",
                    "...tktTTTTtkt...",
                    "....ktTTTTtk....",
                    "....kTTTTTTk...."
                ]),
                pad16(5, [
                    "................",
                    "....kcccccck....",
                    "....kttttttk....",
                    "....ktTTTTtk....",
                    "....ktTTTTtk....",
                    "....kTTTTTTk...."
                ])
            ]
        }

        
    };
}

function buildHobbitParts() {
    const hobbitShoulders = pad12(3, [
        "....cccc....",
        "...kcccck...",
        ".tTktTTtkTt.",
        ".tTktTTtkTt.",
        "...ktTTtk...",
        "...kTTTTk..."
    ]);

    return {
        char_hobbit_feet_idle: {
            size: 12,
            palette: 'hero',
            sliceStep: 1,
            layers: [
                pad12(4, [
                    "...kk..kk...",
                    "...kk..kk...",
                    "...kk..kk...",
                    "...kk..kk...",
                    "...kk..kk..."
                ]),
                pad12(4, [
                    "...SS..SS...",
                    "...SS..SS...",
                    "...SS..SS...",
                    "...ss..ss...",
                    "...ss..ss..."
                ])
            ]
        },

        char_hobbit_feet_left: {
            size: 12,
            palette: 'hero',
            sliceStep: 1,
            layers: [
                pad12(4, [
                    ".......kk...",
                    ".......kk...",
                    "...kk..kk...",
                    "...kk.......",
                    "...kk......."
                ]),
                pad12(4, [
                    ".......SS...",
                    ".......ss...",
                    "...SS..ss...",
                    "...ss.......",
                    "...ss......."
                ])
            ]
        },

        char_hobbit_feet_right: {
            size: 12,
            palette: 'hero',
            sliceStep: 1,
            layers: [
                pad12(4, [
                    "...kk.......",
                    "...kk.......",
                    "...kk..kk...",
                    ".......kk...",
                    ".......kk..."
                ]),
                pad12(4, [
                    "...SS.......",
                    "...ss.......",
                    "...ss..SS...",
                    ".......ss...",
                    ".......ss..."
                ])
            ]
        },

        char_hobbit_torso_idle: {
            size: 12,
            palette: 'hero',
            sliceStep: 1,
            layers: [
                pad12(3, [
                    "............",
                    "....kkkk....",
                    "...kttttk...",
                    "..kttttttk..",
                    "..kttttttk..",
                    "...kkkkkk..."
                ]),
                pad12(3, [
                    "....cccc....",
                    "...kcccck...",
                    "...ktTTtk...",
                    "..sktTTtks..",
                    "..sktTTtks..",
                    "...klgglk..."
                ]),
                pad12(3, [
                    "....cccc....",
                    "...kcccck...",
                    ".llktTTtkll.",
                    ".llktTTtkll.",
                    ".llktTTtkll.",
                    "...ktTTtk..."
                ]),
                hobbitShoulders
            ]
        },

        // Left foot forward -> right arm swings forward (+1px), left arm swings back (-1px)
        char_hobbit_torso_left: {
            size: 12,
            palette: 'hero',
            sliceStep: 1,
            layers: [
                pad12(3, [
                    "............",
                    "....kkkk.k..",
                    "...kttttkk..",
                    "..kttttttk..",
                    "..kktttttk..",
                    "..kkkkkkkk.."
                ]),
                pad12(3, [
                    "....cccc....",
                    "...kccccks..",
                    "...ktTTtks..",
                    "..sktTTtks..",
                    "..sktTTtk...",
                    "..sklgglk..."
                ]),
                pad12(3, [
                    "....cccc....",
                    "...kcccckll.",
                    "...ktTTtkll.",
                    ".llktTTtkll.",
                    ".llktTTtk...",
                    ".llktTTtk..."
                ]),
                pad12(3, [
                    "....cccc....",
                    "...kcccckTt.",
                    "...ktTTtkTt.",
                    ".tTktTTtkTt.",
                    ".tTktTTtk...",
                    "...kTTTTk..."
                ])
            ]
        },

        // Right foot forward -> left arm swings forward (+1px), right arm swings back (-1px)
        char_hobbit_torso_right: {
            size: 12,
            palette: 'hero',
            sliceStep: 1,
            layers: [
                pad12(3, [
                    "............",
                    "..k.kkkk....",
                    "..kkttttk...",
                    "..kttttttk..",
                    "..ktttttkk..",
                    "..kkkkkkkk.."
                ]),
                pad12(3, [
                    "....cccc....",
                    "..skcccck...",
                    "..sktTTtk...",
                    "..sktTTtks..",
                    "...ktTTtks..",
                    "...klgglks.."
                ]),
                pad12(3, [
                    "....cccc....",
                    ".llkcccck...",
                    ".llktTTtk...",
                    ".llktTTtkll.",
                    "...ktTTtkll.",
                    "...ktTTtkll."
                ]),
                pad12(3, [
                    "....cccc....",
                    ".tTkcccck...",
                    ".tTktTTtk...",
                    ".tTktTTtkTt.",
                    "...ktTTtkTt.",
                    "...kTTTTk..."
                ])
            ]
        },

        char_hobbit_head: {
            size: 12,
            palette: 'hero',
            sliceStep: 1,
            layers: [
                // z=0: chin outline (rows 4..8)
                pad12(4, [
                    "....kkkk....",
                    "...kssssk...",
                    "...kssssk...",
                    "...kssssk...",
                    "....kkkk...."
                ]),
                // z=1: cheeks / lower face (separates eyes from chin at 0° & 45°)
                pad12(4, [
                    "....hhhh....",
                    "...hhhhhh...",
                    "...hssssh...",
                    "...SssssS...",
                    "...SssssS..."
                ]),
                // z=2: upper face + eyes on sy=8 (sampled cleanly at 45° & 315°)
                pad12(4, [
                    "....hhhh....",
                    "...hhhhhh...",
                    "...hssssh...",
                    "...SssssS...",
                    "...SesseS..."
                ]),
                // z=3: curly bangs / hair crown
                pad12(4, [
                    "...khhhhk...",
                    "..khHHHHhk..",
                    "..khhhhhhk..",
                    "...khhhhk..."
                ]),
                // z=4: top hair dome
                pad12(5, [
                    "....khhk....",
                    "....kHHk...."
                ])
            ]
        },

        // In shared/sprites/characters.js -> inside buildHobbitParts() return object:
        char_hobbit_feet_kneel: {
            size: 12,
            palette: 'hero',
            sliceStep: 1,
            layers: [
                pad12(3, [
                    "...kk.......",
                    "...kk.......",
                    "...kk..kk...",
                    "...kk..kk...",
                    ".......kk...",
                    ".......kk...",
                    ".......kk..."
                ]),
                pad12(3, [
                    "...SS.......",
                    "...ss.......",
                    "...ss..SS...",
                    ".......ss...",
                    ".......ss...",
                    ".......ss...",
                    ".......ss..."
                ])
            ]
        },

        char_hobbit_torso_kneel: {
            size: 12,
            palette: 'hero',
            sliceStep: 1,
            layers: [
                pad12(4, [
                    "............",
                    "....kkkk....",
                    "...kttttk...",
                    "..kttttttk..",
                    "..kttttttk..",
                    "...kkkkkk..."
                ]),
                pad12(4, [
                    "....cccc....",
                    "...kcccck...",
                    "...ktTTtk...",
                    "..sktTTtks..",
                    "..sklgglk...",
                    "..s........."
                ]),
                pad12(4, [
                    "....cccc....",
                    "...kcccck...",
                    ".llktTTtkll.",
                    ".llktTTtkll.",
                    ".llktTTtk...",
                    ".ll........."
                ]),
                pad12(4, [
                    "....cccc....",
                    "...kcccck...",
                    ".tTktTTtkTt.",
                    ".tTktTTtkTt.",
                    "...ktTTtk...",
                    "...kTTTTk..."
                ])
            ]
        }
    };
}

export const CHARACTER_SPRITES = {
    ...buildCharParts('hero'),
    ...buildCharParts('hero_remote'),
    ...buildHobbitParts()
};