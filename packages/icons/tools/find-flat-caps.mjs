// A cap is about as long as the stroke is wide.
const CAP = [0.7, 1.35];
// The sides of a stroke have to run at least this far to be sides.
const SIDE = 0.5;

function direction(from, to) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);

    return [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
}

function chord({ points }) {
    return Math.hypot(points.at(-1)[0] - points[0][0], points.at(-1)[1] - points[0][1]);
}

function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1];
}

function cross(a, b) {
    return a[0] * b[1] - a[1] * b[0];
}

function middleOf({ points }) {
    return [0, 1].map((axis) => (points[0][axis] + points[1][axis]) / 2);
}

function inkAt({ mask, size, samples }, [x, y]) {
    return mask[Math.floor(y * samples) * size + Math.floor(x * samples)] === 1;
}

/** Whether the segment joins two sides that run back along each other, turning the same way. */
function closesSides(before, cap, after) {
    const arriving = direction(before.points.at(-2), before.points.at(-1));
    const leaving = direction(after.points[0], after.points[1]);
    const across = direction(cap.points[0], cap.points[1]);
    const back = dot(arriving, leaving) < -0.98 && Math.abs(dot(arriving, across)) < 0.2;

    return back && cross(arriving, across) * cross(across, leaving) > 0;
}

/** A stroke ends there when there is ink behind the segment and nothing beyond it. */
function endsStroke(raster, before, cap) {
    const ahead = direction(before.points.at(-2), before.points.at(-1));
    const middle = middleOf(cap);
    const [behind, beyond] = [-0.1, 0.1].map((step) => [
        middle[0] + ahead[0] * step,
        middle[1] + ahead[1] * step,
    ]);

    return inkAt(raster, behind) && !inkAt(raster, beyond);
}

function isFlatCap(raster, segments, index) {
    const cap = segments[index];
    const before = segments.at(index - 1);
    const after = segments[(index + 1) % segments.length];
    const length = chord(cap);
    const sized = cap.kind === 'line' && length >= CAP[0] && length <= CAP[1];

    if (!sized || chord(before) < SIDE || chord(after) < SIDE) {
        return false;
    }

    return closesSides(before, cap, after) && endsStroke(raster, before, cap);
}

/** The middle of every stroke end that is cut square instead of rounded. */
export function findFlatCaps(subpaths, raster) {
    return subpaths.flatMap((segments) =>
        segments.filter((_, index) => isFlatCap(raster, segments, index)).map(middleOf),
    );
}
