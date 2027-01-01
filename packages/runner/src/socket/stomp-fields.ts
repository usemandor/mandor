import type { WsOpenRequest } from '@mandor/ipc';
import { resolvedStomp, type StompVersionChoice } from '@mandor/schema';
import type { AuthParts } from '@mandor/vars';

import type { SocketOpenRequest } from './socket-requests.js';

/** What each choice of version adds to the greeting. */
const VERSIONS_OFFERED: Record<StompVersionChoice, { headers?: Record<string, string> }> = {
    negotiate: {},
    '1.2': { headers: { 'accept-version': '1.2' } },
    '1.1': { headers: { 'accept-version': '1.1' } },
    '1.0': { headers: { 'accept-version': '1.0' } },
};

/** A field of the greeting that says something; empty is one nobody filled. */
function filled(name: 'host' | 'login' | 'passcode', value: string): Record<string, string> {
    return value === '' ? {} : { [name]: value };
}

/**
 * What the CONNECT frame of a STOMP connection says. The credentials are the pair of its
 * Basic auth.
 */
export function stompFieldsOf(
    input: Pick<WsOpenRequest, 'stomp' | 'transport'>,
    pair: AuthParts['pair'],
    resolve: (text: string) => string,
): Partial<SocketOpenRequest> {
    if (input.transport !== 'stomp') {
        return {};
    }

    const { version, host, heartbeatOutMs, heartbeatInMs } = resolvedStomp({ stomp: input.stomp });

    return {
        stomp: {
            ...filled('host', resolve(host)),
            ...filled('login', pair?.username ?? ''),
            ...filled('passcode', pair?.password ?? ''),
            ...VERSIONS_OFFERED[version],
            heartbeat: { sendMs: heartbeatOutMs, receiveMs: heartbeatInMs },
        },
    };
}
