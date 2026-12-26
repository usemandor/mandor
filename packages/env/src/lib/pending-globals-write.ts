import type { Variable } from '@mandor/schema';
import { createPendingWrites } from '@mandor/shell';

import { envStore } from '../env-store.js';
import { fileList } from './writable-variables.js';

/** The globals are one list per origin: one key, and the origin is the store's to know. */
const ORIGIN = 'globals';

type GlobalsWrite = {
    variables: readonly Variable[];
    /** Told once the file holds all of them. */
    landed?: (() => void) | undefined;
};

const PENDING = createPendingWrites<string, GlobalsWrite>((_key, write) => writeNow(write));

/**
 * Writes what the file can hold of the globals a moment after the last key, like an environment:
 * typing a value is many changes and one write.
 */
export function scheduleGlobalsWrite(variables: readonly Variable[], landed?: () => void): void {
    PENDING.schedule(ORIGIN, { variables, landed });
}

/** Writes now what waits, before the globals are read again from disk. */
export function flushPendingGlobalsWrite(): Promise<void> {
    return PENDING.flush(ORIGIN);
}

async function writeNow({ variables, landed }: GlobalsWrite): Promise<void> {
    const list = fileList(variables);

    if (!(await envStore.getState().setGlobals(list.variables))) {
        return;
    }

    list.landed();

    if (list.whole) {
        landed?.();
    }
}
