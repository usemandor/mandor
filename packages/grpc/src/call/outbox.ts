/** The messages handed to a call and not yet known to have left. */
export class Outbox {
    private next = 0;
    private readonly pending = new Set<number>();

    add(): number {
        const index = this.next;

        this.next += 1;
        this.pending.add(index);

        return index;
    }

    /** Whether the message was still waiting. */
    settle(index: number): boolean {
        return this.pending.delete(index);
    }

    /** Every message still waiting, which then waits no more. */
    drain(): number[] {
        const waiting = [...this.pending];

        this.pending.clear();

        return waiting;
    }
}
