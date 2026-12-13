// shared/sprites/registry.js
import { ITEM_SPRITES } from './items.js';
import { TERRAIN_SPRITES } from './terrain.js';
import { PROP_SPRITES } from './props.js';
import { CHARACTER_SPRITES } from './characters.js';

export const SPRITE_REGISTRY = {
    ...ITEM_SPRITES,
    ...TERRAIN_SPRITES,
    ...PROP_SPRITES,
    ...CHARACTER_SPRITES
};