import { ROOT_GROUP_ID } from '@mandor/ipc';
import { createConnection } from '@mandor/schema';
import { selectActiveTabId, selectTabShown, shellStore } from '@mandor/shell';
import { act, cleanup, fireEvent, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../../src/renderer/app/async-bridge.js';
import { activityStore } from '../../../../../src/renderer/activity/activity-store.js';
import { connectionsStore } from '../../../../../src/renderer/features/connections/connections-store.js';
import { useConnectionPushes } from '../../../../../src/renderer/features/connections/hooks/useConnectionPushes.js';
import { liveOperationsStore } from '../../../../../src/renderer/operation-composer/live-operations-store.js';
import { AppProviders } from '../../../support/app-providers.js';

type StatePush = Parameters<Parameters<typeof asyncBridge.ws.onState>[0]>[0];

function tab(id: string) {
    return { id, kind: 'connection', resource: `mandor://demo/events/connection/${id}` };
}

/** Mounts the hook over a bridge that hands the test the push main would send. */
function follow(): { push: (value: StatePush) => void } {
    let push: (value: StatePush) => void = () => undefined;

    vi.spyOn(asyncBridge.ws, 'onState').mockImplementation((handler) => {
        push = handler;

        return () => undefined;
    });

    renderHook(
        () => {
            useConnectionPushes();
        },
        { wrapper: AppProviders },
    );

    return {
        push: (value) => {
            act(() => {
                push(value);
            });
        },
    };
}

beforeEach(() => {
    shellStore.getState().reset();
    liveOperationsStore.getState().reset();
    shellStore.setState({ activeOriginId: 'demo', activeWorkspaceId: 'events' });
    connectionsStore.getState().upsertConnection({
        id: 'alpha',
        name: 'Gateway',
        transport: 'websocket',
        url: 'wss://example.test/socket',
        headers: [],
        environmentId: null,
    });
});

afterEach(() => {
    cleanup();
    // The spies sit on the one fake bridge the window carries; a live one would keep counting.
    vi.restoreAllMocks();
    connectionsStore.getState().reset();
    shellStore.getState().reset();
});

describe('what main pushes about connections', () => {
    it('lands in the store while the kind is mounted, and stops with it', () => {
        const off = vi.fn();

        vi.spyOn(asyncBridge.ws, 'onState').mockImplementation(() => off);

        const pushes = renderHook(
            () => {
                useConnectionPushes();
            },
            { wrapper: AppProviders },
        );

        pushes.unmount();

        expect(off).toHaveBeenCalledOnce();
    });

    it('says on the timeline that the server was who disconnected the socket', () => {
        shellStore.getState().openTab(ROOT_GROUP_ID, tab('alpha'));
        activityStore.getState().reset();

        const pushes = follow();

        pushes.push({ connectionId: 'alpha', state: 'open' });
        pushes.push({ byServer: true, connectionId: 'alpha', state: 'closed' });
        act(() => {
            activityStore.getState().flushActivity();
        });

        expect(
            Object.values(activityStore.getState().entries)
                .flat()
                .map((entry) => entry.detail),
        ).toContainEqual({ byServer: true, status: 'disconnected' });
    });

    it('moves the state of the connection', () => {
        const pushes = follow();

        pushes.push({ connectionId: 'alpha', state: 'open' });

        expect(connectionsStore.getState().states['alpha']).toBe('open');
    });

    /** A call that outlived a GOAWAY goes on past the error, and has to stay within reach. */
    it.each([
        { transport: 'grpc', url: 'grpc://127.0.0.1:1', alive: 1 },
        { transport: 'websocket', url: 'ws://127.0.0.1:1', alive: 0 },
    ] as const)('leaves $alive of the operations of a $transport socket that errs', (expected) => {
        const { transport, url, alive } = expected;

        connectionsStore
            .getState()
            .upsertConnection(createConnection({ id: 'beta', name: 'Orders', transport, url }));
        liveOperationsStore
            .getState()
            .begin('beta', { name: 'Talk', operationId: 'c1', startedAt: 1 });

        const pushes = follow();

        pushes.push({ connectionId: 'beta', state: 'error' });

        expect(liveOperationsStore.getState().byConnection['beta'] ?? []).toHaveLength(alive);
        pushes.push({ connectionId: 'beta', state: 'closing' });
        expect(liveOperationsStore.getState().byConnection['beta'] ?? []).toHaveLength(0);
    });
});

describe('a GraphQL connection that the server closed with a code', () => {
    function faultsOf(connectionId: string) {
        activityStore.getState().flushActivity();

        return Object.entries(activityStore.getState().entries)
            .filter(([resource]) => resource.endsWith(`/${connectionId}`))
            .flatMap(([, entries]) => entries)
            .filter((entry) => entry.kind === 'connection-fault')
            .map((entry) => entry.detail);
    }

    it('writes the text the code explains, on the timeline of its tab', () => {
        connectionsStore.getState().upsertConnection({
            id: 'gql',
            name: 'Subscriptions',
            transport: 'graphql',
            url: 'wss://example.test/graphql',
            headers: [],
            environmentId: null,
        });
        shellStore.getState().openTab(ROOT_GROUP_ID, tab('gql'));

        const pushes = follow();

        pushes.push({
            attempt: 1,
            closure: { code: 4403, reason: 'Forbidden' },
            connectionId: 'gql',
            state: 'reconnecting',
        });

        expect(faultsOf('gql')).toMatchObject([
            { code: 'graphql-closed-forbidden', message: '4403 Forbidden' },
        ]);
    });

    it('ignores the code of a socket that is not GraphQL', () => {
        shellStore.getState().openTab(ROOT_GROUP_ID, tab('alpha'));

        const pushes = follow();

        pushes.push({
            attempt: 1,
            closure: { code: 4403, reason: 'Forbidden' },
            connectionId: 'alpha',
            state: 'reconnecting',
        });

        expect(faultsOf('alpha')).toEqual([
            expect.objectContaining({ code: 'ws-connection-lost' }),
        ]);
    });
});

describe('a connection that falls by itself', () => {
    it('is told in a notice that leads to its tab when the tab is behind another one', () => {
        shellStore.getState().openTab(ROOT_GROUP_ID, tab('alpha'));
        shellStore.getState().openTab(ROOT_GROUP_ID, tab('beta'));

        const pushes = follow();

        pushes.push({ connectionId: 'alpha', state: 'open' });
        pushes.push({ connectionId: 'alpha', state: 'error' });

        expect(screen.getByText('Gateway disconnected')).toBeVisible();
        expect(selectTabShown(shellStore.getState(), 'alpha')).toBe(false);

        fireEvent.click(screen.getByRole('button', { name: 'See activity' }));

        expect(selectActiveTabId(shellStore.getState())).toBe('alpha');
    });

    it('says nothing while its tab is in view: the activity already tells it', () => {
        shellStore.getState().openTab(ROOT_GROUP_ID, tab('beta'));
        shellStore.getState().openTab(ROOT_GROUP_ID, tab('alpha'));

        const pushes = follow();

        pushes.push({ connectionId: 'alpha', state: 'open' });
        pushes.push({ connectionId: 'alpha', state: 'reconnecting', attempt: 1 });

        expect(screen.queryByText('Gateway disconnected')).toBeNull();
    });

    it('says nothing when the reader closed it, which goes through closing', () => {
        shellStore.getState().openTab(ROOT_GROUP_ID, tab('alpha'));
        shellStore.getState().openTab(ROOT_GROUP_ID, tab('beta'));

        const pushes = follow();

        pushes.push({ connectionId: 'alpha', state: 'open' });
        pushes.push({ connectionId: 'alpha', state: 'closing' });
        pushes.push({ connectionId: 'alpha', state: 'closed' });

        expect(screen.queryByText('Gateway disconnected')).toBeNull();
    });

    it('says nothing for a socket that never came up', () => {
        shellStore.getState().openTab(ROOT_GROUP_ID, tab('alpha'));
        shellStore.getState().openTab(ROOT_GROUP_ID, tab('beta'));

        const pushes = follow();

        pushes.push({ connectionId: 'alpha', state: 'connecting' });
        pushes.push({ connectionId: 'alpha', state: 'error' });

        expect(screen.queryByText('Gateway disconnected')).toBeNull();
    });
});
