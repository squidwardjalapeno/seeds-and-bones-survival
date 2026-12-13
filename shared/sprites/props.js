// shared/sprites/props.js

function padGrid(rows, size) {
    const out = new Array(size).fill('.'.repeat(size));
    const startY = Math.floor((size - rows.length) / 2);
    for (let y = 0; y < rows.length && startY + y < size; y++) {
        if (startY + y < 0) continue;
        const row = rows[y];
        const padL = Math.max(0, Math.floor((size - row.length) / 2));
        const padR = Math.max(0, size - row.length - padL);
        out[startY + y] = ('.'.repeat(padL) + row + '.'.repeat(padR)).slice(0, size);
    }
    return out;
}

function makeCircleLayer(size, radius, outlineCh, fillCh, highlightCh = fillCh) {
    const rows = [];
    const c = (size - 1) / 2;
    for (let y = 0; y < size; y++) {
        let row = '';
        for (let x = 0; x < size; x++) {
            const d = Math.hypot(x - c, y - c);
            if (d <= radius - 1.1) {
                row += (y < c - radius * 0.25 && x < c + radius * 0.3) ? highlightCh : fillCh;
            } else if (d <= radius) {
                row += outlineCh;
            } else {
                row += '.';
            }
        }
        rows.push(row);
    }
    return rows;
}

function makeRingLayer(size, outerR, innerR, outlineCh, wallCh, innerCh = '.') {
    const rows = [];
    const c = (size - 1) / 2;
    for (let y = 0; y < size; y++) {
        let row = '';
        for (let x = 0; x < size; x++) {
            const d = Math.hypot(x - c, y - c);
            if (d < innerR) row += innerCh;
            else if (d <= innerR + 0.9 || (d >= outerR - 0.9 && d <= outerR)) row += outlineCh;
            else if (d < outerR) row += wallCh;
            else row += '.';
        }
        rows.push(row);
    }
    return rows;
}

// Helper to construct exact 32-character layer slices with default empty rows
function makeLayer32(rowMap) {
    const emptyRow = '.'.repeat(32);
    const rows = [];
    for (let y = 0; y < 32; y++) {
        rows.push(rowMap[y] || emptyRow);
    }
    return rows;
}

function buildRow32(fillFn) {
    const chars = new Array(32).fill('.');
    fillFn(chars);
    return chars.join('');
}

// 2px-wide vertical timber planks matching the cabin roof rhythm
const ROOF_PLANK_A = "..kWwkWwkWLkWwkWwkWLkWwkWwkWwk..";
const ROOF_PLANK_B = "..kWLkWwkWwkWLkWwkWwkWLkWwkWwk..";
const ROOF_PLANK_C = "..kWwkWLkWwkWwkWLkWwkWwkWLkWwk..";

// ==========================================
// 🗼 OUTPOST PHASE 1, 2 & LADDER BUILDERS
// ==========================================
function makeOutpostLegLayer(isBase = false, altGrain = false) {
    const f = isBase ? "kdk" : (altGrain ? "Wwd" : "LWd");
    const fMid = isBase ? "ddd" : (altGrain ? "dWd" : "wWd");
    const b = isBase ? "kdk" : "Wwd";
    const bMid = isBase ? "ddd" : "dwd";

    return makeLayer32({
        11: "........ddd..........ddd........",
        12: `........${bMid}..........${bMid}........`,
        13: `........${b}..........${b}........`,
        22: "....ddd..................ddd....",
        23: `....${fMid}..................${fMid}....`,
        24: `....${f}..................${f}....`
    });
}

function makeOutpostSkirtLayer(plankMid, plankFront) {
    return makeLayer32({
        11: "........dddddddddddddddd........",
        12: "........dwwwwwwwwwwwwwwd........",
        13: ".......dWWd..........dWWd.......",
        14: ".......LWw............wWd.......",
        15: "......dWd..............dWd......",
        16: "......LWw..............wWd......",
        17: ".....dWd................dWd.....",
        18: ".....LWw................wWd.....",
        19: "....dWd..................dWd....",
        20: "....LWw..................wWd....",
        21: "....dWd..................dWd....",
        22: `....LWd${plankMid.repeat(18)}LWd....`,
        23: `....LWd${plankFront.repeat(18)}LWd....`,
        24: "....LWd..................LWd...."
    });
}

// 2px overhang around the tapered collar (20px wide at back -> 28px wide at front)
const OUTPOST_DECK_BOUNDS = {
    9:  [6, 25], 10: [6, 25], 11: [6, 25],
    12: [5, 26], 13: [5, 26], 14: [5, 26],
    15: [4, 27], 16: [4, 27], 17: [4, 27],
    18: [3, 28], 19: [3, 28], 20: [3, 28], 21: [3, 28],
    22: [2, 29], 23: [2, 29], 24: [2, 29], 25: [2, 29], 26: [2, 29]
};

function makeOutpostCorbels() {
    const rowMap = {};
    for (let y = 10; y <= 24; y++) {
        const [l, r] = OUTPOST_DECK_BOUNDS[y];
        rowMap[y] = buildRow32((c) => {
            for (let x = l + 1; x <= r - 1; x++) {
                c[x] = (x === l + 1 || x === r - 1 || y === 10) ? 'd' : 'w';
            }
            if (y === 13 || y === 17 || y === 21) {
                c[l] = 'd';
                c[l + 1] = 'W';
                c[r - 1] = 'w';
                c[r] = 'd';
            }
        });
    }
    rowMap[25] = "....dW.....dW......Wd.....Wd....";
    return makeLayer32(rowMap);
}

function makeOutpostRimJoist() {
    const rowMap = {};
    for (let y = 9; y <= 26; y++) {
        const [l, r] = OUTPOST_DECK_BOUNDS[y];
        if (y === 9) {
            rowMap[y] = buildRow32((c) => {
                for (let x = l; x <= r; x++) c[x] = 'k';
            });
        } else if (y === 26) {
            rowMap[y] = "..kWdkLwkWdkLwkWWkLwkWdkLwkWdk..";
        } else {
            rowMap[y] = buildRow32((c) => {
                for (let x = l; x <= r; x++) {
                    if (x === l || x === r) c[x] = 'k';
                    else if (x === l + 1) c[x] = 'W';
                    else if (x === r - 1) c[x] = 'd';
                    else c[x] = 'w';
                }
            });
        }
    }
    return makeLayer32(rowMap);
}

