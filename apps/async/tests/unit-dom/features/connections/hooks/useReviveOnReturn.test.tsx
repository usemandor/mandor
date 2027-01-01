import { failure, success } from '@mandor/ipc';
import { shellStore } from '@mandor/shell';
import type { Connection } from '@mandor/schema';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import { asyncBridge } from '../../../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../../../src/renderer/features/connections/connections-store.js';
import { useConnectionPushes } from '../../../../../src/renderer/features/connections/hooks/useConnectionPushes.js';
import { useReviveOnReturn } from '../../../../../src/renderer/features/connections/hooks/useReviveOnReturn.js';
import { releaseConnection } from '../../../../../src/renderer/features/connections/lib/release-connection.js';
import { sendMessage } from '../../../../../src/renderer/features/connections/lib/send-message.js';
import { AppProviders } from '../../../support/app-providers.js';
import { fakeConnection } from '../support/fake-connections.js';

type StatePush = Parameters<Parameters<typeof asyncBridge.ws.onState>[0]>[0];

const RAN_OUT = { attempt: 5, exhausted: true, state: 'error' } as const;

let push: (value: StatePush) => void;
let open: MockInstance<typeof asyncBridge.ws.open>;

/** The window as the app mounts it: the pushes of main, and the hook that listens for the network. */
function mount() {
    vi.spyOn(asyncBridge.ws, 'onState').mockImplementation((handler) => {
        push = (value) => {
            act(() => {
                handler(value);
            });
        };

        return () => undefined;
    });

    return renderHook(
        () => {
            useConnectionPushes();
            useReviveOnReturn();
        },
        { wrapper: AppProviders },
    );
}

function networkReturns(): void {
    act(() => {
        window.dispatchEvent(new Event('online'));
    });
}

function dialled(): string[] {
    return open.mock.calls.map(([request]) => request.connectionId);
}

function know(...connections: Connection[]): void {
    for (const connection of connections) {
        connectionsStore.getState().upsertConnection(connection);
    }
}

beforeEach(() => {
    shellStore.getState().reset();
    shellStore.setState({ activeOriginId: 'demo', activeWorkspaceId: 'events' });
    open = vi.spyOn(asyncBridge.ws, 'open');
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    connectionsStore.getState().reset();
    shellStore.getState().reset();
});

describe('a connection that ran out of tries', () => {
    it('opens again by itself when the network returns', async () => {
        know(fakeConnection('alpha', 'alpha'));
        mount();

        push({ ...RAN_OUT, connectionId: 'alpha' });
        networkReturns();

        await vi.waitFor(() => {
            expect(dialled()).toEqual(['alpha']);
        });
    });

    it('opens again only the ones that ran out, once each', async () => {
        know(
            fakeConnection('alpha', 'alpha'),
            fakeConnection('beta', 'beta'),
            fakeConnection('gamma', 'gamma'),
        );
        mount();

        push({ ...RAN_OUT, connectionId: 'beta' });
        push({ ...RAN_OUT, connectionId: 'alpha' });
        push({ connectionId: 'gamma', state: 'open' });
        networkReturns();

        await vi.waitFor(() => {
            expect(dialled()).toEqual(['alpha', 'beta']);
        });
    });

    /** The first `online` takes the mark: a second one has nothing left to open until a new drop. */
    it('is not opened twice by two returns of the network with no new drop between them', async () => {
        know(fakeConnection('alpha', 'alpha'));
        mount();

        push({ ...RAN_OUT, connectionId: 'alpha' });
        networkReturns();
        networkReturns();

        await vi.waitFor(() => {
            expect(dialled()).toEqual(['alpha']);
        });

        networkReturns();

        expect(dialled()).toEqual(['alpha']);
    });

    it('opens again after a new drop that ran out of tries', async () => {
        know(fakeConnection('alpha', 'alpha'));
        mount();

        push({ ...RAN_OUT, connectionId: 'alpha' });
        networkReturns();
        await vi.waitFor(() => {
            expect(dialled()).toEqual(['alpha']);
        });

        push({ ...RAN_OUT, connectionId: 'alpha' });
        networkReturns();

        await vi.waitFor(() => {
            expect(dialled()).toEqual(['alpha', 'alpha']);
        });
    });

    it('waits for a workspace, keeps its mark meanwhile and opens once there is one', async () => {
        know(fakeConnection('alpha', 'alpha'));
        mount();

        push({ ...RAN_OUT, connectionId: 'alpha' });
        act(() => {
            shellStore.setState({ activeWorkspaceId: null });
        });
        networkReturns();

        expect(connectionsStore.getState().revivable).toEqual({ alpha: true });

        act(() => {
            shellStore.setState({ activeWorkspaceId: 'events' });
        });
        networkReturns();

        await vi.waitFor(() => {
            expect(dialled()).toEqual(['alpha']);
        });
    });
});

