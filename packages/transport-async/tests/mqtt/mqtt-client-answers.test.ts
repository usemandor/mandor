import { afterEach, describe, expect, it } from 'vitest';

import type { MqttVersion } from '../../src/mqtt/mqtt-settings.js';
import { asking, closeAll, connected, holding } from '../support/mqtt-publishing.js';
import { packetOf } from '../support/mqtt-watch.js';
import { waitFor } from '../support/wait-for.js';

const VERSIONS: readonly MqttVersion[] = ['3.1.1', '5'];

type Ack = 'puback' | 'pubrec' | 'pubcomp';

afterEach(closeAll);

describe.each(VERSIONS)('the acknowledgements of a publish with MQTT %s', (version) => {
    it.each<[1 | 2, Ack]>([
        [1, 'pubrec'],
        [1, 'pubcomp'],
        [2, 'puback'],
        [2, 'pubcomp'],
    ])('takes no delivery of QoS %d from a %s', async (qos, cmd) => {
        const { watch, peer } = await connected(version, { behaviour: holding });

        watch.client.send('x', asking(qos));

        const { messageId = 0 } = await packetOf(peer, 'publish');

        peer()?.send({ cmd, messageId });
        await watch.closed;

        expect(watch.errors).toMatchObject([{ name: 'MqttError', reason: 'protocol' }]);
        expect(watch.messages).toEqual([]);
    });

    it('takes a PUBREC sent again before its PUBCOMP', async () => {
        const { watch, peer } = await connected(version, { behaviour: holding });

        watch.client.send('x', asking(2));

        const { messageId = 0 } = await packetOf(peer, 'publish');

        peer()?.send({ cmd: 'pubrec', messageId });
        peer()?.send({ cmd: 'pubrec', messageId });
        peer()?.send({ cmd: 'pubcomp', messageId });

        await waitFor(() => {
            expect(watch.messages).toHaveLength(1);
        });

        expect(watch.errors).toEqual([]);
    });
});
