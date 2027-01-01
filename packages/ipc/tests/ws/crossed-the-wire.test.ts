import { describe, expect, it } from 'vitest';

import { crossedTheWire } from '../../src/ws/crossed-the-wire.js';
import type { ActivityRecord } from '../../src/ws/ws-activity.js';

const FRAME: ActivityRecord = { at: 1, data: '{}', direction: 'in' };

describe('a record of the timeline', () => {
    it('crossed the wire when it is a frame, an answer that came late included', () => {
        expect(crossedTheWire(FRAME)).toBe(true);
        expect(crossedTheWire({ ...FRAME, lateReply: true, replyTo: 'ack-1' })).toBe(true);
        expect(crossedTheWire({ ...FRAME, refused: true, replyTo: 'ack-1' })).toBe(true);
        expect(crossedTheWire({ ...FRAME, direction: 'out', sendId: 3 })).toBe(true);
        expect(
            crossedTheWire({ ...FRAME, grpc: { frame: 'message', callId: 'c1', method: 's.S/M' } }),
        ).toBe(true);
    });

    it.each<Partial<ActivityRecord>>([
        { replyTo: 'ack-1', timedOut: true },
        { replyTo: 'ack-1', lost: true },
        { direction: 'out', sendId: 3, unsent: true },
        { direction: 'out', graphql: { message: 'lost', operationId: 'op-1' } },
        { broker: { kind: 'disconnected', reason: 'Server busy', reasonCode: 137 } },
        { event: 'plant/#', subscription: 'subscribed' },
        { event: 'ERROR', refused: true },
        { grpc: { frame: 'start', callId: 'c1', method: 's.S/M' } },
        { grpc: { frame: 'end', callId: 'c1', method: 's.S/M' } },
    ])('did not when it is no message of either side: %o', (said) => {
        expect(crossedTheWire({ ...FRAME, ...said })).toBe(false);
    });
});
