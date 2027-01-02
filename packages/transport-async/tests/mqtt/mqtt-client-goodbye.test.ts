import type { Packet } from 'mqtt-packet';
import { afterEach, describe, expect, it } from 'vitest';

import { WsClientError } from '../../src/client/ws-client-error.js';
import type { MqttVersion } from '../../src/mqtt/mqtt-settings.js';
import type { Behaviour, BrokerPeer } from '../support/mqtt-broker.js';
import { closeAll, connected } from '../support/mqtt-publishing.js';
import { waitFor } from '../support/wait-for.js';

const VERSIONS: readonly MqttVersion[] = ['3.1.1', '5'];
const LAST: Packet = { cmd: 'publish', topic: 't', payload: 'x', qos: 1, messageId: 7 } as Packet;

/** Hears the goodbye and does not hang up, sending `then` on its way out. */
function staying(then?: Packet): Behaviour {
    return (packet, peer) => {
        if (packet.cmd !== 'disconnect') {
            return undefined;
        }

        if (then !== undefined) {
            peer.send(then);
        }

        return true;
    };
}

function received(peer: BrokerPeer | undefined): Packet['cmd'][] {
    return (peer?.received ?? []).map(({ cmd }) => cmd);
}

afterEach(closeAll);

describe.each(VERSIONS)('after the goodbye of MQTT %s', (version) => {
    it('writes nothing, not even the PUBACK of a message still arriving', async () => {
        const { watch, peer } = await connected(version, { behaviour: staying(LAST) });

        watch.client.close();
        await watch.closed;
        await waitFor(() => {
            expect(peer()?.gone()).toBe(true);
        });

        expect(watch.messages).toHaveLength(1);
        expect(received(peer())).toEqual(['connect', 'disconnect']);
    });

    it('says it once, however the connection is then thrown away', async () => {
        const { watch, peer } = await connected(version, { behaviour: staying() });

        watch.client.close();
        await waitFor(() => {
            expect(received(peer())).toContain('disconnect');
        });
        watch.client.dispose();
        await waitFor(() => {
            expect(peer()?.gone()).toBe(true);
        });

        expect(received(peer())).toEqual(['connect', 'disconnect']);
    });
});

describe('after an MQTT 5 client says a packet is too large', () => {
    it('takes no send while the broker has not hung up', async () => {
        const { watch, peer } = await connected('5', { behaviour: staying() });

        // A PUBLISH that announces 256 MiB, the most MQTT can: the header alone passes the cap.
        peer()?.write(Buffer.from([0x30, 0xff, 0xff, 0xff, 0x7f]));
        await waitFor(() => {
            expect(received(peer())).toContain('disconnect');
        });

        expect(watch.client.state).toBe('closing');
        expect(() => {
            watch.client.send('x', { event: 'a' });
        }).toThrow(WsClientError);

        await expect(watch.closed).resolves.toMatchObject({ code: 149 });

        expect(received(peer())).toEqual(['connect', 'disconnect']);
        expect(watch.errors).toMatchObject([{ reason: 'too-large' }]);
    });
});
