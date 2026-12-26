import type { InteropDocument } from '@mandor/interop-core';
import type { ConnectionTransport } from '@mandor/schema';

import { speaksSocketIo } from './speaks-socketio.js';

/** The transports a message is sent by. */
export const SENDING_TRANSPORTS = [
    'websocket',
    'socketio',
] as const satisfies readonly ConnectionTransport[];

export type SendingTransport = (typeof SENDING_TRANSPORTS)[number];

/**
 * The transport the servers of a channel say: Socket.IO only when every server it is offered on
 * speaks it. A channel that names no server is offered on all of them.
 */
export function transportOfChannel(
    { channels, servers }: Pick<InteropDocument, 'channels' | 'servers'>,
    channel: string,
): SendingTransport {
    const named = channels.find(({ name }) => name === channel)?.servers ?? [];
    const offering =
        named.length === 0 ? servers : servers.filter(({ name }) => named.includes(name));

    return offering.length > 0 && offering.every(speaksSocketIo) ? 'socketio' : 'websocket';
}
