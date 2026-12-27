import { createServer } from 'node:http';
import { Server } from 'socket.io';

import { closer, listening, type Closable } from './network-servers.js';

export type SessionServer = Closable & {
    /** A namespace that never answers who asks to join it. */
    url: string;
    /** The root namespace, which lets everyone in. */
    openUrl: string;
    /** The sessions the server still holds, joined or not. */
    sessions: () => number;
    /** What the server says ended each session, in the order they ended. */
    ends: () => string[];
    /** Runs when a client asks to join: it has its session by then, and has read no answer. */
    onJoin: (asked: () => void) => void;
};

/** A Socket.IO server that keeps how each session ended. */
export async function startSessionServer(): Promise<SessionServer> {
    const http = createServer();
    const server = new Server(http);
    const ends: string[] = [];
    let asked: (() => void) | undefined;

    server.engine.on('connection', (session: { once: Listen }) => {
        session.once('close', (reason) => {
            ends.push(reason);
        });
    });
    server.of('/stuck').use(() => {
        asked?.();
    });
    // By now the answer of the join is written, and the client has not read it.
    server.on('connection', () => {
        asked?.();
    });

    const close = closer(http);
    const port = await listening(http);

    return {
        url: `http://127.0.0.1:${String(port)}/stuck`,
        openUrl: `http://127.0.0.1:${String(port)}`,
        sessions: () => server.engine.clientsCount,
        ends: () => ends,
        onJoin: (callback) => {
            asked = callback;
        },
        close: async () => {
            server.engine.close();
            await close();
        },
    };
}

type Listen = (event: 'close', listener: (reason: string) => void) => unknown;
