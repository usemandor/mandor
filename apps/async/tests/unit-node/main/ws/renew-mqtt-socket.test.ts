/*
 * A broker connection that comes back resolves its CONNECT again (`renew-socket`): the password is
 * read as the environment and `onBeforeConnect` have it now, not as the first try found it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    startBroker,
    type Behaviour,
    type Broker,
} from '../../../../../../packages/transport-async/tests/support/mqtt-broker.js';
import { waitFor } from '../../../../../../packages/transport-async/tests/support/wait-for.js';
import { startScriptSockets, type ScriptSockets } from './support/script-sockets.js';

type Packet = Parameters<Behaviour>[0];

const RECONNECT = { baseMs: 5, ceilingMs: 10, maxAttempts: 2, spread: 0 };

/** The password of each CONNECT the broker was sent, in order. */
function passwords({ peers }: Broker): string[] {
    return peers
        .flatMap((peer) => peer.received)
        .filter((packet): packet is Extract<Packet, { cmd: 'connect' }> => packet.cmd === 'connect')
        .map((packet) => String(packet.password));
}

describe('a broker connection that comes back', () => {
    let sockets: ScriptSockets;
    let broker: Broker;

    beforeEach(async () => {
        sockets = await startScriptSockets();
        broker = await startBroker();
    });

    afterEach(async () => {
        await sockets.stop();
        await broker.close();
    });

    async function dial(extra: object = {}): Promise<void> {
        await sockets.open({
            transport: 'mqtt',
            template: {
                url: broker.url,
                auth: { type: 'basic', username: 'ana', password: '{{broker}}' },
            },
            reconnect: RECONNECT,
            ...extra,
        });
        await vi.waitFor(() => {
            expect(sockets.states()).toContain('open');
        });
    }

    async function dropAndReturn(): Promise<void> {
        const before = passwords(broker).length;

        broker.peers.at(-1)?.cut();
        await waitFor(() => {
            expect(passwords(broker)).toHaveLength(before + 1);
        });
    }

    it('reads the variable of its password again', async () => {
        await dial();
        await sockets.variable('broker', 'rotated');

        await dropAndReturn();

        expect(passwords(broker)).toEqual(['{{broker}}', 'rotated']);
    });

    it('runs onBeforeConnect again and sends the password it set this time', async () => {
        const source =
            "const n = Number(mandor.variables.get('tries') ?? 0) + 1; mandor.variables.set('tries', n); mandor.variables.set('broker', 'pw-' + n);";

        await dial({ scripts: { onBeforeConnect: { source } } });

        await dropAndReturn();

        expect(passwords(broker)).toEqual(['pw-1', 'pw-2']);
    });
});
