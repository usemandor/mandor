import type { AsyncClientEvents } from '../client/async-client.js';
import type { WsMessage } from '../client/ws-message.js';
import { messageOf } from './mqtt-inbound.js';
import { MqttInbox } from './mqtt-inbox.js';
import type { BrokerHearing } from './mqtt-listen.js';
import { MqttPublisher } from './mqtt-publisher.js';
import type { MqttSession } from './mqtt-session.js';
import type { MqttSessionMemory } from './mqtt-session-memory.js';
import { MqttSubscriber } from './mqtt-subscriber.js';

type Wiring = {
    /** The line to write to; none unless the connection is open. */
    open: () => MqttSession | undefined;
    answerTimeoutMs: number;
    memory: MqttSessionMemory;
    /** The broker said something no exchange allows: the connection cannot go on. */
    fail: (error: Error) => void;
};

/** What travels over one connection: what is published, what is subscribed and what arrives. */
export class MqttTraffic {
    readonly publisher: MqttPublisher;
    readonly subscriber: MqttSubscriber;
    readonly inbox: MqttInbox;
    /** Packets already read keep being handled after the end: none of them is said. */
    private over = false;
    private readonly memory: MqttSessionMemory;
    private readonly fail: Wiring['fail'];

    constructor(
        events: Pick<AsyncClientEvents, 'onMessage'>,
        { open, answerTimeoutMs, memory, fail }: Wiring,
    ) {
        function deliver(message: WsMessage): void {
            events.onMessage(message);
        }

        this.memory = memory;
        this.fail = fail;
        this.publisher = new MqttPublisher(deliver, memory.ids);
        this.subscriber = new MqttSubscriber(open, answerTimeoutMs);
        this.inbox = new MqttInbox(deliver);
    }

    /** What of the broker's words over the line of `client` is about what travels. */
    hearing(
        client: MqttSession['client'],
    ): Pick<BrokerHearing, 'accepted' | 'answered' | 'subscribed' | 'published'> {
        return {
            accepted: (sessionPresent) => {
                this.memory.resume(client, sessionPresent);
                this.subscriber.sessionResumed = sessionPresent;
            },
            answered: (packet) => {
                this.answered(packet);
            },
            subscribed: (packet) => {
                this.subscriber.granted(packet);
            },
            published: (topic, payload, packet) => {
                this.arrived(messageOf(topic, payload, packet));
            },
        };
    }

    /** The broker's PUBACK, PUBREC or PUBCOMP. */
    answered(packet: Parameters<MqttPublisher['answer']>[0]): void {
        if (this.over) {
            return;
        }

        const wrong = this.publisher.answer(packet);

        if (wrong !== undefined) {
            this.fail(wrong);
        }
    }

    arrived(message: WsMessage): void {
        if (!this.over) {
            this.inbox.take(message);
        }
    }

    /** The line went: what never left is said, and nobody knows of what was not answered. */
    dropped(): void {
        this.over = true;
        this.publisher.dropped();
        this.subscriber.dropped();
    }

    /** The connection is being thrown away: nothing more is said of what it carried. */
    discard(): void {
        this.over = true;
        this.publisher.forget();
        this.subscriber.dropped();
    }
}
