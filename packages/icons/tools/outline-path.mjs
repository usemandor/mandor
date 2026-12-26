import { arcPoints, cubicPoints } from './flatten-curve.mjs';
import { readPathCommands } from './read-path-commands.mjs';

// Which numbers of each command move with the pen when the command is relative.
const AXES = {
    M: 'xy',
    L: 'xy',
    H: 'x',
    V: 'y',
    C: 'xyxyxy',
    S: 'xyxy',
    Q: 'xyxy',
    T: 'xy',
    A: '-----xy',
    Z: '',
};

function absolute({ letter, values }, at) {
    const relative = letter === letter.toLowerCase();
    const base = relative ? { x: at[0], y: at[1], '-': 0 } : { x: 0, y: 0, '-': 0 };
    const axes = AXES[letter.toUpperCase()];

    return values.map((value, index) => value + base[axes[index]]);
}

function append(pen, kind, points) {
    const to = points.at(-1);

    if (pen.subpath === undefined) {
        pen.subpath = [];
        pen.subpaths.push(pen.subpath);
    }

    if (kind === 'curve' || Math.hypot(to[0] - pen.at[0], to[1] - pen.at[1]) > 1e-6) {
        pen.subpath.push({ kind, points });
    }

    pen.at = to;
}

function line(pen, to) {
    append(pen, 'line', [pen.at, to]);
}

function reflected(pen, control) {
    return [2 * pen.at[0] - (control ?? pen.at)[0], 2 * pen.at[1] - (control ?? pen.at)[1]];
}

function cubic(pen, first, second, to) {
    append(pen, 'curve', cubicPoints(pen.at, first, second, to));
    pen.cubic = second;
}

/** A quadratic is the cubic whose controls sit two thirds of the way to its own. */
function quadratic(pen, control, to) {
    const [first, second] = [pen.at, to].map((end) => [
        end[0] + (2 / 3) * (control[0] - end[0]),
        end[1] + (2 / 3) * (control[1] - end[1]),
    ]);

    append(pen, 'curve', cubicPoints(pen.at, first, second, to));
    pen.quadratic = control;
}

const DRAW = {
    M(pen, [x, y]) {
        pen.at = [x, y];
        pen.start = pen.at;
        pen.subpath = undefined;
    },
    L: (pen, [x, y]) => line(pen, [x, y]),
    H: (pen, [x]) => line(pen, [x, pen.at[1]]),
    V: (pen, [y]) => line(pen, [pen.at[0], y]),
    C: (pen, [a, b, c, d, x, y]) => cubic(pen, [a, b], [c, d], [x, y]),
    S: (pen, [c, d, x, y]) => cubic(pen, reflected(pen, pen.cubic), [c, d], [x, y]),
    Q: (pen, [a, b, x, y]) => quadratic(pen, [a, b], [x, y]),
    T: (pen, [x, y]) => quadratic(pen, reflected(pen, pen.quadratic), [x, y]),
    A(pen, [rx, ry, turn, large, sweep, x, y]) {
        const rotation = (turn * Math.PI) / 180;
        const arc = { radii: [rx, ry], rotation, large, sweep, to: [x, y] };

        append(pen, 'curve', arcPoints(pen.at, arc));
    },
    Z(pen) {
        line(pen, pen.start);
        pen.subpath = undefined;
    },
};

/** A fill closes every subpath, whether or not the data says so. */
function closed(subpath) {
    const from = subpath.at(-1).points.at(-1);
    const to = subpath[0].points[0];

    if (Math.hypot(to[0] - from[0], to[1] - from[1]) <= 1e-6) {
        return subpath;
    }

    return [...subpath, { kind: 'line', points: [from, to] }];
}

/** Path data as closed subpaths of straight and curved segments, each one a polyline. */
export function outlinePath(d) {
    const pen = { at: [0, 0], start: [0, 0], subpaths: [] };

    for (const command of readPathCommands(d)) {
        const upper = command.letter.toUpperCase();

        DRAW[upper](pen, absolute(command, pen.at));
        pen.cubic = 'CS'.includes(upper) ? pen.cubic : undefined;
        pen.quadratic = 'QT'.includes(upper) ? pen.quadratic : undefined;
    }

    return pen.subpaths.filter((subpath) => subpath.length > 0).map(closed);
}
