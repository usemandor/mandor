import { afterEach } from 'vitest';

import type { StompClientOptions } from '../../src/stomp/stomp-client.js';
import {
    connectedFrame,
    startStompServer,
    type StompCarrier,
    type StompScript,
    type StompTestServer,
} from './stomp-server.js';
import { watchStomp } from './stomp-watch.js';

export type StompWatch = ReturnType<typeof watchStomp>;

/** Accepts the CONNECT and answers the goodbye, as a broker does. */
export function accepting(version = '1.2', extra = ''): StompScript {
    return (frame, peer) => {
        const receipt = /^DISCONNECT\nreceipt:(.+)\n/u.exec(frame)?.[1];

        if (frame.startsWith('CONNECT\n')) {
            peer.write(connectedFrame(version, extra));
        }

        if (receipt !== undefined) {
            peer.write(`RECEIPT\nreceipt-id:${receipt}\n\n\0`);
        }
    };
}

/** The brokers and clients of a test file, each ended after its test. */
export function stompBench() {
    const servers: StompTestServer[] = [];
    const watches: StompWatch[] = [];

    afterEach(async () => {
        watches.splice(0).forEach(({ client }) => {
            client.dispose();
        });
        await Promise.all(servers.splice(0).map((server) => server.close()));
    });

    async function broker(
        script: StompScript = accepting(),
        carrier: StompCarrier = 'tcp',
    ): Promise<StompTestServer> {
        const server = await startStompServer(carrier, script);

        servers.push(server);

        return server;
    }

    function watch(url: string, options: StompClientOptions = {}): StompWatch {
        const watched = watchStomp(url, options);

        watches.push(watched);

        return watched;
    }

    async function opened(url: string, options: StompClientOptions = {}): Promise<StompWatch> {
        const watched = watch(url, options);

        watched.client.open();
        await watched.reaches('open');

        return watched;
    }

    return { broker, watch, opened };
}
