import { itemPartsOf, loadCollection } from '@mandor/collections';
import { fireAndForget } from '@mandor/shell';

import type { MessageKind } from '../../../composer/composed-kind.js';
import type { HeldMessage } from '../lib/held-message.js';
import { flushPendingMessageWrite } from '../lib/pending-message-write.js';
import { retypedMessage } from '../lib/retyped-message.js';

/**
 * Changes the type of the message. The file takes it at once, without waiting for the typing to
 * stop, and the tree is read again: nothing else tells this window what its own write changed.
 */
export function useMessageRetype(
    resource: string,
    message: HeldMessage,
    edit: (changes: Partial<HeldMessage>) => void,
): (kind: MessageKind) => void {
    return (kind) => {
        const parts = itemPartsOf(resource);

        if (parts === null) {
            return;
        }

        edit(retypedMessage(message, kind));
        fireAndForget(
            flushPendingMessageWrite(resource).then(() =>
                loadCollection(parts.workspaceId, [parts.path]),
            ),
        );
    };
}
