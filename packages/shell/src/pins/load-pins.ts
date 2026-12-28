import type { Pins, Result } from '@mandor/ipc';

import { bridge } from '../bridge.js';
import { createLandedRead } from '../repo/latest-workspace-read.js';
import { NO_PINS, pinsStore, setPins } from './pins-store.js';

const landed = createLandedRead();

/** The first read of a workspace: what was pinned in the one left is not drawn in this one. */
export function openPins(workspaceId: string): Promise<Result<Pins>> {
    if (pinsStore.getState().workspaceId !== workspaceId) {
        setPins({ workspaceId, read: NO_PINS });
    }

    return reloadPins(workspaceId);
}

/**
 * Reads a workspace again, which main answers without what is gone. A write that answers late
 * asks for one that was left, and its answer draws nothing.
 */
export function reloadPins(workspaceId: string): Promise<Result<Pins>> {
    return landed(
        workspaceId,
        () => bridge.pins.load({ workspaceId }),
        (answer) => {
            if (answer.ok) {
                setPins({ workspaceId, read: answer.value });
            }
        },
    );
}
