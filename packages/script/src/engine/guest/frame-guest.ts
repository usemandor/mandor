import { UNREADABLE } from '../parse-thrown.js';

// Reads a thrown value as one JSON text of its name, message and stack, with the `toText` and
// `encode` it is given: whoever builds it hands over the ones it kept before any script ran, so a
// script that replaces `String` or `JSON.stringify` cannot change what this reports. A value whose
// fields cannot be read is the error that could not be read.
const DESCRIBE_WITH = String.raw`(toText, encode) => (thrown) => {
    try {
        const box = thrown !== null && (typeof thrown === 'object' || typeof thrown === 'function');
        const name = box && typeof thrown.name === 'string' ? thrown.name : 'Error';
        const message = box && typeof thrown.message === 'string' ? thrown.message : toText(thrown);
        const stack = box && typeof thrown.stack === 'string' ? thrown.stack : '';

        return encode({ name, message, stack });
    } catch {
        return encode({ name: ${JSON.stringify(UNREADABLE.errorName)}, message: ${JSON.stringify(UNREADABLE.message)}, stack: '' });
    }
}`;

/**
 * The describe the host keeps for a run: built in the context before the script, with the
 * `String` and `JSON.stringify` it has then. It returns one JSON text.
 */
export const DESCRIBE_THROWN = `(${DESCRIBE_WITH})(String, JSON.stringify)`;

/**
 * The guest that ends the run: it reads a thrown value as `display` writes any other, so a throw of
 * what is no error reads as a case says it, and builds the one JSON text the host reads. `run` is
 * what the frame calls with the script. Needs `I`, `OUT`, `ARGS`, `RESCUE`, `PENDING_MESSAGE`,
 * `display` and `reportUnattended`.
 */
export const FRAME_GUEST = `const describe = (${DESCRIBE_WITH})(display, I.stringify);
function finish(failed, thrown) {
    const result = { effects: OUT.effects, logs: OUT.logs, tests: OUT.tests };

    if (failed) {
        result.error = describe(thrown);
    }

    reportUnattended();
    result.unhandled = OUT.unhandled;

    return I.stringify(result);
}

let ended = null;

// A callback the script left behind that throws is the error of the script, as in Node.
function abort(thrown) {
    ended = { failed: true, thrown };
}

function failing() {
    return ended !== null && ended.failed;
}

// The promise of the run never settles: the host asks for the output once nothing can move, with no
// job left and no send unanswered, so what hangs from a send or a case nobody awaited is in it. A
// case that still waits then stays as not finished, and a script that still waits is its error.
function conclude() {
    return ended === null
        ? finish(true, { name: 'ScriptPending', message: PENDING_MESSAGE, stack: '' })
        : finish(ended.failed, ended.thrown);
}

I.define(globalThis, RESCUE, { value: conclude });

return function run(user) {
    const end = (failed, thrown) => {
        if (!failing()) {
            ended = { failed, thrown };
        }
    };

    I.then(user(...ARGS), () => end(false), (thrown) => end(true, thrown));

    return new I.Promise(() => {});
};
`;
