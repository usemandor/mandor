import { createServer } from 'node:http';
import type { Socket as Line } from 'node:net';
import { Server, type Socket } from 'socket.io';

import { listenOn } from './listen-on.js';
import { requestsOf } from './network-servers.js';
import { socketTally } from './socket-tally.js';

export type SocketIoServer = {
    /** http:// URL on an ephemeral loopback port, ready to hand to a client. */
    readonly url: string;
    /** Clients still connected, so a test can watch a socket die. */
    clientCount(): number;
    /** The sockets nobody has ended yet, the most there were at once, and how many were accepted. */
    live(): number;
    peakLive(): number;
    accepted(): number;
    /** The address of every request, as it arrived: nothing decoded and nothing reordered. */
    requests(): string[];
    /** The text each emission carried, in the order the server received it, whatever its event. */
    received(): string[];
    /**
     * What each emission carried as its arguments, in the order the server received them: typed
     * as they arrived, and without the callback of one that asked for an answer.
     */
    receivedArgs(): unknown[][];
    /**
     * Destroys every line a client holds and goes on listening, the way a restart looks: nothing
     * is said on the way out, so the server keeps no clock waiting for a goodbye that never comes.
     * The sessions go with the lines: a client caught between two polls holds none to break, and
     * finds out at its next one, which asks for a session nobody knows.
     */
    cutClients(): void;
    /** Disconnects every client and goes on listening, the way a server sends one away. */
    kickClients(): void;
    /** Emits one named event to every client, with the arguments given: none, one or several. */
    broadcast(event: string, ...data: unknown[]): void;
    /**
     * Emits one named event to every client the way a server that wants an answer does: the
     * callback rides as the last argument, and nobody calls it.
     */
    ask(event: string, ...data: unknown[]): void;
    /** Names one event the server neither echoes nor answers, the way a silent peer looks. */
    ignore(event: string): void;
    /** Names one event the server receives and acks with no payload, the way a laconic peer does. */
    ackEmpty(event: string): void;
    /** Names one event the server answers through its ack with what `reply` makes of its arguments. */
    answer(event: string, reply: (...args: unknown[]) => unknown[]): void;
    /** What the last client sent with its handshake: headers, query, auth and namespace. */
    lastHandshake(): Handshake | undefined;
    /** Disconnects every client and stops listening; the port is free once this resolves. */
    close(): Promise<void>;
};

type Handshake = {
    headers: Record<string, string | string[] | undefined>;
    query: Record<string, unknown>;
    auth: Record<string, unknown>;
    namespace: string;
};

/**
 * A local Socket.IO server for the suite. Loopback only, ephemeral port, zero external
 * network: a test that needs the internet is a test that flakes in CI.
 *
 * Every named event a client emits comes back to it — the echo a test can wait for. An
 * emission that carries an ack function is answered through that ack instead, and nothing
 * is echoed, so a test sees exactly one reply per emission either way.
 */
export async function startSocketIoServer(port?: number): Promise<SocketIoServer> {
    const http = createServer();
    const server = new Server(http);
    const clients = new Set<Socket>();
    const lines = new Set<Line>();
    const tally = socketTally();
    const receivedArgs: unknown[][] = [];
    const requests = requestsOf(http);
    const ignored = new Set<string>();
    const answers = new Map<string, (...args: unknown[]) => unknown[]>();
    let closed = false;
    let handshake: Handshake | undefined;

    // Every namespace the client may join speaks the same echo, the way a small real server
    // would: the root one every server exposes, plus any single-segment one a test names.
    const wire = (socket: Socket): void => {
        clients.add(socket);
        tally.enter(socket);
        handshake = {
            headers: socket.handshake.headers,
            query: socket.handshake.query,
            auth: socket.handshake.auth,
            namespace: socket.nsp.name,
        };

        socket.onAny((event: string, ...raw: unknown[]) => {
            const ack = raw.at(-1);

            receivedArgs.push(isAck(ack) ? raw.slice(0, -1) : raw);

            if (ignored.has(event)) {
                return;
            }

            if (isAck(ack)) {
                const reply = answers.get(event);

                ack(...(reply === undefined ? raw.slice(0, -1) : reply(...raw.slice(0, -1))));

                return;
            }

            emitNamed(socket)(event, ...raw);
        });

        socket.on('disconnect', () => {
            clients.delete(socket);
            tally.leave(socket);
        });
    };

    http.on('connection', (line: Line) => {
        lines.add(line);
        line.once('close', () => {
            lines.delete(line);
        });
    });
    server.on('connection', wire);
    server.of(/^\/[\w-]+$/u).on('connection', wire);

    const listening = await listenOn(http, port ?? 0);

    return {
        url: `http://127.0.0.1:${String(listening)}`,
        clientCount: () => clients.size,
        live: tally.live,
        peakLive: tally.peakLive,
        accepted: tally.accepted,
        requests: () => requests,
        received: () =>
            receivedArgs.map((args) => args[0]).filter((first) => typeof first === 'string'),
        receivedArgs: () => receivedArgs,
        cutClients: () => {
            for (const line of lines) {
                line.destroy();
            }

            for (const socket of clients) {
                tally.leave(socket);
                socket.conn.close(true);
            }
        },
        kickClients: () => {
            for (const socket of clients) {
                socket.disconnect(true);
            }
        },
        broadcast: (event, ...data) => {
            emitNamed(server)(event, ...data);
        },
        ask: (event, ...data) => {
            for (const socket of clients) {
                emitNamed(socket)(event, ...data, () => undefined);
            }
        },
        ignore: (event) => {
            ignored.add(event);
        },
        ackEmpty: (event) => {
            answers.set(event, () => []);
        },
        answer: (event, reply) => {
            answers.set(event, reply);
        },
        lastHandshake: () => handshake,
        close: async () => {
            // A test closes it and the teardown closes it again: closing twice is the same as
            // closing once, so the port ends free either way.
            if (closed) {
                return;
            }

            closed = true;

            // No goodbye per socket: a server that goes down takes its lines with it, and one
            // that disconnects a client on purpose is `kickClients`.
            await new Promise<void>((resolve, reject) => {
                void server.close((error: Error | undefined) => {
                    if (error === undefined) {
                        resolve();

                        return;
                    }

                    reject(error);
                });
            });
        },
    };
}

/** An emission that asks for an answer carries its ack function as the last argument. */
function isAck(value: unknown): value is (...reply: unknown[]) => void {
    return typeof value === 'function';
}

/**
 * socket.io types every emit as loose as the protocol allows, and the suite speaks exactly
 * event names and payloads it owns: the loose surface is narrowed once, here, not at each call.
 */
function emitNamed(emitter: Socket | Server): (event: string, ...data: unknown[]) => void {
    return emitter.emit.bind(emitter) as (event: string, ...data: unknown[]) => void;
}

/**
 * A Socket.IO server whose `/stuck` namespace never lets anyone in: its middleware never answers,
 * the way an auth check that hangs looks. The engine opens; the join never does.
 */
export async function startStuckNamespaceServer(): Promise<{
    url: string;
    close: () => Promise<void>;
}> {
    const http = createServer();
    const server = new Server(http);

    server.of('/stuck').use(() => undefined);
    await new Promise<void>((resolve) => {
        http.listen(0, '127.0.0.1', resolve);
    });

    const address = http.address();

    if (address === null || typeof address === 'string') {
        throw new Error('the test server listens on a port');
    }

    return {
        url: `http://127.0.0.1:${String(address.port)}/stuck`,
        close: async () => {
            await server.close();
        },
    };
}
