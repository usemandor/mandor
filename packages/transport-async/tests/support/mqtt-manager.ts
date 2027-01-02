import type { Packet } from 'mqtt-packet';
import { expect } from 'vitest';

import type { ActivityRecord } from '../../src/index.js';
import type { OpenConnectionRequest } from '../../src/manager/connection-requests.js';
import { startBroker, type Behaviour, type Broker } from './mqtt-broker.js';
import { watchManager, type ManagerWatch } from './manager-watch.js';
import { waitFor } from './wait-for.js';

export const ID = 'broker';
export const NO_RECONNECT = { baseMs: 5, ceilingMs: 10, maxAttempts: 0, spread: 0 };
const FAST_RECONNECT = { ...NO_RECONNECT, maxAttempts: Number.POSITIVE_INFINITY };

const closers: (() => unknown)[] = [];

export type MqttManagerWatch = ManagerWatch & { server: Broker };

/** A manager holding one open connection to a broker of the test. */
export async function managedBroker(
    behaviour: Behaviour = () => undefined,
    how: Partial<OpenConnectionRequest> = {},
): Promise<MqttManagerWatch> {
    const server = await startBroker({ behaviour });
    const watched = watchManager({ reconnect: FAST_RECONNECT });

    closers.push(
        () => server.close(),
        () => {
            watched.manager.disposeAll();
        },
    );
    const opening = watched.manager.open({
        connectionId: ID,
        transport: 'mqtt',
        url: server.url,
        ...how,
    });

    // A broker that refuses makes `open` reject; its states and records say the rest.
    await opening.catch(() => undefined);

    return { ...watched, server };
}

export async function closeManaged(): Promise<void> {
    for (const close of closers.splice(0).reverse()) {
        await close();
    }
}

/** A CONNACK of MQTT 5 that says whether the session was kept. */
export function keeping(sessionPresent: boolean, then: Behaviour = () => undefined): Behaviour {
    return (packet, peer) => {
        if (packet.cmd !== 'connect') {
            return then(packet, peer);
        }

        peer.send({ cmd: 'connack', sessionPresent, reasonCode: 0 });

        return true;
    };
}

/** The filters each line subscribed, by the order the lines were opened in. */
export function subscribedBy(server: Broker): string[][] {
    return server.peers.map(({ received }) =>
        received.flatMap((packet: Packet) =>
            packet.cmd === 'subscribe' ? packet.subscriptions.map(({ topic }) => topic) : [],
        ),
    );
}

/** Drops the line of the broker and waits for the next one to be open. */
export async function dropAndReturn({ server, states }: MqttManagerWatch): Promise<void> {
    const opens = states.filter(({ state }) => state === 'open').length;

    server.peers.at(-1)?.cut();
    await waitFor(() => {
        expect(states.filter(({ state }) => state === 'open')).toHaveLength(opens + 1);
    });
}

/** What the timeline says about subscriptions, without its clocks. */
export function subscriptionsOf(records: readonly ActivityRecord[]) {
    return records
        .filter(({ subscription }) => subscription !== undefined)
        .map(({ event, subscription, qos, resumed, reasonCode }) => ({
            event,
            subscription,
            ...(qos === undefined ? {} : { qos }),
            ...(resumed === undefined ? {} : { resumed }),
            ...(reasonCode === undefined ? {} : { reasonCode }),
        }));
}

/** Grants the first `takes` SUBSCRIBE packets and answers the rest with `code`. */
export function grantingOnly(takes: number, code: number): Behaviour {
    let asked = 0;

    return (packet, peer) => {
        if (packet.cmd !== 'subscribe') {
            return undefined;
        }

        asked += 1;

        if (asked <= takes) {
            return undefined;
        }

        peer.send({ cmd: 'suback', messageId: packet.messageId ?? 0, granted: [code] });

        return true;
    };
}

/** Takes the SUBSCRIBE and UNSUBSCRIBE of the filter `held` and answers neither. */
export const holdingHeld: Behaviour = (packet) => {
    const filters = [
        ...(packet.cmd === 'subscribe' ? packet.subscriptions.map(({ topic }) => topic) : []),
        ...(packet.cmd === 'unsubscribe' ? packet.unsubscriptions : []),
    ];

    return filters.includes('held');
};
