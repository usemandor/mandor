const INSIDE = {
    nonzero: (winding) => winding !== 0,
    evenodd: (winding) => winding % 2 !== 0,
};

function edgesOf(subpaths) {
    return subpaths.flat().flatMap(({ points }) => points.slice(1).map((to, i) => [points[i], to]));
}

/** Where the outline crosses a horizontal line, left to right, and which way it was going. */
function crossingsAt(edges, y) {
    return edges
        .filter(([from, to]) => from[1] <= y !== to[1] <= y)
        .map(([from, to]) => ({
            x: from[0] + ((y - from[1]) / (to[1] - from[1])) * (to[0] - from[0]),
            turn: to[1] > from[1] ? 1 : -1,
        }))
        .sort((a, b) => a.x - b.x);
}

function fillRow(mask, { row, size, samples }, crossings, inside) {
    let winding = 0;

    for (const [index, { x, turn }] of crossings.entries()) {
        winding += turn;

        if (inside(winding)) {
            const first = Math.max(0, Math.ceil(x * samples - 0.5));
            const end = Math.min(size, Math.ceil(crossings[index + 1].x * samples - 0.5));

            mask.fill(1, row * size + first, row * size + Math.max(first, end));
        }
    }
}

/** The ink of some shapes on the 16 canvas, `samples` to the pixel, each shape under its rule. */
export function rasterizeShapes(shapes, samples) {
    const size = 16 * samples;
    const mask = new Uint8Array(size * size);

    for (const { subpaths, rule } of shapes) {
        const edges = edgesOf(subpaths);

        for (let row = 0; row < size; row += 1) {
            const crossings = crossingsAt(edges, (row + 0.5) / samples);

            fillRow(mask, { row, size, samples }, crossings, INSIDE[rule]);
        }
    }

    return { mask, size, samples };
}
