import { createConnection } from '@mandor/schema';
import { allByPart, byPart } from '@mandor/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ConnectionMessage } from '../../../src/renderer/activity/activity-entry.js';
import { ConnectionMessageDetail } from '../../../src/renderer/activity/components/dock/ConnectionMessageDetail.js';
import { ConnectionMessageRow } from '../../../src/renderer/activity/components/row/ConnectionMessageRow.js';
import { TimelineConnectionContext } from '../../../src/renderer/activity/connection-of-timeline.js';
import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../src/renderer/features/connections/connections-store.js';
import { liveBrokerStore } from '../../../src/renderer/features/connections/live-broker-store.js';
import { messageEntryOf } from '../support/activity-entries.js';
import { AppProviders } from '../support/app-providers.js';

function draw(record: Partial<ConnectionMessage>): void {
    render(
        <AppProviders>
            <TimelineConnectionContext value="plant">
                <ConnectionMessageRow entry={messageEntryOf(record)} />
            </TimelineConnectionContext>
        </AppProviders>,
    );
}

const PLANT = createConnection({
    id: 'plant',
    name: 'Plant',
    transport: 'mqtt',
    url: 'mqtt://127.0.0.1:1883',
});

beforeEach(() => {
    const store = connectionsStore.getState();
    const connection = PLANT;

    store.reset();
    store.upsertConnection({
        ...connection,
        subscriptions: [{ destination: 'a/#', enabled: true, color: 'green' }],
    });
    store.setHomes('events', [connection]);
});

describe('a message of a broker on the timeline', () => {
    it('says its QoS, that it was retained and that it is a redelivery (BrokerFacts)', () => {
        draw({ dup: true, event: 'a/b', namedInRow: true, qos: 1, retain: true });

        expect(byPart('broker-facts').textContent).toBe('QoS 1 · Retained · Redelivered');
    });

    it('says what the broker confirmed of a publish, never that it was delivered', () => {
        draw({ confirmation: 'unknown', direction: 'out', qos: 1 });

        expect(byPart('broker-facts').textContent).toBe('QoS 1 · Unknown result');
        expect(screen.queryByText(/delivered/iu)).toBeNull();
    });

    it('adds nothing to a frame of another transport', () => {
        draw({});

        expect(allByPart('broker-facts')).toHaveLength(0);
    });

    it('draws the topic in the color of the subscription it came through (useTopicInk)', () => {
        draw({ event: 'a/b', namedInRow: true });

        expect(byPart('activity-event-name')).toHaveClass('text-text-method-get');
    });
});

describe('the color of a subscription written with a variable (coloredSubscriptionOf)', () => {
    const WRITTEN = 'sensors/{{site}}/#';

    function grant(): void {
        connectionsStore.getState().upsertConnection({
            ...PLANT,
            subscriptions: [{ destination: WRITTEN, enabled: true, color: 'green' }],
        });
        liveBrokerStore.getState().reset();
        liveBrokerStore.getState().hear({
            connectionId: 'plant',
            environmentId: null,
            records: [],
            subscriptions: [
                { destination: WRITTEN, filter: 'sensors/north/#', outcome: 'subscribed' },
            ],
        });
    }

    it('paints what arrived through the filter as it was resolved', () => {
        grant();
        draw({ event: 'sensors/north/t', namedInRow: true });

        expect(byPart('activity-event-name')).toHaveClass('text-text-method-get');
    });

    it('still paints it once the socket is gone', () => {
        grant();
        liveBrokerStore.getState().forgetSubscriptions('plant');
        draw({ event: 'sensors/north/t', namedInRow: true });

        expect(byPart('activity-event-name')).toHaveClass('text-text-method-get');
    });
});

describe('what a broker tells that is no message (BrokerNoteRow)', () => {
    it('says what became of a subscription and why', () => {
        draw({ data: '', event: 'secret/#', reason: 'Not authorized', subscription: 'refused' });

        expect(byPart('activity-preview').textContent).toBe('Refused · secret/# · Not authorized');
    });

    it('says how the broker took the connection', () => {
        draw({
            broker: {
                clientId: 'auto-1',
                keepaliveSeconds: 60,
                kind: 'connected',
                sessionPresent: false,
            },
            data: '',
        });

        expect(byPart('activity-preview').textContent).toBe(
            'Broker connected · Client id auto-1 · New session · Keepalive 60 s',
        );
    });

    it('says why the broker closed, and shows no payload in the panel of detail', () => {
        const entry = messageEntryOf({
            broker: { kind: 'disconnected', reason: 'Session taken over', reasonCode: 142 },
            data: '',
        });

        render(
            <AppProviders>
                <ConnectionMessageDetail entry={entry} />
            </AppProviders>,
        );

        expect(screen.getByText(/Session taken over \(142\)/u)).toBeVisible();
        expect(screen.queryByRole('textbox')).toBeNull();
    });
});

describe('a retained message that arrived (RetainedMenu, clearRetained)', () => {
    it('offers to clear it: an empty retained publish to the topic as the broker named it', () => {
        const send = vi.spyOn(asyncBridge.ws, 'send');

        draw({ event: 'a/{{token}}', namedInRow: true, retain: true });
        fireEvent.contextMenu(byPart('activity-row'));
        fireEvent.click(screen.getByRole('menuitem', { name: 'Clear retained' }));

        return vi.waitFor(() => {
            expect(send).toHaveBeenCalledWith(
                expect.objectContaining({
                    connectionId: 'plant',
                    delivery: { qos: 1, retain: true },
                    event: 'a/{{token}}',
                    literalEvent: true,
                    template: '',
                    workspaceId: 'events',
                }),
            );
        });
    });

    it('has no menu on a message the broker does not keep', () => {
        draw({ event: 'a/b' });
        fireEvent.contextMenu(byPart('activity-row'));

        expect(screen.queryByRole('menuitem')).toBeNull();
    });
});
