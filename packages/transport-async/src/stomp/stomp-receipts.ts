import { headerOf, type StompFrame } from './stomp-frame.js';

/** The receipts asked of a server and not answered yet, each with what its answer sets going. */
export class StompReceipts {
    private readonly waiting = new Map<string, () => void>();
    private asked = 0;

    /** The id to write as the `receipt` header of a frame. */
    ask(then: () => void): string {
        this.asked += 1;

        const id = `receipt-${String(this.asked)}`;

        this.waiting.set(id, then);

        return id;
    }

    /** A RECEIPT frame; one nobody asked for says nothing. */
    answer(frame: StompFrame): void {
        const id = headerOf(frame, 'receipt-id') ?? '';
        const then = this.waiting.get(id);

        this.waiting.delete(id);
        then?.();
    }

    clear(): void {
        this.waiting.clear();
    }
}
