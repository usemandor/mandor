import { describe, expect, it } from 'vitest';

import { watchManager } from '../support/manager-watch.js';
import { startBroker } from '../support/mqtt-broker.js';

describe('a broker that hangs up on the CONNECT without an answer', () => {
    /** What a 3.1.1 broker does with bad credentials, or a port that is not a broker's. */
    it('turns the open down saying so', async () => {
        const server = await startBroker({
            behaviour: (packet, peer) => {
                if (packet.cmd === 'connect') {
                    peer.cut();
                }

                return true;
            },
        });
        const { manager } = watchManager({});

        await expect(
            manager.open({ connectionId: 'broker', transport: 'mqtt', url: server.url }),
        ).rejects.toMatchObject({
            reason: 'protocol',
            answer: 'the broker closed the connection before answering the CONNECT',
        });
        manager.disposeAll();
        await server.close();
    });
});
