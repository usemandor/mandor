const FAR = 1e9;
// How many samples aside, and how much lower, the ground has to be for a sample to be a ridge.
const REACH = 3;
const DROP = 1.2;

/** One pass of the squared Euclidean distance transform (Felzenszwalb and Huttenlocher). */
function transformLine(values) {
    const hull = [0];
    const from = [-FAR];

    function meets(q, r) {
        return (values[q] + q * q - (values[r] + r * r)) / (2 * q - 2 * r);
    }

    for (let q = 1; q < values.length; q += 1) {
        while (meets(q, hull.at(-1)) <= from.at(-1)) {
            hull.pop();
            from.pop();
        }

        from.push(meets(q, hull.at(-1)));
        hull.push(q);
    }

    let k = 0;

    return values.map((_, q) => {
        while (k + 1 < hull.length && from[k + 1] < q) {
            k += 1;
        }

        return (q - hull[k]) ** 2 + values[hull[k]];
    });
}

function transformGrid(grid, side, [step, jump]) {
    for (let line = 0; line < side; line += 1) {
        const at = Array.from({ length: side }, (_, i) => line * jump + i * step);
        const done = transformLine(at.map((index) => grid[index]));

        at.forEach((index, i) => {
            grid[index] = done[i];
        });
    }
}

/** The distance, in samples, from every sample to the nearest one without ink. */
function distances({ mask, size }) {
    const side = size + 2;
    const grid = new Float64Array(side * side);

    for (let i = 0; i < mask.length; i += 1) {
        grid[(Math.floor(i / size) + 1) * side + (i % size) + 1] = mask[i] * FAR;
    }

    transformGrid(grid, side, [side, 1]);
    transformGrid(grid, side, [1, side]);

    return { grid: grid.map(Math.sqrt), side };
}

/**
 * The width of the stroke through a sample that sits on the middle line of one: twice its
 * distance to the edge, less the one sample a single middle line would count twice.
 */
function widthThrough(grid, index, step) {
    const here = grid[index];
    const falls = [-1, 1].every((way) => here - (grid[index + way * REACH * step] ?? 0) > DROP);

    if (!falls) {
        return undefined;
    }

    const flat = grid[index - step] === here || grid[index + step] === here;

    return 2 * here - (flat ? 0 : 1);
}

/** The median width, in pixels, of what is drawn: where the ink is a stroke, how thick it is. */
export function measureStroke(raster) {
    const { grid, side } = distances(raster);
    const widths = [];

    for (let index = 0; index < grid.length; index += 1) {
        const width = widthThrough(grid, index, 1) ?? widthThrough(grid, index, side);

        if (grid[index] >= REACH && width !== undefined) {
            widths.push(width / raster.samples);
        }
    }

    widths.sort((a, b) => a - b);

    return widths[Math.floor(widths.length / 2)] ?? 0;
}
