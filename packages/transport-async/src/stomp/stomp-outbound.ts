import { lineLostMessage } from '../client/line-lost-message.js';
import type { StompChannel } from './stomp-channel.js';
import { StompCommandError } from './stomp-command-error.js';
import type { StompHeader } from './stomp-frame.js';
import type { Confirmation } from './stomp-operations.js';
import { StompReceipts } from './stomp-receipts.js';

/** What of the line is written on once the connection is open. */
export type OpenLine = Pick<StompChannel, 'agreed' | 'writable' | 'write'>;

/** The way to the server while the connection is open, and the receipts it owes. */
export class StompOutbound {
    readonly receipts = new StompReceipts();

    constructor(
        private readonly open: () => OpenLine | undefined,
        private readonly timeoutMs: number,
    ) {}

    channel(): OpenLine {
        const channel = this.open();

        if (channel === undefined) {
            throw new StompCommandError('connection-lost', 'the connection is not open');
        }

        return channel;
    }

    /**
     * Writes a frame with no body, asking for its receipt. A server that sends none leaves it
     * unconfirmed; an ERROR that names it refuses it. `onConfirmed` is told as the receipt is read,
     * ahead of whatever came behind it.
     */
    command(
        command: string,
        headers: readonly StompHeader[],
        receipt = this.receipts.next(),
        onConfirmed: () => void = () => undefined,
    ): Promise<Confirmation> {
        return new Promise((resolve, reject) => {
            this.channel().write({
                command,
                headers: [['receipt', receipt], ...headers],
                body: new Uint8Array(),
            });

            const timer = setTimeout(() => {
                this.receipts.forget(receipt);
                resolve({ confirmed: false });
            }, this.timeoutMs);

            this.receipts.wait(receipt, {
                answered: () => {
                    clearTimeout(timer);
                    onConfirmed();
                    resolve({ confirmed: true });
                },
                refused: ({ summary, answer }) => {
                    clearTimeout(timer);
                    reject(new StompCommandError('refused', summary || answer));
                },
                lost: (said) => {
                    clearTimeout(timer);
                    reject(new StompCommandError('connection-lost', lineLostMessage(said)));
                },
            });
        });
    }
}