/** An `online` can come before the network carries anything: a dial that finds none waits again. */
describe('a connection opened again before the network was back', () => {
    it('is opened again at the next return when the dial found no network', async () => {
        know(fakeConnection('alpha', 'alpha'));
        open.mockResolvedValueOnce(failure('ws-open-unreachable', 'getaddrinfo ENOTFOUND'));
        mount();

        push({ ...RAN_OUT, connectionId: 'alpha' });
        networkReturns();
        await vi.waitFor(() => {
            expect(connectionsStore.getState().revivable['alpha']).toBe(true);
        });
        networkReturns();

        await vi.waitFor(() => {
            expect(dialled()).toEqual(['alpha', 'alpha']);
        });
    });

    /** What fails to be sent meanwhile says nothing of why the connection is not open. */
    it('still says it found no network after a send failed on it', async () => {
        know(fakeConnection('alpha', 'alpha'));
        open.mockResolvedValueOnce(failure('ws-open-unreachable', 'getaddrinfo ENOTFOUND'));
        vi.spyOn(asyncBridge.ws, 'send').mockResolvedValue(failure('ws-send-failed', 'not open'));
        mount();

        push({ ...RAN_OUT, connectionId: 'alpha' });
        networkReturns();
        await vi.waitFor(() => {
            expect(connectionsStore.getState().revivable['alpha']).toBe(true);
        });
        await sendMessage({
            connectionId: 'alpha',
            itemPath: null,
            origin: null,
            template: 'hola',
            workspaceId: 'events',
        });
        expect(connectionsStore.getState().faults['alpha']?.code).toBe('ws-open-unreachable');
        networkReturns();

        await vi.waitFor(() => {
            expect(dialled()).toEqual(['alpha', 'alpha']);
        });
    });

    it('stays closed when the server it reached refused it', async () => {
        know(fakeConnection('alpha', 'alpha'));
        open.mockResolvedValueOnce(failure('ws-open-rejected', 'Unexpected server response: 403'));
        mount();

        push({ ...RAN_OUT, connectionId: 'alpha' });
        networkReturns();
        await vi.waitFor(() => {
            expect(connectionsStore.getState().faults['alpha']?.code).toBe('ws-open-rejected');
        });
        networkReturns();

        expect(dialled()).toEqual(['alpha']);
    });
});

/**
 * Each of these has a second connection that does run out, and the test waits for that one to
 * open: the other was on the same loop of the same `online`, so by then it would have been dialled.
 */
describe('a connection that did not run out of tries', () => {
    async function onlyBetaOpens(): Promise<void> {
        push({ ...RAN_OUT, connectionId: 'beta' });
        networkReturns();

        await vi.waitFor(() => {
            expect(dialled()).toContain('beta');
        });

        expect(dialled()).toEqual(['beta']);
    }

    /** Main let go of it when the tries ran out: closing its view tells main nothing new. */
    it('stays closed when the person closed its view after it ran out', async () => {
        know(fakeConnection('alpha', 'alpha'), fakeConnection('beta', 'beta'));
        vi.spyOn(asyncBridge.ws, 'close').mockResolvedValue(success({}));
        mount();

        push({ ...RAN_OUT, connectionId: 'alpha' });
        releaseConnection('alpha', 'mandor://demo/events/connection/alpha');

        await onlyBetaOpens();
    });

    it('stays closed when the server closed it for good', async () => {
        know(fakeConnection('alpha', 'alpha'), fakeConnection('beta', 'beta'));
        mount();

        push({
            attempt: 0,
            closure: { code: 4401, reason: 'Unauthorized' },
            connectionId: 'alpha',
            state: 'error',
        });

        await onlyBetaOpens();
    });

    it('stays closed when the person turned reconnecting off', async () => {
        know(
            { ...fakeConnection('alpha', 'alpha'), retry: { enabled: false } },
            fakeConnection('beta', 'beta'),
        );
        mount();

        push({ ...RAN_OUT, connectionId: 'alpha' });

        await onlyBetaOpens();
    });

    it('stays closed when the person connected it again before the network returned', async () => {
        know(fakeConnection('alpha', 'alpha'), fakeConnection('beta', 'beta'));
        mount();

        push({ ...RAN_OUT, connectionId: 'alpha' });
        push({ connectionId: 'alpha', state: 'connecting' });

        await onlyBetaOpens();
    });
});

/** What main holds, open or waiting its next try, is main's to check. */
describe('a connection main still holds', () => {
    it('is checked by main at each return of the network, workspace or not', () => {
        const checked = vi.spyOn(asyncBridge.ws, 'checkLines');

        shellStore.setState({ activeWorkspaceId: null });
        mount();
        networkReturns();

        expect(checked).toHaveBeenCalledOnce();
    });
});

describe('listening for the network', () => {
    it('stops with the window', () => {
        know(fakeConnection('alpha', 'alpha'));
        const added = vi.spyOn(window, 'addEventListener');
        const removed = vi.spyOn(window, 'removeEventListener');
        const mounted = mount();

        push({ ...RAN_OUT, connectionId: 'alpha' });
        mounted.unmount();

        const listener = added.mock.calls.find(([type]) => type === 'online')?.[1];

        expect(listener).toBeTypeOf('function');
        expect(removed).toHaveBeenCalledWith('online', listener);
    });
});
