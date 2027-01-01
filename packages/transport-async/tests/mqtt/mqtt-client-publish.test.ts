import type { Packet } from 'mqtt-packet';
import { afterEach, describe, expect, it } from 'vitest';

import type { MqttVersion } from '../../src/mqtt/mqtt-settings.js';
import { startBroker } from '../support/mqtt-broker.js';
import {
    asking,
    closeAll,
    closers,
    connected,
    holding,
    publishesOf,
} from '../support/mqtt-publishing.js';
import { packetOf, watchMqtt } from '../support/mqtt-watch.js';
import { startStallingRelay } from '../support/stalling-relay.js';
import { waitFor } from '../support/wait-for.js';

const VERSIONS: readonly MqttVersion[] = ['3.1.1', '5'];

afterEach(closeAll);

describe.each(VERSIONS)('publishing with MQTT %s', (version) => {
    it('writes the topic, the QoS and the retain flag', async () => {
        const { watch, peer } = await connected(version);

        watch.client.send('on', { event: 'lamp/1', delivery: { qos: 1, retain: true } });

        expect(await packetOf(peer, 'publish')).toMatchObject({
            topic: 'lamp/1',
            qos: 1,
            retain: true,
            dup: false,
        });
    });

    it('sends bytes as they are, at QoS 0 and not retained unless told', async () => {
        const { watch, peer } = await connected(version);

        watch.client.send(new Uint8Array([0, 255, 1]), { event: 'raw' });

        const publish = await packetOf(peer, 'publish');

        expect(publish).toMatchObject({ topic: 'raw', qos: 0, retain: false });
        expect([...Buffer.from(publish.payload)]).toEqual([0, 255, 1]);
    });

    it('refuses a publish that names no topic', async () => {
        const { watch } = await connected(version);

        expect(() => {
            watch.client.send('x');
        }).toThrow(expect.objectContaining({ reason: 'topic' }));
    });

    it('promises nothing of a message of QoS 0', async () => {
        const { watch, peer } = await connected(version);

        watch.client.send('x', { event: 'a' });
        await packetOf(peer, 'publish');
        peer()?.send({ cmd: 'publish', topic: 'marker', payload: 'm', qos: 0 } as Packet);
        await waitFor(() => {
            expect(watch.messages).toHaveLength(1);
        });

        expect(watch.messages[0]).toMatchObject({ event: 'marker' });
    });

    it('is delivered at QoS 1 only once the PUBACK arrives', async () => {
        const { watch, peer } = await connected(version, { behaviour: holding });

        watch.client.send('x', asking(1));

        const { messageId = 0 } = await packetOf(peer, 'publish');

        expect(watch.messages).toEqual([]);

        peer()?.send({ cmd: 'puback', messageId, reasonCode: 0 });

        await waitFor(() => {
            expect(watch.messages).toEqual([
                { kind: 'text', data: '', event: 'jobs', replyTo: 'ack-1' },
            ]);
        });
    });

    it('is delivered at QoS 2 only once the PUBCOMP arrives', async () => {
        let complete = (): void => undefined;
        const { watch, peer } = await connected(version, {
            behaviour: (packet, from) => {
                if (packet.cmd !== 'pubrel') {
                    return undefined;
                }

                complete = () => {
                    from.send({ cmd: 'pubcomp', messageId: packet.messageId ?? 0 });
                };

                return true;
            },
        });

        watch.client.send('x', asking(2));
        await packetOf(peer, 'pubrel');

        expect(watch.messages).toEqual([]);

        complete();

        await waitFor(() => {
            expect(watch.messages).toEqual([
                { kind: 'text', data: '', event: 'jobs', replyTo: 'ack-1' },
            ]);
        });
    });

    it('says nothing of the answer to a publish nobody waits on', async () => {
        const { watch, peer } = await connected(version);

        watch.client.send('x', { event: 'a', delivery: { qos: 1 } });
        watch.client.send('y', asking(1));

        await waitFor(() => {
            expect(watch.messages).toHaveLength(1);
        });

        expect(watch.messages[0]?.replyTo).toBe('ack-1');
        expect(publishesOf(peer())).toEqual(['x', 'y']);
    });

    it.each(['', 'a/+', 'a/#', 'a\0b', 'x'.repeat(65_536)])(
        'writes nothing to the topic %j',
        async (event) => {
            const { watch, peer } = await connected(version);

            expect(() => {
                watch.client.send('x', { event });
            }).toThrow(expect.objectContaining({ reason: 'topic' }));

            watch.client.send('marker', { event: 'a' });
            await waitFor(() => {
                expect(publishesOf(peer())).toEqual(['marker']);
            });
        },
    );

    it('says the sends the socket never took', async () => {
        const server = await startBroker();
        const relay = await startStallingRelay(server.url);
        const watch = watchMqtt(relay.url, { mqtt: { version } });
        const unsent: string[] = [];

        closers.push(
            () => server.close(),
            () => relay.close(),
            () => {
                watch.client.dispose();
            },
        );
        watch.client.open();
        await watch.opened;
        watch.client.send('first', {
            event: 'a',
            unsent: () => {
                unsent.push('first');
            },
        });
        await waitFor(() => {
            expect(publishesOf(server.peers[0])).toEqual(['first']);
        });
        relay.stall();

        // More than the two systems between the ends keep for a line nobody reads.
        watch.client.send('h'.repeat(16 * 1024 * 1024), { event: 'a' });
        await new Promise((resolve) => {
            setImmediate(resolve);
        });
        watch.client.send('last', {
            event: 'a',
            unsent: () => {
                unsent.push('last');
            },
        });
        relay.cut();
        await watch.closed;

        expect(unsent).toEqual(['last']);
    });

    it('sends nothing on a connection that is not open', async () => {
        const { watch } = await connected(version);

        watch.client.close();

        expect(() => {
            watch.client.send('x', { event: 'a' });
        }).toThrow(expect.objectContaining({ name: 'WsClientError' }));
    });
});
