import { useMessages } from '@mandor/i18n';
import { LoadingIcon } from '@mandor/icons';
import { StatusItem } from '@mandor/shell';
import { StatusText, useDelayedFlag } from '@mandor/ui';
import { useStore } from 'zustand';

import { collectionStore } from '../../collection-store.js';

/**
 * Says in the status line that the tree is being read, once it takes long enough to be waited
 * for: a workspace of thousands of items arrives whole, and until it does the lateral is as it was.
 */
export function CollectionsReading() {
    const messages = useMessages('collections');
    const reading = useDelayedFlag(useStore(collectionStore, (state) => state.reading));

    if (!reading) {
        return null;
    }

    return (
        <StatusItem id="collections" order={2}>
            <StatusText className="flex items-center gap-gap-icon-text">
                <span aria-hidden="true" className="flex items-center" data-spin="">
                    <LoadingIcon size="sm" />
                </span>
                {messages('reading')}
            </StatusText>
        </StatusItem>
    );
}
