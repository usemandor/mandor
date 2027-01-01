import { createServer, type IncomingMessage } from 'node:http';
import { connect, type AddressInfo, type Socket } from 'node:net';

export type TestProxy = {
    url: string;
    /** The `CONNECT` requests it received. */
    asked: IncomingMessage[];
    stop: () => void;
};

function destinationOf(request: IncomingMessage, sendTo: number | undefined) {
    const [host = '', port = ''] = String(request.url).split(':');

    return sendTo === undefined
        ? { host, port: Number(port) }
        : { host: '127.0.0.1', port: sendTo };
}

/**
 * An HTTP proxy that tunnels, or refuses with the status given. With `sendTo` it tunnels to that
 * local port whatever address was asked for.
 */
export function startProxy(refuseWith?: number, sendTo?: number): Promise<TestProxy> {
    const server = createServer();
    const asked: IncomingMessage[] = [];
    const sockets = new Set<Socket>();

    server.on('connect', (request: IncomingMessage, client: Socket) => {
        asked.push(request);
        sockets.add(client);
        client.on('error', () => undefined);

        if (refuseWith !== undefined) {
            client.end(`HTTP/1.1 ${String(refuseWith)} No\r\n\r\n`);

            return;
        }

        const upstream = connect(destinationOf(request, sendTo), () => {
            client.write('HTTP/1.1 200 OK\r\n\r\n');
            upstream.pipe(client);
            client.pipe(upstream);
        });

        sockets.add(upstream);
        upstream.on('error', () => undefined);
    });

    return new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () => {
            const { port } = server.address() as AddressInfo;

            resolve({
                url: `http://127.0.0.1:${String(port)}`,
                asked,
                stop: () => {
                    server.close();
                    sockets.forEach((socket) => socket.destroy());
                },
            });
        });
    });
}
