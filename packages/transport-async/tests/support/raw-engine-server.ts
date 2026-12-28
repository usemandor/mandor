import { WebSocketServer, type WebSocket } from 'ws';

/** A handshake of Engine.IO as a server of the protocol writes it. */
export const HANDSHAKE = '0{"sid":"a","upgrades":[],"pingInterval":25000,"pingTimeout":20000}';

export type RawEngineScript = {
    /** The first packet of the server, in the place of the handshake. */
    handshake?: string | undefined;
    /** What follows the handshake without the client asking, as a v2 server joins its root. */
    unasked?: string | undefined;
    /** What answers the join of a v4 client. */
    joined?: string | undefined;
};

export type RawEngineServer = {
    url: string;
    /** Sends a packet to the client, as it is: a string as text, bytes as binary. */
    say: (packet: string | Uint8Array) => void;
    /** Every packet the client wrote, as it wrote it. */
    heard: () => string[];
    close: () => Promise<void>;
};

/** A server that writes Engine.IO by hand over a websocket, so it can write what is not it. */
export async function startRawEngineServer(script: RawEngineScript = {}): Promise<RawEngineServer> {
    const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
    const lines = new Set<WebSocket>();
    const heard: string[] = [];

    server.on('connection', (line) => {
        lines.add(line);
        line.send(script.handshake ?? HANDSHAKE);

        if (script.unasked !== undefined) {
            line.send(script.unasked);
        }

        line.on('message', (data) => {
            heard.push((data as Buffer).toString());

            if ((data as Buffer).toString() === '40' && script.joined !== undefined) {
                line.send(script.joined);
            }
        });
    });

    await new Promise<void>((resolve) => server.once('listening', resolve));

    const address = server.address();
    const port = typeof address === 'object' && address !== null ? address.port : 0;

    return {
        url: `http://127.0.0.1:${String(port)}`,
        heard: () => heard,
        say: (packet) => {
            for (const line of lines) {
                line.send(packet);
            }
        },
        close: () =>
            new Promise<void>((resolve) => {
                for (const line of lines) {
                    line.terminate();
                }

                server.close(() => {
                    resolve();
                });
            }),
    };
}
