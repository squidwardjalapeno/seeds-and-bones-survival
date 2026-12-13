// shared/items.js

if (typeof window !== 'undefined' && window.logStep) {
    window.logStep("items.js loaded");
}

export const ITEM_TYPES = {
    // === TOOLS & GEAR ===
    KEY: {
        name: "House Key",
        seedType: "key",
        spriteKey: "key",
        isKey: true,
        maxStack: 1,
        typeLabel: "Key",
        description: "Unlocks and manages a claimed building door."
    },
    DAGGER: {
        name: "Rusty Dagger",
        seedType: "weapon_dagger",
        spriteKey: "weapon_dagger",
        isWeapon: true,
        ad: 5,
        drawSize: 14,
        hilt: { x: 8, y: 12 },
        maxStack: 1,
        typeLabel: "Weapon",
        description: "A simple forged iron blade."
    },

    // In shared/items.js -> inside ITEM_TYPES (e.g. right after DAGGER)
    HAMMER: {
        name: "Hammer",
        seedType: "hammer",
        spriteKey: "hammer",
        isWeapon: true,
        isTool: true,
        toolType: "hammer",
        ad: 3,
        drawSize: 14,
        hilt: { x: 8, y: 12 },
        maxStack: 1,
        typeLabel: "Tool",
        description: "Equip and press R near damaged walls or objects to repair them using 1x Wood Plank."
    },

    // === BUILDING BLOCKS ===
    WOOD_LOG: {
        name: "Wood Log",
        seedType: "wood_log",
        spriteKey: "wood_log",
        maxStack: 64,
        typeLabel: "Resource",
        description: "Cut timber. Craft into walls and doors."
    },
    WOOD_WALL: {
        name: "Wood Wall",
        seedType: "wood_wall",
        spriteKey: "wood_wall",
        isBuildable: true,
        blockType: "wall",
        maxStack: 64,
        typeLabel: "Building",
        description: "Equip and place in front of you to enclose a house."
    },
    WOOD_DOOR: {
        name: "Wood Door",
        seedType: "wood_door",
        spriteKey: "wood_door",
        isBuildable: true,
        blockType: "door",
        maxStack: 64,
        typeLabel: "Building",
        description: "Place along a wall perimeter, then interact (E) to build a house."
    },

    // === RESOURCES ===
    IRON_ORE: {
        name: "Iron Ore",
        seedType: "iron_ore",
        spriteKey: "iron_ore",
        maxStack: 64,
        typeLabel: "Resource",
        description: "Raw iron chunk. Smelt into ingots at a smelter."
    },
    IRON_INGOT: {
        name: "Iron Ingot",
        seedType: "iron_ingot",
        spriteKey: "iron_ingot",
        maxStack: 64,
        typeLabel: "Resource",
        description: "Refined iron. Forge into weapons at an anvil."
    },
    SQUIRREL_DEAD: {
        name: "Squirrel (Dead)",
        seedType: "squirrel_dead",
        spriteKey: "squirrel_dead",
        drawSize: 16,
        maxStack: 16,
        typeLabel: "Animal",
        description: "A hunted orange squirrel."
    },
    // Inside ITEM_TYPES:
    WOOD_LOG: {
        name: "Wood Log",
        seedType: "wood_log",
        spriteKey: "wood_log",
        maxStack: 64,
        typeLabel: "Resource",
        description: "Cut timber. Chop into planks, walls, doors, or a chopping block."
    },
    WOOD_PLANK: {
        name: "Wood Plank",
        seedType: "wood_plank",
        spriteKey: "wood_plank",
        maxStack: 64,
        typeLabel: "Resource",
        description: "Milled timber plank. Used at a chopping block to craft walls and doors."
    },
    WOOD_CHOPPING_BLOCK: {
        name: "Wood Chopping Block",
        seedType: "wood_chopping_block",
        spriteKey: "prop_wood_chopping_block",
        isBuildable: true,
        blockType: "chopping_block",
        maxStack: 16,
        typeLabel: "Workstation",
        description: "Equip and place (Space/E) to craft wood planks, walls, and doors."
    }
};

// In shared/items.js -> update CRAFTING_RECIPES
export const CRAFTING_RECIPES = [
    {
        id: 'craft_chopping_block',
        outputKey: 'WOOD_CHOPPING_BLOCK',
        outputCount: 1,
        ingredients: [{ seedType: 'wood_log', name: 'Wood Log', count: 1 }]
    },
    {
        id: 'craft_hammer',
        outputKey: 'HAMMER',
        outputCount: 1,
        ingredients: [
            { seedType: 'wood_log', name: 'Wood Log', count: 1 },
            { seedType: 'wood_plank', name: 'Wood Plank', count: 1 }
        ]
    }
];

export const WOODCHOPPING_RECIPES = [
    {
        id: 'chop_wood_plank',
        outputKey: 'WOOD_PLANK',
        outputCount: 2,
        ingredients: [{ seedType: 'wood_log', name: 'Wood Log', count: 1 }]
    },
    {
        id: 'chop_wood_wall',
        outputKey: 'WOOD_WALL',
        outputCount: 2,
        ingredients: [{ seedType: 'wood_plank', name: 'Wood Plank', count: 2 }]
    },
    {
        id: 'chop_wood_door',
        outputKey: 'WOOD_DOOR',
        outputCount: 1,
        ingredients: [{ seedType: 'wood_plank', name: 'Wood Plank', count: 4 }]
    }
];

/**
 * Standardized item instantiation factory
 */
export function createItem(template, count = 1) {
    if (!template) return null;

    const max = template.maxStack || 1;
    return {
        ...template,
        count: Math.max(1, Math.min(count, max)),
        maxStack: max
    };
}