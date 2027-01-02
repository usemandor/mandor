import { failure, success } from '@mandor/ipc';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../../../src/renderer/features/connections/index.js';
import { reconnectConnection } from '../../../../../src/renderer/features/connections/lib/reconnect-connection.js';

import { fakeConnection } from '../support/fake-connections.js';

const SCOPE = { workspaceId: 'events' };

beforeEach(() => {
    vi.restoreAllMocks();
    connectionsStore.getState().reset();
});

afterEach(() => {
    connectionsStore.getState().reset();
});

describe('taking a connection to the address written now', () => {
    it('closes the socket it holds and then dials, in that order', async () => {
        const order: string[] = [];

        vi.spyOn(asyncBridge.ws, 'close').mockImplementation((request) => {
            order.push(`close ${request.connectionId}`);

            return Promise.resolve(success({}));
        });
        vi.spyOn(asyncBridge.ws, 'open').mockImplementation((request) => {
            order.push(`open ${request.connectionId}`);

            return Promise.resolve(success({}));
        });
        await reconnectConnection(fakeConnection('alpha', 'Gateway'), SCOPE);

        expect(order).toEqual(['close alpha', 'open alpha']);
    });

    it('leaves the socket as it was and says why when the close is refused', async () => {
        const open = vi.spyOn(asyncBridge.ws, 'open');

        vi.spyOn(asyncBridge.ws, 'close').mockResolvedValue(
            failure('ws-connection-lost', 'refused'),
        );
        await reconnectConnection(fakeConnection('alpha', 'Gateway'), SCOPE);

        expect(open).not.toHaveBeenCalled();
        expect(connectionsStore.getState().failure?.fault.code).toBe('ws-connection-lost');
        expect(connectionsStore.getState().faults['alpha']).toBeUndefined();
    });
});
