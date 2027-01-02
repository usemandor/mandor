import {
    createServer as createHttpServer,
    type IncomingMessage,
    type Server as HttpServer,
} from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import net from 'node:net';
import tls, { type TLSSocket } from 'node:tls';

import { generate, parser as createParser, type Packet } from 'mqtt-packet';
import { WebSocketServer, type WebSocket } from 'ws';

import { closer, listening, TLS, type Closable } from './network-servers.js';

export type BrokerPeer = {
    /** Every packet the client sent, in the order it arrived. */
    received: Packet[];
    /** The protocol level of its CONNECT: 4 or 5. */
    version: () => number;
    send: (packet: Packet) => void;
    /** Bytes written as they are, whatever they spell. */
    write: (bytes: Uint8Array) => void;
    /** Ends the line the polite way of the socket, with no packet that says why. */
    hangUp: () => void;
    /** Drops the line with no goodbye. */
    cut: () => void;
    gone: () => boolean;
    /** What the handshake underneath the packets said. */
    greeting: {
        servername?: string | false | null;
        alpn?: string | false | null;
        subprotocols: string[];
        /** Whether each WebSocket frame that arrived was a binary one. */
        binary: boolean[];
    };
};

/** Answers a packet itself; `true` keeps the broker from answering it the usual way. */
export type Behaviour = (packet: Packet, peer: BrokerPeer) => boolean | undefined;

export type Broker = Closable & { url: string; port: number; peers: BrokerPeer[] };

export type BrokerOptions = {
    transport?: 'tcp' | 'tls' | 'ws' | 'wss';
    behaviour?: Behaviour;
    /** Takes what arrives and says nothing at all, CONNECT included. */
    mute?: boolean;
};

type Wire = {
    write: (bytes: Uint8Array) => void;
    end: () => void;
    cut: () => void;
    gone: () => boolean;
};

type Reply = (packet: Packet, peer: BrokerPeer, end: () => void) => void;

/** The answer a broker in good health gives each packet. */
const REPLIES: Partial<Record<Packet['cmd'], Reply>> = {
    connect: (_, peer) => {
        const accepted = peer.version() === 5 ? { reasonCode: 0 } : { returnCode: 0 };

        peer.send({ cmd: 'connack', sessionPresent: false, ...accepted });
    },
    subscribe: (packet, peer) => {
        const { messageId, subscriptions } = packet as Extract<Packet, { cmd: 'subscribe' }>;

        peer.send({
            cmd: 'suback',
            messageId: messageId ?? 0,
            granted: subscriptions.map(({ qos }) => qos),
        });
    },
    unsubscribe: (packet, peer) => {
        peer.send({ cmd: 'unsuback', messageId: packet.messageId ?? 0, granted: [0] });
    },
    publish: (packet, peer) => {
        const { qos, messageId = 0 } = packet as Extract<Packet, { cmd: 'publish' }>;

        if (qos === 1) {
            peer.send({ cmd: 'puback', messageId, reasonCode: 0 });
        }

        if (qos === 2) {
            peer.send({ cmd: 'pubrec', messageId, reasonCode: 0 });
        }
    },
    pubrel: (packet, peer) => {
        peer.send({ cmd: 'pubcomp', messageId: packet.messageId ?? 0, reasonCode: 0 });
    },
    pingreq: (_, peer) => {
        peer.send({ cmd: 'pingresp' });
    },
    disconnect: (_, __, end) => {
        end();
    },
};

function peerOf(
    wire: Wire,
    greeting: BrokerPeer['greeting'],
    { behaviour, mute }: BrokerOptions,
): { peer: BrokerPeer; hear: (chunk: Buffer) => void } {
    const parser = createParser();
    let version = 4;
    const peer: BrokerPeer = {
        received: [],
        version: () => version,
        send: (packet) => {
            wire.write(generate(packet, { protocolVersion: version }));
        },
        write: wire.write,
        hangUp: wire.end,
        cut: wire.cut,
        gone: wire.gone,
        greeting,
    };

    parser.on('packet', (packet: Packet) => {
        if (packet.cmd === 'connect') {
            version = packet.protocolVersion ?? 4;
        }

        peer.received.push(packet);

        if (mute !== true && behaviour?.(packet, peer) !== true) {
            REPLIES[packet.cmd]?.(packet, peer, wire.end);
        }
    });

    return {
        peer,
        hear: (chunk) => {
            parser.parse(chunk);
        },
    };
}

