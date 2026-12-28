import { useMessages } from '@mandor/i18n';
import type { CollectionNode } from '@mandor/schema';
import { IconButton, useRowTabIndex } from '@mandor/ui';

import { CollectionNodeMenu } from './CollectionNodeMenu.js';

type CollectionRowMenuProps = { node: CollectionNode; workspaceId: string };

/**
 * The menu of a row, behind its own button. The tab key reaches it only from the row the
 * keyboard is on. A click on it is the menu's and not the row's.
 */
export function CollectionRowMenu({ node, workspaceId }: CollectionRowMenuProps) {
    const messages = useMessages('collections');
    const tabIndex = useRowTabIndex();

    return (
        <span
            data-part="collection-row-menu"
            onClick={(event) => {
                event.stopPropagation();
            }}
            role="presentation"
        >
            <CollectionNodeMenu node={node} workspaceId={workspaceId}>
                <IconButton
                    icon="more-horizontal"
                    label={messages('rowOptions')}
                    size="sm"
                    tabIndex={tabIndex}
                />
            </CollectionNodeMenu>
        </span>
    );
}
