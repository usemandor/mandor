import { failure, success } from '@mandor/ipc';
import { createConnection } from '@mandor/schema';
import { byPart } from '@mandor/ui/testing';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type {
    ActivityEntry,
    ConnectionMessage,
} from '../../../src/renderer/activity/activity-entry.js';
import { activityStore } from '../../../src/renderer/activity/activity-store.js';
import { ConnectionMessageRow } from '../../../src/renderer/activity/components/row/ConnectionMessageRow.js';
import { TimelineConnectionContext } from '../../../src/renderer/activity/connection-of-timeline.js';
import { cameThrough } from '../../../src/renderer/activity/lib/came-through.js';
import { answeredIn } from '../../../src/renderer/activity/lib/answered-in.js';
import { staleAcksDropped } from '../../../src/renderer/activity/lib/stale-acks-dropped.js';
import { coloredSubscriptionOf } from '../../../src/renderer/activity/lib/subscription-of-topic.js';
import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../src/renderer/features/connections/connections-store.js';
import { liveBrokerStore } from '../../../src/renderer/features/connections/live-broker-store.js';
import { messageEntryOf, statusEntryOf } from '../support/activity-entries.js';
import { AppProviders } from '../support/app-providers.js';

const ASKED: Partial<ConnectionMessage> = {
    ackDue: { mode: 'client-individual', refusable: true },
    eventId: 'm-1',
    properties: { subscriptionIds: [2] },
};

function held(record: Partial<ConnectionMessage>, id: string) {
    return messageEntryOf({ ...ASKED, ...record }, id);
}

function detailOf(entries: ActivityEntry[]): unknown[] {
    return entries.map((entry) =>
        entry.kind === 'connection-message'
            ? (entry.detail.answered ?? (entry.detail.ackDue === undefined ? 'none' : 'waits'))
            : entry.kind,
    );
}

function draw(record: Partial<ConnectionMessage>): void {
    render(
        <AppProviders>
            <TimelineConnectionContext value="plant">
                <ConnectionMessageRow entry={messageEntryOf(record)} />
            </TimelineConnectionContext>
        </AppProviders>,
    );
}

/** What the broker last said of the one subscription the message came through. */
function hear(outcome: 'subscribed' | 'unsubscribed' | 'unconfirmed', id = 2): void {
    const state = { destination: '/queue/a', filter: '/queue/a', outcome, id };

    liveBrokerStore
        .getState()
        .hear({ connectionId: 'plant', environmentId: null, records: [], subscriptions: [state] });
}

