import { describe, expect, it } from 'vitest';

import { assertPublishable, publicationOf } from '../../src/mqtt/mqtt-publication.js';
import type { MqttSession } from '../../src/mqtt/mqtt-session.js';
import { MqttUnsendableError } from '../../src/mqtt/mqtt-unsendable-error.js';
import type { MqttUnsendableReason } from '../../src/mqtt/mqtt-unsendable-reason.js';
import { sessionSaying } from '../support/mqtt-session.js';

function refusalFor(session: MqttSession, topic: string, unanswered = 0): unknown {
    try {
        assertPublishable(session, publicationOf(topic, 'x', { qos: 1, retain: true }), unanswered);

        return undefined;
    } catch (error) {
        return error;
    }
}

describe('what may be published', () => {
    it('is QoS 0, not kept and with no properties unless said', () => {
        expect(publicationOf('a', 'é')).toEqual({
            topic: 'a',
            payload: Buffer.from('é'),
            qos: 0,
            retain: false,
            properties: {},
        });
    });

    it.each<[MqttUnsendableReason, object, string, number]>([
        ['topic', {}, '', 0],
        ['topic', {}, 'a/+', 0],
        ['topic', {}, 'é'.repeat(32_768), 0],
        ['qos', { maximumQoS: 0 }, 'a', 0],
        ['retain', { retainAvailable: false }, 'a', 0],
        ['packet-size', { maximumPacketSize: 4 }, 'a', 0],
        ['receive-maximum', { receiveMaximum: 2 }, 'a', 2],
        ['receive-maximum', {}, 'a', 65_535],
    ])('refuses by %s before any of it leaves', (reason, properties, topic, unanswered) => {
        const refusal = refusalFor(sessionSaying(properties), topic, unanswered);

        expect(refusal).toBeInstanceOf(MqttUnsendableError);
        expect(refusal).toMatchObject({ reason });
    });

    it('lets through what the broker does not forbid', () => {
        expect(refusalFor(sessionSaying(undefined), 'a')).toBeUndefined();
    });
});
