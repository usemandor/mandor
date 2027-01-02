import type { AsyncClient, AsyncClientEvents } from '../../src/client/async-client.js';
import { SocketIoClient } from '../../src/client/socketio-client.js';
import { WsClient } from '../../src/client/ws-client.js';
import { GraphqlClient } from '../../src/graphql/graphql-client.js';
import { StompClient } from '../../src/stomp/stomp-client.js';

type Leaving = Pick<AsyncClient, 'dispose' | 'open'>;

function opened(build: (events: AsyncClientEvents) => Leaving): Promise<Leaving> {
    return new Promise((resolve, reject) => {
        const client = build({
            onState: (state) => {
                if (state === 'open') {
                    resolve(client);
                }
            },
            onMessage: () => undefined,
            onClose: () => undefined,
            onError: reject,
        });

        client.open();
    });
}

/** Opens one connection of each protocol against the servers of the test and lets them all go. */
export async function leaveAll(port: number, tcpPort: number): Promise<void> {
    const base = `127.0.0.1:${String(port)}`;
    const clients = await Promise.all([
        opened((events) => new WsClient(`ws://${base}/ws`, events)),
        opened(
            (events) =>
                new GraphqlClient(`ws://${base}/graphql-transport-ws`, events, {
                    protocol: 'graphql-transport-ws',
                }),
        ),
        opened(
            (events) =>
                new GraphqlClient(`ws://${base}/graphql-ws`, events, { protocol: 'graphql-ws' }),
        ),
        opened((events) => new StompClient(`ws://${base}/stomp`, events)),
        opened((events) => new StompClient(`stomp://127.0.0.1:${String(tcpPort)}`, events)),
        opened(
            (events) =>
                new SocketIoClient(`http://${base}`, events, {
                    engineTransport: 'websocket-only',
                }),
        ),
    ]);

    for (const client of clients) {
        client.dispose();
    }
}
