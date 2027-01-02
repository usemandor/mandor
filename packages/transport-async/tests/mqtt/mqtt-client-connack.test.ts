import { afterEach, describe, expect, it } from 'vitest';

import type { MqttVersion } from '../../src/mqtt/mqtt-settings.js';
import { startBroker } from '../support/mqtt-broker.js';
import { closeAll, closers } from '../support/mqtt-publishing.js';
import { watchMqtt } from '../support/mqtt-watch.js';

const CUT: readonly [MqttVersion, number[]][] = [
    ['3.1.1', [0x20, 0x00]],
    ['3.1.1', [0x20, 0x01, 0x00]],
    ['5', [0x20, 0x00]],
    ['5', [0x20, 0x02, 0x00, 0x00]],
];
/** "Accepted, session present" of each version. */
const KEPT: readonly [MqttVersion, number[]][] = [
    ['3.1.1', [0x20, 0x02, 0x01, 0x00]],
    ['5', [0x20, 0x03, 0x01, 0x00, 0x00]],
];

/** Connects, cleanly unless told otherwise, to a broker that answers with these bytes. */
async function answeredWith(version: MqttVersion, bytes: number[]) {
    const server = await startBroker({
        behaviour: (packet, peer) => {
            if (packet.cmd !== 'connect') {
                return undefined;
            }

            peer.write(Buffer.from(bytes));

            return true;
        },
    });
    const watch = watchMqtt(server.url, { mqtt: { version } });

    closers.push(
        () => server.close(),
        () => {
            watch.client.dispose();
        },
    );
    watch.client.open();

    return watch;
}

afterEach(closeAll);

describe('a CONNACK no broker may send', () => {
    it.each(CUT)(
        'does not open with MQTT %s on a CONNACK cut short: %j',
        async (version, bytes) => {
            const watch = await answeredWith(version, bytes);

            await watch.closed;

            expect(watch.states).toEqual(['connecting', 'error', 'closed']);
            expect(watch.errors).toMatchObject([{ name: 'MqttError', reason: 'protocol' }]);
        },
    );

    it.each(KEPT)(
        'does not open with MQTT %s on a session kept for a clean start',
        async (version, bytes) => {
            const watch = await answeredWith(version, bytes);

            await watch.closed;

            expect(watch.states).toEqual(['connecting', 'error', 'closed']);
            expect(watch.errors).toMatchObject([{ name: 'MqttError', reason: 'protocol' }]);
        },
    );
});
