import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createServer as createSecureServer } from 'node:https';

import { WebSocketServer, type WebSocket } from 'ws';

import { closer, listening, requestsOf, TLS } from './network-servers.js';

export type SocketIoV2Server = {
    url: string;
    /** The query the last client dialled with: where a v2 server reads its auth. */
    lastQuery: () => Record<string, unknown> | undefined;
    /** The address of every request, as it arrived: nothing decoded and nothing reordered. */
    requests: () => string[];
    /** The namespace the last client is in: the default one until it asks for another. */
    lastNamespace: () => string | undefined;
    /** What the last websocket handshake carried as its headers. */
    lastHeaders: () => Record<string, unknown> | undefined;
    /** The arguments each event arrived with, typed as they came, in the order they arrived. */
    receivedArgs: () => unknown[][];
    /** Emits one named event to every client, with the arguments given: none, one or several. */
    push: (event: string, ...args: unknown[]) => void;
    close: () => Promise<void>;
};

/**
 * What a v2 server says first over a websocket: Engine.IO 3 opens the session, with nothing to
 * upgrade to, and Socket.IO 2 admits the client to the default namespace without being asked.
 */
const GREETING = [
    `0${JSON.stringify({ sid: 'v2', upgrades: [], pingInterval: 25_000, pingTimeout: 60_000 })}`,
    '40',
];

/**
 * The same greeting by polling, which offers the move to a websocket: Engine.IO 3 frames each
 * packet of a poll with its length.
 */
const POLLED_GREETING = [GREETING[0]?.replace('[]', '["websocket"]') ?? '', '40']
    .map((packet) => `${String(packet.length)}:${packet}`)
    .join('');

/** The packet a poll is let go with once its client moves to a websocket. */
const NOOP = '1:6';

/** How a client begins to move to a websocket, and how it says it has moved. */
const PROBE = '2probe';
const MOVED = '5';

/** An event of the default namespace: `4` of Engine.IO, `2` of Socket.IO, an ack id, the data. */
const EVENT = /^42(?<ack>\d*)(?<data>\[[\s\S]*\])$/u;

const NUMBERED = new Map([['numbered', [7]]]);

/** The ask to join a namespace: `4` of Engine.IO, `0` of Socket.IO, the name, then any query. */
const JOIN = /^40(?<namespace>\/[^,?]*)/u;

/** Lets a client into the namespace it asks for, as a server of v2 does, and says which. */
function admit(socket: WebSocket, frame: string): string | undefined {
    const namespace = JOIN.exec(frame)?.groups?.['namespace'];

    if (namespace !== undefined) {
        socket.send(`40${namespace},`);
    }

    return namespace;
}

/**
 * Each frame of the v2 protocol the suite needs, answered the way a v2 server answers it. The
 * arguments of an event are kept in `heard` as they came.
 */
function answer(socket: WebSocket, frame: string, heard: unknown[][]): void {
    const { ack, data } = EVENT.exec(frame)?.groups ?? {};

    // Engine.IO 3 leaves the ping to the client, and the server answers it, probe included.
    if (frame.startsWith('2')) {
        socket.send(`3${frame.slice(1)}`);

        return;
    }

    if (ack === undefined || data === undefined) {
        return;
    }

    const [event, ...args] = JSON.parse(data) as unknown[];

    heard.push(args);

    if (ack !== '') {
        socket.send(`43${ack}${JSON.stringify(args)}`);

        return;
    }

    if (typeof event !== 'string') {
        return;
    }

    // `numbered` is first answered under a number, a name v2 never forbade.
    for (const name of NUMBERED.get(event) ?? []) {
        socket.send(`42${JSON.stringify([name, ...args])}`);
    }

    socket.send(`42${JSON.stringify([event, ...args])}`);
}

/**
 * The polls a v2 server holds open, and the two other things a polling client asks of it. A
 * client on the move may poll once more before it hears that its probe was answered: no poll is
 * held from it, or it would wait for that one and never move.
 */
function polling(): {
    serve: (request: IncomingMessage, response: ServerResponse) => void;
    /** What a websocket says, which lets go of every poll. */
    hear: (frame: string) => void;
} {
    const held = new Set<ServerResponse>();
    let moving = false;

    return {
        serve: (request, response) => {
            response.setHeader('Content-Type', 'text/plain; charset=UTF-8');

            if (request.method === 'POST') {
                response.end('ok');

                return;
            }

            if (!new URL(request.url ?? '/', 'http://v2').searchParams.has('sid')) {
                response.end(POLLED_GREETING);

                return;
            }

            if (moving) {
                response.end(NOOP);

                return;
            }

            held.add(response);
        },
        hear: (frame) => {
            moving = frame === PROBE || (moving && frame !== MOVED);

            for (const response of held) {
                response.end(NOOP);
            }

            held.clear();
        },
    };
}

/**
 * A Socket.IO v2 server, the protocol before v3, written for the suite: the last release of v2
 * pulls packages with advisories nobody will fix. It speaks polling, only as far as opening and
 * moving to a websocket, and the websocket. With `secure` it does so over the self-signed pair.
 * Every named event comes back to its sender, and one that asks for an answer is answered through
 * its ack instead.
 */
export async function startSocketIoV2Server({ secure = false } = {}): Promise<SocketIoV2Server> {
    const polls = polling();
    const http = secure ? createSecureServer({ cert: TLS.cert, key: TLS.key }) : createServer();
    const requests = requestsOf(http);
    const sockets = new WebSocketServer({ server: http, path: '/socket.io/' });
    const close = closer(http);
    const heard: unknown[][] = [];
    const joined = new Set<WebSocket>();
    let query: Record<string, unknown> | undefined;
    let headers: Record<string, unknown> | undefined;
    let namespace: string | undefined;

    http.on('request', polls.serve);
    sockets.on('connection', (socket: WebSocket, request: IncomingMessage) => {
        query = Object.fromEntries(new URL(request.url ?? '/', 'http://v2').searchParams);
        headers = request.headers;
        namespace = '/';
        joined.add(socket);
        socket.once('close', () => {
            joined.delete(socket);
        });
        socket.on('message', (data: Buffer, isBinary: boolean) => {
            if (!isBinary) {
                namespace = admit(socket, data.toString()) ?? namespace;
                answer(socket, data.toString(), heard);
                polls.hear(data.toString());
            }
        });

        // A socket that moves here from polling was greeted there.
        if (query['sid'] !== undefined) {
            return;
        }

        for (const frame of GREETING) {
            socket.send(frame);
        }
    });

    const port = await listening(http);

    return {
        url: `${secure ? 'https://localhost' : 'http://127.0.0.1'}:${String(port)}`,
        lastQuery: () => query,
        requests: () => requests,
        lastHeaders: () => headers,
        lastNamespace: () => namespace,
        receivedArgs: () => heard,
        push: (event, ...args) => {
            for (const socket of joined) {
                socket.send(`42${JSON.stringify([event, ...args])}`);
            }
        },
        close: async () => {
            sockets.close();
            await close();
        },
    };
}