function makeOutpostDeckFloor() {
    const rowMap = {};
    for (let y = 9; y <= 26; y++) {
        const [l, r] = OUTPOST_DECK_BOUNDS[y];
        rowMap[y] = buildRow32((c) => {
            for (let x = l; x <= r; x++) {
                if (x === l || x === r || y === 9) {
                    c[x] = 'k';
                } else if (y === 26) {
                    c[x] = (x % 3 === 0) ? 'W' : 'L';
                } else if (x === l + 1) {
                    c[x] = 'L';
                } else if (x === r - 1) {
                    c[x] = 'w';
                } else {
                    const seam = x % 3;
                    if (seam === 0) c[x] = 'w';
                    else if (seam === 1) c[x] = (y % 5 === 0) ? 'd' : 'L';
                    else c[x] = 'W';
                }
            }
        });
    }
    return makeLayer32(rowMap);
}

function paintCornerPost(c, startX, isFront) {
    c[startX] = isFront ? 'L' : 'W';
    c[startX + 1] = isFront ? 'W' : 'w';
    c[startX + 2] = 'd';
}

function makeOutpostParapet(zOffset) {
    const rowMap = {};
    const isTopRail = (zOffset === 3);
    const isGroove = (zOffset === 2);

    for (let y = 9; y <= 26; y++) {
        const [l, r] = OUTPOST_DECK_BOUNDS[y];
        rowMap[y] = buildRow32((c) => {
            if (y === 9) {
                for (let x = l; x <= r; x++) c[x] = 'k';
                return;
            }
            if (y === 10) {
                for (let x = l; x <= r; x++) {
                    if (x === l || x === r) c[x] = 'k';
                    else c[x] = isTopRail ? 'L' : 'w';
                }
                paintCornerPost(c, 6, false);
                paintCornerPost(c, 23, false);
                return;
            }
            if (y === 25) {
                for (let x = l; x <= r; x++) {
                    if (x >= 13 && x <= 18) continue; // Ladder entry opening
                    if (x === l || x === r) c[x] = 'k';
                    else if (x === 12 || x === 19) c[x] = 'd';
                    else c[x] = isTopRail ? 'd' : 'w';
                }
                paintCornerPost(c, 2, true);
                paintCornerPost(c, 27, true);
                return;
            }
            if (y === 26) {
                for (let x = l; x <= r; x++) {
                    if (x >= 13 && x <= 18) continue; // Ladder entry opening
                    if (x === l || x === r) c[x] = 'k';
                    else if (x === 12 || x === 19) c[x] = isTopRail ? 'L' : 'W';
                    else if (isTopRail) c[x] = 'L';
                    else if (isGroove) c[x] = 'w';
                    else if (x === 10 || x === 21) c[x] = 'd';
                    else c[x] = (zOffset === 1) ? 'W' : 'w';
                }
                if (zOffset === 0) {
                    // Top tips of ladder side rails hooking onto deck edge
                    c[13] = 'L';
                    c[18] = 'W';
                }
                paintCornerPost(c, 2, true);
                paintCornerPost(c, 27, true);
                return;
            }

            c[l] = 'k';
            c[l + 1] = isTopRail ? 'L' : 'W';
            c[r - 1] = isTopRail ? 'L' : 'w';
            c[r] = 'k';

            if (y === 11) {
                paintCornerPost(c, 6, false);
                paintCornerPost(c, 23, false);
            } else if (y === 24) {
                paintCornerPost(c, 2, true);
                paintCornerPost(c, 27, true);
            }
        });
    }
    return makeLayer32(rowMap);
}

function makeOutpostCornerCaps() {
    return makeLayer32({
        9:  "......kdk..........kdk..........",
        10: "......Wwd..........Wwd..........",
        11: "......ddd..........ddd..........",
        24: "..ddd......................ddd..",
        25: "..wWd......................wWd..",
        26: "..LWd......................LWd.."
    });
}

function withOutpostLadder(rows, z) {
    const out = rows.slice();
    const rY = z <= 8 ? 29 : z <= 17 ? 28 : z <= 26 ? 27 : 26;
    const isRungTop = (z > 0 && z < 34 && z % 4 === 3);
    const isRungBottom = (z > 0 && z < 34 && z % 4 === 2);

    const backRow = out[rY - 1].split('');
    const frontRow = out[rY].split('');

    if (z === 0) {
        backRow[13] = 'd';
        backRow[18] = 'd';
        frontRow[13] = 'k';
        frontRow[18] = 'k';
    } else {
        backRow[13] = 'd';
        backRow[18] = 'd';
        frontRow[13] = 'L';
        frontRow[18] = 'W';

        if (isRungTop) {
            for (let x = 14; x <= 17; x++) {
                backRow[x] = 'd';
                frontRow[x] = (x <= 15) ? 'L' : 'W';
            }
        } else if (isRungBottom) {
            for (let x = 14; x <= 17; x++) {
                frontRow[x] = 'd';
            }
        }
    }

    out[rY - 1] = backRow.join('');
    out[rY] = frontRow.join('');
    return out;
}

