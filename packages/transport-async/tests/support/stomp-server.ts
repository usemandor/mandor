import { createServer as createHttpServer, type IncomingHttpHeaders } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import net from 'node:net';
import tls from 'node:tls';

import { WebSocketServer, type WebSocket } from 'ws';

import { closer, listening, TLS, type Closable } from './network-servers.js';

export type StompCarrier = 'tcp' | 'tls' | 'ws' | 'wss';

/** One connection a test server took, written by hand. */
type StompPeer = {
    write: (bytes: string | Uint8Array) => void;
    /** Says goodbye and closes. */
    hangUp: () => void;
    /** Cuts without a word. */
    cut: () => void;
    /** Reads nothing more of what the client writes. */
    stall: () => void;
};

export type StompTestServer = Closable & {
    url: string;
    port: number;
    /** Every frame that arrived, as text, without its NUL and the beats ahead of it. */
    frames: string[];
    /** Everything that arrived, beats included. */
    heard: () => string;
    peers: StompPeer[];
    /** The request headers of each websocket upgrade. */
    upgrades: IncomingHttpHeaders[];
    /** How many connections the client side closed. */
    gone: () => number;
};

/** What a test server answers to each frame it reads. */
export type StompScript = (frame: string, peer: StompPeer) => void;

/** The usual CONNECTED of a server that speaks `version`. */
export function connectedFrame(version = '1.2', extra = ''): string {
    return `CONNECTED\nversion:${version}\n${extra}\n\0`;
}

type Record_ = Pick<StompTestServer, 'frames' | 'peers' | 'upgrades'> & {
    chunks: string[];
    gone: number;
};

function reader(record: Record_, script: StompScript, peer: StompPeer): (chunk: Buffer) => void {
    let pending = '';

    record.peers.push(peer);

    return (chunk) => {
        record.chunks.push(chunk.toString('utf8'));
        pending += chunk.toString('utf8');

        const parts = pending.split('\0');

        pending = parts.pop() ?? '';

        for (const part of parts) {
            const frame = part.replace(/^[\r\n]+/u, '');

            record.frames.push(frame);
            script(frame, peer);
        }
    };
}

function socketServer(secure: boolean, record: Record_, script: StompScript): net.Server {
    function serve(socket: net.Socket): void {
        const hear = reader(record, script, {
            write: (bytes) => socket.write(bytes),
            hangUp: () => socket.end(),
            cut: () => socket.destroy(),
            stall: () => socket.pause(),
        });

        socket.on('error', () => undefined);
        socket.on('data', hear);
        socket.on('end', () => {
            record.gone += 1;
        });
    }

    return secure
        ? tls.createServer({ cert: TLS.cert, key: TLS.key }, serve)
        : net.createServer(serve);
}

function webSocketServer(secure: boolean, record: Record_, script: StompScript): net.Server {
    const server = secure
        ? createHttpsServer({ cert: TLS.cert, key: TLS.key })
        : createHttpServer();
    const sockets = new WebSocketServer({ server });

    sockets.on('connection', (socket: WebSocket, request) => {
        const hear = reader(record, script, {
            write: (bytes) => {
                socket.send(bytes);
            },
            hangUp: () => {
                socket.close(1000);
            },
            cut: () => {
                socket.terminate();
            },
            stall: () => {
                socket.pause();
            },
        });

        record.upgrades.push(request.headers);
        socket.on('message', hear);
        socket.on('close', () => {
            record.gone += 1;
        });
    });

    return server;
}

const CARRIERS: Record<StompCarrier, { scheme: string; serve: typeof socketServer; tls: boolean }> =
    {
        tcp: { scheme: 'stomp', serve: socketServer, tls: false },
        tls: { scheme: 'stomps', serve: socketServer, tls: true },
        ws: { scheme: 'ws', serve: webSocketServer, tls: false },
        wss: { scheme: 'wss', serve: webSocketServer, tls: true },
    };

export async function startStompServer(
    carrier: StompCarrier,
    script: StompScript = () => undefined,
): Promise<StompTestServer> {
    const { scheme, serve, tls: secure } = CARRIERS[carrier];
    const record: Record_ = { frames: [], peers: [], upgrades: [], chunks: [], gone: 0 };
    const server = serve(secure, record, script);
    const close = closer(server);
    const port = await listening(server);

    return {
        url: `${scheme}://127.0.0.1:${String(port)}`,
        port,
        close,
        frames: record.frames,
        peers: record.peers,
        upgrades: record.upgrades,
        heard: () => record.chunks.join(''),
        gone: () => record.gone,
    };
}
