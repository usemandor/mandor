import { afterEach, describe, expect, it } from 'vitest';

import type { Subscription } from '../../src/client/subscriptions-channel.js';
import type { OpenConnectionRequest } from '../../src/manager/connection-requests.js';
import type { Behaviour } from '../support/mqtt-broker.js';
import {
    closeManaged,
    dropAndReturn,
    ID,
    keeping,
    managedBroker,
    subscribedBy,
    subscriptionsOf,
} from '../support/mqtt-manager.js';
import { closeStomp, managedStomp } from '../support/stomp-manager.js';
import { headerIn } from '../support/stomp-bench.js';
import { waitFor } from '../support/wait-for.js';

afterEach(closeManaged);
afterEach(closeStomp);

const KEPT = { mqtt: { clientId: 'desk', cleanSession: false } };
const FIXED: Subscription = { destination: 'fixed' };

function client(id: string): Subscription {
    return { destination: `clients/${id}/#` };
}

/** A renewal that answers with the last request the test left for it. */
function renewalOf(next: readonly OpenConnectionRequest[]) {
    return () => {
        const request = next.at(-1);

        return request === undefined
            ? Promise.reject(new Error('nothing to renew with'))
            : Promise.resolve(request);
    };
}

/** A renewal the test answers by hand, and how often it was asked. */
function heldRenewal() {
    const answers: ((request: OpenConnectionRequest) => void)[] = [];

    function renew(): Promise<OpenConnectionRequest> {
        return new Promise((resolve) => {
            answers.push(resolve);
        });
    }

    return { renew, answers };
}

async function managedClient(
    first: Subscription[],
    how: Partial<OpenConnectionRequest> = {},
    behaviour?: Behaviour,
) {
    const next: OpenConnectionRequest[] = [];
    const managed = await managedBroker(behaviour, {
        subscriptions: first,
        renew: renewalOf(next),
        ...how,
    });

    /** What the next attempt is to be made with. */
    function renewTo(subscriptions: Subscription[] | undefined): void {
        next.push({
            connectionId: ID,
            transport: 'mqtt',
            url: managed.server.url,
            ...(how.mqtt === undefined ? {} : { mqtt: how.mqtt }),
            ...(subscriptions === undefined ? {} : { subscriptions }),
        });
    }

    return { ...managed, renewTo };
}

function unsubscribedBy({ server }: Awaited<ReturnType<typeof managedClient>>): string[][] {
    return server.peers.map(({ received }) =>
        received.flatMap((packet) => (packet.cmd === 'unsubscribe' ? packet.unsubscriptions : [])),
    );
}

describe('what a renewed request asks its broker for', () => {
    it('is what the new line subscribes, not what the connection opened with', async () => {
        const managed = await managedClient([client('a'), FIXED]);

        managed.renewTo([client('b'), FIXED]);
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(subscribedBy(managed.server)[1]).toEqual(['fixed', 'clients/b/#']);
        });
        expect(unsubscribedBy(managed)[1]).toEqual([]);
    });

    it('ends the filter that changed in a kept session, and leaves the rest alone', async () => {
        const managed = await managedClient([client('a'), FIXED], KEPT, keeping(true));

        await waitFor(() => {
            expect(subscriptionsOf(managed.records)).toHaveLength(2);
        });
        managed.renewTo([client('b'), FIXED]);
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(unsubscribedBy(managed)[1]).toEqual(['clients/a/#']);
            expect(subscribedBy(managed.server)[1]).toEqual(['clients/b/#']);
        });
    });

    it('keeps what is held when it brings no subscriptions of its own', async () => {
        const managed = await managedClient([FIXED]);

        managed.renewTo(undefined);
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(subscribedBy(managed.server)[1]).toEqual(['fixed']);
        });
    });

    it('does not ask again for one the broker refused and that did not change', async () => {
        const locked: Behaviour = (packet, peer) => {
            if (packet.cmd !== 'subscribe') {
                return undefined;
            }

            peer.send({ cmd: 'suback', messageId: packet.messageId ?? 0, granted: [135] });

            return true;
        };

        const managed = await managedClient([client('a')], KEPT, keeping(true, locked));

        await waitFor(() => {
            expect(subscriptionsOf(managed.records)).toHaveLength(1);
        });
        managed.renewTo([client('a')]);
        await dropAndReturn(managed);
        managed.renewTo([client('b')]);
        await dropAndReturn(managed);

        await waitFor(() => {
            expect(subscribedBy(managed.server)).toEqual([['clients/a/#'], [], ['clients/b/#']]);
        });
    });

    it('leaves as it is what was switched while the request was being renewed', async () => {
        const held = heldRenewal();
        const managed = await managedClient([client('a'), FIXED], { renew: held.renew });
        const { manager, server, states } = managed;

        server.peers.at(-1)?.cut();
        await waitFor(() => {
            expect(held.answers).toHaveLength(1);
        });
        manager.rememberSubscription({ connectionId: ID, destination: 'fixed' });
        manager.rememberSubscription({
            connectionId: ID,
            destination: 'late',
            subscription: { destination: 'late' },
        });
        held.answers[0]?.({
            connectionId: ID,
            transport: 'mqtt',
            url: server.url,
            subscriptions: [client('b'), FIXED],
        });

        await waitFor(() => {
            expect(states.filter(({ state }) => state === 'open')).toHaveLength(2);
            expect(subscribedBy(server)[1]).toEqual(['late', 'clients/b/#']);
        });
    });
});

describe('what a renewed request asks a STOMP broker for', () => {
    it('subscribes the destination and the headers of the request as renewed', async () => {
        function queue(id: string): Subscription {
            return {
                destination: `/queue/${id}`,
                stomp: { headers: [['x-token', `token-${id}`]] },
            };
        }

        const next: OpenConnectionRequest[] = [];
        const managed = await managedStomp(undefined, {
            subscriptions: [queue('a')],
            renew: renewalOf(next),
        });
        const { server } = managed;

        function subscribes(): (string | undefined)[][] {
            return server.frames
                .filter((frame) => frame.startsWith('SUBSCRIBE\n'))
                .map((frame) => [headerIn(frame, 'destination'), headerIn(frame, 'x-token')]);
        }

        await waitFor(() => {
            expect(subscribes()).toHaveLength(1);
        });
        next.push({
            connectionId: ID,
            transport: 'stomp',
            url: server.url,
            subscriptions: [queue('b')],
        });
        server.peers.at(-1)?.cut();

        await waitFor(() => {
            expect(subscribes()).toEqual([
                ['/queue/a', 'token-a'],
                ['/queue/b', 'token-b'],
            ]);
        });
    });
});