// ==========================================
// 🪵 PALISADE CORNER & GATEPOST BUILDER
// ==========================================
function makePalisadeCornerSprite({ n = false, s = false, w = false, e = false }) {
    const paint = (grid, x, y, ch) => {
        if (x >= 0 && x < 16 && y >= 0 && y < 16) grid[y][x] = ch;
    };
    const paintRow = (grid, startX, y, str) => {
        for (let i = 0; i < str.length; i++) paint(grid, startX + i, y, str[i]);
    };

    const layers = [];
    const postBase = ["kddddk", "dddddd", "dddddd", "dddddd", "dddddd", "kddddk"];
    const postBody = ["kddddk", "dWWWWd", "LWLLWd", "LWWWWd", "LLWWwk", "kddddk"];
    const postBand = ["kiiiik", "iWWWWi", "iLLLLi", "iWWWWi", "iWWWWi", "kiiiik"];

    for (let z = 0; z <= 15; z++) {
        const grid = Array.from({ length: 16 }, () => new Array(16).fill('.'));

        // West arm (x = 0..4)
        if (w) {
            if (z === 0) {
                for (let y = 6; y <= 9; y++) paintRow(grid, 0, y, "kddkd");
            } else if (z <= 12) {
                paintRow(grid, 0, 6, "ddddd");
                paintRow(grid, 0, 7, "WWdkW");
                paintRow(grid, 0, 8, "LWdkL");
                paintRow(grid, 0, 9, "LWdkL");
                if (z === 9) {
                    paintRow(grid, 0, 5, "ddddd");
                    paintRow(grid, 0, 10, "ddddd");
                } else if (z === 10) {
                    paintRow(grid, 0, 5, "LLLLW");
                    paintRow(grid, 0, 10, "LLLLW");
                }
            } else if (z === 13) {
                paintRow(grid, 1, 7, "WW");
                paintRow(grid, 1, 8, "LW");
            } else if (z === 14) {
                paintRow(grid, 1, 7, "dW");
                paintRow(grid, 1, 8, "Ld");
            } else if (z === 15) {
                paint(grid, 2, 7, 'L');
            }
        }

        // East arm (x = 11..15)
        if (e) {
            if (z === 0) {
                for (let y = 6; y <= 9; y++) paintRow(grid, 11, y, "dkddk");
            } else if (z <= 12) {
                paintRow(grid, 11, 6, "ddddd");
                paintRow(grid, 11, 7, "WWWdk");
                paintRow(grid, 11, 8, "dLWdk");
                paintRow(grid, 11, 9, "dLWdk");
                if (z === 9) {
                    paintRow(grid, 11, 5, "ddddd");
                    paintRow(grid, 11, 10, "ddddd");
                } else if (z === 10) {
                    paintRow(grid, 11, 5, "WLLLL");
                    paintRow(grid, 11, 10, "WLLLL");
                }
            } else if (z === 13) {
                paintRow(grid, 13, 7, "WW");
                paintRow(grid, 13, 8, "LW");
            } else if (z === 14) {
                paintRow(grid, 13, 7, "dW");
                paintRow(grid, 13, 8, "Ld");
            } else if (z === 15) {
                paint(grid, 14, 7, 'L');
            }
        }

        // North arm (y = 0..4)
        if (n) {
            if (z === 0) {
                for (let y = 0; y <= 4; y++) paintRow(grid, 6, y, "kddk");
            } else if (z <= 12) {
                const stakeV = ["LWwk", "LWwk", "dWwk", "kddk", "LWwk"];
                const railUnderV = ["dLWwkd", "dLWwkd", "ddWwkd", "dkddkd", "dLWwkd"];
                const railTopV = ["LLWwWL", "LLWwWL", "WdWwWL", "dkddkd", "LLWwWL"];
                for (let y = 0; y <= 4; y++) {
                    if (z === 9) paintRow(grid, 5, y, railUnderV[y]);
                    else if (z === 10) paintRow(grid, 5, y, railTopV[y]);
                    else paintRow(grid, 6, y, stakeV[y]);
                }
            } else if (z === 13) {
                paintRow(grid, 7, 0, "LW");
                paintRow(grid, 7, 1, "LW");
            } else if (z === 14) {
                paintRow(grid, 7, 0, "Ld");
                paintRow(grid, 7, 1, "Ld");
            } else if (z === 15) {
                paint(grid, 7, 0, 'L');
            }
        }

        // South arm (y = 11..15)
        if (s) {
            if (z === 0) {
                for (let y = 11; y <= 15; y++) paintRow(grid, 6, y, "kddk");
            } else if (z <= 12) {
                const stakeV = ["LWwk", "LWwk", "LWwk", "dWwk", "kddk"];
                const railUnderV = ["dLWwkd", "dLWwkd", "dLWwkd", "ddWwkd", "dkddkd"];
                const railTopV = ["LLWwWL", "LLWwWL", "LLWwWL", "WdWwWL", "dkddkd"];
                for (let i = 0; i < 5; i++) {
                    if (z === 9) paintRow(grid, 5, 11 + i, railUnderV[i]);
                    else if (z === 10) paintRow(grid, 5, 11 + i, railTopV[i]);
                    else paintRow(grid, 6, 11 + i, stakeV[i]);
                }
            } else if (z === 13) {
                paintRow(grid, 7, 12, "LW");
                paintRow(grid, 7, 13, "LW");
            } else if (z === 14) {
                paintRow(grid, 7, 12, "Ld");
                paintRow(grid, 7, 13, "Ld");
            } else if (z === 15) {
                paint(grid, 7, 12, 'L');
            }
        }

        // Stamp center 6x6 bastion post on top
        const centerBlock = z === 0 ? postBase : (z === 9 || z === 10) ? postBand : postBody;
        for (let r = 0; r < 6; r++) {
            paintRow(grid, 5, 5 + r, centerBlock[r]);
        }

        layers.push(grid.map(row => row.join('')));
    }

    // Bastion post cap (z = 16..17)
    layers.push(padGrid(["kddk", "LWWd", "LWWd", "kddk"], 16));
    layers.push(padGrid(["LL", "WW"], 16));

    return {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers
    };
}

