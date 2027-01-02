import { createConnection } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../../../src/renderer/features/connections/connections-store.js';
import { settlePendingConnectionWrites } from '../../../../../src/renderer/features/connections/lib/pending-connection-write.js';
import { switchSubscription } from '../../../../../src/renderer/features/connections/lib/switch-subscription.js';

const FIRST = { destination: 'a', enabled: true };
const SECOND = { destination: 'a', enabled: true };

const PLANT = {
    ...createConnection({
        id: 'plant',
        name: 'Plant',
        transport: 'mqtt',
        url: 'mqtt://127.0.0.1:1883',
    }),
    subscriptions: [FIRST, SECOND],
};

function shown() {
    return connectionsStore.getState().connections.find(({ id }) => id === 'plant')?.subscriptions;
}

beforeEach(() => {
    connectionsStore.getState().reset();
    connectionsStore.getState().upsertConnection(PLANT);
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('switching one subscription of a connection (switchSubscription)', () => {
    it('switches that row alone, even beside one written the same, and saves it', async () => {
        const update = vi.spyOn(asyncBridge.connection, 'update');

        connectionsStore.getState().setHomes('events', [PLANT]);
        switchSubscription(PLANT, SECOND, false);
        const switched = [FIRST, { destination: 'a', enabled: false }];

        expect(shown()).toEqual(switched);
        await settlePendingConnectionWrites();

        expect(update).toHaveBeenCalledExactlyOnceWith({
            workspaceId: 'events',
            connectionId: 'plant',
            changes: { subscriptions: switched },
        });
    });

    it('writes nothing of a connection the window does not know the workspace of', async () => {
        const update = vi.spyOn(asyncBridge.connection, 'update');

        switchSubscription(PLANT, FIRST, false);
        await settlePendingConnectionWrites();

        expect(shown()).toEqual([FIRST, SECOND]);
        expect(update).not.toHaveBeenCalled();
    });
});
