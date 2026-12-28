import { fireAndForget } from '../fire-and-forget.js';
import { onOriginLeft } from '../origin/origin-scope.js';
import { allAheadSent } from './ahead-queue.js';
import { holdPaths } from './kept-moves.js';

/** How long the typing has to stop before an edit goes to disk. */
const QUIET = 400;

/** Every kind of edit on its way to disk, so the window can send them all out at once. */
const KINDS = new Set<() => Promise<void>>();

/**
 * With no timer, what waits is held: only a flush or the next edit of its key sends it. `release`
 * lets go of the path its key was typed on.
 */
type Waiting<Value> = {
    timer: ReturnType<typeof setTimeout> | undefined;
    value: Value;
    release: () => void;
};

function nothingHeld(): void {
    // Nothing was taken for it.
}

/** The edits of one kind of file on their way to disk, one per key. */
export type PendingWrites<Key extends string, Value> = {
    /** Waits for the typing to stop: a new edit of the key replaces the one waiting. */
    schedule: (key: Key, value: Value) => void;
    /** Keeps what could not be written, with no timer of its own: it leaves with what comes next. */
    hold: (key: Key, value: Value) => void;
    /** What the key waits to write, so a new edit can build on it. */
    waiting: (key: Key) => Value | undefined;
    /** Drops what the key waits to write, so a revert is not undone a moment after it lands. */
    cancel: (key: Key) => void;
    /** Writes what the key waits to write now, and answers once main has it and what left before. */
    flush: (key: Key) => Promise<void>;
    /** The same, for every key that matches. */
    flushWhere: (match: (key: Key) => boolean) => Promise<void>;
};

/**
 * There is no saving in these apps: the pause in the typing is the only moment there is, so an
 * edit goes to disk once it comes. The timer lives in the module and not inside a component:
 * closing the tab right after the last keystroke must not be what loses it.
 *
 * A flush is for the file that changed under the window and is about to be read again: what was
 * typed goes first, so main can merge it with the change instead of the read erasing it.
 *
 * `quiet` is the pause that counts as the end of the typing; what waits longer than a keystroke
 * (an approval of what was typed) asks for its own.
 */
export function createPendingWrites<Key extends string, Value>(
    write: (key: Key, value: Value) => Promise<void>,
    quiet = QUIET,
): PendingWrites<Key, Value> {
    const pending = new Map<Key, Waiting<Value>>();
    /** The write of each key that left and has not been answered: a flush waits for it too. */
    const leaving = new Map<Key, Promise<void>>();

    const send = (key: Key, { release, value }: Waiting<Value>): Promise<void> => {
        const sent: Promise<void> = write(key, value).finally(() => {
            release();

            if (leaving.get(key) === sent) {
                leaving.delete(key);
            }
        });

        leaving.set(key, sent);

        return sent;
    };

    const taken = (key: Key): Waiting<Value> | undefined => {
        const waiting = pending.get(key);

        if (waiting !== undefined) {
            clearTimeout(waiting.timer);
            pending.delete(key);
        }

        return waiting;
    };

    const cancel = (key: Key): void => {
        taken(key)?.release();
    };

    const flushWhere = async (match: (key: Key) => boolean): Promise<void> => {
        const due = [...pending].filter(([key]) => match(key));
        const gone = [...leaving].filter(([key]) => match(key)).map(([, sent]) => sent);

        for (const [key] of due) {
            taken(key);
        }

        // Each write leaves now, in this same turn: the window may be gone before the next one.
        await Promise.all([...gone, ...due.map(([key, waiting]) => send(key, waiting))]);
    };

    KINDS.add(() => flushWhere(() => true));
    // The switch settles every edit before it leaves: what still waits was typed on the way out,
    // and a write that lands after it would land in the next origin.
    onOriginLeft(() => {
        for (const key of [...pending.keys()]) {
            cancel(key);
        }
    });

    return {
        schedule: (key, value) => {
            // Typed on the path it was first typed on, however many times it is typed again.
            const release = taken(key)?.release ?? holdPaths();

            const timer = setTimeout(() => {
                pending.delete(key);
                fireAndForget(send(key, { release, timer, value }));
            }, quiet);

            pending.set(key, { release, timer, value });
        },
        // What was refused waits with no date: it holds no move back.
        hold: (key, value) => {
            cancel(key);
            pending.set(key, { release: nothingHeld, timer: undefined, value });
        },
        waiting: (key) => pending.get(key)?.value,
        cancel,
        flush: (key) => flushWhere((each) => each === key),
        flushWhere,
    };
}

/**
 * Writes now every edit still waiting for its pause, of every kind, and answers once main has
 * them.
 */
export async function settleTypedWrites(): Promise<void> {
    await Promise.all([...KINDS].map((settle) => settle()));
}

/**
 * The same, and every change of a list or a tree still waiting to be sent: the window is about to
 * close, or to leave its origin, and nothing asked for may stay behind.
 */
export async function settlePendingWrites(): Promise<void> {
    // What was typed leaves in this same turn: the window may be gone before the next one.
    await Promise.all([settleTypedWrites(), allAheadSent()]);
}
