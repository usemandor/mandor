import {
    createAheadQueue,
    otherWorkspaceIsOpen,
    writeAhead,
    type AheadList,
    type AheadStep,
} from '@mandor/shell';

import { connectionsStore } from '../connections-store.js';
import type { ConnectionChange } from '../connections.slice.js';

import { loadConnections } from './load-connections.js';
import type { WorkspaceScope } from './workspace-scope.js';

const QUEUE = createAheadQueue();

function listOf(scope: WorkspaceScope): AheadList<ConnectionChange> {
    const { setPending } = connectionsStore.getState();

    return {
        queue: QUEUE,
        painted: () => connectionsStore.getState().pending,
        paint: (changes) => {
            setPending((pending) => [...pending, ...changes]);

            for (const change of changes) {
                change.apply();
            }
        },
        drop: (changes) => {
            setPending((pending) => pending.filter((each) => !changes.includes(each)));
        },
        buildsOn: (later, earlier) => earlier.kind === 'born' && later.id === earlier.id,
        // Only the refused one is taken back: what stood on it goes with it.
        refused: (code, [refused]) => {
            refused?.undo(code);
        },
        read: async () => {
            // Read while still painted, so a list asked for before the write cannot undo it.
            if (!otherWorkspaceIsOpen(scope.workspaceId)) {
                await loadConnections(scope);
            }
        },
    };
}

/** A connection made or deleted in the same gesture, with the disk behind it. */
export function writeConnectionAhead(
    scope: WorkspaceScope,
    step: AheadStep<ConnectionChange>,
): Promise<boolean> {
    return writeAhead(listOf(scope), [step]);
}
