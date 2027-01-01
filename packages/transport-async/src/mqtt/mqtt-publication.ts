import type { MessageDelivery, MessageProperties, MessageQos } from '../client/message-delivery.js';
import { publishSize } from './mqtt-packet-size.js';
import type { MqttSession } from './mqtt-session.js';
import { MqttUnsendableError } from './mqtt-unsendable-error.js';

/** A publish topic names one place: it takes no wildcard. */
const NO_TOPIC = /^$|[#+\0]/u;
const MOST_TOPIC_BYTES = 65_535;
/** What a broker takes unanswered when it says nothing. */
const DEFAULT_RECEIVE_MAXIMUM = 65_535;

/** One message about to leave. */
export type Publication = {
    topic: string;
    payload: Buffer;
    qos: MessageQos;
    retain: boolean;
    properties: MessageProperties;
};

export function publicationOf(
    topic: string,
    data: string | Uint8Array,
    delivery: MessageDelivery = {},
): Publication {
    const { qos = 0, retain = false, properties = {} } = delivery;

    return { topic, payload: Buffer.from(data), qos, retain, properties };
}

type Outgoing = {
    publication: Publication;
    server: NonNullable<MqttSession['client']['serverProperties']>;
    size: number;
    unanswered: number;
};

type Rule = (outgoing: Outgoing) => MqttUnsendableError | undefined;

function topicRule({ publication: { topic } }: Outgoing): MqttUnsendableError | undefined {
    return NO_TOPIC.test(topic) || Buffer.byteLength(topic) > MOST_TOPIC_BYTES
        ? new MqttUnsendableError('topic', 'a topic to publish to names one place')
        : undefined;
}

function qosRule({ publication, server }: Outgoing): MqttUnsendableError | undefined {
    return server.maximumQoS !== undefined && publication.qos > server.maximumQoS
        ? new MqttUnsendableError('qos', `the broker takes QoS ${String(server.maximumQoS)}`)
        : undefined;
}

function retainRule({ publication, server }: Outgoing): MqttUnsendableError | undefined {
    return publication.retain && server.retainAvailable === false
        ? new MqttUnsendableError('retain', 'the broker does not keep retained messages')
        : undefined;
}

function sizeRule({ server, size }: Outgoing): MqttUnsendableError | undefined {
    return server.maximumPacketSize !== undefined && size > server.maximumPacketSize
        ? new MqttUnsendableError(
              'packet-size',
              `a packet of ${String(size)} bytes passes the broker's maximum`,
          )
        : undefined;
}

function receiveRule(outgoing: Outgoing): MqttUnsendableError | undefined {
    const { publication, server, unanswered } = outgoing;

    return publication.qos > 0 && unanswered >= (server.receiveMaximum ?? DEFAULT_RECEIVE_MAXIMUM)
        ? new MqttUnsendableError(
              'receive-maximum',
              `the broker takes no more than ${String(unanswered)} unanswered messages`,
          )
        : undefined;
}

const RULES: readonly Rule[] = [topicRule, qosRule, retainRule, sizeRule, receiveRule];

/**
 * Refuses what this broker said it does not take, before any of it leaves: the library checks
 * part of it and holds none back.
 */
export function assertPublishable(
    { client, version5 }: MqttSession,
    publication: Publication,
    unanswered: number,
): void {
    const { topic, payload, qos, properties } = publication;
    const outgoing: Outgoing = {
        publication,
        server: client.serverProperties ?? {},
        size: publishSize({ topic, payloadBytes: payload.length, qos, version5, properties }),
        unanswered,
    };

    for (const rule of RULES) {
        const refusal = rule(outgoing);

        if (refusal !== undefined) {
            throw refusal;
        }
    }
}
