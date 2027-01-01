import { createServer } from 'node:http2';
import type { AddressInfo } from 'node:net';

/** A server that speaks HTTP/2 without TLS and answers a page, never gRPC. */
export async function startWebServer(): Promise<{ url: string; stop: () => void }> {
    const server = createServer((_request, response) => {
        response.writeHead(404, { 'content-type': 'text/html' });
        response.end('<h1>Not here</h1>');
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    return {
        url: `127.0.0.1:${String((server.address() as AddressInfo).port)}`,
        stop: () => {
            server.close();
        },
    };
}
