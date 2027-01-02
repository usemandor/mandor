import { describe, expect, it } from 'vitest';

import type { Subscription } from '../../src/client/subscriptions-channel.js';
import { assertSubscribable, assertUnsubscribable } from '../../src/mqtt/mqtt-subscribe-rules.js';
import { sessionSaying } from '../support/mqtt-session.js';

const PLAIN = sessionSaying({});

function subscribing(destination: string, mqtt: Subscription['mqtt'] = {}, session = PLAIN) {
    return () => {
        assertSubscribable(session, { destination, mqtt: { qos: 0, ...mqtt } });
    };
}

describe('what may be subscribed to', () => {
    it.each(['a', 'a/+/b', 'a/#', '#', '+', '/', '$SYS/x', '$share/g/a/#'])(
        'takes the filter %s',
        (filter) => {
            expect(subscribing(filter)).not.toThrow();
        },
    );

    it.each(['', 'a/#/b', 'a+', 'a/b#', '\u0000', 'é'.repeat(32_768)])(
        'refuses a filter no broker takes (%#)',
        (filter) => {
            expect(subscribing(filter)).toThrow(expect.objectContaining({ reason: 'invalid' }));
            expect(() => {
                assertUnsubscribable(PLAIN, filter);
            }).toThrow(expect.objectContaining({ reason: 'invalid' }));
        },
    );

    it.each(['$share/g', '$share//a', '$share/g/', '$share/+/a', '$share/#'])(
        'refuses the shared subscription %s on MQTT 5, and takes it as a filter on 3.1.1',
        (filter) => {
            const older = sessionSaying(undefined, false);

            expect(subscribing(filter)).toThrow(expect.objectContaining({ reason: 'invalid' }));
            expect(() => {
                assertUnsubscribable(PLAIN, filter);
            }).toThrow(expect.objectContaining({ reason: 'invalid' }));
            expect(subscribing(filter, {}, older)).not.toThrow();
            expect(() => {
                assertUnsubscribable(older, filter);
            }).not.toThrow();
        },
    );

    it.each([0, -1, 1.5, 268_435_456])('refuses the identifier %d', (identifier) => {
        expect(subscribing('a', { identifier })).toThrow(
            expect.objectContaining({ reason: 'invalid' }),
        );
    });

    it('refuses No Local on a shared subscription', () => {
        expect(subscribing('$share/g/a', { noLocal: true })).toThrow(
            expect.objectContaining({ reason: 'invalid' }),
        );
    });

    it.each([
        [{ wildcardSubscriptionAvailable: false }, 'a/#', {}],
        [{ sharedSubscriptionAvailable: false }, '$share/g/a', {}],
        [{ subscriptionIdentifiersAvailable: false }, 'a', { identifier: 3 }],
        [{ maximumPacketSize: 6 }, 'abcdef', {}],
    ])('takes the word of a broker that says %o', (properties, filter, mqtt) => {
        expect(subscribing(filter, mqtt, sessionSaying(properties))).toThrow(
            expect.objectContaining({ reason: 'unsupported' }),
        );
    });

    it('refuses the options of MQTT 5 on 3.1.1, and an end past the packet limit', () => {
        expect(subscribing('a', { noLocal: false }, sessionSaying(undefined, false))).toThrow(
            expect.objectContaining({ reason: 'unsupported' }),
        );
        expect(() => {
            assertUnsubscribable(sessionSaying({ maximumPacketSize: 6 }), 'abcdef');
        }).toThrow(expect.objectContaining({ reason: 'unsupported' }));
    });
});
