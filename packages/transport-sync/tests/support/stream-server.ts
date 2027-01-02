import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export type StreamServer = {
    /** `http://127.0.0.1:<port>` */
    origin: string;
    /** The response of the request that reached `path`, for the test to write by hand. */
    asked: (path?: string) => Promise<ServerResponse>;
    close: () => Promise<void>;
};

type Waiting = {
    promise: Promise<ServerResponse>;
    resolve: (response: ServerResponse) => void;
};

/**
 * A server that answers nothing by itself: the test takes each response and writes it at its own
 * pace. `first` writes what a path answers on its own, as a redirect or a challenge does.
 */
export async function startStreamServer(
    first: Record<string, (response: ServerResponse, request: IncomingMessage) => boolean> = {},
): Promise<StreamServer> {
    const waiting = new Map<string, Waiting>();

    function waitingFor(path: string): Waiting {
        const found = waiting.get(path) ?? Promise.withResolvers<ServerResponse>();

        waiting.set(path, found);

        return found;
    }

    const server = createServer((request, response) => {
        const path = request.url ?? '/';

        if (first[path]?.(response, request) === true) {
            return;
        }

        waitingFor(path).resolve(response);
    });

    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });

    const { port } = server.address() as AddressInfo;

    return {
        origin: `http://127.0.0.1:${String(port)}`,
        asked: (path = '/') => waitingFor(path).promise,
        close: () =>
            new Promise<void>((resolve) => {
                server.closeAllConnections();
                server.close(() => {
                    resolve();
                });
            }),
    };
}
