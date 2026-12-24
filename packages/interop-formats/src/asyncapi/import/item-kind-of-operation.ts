import type { InteropDocument, InteropOperation } from '@mandor/interop-core';
import { MESSAGE_ITEM_KIND, SOCKETIO_MESSAGE_ITEM_KIND } from '@mandor/schema';

import { speaksSocketIo } from './speaks-socketio.js';

export type SendableItemKind = typeof MESSAGE_ITEM_KIND | typeof SOCKETIO_MESSAGE_ITEM_KIND;

/**
 * The kind of message an operation becomes: a Socket.IO one only when every server its channel is
 * offered on speaks Socket.IO. A channel that names no server is offered on all of them.
 */
export function itemKindOfOperation(
    operation: InteropOperation,
    document: InteropDocument,
): SendableItemKind {
    const named = document.channels.find(({ name }) => name === operation.channel)?.servers ?? [];
    const servers =
        named.length === 0
            ? document.servers
            : document.servers.filter(({ name }) => named.includes(name));
    const socketio = servers.length > 0 && servers.every(speaksSocketIo);

    return socketio ? SOCKETIO_MESSAGE_ITEM_KIND : MESSAGE_ITEM_KIND;
}
