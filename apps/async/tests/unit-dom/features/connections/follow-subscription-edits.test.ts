import { failure } from '@mandor/ipc';
import { createConnection, type Connection, type SubscriptionEntry } from '@mandor/schema';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../../src/renderer/app/async-bridge.js';
import { connectionsStore } from '../../../../src/renderer/features/connections/connections-store.js';
import { dialedTargetOf } from '../../../../src/renderer/features/connections/lib/dialed-target.js';
import { followSubscriptionEdits } from '../../../../src/renderer/features/connections/lib/follow-subscription-edits.js';
import { subscriptionEditsOf } from '../../../../src/renderer/features/connections/lib/subscription-edits.js';

function plant(subscriptions: SubscriptionEntry[]): Connection {
    const connection = createConnection({
        id: 'plant',
        name: 'Plant',
        transport: 'mqtt',
        url: 'mqtt://127.0.0.1:1883',
    });

    return { ...connection, subscriptions };
}

const HELD: SubscriptionEntry = { destination: 'a', enabled: true };

describe('what an edit of the subscriptions asks of an open socket (subscriptionEditsOf)', () => {
    it('asks for what came on or changed its delivery, and drops what went off', () => {
        const before = plant([HELD, { destination: 'b', enabled: true }]);
        const after = plant([
            { ...HELD, mqtt: { qos: 2 } },
            { destination: 'b', enabled: false },
            { destination: 'c', enabled: true },
        ]);

        expect(subscriptionEditsOf(before, after)).toEqual({
            asked: [
                { destination: 'a', enabled: true, mqtt: { qos: 2 } },
                { destination: 'c', enabled: true },
            ],
            dropped: ['b'],
        });
    });

    it('says nothing to the broker of a color', () => {
        const after = plant([{ ...HELD, color: 'red' }]);

        expect(subscriptionEditsOf(plant([HELD]), after)).toEqual({ asked: [], dropped: [] });
    });
});

describe('following the edits (followSubscriptionEdits)', () => {
    beforeEach(() => {
        connectionsStore.getState().reset();
        connectionsStore.getState().upsertConnection(plant([HELD]));
        connectionsStore.getState().setHomes('events', [plant([HELD])]);
    });

    it('sends them while the connection is open, and nothing while it is closed', () => {
        const subscribe = vi.spyOn(asyncBridge.ws, 'subscribe');
        const unsubscribe = vi.spyOn(asyncBridge.ws, 'unsubscribe');
        const stop = followSubscriptionEdits();
        const added = { destination: 'b', enabled: true };

        connectionsStore.getState().upsertConnection(plant([HELD, added]));
        expect(subscribe).not.toHaveBeenCalled();

        connectionsStore.getState().setConnectionState('plant', 'open');
        connectionsStore.getState().upsertConnection(plant([added]));
        connectionsStore.getState().upsertConnection(plant([added, HELD]));
        stop();

        expect(unsubscribe).toHaveBeenCalledWith({
            connectionId: 'plant',
            destination: 'a',
            workspaceId: 'events',
        });
        expect(subscribe).toHaveBeenCalledWith({
            connectionId: 'plant',
            subscription: HELD,
            workspaceId: 'events',
        });
    });

    /** An open still renewing a token or reading a certificate has said no state yet. */
    it('sends them while an open is on its way, whatever state it has said', () => {
        const subscribe = vi.spyOn(asyncBridge.ws, 'subscribe');
        const stop = followSubscriptionEdits();

        connectionsStore.getState().setDialed('plant', dialedTargetOf(plant([HELD]), null));
        connectionsStore
            .getState()
            .upsertConnection(plant([HELD, { destination: 'b', enabled: true }]));
        stop();

        expect(subscribe).toHaveBeenCalledOnce();
    });

    it('tells a subscription main turned down', async () => {
        vi.spyOn(asyncBridge.ws, 'subscribe').mockResolvedValue(failure('ws-send-failed', 'down'));
        const stop = followSubscriptionEdits();

        connectionsStore.getState().setConnectionState('plant', 'open');
        connectionsStore
            .getState()
            .upsertConnection(plant([HELD, { destination: 'b', enabled: true }]));
        stop();

        await vi.waitFor(() => {
            expect(connectionsStore.getState().failure?.fault.code).toBe('ws-send-failed');
        });
    });
});
