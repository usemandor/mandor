import { createServer, STATUS_CODES, type OutgoingHttpHeaders } from 'node:http';
import type { Duplex } from 'node:stream';

import { closer, listening, type Closable } from './network-servers.js';

export type Refusal = {
    status: number;
    headers?: Record<string, string> | undefined;
    body?: string | undefined;
    /** Whether the body is left unfinished, for a server that answers and never ends. */
    endless?: boolean | undefined;
};

/** A server that answers every request, upgrades included, with the same plain HTTP answer. */
export async function startRefusingServer(
    refusal: Refusal,
): Promise<Closable & { url: string; wsUrl: string }> {
    const body = refusal.body ?? '';
    const sized: OutgoingHttpHeaders =
        refusal.endless === true ? {} : { 'content-length': Buffer.byteLength(body) };
    const headers = { ...refusal.headers, ...sized, connection: 'close' };
    const server = createServer((_request, response) => {
        response.writeHead(refusal.status, headers);
        response.write(body);

        if (refusal.endless !== true) {
            response.end();
        }
    });

    function refuse(_request: unknown, socket: Duplex): void {
        const status = `HTTP/1.1 ${String(refusal.status)} ${STATUS_CODES[refusal.status] ?? ''}`;
        const lines = Object.entries(headers).map(([name, value]) => `${name}: ${String(value)}`);

        socket.on('error', () => undefined);
        socket.write([status, ...lines, '', body].join('\r\n'));

        if (refusal.endless !== true) {
            socket.end();
        }
    }

    server.on('upgrade', refuse);
    // The same answer as a proxy turning a tunnel down.
    server.on('connect', refuse);

    const port = await listening(server);

    return {
        url: `http://127.0.0.1:${String(port)}`,
        wsUrl: `ws://127.0.0.1:${String(port)}`,
        close: closer(server),
    };
}
