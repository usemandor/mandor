import { createConnection, type Connection } from '@mandor/schema';
import { allByPart, byPart } from '@mandor/ui/testing';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { activityStore } from '../../../src/renderer/activity/activity-store.js';
import { LiveSubscriptions } from '../../../src/renderer/activity/components/panel/LiveSubscriptions.js';
import { selectNarrowingFor } from '../../../src/renderer/activity/select-narrowing-for.js';
import { connectionsStore } from '../../../src/renderer/features/connections/connections-store.js';
import { liveBrokerStore } from '../../../src/renderer/features/connections/live-broker-store.js';
import { AppProviders } from '../support/app-providers.js';

const RESOURCE = 'connection://events/plant';

function plant(changes: Partial<Connection> = {}): void {
    const connection = createConnection({
        id: 'plant',
        name: 'Plant',
        transport: 'mqtt',
        url: 'mqtt://127.0.0.1:1883',
    });
    const store = connectionsStore.getState();

    store.upsertConnection({ ...connection, ...changes });
    store.setHomes('events', [connection]);
}

function draw(): void {
    render(
        <AppProviders>
            <LiveSubscriptions connectionId="plant" resource={RESOURCE} />
        </AppProviders>,
    );
}

function rows(): string[] {
    return allByPart('live-subscription').map((row) => row.textContent);
}

beforeEach(() => {
    connectionsStore.getState().reset();
    liveBrokerStore.getState().reset();
    activityStore.getState().reset();
});

describe('the subscriptions of a broker connection over its timeline (LiveSubscription)', () => {
    it('says of each filter whether it is asked, granted or refused', () => {
        plant({
            subscriptions: [
                { destination: 'a/#', enabled: true },
                { destination: 'b', enabled: true },
                { destination: 'c', enabled: true },
                { destination: 'off', enabled: false },
            ],
        });
        act(() => {
            connectionsStore.getState().setConnectionState('plant', 'open');
        });
        liveBrokerStore.getState().hear({
            connectionId: 'plant',
            environmentId: null,
            records: [],
            subscriptions: [
                { destination: 'a/#', filter: 'a/#', outcome: 'subscribed', qos: 1 },
                { destination: 'b', filter: 'b', outcome: 'refused', reason: 'Not authorized' },
            ],
        });
        draw();

        expect(rows()).toEqual(['a/#QoS 1', 'bRefused: Not authorized', 'cAsked', 'off']);
    });

    it('holds the timeline to the filter pressed, and lets it go on a second press', () => {
        plant({ subscriptions: [{ destination: 'a/#', enabled: true }] });
        draw();

        const filter = screen.getByRole('button', { name: 'a/#' });
        const held = () => selectNarrowingFor(RESOURCE)(activityStore.getState()).topicFilter;

        fireEvent.click(filter);
        expect(held()).toBe('a/#');
        expect(filter).toHaveAttribute('aria-pressed', 'true');

        fireEvent.click(filter);
        expect(held()).toBeUndefined();
    });

    it('switches one off and saves it (switchSubscription)', () => {
        plant({ subscriptions: [{ destination: 'a/#', enabled: true }] });
        draw();
        fireEvent.click(screen.getByRole('checkbox', { name: 'Subscribe to a/#' }));

        expect(connectionsStore.getState().connections[0]?.subscriptions).toEqual([
            { destination: 'a/#', enabled: false },
        ]);
    });

    it('switches only the line pressed of two with one filter (switchSubscription)', () => {
        const twice = { destination: 'a/#', enabled: true };

        plant({ subscriptions: [twice, { ...twice }] });
        draw();

        for (const second of screen
            .getAllByRole('checkbox', { name: 'Subscribe to a/#' })
            .slice(1)) {
            fireEvent.click(second);
        }

        expect(connectionsStore.getState().connections[0]?.subscriptions).toEqual([
            twice,
            { destination: 'a/#', enabled: false },
        ]);
        expect(rows()).toEqual(['a/#', 'a/#']);
    });

    it('says there are none and asks for the table to add one', () => {
        plant();
        draw();

        expect(byPart('live-subscriptions').textContent).toBe('No subscriptions');
        fireEvent.click(screen.getByRole('button', { name: 'Add subscription' }));

        expect(connectionsStore.getState().askedSettings).toEqual({
            connectionId: 'plant',
            section: 'subscriptions',
            workspaceId: 'events',
        });
    });

    it('is not there on a transport that subscribes to nothing', () => {
        plant({ transport: 'websocket', url: 'ws://127.0.0.1:1' });
        draw();

        expect(allByPart('live-subscriptions')).toHaveLength(0);
    });
});
