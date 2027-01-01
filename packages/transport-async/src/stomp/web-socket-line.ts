import type { WsClientOptions } from '../client/dial-options-of.js';
import { offerOf } from '../client/offered-subprotocols.js';
import { WsClient } from '../client/ws-client.js';
import type { StompLine, StompLineEvents } from './stomp-line.js';
import { utf8Of } from './utf8-text.js';

/** What a STOMP websocket offers, newest first. */
const SUBPROTOCOLS = ['v12.stomp', 'v11.stomp', 'v10.stomp'];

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
            onMessage: ({ data }) => {
                // With `bytesOnly` no frame is read as text.
                events.onBytes(data as Uint8Array);
            },
            onError: events.onError,
            onClose: events.onClose,
        },
        // The subprotocol is what STOMP offers: one written as a header stays out.
        {
            ...options,
            headers: offerOf(options.headers).headers,
            subprotocols: SUBPROTOCOLS,
            bytesOnly: true,
        },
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
        check: () => {
            socket.check();
        },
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
