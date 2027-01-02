import {
    createServer,
    type IncomingHttpHeaders,
    type ServerHttp2Session,
    type ServerHttp2Stream,
    type Settings,
} from 'node:http2';
import {
    type AddressInfo,
    createServer as createTcpServer,
    type Server,
    type Socket,
} from 'node:net';

import type { TestServer } from './echo-server.js';

export type RawHandler = (stream: ServerHttp2Stream, headers: IncomingHttpHeaders) => void;

export type RawServer = TestServer & {
    /** One per connection it accepted. */
    sessions: ServerHttp2Session[];
};

/** An HTTP/2 server written by hand, to do what a correct gRPC server does not. */
export async function startRawServer(
    handle: RawHandler,
    settings: Settings = {},
): Promise<RawServer> {
    const server = createServer({ settings });
    const sessions: ServerHttp2Session[] = [];

    server.on('session', (session) => {
        sessions.push(session);
    });
    server.on('stream', (stream: ServerHttp2Stream, headers: IncomingHttpHeaders) => {
        stream.on('error', () => undefined);
        handle(stream, headers);
    });

    const listening = await listen(server, () => {
        for (const session of sessions) {
            session.destroy();
        }
    });

    return { ...listening, sessions };
}

export type SilentServer = TestServer & {
    /** One entry per connection it accepted, true once the client closed it. */
    closed: () => boolean[];
};

/** A port that accepts connections and never says a word. */
export function startSilentServer(): Promise<SilentServer> {
    // Read, so that the end of the client is noticed.
    return startTcpServer((socket) => {
        socket.resume();
    });
}

/** A bare port, for what answers something that is not HTTP/2. */
export async function startTcpServer(take: (socket: Socket) => void): Promise<SilentServer> {
    const sockets = new Set<Socket>();
    const server = createTcpServer((socket) => {
        sockets.add(socket);
        socket.on('error', () => undefined);
        take(socket);
    });
    const started = await listen(server, () => {
        for (const socket of sockets) {
            socket.destroy();
        }
    });

    return { ...started, closed: () => [...sockets].map((socket) => socket.destroyed) };
}

function listen(server: Server, dropConnections: () => void): Promise<TestServer> {
    return new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () => {
            const { port } = server.address() as AddressInfo;

            resolve({
                port,
                url: `grpc://127.0.0.1:${String(port)}`,
                stop: () => {
                    server.close();
                    dropConnections();
                },
            });
        });
    });
}

/** The five byte prefix gRPC puts before each message. */
export function frameOf(bytes: Uint8Array, compressed = false): Buffer {
    const prefix = Buffer.alloc(5);

    prefix.writeUInt8(compressed ? 1 : 0, 0);
    prefix.writeUInt32BE(bytes.length, 1);

    return Buffer.concat([prefix, bytes]);
}

const GRPC_HEAD = { ':status': 200, 'content-type': 'application/grpc' };

type Reply = {
    body?: Buffer;
    head?: Record<string, string>;
    trailers?: Record<string, string>;
};

/** A well formed answer: headers, the body as it is, trailers. */
export function reply(stream: ServerHttp2Stream, { body, head, trailers }: Reply): void {
    stream.respond({ ...GRPC_HEAD, ...head }, { waitForTrailers: true });
    stream.on('wantTrailers', () => {
        stream.sendTrailers(trailers ?? { 'grpc-status': '0' });
    });
    stream.end(body ?? Buffer.alloc(0));
}
