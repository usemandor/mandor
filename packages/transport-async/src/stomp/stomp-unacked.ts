import { StompCommandError } from './stomp-command-error.js';
import { headerOf, type StompFrame } from './stomp-frame.js';
import type { StompAckMode } from './stomp-options.js';

/** A message that waits for the person's answer. */
export type UnackedMessage = {
    messageId: string;
    /** Absent from a 1.0 server that does not name it. */
    subscription: string | undefined;
    /** What 1.2 has the answer name. */
    ack: string | undefined;
    /** The open transaction that already answered it. */
    transaction?: string | undefined;
};

/** The ways of answering that ask for an answer at all. */
export type AnsweringMode = Exclude<StompAckMode, 'auto'>;

const ANSWERS_AS: Record<StompAckMode, AnsweringMode> = {
    auto: 'client-individual',
    client: 'client',
    'client-individual': 'client-individual',
};

/** Past this many of one subscription, the oldest can no longer be answered. */
export const UNACKED_PER_SUBSCRIPTION = 10_000;

type Covered = (all: UnackedMessage[], message: UnackedMessage) => UnackedMessage[];

function onlyIt(_: UnackedMessage[], message: UnackedMessage): UnackedMessage[] {
    return [message];
}

/** What one answer covers, by how its subscription answers. */
const COVERS: Record<StompAckMode, Covered> = {
    auto: onlyIt,
    client: (all, message) => all.slice(0, all.indexOf(message) + 1),
    'client-individual': onlyIt,
};

const GONE = 'that subscription is gone: it ended, or was of an earlier connection';
const NOT_WAITING =
    'no message with that id waits for an answer: it was answered, or came over an earlier connection';

/** The messages of one connection that wait for an answer, by the subscription that brought them. */
export class StompUnacked {
    private readonly modes = new Map<string, StompAckMode>();
    private readonly waiting = new Map<string, Map<string, UnackedMessage>>();

    subscribed(subscription: string, mode: StompAckMode): void {
        this.modes.set(subscription, mode);
    }

    unsubscribed(subscription: string): void {
        this.modes.delete(subscription);
        this.waiting.delete(subscription);
    }

    /** Takes note of a MESSAGE, when it is one to answer, and says how its answer counts. */
    keep(frame: StompFrame): AnsweringMode | undefined {
        const messageId = headerOf(frame, 'message-id');
        const subscription = headerOf(frame, 'subscription');

        if (messageId === undefined || !this.isAnswered(subscription)) {
            return undefined;
        }

        const kept = this.keptFor(subscription ?? '');

        // One delivered again goes to the end: what `client` covers goes by the order of arrival.
        kept.delete(messageId);
        kept.set(messageId, { messageId, subscription, ack: headerOf(frame, 'ack') });

        for (const oldest of kept.keys()) {
            if (kept.size <= UNACKED_PER_SUBSCRIPTION) {
                break;
            }

            kept.delete(oldest);
        }

        return this.answeringModeOf(subscription);
    }

    /**
     * The message an answer is for, marked as answered: with all that came before it when the
     * subscription answers that way. Inside a transaction they stay until it ends.
     */
    take(
        messageId: string,
        subscription: number | undefined,
        transaction: string | undefined,
    ): UnackedMessage {
        const key =
            subscription === undefined ? this.subscriptionOf(messageId) : String(subscription);

        if (subscription !== undefined && !this.modes.has(key)) {
            throw new StompCommandError('invalid', GONE);
        }

        const kept = this.waiting.get(key);
        const message = kept?.get(messageId);

        if (kept === undefined || message === undefined) {
            throw new StompCommandError('invalid', NOT_WAITING);
        }

        if (message.transaction !== undefined) {
            throw new StompCommandError('invalid', 'already answered in a transaction still open');
        }

        this.answer(kept, message, this.modes.get(key), transaction);

        return message;
    }

    /** What the transaction answered is answered for good. */
    committed(transaction: string): void {
        this.eachOf(transaction, (kept, message) => {
            kept.delete(message.messageId);
        });
    }

    /** What the transaction answered waits for an answer again. */
    aborted(transaction: string): void {
        this.eachOf(transaction, (_, message) => {
            message.transaction = undefined;
        });
    }

    private isAnswered(subscription: string | undefined): boolean {
        if (subscription === undefined) {
            return true;
        }

        const mode = this.modes.get(subscription);

        return mode !== undefined && mode !== 'auto';
    }

    /** One that names no subscription is answered for itself alone. */
    private answeringModeOf(subscription: string | undefined): AnsweringMode {
        return ANSWERS_AS[this.modes.get(subscription ?? '') ?? 'client-individual'];
    }

    private keptFor(subscription: string): Map<string, UnackedMessage> {
        const kept = this.waiting.get(subscription) ?? new Map<string, UnackedMessage>();

        this.waiting.set(subscription, kept);

        return kept;
    }

    private subscriptionOf(messageId: string): string {
        const found = [...this.waiting].find(([, kept]) => kept.has(messageId));

        return found?.[0] ?? '';
    }

    private answer(
        kept: Map<string, UnackedMessage>,
        message: UnackedMessage,
        mode: StompAckMode | undefined,
        transaction: string | undefined,
    ): void {
        const covered = COVERS[mode ?? 'client-individual']([...kept.values()], message);

        for (const each of covered.filter((one) => one.transaction === undefined)) {
            if (transaction === undefined) {
                kept.delete(each.messageId);
            } else {
                each.transaction = transaction;
            }
        }
    }

    private eachOf(
        transaction: string,
        run: (kept: Map<string, UnackedMessage>, message: UnackedMessage) => void,
    ): void {
        const held = [...this.waiting.values()].flatMap((kept) =>
            [...kept.values()].map((message) => ({ kept, message })),
        );

        for (const { kept, message } of held.filter(
            (each) => each.message.transaction === transaction,
        )) {
            run(kept, message);
        }
    }
}
