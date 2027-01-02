import { describe, expect, it, vi } from 'vitest';

import type { ActivityRecord } from '../../src/activity/activity-record.js';
import type { AsyncClient } from '../../src/client/async-client.js';
import { SubscriptionError } from '../../src/client/subscription-error.js';
import type { SubscriptionsChannel } from '../../src/client/subscriptions-channel.js';
import { buildLiveConnection, type LiveConnection } from '../../src/manager/live-connection.js';
import { resumeLine } from '../../src/manager/resume-line.js';
import { oweSubscription } from '../../src/manager/subscription-book.js';
import { loseSubscriptions } from '../../src/manager/subscription-notes.js';
import { subscribe } from '../../src/manager/subscriptions.js';
import { waitFor } from '../support/wait-for.js';

function broker(sessionResumed = false) {
    return {
        sessionResumed,
        subscribe: vi.fn<SubscriptionsChannel['subscribe']>(() => Promise.resolve({})),
        unsubscribe: vi.fn<SubscriptionsChannel['unsubscribe']>(() => Promise.resolve()),
    };
}

/** An open line to that broker; none for a connection that subscribes to nothing. */
function lineTo(subscriptions: SubscriptionsChannel | undefined): AsyncClient {
    return {
        state: 'open',
        open: vi.fn(),
        send: vi.fn(),
        close: vi.fn(),
        dispose: vi.fn(),
        subscriptions,
    };
}

function held(channel: SubscriptionsChannel | undefined) {
    const records: ActivityRecord[] = [];
    const connection: LiveConnection = buildLiveConnection(
        { connectionId: 'broker', transport: 'websocket', url: 'ws://127.0.0.1:1' },
        {
            onState: vi.fn(),
            onMessage: vi.fn(),
            onSent: vi.fn(),
            onNotice: vi.fn(),
            onClosed: vi.fn(),
            onActivity: (_id, batch) => records.push(...batch),
        },
        { batchSize: 1, batchWindowMs: 1_000, bufferMax: 100 },
        { baseMs: 1, ceilingMs: 1, maxAttempts: 0 },
    );

    connection.client = lineTo(channel);

    return { connection, records };
}

function said(records: readonly ActivityRecord[]) {
    return records.map(({ event, subscription, resumed }) => ({ event, subscription, resumed }));
}

