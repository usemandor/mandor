import { agentsServer } from './agents.mjs';
import { httpServer } from './http.mjs';
import { subscriptionsServer } from './subscriptions.mjs';
import { ticketFeed } from './ticket-feed.mjs';

/** Fixed ports: the addresses are part of the pictures. */
const PORTS = [
    [4010, httpServer],
    [4011, ticketFeed],
    [4012, agentsServer],
    [4013, subscriptionsServer],
];

function listen(server, port) {
    return new Promise((done, fail) => {
        server.once('error', fail);
        server.listen(port, '127.0.0.1', done);
    });
}

/** Starts every local server of the pictures; `close` takes them all down. */
export async function startServers() {
    const servers = [];

    async function close() {
        await Promise.all(
            servers.map(
                (server) =>
                    new Promise((done) => {
                        server.closeAllConnections();
                        server.close(done);
                    }),
            ),
        );
    }

    try {
        for (const [port, create] of PORTS) {
            const server = create();

            await listen(server, port);
            servers.push(server);
        }
    } catch (error) {
        await close();
        throw error;
    }

    return { close };
}
