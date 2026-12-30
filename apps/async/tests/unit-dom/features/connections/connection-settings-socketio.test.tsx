import { MessagesProvider } from '@mandor/i18n';
import { createConnection, type Connection } from '@mandor/schema';
import { TooltipProvider } from '@mandor/ui';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from 'zustand';
import type { ReactNode } from 'react';

import { ConnectionSettingsDialog } from '../../../../src/renderer/features/connections/components/dialog/ConnectionSettingsDialog.js';
import { connectionsStore } from '../../../../src/renderer/features/connections/connections-store.js';
import { GRAPHQL_SCHEMA_ROW, lazyLoaded } from '../../support/lazy-loaded.js';

const SCOPE = { workspaceId: 'events' };

function connectionOf(changes: Record<string, unknown>) {
    return createConnection({
        id: 'orders',
        name: 'Orders',
        url: 'ws://localhost:3000',
        ...changes,
    });
}

function Holder({ connectionId }: { connectionId: string }): ReactNode {
    const connection = useStore(connectionsStore, (state) =>
        state.connections.find((entry) => entry.id === connectionId),
    );

    if (connection === undefined) {
        return null;
    }

    return (
        <ConnectionSettingsDialog
            closeLabel="Cerrar"
            connection={connection}
            onOpenChange={() => undefined}
            open
            scope={SCOPE}
        />
    );
}

function draw(changes: Record<string, unknown> = {}) {
    const connection = connectionOf(changes);

    connectionsStore.getState().upsertConnection(connection);

    return render(
        <MessagesProvider preferences={{ language: 'es' }}>
            <TooltipProvider>
                <Holder connectionId={connection.id} />
            </TooltipProvider>
        </MessagesProvider>,
    );
}

function stored(): Connection {
    const connection = connectionsStore.getState().connections[0];

    if (connection === undefined) {
        throw new Error('the store holds no connection');
    }

    return connection;
}

/** Types into the first field of that name: a table of pairs also draws the empty row last. */
function type(name: string, value: string): void {
    const [field] = screen.getAllByRole('textbox', { name });

    if (field === undefined) {
        throw new Error(`no field named ${name}`);
    }

    field.textContent = value;
    fireEvent.input(field);
}

beforeEach(() => {
    connectionsStore.getState().reset();
});

