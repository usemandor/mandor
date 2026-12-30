import type { ErrorCode } from '@mandor/ipc';
import type { ResourceUri } from '@mandor/schema';
import { bridge, createHeldWrites } from '@mandor/shell';

import { docsStore } from '../docs-store.js';
import { docNameOf, docWorkspaceOf } from './doc-resource.js';
import { takeReadTurn } from './take-read-turn.js';

const WRITES = createHeldWrites<ResourceUri, string>({
    write: (resource, text) =>
        bridge.doc.write({
            workspaceId: docWorkspaceOf(resource),
            name: docNameOf(resource),
            text,
        }),
    shown: (resource) => docsStore.getState().texts[resource],
});

/**
 * Puts a change on disk once the typing stops. The text reaches the store before it reaches disk:
 * whoever else is showing the file —the preview, the strip of an item— is looking at what was
 * typed, not at what was written.
 */
export function scheduleDocWrite(
    resource: ResourceUri,
    text: string,
    onFailure: (code: ErrorCode) => void,
): void {
    takeReadTurn(resource);
    docsStore.getState().setText(resource, text);
    WRITES.schedule(resource, text, onFailure);
}

/**
 * Sends the write still waiting for the typing to stop now: the file is about to be read again.
 * Answers with what was typed when disk did not take it, and `null` when the file can be read.
 */
export function flushPendingDocWrite(resource: ResourceUri): Promise<string | null> {
    return WRITES.flush(resource);
}

/** Drops a write that has not gone out yet, so a revert is not undone a moment after it lands. */
export function cancelDocWrite(resource: ResourceUri): void {
    WRITES.cancel(resource);
}

/** Drops what is still to be written for a change that may be refused; answers how to undo that. */
export function holdDocWrite(resource: ResourceUri): () => void {
    return WRITES.hold(resource);
}
