import { fireAndForget, shellStore } from '@mandor/shell';

import { loadCollection } from './load-collection.js';

/** However long a read took, a change waits no longer than this for the next one. */
const LONGEST_REST = 1_000;

/** What changed in each workspace while its last change was being read, or rested after. */
const waiting = new Map<string, Set<string>>();

/**
 * Reads again what another process changed in the collections of the open workspace. A change is
 * read at once. Those that arrive while it is read, and for as long again, come together in the
 * next read: a writer that goes one file after another, as an agent does, does not keep main
 * reading a big workspace from end to end.
 */
export function followCollection(workspaceId: string, changed: readonly string[]): void {
    const held = waiting.get(workspaceId);

    if (held === undefined) {
        waiting.set(workspaceId, new Set());
        fireAndForget(readAndRest(workspaceId, changed));

        return;
    }

    for (const path of changed) {
        held.add(path);
    }
}

async function readAndRest(workspaceId: string, changed: readonly string[]): Promise<void> {
    const started = Date.now();

    try {
        await loadCollection(workspaceId, changed);
        await rest(Math.min(Date.now() - started, LONGEST_REST));
    } finally {
        readWaiting(workspaceId);
    }
}

function rest(time: number): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(resolve, time);
    });
}

/** A workspace the window has left is read whole when it is opened again. */
function readWaiting(workspaceId: string): void {
    const held = waiting.get(workspaceId);

    waiting.delete(workspaceId);

    if (
        held === undefined ||
        held.size === 0 ||
        shellStore.getState().activeWorkspaceId !== workspaceId
    ) {
        return;
    }

    followCollection(workspaceId, [...held]);
}
