import type { ErrorCode, Result } from '@mandor/ipc';

import { createPendingWrites } from './pending-writes.js';

export type HeldWritesSource<Key, Value> = {
    write: (key: Key, value: Value) => Promise<Result<unknown>>;
    /** What the window shows for the key right now. */
    shown: (key: Key) => Value | undefined;
};

/** The typed edits of one kind of file, and what disk refused of them. */
export type HeldWrites<Key, Value> = {
    /** Waits for the typing to stop: a new edit of the key replaces the one waiting. */
    schedule: (key: Key, value: Value, onFailure: (code: ErrorCode) => void) => void;
    /**
     * Sends the write still waiting now: the file is about to be read again. Answers with what was
     * typed when disk did not take it, and `null` when the file can be read.
     */
    flush: (key: Key) => Promise<Value | null>;
    /** Drops a write that has not gone out, so a revert is not undone a moment after it lands. */
    cancel: (key: Key) => void;
    /**
     * Drops what is still to be written for a change that may be refused, and answers how to take
     * it back. It only comes back while the screen still shows it: what was typed since wins.
     */
    hold: (key: Key) => () => void;
};

type Edit<Value> = { value: Value; onFailure: (code: ErrorCode) => void };

/** Writes that leave once the typing stops, keeping on screen what disk would not take. */
export function createHeldWrites<Key extends string, Value>(
    source: HeldWritesSource<Key, Value>,
): HeldWrites<Key, Value> {
    const refused = new Map<Key, Value>();
    const pending = createPendingWrites<Key, Edit<Value>>(async (key, { value, onFailure }) => {
        const result = await source.write(key, value);

        if (!result.ok) {
            refused.set(key, value);
            onFailure(result.error.code);

            return;
        }

        refused.delete(key);
    });
    const cancel = (key: Key): void => {
        pending.cancel(key);
        refused.delete(key);
    };

    return {
        schedule: (key, value, onFailure) => {
            pending.schedule(key, { value, onFailure });
        },
        flush: async (key) => {
            await pending.flush(key);

            return refused.get(key) ?? null;
        },
        cancel,
        hold: (key) => {
            const waiting = pending.waiting(key);
            const kept = refused.get(key);

            cancel(key);

            return () => {
                const shown = source.shown(key);

                if (kept !== undefined && kept === shown) {
                    refused.set(key, kept);
                }

                if (waiting !== undefined && waiting.value === shown) {
                    pending.schedule(key, waiting);
                }
            };
        },
    };
}
