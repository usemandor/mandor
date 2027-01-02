import type { IPublishPacket, MqttClient as Library, Packet } from 'mqtt';

import { KeepaliveExpiredError } from '../client/keepalive-expired-error.js';
import { MqttError } from './mqtt-error.js';
import { brokenConnackOf, farewellOf, refusalOf, type BrokerEnd } from './mqtt-inbound.js';

type Answer = Extract<Packet, { cmd: 'puback' | 'pubrec' | 'pubcomp' }>;
type Suback = Extract<Packet, { cmd: 'suback' }>;

/** What a broker, or the library reading it, has to say. */
export type BrokerHearing = {
    /** The CONNACK said no; the end of the line follows. */
    refused: (end: BrokerEnd) => void;
    accepted: (sessionPresent: boolean) => void;
    /** The CONNACK is in and the connection is usable. */
    opened: () => void;
    /** An MQTT 5 broker said why it is about to hang up. */
    dismissed: (end: BrokerEnd) => void;
    answered: (packet: Answer) => void;
    /** The SUBACK, before any message that came behind it. */
    subscribed: (packet: Suback) => void;
    published: (topic: string, payload: Buffer, packet: IPublishPacket) => void;
    failed: (error: Error) => void;
    closed: () => void;
};

type Handler<Cmd extends Packet['cmd']> = (
    packet: Extract<Packet, { cmd: Cmd }>,
    hearing: BrokerHearing,
    client: Library,
) => void;

const PACKETS: { [Cmd in Packet['cmd']]?: Handler<Cmd> } = {
    connack: greet,
    disconnect: (packet, hearing) => {
        hearing.dismissed(farewellOf(packet));
    },
    puback: answer,
    pubrec: answer,
    pubcomp: answer,
    suback: (packet, hearing) => {
        hearing.subscribed(packet);
    },
};

function answer(packet: Answer, hearing: BrokerHearing): void {
    hearing.answered(packet);
}

function greet(
    packet: Extract<Packet, { cmd: 'connack' }>,
    hearing: BrokerHearing,
    client: Library,
): void {
    const refusal = refusalOf(packet);
    const keepalive = packet.properties?.serverKeepAlive;

    if (refusal !== undefined) {
        hearing.refused(refusal);

        return;
    }

    const broken = brokenConnackOf(packet, client.options);

    if (broken !== undefined) {
        hearing.failed(broken);

        return;
    }

    // The broker's keepalive replaces the one asked for, whatever that was. Set before the
    // library starts its beat.
    if (keepalive !== undefined) {
        client.options.keepalive = keepalive;
    }

    hearing.accepted(packet.sessionPresent);
}

/** The library raises a missed beat as plain words; a socket error carries its code. */
function errorOf(error: Error & { code?: unknown }): Error {
    if (error.message === 'Keepalive timeout') {
        return new KeepaliveExpiredError();
    }

    return typeof error.code === 'string' ? error : new MqttError('protocol', error.message);
}

export function listenToBroker(client: Library, hearing: BrokerHearing): void {
    client.on('error', (error) => {
        hearing.failed(errorOf(error));
    });
    client.on('packetreceive', (packet) => {
        const handle = PACKETS[packet.cmd] as Handler<Packet['cmd']> | undefined;

        handle?.(packet, hearing, client);
    });
    client.on('connect', () => {
        hearing.opened();
    });
    client.on('message', (topic, payload, packet) => {
        hearing.published(topic, payload, packet);
    });
    client.on('close', () => {
        // The packets already read are handled first, each in a tick of its own.
        setImmediate(() => {
            hearing.closed();
        });
    });
}
