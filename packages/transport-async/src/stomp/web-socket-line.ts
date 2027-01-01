import type { WsClientOptions } from '../client/dial-options-of.js';
import { offerOf } from '../client/offered-subprotocols.js';
import type { WsMessage } from '../client/ws-message.js';
import { WsClient } from '../client/ws-client.js';
import type { StompLine, StompLineEvents } from './stomp-line.js';
import { utf8Of } from './utf8-text.js';

/** What a STOMP websocket offers, newest first. */
const SUBPROTOCOLS = ['v12.stomp', 'v11.stomp', 'v10.stomp'];

function bytesOf({ data }: WsMessage): Uint8Array {
    return typeof data === 'string' ? Buffer.from(data) : data;
}

/**
 * STOMP over a websocket, which keeps what a websocket keeps: TLS, proxy, headers and the
 * handshake. A frame that reads as text goes as a text message, which every broker takes.
 */
export function webSocketLine(
    url: URL,
    events: StompLineEvents,
    options: WsClientOptions,
): StompLine {
    const socket = new WsClient(
        url.href,
        {
            onState: (state) => {
                if (state === 'open') {
                    events.onOpen();
                }
            },
            onMessage: (message) => {
                events.onBytes(bytesOf(message));
            },
            onError: events.onError,
            onClose: events.onClose,
        },
        // The subprotocol is what STOMP offers: one written as a header stays out.
        { ...options, headers: offerOf(options.headers).headers, subprotocols: SUBPROTOCOLS },
    );

    socket.open();

    return {
        write: (bytes, unsent) => {
            if (socket.writable) {
                socket.send(utf8Of(bytes) ?? bytes, { unsent });
            }
        },
        writable: () => socket.writable,
        received: () => socket.received(),
        close: () => {
            socket.close();
        },
        // Only `close` also ends the tunnel to a proxy of an attempt in flight.
        drop: () => {
            if (socket.state === 'connecting') {
                socket.close();

                return;
            }

            socket.drop();
        },
        dispose: () => {
            socket.dispose();
        },
    };
}
