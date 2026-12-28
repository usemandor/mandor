/**
 * The promises of the script, watched so a rejection nobody attends is said and not lost: the
 * engine tells nobody about them. `then` notes that somebody attends to the promise, and watches
 * the one it makes; `constructor` is not the one the engine knows, so `await` asks `then` too.
 * The promise of an `async` function is made inside the engine, so the script is written to hand
 * it over (`watchAsync`). What is rejected and unattended when the run ends is told to the host,
 * with where it was thrown and where it was made; attending to it later is no error. Needs `I`,
 * `OUT`, `WATCH_NAME`, `display` and `cut`.
 */
export const PROMISE_GUEST = String.raw`
const WATCHED = new I.WeakMap();
const REJECTED = [];

function watch(promise) {
    const record = { attended: false, reason: undefined, made: new I.Error().stack };

    I.mapSet(WATCHED, promise, record);
    I.then(promise, undefined, (reason) => {
        record.reason = reason;
        I.push(REJECTED, record);
    });

    return promise;
}

function attend(value) {
    const record = I.mapGet(WATCHED, value);

    if (record !== undefined) {
        record.attended = true;
    }
}

// Follows what a piece of the API waits for. A promise is followed with the kept then, whatever
// the script did to the one of the prototype; anything else is made a promise first.
function follow(value, onDone, onThrown) {
    attend(value);

    try {
        return I.then(value, onDone, onThrown);
    } catch {
        return I.then(I.resolve(value), onDone, onThrown);
    }
}

function ScriptPromise(executor) {
    if (new.target === undefined) {
        throw new I.TypeError('A promise is made with new');
    }

    return watch(I.construct(I.Promise, [executor], new.target));
}

// The statics are inherited and build with it. What then makes is the engine's own, watched by
// then itself: made by ScriptPromise, watching it would watch what the watch makes, without end.
I.setPrototypeOf(ScriptPromise, I.Promise);
ScriptPromise.prototype = I.Promise.prototype;
I.define(ScriptPromise, 'name', { value: 'Promise' });
I.define(ScriptPromise, I.species, { value: I.Promise });
I.define(I.Promise.prototype, 'constructor', { value: ScriptPromise });
I.define(I.Promise.prototype, 'then', {
    value: function then(onFulfilled, onRejected) {
        attend(this);

        return watch(I.then(this, onFulfilled, onRejected));
    },
});
I.define(globalThis, 'Promise', { value: ScriptPromise });

I.define(globalThis, WATCH_NAME, { value: watch });

// The stack of what was thrown, when it has one that can be read.
function stackOf(reason) {
    try {
        return typeof reason.stack === 'string' ? reason.stack : '';
    } catch {
        return '';
    }
}

function reportUnattended() {
    for (let index = 0; index < REJECTED.length; index += 1) {
        const record = REJECTED[index];

        if (!record.attended) {
            const stack = stackOf(record.reason) + record.made;

            I.push(OUT.unhandled, { message: cut(display(record.reason)), stack });
        }
    }
}
`;
