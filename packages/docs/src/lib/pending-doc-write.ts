import type { ErrorCode } from '@mandor/ipc';
import type { ResourceUri } from '@mandor/schema';

import { bridge, createPendingWrites } from '@mandor/shell';
import { docsStore } from '../docs-store.js';

import { docNameOf, docWorkspaceOf } from './doc-resource.js';
import { takeReadTurn } from './take-read-turn.js';

type DocWrite = { text: string; onFailure: (code: ErrorCode) => void };

const PENDING = createPendingWrites<ResourceUri, DocWrite>(writeNow);

/** What was typed and disk refused: the window keeps showing it instead of what the file holds. */
const REFUSED = new Map<ResourceUri, string>();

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
    PENDING.schedule(resource, { text, onFailure });
}

/**
 * Sends the write still waiting for the typing to stop now: the file is about to be read again.
 * Answers with what was typed when disk did not take it, and `null` when the file can be read.
 */
export async function flushPendingDocWrite(resource: ResourceUri): Promise<string | null> {
    await PENDING.flush(resource);

    return REFUSED.get(resource) ?? null;
}

/** Drops a write that has not gone out yet, so a revert is not undone a moment after it lands. */
export function cancelDocWrite(resource: ResourceUri): void {
    PENDING.cancel(resource);
    REFUSED.delete(resource);
}

/**
 * Drops what is still to be written for a revert that may be refused, and answers how to take it
 * back. It only comes back while the screen still shows it: what was typed since wins.
 */
export function holdDocWrite(resource: ResourceUri): () => void {
    const waiting = PENDING.waiting(resource);
    const refused = REFUSED.get(resource);

    cancelDocWrite(resource);

    return () => {
        const shown = docsStore.getState().texts[resource];

        if (refused !== undefined && refused === shown) {
            REFUSED.set(resource, refused);
        }

        if (waiting !== undefined && waiting.text === shown) {
            PENDING.schedule(resource, waiting);
        }
    };
}

async function writeNow(resource: ResourceUri, { text, onFailure }: DocWrite): Promise<void> {
    const result = await bridge.doc.write({
        workspaceId: docWorkspaceOf(resource),
        name: docNameOf(resource),
        text,
    });

    if (!result.ok) {
        REFUSED.set(resource, text);
        onFailure(result.error.code);

        return;
    }

    REFUSED.delete(resource);
}
