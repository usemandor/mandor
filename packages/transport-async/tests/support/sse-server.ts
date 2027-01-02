import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createServer as createSecureServer, type ServerOptions } from 'node:https';

import { closer, listening, type Closable } from './network-servers.js';

/** What the server does with one request; `turn` counts them from zero. */
export type SseAnswer = (response: ServerResponse, request: IncomingMessage, turn: number) => void;

export type SseServer = Closable & {
    url: string;
    requests: IncomingMessage[];
    /** When each request arrived, on the clock of `performance`. */
    arrivals: number[];
    responses: ServerResponse[];
    /** How many answers the other side has let go of. */
    gone: () => number;
};

/** Opens the stream and leaves it open, with whatever headers are added to the ones of one. */
export function openStream(response: ServerResponse, headers: Record<string, string> = {}): void {
    response.writeHead(200, { 'content-type': 'text/event-stream', ...headers });
    response.flushHeaders();
}

/** A real HTTP server whose answers each test writes by hand, chunk by chunk. */
export async function startSseServer(
    answer: SseAnswer = (response) => {
        openStream(response);
    },
    tls?: ServerOptions,
): Promise<SseServer> {
    const requests: IncomingMessage[] = [];
    const arrivals: number[] = [];
    const responses: ServerResponse[] = [];
    let gone = 0;

    function serve(request: IncomingMessage, response: ServerResponse): void {
        requests.push(request);
        arrivals.push(performance.now());
        responses.push(response);
        response.on('close', () => {
            gone += 1;
        });
        answer(response, request, requests.length - 1);
    }

    const server = tls === undefined ? createServer(serve) : createSecureServer(tls, serve);
    const close = closer(server);
    const port = await listening(server);
    const url =
        tls === undefined
            ? `http://127.0.0.1:${String(port)}/events`
            : `https://localhost:${String(port)}/events`;

    return { url, requests, arrivals, responses, gone: () => gone, close };
}