beforeEach(() => {
    connectionsStore.getState().reset();
    liveBrokerStore.getState().reset();
    activityStore.getState().reset();
    connectionsStore
        .getState()
        .upsertConnection(
            createConnection({ id: 'plant', name: 'Plant', transport: 'stomp', url: 'stomp://a' }),
        );
    connectionsStore.setState({ states: { plant: 'open' } });
    hear('subscribed');
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('a message that waits for the word of the person (AckActions, useAnswerOffered, acknowledge-message, broker-words)', () => {
    it('tells the broker to take it, naming the message and its subscription', async () => {
        const acknowledge = vi
            .spyOn(asyncBridge.ws, 'acknowledge')
            .mockResolvedValue(success({ confirmed: true }));

        draw(ASKED);
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Acknowledge' }));
            await Promise.resolve();
        });

        expect(acknowledge).toHaveBeenCalledExactlyOnceWith({
            connectionId: 'plant',
            messageId: 'm-1',
            subscription: 2,
            refuse: false,
        });
    });

    it('turns it down, and says what the broker refused (acknowledgeMessage)', async () => {
        vi.spyOn(asyncBridge.ws, 'acknowledge').mockResolvedValue(
            failure('stomp-ack-failed', 'gone'),
        );
        connectionsStore.getState().setConnectionError('plant', 'ws-keepalive-expired');

        draw(ASKED);
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
            await Promise.resolve();
        });

        // A line of its own: why the connection is not well stays as it was.
        expect(connectionsStore.getState().failure).toMatchObject({
            connectionId: 'plant',
            fault: { code: 'stomp-ack-failed' },
        });
        expect(connectionsStore.getState().faults).toMatchObject({
            plant: { code: 'ws-keepalive-expired' },
        });
    });

    it('offers no rejection where the protocol has none', () => {
        draw({ ...ASKED, ackDue: { mode: 'client', refusable: false } });

        expect(screen.getByRole('button', { name: 'Acknowledge' })).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Reject' })).toBeNull();
    });

    it.each([
        [
            'while the connection comes back',
            () => {
                connectionsStore.setState({ states: { plant: 'reconnecting' } });
            },
        ],
        [
            'once the subscription is switched off',
            () => {
                hear('unsubscribed');
            },
        ],
        [
            'once the subscription was asked for again',
            () => {
                hear('subscribed', 7);
            },
        ],
    ])('offers nothing %s', (_when, happen) => {
        happen();
        draw(ASKED);

        expect(screen.queryByRole('button', { name: 'Acknowledge' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Reject' })).toBeNull();
    });

    it('offers it on a subscription the broker never confirmed', () => {
        hear('unconfirmed');
        draw(ASKED);

        expect(screen.getByRole('button', { name: 'Acknowledge' })).toBeVisible();
    });

    it.each([
        ['acknowledged', true, 'ACK confirmed by the broker'],
        ['acknowledged', false, 'ACK sent, no answer from the broker'],
        ['rejected', true, 'NACK confirmed by the broker'],
        ['rejected', false, 'NACK sent, no answer from the broker'],
    ] as const)('says what was %s, receipt %s (brokerFactsOf)', (answered, confirmed, words) => {
        draw({ ...ASKED, answered, answerConfirmed: confirmed });

        expect(screen.queryByRole('button', { name: 'Acknowledge' })).toBeNull();
        expect(byPart('broker-facts').textContent).toBe(words);
    });

    it('says a receipt came in those words', () => {
        draw({ confirmation: 'confirmed', direction: 'out', receipt: true });

        expect(byPart('broker-facts').textContent).toBe('Confirmed by the broker');
    });
});

describe('what an answer covers (answeredIn)', () => {
    const first = held({}, 'a');
    const other = held({ properties: { subscriptionIds: [3] } }, 'b');
    const last = held({}, 'd');
    const entries = [first, other, held({}, 'c'), last];

    it('is the one message, each on its own', () => {
        expect(detailOf(answeredIn(entries, 'c', 'acknowledged', true))).toEqual([
            'waits',
            'waits',
            'acknowledged',
            'waits',
        ]);
    });

    it('is all its subscription brought before it, in client mode', () => {
        const client = { ackDue: { mode: 'client', refusable: true } } as const;
        const all = [first, other, held(client, 'c'), last];

        expect(detailOf(answeredIn(all, 'c', 'acknowledged', true))).toEqual([
            'acknowledged',
            'waits',
            'acknowledged',
            'waits',
        ]);
    });

    it('leaves a buffer without the message as it was', () => {
        expect(answeredIn(entries, 'z', 'rejected', true)).toBe(entries);
    });

    it('says on each one whether the broker confirmed it', () => {
        const answered = answeredIn(entries, 'c', 'acknowledged', false);

        expect(answered[2]).toMatchObject({ detail: { answerConfirmed: false } });
    });
});

describe('the answers a new line takes back (staleAcksDropped)', () => {
    it('drops what was asked before the last status and keeps what came after', () => {
        const entries = [held({}, 'a'), statusEntryOf(), held({}, 'b')];
        const dropped = staleAcksDropped(entries);

        expect(detailOf(dropped)).toEqual(['none', 'connection-status', 'waits']);
        expect(staleAcksDropped(dropped)).toBe(dropped);
    });
});

describe('what came in through a subscription (cameThrough)', () => {
    const pattern = { event: '/topic/a.b', subscribedTo: '/topic/a.*' };

    it('is what that subscription asked for, where the broker says which brought it', () => {
        expect(cameThrough('/topic/a.*', pattern)).toBe(true);
        expect(cameThrough('/topic/a.b', pattern)).toBe(false);
    });

    it('is matched as a topic filter where nothing says which', () => {
        expect(cameThrough('plant/#', { event: 'plant/a' })).toBe(true);
        expect(cameThrough('/topic/a', { event: '/topic/b' })).toBe(false);
        expect(cameThrough('/topic/a', {})).toBe(false);
    });

    it('takes the color of that line (coloredSubscriptionOf)', () => {
        const line = { destination: '/topic/a.*', enabled: true, color: 'green' } as const;
        const connection = createConnection({
            id: 'plant',
            name: 'Plant',
            transport: 'stomp',
            url: 'stomp://a',
        });

        expect(coloredSubscriptionOf({ ...connection, subscriptions: [line] }, pattern)).toBe(line);
    });
});
