import { fireAndForget, useRepoChanged } from '@mandor/shell';
import { useEffect } from 'react';

import { followChangedItems, followItem } from '../../../composer/follow-item.js';
import { onItemWritten } from '../../../composer/item-written.js';
import { reloadReadItem } from '../../../composer/reload-read-item.js';

/**
 * Keeps an item that is open in two places saying the same in both: what the connections have
 * mounted follows its file, and so does the tab of an item a connection wrote.
 */
export function useFollowedItems(): void {
    useEffect(
        () =>
            onItemWritten((resource, writer) => {
                fireAndForget(followItem(resource));

                if (writer === 'connection') {
                    fireAndForget(reloadReadItem(resource));
                }
            }),
        [],
    );

    useRepoChanged(
        (entity) => entity.area === 'collections',
        (changes) => {
            fireAndForget(followChangedItems(changes));
        },
    );
}
