import { envStore } from '@mandor/env';
import type { GraphqlSchemaAsk } from '@mandor/graphql-editor';
import { failure, success } from '@mandor/ipc';
import { defaultSavedGraphqlSchemas, windowBridge } from '@mandor/ipc/testing';
import { parseConnection, type Connection } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../../../src/renderer/features/connections/connections-store.js';
import { useConnectionGraphqlSchema } from '../../../../../src/renderer/features/connections/hooks/useConnectionGraphqlSchema.js';
import { AppProviders } from '../../../support/app-providers.js';
import { flush } from '../../../support/flush.js';

function connectionOf(changes: Record<string, unknown> = {}): Connection {
    return parseConnection({
        environmentId: 'local',
        headers: [],
        id: 'feed',
        name: 'Feed',
        transport: 'graphql',
        url: 'wss://example.test/graphql',
        ...changes,
    });
}

const ASKED = {
    connectionId: 'feed',
    environmentId: 'local',
    url: 'wss://example.test/graphql',
    workspaceId: 'events',
};

/** What the server answered, when it did. */
function cacheOf(ask: GraphqlSchemaAsk): unknown {
    return ask.facts.source === 'introspection' ? ask.facts.cache : null;
}

beforeEach(() => {
    connectionsStore.getState().reset();
    envStore.getState().reset();
    shellStore.getState().reset();
    shellStore.setState({ activeOriginId: 'demo', activeWorkspaceId: 'events' });
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    connectionsStore.getState().reset();
    envStore.getState().reset();
    shellStore.getState().reset();
});

/** The window holds this host in the environment of the connection. */
function holdHost(value: string): void {
    act(() => {
        envStore.setState({
            environments: [
                {
                    id: 'local',
                    name: 'Local',
                    variables: [{ enabled: true, name: 'host', secret: false, value }],
                },
            ],
        });
    });
}

describe('the schema of the server of a GraphQL connection', () => {
    it('reads the one kept for the url and the environment when the connection is first looked at', async () => {
        const read = vi.spyOn(asyncBridge.ws, 'readGraphqlSchema');

        renderHook(() => useConnectionGraphqlSchema(connectionOf()), { wrapper: AppProviders });
        await flush();

        expect(read).toHaveBeenCalledWith(ASKED);
    });

    it('reads again when a variable of the url changes value', async () => {
        holdHost('one.test');
        const read = vi.spyOn(asyncBridge.ws, 'readGraphqlSchema');

        renderHook(() => useConnectionGraphqlSchema(connectionOf({ url: 'wss://{{host}}' })), {
            wrapper: AppProviders,
        });
        await flush();

        holdHost('two.test');
        await flush();

        expect(read).toHaveBeenCalledTimes(2);
    });

    it('asks the server through the socket only when told to, with the same place', async () => {
        const read = vi.spyOn(asyncBridge.ws, 'readGraphqlSchema');
        const introspect = vi.spyOn(asyncBridge.ws, 'introspectGraphqlSchema').mockResolvedValue(
            success({
                key: 'd'.repeat(64),
                cache: { fetchedAt: '2026-12-12T10:00:00.000Z', introspection: { __schema: {} } },
            }),
        );
        const { result } = renderHook(() => useConnectionGraphqlSchema(connectionOf()), {
            wrapper: AppProviders,
        });

        await flush();
        expect(introspect).not.toHaveBeenCalled();

        act(() => {
            result.current.refresh();
        });
        await waitFor(() => {
            expect(cacheOf(result.current)).not.toBeNull();
        });

        expect(introspect).toHaveBeenCalledWith(ASKED);
        expect(read).toHaveBeenCalledOnce();
    });

    /** The error told the person to connect first; it must not outlive the connection opening. */
    it('says to connect first while the socket is shut, and forgets it when the connection opens', async () => {
        const introspect = vi
            .spyOn(asyncBridge.ws, 'introspectGraphqlSchema')
            .mockResolvedValue(failure('graphql-schema-closed', 'the socket is not open'));
        const { result } = renderHook(() => useConnectionGraphqlSchema(connectionOf()), {
            wrapper: AppProviders,
        });

        await waitFor(() => {
            expect(result.current.facts.loading).toBe(false);
        });
        act(() => {
            result.current.refresh();
        });
        await waitFor(() => {
            expect(result.current.facts.error).toBe('graphql-schema-closed');
        });

        act(() => {
            connectionsStore.getState().setConnectionState('feed', 'open');
        });

        expect(result.current.facts.error).toBeNull();
        expect(introspect).toHaveBeenCalledOnce();
    });

    it('reads and asks nothing while the connection reads a schema saved in the workspace', async () => {
        const read = vi.spyOn(asyncBridge.ws, 'readGraphqlSchema');

        renderHook(
            () => useConnectionGraphqlSchema(connectionOf({ graphql: { schema: 'mine' } })),
            {
                wrapper: AppProviders,
            },
        );
        await flush();

        expect(read).not.toHaveBeenCalled();
    });

    it('answers with the schema of the workspace the connection chose, by name', async () => {
        Object.assign(
            windowBridge().savedGraphqlSchemas,
            defaultSavedGraphqlSchemas([
                { id: 'mine', name: 'Mine', sdl: 'type Query { mine: ID }' },
            ]),
        );

        const { result } = renderHook(
            () => useConnectionGraphqlSchema(connectionOf({ graphql: { schema: 'mine' } })),
            { wrapper: AppProviders },
        );

        await waitFor(() => {
            expect(result.current.facts).toMatchObject({
                saved: { name: 'Mine', sdl: 'type Query { mine: ID }' },
                source: 'saved',
            });
        });
    });

    it('has no place to read from while no workspace is open', async () => {
        shellStore.setState({ activeOriginId: null, activeWorkspaceId: null });

        const read = vi.spyOn(asyncBridge.ws, 'readGraphqlSchema');

        renderHook(() => useConnectionGraphqlSchema(connectionOf()), { wrapper: AppProviders });
        await flush();

        expect(read).not.toHaveBeenCalled();
    });
});
