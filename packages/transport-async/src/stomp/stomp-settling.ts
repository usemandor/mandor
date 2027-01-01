import { StompCommandError } from './stomp-command-error.js';
import type { StompHeader } from './stomp-frame.js';
import type {
    Acknowledgement,
    Confirmation,
    StompOperations,
    TransactionStep,
} from './stomp-operations.js';
import type { StompOutbound } from './stomp-outbound.js';
import type { StompUnacked, UnackedMessage } from './stomp-unacked.js';
import type { StompVersion } from './stomp-version.js';

/** How an answer names its message, which each version does its own way. */
const NAMING: Record<StompVersion, (message: UnackedMessage) => StompHeader[]> = {
    '1.0': ({ messageId }) => [['message-id', messageId]],
    '1.1': ({ messageId, subscription = '' }) => [
        ['message-id', messageId],
        ['subscription', subscription],
    ],
    '1.2': ({ messageId, ack = messageId }) => [['id', ack]],
};

const HAS_NACK: Record<StompVersion, boolean> = { '1.0': false, '1.1': true, '1.2': true };

type Step = {
    command: string;
    /** Whether the name has to be free, as opposed to naming an open transaction. */
    begins: boolean;
    refusal: string;
    apply: (open: Set<string>, unacked: StompUnacked, transaction: string) => void;
};

const NOT_OPEN = 'no transaction of that name is open';

const STEPS: Record<TransactionStep['action'], Step> = {
    begin: {
        command: 'BEGIN',
        begins: true,
        refusal: 'a transaction of that name is already open',
        apply: (open, _, transaction) => {
            open.add(transaction);
        },
    },
    commit: {
        command: 'COMMIT',
        begins: false,
        refusal: NOT_OPEN,
        apply: (open, unacked, transaction) => {
            open.delete(transaction);
            unacked.committed(transaction);
        },
    },
    abort: {
        command: 'ABORT',
        begins: false,
        refusal: NOT_OPEN,
        apply: (open, unacked, transaction) => {
            open.delete(transaction);
            unacked.aborted(transaction);
        },
    },
};

/** The header that puts a frame inside a transaction, when it is inside one. */
export function transactionHeader(transaction: string | undefined): StompHeader[] {
    return transaction === undefined ? [] : [['transaction', transaction]];
}

/** The answers to messages and the transactions of one connection. */
export class StompSettling implements StompOperations {
    private readonly open = new Set<string>();

    constructor(
        private readonly outbound: StompOutbound,
        private readonly unacked: StompUnacked,
    ) {}

    /** Refuses a transaction that is not open before the server does, which hangs up. */
    assertOpen(transaction: string | undefined): void {
        if (transaction !== undefined && !this.open.has(transaction)) {
            throw new StompCommandError('invalid', NOT_OPEN);
        }
    }

    async acknowledge(acknowledgement: Acknowledgement): Promise<Confirmation> {
        const { messageId, subscription, refuse = false, transaction } = acknowledgement;
        const version = this.outbound.channel().agreed;

        if (refuse && !HAS_NACK[version]) {
            throw new StompCommandError('unsupported', 'STOMP 1.0 has no NACK');
        }

        this.assertOpen(transaction);

        const message = this.unacked.take(messageId, subscription, transaction);
        const headers = [...NAMING[version](message), ...transactionHeader(transaction)];

        return this.outbound.command(refuse ? 'NACK' : 'ACK', headers);
    }

    async transaction({ action, transaction }: TransactionStep): Promise<Confirmation> {
        const step = STEPS[action];

        this.outbound.channel();

        if (this.open.has(transaction) === step.begins) {
            throw new StompCommandError('invalid', step.refusal);
        }

        step.apply(this.open, this.unacked, transaction);

        return this.outbound.command(step.command, transactionHeader(transaction));
    }
}
