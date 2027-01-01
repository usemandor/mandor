import { headerOf, type StompFrame } from './stomp-frame.js';
import type { StompRefusedError } from './stomp-refused-error.js';

/** What each end of a wait sets going; one with no handler ends in silence. */
export type ReceiptWaiter = {
    answered: () => void;
    refused?: ((error: StompRefusedError) => void) | undefined;
    lost?: (() => void) | undefined;
};

/** The receipts asked of a server and not answered yet. */
export class StompReceipts {
    private readonly waiting = new Map<string, ReceiptWaiter>();
    private given = 0;

    /** An id to write as the `receipt` header of a frame. */
    next(): string {
        this.given += 1;

        return `receipt-${String(this.given)}`;
    }

    wait(id: string, waiter: ReceiptWaiter): void {
        this.waiting.set(id, waiter);
    }

    forget(id: string): void {
        this.waiting.delete(id);
    }

    /** A RECEIPT frame; one nobody asked for says nothing. */
    answer(frame: StompFrame): void {
        this.take(headerOf(frame, 'receipt-id') ?? '')?.answered();
    }

    /** The ERROR that names a receipt ends that wait, and no other. */
    refuse(id: string, error: StompRefusedError): void {
        this.take(id)?.refused?.(error);
    }

    /** The line went: nobody knows what the server did with what it had not answered. */
    lose(): void {
        const left = [...this.waiting.values()];

        this.waiting.clear();

        for (const waiter of left) {
            waiter.lost?.();
        }
    }

    private take(id: string): ReceiptWaiter | undefined {
        const waiter = this.waiting.get(id);

        this.waiting.delete(id);

        return waiter;
    }
}
