// shared/buildingUtils.js

export const MAX_INTERIOR_TILES = 144;

/**
 * Runs an 8-directional bounded flood fill from each orthogonal neighbor
 * of a placed door to find an enclosed wall/door perimeter.
 */
export function detectEnclosedStructure(doorX, doorY, getBlockAt, isBlockedTile = () => false) {
    const startBlock = getBlockAt(doorX, doorY);
    if (!startBlock || startBlock.type !== 'door') {
        return { enclosed: false, reason: "Interact with a placed door." };
    }

    const orthogonal = [
        { x: doorX, y: doorY - 1 },
        { x: doorX, y: doorY + 1 },
        { x: doorX - 1, y: doorY },
        { x: doorX + 1, y: doorY }
    ];

    for (const seed of orthogonal) {
        if (getBlockAt(seed.x, seed.y) || isBlockedTile(seed.x, seed.y)) continue;

        const interior = new Set([`${seed.x}_${seed.y}`]);
        const interiorList = [{ tx: seed.x, ty: seed.y }];
        const perimeterMap = new Map();
        const queue = [seed];
        let leaked = false;

        while (queue.length > 0) {
            const curr = queue.shift();

            // 8-directional check ensures missing diagonal corners properly leak
            for (let dx = -1; dx <= 1; dx++) {
                for (let dy = -1; dy <= 1; dy++) {
                    if (dx === 0 && dy === 0) continue;
                    const nx = curr.x + dx;
                    const ny = curr.y + dy;
                    const nKey = `${nx}_${ny}`;
                    const block = getBlockAt(nx, ny);

                    if (block && (block.type === 'wall' || block.type === 'door')) {
                        if (!perimeterMap.has(nKey)) {
                            perimeterMap.set(nKey, { tx: nx, ty: ny, type: block.type });
                        }
                        continue;
                    }

                    if (isBlockedTile(nx, ny)) {
                        leaked = true;
                        break;
                    }

                    if (!interior.has(nKey)) {
                        interior.add(nKey);
                        interiorList.push({ tx: nx, ty: ny });

                        if (interior.size > MAX_INTERIOR_TILES) {
                            leaked = true;
                            break;
                        }
                        queue.push({ x: nx, y: ny });
                    }
                }
                if (leaked) break;
            }
            if (leaked) break;
        }

        if (!leaked && interiorList.length >= 1 && perimeterMap.has(`${doorX}_${doorY}`)) {
            const perimeter = Array.from(perimeterMap.values());
            const doors = perimeter.filter(b => b.type === 'door');
            const walls = perimeter.filter(b => b.type === 'wall');

            if (doors.length >= 1 && walls.length >= 3) {
                return {
                    enclosed: true,
                    interior: interiorList,
                    perimeter,
                    doors,
                    walls
                };
            }
        }
    }

    return {
        enclosed: false,
        reason: "Not enclosed! Connect walls around the interior back to the door."
    };
}

/**
 * Converts an enclosed structure (interior + perimeter) into modular
 * exterior roof/siding/wall/door tiles while keeping the full footprint
 * as a single roomID.
 */
export function computeHouseLayout(structure) {
    const allMap = new Map();
    for (const t of structure.interior) {
        allMap.set(`${t.tx}_${t.ty}`, { tx: t.tx, ty: t.ty, isDoor: false });
    }
    for (const p of structure.perimeter) {
        allMap.set(`${p.tx}_${p.ty}`, { tx: p.tx, ty: p.ty, isDoor: p.type === 'door' });
    }

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const cell of allMap.values()) {
        if (cell.tx < minX) minX = cell.tx;
        if (cell.tx > maxX) maxX = cell.tx;
        if (cell.ty < minY) minY = cell.ty;
        if (cell.ty > maxY) maxY = cell.ty;
    }

    const tiles = [];
    const doors = [];

    for (const cell of allMap.values()) {
        const { tx, ty, isDoor } = cell;
        const isLeftEdge = !allMap.has(`${tx - 1}_${ty}`);
        const isRightEdge = !allMap.has(`${tx + 1}_${ty}`);
        const hasNorth1 = allMap.has(`${tx}_${ty - 1}`);
        const hasNorth2 = allMap.has(`${tx}_${ty - 2}`);
        const hasSouth1 = allMap.has(`${tx}_${ty + 1}`);
        const hasSouth2 = allMap.has(`${tx}_${ty + 2}`);
        const hasSouth3 = allMap.has(`${tx}_${ty + 3}`);

        let tileID = 42;

        if (isDoor) {
            tileID = 49; // Closed Door
            doors.push({ tx, ty });
        } else if (!hasSouth1) {
            // Front wall row: stacked cut log ends on left/right, windows/walls in middle
            if (isLeftEdge) tileID = 78;
            else if (isRightEdge) tileID = 79;
            else tileID = (Math.abs(tx) % 2 === 0) ? 52 : 50;
        } else if (!hasNorth1) {
            // Topmost roof row: darkened rear planks + ridge log + front planks
            tileID = 70;
        } else if (!hasSouth2) {
            // Row 1 above front wall: upper log wall on 4+ tall houses, or eaves on 3-tall houses
            if (hasNorth2) {
                if (isLeftEdge) tileID = 78;
                else if (isRightEdge) tileID = 79;
                else tileID = 48;
            } else {
                if (isLeftEdge) tileID = 76;
                else if (isRightEdge) tileID = 77;
                else tileID = 75;
            }
        } else if (!hasSouth3) {
            // Row 2 above front wall: lower roof eaves with cut logs across
            if (isLeftEdge) tileID = 76;
            else if (isRightEdge) tileID = 77;
            else tileID = 75;
        } else {
            // Middle roof slope (for 5+ tall houses)
            tileID = 40;
        }

        tiles.push({ tx, ty, tileID, isDoor });
    }

    return {
        tiles,
        doors,
        minX,
        maxX,
        minY,
        maxY,
        width: maxX - minX + 1,
        height: maxY - minY + 1,
        meta: {
            type: 'MODULAR_HOUSE',
            frontX: minX,
            frontY: maxY,
            minX,
            maxX,
            minY,
            maxY
        }
    };
}