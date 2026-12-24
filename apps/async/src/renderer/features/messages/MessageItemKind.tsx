import { ItemBody, ItemKind } from '@mandor/collections';
import { MessageIcon } from '@mandor/icons';
import { MESSAGE_ITEM_KIND } from '@mandor/schema';
import { Card } from '@mandor/ui';

import { openEventInComposer } from '../../events/open-event-in-composer.js';
import { messagesStore } from './messages-store.js';
import { MessagePanel } from './components/panel/MessagePanel.js';

/**
 * What Async knows that the collection does not: an item of kind message is drawn by this feature.
 * The package never names the kind, so Sync declares its own and neither sees the other.
 * Choosing a message mounts it on an open WebSocket or Socket.IO connection, and only when none
 * takes it does it fall through to a tab of its own.
 */
export function MessageItemKind() {
    return (
        <ItemKind
            component={MessageIcon}
            kind={MESSAGE_ITEM_KIND}
            newLabel="messages:newMessage"
            open={openEventInComposer}
            release={(resource) => {
                messagesStore.getState().forget(resource);
            }}
        >
            <ItemBody>
                <Card>
                    <MessagePanel />
                </Card>
            </ItemBody>
        </ItemKind>
    );
}