describe('what a line that opens asks for (resumeLine)', () => {
    it('asks for what the connection opened with, and says it plainly on the first line', async () => {
        const channel = broker();
        const { connection, records } = held(channel);

        oweSubscription(connection.subscriptions, { destination: 'a/b' });
        resumeLine(connection, false);
        await waitFor(() => {
            expect(records).toHaveLength(1);
        });

        expect(channel.subscribe).toHaveBeenCalledWith(
            { destination: 'a/b' },
            expect.any(Function),
        );
        expect(said(records)).toEqual([
            { event: 'a/b', subscription: 'subscribed', resumed: undefined },
        ]);
        expect(connection.subscriptions.held.get('a/b')?.owed).toBe(false);
        expect(connection.subscriptions.pending.size).toBe(0);
    });

    it('asks a broker that kept the session only for what is still owed, and says so', async () => {
        const channel = broker(true);
        const { connection, records } = held(channel);

        oweSubscription(connection.subscriptions, { destination: 'owed' });
        connection.subscriptions.held.set('kept', {
            subscription: { destination: 'kept' },
            confirmed: true,
            owed: false,
        });
        resumeLine(connection, true);
        await waitFor(() => {
            expect(records).toHaveLength(1);
        });

        expect(channel.subscribe).toHaveBeenCalledTimes(1);
        expect(said(records)).toEqual([
            { event: 'owed', subscription: 'subscribed', resumed: true },
        ]);
    });

    it('asks a broker that lost the session for everything, and ends nothing there', async () => {
        const channel = broker(false);
        const { connection, records } = held(channel);

        connection.subscriptions.held.set('kept', {
            subscription: { destination: 'kept' },
            confirmed: true,
            owed: false,
        });
        connection.subscriptions.ended.add('gone');
        resumeLine(connection, true);
        await waitFor(() => {
            expect(records).toHaveLength(1);
        });

        expect(channel.subscribe).toHaveBeenCalledWith(
            { destination: 'kept' },
            expect.any(Function),
        );
        expect(channel.unsubscribe).not.toHaveBeenCalled();
        expect(connection.subscriptions.ended.size).toBe(0);
    });

    it('drops a subscription the broker refuses and keeps owing one it did not answer', async () => {
        const channel = broker();
        const { connection, records } = held(channel);

        channel.subscribe.mockImplementation(({ destination }) =>
            Promise.reject(
                new SubscriptionError(destination === 'no' ? 'refused' : 'timeout', destination),
            ),
        );
        oweSubscription(connection.subscriptions, { destination: 'no' });
        oweSubscription(connection.subscriptions, { destination: 'late' });
        resumeLine(connection, false);
        await waitFor(() => {
            expect(records).toHaveLength(2);
        });

        expect(said(records).map(({ subscription }) => subscription)).toEqual([
            'refused',
            'unknown',
        ]);
        expect([...connection.subscriptions.held.keys()]).toEqual(['late']);
        expect(connection.subscriptions.held.get('late')?.owed).toBe(true);
    });

    it('takes a request turned down before it left as a refusal', async () => {
        const channel = broker();
        const { connection, records } = held(channel);

        channel.subscribe.mockRejectedValue(new SubscriptionError('unsupported', 'no wildcards'));
        oweSubscription(connection.subscriptions, { destination: 'a/#' });
        resumeLine(connection, false);
        await waitFor(() => {
            expect(records).toHaveLength(1);
        });

        expect(records[0]).toMatchObject({ subscription: 'refused', reason: 'no wildcards' });
        expect(connection.subscriptions.held.size).toBe(0);
    });

    it('sends a kept session the ends it never heard, until it answers', async () => {
        const channel = broker(true);
        const { connection, records } = held(channel);

        channel.unsubscribe.mockImplementation((destination) =>
            destination === 'silent'
                ? Promise.reject(new SubscriptionError('connection-lost', 'gone'))
                : Promise.resolve(),
        );
        connection.subscriptions.ended.add('done');
        connection.subscriptions.ended.add('silent');
        resumeLine(connection, true);
        await waitFor(() => {
            expect(records).toHaveLength(2);
        });

        expect(said(records)).toEqual(
            expect.arrayContaining([
                { event: 'done', subscription: 'unsubscribed', resumed: true },
                { event: 'silent', subscription: 'unknown', resumed: true },
            ]),
        );
        expect([...connection.subscriptions.ended]).toEqual(['silent']);
    });

    /** What the broker granted when the line opened is what a refused change has to give back. */
    it('counts a subscription granted by the line as one the broker took', async () => {
        const channel = broker();
        const { connection, records } = held(channel);

        oweSubscription(connection.subscriptions, { destination: 'a' });
        resumeLine(connection, false);
        await waitFor(() => {
            expect(records).toHaveLength(1);
        });
        channel.subscribe.mockRejectedValue(new SubscriptionError('refused', 'not that qos'));

        await expect(subscribe(connection, { destination: 'a', mqtt: { qos: 2 } })).rejects.toThrow(
            'not that qos',
        );

        expect(connection.subscriptions.held.get('a')?.subscription).toEqual({ destination: 'a' });
    });

    it('asks nothing of a connection that subscribes to nothing', () => {
        const { connection, records } = held(undefined);

        oweSubscription(connection.subscriptions, { destination: 'a' });
        resumeLine(connection, true);

        expect(connection.subscriptions.pending.size).toBe(0);
        expect(records).toEqual([]);
    });

    /** The answer and the drop can be read from the same piece of the line. */
    it('says nothing of an end whose answer was read as its line went', async () => {
        const channel = broker(true);
        const { connection, records } = held(channel);
        const answer = Promise.withResolvers<undefined>();

        channel.unsubscribe.mockReturnValue(answer.promise);
        connection.subscriptions.ended.add('done');
        resumeLine(connection, true);
        loseSubscriptions(connection);
        answer.resolve(undefined);
        await waitFor(() => {
            expect(connection.subscriptions.ended.size).toBe(0);
        });

        expect(said(records).map(({ subscription }) => subscription)).toEqual(['unknown']);
    });
});
