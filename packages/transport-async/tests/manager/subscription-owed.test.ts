import { afterEach, describe, expect, it } from 'vitest';

import {
    closeManaged,
    dropAndReturn,
    holdingHeld,
    ID,
    managedBroker,
    subscribedBy,
    subscriptionsOf,
} from '../support/mqtt-manager.js';
import { waitFor } from '../support/wait-for.js';

afterEach(closeManaged);

describe('what a managed connection owes its next line', () => {
    it('says nobody knows of what the line took unanswered, and asks it on the next one', async () => {
        const managed = await managedBroker(holdingHeld);
        const asked = managed.manager.subscribe({ connectionId: ID, destination: 'held' });
        const failed = expect(asked).rejects.toMatchObject({ reason: 'connection-lost' });

        await waitFor(() => {
            expect(subscribedBy(managed.server)[0]).toEqual(['held']);
        });
        await dropAndReturn(managed);
        await failed;

        await waitFor(() => {
            expect(subscriptionsOf(managed.records)).toEqual([
                { event: 'held', subscription: 'unknown' },
            ]);
        });
        await waitFor(() => {
            expect(subscribedBy(managed.server)[1]).toEqual(['held']);
        });
    });

    it('owes the next line what the broker did not answer in time', async () => {
        let asked = 0;
        const managed = await managedBroker(
            (packet) => {
                asked += packet.cmd === 'subscribe' ? 1 : 0;

                return packet.cmd === 'subscribe' && asked === 1;
            },
            { ackTimeoutMs: 100 },
        );

        await expect(
            managed.manager.subscribe({ connectionId: ID, destination: 'slow', mqtt: { qos: 1 } }),
        ).rejects.toMatchObject({ reason: 'timeout' });
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(subscriptionsOf(managed.records)).toEqual([
                { event: 'slow', subscription: 'unknown' },
                { event: 'slow', subscription: 'subscribed', qos: 1, resumed: true },
            ]);
        });
    });

    it('owes the next line what the broker did not answer in time', async () => {
        let asked = 0;
        const managed = await managedBroker(
            (packet) => {
                asked += packet.cmd === 'subscribe' ? 1 : 0;

                return packet.cmd === 'subscribe' && asked === 1;
            },
            { ackTimeoutMs: 100 },
        );

        await expect(
            managed.manager.subscribe({ connectionId: ID, destination: 'slow', mqtt: { qos: 1 } }),
        ).rejects.toMatchObject({ reason: 'timeout' });
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(subscriptionsOf(managed.records)).toEqual([
                { event: 'slow', subscription: 'unknown' },
                { event: 'slow', subscription: 'subscribed', qos: 1, resumed: true },
            ]);
        });
    });

    it('says nobody knows when the broker never answers', async () => {
        const managed = await managedBroker(holdingHeld, { ackTimeoutMs: 100 });

        await expect(
            managed.manager.subscribe({ connectionId: ID, destination: 'held' }),
        ).rejects.toMatchObject({ reason: 'timeout' });
        await expect(
            managed.manager.unsubscribe({ connectionId: ID, destination: 'held' }),
        ).rejects.toMatchObject({ reason: 'timeout' });

        await waitFor(() => {
            expect(subscriptionsOf(managed.records)).toEqual([
                { event: 'held', subscription: 'unknown' },
                { event: 'held', subscription: 'unknown' },
            ]);
        });
    });
});
