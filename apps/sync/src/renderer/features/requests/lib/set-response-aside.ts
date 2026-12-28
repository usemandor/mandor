import type { ErrorCode } from '@mandor/ipc';

import { requestsStore } from '../requests-store.js';
import { withSetAside } from './set-aside-codes.js';
import { patchShownParts, writeExampleParts } from './write-example-parts.js';

/** Applies the change to what the window shows of the request. */
function show(itemResource: string, status: string, off: boolean): void {
    const state = requestsStore.getState();
    const shown = state.pendings[itemResource]?.request ?? state.requests[itemResource];

    if (shown !== undefined) {
        patchShownParts(itemResource, {
            notInheritedResponses: withSetAside(shown.notInheritedResponses, status, off),
        });
    }
}

/**
 * Sets a status of the responses of the levels above aside for a request, or takes it back. The
 * window shows it at once; if the file refuses, it is undone and the code of why is answered.
 */
export async function setResponseAside(
    itemResource: string,
    status: string,
    off: boolean,
): Promise<ErrorCode | null> {
    show(itemResource, status, off);

    const { code } = await writeExampleParts(itemResource, (disk) => ({
        examples: disk.examples,
        notInheritedResponses: withSetAside(disk.notInheritedResponses, status, off),
    }));

    if (code !== null) {
        show(itemResource, status, !off);
    }

    return code;
}