function serveSocket(socket: net.Socket, peers: BrokerPeer[], options: BrokerOptions): void {
    const { servername, alpnProtocol } = socket as Partial<TLSSocket> & {
        servername?: string | false;
    };
    const wire: Wire = {
        write: (bytes) => {
            socket.write(bytes);
        },
        end: () => {
            socket.end();
        },
        cut: () => {
            socket.destroy();
        },
        gone: () => socket.destroyed,
    };
    const greeting = {
        ...(servername === undefined ? {} : { servername }),
        ...(alpnProtocol === undefined ? {} : { alpn: alpnProtocol }),
        subprotocols: [],
        binary: [],
    };
    const { peer, hear } = peerOf(wire, greeting, options);

    peers.push(peer);
    socket.on('data', hear);
    socket.on('error', () => undefined);
}

function serveWebSocket(
    socket: WebSocket,
    request: IncomingMessage,
    peers: BrokerPeer[],
    options: BrokerOptions,
): void {
    const offered = request.headers['sec-websocket-protocol'] ?? '';
    const wire: Wire = {
        write: (bytes) => {
            socket.send(bytes, { binary: true });
        },
        end: () => {
            socket.close();
        },
        cut: () => {
            socket.terminate();
        },
        gone: () => socket.readyState === socket.CLOSED,
    };
    const { servername } = request.socket as Partial<TLSSocket> & { servername?: string | false };
    const greeting = {
        ...(servername === undefined ? {} : { servername }),
        subprotocols: offered.split(',').map((name) => name.trim()),
        binary: [] as boolean[],
    };
    const { peer, hear } = peerOf(wire, greeting, options);

    peers.push(peer);
    socket.on('message', (data: Buffer, isBinary: boolean) => {
        greeting.binary.push(isBinary);
        hear(data);
    });
    socket.on('error', () => undefined);
}

type Served = { server: net.Server; stop: () => void };

function overWebSocket(server: HttpServer, peers: BrokerPeer[], options: BrokerOptions): Served {
    const sockets = new WebSocketServer({ server });

    sockets.on('connection', (socket, request) => {
        serveWebSocket(socket, request, peers, options);
    });

    return {
        server,
        stop: () => {
            sockets.close();
        },
    };
}

const SERVERS: Record<
    NonNullable<BrokerOptions['transport']>,
    (peers: BrokerPeer[], options: BrokerOptions) => Served
> = {
    tcp: (peers, options) => ({
        server: net.createServer((socket) => {
            serveSocket(socket, peers, options);
        }),
        stop: () => undefined,
    }),
    tls: (peers, options) => ({
        server: tls.createServer(
            { cert: TLS.cert, key: TLS.key, ALPNProtocols: ['x-amzn-mqtt-ca', 'mqtt'] },
            (socket) => {
                serveSocket(socket, peers, options);
            },
        ),
        stop: () => undefined,
    }),
    ws: (peers, options) => overWebSocket(createHttpServer(), peers, options),
    wss: (peers, options) =>
        overWebSocket(createHttpsServer({ cert: TLS.cert, key: TLS.key }), peers, options),
};

const SCHEMES = { tcp: 'mqtt', tls: 'mqtts', ws: 'ws', wss: 'wss' } as const;

/**
 * A broker written by hand over the packet codec: what it answers, and when, is the test's to
 * choose. It listens on a free port of the loopback.
 */
export async function startBroker(options: BrokerOptions = {}): Promise<Broker> {
    const { transport = 'tcp' } = options;
    const peers: BrokerPeer[] = [];
    const { server, stop } = SERVERS[transport](peers, options);
    const close = closer(server);
    const port = await listening(server);

    return {
        url: `${SCHEMES[transport]}://127.0.0.1:${String(port)}`,
        port,
        peers,
        close: async () => {
            stop();
            await close();
        },
    };
}
