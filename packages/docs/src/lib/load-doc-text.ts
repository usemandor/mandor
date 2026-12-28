import type { ResourceUri } from '@mandor/schema';

import { bridge, shellStore } from '@mandor/shell';
import { docsStore } from '../docs-store.js';

import { docNameOf, docWorkspaceOf } from './doc-resource.js';
import { flushPendingDocWrite } from './pending-doc-write.js';

/**
 * Brings the text of one doc into the store, once. The entry belongs to the resource and not to
 * the tab that asked for it, so a second tab on the same file waits for this read instead of
 * starting another one, and a tab moved between groups keeps what it was showing. A file that
 * cannot be read says why, and the next tab that asks reads it again.
 *
 * A tab closed and opened again can be asked for before its last write left: that write goes
 * first, and if disk refuses it, what was typed is shown instead of what the file holds.
 */
export async function loadDocText(resource: ResourceUri): Promise<void> {
    // The tab of a deleted doc stays, struck through: there is no file to read.
    if (shellStore.getState().resources[resource]?.missing === true) {
        return;
    }

    if (!docsStore.getState().beginRead(resource)) {
        return;
    }

    try {
        const typed = await flushPendingDocWrite(resource);

        if (typed !== null) {
            docsStore.getState().setText(resource, typed);

            return;
        }

        const name = docNameOf(resource);
        const result = await bridge.doc.read({ workspaceId: docWorkspaceOf(resource), name });

        if (!result.ok) {
            docsStore.getState().setError(result.error.code);

            return;
        }

        docsStore.getState().setText(resource, result.value);
    } finally {
        docsStore.getState().endRead(resource);
    }
}
