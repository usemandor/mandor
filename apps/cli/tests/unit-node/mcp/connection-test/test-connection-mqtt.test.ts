// The tool of `test-connection-tool.ts` over MQTT: it asks for the topic filters, publishes,
// waits by topic, judges contracts and says what the broker refused.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    type Behaviour,
    type Broker,
    startBroker,
} from '../../../../../../packages/transport-async/tests/support/mqtt-broker.js';
import {
    type ConnectionFixture,
    startConnectionFixture,
} from '../../support/connection-fixture.js';

const NOT_AUTHORIZED = 0x87;

/** Refuses what hangs under `closed/`, by hanging up on a publish, and gives back any other. */
const ECHO: Behaviour = (packet, peer) => {
    if (packet.cmd === 'subscribe' && packet.subscriptions[0]?.topic.startsWith('closed/')) {
        const messageId = packet.messageId ?? 0;

        peer.send({ cmd: 'suback', messageId, granted: [NOT_AUTHORIZED] });

        return true;
    }

    if (packet.cmd === 'publish') {
        const { topic, payload } = packet;

        if (topic.startsWith('closed/')) {
            peer.hangUp();

            return true;
        }

        peer.send({ cmd: 'publish', topic, payload, qos: 0, retain: false, dup: false });
    }

    return false;
};

const READING = '{"type":"object","properties":{"celsius":{"type":"number"}}}';

let fixture: ConnectionFixture;
let broker: Broker;

beforeEach(async () => {
    fixture = await startConnectionFixture();
    broker = await startBroker({ behaviour: ECHO });
});

afterEach(async () => {
    await fixture.stop();
    await broker.close();
});

/** A connection to the broker of the test, asking for these filters. */
async function connected(...filters: string[]): Promise<void> {
    await fixture.connection('home', {
        transport: 'mqtt',
        url: broker.url,
        subscriptions: filters.map((destination) => ({ destination, enabled: true })),
    });
}

describe('a test of an MQTT connection', () => {
    it('asks for its filters, publishes, waits by topic and judges the contract', async () => {
        await connected('room/+');
        await fixture.saved('reading', 'mqtt', {
            topic: 'room/attic',
            payload: '{}',
            payloadType: 'json',
            schema: READING,
            direction: 'incoming',
        });
        const id = await fixture.saved('publish', 'mqtt', {
            topic: 'room/attic',
            payload: '{"celsius":"hot"}',
            payloadType: 'json',
            schema: '',
            qos: 1,
        });
        const report = await fixture.test({
            id: 'chat/home',
            send: [id],
            waitFor: { event: 'room/#' },
        });

        expect(report).toMatchObject({ opened: true, ended: 'condition', passed: true });
        expect(
            report.frames.map(({ direction, subscription, qos, contract }) => [
                direction,
                subscription,
                qos,
                contract?.result,
            ]),
        ).toContainEqual(['in', undefined, 0, 'differs']);
        expect(report.frames).toContainEqual(
            expect.objectContaining({ subscription: 'subscribed', event: 'room/+' }),
        );
    });

    /** What the broker says of the connection and of its filters is no message of the 100. */
    it('has room for the 100 messages it waits for behind the notes of the broker', async () => {
        const flooding = await startBroker({
            behaviour: (packet, peer) => {
                if (packet.cmd !== 'subscribe') {
                    return false;
                }

                peer.send({ cmd: 'suback', messageId: packet.messageId ?? 0, granted: [0] });

                for (let index = 0; index < 150; index += 1) {
                    const payload = String(index);

                    peer.send({
                        cmd: 'publish',
                        topic: 'room/attic',
                        payload,
                        qos: 0,
                        retain: false,
                        dup: false,
                    });
                }

                return true;
            },
        });

        await fixture.connection('busy', {
            transport: 'mqtt',
            url: flooding.url,
            subscriptions: [{ destination: 'room/+', enabled: true }],
        });

        const report = await fixture.test({ id: 'chat/busy', waitFor: { messages: 100 } });
        const messages = report.frames.filter(({ event }) => event === 'room/attic');

        expect(report).toMatchObject({ ended: 'condition', passed: true });
        expect(messages).toHaveLength(100);
        expect(report.frames.length).toBeGreaterThan(messages.length);
        await flooding.close();
    });

    it('fails a test whose filter the broker refused', async () => {
        await connected('closed/#');

        const report = await fixture.test({ id: 'chat/home' });

        expect(report).toMatchObject({ opened: true, passed: false, failure: 'subscribe' });
        expect(report.frames).toContainEqual(
            expect.objectContaining({ subscription: 'refused', event: 'closed/#' }),
        );
    });

    it('does not wait for an answer a publish at QoS 0 never has', async () => {
        await connected();
        const id = await fixture.saved('publish', 'mqtt', {
            topic: 'room/attic',
            payload: 'on',
            payloadType: 'text',
            schema: '',
        });
        const report = await fixture.test({ id: 'chat/home', send: [id] });

        expect(report).toMatchObject({ ended: 'settled', passed: true });
    });

    /** What a broker does with a publish it does not allow and has no way to refuse. */
    it('does not pass when the broker hangs up on a publish nobody confirms', async () => {
        await connected();
        const id = await fixture.saved('publish', 'mqtt', {
            topic: 'closed/attic',
            payload: 'on',
            payloadType: 'text',
            schema: '',
        });
        const report = await fixture.test({ id: 'chat/home', send: [id] });

        expect(report).toMatchObject({ ended: 'closed', passed: false, failure: 'closed' });
    });

    it('says that a topic with a wildcard did not leave', async () => {
        await connected();
        const id = await fixture.saved('publish', 'mqtt', {
            topic: 'room/+',
            payload: 'on',
            payloadType: 'text',
            schema: '',
        });
        const report = await fixture.test({ id: 'chat/home', send: [id] });

        expect(report.failure).toBe('send');
        expect(report.sent[0]?.error).toContain('names one place');
    });
});
