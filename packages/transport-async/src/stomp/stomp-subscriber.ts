import { SubscriptionError } from '../client/subscription-error.js';
import type {
    OnGranted,
    Subscribed,
    Subscription,
    SubscriptionsChannel,
} from '../client/subscriptions-channel.js';
import { encodeStompFrame } from './encode-stomp-frame.js';
import { StompCommandError } from './stomp-command-error.js';
import type { StompHeader } from './stomp-frame.js';
import type { Confirmation } from './stomp-operations.js';
import type { StompOutbound } from './stomp-outbound.js';
import type { StompUnacked } from './stomp-unacked.js';

/**
 * Subscription ids are never given twice, not even to another connection: an answer to a message
 * of an earlier line names a subscription this one does not have.
 */
let issued = 0;

/** A failure of a command, as a subscription tells it; anything else goes as it came. */
function failed(error: unknown): never {
    if (error instanceof StompCommandError) {
        throw new SubscriptionError(error.reason, error.message);
    }

    throw error;
}

/** The subscriptions of one connection, one to a destination. */
export class StompSubscriber implements SubscriptionsChannel {
    /** STOMP keeps nothing of a session: each one is asked for again on a new line. */
    readonly sessionResumed = false;
    private readonly ids = new Map<string, string>();
    /** The receipt each SUBSCRIBE in flight asked for, by subscription id. */
    private readonly asking = new Map<string, string>();

    constructor(
        private readonly outbound: StompOutbound,
        private readonly unacked: StompUnacked,
    ) {}

    async subscribe(
        { destination, stomp = {} }: Subscription,
        onGranted?: OnGranted,
    ): Promise<Subscribed> {
        if (destination === '') {
            throw new SubscriptionError('invalid', 'a subscription needs a destination');
        }

        issued += 1;

        const id = String(issued);
        const { ack = 'auto', headers = [] } = stomp;
        const named: StompHeader[] = [
            ['destination', destination],
            ['id', id],
            ['ack', ack],
            ...headers,
        ];

        this.assertWritable(named);
        this.replace(destination);
        this.ids.set(destination, id);
        this.unacked.subscribed(id, ack);

        try {
            const granted: Subscribed = { stomp: { id: Number(id) } };
            const { confirmed } = await this.ask(id, named, () => onGranted?.(granted));

            return confirmed ? granted : { ...granted, unconfirmed: true };
        } catch (error) {
            this.forget(destination, id);

            return failed(error);
        }
    }

    /** What the subscription of that id asked for; nothing of one let go of. */
    destinationOf(id: string): string | undefined {
        return [...this.ids].find(([, own]) => own === id)?.[0];
    }

    /** A message of a subscription proves it stands, from a server that sends receipts or not. */
    heard(id: string): void {
        this.outbound.receipts.confirm(this.asking.get(id) ?? '');
    }

    async unsubscribe(destination: string): Promise<void> {
        const id = this.ids.get(destination);

        if (id === undefined) {
            throw new SubscriptionError('invalid', 'nothing is subscribed to that destination');
        }

        const asked: Promise<Confirmation> = this.outbound.command('UNSUBSCRIBE', [['id', id]]);

        this.forget(destination, id);

        const { confirmed } = await asked.catch(failed);

        if (!confirmed) {
            throw new SubscriptionError('timeout', 'the server did not confirm it');
        }
    }

    private async ask(
        id: string,
        headers: readonly StompHeader[],
        onConfirmed: () => void,
    ): Promise<Confirmation> {
        const receipt = this.outbound.receipts.next();

        this.asking.set(id, receipt);

        try {
            return await this.outbound.command('SUBSCRIBE', headers, receipt, onConfirmed);
        } finally {
            this.asking.delete(id);
        }
    }

    /** Asked before what stood is let go of: a SUBSCRIBE that cannot be written leaves it. */
    private assertWritable(headers: readonly StompHeader[]): void {
        try {
            const { agreed } = this.outbound.channel();

            encodeStompFrame({ command: 'SUBSCRIBE', headers, body: new Uint8Array() }, agreed);
        } catch (error) {
            failed(error);
        }
    }

    /** A destination asked for again ends what it had, or its messages would arrive twice. */
    private replace(destination: string): void {
        const previous = this.ids.get(destination);

        if (previous === undefined) {
            return;
        }

        // A line already gone is said as any other failure of a subscription.
        try {
            this.outbound.channel().write({
                command: 'UNSUBSCRIBE',
                headers: [['id', previous]],
                body: new Uint8Array(),
            });
        } catch (error) {
            failed(error);
        }

        this.forget(destination, previous);
    }

    /** Lets go of one subscription; the destination stays with whatever replaced it. */
    private forget(destination: string, id: string): void {
        if (this.ids.get(destination) === id) {
            this.ids.delete(destination);
        }

        this.unacked.unsubscribed(id);
    }
}
