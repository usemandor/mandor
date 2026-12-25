import type { InteropDocument, InteropOperation } from '@mandor/interop-core';

import { transportOfChannel } from './transport-of-channel.js';

/**
 * How an operation travels, as whoever reads the document takes it. One that says its transport
 * was written by Mandor, whose channels are the events themselves. Any other is sent by what its
 * channel is offered on, and there a path is no event but a namespace of Socket.IO: the event is
 * the name of the message.
 */
export function wireOfOperation(
    { channel, message, name, transport }: InteropOperation,
    document: Pick<InteropDocument, 'channels' | 'servers'>,
): Pick<InteropOperation, 'event' | 'transport'> {
    if (transport !== undefined) {
        return { transport };
    }

    const offered = transportOfChannel(document, channel);
    const address = document.channels.find((each) => each.name === channel)?.address ?? channel;

    if (offered === 'socketio' && address.startsWith('/')) {
        return { event: message?.name ?? name, transport: offered };
    }

    return { transport: offered };
}
