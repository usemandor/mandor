import { findFlatCaps } from './find-flat-caps.mjs';
import { measureStroke } from './measure-stroke.mjs';
import { outlinePath } from './outline-path.mjs';
import { rasterizeShapes } from './rasterize-shapes.mjs';

const SAMPLES = 20;
const EXACT = 0.01;
// Shorter than this, a straight piece is a joint between curves, not an edge.
const EDGE = 0.5;
// The two sides of a one pixel stem centred on the axis of the canvas.
const AXIS_STEM = [7.5, 8.5];

function boxOf(points) {
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);

    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function near(value, target) {
    return Math.abs(value - target) < EXACT;
}

/** The position of a segment that is an upright or a level edge: nothing for any other. */
function straightEdge({ kind, points }) {
    const [from, to] = points;

    if (kind !== 'line' || Math.hypot(to[0] - from[0], to[1] - from[1]) < EDGE) {
        return [];
    }

    return ['x', 'y']
        .map((axis, i) => ({ axis, at: from[i], other: to[i] }))
        .filter(({ at, other }) => Math.abs(at - other) < EXACT / 2)
        .map(({ axis, at }) => ({ axis, at }));
}

/** The straight upright and level edges that fall between pixels and would be drawn grey. */
function offGridEdges(segments) {
    const edges = segments.flatMap(straightEdge);

    function isStemOnAxis({ axis, at }) {
        const both = AXIS_STEM.every((side) =>
            edges.some((edge) => edge.axis === axis && near(edge.at, side)),
        );

        return both && AXIS_STEM.some((side) => near(at, side));
    }

    return edges.filter((edge) => !near(edge.at, Math.round(edge.at)) && !isStemOnAxis(edge));
}

/**
 * What the drawing standard is about, read from the paths as the registry carries them: the box
 * of the ink, the straight edges off the pixel grid, the square stroke ends and the stroke width.
 */
export function measureIcon(paths) {
    const shapes = paths.map(({ d, fillRule = 'nonzero' }) => ({
        subpaths: outlinePath(d),
        rule: fillRule,
    }));
    const subpaths = shapes.flatMap((shape) => shape.subpaths);
    const segments = subpaths.flat();
    const raster = rasterizeShapes(shapes, SAMPLES);

    return {
        box: boxOf(segments.flatMap(({ points }) => points)),
        offGrid: offGridEdges(segments),
        flatCaps: findFlatCaps(subpaths, raster),
        strokeWidth: measureStroke(raster),
    };
}
