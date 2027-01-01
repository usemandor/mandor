import type { StompChannel } from './stomp-channel.js';
import { StompCommandError } from './stomp-command-error.js';
import type { StompHeader } from './stomp-frame.js';
import type { Confirmation } from './stomp-operations.js';
import { StompReceipts } from './stomp-receipts.js';

/** The way to the server while the connection is open, and the receipts it owes. */
export class StompOutbound {
    readonly receipts = new StompReceipts();

    constructor(
        private readonly open: () => StompChannel | undefined,
        private readonly timeoutMs: number,
    ) {}

    channel(): StompChannel {
        const channel = this.open();

        if (channel === undefined) {
            throw new StompCommandError('connection-lost', 'the connection is not open');
        }

        return channel;
    }

    /**
     * Writes a frame with no body, asking for its receipt. A server that sends none leaves it
     * unconfirmed; an ERROR that names it refuses it.
     */
    command(command: string, headers: readonly StompHeader[]): Promise<Confirmation> {
        return new Promise((resolve, reject) => {
            const receipt = this.receipts.next();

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
                    resolve({ confirmed: true });
                },
                refused: ({ summary, answer }) => {
                    clearTimeout(timer);
                    reject(new StompCommandError('refused', summary || answer));
                },
                lost: () => {
                    clearTimeout(timer);
                    reject(
                        new StompCommandError('connection-lost', 'the line went before the answer'),
                    );
                },
            });
        });
    }
}
