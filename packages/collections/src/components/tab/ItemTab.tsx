import { useMessages } from '@mandor/i18n';
import { Card, EmptyState } from '@mandor/ui';

import { useTabItem } from '../../hooks/useTabItem.js';
import { ItemProvider } from '../../item-context.js';

/**
 * One item, drawn by whoever declared its kind. A kind this window never declared is a page
 * saying so: Sync lists and moves the messages of a workspace long before it can open one, and
 * a tree that threw on the first click would be worse than a tree that admits what it is. An item
 * the tree no longer holds says that instead, as the tab of a folder does.
 *
 * The tab lays no card of its own: each kind draws its body on the cards it needs, and the pages
 * that stand in for a body rest on one.
 */
export function ItemTab() {
    const messages = useMessages('collections');
    const { item, leaf, resource } = useTabItem();

    if (item === undefined) {
        return (
            <div className="flex h-full min-h-0 flex-1 flex-col" data-part="item-tab">
                <ItemGone />
            </div>
        );
    }

    if (leaf === undefined) {
        return (
            <div className="flex h-full min-h-0 flex-1 flex-col" data-part="item-tab">
                <Card>
                    <EmptyState
                        description={messages('unknownItem', { kind: item.itemKind })}
                        icon="file"
                        title={item.name}
                    />
                </Card>
            </div>
        );
    }

    return (
        <div className="flex h-full min-h-0 flex-1 flex-col" data-part="item-tab">
            <ItemProvider value={{ direction: item.direction, resource, saved: item.mark }}>
                {leaf.body}
            </ItemProvider>
        </div>
    );
}

/** What a tab says once its item left the tree; nothing while the tree is still on its way. */
function ItemGone() {
    const messages = useMessages('collections');
    const { read } = useTabItem();

    if (!read) {
        return null;
    }

    return (
        <Card>
            <EmptyState
                description={messages('goneReason')}
                icon="file"
                title={messages('itemGone')}
            />
        </Card>
    );
}
