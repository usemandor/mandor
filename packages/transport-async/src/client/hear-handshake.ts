import type { IncomingMessage } from 'node:http';

/** What `ws` turns a handshake down for without a refusal, which only its words tell apart. */
export type HandshakeBreak = 'subprotocol' | 'not-websocket';

/** The words of `ws`, and of the HTTP parser of Node under it, each with what they mean. */
const BREAK_OF_MESSAGE: readonly (readonly [RegExp, HandshakeBreak])[] = [
    [/^Server sent (?:no|an invalid) subprotocol$/u, 'subprotocol'],
    [/^Server sent a subprotocol but none was requested$/u, 'subprotocol'],
    [/^Parse Error:/u, 'not-websocket'],
    [/^Invalid (?:Upgrade|Sec-WebSocket-Accept) header$/u, 'not-websocket'],
];

/**
 * What was asked and what came back, as the header travelled, for the breaks that have both. The
 * status goes first, as in any refusal: it is the line a row of the activity has room for.
 */
const ANSWER_OF: Record<
    HandshakeBreak,
    (asked: readonly string[], answered: string | undefined) => string | undefined
> = {
    subprotocol: (asked, answered) =>
        [
            'HTTP 101 Switching Protocols',
            `> Sec-WebSocket-Protocol: ${asked.length === 0 ? NONE : asked.join(', ')}`,
            `< Sec-WebSocket-Protocol: ${answered ?? NONE}`,
        ].join('\n'),
    'not-websocket': () => undefined,
};

const NONE = '—';

/** Which errors were raised by a handshake of `ws`, and for what. */
const BROKEN = new WeakMap<object, HandshakeBreak>();

/** The part of a `ws` socket that tells how its handshake went. */
type Upgrading = {
    on: (event: 'upgrade', listener: (response: IncomingMessage) => void) => unknown;
    prependListener: (event: 'error', listener: (error: Error) => void) => unknown;
};

/**
 * Notes what a handshake that `ws` turns down was turned down for. It is done for its sockets
 * alone: the same words out of another library would not be about a websocket.
 */
export function hearHandshake(socket: Upgrading, asked: readonly string[]): void {
    let answered: string | undefined;

    socket.on('upgrade', (response) => {
        answered = response.headers['sec-websocket-protocol'];
    });
    // Ahead of whoever is told of the failure, who reads what is noted here.
    socket.prependListener('error', (error) => {
        const found = BREAK_OF_MESSAGE.find(([pattern]) => pattern.test(error.message))?.[1];

        if (found === undefined) {
            return;
        }

        BROKEN.set(error, found);

        const answer = ANSWER_OF[found](asked, answered);

        if (answer !== undefined) {
            Object.assign(error, { answer });
        }
    });
}

/** What the handshake that raised this was turned down for, if it is one of those. */
export function handshakeBreakOf(value: unknown): HandshakeBreak | undefined {
    return value instanceof Error ? BROKEN.get(value) : undefined;
}
