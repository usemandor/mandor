import { once } from 'node:events';
import type { IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';

import { WebSocketServer } from 'ws';

export type TokenGate = { server: WebSocketServer; url: string; seen: IncomingHttpHeaders[] };

/** A server that takes one token at a time and keeps the headers of whoever knocked. */
export async function startTokenGate(accepts: () => string | undefined): Promise<TokenGate> {
    const seen: IncomingHttpHeaders[] = [];
    const server = new WebSocketServer({
        port: 0,
        host: '127.0.0.1',
        verifyClient: ({ req }: { req: { headers: IncomingHttpHeaders } }) => {
            seen.push(req.headers);

            const token = accepts();

            return token === undefined || req.headers.authorization === `Bearer ${token}`;
        },
    });

    await once(server, 'listening');

    const { port } = server.address() as AddressInfo;

    return { server, url: `ws://127.0.0.1:${String(port)}`, seen };
}

/** Hangs up on everyone, the way a server that restarts does. */
export function dropAll({ server }: TokenGate): void {
    for (const client of server.clients) {
        client.close(4000);
    }
}
