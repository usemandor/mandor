import type { Packet } from 'mqtt-packet';

import type { AsyncClientSend } from '../../src/client/async-client.js';
import type { MqttVersion } from '../../src/mqtt/mqtt-settings.js';
import { startBroker, type Behaviour, type BrokerOptions, type BrokerPeer } from './mqtt-broker.js';
import { watchMqtt, type MqttWatch } from './mqtt-watch.js';

export type Connack = NonNullable<Extract<Packet, { cmd: 'connack' }>['properties']>;

export const closers: (() => unknown)[] = [];

export async function connected(
    version: MqttVersion,
    options: BrokerOptions = {},
): Promise<{ watch: MqttWatch; peer: () => BrokerPeer | undefined }> {
    const server = await startBroker(options);
    const watch = watchMqtt(server.url, { mqtt: { version } });

    closers.push(
        () => server.close(),
        () => {
            watch.client.dispose();
        },
    );
    watch.client.open();
    await watch.opened;

    return { watch, peer: () => server.peers[0] };
}

/** A send that asks for its answer under a name, as the manager does for QoS 1 and 2. */
export function asking(qos: 1 | 2, id = 'ack-1'): AsyncClientSend {
    return { event: 'jobs', delivery: { qos }, ack: { id, timeoutMs: 5_000 } };
}

/** Takes publishes and leaves them without an answer. */
export const holding: Behaviour = (packet) => packet.cmd === 'publish';

export function announcing(properties: Connack, then: Behaviour = () => undefined): Behaviour {
    return (packet, peer) => {
        if (packet.cmd !== 'connect') {
            return then(packet, peer);
        }

        peer.send({ cmd: 'connack', sessionPresent: false, reasonCode: 0, properties });

        return true;
    };
}

/** A CONNECT, and then the publishes that reached the broker. */
export function publishesOf(peer: BrokerPeer | undefined): string[] {
    return (peer?.received ?? []).flatMap((packet) =>
        packet.cmd === 'publish' ? [packet.payload.toString()] : [],
    );
}

/** Closes what the helpers of this file opened, the clients first. */
export async function closeAll(): Promise<void> {
    for (const close of closers.splice(0).reverse()) {
        await close();
    }
}
