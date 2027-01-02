import { isUtf8 } from 'node:buffer';

import type { IClientOptions, IConnackPacket, IDisconnectPacket, IPublishPacket } from 'mqtt';

import type { WsMessage } from '../client/ws-message.js';
import { MqttError } from './mqtt-error.js';
import { messagePropertiesOf } from './mqtt-properties.js';
import { reasonWordsOf } from './mqtt-reason.js';
import { travelledPairsOf } from './mqtt-user-properties.js';

/** How a broker ended or refused a connection, in its own code and words. */
export type BrokerEnd = { code: number; reason: string; error: MqttError };

/** How a broker says it does not speak the version it was greeted with: in 3.1.1, and in 5. */
const OTHER_VERSION: ReadonlySet<number> = new Set([1, 132]);

function endOf(code: number, said: string | undefined, what: string): BrokerEnd {
    const reason = reasonWordsOf(code, said);
    const answer = `${reason} (${String(code)})`;

    // Which of the two it was is ours to say, for the log: the broker sent a code and its words.
    const why = OTHER_VERSION.has(code) ? 'mqtt-version' : 'rejected';

    return { code, reason, error: new MqttError(why, `${what}: ${answer}`, answer) };
}

/** What a CONNACK that refuses says; nothing when it accepts. */
export function refusalOf(packet: IConnackPacket): BrokerEnd | undefined {
    const code = packet.reasonCode ?? packet.returnCode ?? 0;

    return code === 0
        ? undefined
        : endOf(code, packet.properties?.reasonString, 'Connection refused');
}

/**
 * What makes an accepting CONNACK one no broker may send: cut short of its flags and code (and, in
 * 5, the length of its properties), which the parser reads as a yes; or a session present for a
 * connection that asked to start clean (§3.2.2).
 */
export function brokenConnackOf(
    packet: IConnackPacket,
    { protocolVersion, clean }: Pick<IClientOptions, 'protocolVersion' | 'clean'>,
): MqttError | undefined {
    if (Number(packet.length) < (protocolVersion === 5 ? 3 : 2)) {
        return new MqttError('protocol', 'the CONNACK is cut short');
    }

    if (clean === true && packet.sessionPresent) {
        return new MqttError('protocol', 'the broker kept a session a clean start drops');
    }

    return undefined;
}

/** What the DISCONNECT of an MQTT 5 broker says. */
export function farewellOf(packet: IDisconnectPacket): BrokerEnd {
    const code = packet.reasonCode ?? 0;

    return endOf(code, packet.properties?.reasonString, 'Disconnected by the broker');
}

/** A published message as the timeline takes it: text only when its bytes are UTF-8. */
export function messageOf(topic: string, payload: Buffer, packet: IPublishPacket): WsMessage {
    const body = isUtf8(payload)
        ? ({ kind: 'text', data: payload.toString() } as const)
        : ({ kind: 'binary', data: payload } as const);
    const properties = messagePropertiesOf(packet.properties, travelledPairsOf(packet));

    return {
        ...body,
        event: topic,
        qos: packet.qos,
        ...(packet.retain ? { retain: true } : {}),
        ...(packet.dup ? { dup: true } : {}),
        ...(properties === undefined ? {} : { properties }),
    };
}
