import type { Connection } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../../src/renderer/features/connections/index.js';
import { dialedTargetOf } from '../../../../src/renderer/features/connections/lib/dialed-target.js';
import { mountConnectionPanel } from './support/mount-connection-panel.js';

const RECONNECT = 'Reconnect to the new address';

beforeEach(() => {
    connectionsStore.getState().reset();
    shellStore.getState().reset();
    mountConnectionPanel('websocket');
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    connectionsStore.getState().reset();
    shellStore.getState().reset();
});

/** The socket was dialed at the address written on the connection, and the state says it is up. */
function dialAndOpen(): void {
    const connection = connectionsStore.getState().connections[0];

    if (connection === undefined) {
        throw new Error('the harness holds one connection');
    }

    act(() => {
        connectionsStore
            .getState()
            .setDialed('alpha', dialedTargetOf(connection, connection.environmentId));
        connectionsStore.getState().setConnectionState('alpha', 'open');
    });
}

/** The connection is edited in the document, the way the panel writes it, while the socket stays up. */
function editConnection(change: Partial<Connection>): void {
    const connection = connectionsStore.getState().connections[0];

    if (connection === undefined) {
        throw new Error('the harness holds one connection');
    }

    act(() => {
        connectionsStore.getState().upsertConnection({ ...connection, ...change });
    });
}

function editAddress(url: string): void {
    editConnection({ url });
}

describe('the bar of a connection whose address was edited after the dial', () => {
    it('says the socket is at the previous address and offers to reconnect', () => {
        dialAndOpen();

        expect(screen.queryByRole('button', { name: RECONNECT })).toBeNull();

        editAddress('wss://example.test/other');

        expect(screen.getByText('Connected · previous address')).toBeVisible();
        expect(screen.getByRole('button', { name: RECONNECT })).toBeEnabled();
    });

    it('goes back to the plain state when the address is put back as it was dialed', () => {
        dialAndOpen();
        editAddress('wss://example.test/other');
        editAddress('wss://example.test/graphql');

        expect(screen.queryByText('Connected · previous address')).toBeNull();
        expect(screen.queryByRole('button', { name: RECONNECT })).toBeNull();
        expect(screen.getByText(/^Connected/)).toBeVisible();
    });

    it('draws neither while the connection is closed, however much it was edited', () => {
        dialAndOpen();
        editAddress('wss://example.test/other');
        act(() => {
            connectionsStore.getState().setConnectionState('alpha', 'closed');
        });

        expect(screen.queryByText('Connected · previous address')).toBeNull();
        expect(screen.queryByRole('button', { name: RECONNECT })).toBeNull();
    });

    it('says the socket holds the previous settings, with its own reconnect, when only they changed', () => {
        dialAndOpen();
        editConnection({ headers: [{ enabled: true, key: 'X-Trace', value: '{{trace}}' }] });

        expect(screen.getByText('Connected · previous settings')).toBeVisible();
        expect(screen.queryByText('Connected · previous address')).toBeNull();
        expect(
            screen.getByRole('button', { name: 'Reconnect with the new settings' }),
        ).toBeEnabled();
    });

    it('goes back to the plain state when the settings are put back as they were dialed', () => {
        dialAndOpen();
        editConnection({ auth: { type: 'bearer', token: '{{token}}' } });
        editConnection({ auth: undefined });

        expect(screen.queryByText('Connected · previous settings')).toBeNull();
        expect(screen.getByText(/^Connected/)).toBeVisible();
    });

    it('offers the reconnect while the socket connects again, with the pill saying its state', () => {
        dialAndOpen();
        editAddress('wss://example.test/other');
        act(() => {
            connectionsStore.getState().setConnectionState('alpha', 'reconnecting');
        });

        expect(screen.getByRole('button', { name: RECONNECT })).toBeEnabled();
        expect(screen.queryByText('Connected · previous address')).toBeNull();
    });

    it('closes the socket and dials again with the address written now', async () => {
        const close = vi.spyOn(asyncBridge.ws, 'close');
        const open = vi.spyOn(asyncBridge.ws, 'open');

        dialAndOpen();
        editAddress('wss://example.test/other');
        // The close and the dial are awaited inside the act: the store moves while they run.
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: RECONNECT }));
            await vi.waitFor(() => {
                expect(open).toHaveBeenCalledTimes(1);
            });
        });

        expect(close).toHaveBeenCalledWith({ connectionId: 'alpha' });
        expect(open.mock.calls[0]?.[0]).toMatchObject({
            connectionId: 'alpha',
            template: { url: 'wss://example.test/other' },
        });
    });

    /** What the tooltip names is the template as written: a variable's value may be a secret. */
    it('keeps the template of the dialed address, never a value, for the tooltip', () => {
        const connection = connectionsStore.getState().connections[0];

        if (connection === undefined) {
            throw new Error('the harness holds one connection');
        }

        act(() => {
            connectionsStore.getState().upsertConnection({
                ...connection,
                url: 'wss://{{host}}/graphql',
            });
        });
        dialAndOpen();
        editAddress('wss://{{host}}/other');

        expect(connectionsStore.getState().dialed['alpha']?.url).toBe('wss://{{host}}/graphql');
    });
});
