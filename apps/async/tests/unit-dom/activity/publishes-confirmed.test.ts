import { describe, expect, it } from 'vitest';

import type { ActivityEntry } from '../../../src/renderer/activity/activity-entry.js';
import { publishesConfirmed } from '../../../src/renderer/activity/lib/publishes-confirmed.js';
import { messageEntryOf } from '../support/activity-entries.js';

const SENT = messageEntryOf({ direction: 'out', id: 'ack-alpha-1', qos: 1 }, 'sent');

function replyOf(record: Parameters<typeof messageEntryOf>[0], id = 'reply'): ActivityEntry {
    return messageEntryOf({ data: '', replyTo: 'ack-alpha-1', ...record }, id);
}

function detailsAfter(...replies: ActivityEntry[]): unknown[] {
    return publishesConfirmed([SENT, ...replies]).map((entry) => entry.detail);
}

describe('what the broker answered to a publish (publishesConfirmed)', () => {
    it('says it on the line of the publish, in the place of the answer', () => {
        expect(detailsAfter(replyOf({}))).toEqual([
            expect.objectContaining({ confirmation: 'confirmed', direction: 'out' }),
        ]);
    });

    it('says why the broker turned it down', () => {
        expect(detailsAfter(replyOf({ reason: 'Not authorized', refused: true }))).toEqual([
            expect.objectContaining({ confirmation: 'refused', reason: 'Not authorized' }),
        ]);
    });

    it('calls the result unknown when the line was cut or no answer came in time', () => {
        for (const cut of [{ lost: true }, { timedOut: true }]) {
            expect(detailsAfter(replyOf(cut))).toEqual([
                expect.objectContaining({ confirmation: 'unknown' }),
            ]);
        }
    });

    it('takes a late answer over the unknown result', () => {
        const replies = [replyOf({ timedOut: true }, 'late'), replyOf({ lateReply: true })];

        expect(detailsAfter(...replies)).toEqual([
            expect.objectContaining({ confirmation: 'confirmed' }),
        ]);
    });

    it('leaves a list with no such answer as it was, an ack of another transport too', () => {
        const acked = [
            messageEntryOf({ direction: 'out', id: '4' }, 'emit'),
            messageEntryOf({ data: 'ok', replyTo: '4' }, 'ack'),
        ];
        const unanswered = [SENT, messageEntryOf({ direction: 'out', qos: 0 }, 'plain')];

        expect(publishesConfirmed(acked)).toBe(acked);
        expect(publishesConfirmed(unanswered)).toBe(unanswered);
    });
});
