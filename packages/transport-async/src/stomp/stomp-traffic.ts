import type { AsyncClientEvents } from '../client/async-client.js';
import type { AckDue } from '../client/message-delivery.js';
import type { StompChannel } from './stomp-channel.js';
import { headerOf, type StompFrame } from './stomp-frame.js';
import { messageOf } from './stomp-inbound.js';
import { StompOutbound } from './stomp-outbound.js';
import { StompPublisher } from './stomp-publisher.js';
import type { StompRefusedError } from './stomp-refused-error.js';
import { StompSettling } from './stomp-settling.js';
import { StompSubscriber } from './stomp-subscriber.js';
import { StompUnacked } from './stomp-unacked.js';

/** What travels over one connection once it is open, and what waits for the server's word. */
export class StompTraffic {
    readonly outbound: StompOutbound;
    readonly publisher: StompPublisher;
    readonly subscriber: StompSubscriber;
    readonly settling: StompSettling;
    private readonly unacked = new StompUnacked();
    /** The words of the ERROR that ended the connection. */
    private said: string | undefined;

    constructor(
        private readonly events: Pick<AsyncClientEvents, 'onMessage'>,
        private readonly open: () => StompChannel | undefined,
        answerTimeoutMs: number,
    ) {
        this.outbound = new StompOutbound(open, answerTimeoutMs);
        this.subscriber = new StompSubscriber(this.outbound, this.unacked);
        this.settling = new StompSettling(this.outbound, this.unacked);
        this.publisher = new StompPublisher(this.outbound, this.settling, (message) => {
            events.onMessage(message);
        });
    }

    /** The DISCONNECT that says goodbye, and what its receipt sets going. */
    goodbye(answered: () => void): StompFrame {
        const receipt = this.outbound.receipts.next();

        this.outbound.receipts.wait(receipt, { answered });

        return { command: 'DISCONNECT', headers: [['receipt', receipt]], body: new Uint8Array() };
    }

    arrived(frame: StompFrame): void {
        const mode = this.unacked.keep(frame);
        const id = headerOf(frame, 'subscription') ?? '';
        const subscribedTo = this.subscriber.destinationOf(id);

        this.subscriber.heard(id);
        this.events.onMessage(messageOf(frame, { ackDue: mode && this.dueOf(mode), subscribedTo }));
    }

    /**
     * What a message still waits to be told; nothing on a line saying goodbye, which takes no
     * answer. STOMP 1.0 has no NACK: a message of it can only be taken.
     */
    private dueOf(mode: AckDue['mode']): AckDue | undefined {
        const channel = this.open();

        return channel && { mode, refusable: channel.agreed !== '1.0' };
    }

    /** An ERROR refuses what it names by its receipt; what it does not name hears its words. */
    refused(frame: StompFrame, error: StompRefusedError): void {
        this.said = error.answer;
        this.outbound.receipts.refuse(headerOf(frame, 'receipt-id') ?? '', error);
    }

    /** The line went, or the connection is being thrown away. */
    lost(): void {
        this.outbound.receipts.lose(this.said);
    }
}
