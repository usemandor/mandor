import { shellStore } from '@mandor/shell';
import { parseConnection, type Connection } from '@mandor/schema';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppProviders } from '../../support/app-providers.js';
import { GRAPHQL_SCHEMA_ROW, lazyLoaded } from '../../support/lazy-loaded.js';
import { GraphqlSettingsRows } from '../../../../src/renderer/features/connections/components/dialog/GraphqlSettingsRows.js';

function connectionOf(changes: Record<string, unknown> = {}): Connection {
    return parseConnection({
        environmentId: null,
        headers: [],
        id: 'feed',
        name: 'Feed',
        transport: 'graphql',
        url: 'wss://example.test/graphql',
        ...changes,
    });
}

function draw(connection: Connection, onConnectionChange = vi.fn()) {
    render(
        <AppProviders>
            <GraphqlSettingsRows
                connection={connection}
                environment={undefined}
                onConnectionChange={onConnectionChange}
                onVariablesChange={() => undefined}
            />
        </AppProviders>,
    );

    return onConnectionChange;
}

beforeEach(() => {
    shellStore.getState().reset();
    shellStore.setState({ activeOriginId: 'demo', activeWorkspaceId: 'events' });
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('the rows a GraphQL connection dials with', () => {
    it('names the protocol, the params, the acknowledgement wait and the source of the schema, and no ping of its own', async () => {
        draw(connectionOf());
        await lazyLoaded(GRAPHQL_SCHEMA_ROW);

        expect(screen.getByRole('combobox', { name: 'Protocol' })).toBeVisible();
        expect(screen.getByText('Connection params')).toBeVisible();
        expect(screen.getByRole('textbox', { name: 'Acknowledgement timeout' })).toHaveTextContent(
            '10000',
        );
        // The ping that keeps the line alive is the Keepalive section's, not a row of its own.
        expect(screen.queryByRole('textbox', { name: 'Ping interval' })).toBeNull();
        // The schema row is the same picker the requests carry.
        expect(screen.getByText('Schema')).toBeVisible();
    });

    it('writes the group whole, so a change keeps what the file already had', async () => {
        const onConnectionChange = draw(
            connectionOf({
                graphql: { connectionParams: '{"token":"a"}', protocol: 'graphql-ws' },
            }),
        );

        await lazyLoaded(GRAPHQL_SCHEMA_ROW);

        const field = screen.getByRole('textbox', { name: 'Acknowledgement timeout' });

        field.textContent = '30000';
        fireEvent.input(field);

        expect(onConnectionChange).toHaveBeenLastCalledWith({
            graphql: {
                ackTimeoutMs: 30_000,
                connectionParams: '{"token":"a"}',
                protocol: 'graphql-ws',
            },
        });
    });

    it('shows the protocol the file chose', async () => {
        draw(connectionOf({ graphql: { protocol: 'graphql-transport-ws' } }));
        await lazyLoaded(GRAPHQL_SCHEMA_ROW);

        expect(screen.getByRole('combobox', { name: 'Protocol' })).toHaveTextContent(
            'graphql-transport-ws',
        );
    });
});
