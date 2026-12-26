const STEPS = 24;

function sample(pointAt) {
    return Array.from({ length: STEPS + 1 }, (_, index) => pointAt(index / STEPS));
}

/** The points along a cubic Bézier, both ends included. */
export function cubicPoints(from, first, second, to) {
    return sample((t) => {
        const u = 1 - t;
        const weights = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];

        return [0, 1].map(
            (axis) =>
                weights[0] * from[axis] +
                weights[1] * first[axis] +
                weights[2] * second[axis] +
                weights[3] * to[axis],
        );
    });
}

function angleBetween(u, v) {
    return Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]);
}

/** The endpoint notation of an arc turned into its centre and end vectors (SVG 1.1, F.6.5). */
function centreOfArc(from, { radii, rotation, large, sweep, to }) {
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    const half = [(from[0] - to[0]) / 2, (from[1] - to[1]) / 2];
    const local = [cos * half[0] + sin * half[1], cos * half[1] - sin * half[0]];
    const excess = (local[0] / radii[0]) ** 2 + (local[1] / radii[1]) ** 2;
    const [rx, ry] = radii.map((radius) => radius * Math.sqrt(Math.max(1, excess)));
    const spread = (rx * local[1]) ** 2 + (ry * local[0]) ** 2;
    const length = Math.sqrt(Math.max(0, (rx * ry) ** 2 - spread) / spread);
    const side = large === sweep ? -length : length;
    const offset = [(side * rx * local[1]) / ry, (-side * ry * local[0]) / rx];
    const centre = [
        cos * offset[0] - sin * offset[1] + (from[0] + to[0]) / 2,
        sin * offset[0] + cos * offset[1] + (from[1] + to[1]) / 2,
    ];
    const start = [(local[0] - offset[0]) / rx, (local[1] - offset[1]) / ry];
    const end = [(-local[0] - offset[0]) / rx, (-local[1] - offset[1]) / ry];

    return { centre, radii: [rx, ry], start, end };
}

/** The signed angle an arc covers: clockwise on screen when its sweep flag is set. */
function sweptAngle(start, end, sweep) {
    const angle = angleBetween(start, end);

    if (sweep && angle < 0) {
        return angle + 2 * Math.PI;
    }

    if (!sweep && angle > 0) {
        return angle - 2 * Math.PI;
    }

    return angle;
}

/** The points along an elliptical arc, both ends included. */
export function arcPoints(from, arc) {
    const radii = arc.radii.map(Math.abs);

    if (radii.includes(0)) {
        return [from, arc.to];
    }

    const { centre, radii: fitted, start, end } = centreOfArc(from, { ...arc, radii });
    const first = angleBetween([1, 0], start);
    const swept = sweptAngle(start, end, arc.sweep);
    const cos = Math.cos(arc.rotation);
    const sin = Math.sin(arc.rotation);

    return sample((t) => {
        const angle = first + swept * t;
        const x = fitted[0] * Math.cos(angle);
        const y = fitted[1] * Math.sin(angle);

        return [centre[0] + cos * x - sin * y, centre[1] + sin * x + cos * y];
    });
}
