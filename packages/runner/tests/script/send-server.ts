import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import type { ScriptSender } from '../../src/script/run-on-worker.js';
import { newScriptSender } from '../../src/script/script-send.js';

type Hit = { method: string; url: string; headers: IncomingMessage['headers']; body: string };
type Handler = (request: IncomingMessage, response: ServerResponse, hit: Hit) => void;

export const servers: Server[] = [];
export const NEVER = new AbortController().signal;

// A real server on the loopback: what the sender does shows in what the server receives.
export async function serve(handler: Handler): Promise<{ origin: string; hits: Hit[] }> {
    const hits: Hit[] = [];
    const server = createServer((request, response) => {
        const chunks: Buffer[] = [];

        request.on('data', (chunk: Buffer) => chunks.push(chunk));
        request.on('end', () => {
            const hit = {
                method: request.method ?? '',
                url: request.url ?? '',
                headers: request.headers,
                body: Buffer.concat(chunks).toString(),
            };

            hits.push(hit);
            handler(request, response, hit);
        });
    });

    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    return { origin: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`, hits };
}

/** Three megabytes: neither the size of the factory nor that of a token. */
export const MAX_BYTES = 3 * 1024 * 1024;

export function senderOf(
    hide: (text: string) => string = (text) => text,
    timeoutMs?: number,
): ScriptSender {
    return newScriptSender({
        networkFor: () => Promise.resolve({ tls: {} }),
        hide,
        maxBytes: MAX_BYTES,
        ...(timeoutMs === undefined ? {} : { timeoutMs }),
    });
}

export function payload(url: string, rest: object = {}): string {
    return JSON.stringify({ url, method: 'GET', headers: [], ...rest });
}

export function parsed(reply: string): Record<string, unknown> {
    return JSON.parse(reply) as Record<string, unknown>;
}

/** Every server a test opened, closed with whatever it still holds. */
export async function closeServers(): Promise<void> {
    await Promise.all(
        servers.splice(0).map(
            (server) =>
                new Promise<void>((resolve) => {
                    server.closeAllConnections();
                    server.close(() => {
                        resolve();
                    });
                }),
        ),
    );
}
