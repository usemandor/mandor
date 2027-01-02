import type { WsOpenRequest } from '@mandor/ipc';
import { resolvedStomp, type StompVersionChoice } from '@mandor/schema';
import type { AuthParts } from '@mandor/vars';

import { sentLinesOf } from './sent-lines.js';
import type { SocketOpenRequest } from './socket-requests.js';

/** What each choice of version adds to the greeting. */
const VERSIONS_OFFERED: Record<StompVersionChoice, Record<string, string>> = {
    negotiate: {},
    '1.2': { 'accept-version': '1.2' },
    '1.1': { 'accept-version': '1.1' },
    '1.0': { 'accept-version': '1.0' },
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

    const { version, host, connectHeaders, heartbeatOutMs, heartbeatInMs } = resolvedStomp({
        stomp: input.stomp,
    });
    // Of a name written twice the protocol reads the first, so that one is the one that stays.
    const own = Object.fromEntries(sentLinesOf(connectHeaders, resolve).toReversed());
    const headers = { ...VERSIONS_OFFERED[version], ...own };

    return {
        stomp: {
            ...filled('host', resolve(host)),
            ...filled('login', pair?.username ?? ''),
            ...filled('passcode', pair?.password ?? ''),
            ...(Object.keys(headers).length === 0 ? {} : { headers }),
            heartbeat: { sendMs: heartbeatOutMs, receiveMs: heartbeatInMs },
        },
    };
}
