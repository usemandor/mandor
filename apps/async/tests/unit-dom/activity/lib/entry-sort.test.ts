import { describe, expect, it } from 'vitest';

import { entrySortOf, messageSortOf } from '../../../../src/renderer/activity/lib/entry-sort.js';
import {
    faultEntryOf,
    messageEntryOf,
    scriptEntryOf,
    statusEntryOf,
} from '../../support/activity-entries.js';

describe('what an entry of the activity is', () => {
    it('reads a frame by the way it went', () => {
        expect(entrySortOf(messageEntryOf())).toBe('received');
        expect(entrySortOf(messageEntryOf({ direction: 'out' }))).toBe('sent');
    });

    it('reads an answer to something sent as its reply, and a wait that ran out apart', () => {
        expect(entrySortOf(messageEntryOf({ replyTo: 'ack-1' }))).toBe('reply');
        expect(entrySortOf(messageEntryOf({ replyTo: 'ack-1', timedOut: true }))).toBe(
            'unanswered',
        );
    });

    /** The line the app writes for a lost operation never crossed the wire. */
    it('reads an operation the socket dropped under as ended, on neither side', () => {
        const lost = messageEntryOf({
            direction: 'out',
            graphql: { message: 'lost', operationId: 'op-1' },
        });

        expect(messageSortOf(lost.detail)).toBe('ended');
    });

    it.each([
        ['a publish', { confirmation: 'refused', direction: 'out', qos: 1 }],
        ['a subscription', { subscription: 'refused' }],
        ['the end of a subscription', { subscription: 'unsubscribe-refused' }],
        ['whatever an ERROR of STOMP answers', { event: 'ERROR', refused: true }],
    ] as const)('reads %s the broker turned down as refused', (_what, record) => {
        expect(entrySortOf(messageEntryOf(record))).toBe('refused');
    });

    it('reads what the broker took as it was', () => {
        const taken = messageEntryOf({ confirmation: 'confirmed', direction: 'out', qos: 1 });

        expect(entrySortOf(taken)).toBe('sent');
        expect(entrySortOf(messageEntryOf({ subscription: 'subscribed' }))).toBe('subscription');
    });

    it('reads a broker that lets the connection go apart from one that took it', () => {
        const took = { kind: 'connected', keepaliveSeconds: 30, sessionPresent: false } as const;
        const left = { kind: 'disconnected', reason: 'Server busy', reasonCode: 137 } as const;

        expect(entrySortOf(messageEntryOf({ broker: took }))).toBe('broker');
        expect(entrySortOf(messageEntryOf({ broker: left }))).toBe('broker-left');
    });

    it('reads what happened to the connection and what its scripts said', () => {
        expect(entrySortOf(statusEntryOf('connected'))).toBe('connected');
        expect(entrySortOf(statusEntryOf('disconnected'))).toBe('disconnected');
        expect(entrySortOf(faultEntryOf())).toBe('fault');
        expect(entrySortOf(scriptEntryOf())).toBe('script');
        expect(entrySortOf(scriptEntryOf({ error: { errorName: 'Error', message: 'x' } }))).toBe(
            'broken-script',
        );
    });
});
