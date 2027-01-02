/*
 * A broker connection that comes back asks for its subscriptions as they resolve now, not as the
 * connection was opened: a script that signs in again names the filters too.
 */
import { CHANNELS, type WsActivityPush } from '@mandor/ipc';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    startBroker,
    type Broker,
} from '../../../../../../packages/transport-async/tests/support/mqtt-broker.js';
import {
    startStompServer,
    type StompTestServer,
} from '../../../../../../packages/transport-async/tests/support/stomp-server.js';
import {
    confirming,
    headerIn,
} from '../../../../../../packages/transport-async/tests/support/stomp-bench.js';
import { waitFor } from '../../../../../../packages/transport-async/tests/support/wait-for.js';
import { startScriptSockets, type ScriptSockets } from './support/script-sockets.js';

const RECONNECT = { baseMs: 5, ceilingMs: 10, maxAttempts: 2, spread: 0 };

/** Names the client anew each time it runs, as one that signs in would. */
const SIGN_IN =
    "const n = Number(mandor.variables.get('tries') ?? 0) + 1; mandor.variables.set('tries', n); mandor.variables.set('client', 'c' + n);";

function line(destination: string, more: object = {}): object {
    return { destination, enabled: true, ...more };
}

let sockets: ScriptSockets;

beforeEach(async () => {
    sockets = await startScriptSockets();
});

afterEach(async () => {
    await sockets.stop();
});

async function dial(transport: string, url: string, subscriptions: object[]): Promise<void> {
    await sockets.open({
        transport,
        template: { url },
        reconnect: RECONNECT,
        scripts: { onBeforeConnect: { source: SIGN_IN } },
        subscriptions,
    });
    await vi.waitFor(() => {
        expect(sockets.states()).toContain('open');
    });
}

describe('the subscriptions of an MQTT connection that comes back', () => {
    let broker: Broker;

    beforeEach(async () => {
        broker = await startBroker();
    });

    afterEach(async () => {
        await broker.close();
    });

    /** The filters each line subscribed, by the order the lines were opened in. */
    function subscribed(): string[][] {
        return broker.peers.map(({ received }) =>
            received.flatMap((packet) =>
                packet.cmd === 'subscribe' ? packet.subscriptions.map(({ topic }) => topic) : [],
            ),
        );
    }

    function told(): unknown[] {
        return sockets.window.sent
            .filter(([channel]) => channel === CHANNELS.wsActivity)
            .flatMap(([, push]) => (push as WsActivityPush).subscriptions ?? []);
    }

    async function change(
        channel: typeof CHANNELS.wsSubscribe | typeof CHANNELS.wsUnsubscribe,
        payload: object,
    ): Promise<void> {
        await sockets.ipc.call(channel, {
            connectionId: 'echo',
            workspaceId: 'payments',
            ...payload,
        });
    }

    it('are the lines switched on now, resolved as the script left them', async () => {
        await dial('mqtt', broker.url, [line('clients/{{client}}/#'), line('gone/{{client}}')]);
        await change(CHANNELS.wsSubscribe, { subscription: line('late/{{client}}') });
        await change(CHANNELS.wsUnsubscribe, { destination: 'gone/{{client}}' });
        await waitFor(() => {
            expect(subscribed().flat()).toHaveLength(3);
        });

        broker.peers.at(-1)?.cut();

        await waitFor(() => {
            expect(subscribed()[1]).toEqual(['clients/c2/#', 'late/c2']);
        });
        await vi.waitFor(() => {
            expect(told()).toContainEqual(
                expect.objectContaining({
                    destination: 'clients/{{client}}/#',
                    filter: 'clients/c2/#',
                }),
            );
        });
    });
});

describe('the subscriptions of a STOMP connection that comes back', () => {
    let broker: StompTestServer;

    beforeEach(async () => {
        broker = await startStompServer('tcp', confirming());
    });

    afterEach(async () => {
        await broker.close();
    });

    it('carry the destination and the headers as they resolve now', async () => {
        function subscribes(): (string | undefined)[][] {
            return broker.frames
                .filter((frame) => frame.startsWith('SUBSCRIBE\n'))
                .map((frame) => [headerIn(frame, 'destination'), headerIn(frame, 'x-token')]);
        }

        await dial('stomp', broker.url, [
            line('/queue/{{client}}', {
                stomp: { headers: [{ key: 'x-token', value: '{{client}}', enabled: true }] },
            }),
        ]);
        await waitFor(() => {
            expect(subscribes()).toHaveLength(1);
        });

        broker.peers.at(-1)?.cut();

        await waitFor(() => {
            expect(subscribes()).toEqual([
                ['/queue/c1', 'c1'],
                ['/queue/c2', 'c2'],
            ]);
        });
    });
});
