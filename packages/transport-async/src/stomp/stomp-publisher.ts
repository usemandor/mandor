import type { AsyncClientSend } from '../client/async-client.js';
import { WsClientError } from '../client/ws-client-error.js';
import type { WsMessage } from '../client/ws-message.js';
import type { OutgoingStompFrame } from './encode-stomp-frame.js';
import type { StompHeader } from './stomp-frame.js';
import type { StompOutbound } from './stomp-outbound.js';
import { StompProtocolError } from './stomp-protocol-error.js';
import type { ReceiptWaiter } from './stomp-receipts.js';
import { transactionHeader, type StompSettling } from './stomp-settling.js';

function frameOf(
    destination: string,
    data: string | Uint8Array,
    { delivery }: AsyncClientSend,
): OutgoingStompFrame {
    const { contentType, userProperties = [] } = delivery?.properties ?? {};
    const type: StompHeader[] = contentType === undefined ? [] : [['content-type', contentType]];
    const inside = transactionHeader(delivery?.stomp?.transaction);

    return {
        command: 'SEND',
        headers: [['destination', destination], ...type, ...inside, ...userProperties],
        body: typeof data === 'string' ? Buffer.from(data) : data,
        binary: typeof data !== 'string',
    };
}

/** What is sent over one connection, and what the server says of what asked for a receipt. */
export class StompPublisher {
    constructor(
        private readonly outbound: StompOutbound,
        private readonly settling: StompSettling,
        private readonly report: (message: WsMessage) => void,
    ) {}

    publish(data: string | Uint8Array, send: AsyncClientSend): void {
        const destination = send.event ?? '';
        const channel = this.outbound.channel();

        if (destination === '') {
            throw new StompProtocolError('protocol', 'a message needs a destination');
        }

        this.settling.assertOpen(send.delivery?.stomp?.transaction);

        // A line already going takes nothing more, and would say nothing of it.
        if (!channel.writable()) {
            throw new WsClientError('send', 'closing');
        }

        const frame = frameOf(destination, data, send);

        if (send.delivery?.stomp?.receipt !== true) {
            channel.write(frame, send.unsent);

            return;
        }

        const receipt = this.outbound.receipts.next();
        const headers: StompHeader[] = [['receipt', receipt], ...frame.headers];

        channel.write({ ...frame, headers }, send.unsent);
        this.outbound.receipts.wait(receipt, this.answerTo(destination, send.ack?.id));
    }

    /** With no name to answer to, the answer would read as a message that arrived. */
    private answerTo(destination: string, replyTo: string | undefined): ReceiptWaiter {
        const reply = { kind: 'text', data: '', event: destination, replyTo } as const;
        const tell = (message: WsMessage): void => {
            if (replyTo !== undefined) {
                this.report(message);
            }
        };

        return {
            answered: () => {
                tell(reply);
            },
            refused: ({ summary, answer }) => {
                tell({ ...reply, refused: true, reason: summary || answer });
            },
        };
    }
}
