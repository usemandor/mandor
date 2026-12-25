import type { ConnectionTransport } from '@mandor/schema';

import type { OutboundPort } from '../../../src/renderer/outbound/outbound-port.js';

/** A port that makes nothing and starts nothing, for a test that is about what it lists. */
export function outboundPortOf(port: Pick<OutboundPort, 'subscribe' | 'targets'>): OutboundPort {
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
        subscribe: () => () => undefined,
        targets: () =>
            Object.entries(transports).map(([id, transport]) => ({
                id,
                live: false,
                name: id,
                transport,
                url: `ws://${id}`,
            })),
    });
}
