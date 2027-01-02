import type { IPublishPacket, Packet } from 'mqtt';

import type { AsyncClientSend } from '../client/async-client.js';
import type { WsMessage } from '../client/ws-message.js';
import type { MqttPacketIds } from './mqtt-packet-ids.js';
import { wireProperties } from './mqtt-properties.js';
import { assertPublishable, publicationOf, type Publication } from './mqtt-publication.js';
import { brokerAnswerOf } from './mqtt-reason.js';
import type { MqttSession } from './mqtt-session.js';
import { MqttUnsendableError } from './mqtt-unsendable-error.js';

type Unanswered = { ackId: string | undefined; topic: string };
type Answer = Extract<Packet, { cmd: 'puback' | 'pubrec' | 'pubcomp' }>;

/** Writes one publish and fails when the library held it back, which it does without throwing. */
function write({ client, version5 }: MqttSession, publication: Publication): void {
    const { topic, payload, qos, retain, properties } = publication;
    const options: Partial<IPublishPacket> = {
        qos,
        retain,
        ...(version5 ? { properties: wireProperties(properties) } : {}),
    };
    const written: Packet['cmd'][] = [];

    function note(packet: Packet): void {
        written.push(packet.cmd);
    }

    client.on('packetsend', note);
    // The answer is read off the packets: the callback loses the code of a success.
    client.publish(topic, payload, options, () => undefined);
    client.off('packetsend', note);

    if (!written.includes('publish')) {
        throw new MqttUnsendableError('client-refused', 'the message was not written');
    }
}

/**
 * What has been published and is not yet accounted for: the answers QoS 1 and 2 wait for, and
 * the frames the socket has not taken.
 */
export class MqttPublisher {
    private readonly unanswered = new Map<number, Unanswered>();
    private readonly unwritten = new Set<() => void>();

    constructor(
        private readonly report: (message: WsMessage) => void,
        private readonly ids: Pick<MqttPacketIds, 'hold' | 'release'>,
    ) {}

    publish(session: MqttSession, data: string | Uint8Array, send: AsyncClientSend): void {
        const publication = publicationOf(send.event ?? '', data, send.delivery);

        assertPublishable(session, publication, this.unanswered.size);
        write(session, publication);

        if (publication.qos > 0) {
            const messageId = session.client.getLastMessageId();

            this.unanswered.set(messageId, { ackId: send.ack?.id, topic: publication.topic });

            if (publication.qos === 2) {
                this.ids.hold(messageId);
            }
        }

        this.follow(session, send.unsent);
    }

    /** The PUBACK, PUBREC or PUBCOMP of a message published here. */
    answer(packet: Answer): void {
        // An answer with no id matches nothing: ids start at one.
        const messageId = packet.messageId ?? 0;
        const waited = this.unanswered.get(messageId);
        const code = packet.reasonCode ?? 0;

        // A PUBREC that takes the message is half an answer: the PUBCOMP is the whole one.
        if (waited === undefined || (packet.cmd === 'pubrec' && code < 0x80)) {
            return;
        }

        this.unanswered.delete(messageId);
        this.ids.release(messageId);

        // Without a name to answer to, the answer would read as a message that arrived.
        if (waited.ackId !== undefined) {
            this.report({
                kind: 'text',
                data: '',
                event: waited.topic,
                replyTo: waited.ackId,
                ...brokerAnswerOf(code, packet.properties?.reasonString),
            });
        }
    }

    /** The line went: what the socket never took is said, and the waits end with the line. */
    dropped(): void {
        const unsent = [...this.unwritten];

        this.forget();

        for (const each of unsent) {
            each();
        }
    }

    forget(): void {
        this.unanswered.clear();
        this.unwritten.clear();
    }

    private follow({ line }: MqttSession, unsent: (() => void) | undefined): void {
        if (unsent === undefined) {
            return;
        }

        this.unwritten.add(unsent);
        // Answered once everything written before it has left.
        line.write(Buffer.alloc(0), (error) => {
            if (!error) {
                this.unwritten.delete(unsent);
            }
        });
    }
}
