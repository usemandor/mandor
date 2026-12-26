import type { StoreApi } from 'zustand';

import type { ByConnection } from '../../../src/renderer/composer/by-connection.js';

type ComposerStore<T> = Pick<
    StoreApi<{
        byConnection: ByConnection<T>;
        markSaved: (connectionId: string, written: T) => void;
    }>,
    'getState'
>;

/** Says that the file holds what the composer of the connection says now, as a save that ended. */
export function markComposerSaved<T>(store: ComposerStore<T>, connectionId: string): void {
    const { byConnection, markSaved } = store.getState();
    const written = byConnection[connectionId];

    if (written !== undefined) {
        markSaved(connectionId, written);
    }
}
