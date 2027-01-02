import type { InteropDocument, InteropServer } from '@mandor/interop-core';
import type { ConnectionTransport } from '@mandor/schema';

import { speaksMqtt } from './speaks-mqtt.js';
import { speaksSocketIo } from './speaks-socketio.js';
import { speaksStomp } from './speaks-stomp.js';

/** The transports a message is sent by. */
export const SENDING_TRANSPORTS = [
    'websocket',
    'socketio',
    'mqtt',
    'stomp',
] as const satisfies readonly ConnectionTransport[];

export type SendingTransport = (typeof SENDING_TRANSPORTS)[number];

/** Who tells each transport apart by the server alone; a server none of them claims is a WebSocket. */
const SPEAKERS: readonly (readonly [SendingTransport, (server: InteropServer) => boolean])[] = [
    ['mqtt', speaksMqtt],
    ['socketio', speaksSocketIo],
    ['stomp', speaksStomp],
];

/** The transport one server is dialed with. */
export function transportOfServer(server: InteropServer): SendingTransport {
    return SPEAKERS.find(([, speaks]) => speaks(server))?.[0] ?? 'websocket';
}

/**
 * The transport the servers of a channel say: one only when every server it is offered on speaks
 * it. A channel that names no server is offered on all of them.
 */
export function transportOfChannel(
    { channels, servers }: Pick<InteropDocument, 'channels' | 'servers'>,
    channel: string,
): SendingTransport {
    const named = channels.find(({ name }) => name === channel)?.servers ?? [];
    const offering =
        named.length === 0 ? servers : servers.filter(({ name }) => named.includes(name));
    const [said, ...others] = new Set(offering.map(transportOfServer));

    return said === undefined || others.length > 0 ? 'websocket' : said;
}
