import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { failure, success } from '@mandor/ipc';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { connectionsStore } from '../../../src/renderer/features/connections/connections-store.js';
import { liveOperationsStore } from '../../../src/renderer/operation-composer/live-operations-store.js';
import { stopOperation } from '../../../src/renderer/operation-composer/stop-operation.js';

beforeEach(() => {
    liveOperationsStore.getState().reset();
    liveOperationsStore
        .getState()
        .begin('alpha', { name: 'Tick', operationId: 'op-1', startedAt: 1 });
});

describe('stopping an operation', () => {
    it('asks main to stop it and takes it off the list at once', async () => {
        const stop = vi.spyOn(asyncBridge.ws, 'operationStop').mockResolvedValue(success({}));

        await stopOperation('alpha', 'op-1');
        expect(stop).toHaveBeenCalledWith({ connectionId: 'alpha', operationId: 'op-1' });
        expect(liveOperationsStore.getState().byConnection['alpha']).toEqual([]);
    });

    it('tells the code when main refused, and the operation is already off the list', async () => {
        vi.spyOn(asyncBridge.ws, 'operationStop').mockResolvedValue(
            failure('ws-send-failed', 'down'),
        );

        await stopOperation('alpha', 'op-1');

        expect(connectionsStore.getState().failure?.fault.code).toBe('ws-send-failed');
        expect(liveOperationsStore.getState().byConnection['alpha']).toEqual([]);
    });
});
