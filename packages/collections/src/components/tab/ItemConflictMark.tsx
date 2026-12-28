import { EntityConflictMark, selectResourceOfTab, useShellStore } from '@mandor/shell';

import { itemPartsOf } from '../../lib/item-resource.js';

type ItemConflictMarkProps = { tabId: string };

/**
 * The mark of a tab on an item whose changes clash, the same one its row wears in the tree. The
 * tab is found by its id, since the strip knows no resource, and the clash by the item it shows.
 */
export function ItemConflictMark({ tabId }: ItemConflictMarkProps) {
    const resource = useShellStore((state) => selectResourceOfTab(state, tabId));
    const parts = resource === null ? null : itemPartsOf(resource);

    if (parts === null) {
        return null;
    }

    return <EntityConflictMark entity={{ area: 'collections', ...parts }} />;
}
