import { afterEach } from 'vitest';

import type { StompClientOptions } from '../../src/stomp/stomp-client-options.js';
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

/** The value of a header of a frame a test server read. */
export function headerIn(frame: string | undefined, name: string): string | undefined {
    const head = frame?.split('\n\n')[0] ?? '';

    return new RegExp(`\n${name}:(.*)`, 'u').exec(head)?.[1];
}

/** `accepting`, and a RECEIPT for whatever else asks for one. */
export function confirming(version = '1.2', extra = ''): StompScript {
    const accept = accepting(version, extra);

    return (frame, peer) => {
        accept(frame, peer);

        const receipt = headerIn(frame, 'receipt');

        if (receipt !== undefined && !frame.startsWith('DISCONNECT\n')) {
            peer.write(`RECEIPT\nreceipt-id:${receipt}\n\n\0`);
        }
    };
}

/** The ERROR that refuses the frames of one command, naming their receipt. */
export function refusing(command: string, message: string, version = '1.2'): StompScript {
    const accept = accepting(version);

    return (frame, peer) => {
        accept(frame, peer);

        if (frame.startsWith(`${command}\n`)) {
            const receipt = headerIn(frame, 'receipt') ?? '';

            peer.write(`ERROR\nreceipt-id:${receipt}\nmessage:${message}\n\n\0`);
        }
    };
}

/** An ERROR with no `message` header: what it says is its body. */
export function refusingByBody(command: string, body: string): StompScript {
    const accept = accepting();

    return (frame, peer) => {
        accept(frame, peer);

        if (frame.startsWith(`${command}\n`)) {
            const receipt = headerIn(frame, 'receipt') ?? '';

            peer.write(`ERROR\nreceipt-id:${receipt}\n\n${body}\0`);
        }
    };
}

/** A MESSAGE as a broker writes it; `headers` are whole lines. */
export function messageFrame(headers: string[], body = 'hi'): string {
    return `MESSAGE\n${headers.join('\n')}\n\n${body}\0`;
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
