import { headerOf, type StompFrame } from './stomp-frame.js';
import type { StompRefusedError } from './stomp-refused-error.js';

/** What each end of a wait sets going; one with no handler ends in silence. */
export type ReceiptWaiter = {
    answered: () => void;
    refused?: ((error: StompRefusedError) => void) | undefined;
    /** With the words of the server, when it said any before the line went. */
    lost?: ((said: string | undefined) => void) | undefined;
};

/** How many waits that ran out are kept, so a late RECEIPT is still told. */
export const LATE_RECEIPTS_KEPT = 64;

/** The receipts asked of a server and not answered yet. */
export class StompReceipts {
    private readonly waiting = new Map<string, ReceiptWaiter>();
    private readonly clocks = new Map<string, ReturnType<typeof setTimeout>>();
    private readonly late = new Set<string>();
    private given = 0;

    /** An id to write as the `receipt` header of a frame. */
    next(): string {
        this.given += 1;

        return `receipt-${String(this.given)}`;
    }

    wait(id: string, waiter: ReceiptWaiter): void {
        this.waiting.set(id, waiter);
    }

    /** A wait nobody else ends: past its patience it is one of the late ones. */
    waitWithin(id: string, waiter: ReceiptWaiter, patienceMs: number): void {
        this.wait(id, waiter);
        this.clocks.set(
            id,
            setTimeout(() => {
                this.lapse(id);
            }, patienceMs),
        );
    }

    forget(id: string): void {
        this.take(id);
    }

    /** A RECEIPT frame; one nobody asked for says nothing. */
    answer(frame: StompFrame): void {
        this.confirm(headerOf(frame, 'receipt-id') ?? '');
    }

    /** The server proved it did what this receipt was asked for. */
    confirm(id: string): void {
        this.take(id)?.answered();
    }

    /** The ERROR that names a receipt ends that wait, and no other. */
    refuse(id: string, error: StompRefusedError): void {
        this.take(id)?.refused?.(error);
    }

    /** The line went: nobody knows what the server did with what it had not answered. */
    lose(said?: string): void {
        const left = [...this.waiting.values()];

        for (const clock of this.clocks.values()) {
            clearTimeout(clock);
        }

        this.clocks.clear();
        this.late.clear();
        this.waiting.clear();

        for (const waiter of left) {
            waiter.lost?.(said);
        }
    }

    private take(id: string): ReceiptWaiter | undefined {
        const waiter = this.waiting.get(id);

        clearTimeout(this.clocks.get(id));
        this.clocks.delete(id);
        this.late.delete(id);
        this.waiting.delete(id);

        return waiter;
    }

    /** Only the last late ones stay, so a server that never answers does not grow the book. */
    private lapse(id: string): void {
        this.late.add(id);

        for (const oldest of this.late) {
            if (this.late.size <= LATE_RECEIPTS_KEPT) {
                return;
            }

            this.forget(oldest);
        }
    }
}
