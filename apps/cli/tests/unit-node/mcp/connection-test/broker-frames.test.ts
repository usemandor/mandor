import { describe, expect, it } from 'vitest';

import {
    isBrokerNote,
    publishIds,
    publishRefused,
    subscriptionsAnswered,
    subscriptionsStand,
} from '../../../../src/mcp/connection-test/broker-frames.js';
import type { FrameView } from '../../../../src/mcp/connection-test/frame-view.js';

function frame(fields: Partial<FrameView>): FrameView {
    return { direction: 'in', data: '', ms: 0, ...fields };
}

const GRANTED = frame({ subscription: 'subscribed', event: 'a/#' });

describe('what a broker puts on the frames of a test', () => {
    it('tells a note of the broker from a message', () => {
        expect(isBrokerNote(GRANTED)).toBe(true);
        expect(isBrokerNote(frame({ event: 'ERROR', refused: true }))).toBe(true);
        expect(isBrokerNote(frame({ event: 'a/b', qos: 0 }))).toBe(false);
        expect(isBrokerNote(frame({ refused: true, replyTo: '4' }))).toBe(false);
    });

    it('waits for one answer of each filter asked for', () => {
        expect(subscriptionsAnswered([GRANTED, GRANTED], 2)).toBe(false);
        expect(subscriptionsAnswered([GRANTED], 1)).toBe(true);
        expect(subscriptionsAnswered([], 0)).toBe(true);
    });

    it('does not count a filter refused, unknown or unanswered as standing', () => {
        const unknown = frame({ subscription: 'unknown', event: 'b' });

        expect(subscriptionsStand([GRANTED], 1)).toBe(true);
        expect(subscriptionsStand([GRANTED, unknown], 2)).toBe(false);
        expect(subscriptionsStand([GRANTED], 2)).toBe(false);
    });

    it('names the publishes a broker answers for, and what it refused', () => {
        const sent = frame({ direction: 'out', qos: 1, id: '4' });
        const emitted = frame({ direction: 'out', id: '5' });

        const headed = frame({ direction: 'out', properties: {}, id: '6' });

        expect([...publishIds([sent, emitted, headed])]).toEqual(['4', '6']);
        expect(publishRefused([sent])).toBe(false);
        expect(publishRefused([frame({ replyTo: '4', refused: true })])).toBe(true);
    });
});
