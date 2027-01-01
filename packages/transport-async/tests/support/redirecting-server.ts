import { createServer, type IncomingHttpHeaders } from 'node:http';

import { closer, listening, type Closable } from './network-servers.js';

export type Received = { method: string; url: string; headers: IncomingHttpHeaders };

export type RedirectingScript = {
    status: number;
    /** Where it sends to, from its own address; absent sends no `Location`. */
    location?: (own: string) => string;
    /** What the first polls are answered before the redirects begin. */
    greeting?: readonly string[];
};

export type RedirectingServer = Closable & {
    url: string;
    /** Every request as it arrived. */
    received: () => Received[];
};

/** An HTTP server that answers each poll with its greeting, and every one after with a status. */
export async function startRedirectingServer({
    status,
    location,
    greeting = [],
}: RedirectingScript): Promise<RedirectingServer> {
    const received: Received[] = [];
    const unsaid = [...greeting];
    let url = '';
    const server = createServer((request, response) => {
        const { headers, method = '' } = request;

        received.push({ method, url: request.url ?? '', headers });

        if (method === 'POST' && greeting.length > 0) {
            response.end('ok');

            return;
        }

        const said = unsaid.shift();

        if (said !== undefined) {
            response.writeHead(200, { 'Content-Type': 'text/plain; charset=UTF-8' });
            response.end(said);

            return;
        }

        response.writeHead(status, location === undefined ? {} : { Location: location(url) });
        response.end();
    });
    const close = closer(server);

    url = `http://127.0.0.1:${String(await listening(server))}`;

    return { url, received: () => received, close };
}
