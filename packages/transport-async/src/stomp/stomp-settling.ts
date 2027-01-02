import { StompCommandError } from './stomp-command-error.js';
import type { StompHeader } from './stomp-frame.js';
import type { Acknowledgement, Confirmation, StompOperations } from './stomp-operations.js';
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

/** The answers to the messages of one connection. */
export class StompSettling implements StompOperations {
    constructor(
        private readonly outbound: StompOutbound,
        private readonly unacked: StompUnacked,
    ) {}

    async acknowledge(acknowledgement: Acknowledgement): Promise<Confirmation> {
        const { messageId, subscription, refuse = false } = acknowledgement;
        const version = this.outbound.channel().agreed;

        if (refuse && !HAS_NACK[version]) {
            throw new StompCommandError('unsupported', 'STOMP 1.0 has no NACK');
        }

        const message = this.unacked.take(messageId, subscription);

        return this.outbound.command(refuse ? 'NACK' : 'ACK', NAMING[version](message));
    }
}
