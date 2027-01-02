import type { WsClientOptions } from '../client/dial-options-of.js';
import type { StompLine, StompLineEvents } from './stomp-line.js';
import { tcpLine } from './tcp-line.js';
import { webSocketLine } from './web-socket-line.js';

type Dial = (url: URL, events: StompLineEvents, options: WsClientOptions) => StompLine;

type StompScheme = 'stomp:' | 'stomps:' | 'ws:' | 'wss:';

/** What carries the bytes of each scheme a STOMP address may write. */
const LINES: Record<StompScheme, Dial> = {
    'stomp:': tcpLine,
    'stomps:': tcpLine,
    'ws:': webSocketLine,
    'wss:': webSocketLine,
};

/** Dials the line of `url`, whose scheme the address check already let through. */
export function stompLineOf(
    url: URL,
    events: StompLineEvents,
    options: WsClientOptions,
): StompLine {
    // The scheme is one of the four the gate of the transport accepts.
    const dial = LINES[url.protocol as StompScheme];

    return dial(url, events, options);
}
