import type { ConnectionTransport } from '@mandor/schema';
import type { AuthParts } from '@mandor/vars';

/** The transports whose greeting takes the pair of a Basic auth in fields of its own. */
const PAIR_GREETED: ReadonlySet<ConnectionTransport> = new Set(['mqtt', 'stomp']);

/**
 * The header lines of the auth that a handshake carries. A broker takes the pair of Basic in
 * its greeting, so no header repeats it.
 */
export function handshakeHeaderLinesOf(
    transport: ConnectionTransport,
    { headers, pair }: Pick<AuthParts, 'headers' | 'pair'>,
): AuthParts['headers'] {
    return PAIR_GREETED.has(transport) && pair !== undefined ? [] : headers;
}