export const PROP_SPRITES = {
    prop_tree: {
        size: 32,
        palette: 'foliage',
        sliceStep: 1,
        windSway: true,
        windStartZ: 7,
        layers: [
            { repeat: 2, rows: makeCircleLayer(32, 4.2, 'k', 't', 'T') },
            { repeat: 5, rows: makeCircleLayer(32, 3.2, 'k', 't', 'T') },
            { repeat: 2, rows: makeCircleLayer(32, 10.5, 'k', '1', '2') },
            { repeat: 3, rows: makeCircleLayer(32, 12.5, 'k', '2', '3') },
            { repeat: 3, rows: makeCircleLayer(32, 10.5, 'k', '2', '3') },
            { repeat: 2, rows: makeCircleLayer(32, 7.5,  'k', '3', '4') },
            { repeat: 2, rows: makeCircleLayer(32, 4.5,  'k', '3', '4') }
        ]
    },

    prop_well: {
        size: 32,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            // ==========================================
            // 🪨 1. STONE WELL RIM & WATER BASE (z = 0..5)
            // ==========================================
            makeRingLayer(32, 12, 6.5, 'k', 's', 'c'),
            makeRingLayer(32, 12, 6.5, 'k', 'S', 'c'),
            { repeat: 2, rows: makeRingLayer(32, 12, 6.5, 'k', 's', '.') },
            makeRingLayer(32, 12, 6.5, 'k', 'S', '.'),
            makeRingLayer(32, 12.5, 6.2, 'k', 's', '.'), // Beveled stone coping lip

            // ==========================================
            // 🪵 2. TALL 2PX-WIDE BORDERLESS LOG POSTS (Left side bright: LW) & WINCH (z = 6..13)
            // ==========================================
            makeLayer32({
                18: ".......LW.............LW........",
                19: ".......LW.............LW........",
                20: ".......LW.............LW........",
                21: ".......LW.............LW........"
            }),
            makeLayer32({
                18: ".......LW.............LW........",
                19: ".......LW.............LW........",
                20: ".......Lw.............Lw........",
                21: ".......LW.............LW........"
            }),

            // Mid posts + horizontal winch axle & rope spool
            makeLayer32({
                18: ".......LW.............LW........",
                19: ".......LW...wwWWLLWWww..LWdi....",
                20: ".......Lw...wwWWLLWWww..LwLd....",
                21: ".......LW.....ww........LW......"
            }),
            makeLayer32({
                18: ".......LW.............LW......i",
                19: ".......LW...wwLLWWLLww..LWdiI",
                20: ".......Lw...............LwLd.i",
                21: ".......LW...............LW..W" // Crank handle
            }),
            makeLayer32({
                18: ".......LW.............LW........",
                19: ".......LW...wwWWLLWWww..LWdi....",
                20: ".......Lw...wwWWLLWWww..LwLd....",
                21: ".......LW.............LW........"
            }),

            // Upper posts continuing upward cleanly on both sides
            makeLayer32({
                18: ".......LW.............LW........",
                19: ".......LW.............LW........",
                20: ".......Lw.............Lw........",
                21: ".......LW.............LW........"
            }),
            makeLayer32({
                18: ".......LW.............LW........",
                19: ".......LW.............LW........",
                20: ".......Lw.............Lw........",
                21: ".......LW.............LW........"
            }),

            // Post capitals / small brackets supporting left & right sides of roof
            makeLayer32({
                16: "......LLWW...........LLWW.......",
                17: "......LLWW...........LLWW.......",
                18: "......LLLL...........LLLL.......",
                19: "......LLWW...........LLWW......."
            }),

            // ==========================================
            // 🏠 3. CABIN-STYLE GABLED PLANK ROOF (z = 14..20)
            // ==========================================
            makeLayer32({
                5:  ROOF_PLANK_A,
                6:  ROOF_PLANK_B,
                7:  ROOF_PLANK_C,
                8:  ROOF_PLANK_A,
                9:  ROOF_PLANK_B,
                10: ROOF_PLANK_C,
                11: ROOF_PLANK_A,
                12: ROOF_PLANK_B,
                13: ROOF_PLANK_C,
                14: ROOF_PLANK_A,
                15: ROOF_PLANK_B,
                16: ROOF_PLANK_C,
                17: ROOF_PLANK_A,
                18: ROOF_PLANK_B,
                19: ROOF_PLANK_C,
                20: ROOF_PLANK_A,
                21: ROOF_PLANK_B,
                22: ROOF_PLANK_C,
                23: ROOF_PLANK_A,
                24: ROOF_PLANK_B,
                25: ROOF_PLANK_C,
                26: ROOF_PLANK_A
            }),
            makeLayer32({
                7:  ROOF_PLANK_B,
                8:  ROOF_PLANK_A,
                9:  ROOF_PLANK_C,
                10: ROOF_PLANK_B,
                11: ROOF_PLANK_A,
                12: ROOF_PLANK_C,
                13: ROOF_PLANK_B,
                14: ROOF_PLANK_A,
                15: ROOF_PLANK_C,
                16: ROOF_PLANK_B,
                17: ROOF_PLANK_A,
                18: ROOF_PLANK_C,
                19: ROOF_PLANK_B,
                20: ROOF_PLANK_A,
                21: ROOF_PLANK_C,
                22: ROOF_PLANK_B,
                23: ROOF_PLANK_A,
                24: ROOF_PLANK_B
            }),
            makeLayer32({
                9:  ROOF_PLANK_C,
                10: ROOF_PLANK_A,
                11: ROOF_PLANK_B,
                12: ROOF_PLANK_C,
                13: ROOF_PLANK_A,
                14: ROOF_PLANK_B,
                15: ROOF_PLANK_C,
                16: ROOF_PLANK_A,
                17: ROOF_PLANK_B,
                18: ROOF_PLANK_C,
                19: ROOF_PLANK_A,
                20: ROOF_PLANK_B,
                21: ROOF_PLANK_C,
                22: ROOF_PLANK_A
            }),
            makeLayer32({
                11: ROOF_PLANK_B,
                12: ROOF_PLANK_A,
                13: ROOF_PLANK_C,
                14: ROOF_PLANK_B,
                15: ROOF_PLANK_A,
                16: ROOF_PLANK_C,
                17: ROOF_PLANK_B,
                18: ROOF_PLANK_A,
                19: ROOF_PLANK_C,
                20: ROOF_PLANK_B
            }),
            makeLayer32({
                13: ROOF_PLANK_A,
                14: ROOF_PLANK_B,
                15: ROOF_PLANK_C,
                16: ROOF_PLANK_A,
                17: ROOF_PLANK_B,
                18: ROOF_PLANK_C
            }),
            makeLayer32({
                14: "..kkkkkkkkkkkkkkkkkkkkkkkkkkkk..",
                15: ".kwwwwwwwwwwwwwwwwwwwwwwwwwwwwk.",
                16: ".kWWWWWWWWWWWWWWWWWWWWWWWWWWWWk.",
                17: "..kkkkkkkkkkkkkkkkkkkkkkkkkkkk.."
            }),
            makeLayer32({
                14: "..kkkkkkkkkkkkkkkkkkkkkkkkkkkk..",
                15: ".kWWWWWWWWWWWWWWWWWWWWWWWWWWWWk.",
                16: ".kLLLLLLLLLLLLLLLLLLLLLLLLLLLLk.",
                17: "..kkkkkkkkkkkkkkkkkkkkkkkkkkkk.."
            })
        ]
    },

    prop_outpost: {
        size: 32,
        palette: 'prop',
        sliceStep: 1,
        layers: (() => {
            const crossBottom = makeLayer32({
                11: "........dddddddddddddddd........",
                12: "........dwwwwwwwwwwwwwwd........",
                13: ".......dww............wwd.......",
                14: ".......dw..............wd.......",
                15: "......dw................wd......",
                16: "......dw................wd......",
                17: ".....dw..................wd.....",
                18: ".....dw..................wd.....",
                19: "....dw....................wd....",
                20: "....dw....................wd....",
                21: "....dw....................wd....",
                22: "....wwwwWWWWWWWWWWWWWWWWwwww....",
                23: "....dddddddddddddddddddddddd....",
                24: "....LWd..................LWd...."
            });
            const crossTop = makeLayer32({
                11: "........dLLLLLLLLLLLLLLd........",
                12: "........dWWWWWWWWWWWWWWd........",
                13: ".......LWw............wWd.......",
                14: ".......LW..............Wd.......",
                15: "......LW................Wd......",
                16: "......LW................Wd......",
                17: ".....LW..................Wd.....",
                18: ".....LW..................Wd.....",
                19: "....LW....................Wd....",
                20: "....LW....................Wd....",
                21: "....LW....................Wd....",
                22: "....LLLLLLLLLLLLLLLLLLLLLLLL....",
                23: "....WWWWWWWWWWWWWWWWWWWWWWWW....",
                24: "....LWd..................LWd...."
            });

            const baseLayers = [makeOutpostLegLayer(true, false)];
            for (let z = 1; z < 24; z++) {
                baseLayers.push(makeOutpostLegLayer(false, z % 6 === 0));
            }
            baseLayers.push(crossBottom, crossTop);
            baseLayers.push(
                makeOutpostSkirtLayer('w', 'd'),
                makeOutpostSkirtLayer('W', 'w'),
                makeOutpostSkirtLayer('W', 'W'),
                makeOutpostSkirtLayer('d', 'd'),
                makeOutpostSkirtLayer('W', 'w'),
                makeOutpostSkirtLayer('L', 'W')
            );
            baseLayers.push(
                makeOutpostCorbels(),
                makeOutpostRimJoist(),
                makeOutpostDeckFloor()
            );

            // Overlay front ladder onto z = 0..34
            const out = baseLayers.map((rows, z) => withOutpostLadder(rows, z));

            // Parapet + doorway opening + corner caps (z = 35..39)
            out.push(
                makeOutpostParapet(0),
                makeOutpostParapet(1),
                makeOutpostParapet(2),
                makeOutpostParapet(3),
                makeOutpostCornerCaps()
            );
            return out;
        })()
    },

    // ==========================================
    // 🪵 PALISADE WALLS & GATES (AoE2 Style)
    // ==========================================
    prop_palisade_h: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: (() => {
            const base = padGrid(new Array(4).fill("kdddkdddkdddkddk"), 16);
            const stake = padGrid([
                "dddddddddddddddd",
                "WWdkWWdkWWdkWWdk",
                "LWdkLWdkLWdkLWdk",
                "LWdkLWdkLWdkLWdk"
            ], 16);
            const railUnder = padGrid([
                "dddddddddddddddd",
                "dddddddddddddddd",
                "WWdkWWdkWWdkWWdk",
                "LWdkLWdkLWdkLWdk",
                "LWdkLWdkLWdkLWdk",
                "dddddddddddddddd"
            ], 16);
            const railTop = padGrid([
                "LLLLWWWWLLLLWWWW",
                "dddddddddddddddd",
                "WWdkWWdkWWdkWWdk",
                "LWdkLWdkLWdkLWdk",
                "LWdkLWdkLWdkLWdk",
                "LLLLWWWWLLLLWWWW"
            ], 16);
            const tip1 = padGrid([
                "................",
                ".WW..WW..WW..WW.",
                ".LW..LW..LW..LW.",
                "................"
            ], 16);
            const tip2 = padGrid([
                "................",
                ".dW..dW..dW..dW.",
                ".Ld..Ld..Ld..Ld.",
                "................"
            ], 16);
            const tip3 = padGrid([
                "................",
                "..L...L...L...L.",
                "................",
                "................"
            ], 16);

            return [
                base,
                { repeat: 8, rows: stake },
                railUnder,
                railTop,
                { repeat: 2, rows: stake },
                tip1,
                tip2,
                tip3
            ];
        })()
    },

    prop_palisade_v: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: (() => {
            const repeat4 = (unit) => [...unit, ...unit, ...unit, ...unit];
            const base = padGrid(new Array(16).fill("kddk"), 16);
            const stake = padGrid(repeat4(["LWwk", "LWwk", "dWwk", "kddk"]), 16);
            const railUnder = padGrid(repeat4(["dLWwkd", "dLWwkd", "ddWwkd", "dkddkd"]), 16);
            const railTop = padGrid(repeat4(["LLWwWL", "LLWwWL", "WdWwWL", "dkddkd"]), 16);
            const tip1 = padGrid(repeat4([".LW.", ".LW.", "....", "...."]), 16);
            const tip2 = padGrid(repeat4([".Ld.", ".Ld.", "....", "...."]), 16);
            const tip3 = padGrid(repeat4([".L..", "....", "....", "...."]), 16);

            return [
                base,
                { repeat: 8, rows: stake },
                railUnder,
                railTop,
                { repeat: 2, rows: stake },
                tip1,
                tip2,
                tip3
            ];
        })()
    },

    prop_palisade_c:    makePalisadeCornerSprite({}),
    prop_palisade_c_nw: makePalisadeCornerSprite({ e: true, s: true }),
    prop_palisade_c_ne: makePalisadeCornerSprite({ w: true, s: true }),
    prop_palisade_c_sw: makePalisadeCornerSprite({ e: true, n: true }),
    prop_palisade_c_se: makePalisadeCornerSprite({ w: true, n: true }),
    prop_palisade_c_we: makePalisadeCornerSprite({ w: true, e: true }),
    prop_palisade_c_ns: makePalisadeCornerSprite({ n: true, s: true }),

    prop_palisade_gate_closed: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: (() => {
            const base = padGrid(new Array(4).fill("kddddddddddddddk"), 16);
            const planks = padGrid([
                "dddddddddddddddd",
                "WWwWWwWdkdWwWWwW",
                "LWwLWwLdkdWwLWwL",
                "LWwLWwLdkdWwLWwL"
            ], 16);
            const ironBand = padGrid([
                "dddddddddddddddd",
                "iIIiWWwdkdWwWiIi",
                "iIIiLWwgkgWwLiIi",
                "iIIiLWwdkdWwLiIi"
            ], 16);
            const header1 = padGrid([
                "dddddddddddddddd",
                "LLLLLLLLLLLLLLLL",
                "WWWWWWWWWWWWWWWW",
                "dddddddddddddddd"
            ], 16);
            const header2 = padGrid([
                "................",
                "dLLLLLLLLLLLLLLd",
                "dWWWWWWWWWWWWWWd",
                "................"
            ], 16);

            return [
                base,
                { repeat: 3, rows: planks },
                ironBand,
                { repeat: 6, rows: planks },
                ironBand,
                { repeat: 2, rows: planks },
                header1,
                header2
            ];
        })()
    },

    prop_palisade_gate_open: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: (() => {
            const makeGateOpenLayer = (leafRow, jambRow) => [
                "................",
                leafRow, leafRow, leafRow, leafRow, leafRow, leafRow,
                jambRow, jambRow,
                "................", "................", "................",
                "................", "................", "................", "................"
            ];

            const base = makeGateOpenLayer("kdd..........ddk", "kdd..........ddk");
            const planks = makeGateOpenLayer("kWd..........dWk", "kLd..........dLk");
            const iron = makeGateOpenLayer("iIi..........iIi", "iIi..........iIi");
            const top = makeGateOpenLayer("dLd..........dLd", "dWd..........dWd");

            return [
                base,
                { repeat: 3, rows: planks },
                iron,
                { repeat: 6, rows: planks },
                iron,
                { repeat: 2, rows: planks },
                top,
                top
            ];
        })()
    },

    prop_fence_h: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            padGrid(["..kk........kk..", "..kW........Wk..", "..kk........kk.."], 16),
            padGrid(["kkkkkkkkkkkkkkkk", "WWWWWWWWWWWWWWWW", "kkkkkkkkkkkkkkkk"], 16),
            padGrid(["..kk........kk..", "..kL........Lk..", "..kk........kk.."], 16),
            padGrid(["kkkkkkkkkkkkkkkk", "LLLLLLLLLLLLLLLL", "kkkkkkkkkkkkkkkk"], 16),
            padGrid(["..kk........kk..", "..kL........Lk..", "..kk........kk.."], 16)
        ]
    },

    prop_fence_v: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            padGrid(["kkkk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kkkk"], 16),
            padGrid(["kkkk", "kLLk", "kLLk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kLLk", "kLLk", "kkkk"], 16),
            padGrid(["kkkk", "kLLk", "kLLk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kWWk", "kLLk", "kLLk", "kkkk"], 16),
            padGrid(["kkkk", "kLLk", "kLLk", "kLLk", "kLLk", "kLLk", "kLLk", "kLLk", "kLLk", "kLLk", "kLLk", "kLLk", "kLLk", "kLLk", "kLLk", "kkkk"], 16)
        ]
    },

    prop_fence_c: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            { repeat: 3, rows: padGrid(["kkkk", "kWWk", "kWWk", "kkkk"], 16) },
            { repeat: 3, rows: padGrid(["kkkk", "kLLk", "kLLk", "kkkk"], 16) }
        ]
    },

    prop_fence_gate: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            padGrid(["..kk........kk..", "..ki........ik..", "..kk........kk.."], 16),
            padGrid(["kkkkkkkkkkkkkkkk", "LLLLLLLLLLLLLLLL", "kkkkkkkkkkkkkkkk"], 16),
            padGrid(["kkkkkkkkkkkkkkkk", "WLLWWLLWWLLWWLLW", "kkkkkkkkkkkkkkkk"], 16),
            padGrid(["kkkkkkkkkkkkkkkk", "LLLLLLLLLLLLLLLL", "kkkkkkkkkkkkkkkk"], 16),
            padGrid(["..kk........kk..", "..kg........gk..", "..kk........kk.."], 16)
        ]
    },

    prop_chest: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            {
                repeat: 3,
                rows: padGrid([
                    "kkkkkkkkkkkk",
                    "kWWWWWWWWWWk",
                    "kWWWWWWWWWWk",
                    "kWWWWWWWWWWk",
                    "kWWWWWWWWWWk",
                    "kWWWWWWWWWWk",
                    "kWWkkkkkkWWk",
                    "kkkkkkkkkkkk"
                ], 16)
            },
            {
                repeat: 2,
                rows: padGrid([
                    "kkkkkkkkkkkk",
                    "kIILLLLLLIIk",
                    "kLLLLLLLLLLk",
                    "kLLLLLLLLLLk",
                    "kLLLLLLLLLLk",
                    "kIILLggLLIIk",
                    "kkkkkkkkkkkk"
                ], 16)
            },
            padGrid([
                "kkkkkkkkkk",
                "kILLLLLLIk",
                "kLLLLLLLLk",
                "kILLLLLLIk",
                "kkkkkkkkkk"
            ], 16)
        ]
    },

    prop_anvil: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            { repeat: 2, rows: padGrid(["kkkkkkkk", "kWWWWWWk", "kWWWWWWk", "kWWWWWWk", "kWWWWWWk", "kkkkkkkk"], 16) },
            padGrid(["..kkkkkk..", ".kiiiiiiik.", ".kiiiiiiik.", "..kkkkkk.."], 16),
            padGrid(["...kkkk...", "..kiiiik..", "..kiiiik..", "...kkkk..."], 16),
            {
                repeat: 2,
                rows: padGrid([
                    "..kkkkkkkkkk..",
                    ".kIIIIIIIIIIk.",
                    "kIIIIIIIIIIIIk",
                    ".kIIIIIIIIIIk.",
                    "..kkkkkkkkkk.."
                ], 16)
            }
        ]
    },

    prop_smelter: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            {
                repeat: 2,
                rows: padGrid([
                    "kkkkkkkkkkkk",
                    "kssssssssssk",
                    "ksSSSSSSSSsk",
                    "ksSffffffSsk",
                    "ksSFffffFSsk",
                    "kssffFFffssk",
                    "kkkkffffkkkk"
                ], 16)
            },
            {
                repeat: 3,
                rows: padGrid([
                    "kkkkkkkkkkkk",
                    "kssssssssssk",
                    "ksSSSSSSSSsk",
                    "ksSSssssSSsk",
                    "kssssssssssk",
                    "kkkkkkkkkkkk"
                ], 16)
            },
            {
                repeat: 3,
                rows: padGrid([
                    "kkkkkkkk",
                    "kssssssk",
                    "ksSSSSsk",
                    "kssssssk",
                    "kkkkkkkk"
                ], 16)
            }
        ]
    },

    prop_wood_wall: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            {
                repeat: 2,
                rows: new Array(16).fill("kwwwwwwwwwwwwwwk")
            },
            {
                repeat: 3,
                rows: [
                    "kkkkkkkkkkkkkkkk",
                    ...new Array(14).fill("kWWWWWWWWWWWWWWk"),
                    "kkkkkkkkkkkkkkkk"
                ]
            },
            [
                "kkkkkkkkkkkkkkkk",
                ...new Array(14).fill("kLLLLLLLLLLLLLLk"),
                "kkkkkkkkkkkkkkkk"
            ]
        ]
    },

    prop_wood_door: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            {
                repeat: 4,
                rows: [
                    "kkkkkkkkkkkkkkkk",
                    "kWWkwwwwwwwwkWWk",
                    "kWWkwwwwwwwwkWWk",
                    "kWWkWWWWWWWWkWWk",
                    "kWWkWWWWWWgWkWWk",
                    "kWWkWWWWWWWWkWWk",
                    "kWWkwwwwwwwwkWWk",
                    "kkkkkkkkkkkkkkkk"
                ]
            },
            [
                "kkkkkkkkkkkkkkkk",
                "kLLkLLLLLLLLkLLk",
                "kLLkLLLLLLLLkLLk",
                "kLLkLLLLLLLLkLLk",
                "kLLkLLLLLLLLkLLk",
                "kLLkLLLLLLLLkLLk",
                "kLLkLLLLLLLLkLLk",
                "kkkkkkkkkkkkkkkk"
            ]
        ]
    },

    prop_crafting_table: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            {
                repeat: 3,
                rows: padGrid([
                    "kk........kk",
                    "kW........Wk",
                    "............",
                    "............",
                    "kW........Wk",
                    "kk........kk"
                ], 16)
            },
            {
                repeat: 2,
                rows: padGrid([
                    "kkkkkkkkkkkk",
                    "kLLLLLLLLLLk",
                    "kLLIILLggLLk",
                    "kLLLLLLLLLLk",
                    "kLLWWLLWWLLk",
                    "kkkkkkkkkkkk"
                ], 16)
            }
        ]
    },

    prop_store_counter: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            {
                repeat: 4,
                rows: padGrid([
                    "kkkkkkkkkkkkkk",
                    "kWWWWWWWWWWWWk",
                    "kWWWWWWWWWWWWk",
                    "kWWWWWWWWWWWWk",
                    "kkkkkkkkkkkkkk"
                ], 16)
            },
            padGrid([
                "kkkkkkkkkkkkkk",
                "kLLLLLLggLLLLk",
                "kLLLLLLLLLLLLk",
                "kLLLLLLLLLLLLk",
                "kkkkkkkkkkkkkk"
            ], 16)
        ]
    },

    prop_map_table: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            {
                repeat: 3,
                rows: padGrid([
                    "kk........kk",
                    "kW........Wk",
                    "............",
                    "............",
                    "kW........Wk",
                    "kk........kk"
                ], 16)
            },
            padGrid([
                "kkkkkkkkkkkk",
                "kLLLLLLLLLLk",
                "kLppppppppLk",
                "kLpccpccppLk",
                "kLppppppppLk",
                "kkkkkkkkkkkk"
            ], 16)
        ]
    },

    prop_armory: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            { repeat: 2, rows: padGrid(["kkkkkkkkkkkk", "kWWWWWWWWWWk", "kkkkkkkkkkkk"], 16) },
            { repeat: 4, rows: padGrid(["kkWWIIWWIIkk", "kWWWIIWWIIWk", "kkkkkkkkkkkk"], 16) },
            padGrid(["kkkkkkkkkkkk", "kLLLLLLLLLLk", "kkkkkkkkkkkk"], 16)
        ]
    },

    prop_stairs: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            padGrid(["kkkkkkkkkkkk", "kWWWWWWWWWWk", "kWWWWWWWWWWk", "kWWWWWWWWWWk", "kWWWWWWWWWWk", "kWWWWWWWWWWk", "kWWWWWWWWWWk", "kkkkkkkkkkkk"], 16),
            padGrid(["kkkkkkkkkkkk", "kLLLLLLLLLLk", "kLLLLLLLLLLk", "kLLLLLLLLLLk", "kLLLLLLLLLLk", "kkkkkkkkkkkk"], 16),
            padGrid(["kkkkkkkkkkkk", "kWWWWWWWWWWk", "kWWWWWWWWWWk", "kWWWWWWWWWWk", "kkkkkkkkkkkk"], 16),
            padGrid(["kkkkkkkkkkkk", "kLLLLLLLLLLk", "kLLLLLLLLLLk", "kkkkkkkkkkkk"], 16)
        ]
    },

    prop_bedroll: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            padGrid([
                "kkkkkkkkkk",
                "kbbbbbbbbk",
                "kbbbbbbbbk",
                "kbbbbbbbbk",
                "kbbbbbbbbk",
                "kbbbbbbbbk",
                "kbbbbbbbbk",
                "kbbbbbbbbk",
                "kbbbbbbbbk",
                "kkkkkkkkkk"
            ], 16),
            padGrid([
                "kkkkkkkk",
                "kppppppk",
                "kppppppk",
                "kkkkkkkk",
                "kbbbbbbk",
                "kbbbbbbk",
                "kbbbbbbk",
                "kkkkkkkk"
            ], 16)
        ]
    },
    squirrel_right_idle: {
        size: 4,
        palette: 'wildlife',
        sliceStep: 1,
        layers: [[
            "dxbo",
            "doox",
            "dodx",
            "gxxg"
        ]]
    },

    squirrel_right_move: {
        size: 4,
        palette: 'wildlife',
        sliceStep: 1,
        layers: [[
            "dxbo",
            "doox",
            "dodx",
            "xggx"
        ]]
    },

    squirrel_left_idle: {
        size: 4,
        palette: 'wildlife',
        sliceStep: 1,
        layers: [[
            "obxd",
            "xood",
            "xdod",
            "gxxg"
        ]]
    },

    squirrel_left_move: {
        size: 4,
        palette: 'wildlife',
        sliceStep: 1,
        layers: [[
            "obxd",
            "xood",
            "xdod",
            "xggx"
        ]]
    },
    prop_butcher_spot: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            {
                repeat: 3,
                rows: padGrid([
                    "kkk......kkk",
                    "kdk......kdk",
                    "kkk......kkk",
                    "............",
                    "............",
                    "............",
                    "............",
                    "............",
                    "kkk......kkk",
                    "kdk......kdk",
                    "kkk......kkk"
                ], 16)
            },
            padGrid([
                "kkkkkkkkkkkk",
                "kddddddddddk",
                "kdwwwwwwwwdk",
                "kdwwwwwwwwdk",
                "kdwwwwwwwwdk",
                "kdwwwwwwwwdk",
                "kdwwwwwwwwdk",
                "kdwwwwwwwwdk",
                "kdwwwwwwwwdk",
                "kddddddddddk",
                "kkkkkkkkkkkk"
            ], 16),
            {
                repeat: 2,
                rows: padGrid([
                    "kkkkkkkkkkkk",
                    "kLLLLLLLLLLk",
                    "kLWWWWWWWWLk",
                    "kLWWrRWWWWLk",
                    "kLWRrRWWWWLk",
                    "kLWWWWWWWWLk",
                    "kLWWWWWWWWLk",
                    "kLWWWWWWWWLk",
                    "kLWWWWWWWWLk",
                    "kLLLLLLLLLLk",
                    "kkkkkkkkkkkk"
                ], 16)
            },
            padGrid([
                "............",
                "............",
                ".......kkk..",
                "......kIIIk.",
                "......kIIik.",
                "......kIIIk.",
                ".......kdk..",
                ".......kdk..",
                ".......kkk.."
            ], 16)
        ]
    },

    prop_campfire: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            [
                "................",
                "................",
                "................",
                "................",
                ".....kkkkkk.....",
                "....kSssssSk....",
                "...kSddddddSk...",
                "...ksddffddsk...",
                "...kSdfFFfdSk...",
                "...ksddffddsk...",
                "....ksSddSsk....",
                ".....kkkkkk.....",
                "................",
                "................",
                "................",
                "................"
            ],
            [
                "................",
                "................",
                "................",
                "................",
                "................",
                "....ksSssSsk....",
                "...kSwddddwSk...",
                "...ksdWLfLWsk...",
                "...kSdfFFfdSk...",
                "...ksdWLfLWsk...",
                "....ksdwwdsk....",
                "................",
                "................",
                "................",
                "................",
                "................"
            ],
            [
                "................",
                "................",
                "................",
                "................",
                "................",
                "................",
                ".....w....w.....",
                "......WffW......",
                "......fFFf......",
                "......WffW......",
                ".....w....w.....",
                "................",
                "................",
                "................",
                "................",
                "................"
            ]
        ]
    },
    prop_tree_stump: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            padGrid([
                "..kkkkkk..",
                ".kddddddk.",
                "kdwwwwwwdk",
                "kdwwwwwwdk",
                "kdwwwwwwdk",
                "kdwwwwwwdk",
                ".kddddddk.",
                "..kkkkkk.."
            ], 16),
            padGrid([
                "..kkkkkk..",
                ".kddddddk.",
                "kdWWWWWWdk",
                "kdWWWWWWdk",
                "kdWWWWWWdk",
                ".kddddddk.",
                "..kkkkkk.."
            ], 16),
            padGrid([
                ".kkkkkk.",
                "kddWWddk",
                "kdLLLLdk",
                "kdLddLdk",
                "kdLLLLdk",
                "kddddddk",
                ".kkkkkk."
            ], 16),
            padGrid([
                ".kkkkkk.",
                "kdLLLLdk",
                "kLWWWWLk",
                "kLWddWLk",
                "kLLLLLLk",
                ".kkkkkk."
            ], 16)
        ]
    },

    prop_wood_chopping_block: {
        size: 16,
        palette: 'prop',
        sliceStep: 1,
        layers: [
            {
                repeat: 2,
                rows: padGrid([
                    "..kkkkkk..",
                    ".kddddddk.",
                    "kdwwwwwwdk",
                    "kdwwwwwwdk",
                    "kdwwwwwwdk",
                    "kdwwwwwwdk",
                    ".kddddddk.",
                    "..kkkkkk.."
                ], 16)
            },
            {
                repeat: 2,
                rows: padGrid([
                    "..kkkkkk..",
                    ".kddddddk.",
                    "kdWWWWWWdk",
                    "kdWWWWWWdk",
                    "kdWWWWWWdk",
                    "kdWWWWWWdk",
                    ".kddddddk.",
                    "..kkkkkk.."
                ], 16)
            },
            padGrid([
                "..kkkkkk..",
                ".kdLLLLdk.",
                "kdLLLLLLdk",
                "kdLLddLLdk",
                "kdLLLLLLdk",
                "kdLLLLLLdk",
                ".kddddddk.",
                "..kkkkkk.."
            ], 16),
            padGrid([
                "..........",
                "....kkk...",
                "...kIIIk..",
                "...kIIik..",
                "....kdk...",
                "....kdk...",
                "....kkk..."
            ], 16)
        ]
    },
};