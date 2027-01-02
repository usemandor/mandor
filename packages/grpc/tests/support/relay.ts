import { connect } from 'node:net';

import { startTcpServer, type SilentServer } from './raw-server.js';

export type Relay = SilentServer & {
    /** From here on nothing gets through, either way, and nobody is told. */
    hush: () => void;
    /** Cuts every connection, as a network that goes does. */
    cut: () => void;
};

/**
 * A port in front of a server. `closed()` has one entry per connection made to it, which counts
 * how often a client dialled.
 */
export async function startRelay(port: number): Promise<Relay> {
    const pairs: (() => void)[] = [];
    let hushed = false;
    const server = await startTcpServer((client) => {
        const upstream = connect({ host: '127.0.0.1', port });
        const drop = () => {
            client.destroy();
            upstream.destroy();
        };

        pairs.push(drop);
        upstream.on('error', () => undefined);
        client.on('close', drop);
        upstream.on('close', drop);
        client.on('data', (data) => {
            if (!hushed) {
                upstream.write(data);
            }
        });
        upstream.on('data', (data) => {
            if (!hushed) {
                client.write(data);
            }
        });
    });

    return {
        ...server,
        hush: () => {
            hushed = true;
        },
        cut: () => {
            pairs.forEach((drop) => {
                drop();
            });
        },
    };
}
