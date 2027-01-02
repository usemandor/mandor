import type { IPublishPacket, Packet } from 'mqtt';

import type { AsyncClientSend } from '../client/async-client.js';
import type { WsMessage } from '../client/ws-message.js';
import type { MqttPacketIds } from './mqtt-packet-ids.js';
import { MqttError } from './mqtt-error.js';
import { wireProperties } from './mqtt-properties.js';
import { assertPublishable, publicationOf, type Publication } from './mqtt-publication.js';
import { brokerAnswerOf } from './mqtt-reason.js';
import type { MqttSession } from './mqtt-session.js';
import { MqttUnsendableError } from './mqtt-unsendable-error.js';

type Answer = Extract<Packet, { cmd: 'puback' | 'pubrec' | 'pubcomp' }>;
type Unanswered = { ackId: string | undefined; topic: string; awaits: Answer['cmd'] };

/** The packets each wait takes: a PUBREC may come again while its PUBCOMP is due. */
const TAKES: Record<Answer['cmd'], readonly Answer['cmd'][]> = {
    puback: ['puback'],
    pubrec: ['pubrec'],
    pubcomp: ['pubcomp', 'pubrec'],
};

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

            this.unanswered.set(messageId, {
                ackId: send.ack?.id,
                topic: publication.topic,
                awaits: publication.qos === 2 ? 'pubrec' : 'puback',
            });

            if (publication.qos === 2) {
                this.ids.hold(messageId);
            }
        }

        this.follow(session, send.unsent);
    }

    /**
     * The PUBACK, PUBREC or PUBCOMP of a message published here. One of the wrong kind for its
     * QoS delivers nothing: it is answered with what the broker did wrong.
     */
    answer(packet: Answer): MqttError | undefined {
        // An answer with no id matches nothing: ids start at one.
        const messageId = packet.messageId ?? 0;
        const waited = this.unanswered.get(messageId);
        const code = packet.reasonCode ?? 0;

        if (waited === undefined) {
            return undefined;
        }

        if (!TAKES[waited.awaits].includes(packet.cmd)) {
            return new MqttError('protocol', `the broker answered a publish with ${packet.cmd}`);
        }

        // A PUBREC that takes the message is half an answer: the PUBCOMP is the whole one.
        if (packet.cmd === 'pubrec' && code < 0x80) {
            waited.awaits = 'pubcomp';

            return undefined;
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

        return undefined;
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
