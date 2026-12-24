import type { ConnectionTransport } from '@mandor/schema';

import type { OutboundPort } from '../../../src/renderer/outbound/outbound-port.js';

/** The ports of a test that is about a raw frame: the operation side of the port answers nothing. */
export function outboundPortOf(
    port: Pick<OutboundPort, 'send' | 'subscribe' | 'targets'>,
): OutboundPort {
    return {
        createTarget: () => Promise.resolve(null),
        open: () => undefined,
        startOperation: () => Promise.resolve(false),
        ...port,
    };
}

/** A port of a workspace holding these connections, by id and by what each one dials, all shut. */
export function portDialing(
    transports: Readonly<Record<string, ConnectionTransport>>,
): OutboundPort {
    return outboundPortOf({
        send: () => Promise.resolve(),
        subscribe: () => () => undefined,
        targets: () =>
            Object.entries(transports).map(([id, transport]) => ({
                environmentId: null,
                id,
                live: false,
                name: id,
                transport,
                url: `ws://${id}`,
            })),
    });
}
