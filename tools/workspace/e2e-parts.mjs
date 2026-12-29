/**
 * How the spec files of an app are dealt out between the machines that run it.
 *
 * Playwright's `--shard` cuts the files in the order they come, into runs of as many tests each,
 * and a test is not a unit of time: the memory specs of both apps are a handful of tests that take
 * minutes, they come last by name, and the machine that got them ran twice as long as the other.
 * So the files are dealt by the seconds they took instead: the heaviest first, each to the part
 * with the fewest so far. The result depends on nothing but the names and this table, so every
 * machine of a run reaches the same parts without asking another.
 */

/**
 * Seconds of each spec file that took ten or more in a run on Linux, which is what a run names
 * as slow (`reportSlowTests`), apart for the cases that measure and for the rest: each group is
 * dealt on its own, since one runs one window at a time and the other three, and the two apps of a
 * group together. Every other file
 * counts the same, `DEFAULT_SECONDS`: they are the greater number of files and the lesser part of
 * the time, a few seconds each. A file that grows is added here with the seconds the log of a run
 * gives it; a new file needs nothing until it is slow.
 */
export const SECONDS = {
    async: {
        libre: {
            'graphql-connection.spec.ts': 27,
            'script-attacks.spec.ts': 22,
            'scripts.spec.ts': 21,
            'socketio-path.spec.ts': 21,
            'schema-editor.spec.ts': 19,
            'asyncapi-import.spec.ts': 15,
            'editor-type.spec.ts': 15,
            'dialed-address.spec.ts': 13,
            'faults.spec.ts': 12,
            'folder-settings.spec.ts': 12,
            'realtime-road.spec.ts': 12,
            'script-editor.spec.ts': 12,
            'connection-settings.spec.ts': 11,
            'workbench-path.spec.ts': 11,
        },
        medida: {
            'script-memory.spec.ts': 51,
            'workload-memory.spec.ts': 31,
            'outside-burst.spec.ts': 22,
            'release-memory.spec.ts': 17,
        },
    },
    sync: {
        libre: {
            'script-memory.spec.ts': 33,
            'two-machines-one-origin.spec.ts': 27,
            'script-attacks.spec.ts': 20,
            'request-road.spec.ts': 18,
            'scripts.spec.ts': 18,
            'long-environment.spec.ts': 14,
            'folder-auth-headers.spec.ts': 13,
            'folder-exchange.spec.ts': 11,
            'graphql-request.spec.ts': 11,
            'request-auth.spec.ts': 10,
        },
        medida: {
            'script-memory.spec.ts': 117,
            'workload-memory.spec.ts': 162,
            'release-memory.spec.ts': 30,
            'outside-burst.spec.ts': 25,
            'closed-editors.spec.ts': 22,
        },
    },
};

/** Each file of an app with the seconds of its two groups together. */
function whole({ libre, medida }) {
    const seconds = { ...libre };

    for (const [file, measured] of Object.entries(medida)) {
        seconds[file] = (seconds[file] ?? 0) + measured;
    }

    return seconds;
}

/** What the files of a group of cases are dealt by. */
const GROUP_SECONDS = {
    libre: ({ libre }) => libre,
    medida: ({ medida }) => medida,
    todos: whole,
    sistema: whole,
};

/**
 * @param {'async' | 'sync'} app
 * @param {'libre' | 'medida' | 'todos' | 'sistema'} cases
 * @returns {Record<string, number>} the seconds of the slow files of that app in that group
 */
export function secondsOf(app, cases) {
    return GROUP_SECONDS[cases](SECONDS[app]);
}

/** What a file not in the table counts: the average of the files that took under ten. */
export const DEFAULT_SECONDS = 5;

/**
 * @param {readonly string[]} files the spec files of an app, by name
 * @param {Readonly<Record<string, number>>} seconds what the slow ones of them take
 * @param {number} total how many machines the app is dealt between
 * @returns {string[][]} the files of each machine, by name; every file is in exactly one
 */
export function partsOf(files, seconds, total) {
    if (!Number.isInteger(total) || total < 1) {
        throw new RangeError(`cannot deal files between ${String(total)} machines`);
    }

    const weight = (file) => seconds[file] ?? DEFAULT_SECONDS;
    const parts = Array.from({ length: total }, () => ({ files: [], seconds: 0 }));
    const heaviestFirst = [...files].sort((a, b) => weight(b) - weight(a) || (a < b ? -1 : 1));

    for (const file of heaviestFirst) {
        const lightest = parts.reduce((least, part) =>
            part.seconds < least.seconds ? part : least,
        );

        lightest.files.push(file);
        lightest.seconds += weight(file);
    }

    return parts.map((part) => part.files.sort());
}

/**
 * @param {string} part which one a machine runs, as `1/2`: the first of two
 * @returns {{ current: number, total: number }}
 */
export function partNamed(part) {
    const [current, total, ...rest] = part.split('/').map(Number);

    if (rest.length > 0 || !Number.isInteger(current) || !Number.isInteger(total)) {
        throw new RangeError(`not a part of a run, as 1/2: ${part}`);
    }

    if (current < 1 || current > total) {
        throw new RangeError(`no part ${String(current)} of ${String(total)}`);
    }

    return { current, total };
}
