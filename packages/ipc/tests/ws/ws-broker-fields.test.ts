import { z } from 'zod';
import { describe, expect, it } from 'vitest';

import { brokerFieldsShape } from '../../src/ws/ws-broker-fields.js';

const fields = z.strictObject(brokerFieldsShape);

describe('what a broker says of a frame', () => {
    it('crosses with the delivery of a publish and the outcome of a subscription', () => {
        const frame = {
            qos: 2,
            retain: true,
            dup: true,
            reasonCode: 135,
            reason: 'Not authorized',
            refused: true,
            subscription: 'refused',
            resumed: true,
            broker: { kind: 'disconnected', reasonCode: 142, reason: 'Session taken over' },
            properties: {
                contentType: 'application/json',
                userProperties: [['k', 'v']],
                headers: [['k', 'v']],
            },
            receipt: true,
            ackDue: { mode: 'client', refusable: false },
        };

        expect(fields.parse(frame)).toEqual(frame);
    });

    it('is nothing at all for a frame of a socket', () => {
        expect(fields.parse({})).toEqual({});
    });

    it.each([
        { qos: 3 },
        { subscription: 'lost' },
        { reasonCode: 'x' },
        { ackDue: { mode: 'auto' } },
    ])('rejects %j', (frame) => {
        expect(fields.safeParse(frame).success).toBe(false);
    });
});
