import { bridge, useGoBack } from '@mandor/shell';

import { changesPageStore } from '../lib/changes-page-store.js';

/**
 * Takes a change back, all of it or one file, showing it taken at once. What could not come back
 * is said, and the mark is taken off.
 */
export function useTakeBack(originId: string): (change: string, file?: number) => void {
    const goBack = useGoBack();

    return (change, file) => {
        const store = changesPageStore.getState();

        goBack({
            ask: (rename) => {
                store.take(change, file);

                return bridge.changes.undo({ id: originId, change, file, rename });
            },
            onSettled: (back) => {
                if (back) {
                    store.moved();

                    return;
                }

                store.giveBack(change, file);
            },
        });
    };
}
