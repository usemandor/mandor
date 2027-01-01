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
import { addressCovers } from '../../../src/renderer/activity/lib/address-covers.js';
import { answeredIn } from '../../../src/renderer/activity/lib/answered-in.js';
import { staleAcksDropped } from '../../../src/renderer/activity/lib/stale-acks-dropped.js';
import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../src/renderer/features/connections/connections-store.js';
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

beforeEach(() => {
    connectionsStore.getState().reset();
    activityStore.getState().reset();
    connectionsStore
        .getState()
        .upsertConnection(
            createConnection({ id: 'plant', name: 'Plant', transport: 'stomp', url: 'stomp://a' }),
        );
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('a message that waits for the word of the person (AckActions)', () => {
    it('tells the broker to take it, naming the message and its subscription', async () => {
        const acknowledge = vi.spyOn(asyncBridge.ws, 'acknowledge').mockResolvedValue(success({}));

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

        draw(ASKED);
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
            await Promise.resolve();
        });

        expect(connectionsStore.getState().faults).toMatchObject({
            plant: { code: 'stomp-ack-failed' },
        });
    });

    it('offers no rejection where the protocol has none', () => {
        draw({ ...ASKED, ackDue: { mode: 'client', refusable: false } });

        expect(screen.getByRole('button', { name: 'Acknowledge' })).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Reject' })).toBeNull();
    });

    it('says what was done in place of the buttons (brokerFactsOf)', () => {
        draw({ ...ASKED, answered: 'rejected' });

        expect(screen.queryByRole('button', { name: 'Acknowledge' })).toBeNull();
        expect(byPart('broker-facts').textContent).toBe('Rejected');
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
        expect(detailOf(answeredIn(entries, 'c', 'acknowledged'))).toEqual([
            'waits',
            'waits',
            'acknowledged',
            'waits',
        ]);
    });

    it('is all its subscription brought before it, in client mode', () => {
        const client = { ackDue: { mode: 'client', refusable: true } } as const;
        const all = [first, other, held(client, 'c'), last];

        expect(detailOf(answeredIn(all, 'c', 'acknowledged'))).toEqual([
            'acknowledged',
            'waits',
            'acknowledged',
            'waits',
        ]);
    });

    it('leaves a buffer without the message as it was', () => {
        expect(answeredIn(entries, 'z', 'rejected')).toBe(entries);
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

describe('what came in through a subscription (addressCovers)', () => {
    it('is a pattern for MQTT and one address for STOMP', () => {
        expect(addressCovers('plant/#', 'plant/a')).toBe(true);
        expect(addressCovers('/topic/#', '/topic/a', true)).toBe(false);
        expect(addressCovers('/topic/a', '/topic/a', true)).toBe(true);
        expect(addressCovers('/topic/a', undefined, true)).toBe(false);
    });
});