describe('the socket.io settings of the dialog', () => {
    it('shows the auth section only for a connection that speaks socket.io', () => {
        const view = draw({ transport: 'socketio', url: 'http://localhost:3000' });

        expect(screen.getByRole('option', { name: 'Payload auth' })).toBeVisible();
        view.unmount();
        connectionsStore.getState().reset();

        draw({});

        expect(screen.queryByRole('option', { name: 'Payload auth' })).toBeNull();
    });

    it('writes the namespace of a socket.io connection into its own group', () => {
        draw({ transport: 'socketio', url: 'http://localhost:3000' });
        type('Namespace', '/admin');

        expect(stored().socketio).toEqual({ namespace: '/admin' });
    });

    /** A v2 server only answers a v2 client: the version is the server's, and the file keeps it. */
    it('writes the protocol version the server speaks into the socketio group', async () => {
        draw({ transport: 'socketio', url: 'http://localhost:3000' });

        const combobox = screen.getByRole('combobox', { name: 'Versión del protocolo' });

        expect(combobox).toHaveTextContent('v3 / v4');

        fireEvent.keyDown(combobox, { key: 'ArrowDown' });
        fireEvent.click(
            within(await screen.findByRole('listbox')).getByRole('option', { name: 'v2' }),
        );

        expect(stored().socketio).toEqual({ version: 'v2' });
    });

    it('writes the handshake wait the connection decides, and nothing while it follows the app', () => {
        draw({ transport: 'socketio', url: 'http://localhost:3000' });

        expect(stored().handshake).toBeUndefined();

        type('Timeout del handshake', '5000');

        expect(stored().handshake).toEqual({ timeoutMs: 5_000 });
    });

    /** MessageSizeRow: a Socket.IO frame is a websocket frame underneath, with the same ceiling. */
    it('writes the maximum message size the connection decides into the socketio group', () => {
        draw({ transport: 'socketio', url: 'http://localhost:3000' });

        expect(screen.getByRole('textbox', { name: 'Tamaño máximo de mensaje' })).toHaveTextContent(
            '102400',
        );

        type('Tamaño máximo de mensaje', '64');

        expect(stored().socketio).toEqual({ maximumMessageSizeKiB: 64 });
    });

    it('keeps a half-written namespace off the connection', () => {
        draw({ transport: 'socketio', url: 'http://localhost:3000' });
        type('Namespace', 'admin');

        expect(stored().socketio).toBeUndefined();
    });

    /** Two sections answer for credentials: each one says what it is and where it travels. */
    it('tells the auth payload of socket.io apart from the auth of the handshake request', async () => {
        draw({ transport: 'socketio', url: 'http://localhost:3000' });
        fireEvent.click(screen.getByRole('option', { name: 'Payload auth' }));

        expect(screen.getByRole('table', { name: 'Payload auth' })).toBeVisible();
        expect(screen.queryByRole('table', { name: 'Auth del handshake' })).toBeNull();
        expect(screen.getByText(/El objeto auth que Socket.IO envía al conectar/)).toBeVisible();

        // The section reads the auth of the workspace as it opens.
        await act(() => {
            fireEvent.click(screen.getByRole('option', { name: 'Auth del handshake' }));

            return Promise.resolve();
        });

        expect(screen.getByText('Va en el request HTTP que abre la conexión.')).toBeVisible();
    });

    it('writes an auth entry into the socketio group of the connection', () => {
        draw({ transport: 'socketio', url: 'http://localhost:3000' });
        fireEvent.click(screen.getByRole('option', { name: 'Payload auth' }));
        type('Clave', 'token');
        type('Valor', '{{token}}');

        expect(stored().socketio).toEqual({
            auth: { token: '{{token}}' },
            disabledAuth: {},
        });
    });
});

/**
 * Socket.IO negotiates its own ping with the server: a beat set in the dialog would never be
 * sent, so the dialog does not offer one. What the file stored is not touched.
 */
describe('the heartbeat of the dialog, by transport', () => {
    it('is not offered to a socket.io connection, which has none of its own', () => {
        draw({ transport: 'socketio', url: 'http://localhost:3000' });

        expect(screen.getByRole('option', { name: 'Reintento' })).toBeVisible();
        expect(screen.queryByRole('option', { name: 'Keepalive' })).toBeNull();
    });

    it('is offered to a websocket connection', () => {
        draw({});

        expect(screen.getByRole('option', { name: 'Keepalive' })).toBeVisible();
    });

    it('is offered to a graphql connection', async () => {
        draw({ transport: 'graphql', url: 'ws://localhost:3000/graphql' });

        expect(screen.getByRole('option', { name: 'Keepalive' })).toBeVisible();

        // The connection section of GraphQL loads a row apart: wait for it, so it does not land
        // in the middle of another file.
        await lazyLoaded(GRAPHQL_SCHEMA_ROW);
    });

    it('keeps what a socket.io connection stored when it speaks websocket again', () => {
        draw({
            keepalive: { intervalMs: 15_000 },
            transport: 'socketio',
            url: 'http://localhost:3000',
        });

        expect(screen.queryByRole('option', { name: 'Keepalive' })).toBeNull();

        act(() => {
            connectionsStore.getState().upsertConnection({ ...stored(), transport: 'websocket' });
        });
        fireEvent.click(screen.getByRole('option', { name: 'Keepalive' }));

        expect(screen.getByRole('textbox', { name: 'Intervalo' })).toHaveTextContent('15000');
        expect(stored().keepalive).toEqual({ intervalMs: 15_000 });
    });
});
