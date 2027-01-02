import { describe, expect, it } from 'vitest';

import { subscriptionEntrySchema } from '../../src/connection/subscription-entry.js';

describe('subscriptionEntrySchema', () => {
    it('keeps the filter, its color and what MQTT takes to subscribe', () => {
        const entry = {
            destination: 'sensors/+/temp',
            enabled: false,
            color: 'green',
            mqtt: { qos: 2, noLocal: true, retainAsPublished: true, retainHandling: 1 },
        };

        expect(subscriptionEntrySchema.parse(entry)).toEqual(entry);
    });

    it('keeps when a STOMP broker counts a message as taken, and its headers', () => {
        const entry = {
            destination: '/queue/orders',
            enabled: true,
            stomp: {
                ack: 'client-individual',
                headers: [{ enabled: true, key: 'selector', value: 'kind = 1' }],
            },
        };

        expect(subscriptionEntrySchema.parse(entry)).toEqual(entry);
    });

    it('asks for a subscription nobody switched off', () => {
        expect(subscriptionEntrySchema.parse({ destination: 'a' })).toEqual({
            destination: 'a',
            enabled: true,
        });
    });

    it.each([
        { destination: ' ' },
        { destination: 'a', color: 'pink' },
        { destination: 'a', mqtt: { qos: 3 } },
        { destination: 'a', stomp: { ack: 'later' } },
    ])('refuses %j', (entry) => {
        expect(subscriptionEntrySchema.safeParse(entry).success).toBe(false);
    });
});
