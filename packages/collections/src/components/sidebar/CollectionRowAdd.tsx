import type { CollectionNode } from '@mandor/schema';
import { AddMenu } from '@mandor/shell';
import { useRowTabIndex } from '@mandor/ui';

import { isGroup } from '../../lib/group-nodes.js';
import { CollectionAddItems } from '../menu/CollectionAddItems.js';

type CollectionRowAddProps = { node: CollectionNode; workspaceId: string };

/** The add of a collection or a folder; an item holds nothing, so its line has none. */
export function CollectionRowAdd({ node, workspaceId }: CollectionRowAddProps) {
    const tabIndex = useRowTabIndex();

    if (!isGroup(node)) {
        return null;
    }

    return (
        <AddMenu tabIndex={tabIndex}>
            <CollectionAddItems node={node} workspaceId={workspaceId} />
        </AddMenu>
    );
}
