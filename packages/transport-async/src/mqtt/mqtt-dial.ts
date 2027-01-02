import type { Duplex } from 'node:stream';

import { createWebSocketStream, WebSocket } from 'ws';

import { assertSendable } from '../client/assert-sendable.js';
import { dialOptionsOf, type WsClientOptions } from '../client/dial-options-of.js';
import { hearHandshake } from '../client/hear-handshake.js';
import { hearRefusal } from '../client/hear-refusal.js';
import { offerOf } from '../client/offered-subprotocols.js';
import { dialTcp, handshakeNames, hostOf, type TcpScheme } from '../client/tcp-dial.js';

/** The subprotocol a broker behind a WebSocket is asked for, whatever else was asked. */
const SUBPROTOCOL = 'mqtt';

type BareScheme = 'mqtt:' | 'mqtts:';
type Scheme = BareScheme | 'ws:' | 'wss:';

const SOCKETS: Record<BareScheme, TcpScheme> = {
    'mqtt:': { port: 1883, secure: false },
    'mqtts:': { port: 8883, secure: true },
};

/** What a frame may carry beyond the packet cap: the headers of the packet around a payload. */
const FRAME_ROOM = 1024 * 1024;

export type MqttDialOptions = WsClientOptions & { alpn?: readonly string[] | undefined };

type Dial = (url: URL, options: MqttDialOptions, signal: AbortSignal) => Promise<Duplex>;

const DIALS: Record<Scheme, Dial> = {
    'mqtt:': dialSocket,
    'mqtts:': dialSocket,
    'ws:': dialWebSocket,
    'wss:': dialWebSocket,
};

/** The open line to the broker, by the scheme of its address. Rejects when it does not open. */
export function dialMqtt(url: URL, options: MqttDialOptions, signal: AbortSignal): Promise<Duplex> {
    return DIALS[url.protocol as Scheme](url, options, signal);
}

function dialSocket(url: URL, options: MqttDialOptions, signal: AbortSignal): Promise<Duplex> {
    const scheme = SOCKETS[url.protocol as BareScheme];

    return dialTcp(url, { ...scheme, alpn: options.alpn }, options, signal);
}

function dialWebSocket(url: URL, options: MqttDialOptions, signal: AbortSignal): Promise<Duplex> {
    const { headers, subprotocols } = offerOf(options.headers, options.subprotocols);
    const offered = [...new Set([...subprotocols, SUBPROTOCOL])];

    assertSendable(headers, offered);

    const cap = options.maximumPayloadBytes;
    const socket = new WebSocket(url, offered, {
        ...dialOptionsOf({ ...options, headers }, signal),
        ...handshakeNames(hostOf(url), options.alpn),
        // A frame may hold a whole packet and then some: the guard is what measures packets.
        ...(cap === undefined ? {} : { maxPayload: cap + FRAME_ROOM }),
    });

    hearRefusal(socket);
    hearHandshake(socket, offered);
    signal.addEventListener(
        'abort',
        () => {
            socket.terminate();
        },
        { once: true },
    );

    return new Promise((resolve, reject) => {
        socket.on('error', reject);
        socket.once('open', () => {
            resolve(createWebSocketStream(socket));
        });
    });
}
