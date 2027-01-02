import { describe, expect, it } from 'vitest';

import type { ActivityRecord } from '../../src/activity/activity-record.js';
import { SubscriptionError } from '../../src/client/subscription-error.js';
import type { SubscriptionFailure } from '../../src/client/subscription-failure.js';
import { emptySubscriptionBook } from '../../src/manager/subscription-book.js';
import {
    loseSubscriptions,
    noteFailure,
    noteGranted,
    noteUnsubscribed,
} from '../../src/manager/subscription-notes.js';

function timeline() {
    const records: ActivityRecord[] = [];
    const batcher = {
        record: (record: ActivityRecord) => {
            records.push(record);
        },
    };

    return { records, batcher, subscriptions: emptySubscriptionBook() };
}

describe('what the timeline says of a subscription', () => {
    it('names the destination, what came of it and whether it was asked again', () => {
        const connection = timeline();
        const reason: SubscriptionFailure = 'refused';

        noteGranted(connection, { destination: 'a', resumed: true }, {});
        noteUnsubscribed(connection, { destination: 'a' });
        noteFailure(
            connection,
            { destination: 'b' },
            'refused',
            new SubscriptionError(reason, 'Not authorized', 135),
        );

        expect(connection.records).toMatchObject([
            { event: 'a', subscription: 'subscribed', resumed: true },
            { event: 'a', subscription: 'unsubscribed' },
            { event: 'b', subscription: 'refused', reason: 'Not authorized', reasonCode: 135 },
        ]);
        expect(connection.records[0]).not.toHaveProperty('qos');
        expect(connection.records[1]).not.toHaveProperty('resumed');
    });

    it('says each request the line left unanswered, once', () => {
        const connection = timeline();

        connection.subscriptions.pending.add({ destination: 'a' });
        loseSubscriptions(connection);
        loseSubscriptions(connection);

        expect(connection.records).toMatchObject([{ event: 'a', subscription: 'unknown' }]);
        expect(connection.records[0]).not.toHaveProperty('reasonCode');
        expect(connection.records[0]).not.toHaveProperty('reason');
    });

    it('gives the last words of the server as the reason, and none of the app', () => {
        const connection = timeline();

        connection.subscriptions.pending.add({ destination: 'a' });
        loseSubscriptions(connection, 'not_found');
        noteFailure(
            connection,
            { destination: 'b' },
            'unknown',
            new SubscriptionError('timeout', 'the broker did not answer in time'),
        );

        expect(connection.records[0]).toMatchObject({ event: 'a', reason: 'not_found' });
        expect(connection.records[1]).toMatchObject({ event: 'b', subscription: 'unknown' });
        expect(connection.records[1]).not.toHaveProperty('reason');
    });
});
