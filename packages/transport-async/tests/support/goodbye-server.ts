import { createServer } from 'node:http';
import { createServer as createTcpServer, type Server } from 'node:net';

import { Server as SocketIoServer } from 'socket.io';
import { WebSocketServer, type WebSocket } from 'ws';

import { listenOn } from './listen-on.js';
import { listening } from './network-servers.js';

const CONNECTED = 'CONNECTED\nversion:1.2\n\n\u0000';

export type GoodbyeServer = {
    port: number;
    /** Where it speaks STOMP over a bare socket. */
    tcpPort: number;
    /** What each connection said, by its path, up to how it ended. */
    heard: () => Record<string, string[]>;
    close: () => Promise<void>;
};

/** What a frame is called: its STOMP command, or the type of its JSON. */
function nameOf(frame: string): string {
    if (frame.startsWith('{')) {
        return (JSON.parse(frame) as { type: string }).type;
    }

    return frame.split('\n', 1)[0] ?? '';
}

/** What the server answers so the client reads itself as open. */
const ANSWERS: Record<string, string> = {
    connection_init: JSON.stringify({ type: 'connection_ack' }),
    CONNECT: CONNECTED,
};

function listenSocket(socket: WebSocket, said: string[]): void {
    socket.on('message', (data: Buffer) => {
        const name = nameOf(data.toString());
        const answer = ANSWERS[name];

        said.push(name);

        if (answer !== undefined) {
            socket.send(answer);
        }
    });
    socket.on('close', (code: number) => {
        said.push(`close ${String(code)}`);
    });
}

function bareBroker(said: string[]): Server {
    return createTcpServer((socket) => {
        socket.on('data', (data) => {
            // The client may write its goodbye right behind a beat, which is a lone newline.
            const frames = data
                .toString()
                .split('\u0000')
                .map((frame) => frame.trimStart())
                .filter((frame) => frame !== '');

            for (const frame of frames) {
                said.push(nameOf(frame));

                if (nameOf(frame) === 'CONNECT') {
                    socket.write(CONNECTED);
                }
            }
        });
        socket.on('close', () => {
            said.push('gone');
        });
        // Windows resets the lines of a process that ends, however politely it let go of them.
        socket.on('error', () => undefined);
    });
}

/** A server of every protocol that says goodbye, which writes down what it was told. */
export async function startGoodbyeServer(): Promise<GoodbyeServer> {
    const heard: Record<string, string[]> = {};
    const saidOf = (key: string): string[] => (heard[key] ??= []);
    const http = createServer();
    const port = await listenOn(http, 0);
    const sockets = new WebSocketServer({
        noServer: true,
        handleProtocols: (offered) => [...offered][0] ?? false,
    });
    const socketIo = new SocketIoServer(http, { destroyUpgrade: false });
    const broker = bareBroker(saidOf('tcp'));
    const tcpPort = await listening(broker);

    http.on('upgrade', (request, socket, head) => {
        const path = request.url ?? '';

        if (path.startsWith('/socket.io')) {
            return;
        }

        sockets.handleUpgrade(request, socket, head, (opened) => {
            listenSocket(opened, saidOf(path));
        });
    });
    socketIo.on('connection', (socket) => {
        socket.on('disconnect', (reason) => {
            saidOf('socketio').push(reason);
        });
    });

    return {
        port,
        tcpPort,
        heard: () => heard,
        close: async () => {
            for (const socket of sockets.clients) {
                socket.terminate();
            }

            broker.close();
            await socketIo.close();
        },
    };
}
