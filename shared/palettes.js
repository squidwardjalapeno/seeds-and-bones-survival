// shared/palettes.js

export const PALETTES = {
    // === PHASE 1/2 ITEM PALETTES ===
    metal: {
        '.': null,        // transparent
        'k': '#1e1b24',   // dark outline
        'd': '#4c566a',   // dark iron
        'm': '#8894a8',   // mid iron
        'h': '#e5e9f0',   // highlight
        'w': '#7c4d2b',   // wood handle
        'g': '#f4b41b'    // gold accent
    },
    ore: {
        '.': null,
        'k': '#221c1a',
        's': '#5c5856',   // stone dark
        'S': '#8a8582',   // stone light
        'r': '#8b4513',   // iron rust dark
        'R': '#c86d3b'    // iron rust highlight
    },
    gold: {
        '.': null,
        'k': '#2d1e12',
        'd': '#b37400',
        'm': '#f4b41b',
        'h': '#fff099'
    },

    // === PHASE 3 TERRAIN & BUILDING PALETTES ===
    nature: {
        '.': null,
        'g': '#4b7f43',   // base grass
        'G': '#578e4d',   // mid-light grass
        'L': '#74ab5d',   // bright blade tip
        'd': '#345c31',   // dark grass / border trim
        'f': '#f4b41b'    // tiny wildflower dot
    },
    water: {
        '.': null,
        '0': '#1b4f72',   // deep water
        '1': '#246a96',   // mid current
        '2': '#3488bd',   // bright wave crest
        '3': '#7bc4e8'    // shimmer highlight
    },
    earth: {
        '.': null,
        's': '#dfd0a5',   // dry sand base
        'S': '#ede1be',   // dry sand highlight
        'p': '#b8a579',   // damp sand
        'm': '#9e865b',   // wet sand
        'M': '#836c45',   // saturated waterline sand
        'w': '#d7effa',   // seafoam
        'r': '#7d5b3e',   // dirt road base
        'R': '#946e4c',   // dirt highlight
        'k': '#593e28'    // dark dirt / wood trim
    },
    stone: {
        '.': null,
        'k': '#2a2930',   // dark mortar / outline
        's': '#6e717a',   // stone base
        'S': '#9498a3',   // stone highlight
        'd': '#4c4e56',   // stone shadow
        'a': '#b8bcc7'    // bright stone edge
    },
    // In shared/palettes.js under building:

    // In shared/palettes.js under building:

    building: {
        '.': null,
        'k': '#1e1820',   // deep bark outline & silhouette
        'd': '#4a2c18',   // dark brown bark
        'w': '#7a4e32',   // warm shaded log underbelly
        'W': '#9c6844',   // sunlit timber
        'L': '#d49b6a',   // light cut wood heartwood (2x2 log core)
        'r': '#944438',   // rustic cedar shake shingle
        'R': '#bf5d4e',   // sunlit shingle highlight
        'c': '#5e2722',   // deep shingle shadow / groove
        'p': '#cfc4b4',   // plaster
        'P': '#e6ddd0',   // plaster highlight
        'g': '#639bff',   // window glass
        'G': '#a8cbff',   // window glint
        'v': '#2d232e'    // interior void
    },

    // === PHASE 4 PROPS, FOLIAGE & CHARACTER PALETTES ===
    foliage: {
        '.': null,
        'k': '#1e1b18',
        't': '#5c3a21',   // bark dark
        'T': '#7d502e',   // bark mid
        '1': '#1f4d28',   // deep canopy shadow
        '2': '#2f7337',   // mid leaf
        '3': '#52a349',   // sunlit leaf
        '4': '#7bc45e'    // top crown highlight
    },
    prop: {
        '.': null,
        'k': '#1e1820',
        'd': '#4a2c18',   // dark brown bark / shadow
        'w': '#6b4226',   // wood dark
        'W': '#945d36',   // wood mid
        'L': '#b87a4b',   // wood light
        's': '#565963',   // stone dark
        'S': '#858a96',   // stone light
        'i': '#4c566a',   // iron dark
        'I': '#8894a8',   // iron light
        'g': '#f4b41b',   // gold/brass latch
        'r': '#8e3b36',   // red fabric/roof
        'R': '#b54d45',   // bright red
        'c': '#246a96',   // water inside well
        'f': '#ff7b00',   // furnace fire
        'F': '#ffd000',   // furnace core
        'p': '#eaddcf',   // parchment / pillow
        'b': '#3498db'    // blanket blue
    },
    hero: {
        '.': null,
        'k': '#1b161c',
        's': '#e8b896',   // skin
        'S': '#c99370',   // skin shadow
        'e': '#1b161c',   // eyes
        'h': '#4a2c18',   // brown hair dark
        'H': '#6e4226',   // brown hair highlight
        't': '#2e6f40',   // forest green tunic
        'T': '#439657',   // tunic highlight
        'l': '#4c3222',   // leather boots / belt
        'g': '#f4b41b',   // belt buckle
        'c': '#6e352c'    // traveler pack / cloak
    },
    hero_remote: {
        '.': null,
        'k': '#1b161c',
        's': '#e8b896',
        'S': '#c99370',
        'e': '#1b161c',
        'h': '#252530',   // dark hair
        'H': '#444457',
        't': '#9e3232',   // crimson tunic for other players
        'T': '#c94949',
        'l': '#4c3222',
        'g': '#f4b41b',
        'c': '#5c4b3b'
    },
    wildlife: {
        '.': null,
        'x': null,        // blank / transparent
        'o': '#f07818',   // orange
        'g': '#9e4714',   // offset orange / brown
        'd': '#5c2c12',   // dark brown
        'b': '#000000'    // black eye
    },
    butcher: {
        '.': null,
        'k': '#1e1820',   // dark outline
        'd': '#6e3214',   // dark cured hide
        'o': '#c9621c',   // squirrel leather mid
        'O': '#ed8c34',   // squirrel leather highlight
        'r': '#a82828',   // dark raw meat
        'R': '#e04f4f',   // bright raw meat
        'p': '#f28b82',   // meat highlight
        'w': '#f5ebd6',   // bone / marbling
        'W': '#d9cbb0'    // bone shadow
    },
    ruin: {
        '.': null,
        'k': '#1e1820',   // charcoal / deep rubble crevice
        'e': '#4f3928',   // churned dark earth
        'E': '#664a34',   // churned mid earth
        'a': '#332b2d',   // dark ash / charred soil
        'A': '#4c4447',   // light ash
        'd': '#4a2c18',   // dark splintered wood
        'w': '#784b2c',   // broken timber shard
        'W': '#9c6844',   // light wood splinter
        'L': '#d49b6a',   // cut log heartwood
        's': '#565963',   // cracked dark stone rubble
        'S': '#858a96',   // stone rubble highlight
        'c': '#2b5b78',   // spilled well puddle
        'r': '#6e2624',   // desecrated earth stain
        'b': '#cfc4b4'    // pale bone / stone fleck
    }
};