import type { AsyncClientEvents } from '../client/async-client.js';
import type { WsMessage } from '../client/ws-message.js';
import { MqttInbox } from './mqtt-inbox.js';
import { MqttPublisher } from './mqtt-publisher.js';
import type { MqttSession } from './mqtt-session.js';
import { MqttSubscriber } from './mqtt-subscriber.js';

/** What travels over one connection: what is published, what is subscribed and what arrives. */
export class MqttTraffic {
    readonly publisher: MqttPublisher;
    readonly subscriber: MqttSubscriber;
    readonly inbox: MqttInbox;
    /** Packets already read keep being handled after the end: none of them is said. */
    private over = false;

    constructor(
        events: Pick<AsyncClientEvents, 'onMessage'>,
        open: () => MqttSession | undefined,
        answerTimeoutMs: number,
    ) {
        function deliver(message: WsMessage): void {
            events.onMessage(message);
        }

        this.publisher = new MqttPublisher(deliver);
        this.subscriber = new MqttSubscriber(open, answerTimeoutMs);
        this.inbox = new MqttInbox(deliver);
    }

    /** The broker's PUBACK, PUBREC or PUBCOMP. */
    answered(packet: Parameters<MqttPublisher['answer']>[0]): void {
        if (!this.over) {
            this.publisher.answer(packet);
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
